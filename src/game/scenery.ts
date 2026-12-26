import { createRandom } from '../random.ts'
import {
  drawBarn,
  drawBarrel,
  drawBridge,
  drawBridgeRail,
  drawCabin,
  drawCart,
  drawCrate,
  drawFarmhouse,
  drawFence,
  drawSandbags,
  drawTower,
  projection,
} from './buildings.ts'
import { hits, INK, mix, Pen, type Prop } from './pen.ts'
import {
  blades,
  drawBush,
  drawFir,
  drawFoliage,
  drawRock,
  drawTree,
  OAK,
  OLIVE,
  SHRUB,
  type Foliage,
} from './plants.ts'
import { curve, inside, type Point } from './shapes.ts'
import {
  BRIDGE_ENDS,
  coverFoot,
  deckY,
  HORIZON,
  MARGIN,
  personHeight,
  RIVER,
  ROADS,
  SPOTS,
  WORLD,
  type Spot,
  type Surface,
} from './terrain.ts'

type Random = () => number

const LEFT = -MARGIN
const RIGHT = WORLD.width + MARGIN
const BOTTOM = WORLD.height + MARGIN

/** Weiter vorne ist kein Wasser mehr. */
const RIVER_BOTTOM = 770

/** Grösse eines Meters auf dem Boden an dieser Stelle. */
const metre = (y: number) => personHeight(y) / 1.8

const list = (...points: [number, number][]): Point[] => points.map(([x, y]) => ({ x, y }))

function mountains(): Prop {
  const pen = new Pen(0.7)
  const range = (ridge: Point[], colors: string[]) => {
    const line = curve(ridge)
    const top = Math.min(...line.map(({ y }) => y))
    pen.fill([[...line, { x: line[line.length - 1].x, y: 330 }, { x: line[0].x, y: 330 }]], { from: top, to: 320, colors })
    pen.line([line], 0.8, mix(colors[0], INK, 0.3))
  }
  range(list([640, 262], [700, 214], [742, 202], [784, 192], [830, 203], [900, 222], [980, 232], [1080, 204], [1180, 226], [1300, 262]), ['#a3b9b4', '#c6d2c0'])
  range(list([LEFT, 214], [0, 196], [120, 190], [220, 196], [318, 184], [388, 172], [430, 161], [468, 158], [512, 168], [560, 187], [604, 190], [650, 206], [708, 232], [770, 250], [850, 272], [940, 296]), ['#7f9a80', '#a9b994', '#cbd0a4'])
  // Hänge im Schatten, rechts der Kuppen
  const slopes = [
    list([470, 160], [512, 170], [566, 192], [640, 226], [700, 262], [640, 258], [580, 236], [540, 212], [500, 204]),
    list([318, 186], [346, 196], [372, 222], [420, 250], [470, 284], [400, 276], [350, 246], [326, 220]),
    list([606, 192], [650, 208], [720, 240], [800, 270], [740, 268], [668, 238]),
    list([120, 192], [170, 204], [220, 232], [280, 270], [190, 262], [140, 226]),
  ]
  pen.fill(slopes, '#6f8d7444', { smooth: true })
  return pen.prop('sky')
}

/** Reihe ferner Bäume, nach hinten immer blasser. */
function treeLine(from: number, to: number, base: (x: number) => number, size: number, haze: number, seed: number): Prop {
  const random = createRandom(seed)
  const pen = new Pen(0.55, haze)
  const areas = []
  for (let x = from; x < to; x += size * (0.5 + random() * 0.4)) {
    const height = size * (0.7 + random() * 0.6)
    areas.push({ x, y: base(x) - height * 0.55, rx: size * (0.42 + random() * 0.2), ry: height * 0.6 })
    areas.push({ x: x + size * 0.2, y: base(x) - height * 0.12, rx: size * 0.5, ry: height * 0.36 })
  }
  drawFoliage(pen, areas, OAK, random, 8)
  return pen.prop('grass')
}

const onRoad = (point: Point) => ROADS.some((road) => inside(point, road))

