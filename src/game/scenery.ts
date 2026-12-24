import { createRandom } from '../random.ts'
import {
  drawBarn,
  drawBarrel,
  drawBridge,
  drawBridgeRail,
  drawCabin,
  drawCrate,
  drawFarmhouse,
  drawFence,
  drawJeep,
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
  drawShadow,
  drawTree,
  OAK,
  OLIVE,
  SHRUB,
  type Foliage,
} from './plants.ts'
import { curve, heightAt, inside, type Point } from './shapes.ts'
import {
  BRIDGE_ENDS,
  CLIFF,
  COVERS,
  deckY,
  groundAt,
  HORIZON,
  MARGIN,
  personHeight,
  PLATEAU,
  RIVER,
  ROADS,
  SPOTS,
  WORLD,
  type Surface,
} from './terrain.ts'

type Random = () => number

const LEFT = -MARGIN
const RIGHT = WORLD.width + MARGIN
const BOTTOM = WORLD.height + MARGIN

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

function plateau(): Prop {
  const pen = new Pen(0.7)
  const front = list([1216, 358], [1290, 392], [1420, 414], [1560, 428], [RIGHT, 440])
  const surface = [...PLATEAU, ...curve(front).reverse(), ...curve(CLIFF.foot).reverse()]
  pen.fill([surface], { from: 240, to: 430, colors: ['#d8cd8d', '#cfc07a', '#c5b26b'] })
  pen.line([PLATEAU], 0.7, '#7d7a4a')
  return pen.prop('grass')
}

/** Felswand aus zwei Reihen Blöcken. Die vordere ist niedriger und verdeckt den Fuss der hinteren. */
function cliff(): Prop {
  const random = createRandom(34)
  const pen = new Pen(0.75)
  const [top, foot] = [curve(CLIFF.top), curve(CLIFF.foot)]
  pen.fill([[...top, ...[...foot].reverse()]], '#8d7663')
  const [from, to] = [CLIFF.top[0].x + 4, CLIFF.top[CLIFF.top.length - 1].x - 6]
  for (const [low, high] of [[0.15, 1], [0, 0.5]]) {
    let x = from + random() * 10
    while (x < to) {
      const width = (high === 1 ? 26 : 20) + random() * 22
      const center = Math.min(to, x + width / 2)
      const [ceiling, floor] = [heightAt(top, center), heightAt(foot, center)]
      const height = (floor - ceiling) * (high - low) * (0.85 + random() * 0.25)
      if (height > 5) drawBoulder(pen, center, floor - (floor - ceiling) * low, width * 0.62, height, random)
      x += width * 0.82
    }
  }
  return pen.prop('stone')
}

/** Kantiger Block: helle Oberseite, mittlere Vorderseite, rechte Flanke im Schatten. */
function drawBoulder(pen: Pen, x: number, y: number, half: number, height: number, random: Random): void {
  const stone = mix('#ab927a', random() < 0.5 ? '#c4a88a' : '#96806c', random() * 0.7)
  const at = (u: number, v: number) => ({
    x: x + (u + v * 0.22 + (random() - 0.5) * 0.16) * half,
    y: y - (v + (random() - 0.5) * 0.08) * height,
  })
  const [footLeft, footRight] = [at(-1.1, 0), at(0.95, 0)]
  const [left, shoulder] = [at(-1.05, 0.5), at(-0.82, 0.84)]
  const [peak, back] = [at(-0.25, 1), at(0.5, 0.96)]
  const [right, waist] = [at(0.9, 0.72), at(1.02, 0.35)]
  const [edge, edgeFoot] = [at(0.32, 0.74), at(0.4, 0)]
  const outline = [footLeft, left, shoulder, peak, back, right, waist, footRight]
  pen.fill([outline], stone)
  pen.fill([[shoulder, peak, back, right, edge]], mix(stone, '#f0dcb4', 0.5))
  pen.fill([[edge, right, waist, footRight, edgeFoot]], mix(stone, INK, 0.32))
  pen.line([outline], pen.ink, INK, { closed: true })
  pen.line([[shoulder, edge, right], [edge, edgeFoot]], pen.ink * 0.45, mix(stone, INK, 0.55))
  const cracks = Array.from({ length: 3 }, () => {
    const u = -0.8 + random() * 0.9
    const v = 0.35 + random() * 0.35
    return [at(u, v), at(u + 0.06, v - 0.14), at(u - 0.05, v - 0.28)]
  })
  pen.line(cracks, pen.ink * 0.45, mix(stone, INK, 0.6))
}

