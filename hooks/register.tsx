import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { PENGUIN_SVG } from './picture'

const show = atom({ plugin: 'penguin-pal', key: 'show' } as const, null)

// Longer than the 5 s the penguin stays by itself: it only clears a penguin
// whose own clock was held back, say in a hidden window.
const CLEAR_AFTER_MS = 6500
const SETTLE_MS = 350

const isOn = async ($: EngineInterface, key: 'sound' | 'enabled') =>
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
}

export const register: Register = on => {
  // Moves on whenever a turn starts, so a pending entrance knows it is stale.
  let epoch = 0

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'penguin',
      description: 'Пінгвін: показати зараз; sound: звук; off / on: вимкнути чи ввімкнути',
      argumentHint: '[sound | off | on]',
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
        if (!isBusy && mine === epoch) await pop($)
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
      return { text: 'Є такі команди: /penguin, /penguin sound, /penguin off, /penguin on' }
    }
    await pop($)

    return { text: 'Пінгвін уже тут!' }
  })

  on('ui.message', async ($, e, next) => {
    const id = (e.data as { gone?: unknown } | null)?.gone
    if (typeof id === 'number') await hide($, id)

    return next(e)
  })

  // Desktop: floats over the chat in the corner, above the message box.
  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const now = await read($, show)
    if (now === null || e.props.isWorking || e.surface !== 'desktop') return next(e)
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

  // Phones and VS Code have no floating corner: a row above the message box.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const now = await read($, show)
    if (now === null || e.props.isWorking || e.props.hasSurvey) return next(e)
    if (e.surface !== 'mobile' && e.surface !== 'vscode') return next(e)
    const { Box, Button, Svg } = $.ui.resolve(e)

    return (
      <Box justifyContent="flex-end" alignItems="center" gap="sm">
        <Button key="hide" label="Сховати" onPress={() => hide($, now.id)} />
        <Svg source={PENGUIN_SVG} alt="Пінгвін махає крилом: Готово!" width={200} height={112} isInteractive />
      </Box>
    )
  })
}