function plain(): Prop {
  const pen = new Pen(1)
  const edge = list([LEFT, 318], [200, 312], [500, 304], [800, HORIZON], [1000, HORIZON], [RIGHT, 300])
  pen.fill([[...edge, { x: RIGHT, y: BOTTOM }, { x: LEFT, y: BOTTOM }]], {
    from: HORIZON,
    to: 900,
    colors: ['#c9cb98', '#cfc07c', '#c8b36c', '#bda55f', '#a99655'],
  })
  // Sanfte Bodenwellen
  const waves = ([[250, 500, 230, 22], [180, 560, 260, 16], [560, 620, 120, 14], [1010, 610, 170, 18], [900, 800, 300, 26], [1500, 640, 200, 22], [300, 850, 260, 20]] as const).map(([x, y, rx, ry]) =>
    list([x - rx, y], [x - rx * 0.5, y - ry], [x + rx * 0.3, y - ry * 0.8], [x + rx, y + ry * 0.2], [x + rx * 0.4, y + ry * 0.7], [x - rx * 0.4, y + ry * 0.6]),
  )
  pen.fill(waves, '#8f8d4a30', { smooth: true })
  pen.fill(waves.map((wave) => wave.map(({ x, y }) => ({ x: x + 60, y: y + 34 }))), '#ecd99440', { smooth: true })
  return pen.prop('grass')
}

function river(): Prop[] {
  const random = createRandom(5)
  const bank = new Pen(0.8)
  bank.line([RIVER], 13, '#cdb283', { closed: true })
  bank.line([RIVER], 6, '#b2966b', { closed: true })
  const water = new Pen(0.8)
  water.fill([RIVER], { from: HORIZON, to: 760, colors: ['#c3d2c8', '#93b3b0', '#7aa1a3', '#6b9599'] })
  water.line([RIVER], 0.8, '#5b5240', { closed: true })
  // Ruhige Spiegelungen
  const streaks = (count: number, color: string) => {
    const polygons: Point[][] = []
    while (polygons.length < count) {
      const x = LEFT + random() * (RIGHT - LEFT)
      const y = HORIZON + random() * (RIVER_BOTTOM - HORIZON)
      const length = 6 + (y - HORIZON) * 0.14 * (0.4 + random())
      const thick = 0.4 + (y - HORIZON) * 0.006
      if (![-1.1, 0, 1.1].every((side) => inside({ x: x + side * length, y }, RIVER))) continue
      polygons.push([{ x: x - length, y }, { x, y: y - thick }, { x: x + length, y: y + 0.4 }, { x, y: y + thick }])
    }
    water.fill(polygons, color, { smooth: true })
  }
  streaks(170, '#4f7f8455')
  streaks(150, '#dbe6d677')
  return [bank.prop('sand'), water.prop('water')]
}

function roads(): Prop {
  const random = createRandom(8)
  const pen = new Pen(1)
  pen.line(ROADS, 5, '#a8935a66', { closed: true })
  pen.fill(ROADS, '#d9bc8b')
  // Hellere und dunklere Flecken, Spurrillen und Steinchen
  const flecks = (count: number, size: number, color: string) => {
    const polygons: Point[][] = []
    for (let i = 0; i < count * 14 && polygons.length < count; i++) {
      const x = LEFT + random() * (RIGHT - LEFT)
      const y = HORIZON + random() * (BOTTOM - HORIZON)
      const rx = (size * personHeight(y) * (0.5 + random())) / 50
      if (![-1.2, 1.2].every((side) => onRoad({ x: x + side * rx, y }) && onRoad({ x, y: y + side * rx * 0.3 }))) continue
      const [a, b] = [0.12 + random() * 0.2, 0.12 + random() * 0.2]
      polygons.push([{ x: x - rx, y }, { x: x - rx * 0.4, y: y - rx * a }, { x: x + rx * 0.6, y: y - rx * b }, { x: x + rx, y }, { x: x + rx * 0.3, y: y + rx * a }, { x: x - rx * 0.6, y: y + rx * b }])
    }
    pen.fill(polygons, color, { smooth: true })
  }
  flecks(110, 26, '#e8d0a266')
  flecks(100, 20, '#b8956055')
  flecks(130, 9, '#a07f5255')
  flecks(420, 1.7, '#8d7355')
  flecks(420, 1.3, '#efdcb4')
  return pen.prop('sand')
}