function river(): Prop[] {
  const random = createRandom(5)
  const bank = new Pen(0.8)
  bank.line([RIVER], 13, '#cdb283', { closed: true })
  bank.line([RIVER], 6, '#b2966b', { closed: true })
  const water = new Pen(0.8)
  water.fill([RIVER], { from: HORIZON, to: 600, colors: ['#c3d2c8', '#93b3b0', '#7aa1a3', '#6b9599'] })
  water.line([RIVER], 0.8, '#5b5240', { closed: true })
  // Ruhige Spiegelungen
  const streaks = (count: number, color: string) => {
    const polygons: Point[][] = []
    while (polygons.length < count) {
      const x = LEFT + random() * (RIGHT - LEFT)
      const y = HORIZON + random() * 310
      const length = 6 + (y - HORIZON) * 0.14 * (0.4 + random())
      const thick = 0.4 + (y - HORIZON) * 0.006
      if (![-1.1, 0, 1.1].every((side) => inside({ x: x + side * length, y }, RIVER))) continue
      polygons.push([{ x: x - length, y }, { x, y: y - thick }, { x: x + length, y: y + 0.4 }, { x, y: y + thick }])
    }
    water.fill(polygons, color, { smooth: true })
  }
  streaks(130, '#4f7f8455')
  streaks(110, '#dbe6d677')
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
      const y = 260 + random() * (BOTTOM - 260)
      const rx = (size * personHeight(y) * (0.5 + random())) / 50
      if (![-1.2, 1.2].every((side) => onRoad({ x: x + side * rx, y }) && onRoad({ x, y: y + side * rx * 0.3 }))) continue
      const [a, b] = [0.12 + random() * 0.2, 0.12 + random() * 0.2]
      polygons.push([{ x: x - rx, y }, { x: x - rx * 0.4, y: y - rx * a }, { x: x + rx * 0.6, y: y - rx * b }, { x: x + rx, y }, { x: x + rx * 0.3, y: y + rx * a }, { x: x - rx * 0.6, y: y + rx * b }])
    }
    pen.fill(polygons, color, { smooth: true })
  }
  flecks(150, 26, '#e8d0a266')
  flecks(130, 20, '#b8956055')
  flecks(160, 9, '#a07f5255')
  flecks(420, 1.7, '#8d7355')
  flecks(420, 1.3, '#efdcb4')
  return pen.prop('sand')
}

