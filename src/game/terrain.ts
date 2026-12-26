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

/** Woraus die Deckung eines Gegners besteht. */
export type CoverKind = 'sandbags' | 'crates' | 'barrels'

/** Platz, an dem ein Gegner umhergeht. `height` ist seine Grösse in Einheiten der Szene. */
export interface Spot extends Point {
  height: number
  /** Hier geht er in Deckung, sobald geschossen wird. */
  coverX: number
  cover: CoverKind
  /** Höhe des Bodens rund um den Platz und auf dem Weg zur Deckung. */
  ground: (x: number) => number
}

export const groundAt = (spot: Spot, x: number) => spot.ground(x)

/** Wie weit vorne ein Platz liegt. Verdeckt wird ein Gegner nur von dem, was weiter vorne steht. */
export const depthOf = (spot: Spot) => spot.ground(spot.coverX)

/** Abstand der Deckung vor dem Gegner, in Körpergrössen. Kisten sind tiefer als Fässer. */
const COVER_FRONT: Record<CoverKind, number> = { sandbags: 0.07, barrels: 0.1, crates: 0.16 }

/** Wo die Deckung auf dem Boden steht. */
export const coverFoot = (spot: Spot) => depthOf(spot) + COVER_FRONT[spot.cover] * spot.height

const spot = (x: number, coverX: number, cover: CoverKind, ground: (x: number) => number): Spot => ({
  x,
  y: ground(x),
  height: personHeight(ground(x)),
  coverX,
  cover,
  ground,
})

/**
 * Jeder Gegner hat seinen Platz und seine Deckung, von vorne nach hinten. Zwischen Platz und Deckung steht
 * auf gleicher Höhe nichts, darum laufen sie sich nie in den Weg.
 */
export const SPOTS: Spot[] = [
  spot(890, 1262, 'sandbags', () => 835),
  spot(640, 330, 'crates', () => 755),
  spot(800, 1070, 'barrels', () => 712),
  spot(652, 440, 'crates', () => 627),
  spot(1280, 1010, 'sandbags', deckY),
]
