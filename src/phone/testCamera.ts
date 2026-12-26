import { WORLD, type Point } from '../game/terrain.ts'
import { createRandom } from '../random.ts'
import { BALL_IDS, perBall } from '../rig/balls.ts'
import type { Vec3 } from '../rig/geometry.ts'
import { MARKER_FILL, MARKER_HALO, MARKER_RADIUS, MARKERS } from './markers.ts'
import type { Corners } from './messages.ts'

/**
 * Künstliche Handykamera vor einem Laptop, für Tests. Masse in cm: x nach rechts, y nach vorne zum
 * Bildschirm, z nach oben. Der Ursprung ist die Mitte des Bildschirms.
 */
export interface View {
  position: Vec3
  yaw: number
  pitch: number
  /** Drehung um die Blickrichtung. Null heisst quer. */
  roll?: number
}

const RADIANS = Math.PI / 180
const UNIT_CM = 30 / WORLD.width
/** Der Bildschirm eines Laptops ist nach hinten geneigt. */
const TILT = 15 * RADIANS
const SCREEN_UP: Vec3 = { x: 0, y: Math.sin(TILT), z: Math.cos(TILT) }
const SCREEN_NORMAL: Vec3 = { x: 0, y: -Math.cos(TILT), z: Math.sin(TILT) }
/** Brennweite in Bildbreiten, wie bei einer üblichen Hauptkamera. */
const FOCAL = 0.78
const IMAGE = { width: 1280, height: 720 }

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z
const sum = (a: Vec3, b: Vec3, factor = 1): Vec3 => ({
  x: a.x + b.x * factor,
  y: a.y + b.y * factor,
  z: a.z + b.z * factor,
})

/** Achsen der Kamera im Raum: Blickrichtung, rechts und oben im Bild. */
function axesOf({ yaw, pitch, roll = 0 }: View) {
  const [sy, cy] = [Math.sin(yaw * RADIANS), Math.cos(yaw * RADIANS)]
  const [sp, cp] = [Math.sin(pitch * RADIANS), Math.cos(pitch * RADIANS)]
  const forward: Vec3 = { x: sy * cp, y: cy * cp, z: sp }
  const level: Vec3 = { x: cy, y: -sy, z: 0 }
  const upright: Vec3 = { x: -sy * sp, y: -cy * sp, z: cp }
  const [sr, cr] = [Math.sin(roll * RADIANS), Math.cos(roll * RADIANS)]
  return {
    forward,
    right: sum({ x: level.x * cr, y: level.y * cr, z: level.z * cr }, upright, sr),
    up: sum({ x: upright.x * cr, y: upright.y * cr, z: upright.z * cr }, level, -sr),
  }
}

/** Punkt der Szene, an dem ein Strahl den Bildschirm trifft. */
function hitScreen(from: Vec3, ray: Vec3): Point {
  const reach = -dot(from, SCREEN_NORMAL) / dot(ray, SCREEN_NORMAL)
  const hit = sum(from, ray, reach)
  return {
    x: WORLD.width / 2 + hit.x / UNIT_CM,
    y: WORLD.height / 2 - dot(hit, SCREEN_UP) / UNIT_CM,
  }
}

/** Dorthin zeigt das Handy wirklich. */
export const pointedAt = (view: View): Point => hitScreen(view.position, axesOf(view).forward)

/** Richtung, in der ein Punkt der Szene von hier aus liegt. */
export function directionTo(position: Vec3, { x, y }: Point) {
  const height = (WORLD.height / 2 - y) * UNIT_CM
  const target = {
    x: (x - WORLD.width / 2) * UNIT_CM,
    y: SCREEN_UP.y * height,
    z: SCREEN_UP.z * height,
  }
  const way = sum(target, position, -1)
  return {
    yaw: Math.atan2(way.x, way.y) / RADIANS,
    pitch: Math.atan2(way.z, Math.hypot(way.x, way.y)) / RADIANS,
  }
}

/** Farbpunkte im Kamerabild oder `null`, wenn nicht alle ganz im Bild sind. */
export function seeCorners(view: View): Corners | null {
  const { forward, right, up } = axesOf(view)
  const corners = perBall((id) => {
    const height = (WORLD.height / 2 - MARKERS[id].y) * UNIT_CM
    const marker = {
      x: (MARKERS[id].x - WORLD.width / 2) * UNIT_CM,
      y: SCREEN_UP.y * height,
      z: SCREEN_UP.z * height,
    }
    const way = sum(marker, view.position, -1)
    const depth = dot(way, forward)
    return { x: (FOCAL * dot(way, right)) / depth, y: (-FOCAL * dot(way, up)) / depth }
  })
  const visible = BALL_IDS.every(
    (id) =>
      Math.abs(corners[id].x) < 0.48 &&
      Math.abs(corners[id].y) < 0.48 * (IMAGE.height / IMAGE.width),
  )
  return visible ? corners : null
}