/** Flecken und Büschel im Gras, in Kacheln, damit das Zielfernrohr nur wenige davon zeichnet. */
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
    point.y > heightAt(PLATEAU_OR_PLAIN, point.x) + 2 && !inside(point, RIVER) && !inside(point, CLIFF_AREA) && !onRoad(point)

  for (let i = 0; i < 680; i++) {
    const x = LEFT + random() * (RIGHT - LEFT)
    const y = 262 + random() * (BOTTOM - 262)
    const rx = personHeight(y) * (0.5 + random() * 1.3)
    if (![-1, 0, 1].every((side) => isGrass({ x: x + side * rx, y }) && isGrass({ x, y: y + side * rx * 0.25 }))) continue
    const patch = Array.from({ length: 12 }, (_, j) => ({
      x: x + Math.cos(j * 0.524) * rx * (0.75 + random() * 0.3),
      y: y + Math.sin(j * 0.524) * rx * 0.2 * (0.6 + random() * 0.5),
    }))
    add(random() < 0.5 ? '#e3d18a55' : '#8f924b44', x, y, [patch])
  }
  for (let i = 0; i < 9900; i++) {
    const x = LEFT + random() * (RIGHT - LEFT)
    const y = 250 + random() ** 0.85 * (BOTTOM - 250)
    if (!isGrass({ x, y })) continue
    const tone = random()
    const color = tone < 0.4 ? '#8c8a45' : tone < 0.7 ? '#a99c52' : tone < 0.9 ? '#e2d08a' : '#6e7a3c'
    add(color, x, y, blades(x, y, personHeight(y) * (0.08 + random() * 0.13), 4, random))
  }
  // Gras wächst in den Weg hinein, damit der Rand nicht wie ausgeschnitten wirkt
  for (const road of ROADS) {
    for (const { x, y } of road) {
      for (let i = 0; i < 9; i++) {
        const spot = { x: x + (random() - 0.5) * 44, y: y + (random() - 0.5) * 9 }
        const height = personHeight(y) * (0.09 + random() * 0.12)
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

const PLATEAU_OR_PLAIN = [...list([LEFT - 1, 322], [500, 308], [836, 356]), ...PLATEAU]
const CLIFF_AREA = [...curve(CLIFF.top), ...curve(CLIFF.foot).reverse()]

/** Kleine Böschung vorne in der Wiese: Grasrand mit Erde darunter. */
function foreground(): Prop {
  const random = createRandom(77)
  const pen = new Pen(1.1)
  const rim = curve(list([740, 918], [800, 886], [900, 872], [1010, 878], [1090, 852], [1200, 846], [1330, 862], [1460, 846], [1600, 852], [RIGHT, 846]))
  const earth = rim.map(({ x, y }, i) => ({ x, y: y + 5 + 5 * Math.sin(i * 1.7) + random() * 5 }))
  pen.fill([[...rim, ...earth.reverse()]], '#8f6d47')
  pen.line([rim], 1.1, INK)
  for (const { x, y } of rim) {
    if (random() < 0.75) pen.fill(blades(x, y + 4, 12 + random() * 12, 6, random), random() < 0.5 ? '#8c8a45' : '#a99c52')
  }
  return pen.prop('grass')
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

  // Wald links
  tree(-160, 404, 268, OLIVE, 0.2)
  fir(-104, 402, 250, 0.16)
  tree(-66, 410, 226, OAK, 0.1)
  tree(-150, 640, 300, OAK, 0, 44)
  for (const [x, y, size] of [[-176, 424, 34], [-112, 428, 38], [-40, 426, 30], [-96, 652, 34], [-60, 760, 40], [-150, 800, 52]]) bush(x, y, size)
  tree(24, 404, 262, OAK, 0.24)
  tree(118, 396, 214, OLIVE, 0.2)
  fir(172, 398, 236, 0.16)
  tree(352, 392, 150, OLIVE, 0.16)
  fir(232, 404, 296)
  tree(296, 408, 206, OLIVE, 0.04)
  tree(60, 602, 344, OAK, 0, 60)
  for (const [x, y, size] of [[10, 420, 40], [96, 418, 34], [160, 424, 30], [288, 416, 26], [340, 412, 28], [398, 408, 24], [430, 402, 20], [488, 412, 18]]) bush(x, y, size)
  for (const [x, y, size] of [[8, 610, 40], [128, 604, 32], [24, 690, 44]]) bush(x, y, size)

  // Anhöhe
  tree(960, 256, 66, OLIVE, 0.16)
  fir(1226, 246, 108, 0.12)
  fir(1254, 246, 78, 0.2)
  for (const [x, y, size, haze] of [[1300, 250, 88, 0.36], [1366, 254, 126, 0.28], [1436, 258, 100, 0.34], [1500, 262, 134, 0.26], [1580, 268, 120, 0.3], [1660, 272, 140, 0.26]]) {
    tree(x, y, size, x % 4 ? OLIVE : OAK, haze, 14)
  }
  tree(1492, 300, 84, OLIVE, 0.08)
  fir(886, 372, 116, 0.06)
  tree(1556, 424, 224, OAK, 0, 44)
  tree(1740, 280, 128, OAK, 0.28, 14)
  tree(1724, 446, 210, OLIVE, 0, 40)
  for (const [x, y, size] of [[1660, 440, 24], [1690, 660, 38], [1770, 676, 46], [1780, 456, 34]]) bush(x, y, size)
  for (const [x, y, size] of [[926, 252, 10], [984, 252, 12], [1022, 254, 9], [1340, 262, 11], [1502, 306, 16], [1560, 300, 20], [1610, 306, 22], [858, 378, 18], [908, 386, 14], [1044, 394, 15], [1090, 392, 20], [1130, 388, 13], [1500, 424, 22], [1604, 436, 30], [1450, 414, 13], [1192, 300, 8]]) {
    bush(x, y, size, y < 320 ? OLIVE : SHRUB, y < 320 ? 0.1 : 0)
  }
  for (const [x, y, size] of [[766, 384, 9], [788, 387, 13], [874, 392, 9], [940, 400, 13], [968, 396, 21], [996, 402, 10], [1188, 262, 7], [1210, 264, 12], [1232, 266, 8], [1470, 332, 11], [1398, 470, 12], [1420, 474, 20], [1452, 478, 14], [1258, 344, 7]]) rock(x, y, size)

  // Wiese und Ufer
  for (const [x, y, size] of [[300, 452, 15], [328, 456, 22], [364, 458, 26], [400, 456, 20], [430, 452, 12], [262, 402, 12], [744, 560, 10], [776, 566, 21], [806, 570, 12], [870, 540, 15], [892, 543, 9], [1420, 592, 10], [480, 636, 9]]) rock(x, y, size)
  for (const [x, y, size] of [[880, 556, 13], [1404, 572, 22], [1540, 610, 34], [1590, 640, 40], [1498, 590, 20], [560, 440, 12], [1010, 560, 13], [752, 584, 12]]) bush(x, y, size)

  // Gebäude
  const front: [number, number] = [0.92, -0.23]
  const back: [number, number] = [-0.86, -0.25]
  place(504, 'wood', 0, (pen, random) => drawTower(pen, projection(602, 496, 20, [0.98, 0.07], [0.32, -0.3]), 7.6, random))
  place(252, 'wood', 0.06, (pen, random) => drawTower(pen, projection(1040, 250, 11.4, [0.98, 0.05], [0.3, -0.26]), 6.6, random))
  place(270, 'wood', 0.08, (pen, random) => drawCabin(pen, projection(1182, 262, 14, [0.86, -0.12], [-0.9, -0.1]), random))
  place(296, 'wood', 0.03, (pen, random) => drawCabin(pen, projection(1424, 296, 16, [0.86, -0.12], [-0.92, -0.1]), random))
  // Die Brücke führt in die Tiefe, darum hat sie keinen einzelnen Fusspunkt
  const bridge = new Pen(metre(420) * 0.034)
  drawBridge(bridge, BRIDGE_ENDS, deckY, createRandom(seed++))
  placed.push([420, bridge.prop('wood')])
  place(690, 'wood', 0, (pen, random) => drawFarmhouse(pen, projection(1190, 684, 28, [-0.88, -0.2], [0.92, -0.2]), random))
  place(776, 'wood', 0, (pen, random) => drawBarn(pen, projection(362, 776, 33, front, back), random))
  place(728, 'metal', 0, (pen) => drawJeep(pen, projection(1424, 728, 30, [-0.62, -0.3], [0.96, -0.24])))

  const crate = (x: number, y: number, size: number) =>
    place(y, 'wood', 0, (pen, random) => drawCrate(pen, projection(x, y, metre(y), front, back), size, random))
  crate(556, 742, 1.1)
  crate(536, 772, 1.15)
  crate(1330, 672, 0.95)
  crate(1286, 694, 0.85)
  crate(1520, 664, 0.9)
  crate(1160, 872, 1.35)
  crate(1204, 884, 1.15)
  const barrel = (x: number, y: number, color: string) =>
    place(y, 'metal', 0, (pen) => drawBarrel(pen, x, y, metre(y) * 1.1, color))
  barrel(258, 772, '#7d8580')
  barrel(284, 780, '#9a5340')
  barrel(1040, 676, '#7d8580')
  barrel(1262, 866, '#87917f')
  const sandbags = (x: number, y: number, perRow: number, rows: number) =>
    place(y, 'sand', 0, (pen, random) => drawSandbags(pen, x, y, metre(y), perRow, rows, random))
  sandbags(604, 792, 4, 4)
  sandbags(420, 864, 6, 4)
  sandbags(936, 664, 4, 4)
  sandbags(1120, 694, 3, 3)

  const fence = (...posts: [number, number][]) =>
    place(Math.max(...posts.map(([, y]) => y)), 'wood', 0, (pen, random) => drawFence(pen, list(...posts), metre(posts[0][1]), random))
  fence([LEFT, 668], [-40, 662], [40, 654], [104, 648], [160, 640])
  fence([536, 690], [580, 702], [612, 736])
  fence([1226, 878], [1300, 868], [1386, 850], [1476, 830], [1560, 806], [1660, 790])
  fence([1236, 252], [1262, 250], [1288, 254])
  fence([1436, 294], [1462, 290], [1490, 292], [1516, 288])

  // Vordergrund, hier steht nie jemand dahinter
  placed.push([850, foreground()])
  for (const [x, y, size] of [[20, 836, 58], [104, 872, 50], [-30, 900, 70], [1580, 846, 74], [1490, 880, 48], [1640, 900, 90]]) bush(x, y, size)
  rock(1372, 902, 64)
  rock(1212, 906, 26)
  rock(986, 908, 15)
  placed.push([905, tallGrass(LEFT, 210, 930, 110, 61)])
  placed.push([906, tallGrass(610, 940, 930, 62, 62)])
  placed.push([907, tallGrass(1440, RIGHT, 930, 120, 63)])
  return placed.sort(([a], [b]) => a - b).map(([, prop]) => prop)
}

export interface Glint extends Point {
  length: number
  phase: number
}

export interface Scenery {
  /** Von hinten nach vorne. */
  props: Prop[]
  /** Liegt vor der Person: das vordere Brückengeländer. */
  front: Prop
  /** Gebüsche zum Verstecken, in der Reihenfolge der Plätze. */
  covers: Prop[]
  /** Bewegtes Glitzern auf freiem Wasser. */
  glints: Glint[]
}

let scenery: Scenery | null = null

/** Die Landschaft entsteht beim ersten Zugriff und ist immer gleich. */
export const getScenery = (): Scenery => (scenery ??= createScenery())

function createScenery(): Scenery {
  const props = [
    mountains(),
    treeLine(LEFT, 780, (x) => 316 - x * 0.02, 34, 0.56, 21),
    treeLine(850, 960, () => 306, 20, 0.5, 22),
    plain(),
    treeLine(250, 640, (x) => 336 - (x - 250) * 0.02, 44, 0.34, 23),
    ...river(),
    treeLine(400, 500, (x) => 358 - (x - 400) * 0.08, 38, 0.18, 24),
    plateau(),
    cliff(),
    roads(),
    ...meadow(),
    ...objects(),
  ]
  const rail = new Pen(0.8)
  drawBridgeRail(rail, BRIDGE_ENDS, deckY)
  const covers = SPOTS.map((spot, i) => {
    const pen = new Pen((spot.height / 1.8) * 0.034)
    drawShadow(pen, spot.coverX, groundAt(spot, spot.coverX) + spot.height * 0.02, spot.height * 1.02, spot.height * 0.09)
    drawFoliage(pen, COVERS[i], SHRUB, createRandom(40 + i), 34)
    return { ...pen.prop('grass'), foot: groundAt(spot, spot.coverX) }
  })

  const random = createRandom(3)
  const glints: Glint[] = []
  while (glints.length < 170) {
    const x = LEFT + random() * (RIGHT - LEFT)
    const y = HORIZON + random() * 310
    const length = 4 + (y - HORIZON) * 0.07 * (0.5 + random())
    const isFree = [-1.3, 0, 1.3].every((side) => topmost(props, { x: x + side * length, y })?.surface === 'water')
    if (isFree) glints.push({ x, y, length, phase: random() * 6.283 })
  }
  return { props, front: rail.prop('wood'), covers, glints }
}

const topmost = (props: Prop[], point: Point) => props.findLast((prop) => hits(prop, point))

/** Was an dieser Stelle zu sehen ist, wenn dort keine Person steht. */
export function propAt(point: Point): Prop | undefined {
  const { props, front, covers } = getScenery()
  return topmost(covers, point) ?? topmost([front], point) ?? topmost(props, point)
}

/** Was ein Schuss an dieser Stelle trifft, wenn dort keine Person steht. */
export const surfaceAt = (point: Point): Surface => propAt(point)?.surface ?? 'sky'