/** Flecken und Büschel im Gras, in Kacheln, damit die Nahaufnahme nur wenige davon zeichnet. */
function meadow(): Prop[] {
  const random = createRandom(11)
  const size = 100
  const tiles = new Map<string, Record<string, Point[][]>>()
  const add = (color: string, x: number, y: number, polygons: Point[][]) => {
    const key = `${Math.floor(y / size)}/${Math.floor(x / size)}`
    const tile = tiles.get(key) ?? {}
    tiles.set(key, tile)
    ;(tile[color] ??= []).push(...polygons)
  }
  const isGrass = (point: Point) =>
    point.y > HORIZON + 14 && !inside(point, RIVER) && !onRoad(point)

  for (let i = 0; i < 420; i++) {
    const x = LEFT + random() * (RIGHT - LEFT)
    const y = HORIZON + random() * (BOTTOM - HORIZON)
    const rx = personHeight(y) * (0.5 + random() * 1.3)
    if (![-1, 0, 1].every((side) => isGrass({ x: x + side * rx, y }) && isGrass({ x, y: y + side * rx * 0.25 }))) continue
    const patch = Array.from({ length: 12 }, (_, j) => ({
      x: x + Math.cos(j * 0.524) * rx * (0.75 + random() * 0.3),
      y: y + Math.sin(j * 0.524) * rx * 0.2 * (0.6 + random() * 0.5),
    }))
    add(random() < 0.5 ? '#e3d18a55' : '#8f924b44', x, y, [patch])
  }
  for (let i = 0; i < 5200; i++) {
    const x = LEFT + random() * (RIGHT - LEFT)
    const y = HORIZON + random() ** 0.9 * (BOTTOM - HORIZON)
    if (!isGrass({ x, y })) continue
    const tone = random()
    const color = tone < 0.4 ? '#8c8a45' : tone < 0.7 ? '#a99c52' : tone < 0.9 ? '#e2d08a' : '#6e7a3c'
    add(color, x, y, blades(x, y, personHeight(y) * (0.06 + random() * 0.1), 4, random))
  }
  // Gras wächst in den Weg hinein, damit der Rand nicht wie ausgeschnitten wirkt
  for (const road of ROADS) {
    for (const { x, y } of road) {
      for (let i = 0; i < 9; i++) {
        const spot = { x: x + (random() - 0.5) * 44, y: y + (random() - 0.5) * 9 }
        const height = personHeight(y) * (0.06 + random() * 0.09)
        const isEdge = onRoad({ x: spot.x, y: spot.y + 4 }) !== onRoad({ x: spot.x, y: spot.y - 4 })
        if (isEdge && !inside(spot, RIVER)) add(random() < 0.5 ? '#a99c52' : '#8c8a45', spot.x, spot.y, blades(spot.x, spot.y + 1, height, 5, random))
      }
    }
  }
  return [...tiles.values()].map((colors) => {
    const pen = new Pen(1)
    for (const [color, polygons] of Object.entries(colors)) pen.fill(polygons, color, { smooth: color.length > 7 })
    return pen.prop('grass')
  })
}

/** Hohes Gras vorne in den Ecken. */
function tallGrass(from: number, to: number, y: number, height: number, seed: number): Prop {
  const random = createRandom(seed)
  const pen = new Pen(0.8)
  // Verschieden weit vorne, sonst endet das Gras unten in einer geraden Kante
  const feet: Point[] = []
  for (let x = from; x < to; x += height * 0.09) feet.push({ x, y: y + random() * height * 0.7 })
  for (const foot of feet.sort((a, b) => a.y - b.y)) {
    const tuft = blades(foot.x, foot.y, height * (0.6 + random() * 0.6), 5, random)
    pen.fill(tuft, ['#5c6b34', '#748040', '#8f954a', '#a8a556'][Math.floor(random() * 4)])
    pen.line(tuft, 0.4, '#3f4a26', { closed: true })
  }
  return pen.prop('grass')
}

/** Grösse eines Meters auf der Brücke. */
const BRIDGE_METRE = metre(575)

type Placed = [depth: number, prop: Prop]

