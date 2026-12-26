import type { Vec3 } from '../rig/geometry.ts'

/** Drehung vom Gerät in den Raum. Im Gerät zeigt z aus dem Bildschirm heraus, im Raum nach oben. */
export interface Quaternion {
  x: number
  y: number
  z: number
  w: number
}

/** Wohin die Rückkamera des Handys schaut, in Grad. */
export interface Direction {
  /** Nach rechts positiv, von -180 bis 180. Der Nullpunkt ist beliebig. */
  yaw: number
  /** Nach oben positiv. */
  pitch: number
}

const DEGREES = 180 / Math.PI

export const IDENTITY: Quaternion = { x: 0, y: 0, z: 0, w: 1 }

export function multiply(a: Quaternion, b: Quaternion): Quaternion {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  }
}

const inverse = ({ x, y, z, w }: Quaternion): Quaternion => ({ x: -x, y: -y, z: -z, w })

/** Drehung aus einem Vektor: Seine Richtung ist die Achse, seine Länge der Winkel in Radiant. */
export function fromRotation({ x, y, z }: Vec3): Quaternion {
  const angle = Math.hypot(x, y, z)
  if (angle === 0) return IDENTITY
  const s = Math.sin(angle / 2) / angle
  return { x: x * s, y: y * s, z: z * s, w: Math.cos(angle / 2) }
}

function toRotation({ x, y, z, w }: Quaternion): Vec3 {
  const sin = Math.hypot(x, y, z)
  if (sin === 0) return { x: 0, y: 0, z: 0 }
  // q und -q sind dieselbe Drehung. Das Vorzeichen von w wählt den kürzeren Weg.
  const scale = (2 * Math.atan2(sin, Math.abs(w)) * (w < 0 ? -1 : 1)) / sin
  return { x: x * scale, y: y * scale, z: z * scale }
}

/** Blickrichtung der Rückkamera. Ob das Handy quer oder hochkant steht, spielt keine Rolle. */
export function directionOf({ x, y, z, w }: Quaternion): Direction {
  const east = -2 * (x * z + w * y)
  const north = 2 * (w * x - y * z)
  const up = 2 * (x * x + y * y) - 1
  return {
    yaw: Math.atan2(east, north) * DEGREES,
    pitch: Math.atan2(up, Math.hypot(east, north)) * DEGREES,
  }
}

/** Kürzester Weg zwischen zwei Winkeln in Grad, von -180 bis 180. */
export const angleBetween = (from: number, to: number) => {
  const turn = (to - from) % 360
  return turn > 180 ? turn - 360 : turn < -180 ? turn + 360 : turn
}

/** Chrome rundet Winkel und Achse der Lage auf je 0.1 Grad. Kleinere Abweichungen sagen nichts aus. */
const TOLERANCE = 0.2 / DEGREES
/** Sekunden, in denen eine grössere Abweichung ausgeglichen wird. */
const CORRECTION = 0.5
/** Nach einer längeren Lücke zählt nur noch die gemeldete Lage. */
const MAX_GAP = 0.25

/**
 * Verbindet zwei Messungen: Das Gyroskop ist fein, läuft aber davon. Die gemeldete Lage stimmt
 * länger, ist aber grob gerundet. Zeiten in Sekunden.
 */
export class OrientationFilter {
  private pose: Quaternion | null = null
  private turnedAt = -Infinity
  private referenceAt = -Infinity

  /** Drehgeschwindigkeit um die Achsen des Geräts in Radiant pro Sekunde. */
  turn(rate: Vec3, time: number): Quaternion | null {
    const elapsed = time - this.turnedAt
    this.turnedAt = time
    if (!this.pose) return null
    if (elapsed > MAX_GAP) {
      this.pose = null
      return null
    }
    const { x, y, z } = rate
    const change = fromRotation({ x: x * elapsed, y: y * elapsed, z: z * elapsed })
    this.pose = multiply(this.pose, change)
    return this.pose
  }

  /** Gemeldete Lage des Geräts. */
  correct(reference: Quaternion, time: number): void {
    const elapsed = time - this.referenceAt
    this.referenceAt = time
    if (!this.pose) {
      this.pose = reference
      return
    }
    const error = toRotation(multiply(inverse(this.pose), reference))
    const angle = Math.hypot(error.x, error.y, error.z)
    if (angle <= TOLERANCE) return
    const share = ((angle - TOLERANCE) / angle) * (1 - Math.exp(-elapsed / CORRECTION))
    const step = { x: error.x * share, y: error.y * share, z: error.z * share }
    this.pose = multiply(this.pose, fromRotation(step))
  }
}
