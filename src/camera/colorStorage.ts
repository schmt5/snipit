import { DEFAULT_COLORS, type BallColor } from '../detection/color.ts'
import { perBall, type PerBall } from '../rig/balls.ts'

const KEY = 'vierpunkt.colors'

export function loadColors(): PerBall<BallColor> {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<PerBall<BallColor>>
    return perBall((id) => {
      const color = stored[id]
      const valid =
        color &&
        [color.hue, color.hueTolerance, color.minSaturation, color.minValue].every(Number.isFinite)
      return valid ? color : DEFAULT_COLORS[id]
    })
  } catch {
    return DEFAULT_COLORS
  }
}

export function saveColors(colors: PerBall<BallColor>): void {
  localStorage.setItem(KEY, JSON.stringify(colors))
}
