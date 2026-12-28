import { expect, mock, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'
import type { On } from 'claude-code'

const VIEW = { isWorking: false, maxColumns: 20, floatRows: 30, floatColumns: 90, view: {} }
const BESIDE = { plugin: 'penguin-pal', surface: 'desktop', component: 'BesidePrompt', viewport: { columns: 26, rows: 7 } } as const

const engine = (on: On, agents: unknown[] = []) => {
  const played: unknown[] = []
  const clock = mock.clock(on)
  mock.store(on)
  on('command.register', () => ({ value: { command: 'penguin' } }) as never)
  on('agent.list', () => ({ value: agents }) as never)
  on('audio.play', (_, e) => {
    played.push(e)
    return { value: undefined } as never
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  return { played, clock }
}
const done = ($: Engine, extra = {}) =>
  $.turn.complete({ answer: 'ok', durationMs: 1, isAborted: false, turnId: 't', reason: 'answer', ...extra } as never)
const run = ($: Engine, args: string) => $.command.run({ command: 'penguin', args } as never)
const mount = ($: Engine, isWorking = false) => $.ui.mount({ ...BESIDE, props: { ...VIEW, isWorking } } as never) as never as Promise<any>
const client = async (ui: any) => ui.find({ type: 'Client' })

test('pops up after an answer, says so, and leaves after five seconds', async ($, on) => {
  const { played, clock } = engine(on)
  const ui = await mount($)
  expect(await client(ui)).toBeUndefined()
  await done($)
  await clock.advance(400)
  expect(await client(ui)).toBeDefined()
  expect(played).toHaveLength(1)
  const key = (await client(ui)).key
  await ui.advance(1000)
  expect(await ui.find({ type: 'Text', text: 'Готово!', in: key })).toBeDefined()
  await ui.advance(3800)
  expect(await client(ui)).toBeDefined()
  await ui.advance(600)
  expect(await client(ui)).toBeUndefined()
})

test('a click hides it at once', async ($, on) => {
  const { clock } = engine(on)
  const ui = await mount($)
  await done($)
  await clock.advance(400)
  await ui.advance(1000)
  await ui.pointer({ type: 'down', x: 20, y: 4, button: 'left' })
  await ui.advance(400)
  expect(await client(ui)).toBeUndefined()
})

test('stays away while work goes on', async ($, on) => {
  const { played, clock } = engine(on, [{ status: 'running' }])
  const ui = await mount($)
  await done($, { agentId: 'a' })
  await done($, { reason: 'aborted', isAborted: true })
  await done($)
  await clock.advance(400)
  expect(await client(ui)).toBeUndefined()
  expect(played).toHaveLength(0)
})

test('a new turn cancels it, before and after it shows', async ($, on) => {
  const { clock } = engine(on)
  const ui = await mount($)
  await done($)
  await $.turn.start({ text: 'x', turnId: 'u' } as never)
  await clock.advance(400)
  expect(await client(ui)).toBeUndefined()
  await done($)
  await clock.advance(400)
  expect(await client(ui)).toBeDefined()
  await $.turn.start({ text: 'y', turnId: 'v' } as never)
  expect(await client(ui)).toBeUndefined()
})

test('the command shows it, silences it and turns it off', async ($, on) => {
  const { played, clock } = engine(on)
  const ui = await mount($)
  await run($, 'sound')
  await run($, '')
  expect(await client(ui)).toBeDefined()
  expect(played).toHaveLength(0)
  await run($, 'off')
  expect(await client(ui)).toBeUndefined()
  await done($)
  await clock.advance(400)
  expect(await client(ui)).toBeUndefined()
})

test('phones and VS Code get a row with a button', async ($, on) => {
  engine(on)
  for (const surface of ['mobile', 'vscode'] as const) {
    await run($, '')
    const ui: any = await $.ui.mount({
      plugin: 'penguin-pal', surface, component: 'AbovePrompt',
      props: { hasSurvey: false, isCollapsed: false, isWorking: false, maxRows: 20, bodyColumns: 40, scroll: { offset: 0, bodyRows: 20 }, view: {} },
    } as never)
    expect(await ui.find({ type: 'Svg' })).toBeDefined()
    await ui.press({ key: 'hide' })
    expect(await ui.find({ type: 'Svg' })).toBeUndefined()
    await ui.unmount()
  }
})
