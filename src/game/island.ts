export interface Point {
  x: number
  y: number
}

/** Einheiten der Szene. Ohne Zielfernrohr füllt sie genau den Bildschirm. */
export const WORLD = { width: 1600, height: 900 }

export const HORIZON = 430
export const ISLAND = { left: 170, right: 1430 }
const SHORE = 560

/** Sanfter Buckel, am Rand 0 und in der Mitte 1. */
const bump = (x: number, center: number, halfWidth: number) => {
  const u = (x - center) / halfWidth
  return Math.abs(u) < 1 ? (1 - u * u) ** 2 : 0
}

/** Hier steht die Person auf dem Kamm. Rundherum ist er flach, damit sie dort auch liegen kann. */
const LEDGES = [612, 1015]
const LEDGE = { flat: 36, slope: 34 }

/** Oberkante der Hügel. */
export function hillTop(x: number): number {
  const slope = hillShape(x)
  const ledge = LEDGES.find((center) => Math.abs(x - center) < LEDGE.flat + LEDGE.slope)
  if (ledge === undefined) return slope
  const t = Math.min(1, (LEDGE.flat + LEDGE.slope - Math.abs(x - ledge)) / LEDGE.slope)
  return slope + (hillShape(ledge) - slope) * t * t * (3 - 2 * t)
}

const hillShape = (x: number) =>
  SHORE -
  215 * bump(x, 610, 400) -
  130 * bump(x, 1000, 330) -
  5 * Math.sin(x / 31) * bump(x, 800, 560) -
  3 * Math.sin(x / 13) * bump(x, 800, 560)

const shoreShape = (x: number) => {
  const u = (2 * x - ISLAND.left - ISLAND.right) / (ISLAND.right - ISLAND.left)
  return Math.sqrt(Math.max(0, 1 - u * u))
}

/** Grenze zwischen Hügel und Strand. */
export const beachTop = (x: number) => SHORE + 8 * shoreShape(x) + 4 * Math.sin(x / 47)

/** Wasserlinie vor der Insel. */
export const waterLine = (x: number) => SHORE + (100 + 7 * Math.sin(x / 90)) * shoreShape(x)

export type Surface = 'sky' | 'water' | 'sand' | 'grass'

export function surfaceAt({ x, y }: Point): Surface {
  if (x > ISLAND.left && x < ISLAND.right) {
    if (y >= hillTop(x) && y < beachTop(x)) return 'grass'
    if (y >= beachTop(x) && y < waterLine(x)) return 'sand'
  }
  return y >= HORIZON ? 'water' : 'sky'
}

/** Platz, an dem die Zielperson steht. `height` ist ihre Grösse in Einheiten der Szene. */
export interface Spot extends Point {
  height: number
  /** Gebüsch, in das sie verletzt flieht. */
  coverX: number
  /** Auf dem Kamm folgt der Weg der Hügellinie, sonst ist er eben. */
  ridge: boolean
}

/** Boden unter der Person auf dem Weg vom Platz zum Gebüsch. */
export const groundAt = (spot: Spot, x: number) => (spot.ridge ? ridgeY(x) : spot.y)

const ridgeY = (x: number) => hillTop(x) + 1.5

const flat = (x: number, y: number, height: number, coverX: number): Spot => ({
  x,
  y,
  height,
  coverX,
  ridge: false,
})

const onRidge = (x: number): Spot => ({
  x,
  y: ridgeY(x),
  height: 27,
  coverX: x + 125,
  ridge: true,
})

export const SPOTS: Spot[] = [
  flat(430, 606, 42, 622),
  flat(775, 628, 46, 968),
  flat(1130, 604, 42, 1304),
  flat(850, 505, 31, 1000),
  ...LEDGES.map(onRidge),
]

export interface Leaf extends Point {
  rx: number
  ry: number
}

/** Büsche, hinter denen sich die Person versteckt. Sie halten auch Kugeln auf. */
export const COVERS: Leaf[][] = SPOTS.map((spot) => {
  const { height: h, coverX: x } = spot
  const y = groundAt(spot, x)
  return [
    { x: x - 0.42 * h, y: y - 0.36 * h, rx: 0.42 * h, ry: 0.42 * h },
    { x: x + 0.44 * h, y: y - 0.38 * h, rx: 0.44 * h, ry: 0.44 * h },
    { x: x - 0.12 * h, y: y - 0.72 * h, rx: 0.46 * h, ry: 0.42 * h },
    { x: x + 0.24 * h, y: y - 0.66 * h, rx: 0.42 * h, ry: 0.4 * h },
    { x, y: y - 0.26 * h, rx: 0.6 * h, ry: 0.32 * h },
  ]
})

export const isCovered = (point: Point) =>
  COVERS.some((leaves) =>
    leaves.some(({ x, y, rx, ry }) => ((point.x - x) / rx) ** 2 + ((point.y - y) / ry) ** 2 <= 1),
  )
