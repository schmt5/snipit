import { curve, ribbon, type Point } from './shapes.ts'

export type { Point } from './shapes.ts'

/** Einheiten der Szene. In einfacher Vergrösserung füllt sie genau den Bildschirm. */
export const WORLD = { width: 1600, height: 900 }

/** So weit reicht die Landschaft über die Szene hinaus, damit nie ein Rand ins Bild kommt. */
export const MARGIN = 200

/** So weit lässt sich zielen. Am Rand zeigt der Feldstecher sonst über die Landschaft hinaus. */
export const AIM_AREA = { left: 95, right: 1505, top: 80, bottom: 830 }

export const toAimArea = ({ x, y }: Point): Point => ({
  x: Math.min(AIM_AREA.right, Math.max(AIM_AREA.left, x)),
  y: Math.min(AIM_AREA.bottom, Math.max(AIM_AREA.top, y)),
})

/** Hier endet die Ebene am Fuss der Berge. */
export const HORIZON = 296

const points = (...list: [number, number][]): Point[] => list.map(([x, y]) => ({ x, y }))

/** Oberkante der Anhöhe rechts, von links nach rechts. */
export const PLATEAU = curve(
  points([838, 356], [872, 328], [908, 286], [945, 260], [1000, 248], [1100, 240], [1200, 239], [1320, 244], [1440, 252], [1560, 262], [1700, 269], [1820, 272]),
)

/** Felswand an der Vorderseite der Anhöhe: Oberkante und Fuss. */
export const CLIFF = {
  top: points([852, 350], [880, 322], [910, 288], [946, 268], [1000, 274], [1056, 292], [1112, 313], [1168, 335], [1216, 356]),
  foot: points([852, 354], [905, 370], [960, 380], [1030, 384], [1100, 380], [1160, 372], [1216, 360]),
}

export const RIVER = curve(
  points(
    [772, 297], [872, 297], [850, 312], [778, 332], [712, 352], [700, 368], [742, 384], [820, 396], [900, 405], [985, 412],
    [1060, 424], [1180, 438], [1330, 452], [1460, 466], [1600, 484], [1820, 508],
    [1820, 616], [1600, 592], [1480, 577], [1370, 560], [1250, 545], [1120, 533], [1000, 520], [900, 503], [800, 483],
    [700, 456], [610, 427], [520, 402], [452, 384], [442, 368], [472, 353], [545, 339], [625, 326], [700, 312],
  ),
  true,
)

export const ROADS = [
  // Von der Brücke in den Hof und nach vorne aus dem Bild
  ribbon([[782, 490, 26], [722, 512, 40], [664, 546, 54], [668, 594, 66], [760, 640, 82], [842, 696, 116], [806, 766, 150], [660, 836, 190], [500, 920, 240], [380, 1030, 280]]),
  // Zum Haus und weiter nach rechts
  ribbon([[800, 712, 90], [940, 714, 96], [1100, 728, 110], [1300, 744, 116], [1500, 742, 110], [1840, 760, 100]]),
  // Von der Brücke auf die Anhöhe
  ribbon([[1060, 418, 26], [1160, 402, 30], [1280, 386, 32], [1348, 358, 32], [1312, 324, 30], [1236, 298, 24], [1160, 276, 20], [1100, 264, 14]]),
  ribbon([[1300, 322, 24], [1352, 308, 20], [1392, 292, 16]]),
]

export type Surface = 'sky' | 'water' | 'sand' | 'grass' | 'wood' | 'metal' | 'stone'

const BRIDGE = { left: { x: 772, y: 488 }, right: { x: 1066, y: 417 }, arch: 13 }

/** Mitte der Brücke, auf der man geht. */
export function deckY(x: number): number {
  const { left, right, arch } = BRIDGE
  const t = Math.min(1, Math.max(0, (x - left.x) / (right.x - left.x)))
  return left.y + (right.y - left.y) * t - arch * Math.sin(t * Math.PI)
}

export const BRIDGE_ENDS = [BRIDGE.left.x, BRIDGE.right.x]

/** So gross ist eine Person, die an dieser Stelle auf dem Boden steht. */
export const personHeight = (y: number) => Math.max(27, 36 + (y - 480) * 0.073)

/** Platz, an dem die Zielperson erscheint und umhergeht. `height` ist ihre Grösse in Einheiten der Szene. */
export interface Spot extends Point {
  height: number
  /** Gebüsch, in das sie verletzt flieht. */
  coverX: number
  /** Höhe des Bodens rund um den Platz und auf dem Weg zum Gebüsch. */
  ground: (x: number) => number
}

export const groundAt = (spot: Spot, x: number) => spot.ground(x)

const spot = (x: number, coverX: number, ground: (x: number) => number): Spot => ({
  x,
  y: ground(x),
  height: personHeight(ground(x)),
  coverX,
  ground,
})

/**
 * Vor der Person steht nichts ausser dem Brückengeländer, auch wenn sie umhergeht oder flieht. Sonst wäre sie
 * falsch verdeckt.
 */
export const SPOTS: Spot[] = [
  spot(560, 862, () => 814),
  spot(884, 640, () => 712),
  spot(1050, 1304, () => 768),
  spot(946, 706, deckY),
  spot(1108, 1236, () => 283),
  spot(1284, 1426, () => 326),
  spot(520, 334, () => 546),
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
    { x: x - 0.12 * h, y: y - 0.72 * h, rx: 0.46 * h, ry: 0.42 * h },
    { x: x + 0.24 * h, y: y - 0.66 * h, rx: 0.42 * h, ry: 0.4 * h },
    { x: x - 0.42 * h, y: y - 0.36 * h, rx: 0.42 * h, ry: 0.42 * h },
    { x: x + 0.44 * h, y: y - 0.38 * h, rx: 0.44 * h, ry: 0.44 * h },
    { x, y: y - 0.26 * h, rx: 0.6 * h, ry: 0.32 * h },
  ]
})

export const isCovered = (point: Point) =>
  COVERS.some((leaves) =>
    leaves.some(({ x, y, rx, ry }) => ((point.x - x) / rx) ** 2 + ((point.y - y) / ry) ** 2 <= 1),
  )
