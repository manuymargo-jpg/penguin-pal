import type { ClientModule, ClientSurface, RenderElement } from 'claude-code'

import { BODY, GRID_H, GRID_W, PALETTE, WINGS } from './sprite'

// The region is 26 by 7 cells; the penguin stands at its right, on its floor.
const REGION_W = 26
const REGION_H = 7
const PENGUIN_W = 13
const PENGUIN_H = 5.9
const TICK_MS = 33
const STAY_MS = 5000
const LEAVE_MS = 280
const BUBBLE_MS = 330

type State = { t: number; leftAt: number | null }
type Elements = ClientSurface<State>['elements']

const round = (n: number) => Math.round(n * 100) / 100

/** A damped spring: from hidden below the floor, past its place, and back. */
const enter = (t: number) => {
  const s = t / 1000

  return s > 1.1 ? 0 : REGION_H * Math.exp(-6.5 * s) * Math.cos(11 * s)
}

/** Stretches on the way up, squashes as it lands. */
const stretch = (t: number) => {
  const s = t / 1000

  return s > 1.1 ? 1 : 1 + 0.16 * Math.exp(-4.5 * s) * Math.cos(11 * s + 0.6)
}

const POSES = [1, 2, 3, 3, 2, 1, 0, 0]
const pose = (t: number) =>
  (t > 200 && t < 2700) || (t > 3500 && t < 4700)
    ? (POSES[Math.floor(t / 75) % POSES.length] ?? 1)
    : 1

const paint = (el: Elements, sprite: readonly number[], sx: number, sy: number) => {
  const ux = (PENGUIN_W / GRID_W) * sx
  const uy = (PENGUIN_H / GRID_H) * sy
  const left = REGION_W - PENGUIN_W / 2 - (PENGUIN_W * sx) / 2
  const top = REGION_H - PENGUIN_H * sy
  const boxes: RenderElement[] = []
  for (let i = 0; i < sprite.length; i += 5) {
    const [x = 0, y = 0, w = 0, h = 0, c = 0] = sprite.slice(i, i + 5)
    boxes.push(
      el.Box({
        position: 'absolute',
        left: round(left + x * ux),
        top: round(top + y * uy),
        // A hair of overlap, so no seam shows between neighbours.
        width: round((w + 0.2) * ux),
        height: round((h + 0.2) * uy),
        backgroundColor: PALETTE[c],
      }),
    )
  }

  return boxes
}

const bubble = (el: Elements) => [
  el.Box({
    position: 'absolute',
    left: 0.5,
    top: 1.4,
    width: 12,
    height: 2,
    borderStyle: 'round',
    borderColor: '#c9d6ee',
    backgroundColor: '#ffffff',
    justifyContent: 'center',
    alignItems: 'center',
    children: el.Text({ bold: true, color: '#26355e', children: 'Готово!' }),
  }),
  // The tail, pointing at the penguin.
  ...[0, 1, 2, 3, 4].map(i =>
    el.Box({
      position: 'absolute',
      left: round(12.35 + i * 0.22),
      top: round(2.25 + i * 0.07),
      width: 0.26,
      height: round(0.62 - i * 0.115),
      backgroundColor: '#ffffff',
    }),
  ),
]

const Penguin: ClientModule<{ id: number }, State> = (props, surface) => {
  if (surface.state === undefined) {
    let t = 0
    let leftAt: number | null = null
    let drawn = ''
    let isGone = false
    let isUp = false
    const leave = () => {
      leftAt ??= t
    }
    surface.setState({ t, leftAt })
    surface.onPointer(e => {
      if (e.type === 'down') leave()
    })
    surface.every(TICK_MS, () => {
      if (isGone) return
      t += TICK_MS
      if (t >= STAY_MS) leave()
      // The heaviest frames are behind: tell the hooks module it drew.
      if (!isUp && t >= 900) {
        isUp = true
        surface.post({ up: props.id })
      }
      if (leftAt !== null && (surface.isMotionReduced || t - leftAt >= LEAVE_MS)) {
        isGone = true
        surface.post({ gone: props.id })
      }
      // Between the entrance and the exit only the wing moves.
      const isMoving = t < 1200 || leftAt !== null
      const look = isMoving ? `t${t}` : `p${pose(t)}`
      if (look === drawn) return
      drawn = look
      surface.setState({ t, leftAt })
    })
  }

  const el = surface.elements
  const { t, leftAt } = surface.state ?? { t: 0, leftAt: null }
  const isStill = surface.isMotionReduced
  const gone = leftAt === null ? 0 : Math.min(1, (t - leftAt) / LEAVE_MS)
  const y = isStill ? (gone > 0 ? REGION_H : 0) : enter(t) + REGION_H * gone * gone
  const sy = isStill ? 1 : stretch(t)
  const sx = 2 - sy
  const wing = WINGS[isStill ? 1 : pose(t)] ?? []

  return el.Box({
    width: REGION_W,
    height: REGION_H,
    overflow: 'hidden',
    children: [
      el.Box({
        position: 'absolute',
        left: 0,
        top: round(y),
        width: REGION_W,
        height: REGION_H,
        children: [...paint(el, BODY, sx, sy), ...paint(el, wing, sx, sy)],
      }),
      ...(leftAt === null && (isStill || t >= BUBBLE_MS) ? bubble(el) : []),
    ],
  })
}

export default Penguin
