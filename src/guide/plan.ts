import { perBall } from '../rig/balls.ts'
import { BALL_DIAMETER_CM, RIG_CM } from '../rig/geometry.ts'

/**
 * Bauplan der Attrappe, alle Masse in Millimetern.
 *
 * Seitenansicht: x läuft auf der Laufachse vom Ende der Latte (0) nach vorn zur Kamera,
 * y nach unten. Vorderansicht: x und y wie im Kamerabild, Ursprung auf der Laufachse.
 */
export const BALL = BALL_DIAMETER_CM * 10

export const LATH = { length: 600, width: 24, height: 48 }
export const GRIP = { length: 120, start: 250, end: 300, angle: 15 }
export const BUTT = { length: 140 }
export const MOUSE_BOARD = { start: 305, length: 100, width: 50 }
export const MOUSE = { length: 100, height: 35 }

export const PLYWOOD = 15
export const DOWEL = 10
/** Abstand der Mitte von Kugel 4 zur Vorderseite der Platte. */
export const REAR_BALL_OFFSET = 30
/** So tief steckt der kurze Stab zusätzlich in der Latte. */
export const REAR_DOWEL_IN_LATH = 20

/** Kugelmitten von vorne gesehen. */
export const HOLES = perBall((id) => ({ x: RIG_CM[id].x * 10, y: RIG_CM[id].y * 10 }))

const depth = (RIG_CM.blue.z - RIG_CM.pink.z) * 10

export const PLATE_FRONT = LATH.length + PLYWOOD
export const REAR_BALL_X = PLATE_FRONT + REAR_BALL_OFFSET
export const FRONT_BALL_X = REAR_BALL_X + depth

/** Die Stäbe reichen durch die Kugel bis an die gegenüberliegende Innenwand. */
export const FRONT_DOWEL = PLYWOOD + REAR_BALL_OFFSET + depth + BALL / 2
export const REAR_DOWEL = REAR_DOWEL_IN_LATH + PLYWOOD + REAR_BALL_OFFSET + BALL / 2

/** Mindestabstand von der Lochmitte zum Plattenrand. */
const EDGE = 15
const top = HOLES.pink.y - EDGE
const bottom = HOLES.yellow.y + EDGE
const side = HOLES.green.x + EDGE

export const PLATE = {
  width: 2 * side,
  height: bottom - top,
  top,
  bottom,
  side,
  /** Umriss von vorne. Der Ausschnitt oben gibt den Blick auf den Bildschirm frei. */
  outline: [
    [-side, top],
    [-50, top],
    [-35, -30],
    [35, -30],
    [50, top],
    [side, top],
    [side, -20],
    [20, bottom],
    [-20, bottom],
    [-side, -20],
  ] as [x: number, y: number][],
  /** Schrauben in die Latte, auf der Mittellinie. */
  screws: [-15, 15],
}

export type Pair = [from: keyof typeof RIG_CM, to: keyof typeof RIG_CM]

export const PAIRS: Pair[] = [
  ['pink', 'green'],
  ['pink', 'yellow'],
  ['green', 'yellow'],
  ['pink', 'blue'],
  ['green', 'blue'],
  ['yellow', 'blue'],
]

/** Abstand zweier Kugelmitten in Millimetern. */
export function ballDistance([from, to]: Pair): number {
  const a = RIG_CM[from]
  const b = RIG_CM[to]
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * 10
}

/** Millimeter als Zentimeter, höchstens eine Nachkommastelle. */
export const cm = (mm: number) => `${Number((mm / 10).toFixed(1))}\u00a0cm`
