import type { BallColor } from '../detection/color.ts'
import { WORLD, type Point } from '../game/terrain.ts'
import type { PerBall } from '../rig/balls.ts'

/**
 * Farbpunkte in den Ecken der Szene. Die Handykamera sieht daran, wohin das Handy zeigt. Sie haben
 * dieselben vier Farben wie die Kugeln, darum findet sie dieselbe Erkennung.
 */
export const MARKER_RADIUS = 36
/** Schwarzer Hof um jeden Punkt. Daran unterscheidet ihn die Erkennung von allem anderen Farbigen. */
export const MARKER_HALO = 58
/** Abstand der Mitte vom Rand der Szene. */
const INSET = 60

const left = INSET
const top = INSET
const right = WORLD.width - INSET
const bottom = WORLD.height - INSET

/** Von oben links im Uhrzeigersinn. */
export const MARKERS: PerBall<Point> = {
  pink: { x: left, y: top },
  green: { x: right, y: top },
  yellow: { x: right, y: bottom },
  blue: { x: left, y: bottom },
}

export const MARKER_AREA = { left, top, width: right - left, height: bottom - top }

/** Farben auf dem Bildschirm. Nicht ganz hell, sonst werden sie im dunklen Zimmer auf dem Bild weiss. */
export const MARKER_FILL: PerBall<string> = {
  pink: 'rgb(204 0 112)',
  green: 'rgb(0 172 48)',
  yellow: 'rgb(204 164 0)',
  blue: 'rgb(0 72 204)',
}

/**
 * So sieht die Kamera die Farben. Bei langer Belichtung und falschem Weissabgleich verschiebt sich der
 * Farbton stark. Darum sind die Bereiche so weit wie möglich, ohne dass sie sich überschneiden. Zwischen
 * Pink und Gelb liegen die Hauttöne.
 */
export const MARKER_COLORS: PerBall<BallColor> = {
  pink: { hue: 328, hueTolerance: 44, minSaturation: 0.3, minValue: 0.22 },
  green: { hue: 128, hueTolerance: 42, minSaturation: 0.3, minValue: 0.2 },
  yellow: { hue: 52, hueTolerance: 24, minSaturation: 0.3, minValue: 0.22 },
  blue: { hue: 220, hueTolerance: 36, minSaturation: 0.3, minValue: 0.2 },
}