/** Alles, was auf dem Boden steht. Zeichnet von hinten nach vorne nach der Höhe des Fusspunkts. */
function objects(): Prop[] {
  const placed: Placed[] = []
  let seed = 100
  const place = (y: number, surface: Surface, haze: number, draw: (pen: Pen, random: Random) => void) => {
    const pen = new Pen(metre(y) * 0.034, haze)
    draw(pen, createRandom(seed++))
    placed.push([y, { ...pen.prop(surface), foot: y }])
  }
  const tree = (x: number, y: number, size: number, colors: Foliage, haze = 0, detail = 26) =>
    place(y, 'grass', haze, (pen, random) => drawTree(pen, x, y, size, colors, random, detail))
  const fir = (x: number, y: number, size: number, haze = 0) =>
    place(y, 'grass', haze, (pen, random) => drawFir(pen, x, y, size, random))
  const bush = (x: number, y: number, size: number, colors = SHRUB, haze = 0) =>
    place(y, 'grass', haze, (pen, random) => drawBush(pen, x, y, size, colors, random))
  const rock = (x: number, y: number, size: number) =>
    place(y, 'stone', 0, (pen, random) => drawRock(pen, x, y, size, random))

  // Wald hinter der Scheune
  for (const [x, y, size, haze] of [[-150, 452, 330, 0.12], [-40, 440, 290, 0.16], [70, 446, 316, 0.12], [178, 430, 262, 0.18], [560, 414, 190, 0.22], [648, 392, 150, 0.28]]) {
    tree(x, y, size, x % 4 ? OLIVE : OAK, haze, 24)
  }
  fir(262, 432, 320, 0.14)
  fir(610, 418, 236, 0.16)
  fir(500, 408, 214, 0.24)
  for (const [x, y, size] of [[560, 432, 30], [606, 452, 34], [660, 500, 24], [520, 428, 26], [694, 540, 20]]) bush(x, y, size)

  // Auf der anderen Seite des Flusses
  for (const [x, y, size, haze] of [[1010, 372, 96, 0.4], [1082, 384, 124, 0.34], [1500, 420, 230, 0.24], [1610, 438, 270, 0.2], [1720, 452, 300, 0.16]]) {
    tree(x, y, size, x % 4 ? OLIVE : OAK, haze, 20)
  }
  fir(1140, 398, 190, 0.26)
  fir(1184, 404, 156, 0.3)
  fir(1040, 392, 128, 0.32)
  for (const [x, y, size] of [[888, 400, 10], [900, 440, 13], [952, 482, 17], [1012, 506, 15], [1412, 540, 26], [1530, 548, 24], [1664, 566, 34]]) bush(x, y, size, SHRUB, 0.04)
  for (const [x, y, size] of [[868, 446, 9], [930, 478, 11], [1096, 530, 13], [1118, 534, 9], [1300, 546, 11]]) rock(x, y, size)
  place(452, 'wood', 0.08, (pen, random) => drawTower(pen, projection(972, 440, metre(440), [0.98, 0.06], [0.32, -0.28]), 4.6, random))
  place(414, 'wood', 0.2, (pen, random) => drawCabin(pen, projection(1236, 414, metre(414), [0.86, -0.12], [-0.9, -0.1]), random))
  place(524, 'wood', 0.02, (pen, random) => drawFarmhouse(pen, projection(1322, 512, metre(512), [-0.88, -0.18], [0.92, -0.18]), random))

  // Die Brücke führt über den Fluss, darum hat sie keinen einzelnen Fusspunkt
  const bridge = new Pen(BRIDGE_METRE * 0.026)
  drawBridge(bridge, BRIDGE_ENDS, deckY, BRIDGE_METRE, createRandom(seed++))
  placed.push([575, bridge.prop('wood')])

  // Hof
  const front: [number, number] = [0.92, -0.2]
  const back: [number, number] = [-0.86, -0.22]
  place(600, 'wood', 0, (pen, random) => drawBarn(pen, projection(306, 600, metre(600), front, back), random))
  const crate = (x: number, y: number, size: number) =>
    place(y, 'wood', 0, (pen, random) => drawCrate(pen, projection(x, y, metre(y), front, back), size, random))
  const barrel = (x: number, y: number, color: string) =>
    place(y, 'metal', 0, (pen) => drawBarrel(pen, x, y, metre(y) * 1.1, color))
  const sandbags = (x: number, y: number, perRow: number, rows: number) =>
    place(y, 'sand', 0, (pen, random) => drawSandbags(pen, x, y, metre(y), perRow, rows, random))
  const fence = (...posts: [number, number][]) =>
    place(Math.max(...posts.map(([, y]) => y)), 'wood', 0, (pen, random) => drawFence(pen, list(...posts), metre(posts[0][1]), random))
  crate(690, 578, 0.95)
  crate(642, 596, 0.8)
  barrel(596, 592, '#7d8580')
  barrel(568, 598, '#9a5340')
  fence([1006, 424], [1050, 420], [1100, 422], [1150, 428])
  place(622, 'wood', 0, (pen, random) => drawCart(pen, projection(300, 618, metre(618), [0.8, -0.2], [-0.94, -0.12]), random))
  sandbags(1064, 502, 5, 3)
  for (const [x, y, size] of [[1130, 684, 10], [1012, 660, 9], [1272, 708, 14], [1420, 726, 12]]) rock(x, y, size)
  for (const [x, y, size] of [[1238, 712, 20], [946, 640, 12]]) bush(x, y, size)

  for (const [x, y, size] of [[52, 650, 120], [90, 716, 150], [1500, 762, 170]]) bush(x, y, size)

  // Vordergrund, hier steht nie jemand dahinter
  tree(1800, 830, 600, OAK, 0, 60)
  for (const [x, y, size] of [[1590, 868, 60], [1660, 900, 90], [-20, 880, 84], [60, 916, 60]]) bush(x, y, size)
  rock(470, 896, 30)
  rock(528, 902, 16)
  rock(1180, 900, 24)
  placed.push([905, tallGrass(LEFT, 330, 936, 100, 61)])
  placed.push([906, tallGrass(560, 900, 946, 60, 62)])
  placed.push([907, tallGrass(1420, RIGHT, 936, 104, 63)])
  return placed.sort(([a], [b]) => a - b).map(([, prop]) => prop)
}

