import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { PENGUIN_SVG } from './picture'

const show = atom({ plugin: 'penguin-pal', key: 'show' } as const, null)

// Longer than the 5 s the penguin stays by itself: it only clears a penguin
// whose own clock was held back, say in a hidden window.
const CLEAR_AFTER_MS = 6500
const SETTLE_MS = 350
const STAY_MS = 5000
// The floating penguin reports in about a second after it starts. With no word
// by then its drawing failed, and the row above the message box takes over.
const REPORT_MS = 2500

/** Set once the floating drawing has failed in this session. */
const isRowOnly = atom({ plugin: 'penguin-pal', key: 'isRowOnly' } as const, false)

const isOn = async ($: EngineInterface, key: 'sound' | 'enabled' | 'window') =>
  (await $.store.get(key)) !== false

const hide = ($: EngineInterface, id?: number) =>
  update($, show, now => (id === undefined || now?.id === id ? null : now))

const pop = async ($: EngineInterface) => {
  const id = await $.clock.now()
  await update($, show, () => ({ id }))
  if (await isOn($, 'sound')) {
    // Not awaited, and a surface with no player is no reason to fail.
    $.audio.play({ asset: 'sounds/pop.wav' }).catch(() => undefined)
  }
  $.clock.after(CLEAR_AFTER_MS, () => void hide($, id))
  $.clock.after(STAY_MS, () =>
    void update($, show, now => (now?.id === id ? { ...now, isRowOver: true } : now)),
  )
  const surfaces = await $.session.surfaces()
  if (!surfaces.includes('desktop') || (await read($, isRowOnly))) return
  $.clock.after(REPORT_MS, async () => {
    const now = await read($, show)
    if (now?.id !== id || now.isFloating) return
    await update($, isRowOnly, () => true)
    // Its five seconds start again, now that it can be seen.
    const again = id + 1
    await update($, show, () => ({ id: again }))
    $.clock.after(STAY_MS, () => void hide($, again))
  })
}

/**
 * A window of its own over the other programs, where the session runs on the
 * person's Mac. Answers what the script said, or why there is no window.
 */
const popWindow = async ($: EngineInterface, isAlways: boolean) => {
  const { sysname } = await $.session.machine()
  if (sysname !== 'Darwin') return { isShown: false, why: 'not-a-mac' }
  const { CLAUDE_PLUGIN_ROOT: root } = await $.process.hookEnv()
  try {
    const ran = await $.process.run(
      ['/usr/bin/osascript', '-l', 'JavaScript', `${root}/mac/penguin.js`, `${root}/mac`, isAlways ? 'always' : 'away'],
      { timeoutMs: 15000 },
    )

    return { isShown: ran.exitCode === 0, why: ran.stderr.trim() }
  } catch (error) {
    return { isShown: false, why: String(error) }
  }
}

export const register: Register = on => {
  // Moves on whenever a turn starts, so a pending entrance knows it is stale.
  let epoch = 0

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'penguin',
      description: 'Пінгвін: показати зараз; sound: звук; mac: віконце поверх програм; off / on: вимкнути чи ввімкнути',
      argumentHint: '[sound | mac | off | on]',
    })
    await hide($)

    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      epoch += 1
      await hide($)
    }

    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined && e.reason === 'answer') {
      const mine = epoch
      // A queued prompt or a hook may start the next turn at once.
      $.clock.after(SETTLE_MS, async () => {
        if (!(await isOn($, 'enabled'))) return
        const agents = await $.agent.list()
        const isBusy = agents.some(
          one => one.status === 'running' || one.status === 'pending',
        )
        if (isBusy || mine !== epoch) return
        await pop($)
        if (await isOn($, 'window')) void popWindow($, false)
      })
    }

    return next(e)
  })

  on('command.run', { command: 'penguin' }, async ($, e) => {
    const word = e.args.trim().toLowerCase()

    if (word === 'sound' || word === 'звук') {
      const sound = !(await isOn($, 'sound'))
      await $.store.set('sound', sound)

      return { text: sound ? 'Звук пінгвіна увімкнено.' : 'Звук пінгвіна вимкнено.' }
    }
    if (word === 'mac') {
      const { isShown, why } = await popWindow($, true)
      if (isShown) return { text: 'Віконце з пінгвіном показано поверх програм.' }

      return {
        text:
          why === 'not-a-mac'
            ? 'Ця сесія працює не на вашому Mac, тому віконця тут не буде. Відкрийте сесію на комп\'ютері.'
            : `Віконце не відкрилося: ${why}`,
      }
    }
    if (word === 'mac off' || word === 'mac on') {
      await $.store.set('window', word === 'mac on')

      return {
        text: word === 'mac on' ? 'Віконце поверх програм увімкнено.' : 'Віконце поверх програм вимкнено.',
      }
    }
    if (word === 'off' || word === 'on') {
      await $.store.set('enabled', word === 'on')
      if (word === 'off') await hide($)

      return {
        text:
          word === 'on'
            ? 'Пінгвін знову вискакуватиме після відповіді.'
            : 'Пінгвіна вимкнено. Повернути: /penguin on',
      }
    }
    if (word !== '') {
      return { text: 'Є такі команди: /penguin, /penguin sound, /penguin mac, /penguin mac off, /penguin mac on, /penguin off, /penguin on' }
    }
    await pop($)

    return { text: 'Пінгвін уже тут!' }
  })

  on('ui.message', async ($, e, next) => {
    const { gone, up } = (e.data ?? {}) as { gone?: unknown; up?: unknown }
    if (typeof gone === 'number') await hide($, gone)
    if (typeof up === 'number') {
      await update($, show, now => (now?.id === up ? { ...now, isFloating: true } : now))
    }

    return next(e)
  })

  // Desktop: floats over the chat in the corner, above the message box.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const now = await read($, show)
    if (now === null || e.props.isWorking || e.surface !== 'desktop') return next(e)
    if (await read($, isRowOnly)) return next(e)
    const { Box, Client } = $.ui.resolve(e)

    return (
      <Box width={0} height={1}>
        <Box position="absolute" anchor="above" right={0} width={26} height={7}>
          <Client
            key={`penguin-${now.id}`}
            module="./penguin.ts"
            props={{ id: now.id }}
            width={26}
            height={7}
          />
        </Box>
      </Box>
    )
  })

  // Phones and VS Code have no floating corner, and a desktop's may fail: a row
  // above the message box.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, show)
    if (now === null || now.isRowOver || e.props.isWorking || e.props.hasSurvey) return next(e)
    if (e.surface === 'terminal') return next(e)
    if (e.surface === 'desktop') {
      if (!(await read($, isRowOnly))) return next(e)
      const { Box, Button, Svg } = $.ui.resolve(e)

      return (
        <Box justifyContent="flex-end">
          <Button key="hide" plain label="Сховати пінгвіна" onPress={() => hide($, now.id)}>
            <Svg source={PENGUIN_SVG} alt="Пінгвін махає крилом: Готово!" width={200} height={112} />
          </Button>
        </Box>
      )
    }
    const { Box, Button, Svg } = $.ui.resolve(e)

    return (
      <Box justifyContent="flex-end" alignItems="center" gap="sm">
        <Button key="hide" label="Сховати" onPress={() => hide($, now.id)} />
        <Svg source={PENGUIN_SVG} alt="Пінгвін махає крилом: Готово!" width={200} height={112} isInteractive />
      </Box>
    )
  })
}
