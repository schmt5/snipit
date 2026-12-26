import { ribbon, curve, type Point } from './shapes.ts'

export type { Point } from './shapes.ts'

/** Einheiten der Szene. Ohne zu zielen füllt sie genau den Bildschirm. */
export const WORLD = { width: 1600, height: 900 }

/** So weit reicht die Landschaft über die Szene hinaus, für Rückstoss und Nahaufnahme. */
export const MARGIN = 200

/** So weit lässt sich zielen, in Einheiten des Bildschirms. */
const AIM_BORDER = 12
export const AIM_AREA = {
  left: AIM_BORDER,
  right: WORLD.width - AIM_BORDER,
  top: AIM_BORDER,
  bottom: WORLD.height - AIM_BORDER,
}

export const toAimArea = ({ x, y }: Point): Point => ({
  x: Math.min(AIM_AREA.right, Math.max(AIM_AREA.left, x)),
  y: Math.min(AIM_AREA.bottom, Math.max(AIM_AREA.top, y)),
})

/** Hier endet die Ebene am Fuss der Berge. */
export const HORIZON = 300

const points = (...list: [number, number][]): Point[] => list.map(([x, y]) => ({ x, y }))

/** Kommt hinten aus den Bergen, fliesst unter der Brücke durch und rechts aus dem Bild. */
export const RIVER = curve(
  points(
    // Ufer auf der anderen Seite
    [790, 306], [880, 318], [930, 338], [890, 362], [822, 390], [806, 424], [850, 462], [940, 500], [1060, 524],
    [1200, 534], [1380, 541], [1600, 548], [1820, 556],
    // Ufer beim Lager
    [1820, 768], [1600, 738], [1400, 716], [1207, 692], [1080, 670], [980, 648], [905, 618], [820, 574], [720, 524],
    [650, 474], [622, 426], [660, 384], [740, 350], [800, 330], [780, 318],
  ),
  true,
)

export const ROADS = [
  // Von der Brücke in den Hof und nach vorne aus dem Bild
  ribbon([[866, 590, 44], [810, 610, 70], [730, 660, 110], [650, 712, 160], [640, 778, 220], [720, 850, 290], [820, 930, 360], [900, 1060, 460]]),
  // Zum Tor der Scheune
  ribbon([[640, 730, 110], [540, 676, 90], [462, 630, 74], [436, 590, 60]]),
  // Dem Fluss entlang nach rechts
  ribbon([[700, 800, 150], [900, 772, 130], [1130, 776, 130], [1380, 796, 140], [1620, 812, 150], [1840, 824, 160]]),
  // Auf der anderen Seite zum Haus
  ribbon([[1640, 556, 40], [1480, 538, 34], [1330, 530, 32], [1190, 524, 30], [1080, 508, 26], [1030, 470, 20], [1050, 430, 14], [1000, 396, 9]]),
]

export type Surface = 'sky' | 'water' | 'sand' | 'grass' | 'wood' | 'metal' | 'stone'

const BRIDGE = { left: { x: 846, y: 590 }, right: { x: 1640, y: 556 }, arch: 14 }

/** Mitte der Brücke, auf der man geht. */
export function deckY(x: number): number {
  const { left, right, arch } = BRIDGE
  const t = Math.min(1, Math.max(0, (x - left.x) / (right.x - left.x)))
  return left.y + (right.y - left.y) * t - arch * Math.sin(t * Math.PI)
}

export const BRIDGE_ENDS = [BRIDGE.left.x, BRIDGE.right.x]

/** So gross ist eine Person, die an dieser Stelle auf dem Boden steht. */
export const personHeight = (y: number) => Math.max(16, (y - 265) * 0.36)

/** Platz, an dem die Zielperson erscheint und umhergeht. `height` ist ihre Grösse in Einheiten der Szene. */
export interface Spot extends Point {
  height: number
  /** Gebüsch, in das sie verletzt flieht. */
  coverX: number
  /** Höhe des Bodens rund um den Platz und auf dem Weg zum Gebüsch. */
  ground: (x: number) => number
}

export const groundAt = (spot: Spot, x: number) => spot.ground(x)

/** Wie weit vorne ein Platz liegt. Verdeckt wird die Person nur von dem, was gleich weit oder weiter vorne steht. */
export const depthOf = (spot: Spot) => spot.ground(spot.coverX)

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
  spot(1033, 90, () => 835),
  spot(888, 130, () => 712),
  spot(672, 1472, () => 755),
  spot(1280, 778, deckY),
  spot(652, 52, () => 627),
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

/** Verdeckt ein Gebüsch diesen Punkt? Gebüsche hinter `depth` zählen nicht. */
export const isCovered = (point: Point, depth = -Infinity) =>
  COVERS.some(
    (leaves, i) =>
      depthOf(SPOTS[i]) >= depth &&
      leaves.some(({ x, y, rx, ry }) => ((point.x - x) / rx) ** 2 + ((point.y - y) / ry) ** 2 <= 1),
  )