type Rgb = [number, number, number]

/** Farben im Zimmer und im Spiel, die den Farbpunkten ähnlich sehen. Orte in Einheiten der Szene. */
const CLUTTER: { at: Point; radius: number; color: Rgb }[] = [
  { at: { x: -260, y: 200 }, radius: 90, color: [40, 150, 60] },
  { at: { x: 1850, y: 700 }, radius: 60, color: [225, 190, 40] },
  { at: { x: 1900, y: 120 }, radius: 40, color: [30, 80, 200] },
  { at: { x: 500, y: -160 }, radius: 40, color: [225, 40, 130] },
  // Büsche und ein blauer Fleck im Zielfernrohr
  { at: { x: 640, y: 380 }, radius: 70, color: [104, 140, 60] },
  { at: { x: 900, y: 600 }, radius: 36, color: [70, 120, 190] },
]
const FILL = perBall((id) => MARKER_FILL[id].match(/\d+/g)!.map(Number) as Rgb)
const ROOM: Rgb = [92, 86, 80]
/** Fleckiges Holz. Überbelichtet wird es gelb wie einer der Farbpunkte. */
const TABLE: Rgb = [120, 84, 50]
const KNOT: Rgb = [168, 124, 70]
const SAND: Rgb = [205, 185, 120]

/** Farbe eines Punkts der Szene oder des Zimmers dahinter. */
function colorAt({ x, y }: Point): Rgb {
  for (const id of BALL_IDS) {
    const distance = Math.hypot(x - MARKERS[id].x, y - MARKERS[id].y)
    if (distance <= MARKER_RADIUS) return FILL[id]
    if (distance <= MARKER_HALO) return [0, 0, 0]
  }
  for (const { at, radius, color } of CLUTTER) {
    if (Math.hypot(x - at.x, y - at.y) <= radius) return color
  }
  if (y > WORLD.height + 90) {
    const [column, row] = [Math.round(x / 150), Math.round(y / 150)]
    return Math.hypot(x - column * 150, y - row * 150) < 50 ? KNOT : TABLE
  }
  if (x < -30 || x > WORLD.width + 30 || y < -90) return ROOM
  return Math.hypot(x - 800, y - 450) < 415 ? SAND : [4, 5, 7]
}

const GAMMA = 2.2
/** Jeder Farbfilter der Kamera lässt auch etwas von den anderen Farben durch. */
const CROSSTALK = [
  [0.86, 0.11, 0.03],
  [0.09, 0.82, 0.09],
  [0.02, 0.13, 0.85],
]

export interface Photo {
  /** Belichtung gegenüber der richtigen, 2 heisst doppelt so hell. */
  exposure?: number
  /** Verstärkung von Rot, Grün und Blau durch einen falschen Weissabgleich. */
  balance?: Rgb
  noise?: number
}

/** Nimmt ein Bild auf, mit überstrahlten Farben und Rauschen wie bei einer echten Kamera. */
export function takePhoto(view: View, { exposure = 1, balance = [1, 1, 1], noise = 10 }: Photo = {}): ImageData {
  const { width, height } = IMAGE
  const { forward, right, up } = axesOf(view)
  const random = createRandom(3)
  const data = new Uint8ClampedArray(width * height * 4)
  const developed = new Map<Rgb, Rgb>()
  const develop = (color: Rgb): Rgb => {
    const light = color.map((c) => (c / 255) ** GAMMA)
    return CROSSTALK.map((row, i) => {
      const seen = row.reduce((total, share, j) => total + share * light[j], 0)
      return 255 * Math.min(1, seen * exposure * balance[i]) ** (1 / GAMMA)
    }) as Rgb
  }
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const across = (column + 0.5 - width / 2) / width
      const down = (row + 0.5 - height / 2) / width
      const ray = {
        x: forward.x * FOCAL + right.x * across - up.x * down,
        y: forward.y * FOCAL + right.y * across - up.y * down,
        z: forward.z * FOCAL + right.z * across - up.z * down,
      }
      const color = colorAt(hitScreen(view.position, ray))
      let seen = developed.get(color)
      if (!seen) {
        seen = develop(color)
        developed.set(color, seen)
      }
      const i = (row * width + column) * 4
      for (let c = 0; c < 3; c++) data[i + c] = seen[c] + (random() + random() - 1) * noise
      data[i + 3] = 255
    }
  }
  return { width, height, data, colorSpace: 'srgb' } as ImageData
}