export interface Glint extends Point {
  length: number
  phase: number
}

/** Was Gegner verdecken kann: ihre Deckungen und das vordere Brückengeländer. */
export interface Screen extends Prop {
  foot: number
  /** Hält Kugeln auf. Zwischen den Latten des Geländers fliegen sie durch. */
  solid: boolean
}

export interface Scenery {
  /** Von hinten nach vorne. */
  props: Prop[]
  /** Von hinten nach vorne. */
  screens: Screen[]
  /** Bewegtes Glitzern auf freiem Wasser. */
  glints: Glint[]
}

let scenery: Scenery | null = null

/** Die Landschaft entsteht beim ersten Zugriff und ist immer gleich. */
export const getScenery = (): Scenery => (scenery ??= createScenery())

/** Deckung eines Gegners: Geduckt verschwindet er dahinter, stehend schaut er mit Kopf und Brust hervor. */
function createCover(spot: Spot, i: number): Screen {
  const { coverX: x, cover, height } = spot
  const y = coverFoot(spot)
  const scale = height / 1.8
  const pen = new Pen(scale * 0.03)
  const random = createRandom(40 + i)
  if (cover === 'sandbags') drawSandbags(pen, x - 0.12 * scale, y, scale * 1.02, 4, 4, random, 0.34)
  else if (cover === 'crates') drawCrate(pen, projection(x, y, scale, [0.92, -0.2], [-0.86, -0.22]), 0.96, random)
  else for (const side of [-0.76, 0.76, 0]) drawBarrel(pen, x + side * scale, y + (side === 0 ? 0.04 * scale : 0), scale * 1.18, side === 0 ? '#9a5340' : '#7d8580')
  const surface = { sandbags: 'sand', crates: 'wood', barrels: 'metal' } as const
  return { ...pen.prop(surface[cover]), foot: y, solid: true }
}

function createScenery(): Scenery {
  const props = [
    mountains(),
    treeLine(LEFT, 780, (x) => 322 - x * 0.016, 40, 0.5, 21),
    treeLine(860, RIGHT, (x) => 306 + (x - 860) * 0.014, 34, 0.5, 22),
    plain(),
    treeLine(LEFT, 720, (x) => 356 - x * 0.02, 60, 0.34, 23),
    ...river(),
    treeLine(960, RIGHT, (x) => 334 + (x - 960) * 0.03, 50, 0.38, 24),
    roads(),
    ...meadow(),
    ...objects(),
  ]
  const rail = new Pen(BRIDGE_METRE * 0.026)
  drawBridgeRail(rail, BRIDGE_ENDS, deckY, BRIDGE_METRE)
  const screens = SPOTS.map(createCover)
  screens.push({ ...rail.prop('wood'), foot: Math.max(...BRIDGE_ENDS.map(deckY)) + 1, solid: false })
  screens.sort((a, b) => a.foot - b.foot)

  const random = createRandom(3)
  const glints: Glint[] = []
  while (glints.length < 200) {
    const x = LEFT + random() * (RIGHT - LEFT)
    const y = HORIZON + random() * (RIVER_BOTTOM - HORIZON)
    const length = 4 + (y - HORIZON) * 0.07 * (0.5 + random())
    const isFree = [-1.3, 0, 1.3].every((side) => topmost(props, { x: x + side * length, y })?.surface === 'water')
    if (isFree) glints.push({ x, y, length, phase: random() * 6.283 })
  }
  return { props, screens, glints }
}

const topmost = (props: Prop[], point: Point) => props.findLast((prop) => hits(prop, point))

/** Was an dieser Stelle zu sehen ist, wenn dort keine Person steht. */
export function propAt(point: Point): Prop | undefined {
  const { props, screens } = getScenery()
  return topmost(screens, point) ?? topmost(props, point)
}

/** Was ein Schuss an dieser Stelle trifft, wenn dort keine Person steht. */
export const surfaceAt = (point: Point): Surface => propAt(point)?.surface ?? 'sky'

/** Hält eine Deckung den Schuss auf, bevor er in dieser Tiefe ankommt? */
export const isCovered = (point: Point, depth: number): boolean =>
  getScenery().screens.some((screen) => screen.solid && screen.foot > depth && hits(screen, point))
