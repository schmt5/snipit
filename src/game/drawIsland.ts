import { createRandom } from '../random.ts'
import { beachTop, HORIZON, hillTop, ISLAND, SPOTS, waterLine, WORLD, type Point } from './island.ts'

type Context = CanvasRenderingContext2D

/** So weit reicht die Landschaft über die Szene hinaus, damit im Zielfernrohr nie ein Rand kommt. */
const MARGIN = 120
const LEFT = -MARGIN
const RIGHT = WORLD.width + MARGIN
const BOTTOM = WORLD.height + MARGIN

interface Patch {
  path: Path2D
  fill: string
}

interface Palm extends Point {
  size: number
  lean: number
}

const PALMS: Palm[] = [
  { x: 292, y: 588, size: 118, lean: -0.35 },
  { x: 338, y: 580, size: 92, lean: 0.25 },
  { x: 560, y: 590, size: 124, lean: 0.3 },
  { x: 962, y: 588, size: 116, lean: -0.3 },
  { x: 1010, y: 582, size: 90, lean: 0.2 },
  { x: 1262, y: 584, size: 112, lean: 0.35 },
  { x: 470, y: 470, size: 52, lean: -0.2 },
  { x: 735, y: 452, size: 48, lean: 0.25 },
  { x: 1100, y: 512, size: 56, lean: 0.2 },
]

/** Sichtbarer Ausschnitt der Szene. */
export interface Frame {
  left: number
  right: number
  zoom: number
}

/** Senkrechter Streifen der Insel. Im Zielfernrohr werden nur die sichtbaren gezeichnet. */
interface Strip {
  sand: Patch[]
  bushes: Patch[]
  tufts: Patch[]
}

const STRIP_WIDTH = 80
/** So weit ragen Büsche höchstens in den Nachbarstreifen. */
const OVERHANG = 24

interface Scenery {
  distantIslands: Patch[]
  hill: Path2D
  beach: Path2D
  wetSand: Path2D
  strips: Strip[]
  rocks: Patch[]
  waves: { x: number; y: number; length: number; phase: number }[]
}

let scenery: Scenery | null = null

function outline(from: number, to: number, top: (x: number) => number, bottom: (x: number) => number) {
  const path = new Path2D()
  for (let x = from; x <= to; x += 2) path.lineTo(x, top(x))
  for (let x = to; x >= from; x -= 2) path.lineTo(x, bottom(x))
  path.closePath()
  return path
}

const farFromSpots = (x: number, y: number, distance: number) =>
  SPOTS.every((spot) => Math.hypot(spot.x - x, spot.y - spot.height / 2 - y) > distance)

/** Verteilt kleine Formen zufällig, aber immer gleich, nach Farben zusammengefasst. */
function createScenery(): Scenery {
  const random = createRandom(11)
  const between = (min: number, max: number) => min + random() * (max - min)
  const patches = (fills: string[]): Patch[] => fills.map((fill) => ({ fill, path: new Path2D() }))
  const strips = Array.from({ length: Math.ceil(WORLD.width / STRIP_WIDTH) }, () => ({
    sand: patches(['#d9bd84', '#f7e6b8', '#c4a26c', '#b98f63']),
    bushes: patches(['#3f7a45', '#356b3e', '#4b8a4c', '#2d5d38', '#5a9853']),
    tufts: patches(['#79b35f', '#2f6138', '#a5c46a']),
  }))
  const pick = (kind: keyof Strip, x: number) => {
    const list = strips[Math.floor(x / STRIP_WIDTH)][kind]
    return list[Math.floor(random() * list.length)].path
  }
  const blob = (path: Path2D, x: number, y: number, rx: number, ry: number) => {
    path.moveTo(x + rx, y)
    path.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI)
  }

  for (let i = 0; i < 520; i++) {
    const x = between(ISLAND.left + 60, ISLAND.right - 60)
    const y = between(hillTop(x), beachTop(x))
    const size = 3 + ((y - 330) / 230) * 9 * between(0.5, 1.2)
    if (y - size < hillTop(x) + 3 || !farFromSpots(x, y, size + 22)) continue
    const path = pick('bushes', x)
    for (let j = 0; j < 4; j++) {
      blob(path, x + between(-1, 1) * size, y + between(-0.4, 0.3) * size, size * 0.6, size * 0.5)
    }
  }

  for (let i = 0; i < 1500; i++) {
    const x = between(ISLAND.left + 40, ISLAND.right - 40)
    const y = between(hillTop(x) + 1, beachTop(x) + 3)
    const height = between(1.5, 4.5)
    const path = pick('tufts', x)
    for (const side of [-0.9, 0, 0.9]) {
      path.moveTo(x + side * 0.6 - 0.25, y)
      path.lineTo(x + side * 1.6, y - height)
      path.lineTo(x + side * 0.6 + 0.25, y)
    }
  }

  for (let i = 0; i < 1300; i++) {
    const x = between(ISLAND.left + 20, ISLAND.right - 20)
    const y = between(beachTop(x) + 2, waterLine(x) - 4)
    if (y < beachTop(x) + 1) continue
    blob(pick('sand', x), x, y, between(0.3, 1.6), between(0.2, 0.5))
  }

  const rocks = patches(['#6f6a6c', '#898284', '#57535a'])
  for (const [x, y, size] of [
    [668, 612, 11],
    [684, 616, 7],
    [1340, 592, 14],
    [1322, 598, 8],
    [232, 602, 12],
    [896, 648, 8],
    [1206, 634, 9],
  ]) {
    blob(rocks[2].path, x, y, size * 1.15, size * 0.42)
    blob(rocks[0].path, x, y - size * 0.35, size, size * 0.62)
    blob(rocks[1].path, x - size * 0.2, y - size * 0.55, size * 0.62, size * 0.34)
  }

  const waves = Array.from({ length: 420 }, () => {
    const depth = random() ** 1.6
    return {
      x: between(LEFT, RIGHT),
      y: HORIZON + 4 + depth * (BOTTOM - HORIZON),
      length: 5 + depth * 46,
      phase: random() * 2 * Math.PI,
    }
  })

  return {
    distantIslands: [
      { fill: '#9dbdd0', path: outline(60, 420, (x) => HORIZON - 34 * Math.sin(((x - 60) / 360) * Math.PI) ** 2, () => HORIZON) },
      { fill: '#8fb2c8', path: outline(1240, 1690, (x) => HORIZON - 52 * Math.sin(((x - 1240) / 450) * Math.PI) ** 2 - 4 * Math.sin(x / 22), () => HORIZON) },
    ],
    hill: outline(ISLAND.left, ISLAND.right, hillTop, (x) => beachTop(x) + 1),
    beach: outline(ISLAND.left, ISLAND.right, beachTop, waterLine),
    wetSand: outline(ISLAND.left, ISLAND.right, (x) => Math.max(beachTop(x), waterLine(x) - 9), waterLine),
    strips,
    rocks,
    waves,
  }
}

function fillAll(ctx: Context, patches: Patch[]): void {
  for (const { path, fill } of patches) {
    ctx.fillStyle = fill
    ctx.fill(path)
  }
}

function verticalGradient(ctx: Context, from: number, to: number, ...colors: string[]) {
  const gradient = ctx.createLinearGradient(0, from, 0, to)
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color))
  return gradient
}

export function drawIsland(ctx: Context, time: number, frame: Frame): void {
  scenery ??= createScenery()
  const { distantIslands, waves } = scenery

  ctx.fillStyle = verticalGradient(ctx, 0, HORIZON, '#4f9fd6', '#8fc7e6', '#e6f1ec')
  ctx.fillRect(LEFT, -MARGIN, RIGHT - LEFT, HORIZON + MARGIN)
  drawClouds(ctx, time)
  drawGulls(ctx, time)
  fillAll(ctx, distantIslands)

  ctx.fillStyle = verticalGradient(ctx, HORIZON, WORLD.height, '#7fbfd3', '#2f8fb3', '#1a6a94')
  ctx.fillRect(LEFT, HORIZON, RIGHT - LEFT, BOTTOM - HORIZON)
  drawWaves(ctx, waves, time, frame)
  drawShallows(ctx, time, frame)

  // Vergrössert würde das Zwischenbild unscharf, dafür ist dann nur wenig sichtbar
  if (frame.zoom < 1.5) ctx.drawImage(landImage(ctx.canvas.width, scenery), 0, 0, WORLD.width, WORLD.height)
  else drawLand(ctx, scenery, frame)
  for (const palm of PALMS) {
    if (palm.x + palm.size > frame.left && palm.x - palm.size < frame.right) drawPalm(ctx, palm, time)
  }
}

let land: HTMLCanvasElement | null = null

/** Alles, was sich auf der Insel nicht bewegt, als fertiges Bild in Bildschirmauflösung. */
function landImage(width: number, scenery: Scenery): HTMLCanvasElement {
  if (land?.width === width) return land
  land = document.createElement('canvas')
  land.width = width
  land.height = Math.round((width * WORLD.height) / WORLD.width)
  const ctx = land.getContext('2d')!
  ctx.scale(width / WORLD.width, width / WORLD.width)
  drawLand(ctx, scenery, { left: 0, right: WORLD.width, zoom: 1 })
  return land
}

function drawLand(ctx: Context, scenery: Scenery, { left, right }: Frame): void {
  const { hill, beach, wetSand, strips, rocks } = scenery
  const visible = strips.filter(
    (_, i) => (i + 1) * STRIP_WIDTH + OVERHANG > left && i * STRIP_WIDTH - OVERHANG < right,
  )
  ctx.fillStyle = '#ecd6a0'
  ctx.fill(beach)
  ctx.fillStyle = '#cdb07c'
  ctx.fill(wetSand)
  for (const { sand } of visible) fillAll(ctx, sand)
  ctx.fillStyle = verticalGradient(ctx, 330, 570, '#6fa75a', '#4a8a4b', '#3d7643')
  ctx.fill(hill)
  for (const { bushes } of visible) fillAll(ctx, bushes)
  for (const { tufts } of visible) fillAll(ctx, tufts)
  fillAll(ctx, rocks)
}

function drawClouds(ctx: Context, time: number): void {
  ctx.fillStyle = 'rgb(255 255 255 / 0.5)'
  for (const [x, y, size, speed] of [
    [260, 120, 60, 1.4],
    [820, 70, 80, 1],
    [1320, 180, 52, 1.8],
  ]) {
    const cx = LEFT + ((x - LEFT + time * speed) % (RIGHT - LEFT))
    ctx.beginPath()
    for (const [dx, dy, r] of [[-1, 0.1, 0.5], [-0.3, -0.12, 0.7], [0.5, 0, 0.6], [1.2, 0.14, 0.4]]) {
      ctx.moveTo(cx + (dx + r) * size, y + dy * size)
      ctx.ellipse(cx + dx * size, y + dy * size, r * size, r * size * 0.42, 0, 0, 2 * Math.PI)
    }
    ctx.fill()
  }
}

function drawGulls(ctx: Context, time: number): void {
  ctx.strokeStyle = '#4b5a68'
  ctx.lineWidth = 1.3
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (let i = 0; i < 3; i++) {
    const angle = time * 0.16 + i * 0.35
    const x = 930 + Math.cos(angle) * (210 + i * 26)
    const y = 215 + Math.sin(angle * 1.7) * 28 + i * 13
    const wing = 7 + Math.sin(time * 6 + i * 2) * 2.5
    ctx.moveTo(x - 8, y - wing + 4)
    ctx.quadraticCurveTo(x - 3, y - wing, x, y)
    ctx.quadraticCurveTo(x + 3, y - wing, x + 8, y - wing + 4)
  }
  ctx.stroke()
}

function drawWaves(ctx: Context, waves: Scenery['waves'], time: number, { left, right }: Frame): void {
  ctx.fillStyle = 'rgb(255 255 255 / 0.3)'
  ctx.beginPath()
  for (const { x, y, length, phase } of waves) {
    if (x + length < left || x - length > right) continue
    const swell = 0.5 + 0.5 * Math.sin(time * 0.9 + phase)
    if (swell < 0.1) continue
    const cx = x + Math.sin(time * 0.35 + phase) * length * 0.4
    ctx.moveTo(cx + (length / 2) * swell, y)
    ctx.ellipse(cx, y, (length / 2) * swell, 0.35 + length * 0.022, 0, 0, 2 * Math.PI)
  }
  ctx.fill()
}

function drawShallows(ctx: Context, time: number, frame: Frame): void {
  const line = (offset: number) => {
    ctx.beginPath()
    const from = Math.max(ISLAND.left - 14, Math.floor(frame.left / 6) * 6 - 24)
    const to = Math.min(ISLAND.right + 14, frame.right + 24)
    for (let x = from; x <= to; x += 6) {
      ctx.lineTo(x, waterLine(x) + offset + Math.sin(x / 17 + time * 0.8) * 1.2)
    }
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  line(4)
  ctx.lineWidth = 40
  ctx.strokeStyle = 'rgb(130 215 210 / 0.28)'
  ctx.stroke()
  ctx.lineWidth = 20
  ctx.stroke()
  const wash = Math.sin(time * 0.55)
  line(3 + wash * 2)
  ctx.lineWidth = 3.4
  ctx.strokeStyle = 'rgb(255 255 255 / 0.85)'
  ctx.stroke()
  line(12 - wash * 2.5)
  ctx.lineWidth = 1.3
  ctx.strokeStyle = 'rgb(255 255 255 / 0.5)'
  ctx.stroke()
}

function drawPalm(ctx: Context, { x, y, size, lean }: Palm, time: number): void {
  const wind = Math.sin(time * 0.9 + x) * 0.012 + 0.01
  const top = { x: x + (lean + wind) * size, y: y - size }
  const bend = { x: x + lean * size * 0.15, y: y - size * 0.55 }
  const base = size * 0.045
  ctx.fillStyle = '#7b5b40'
  ctx.beginPath()
  ctx.moveTo(x - base, y)
  ctx.quadraticCurveTo(bend.x - base * 0.7, bend.y, top.x - base * 0.45, top.y)
  ctx.lineTo(top.x + base * 0.45, top.y)
  ctx.quadraticCurveTo(bend.x + base * 0.7, bend.y, x + base, y)
  ctx.fill()

  const leaves = [-2.9, -2.35, -1.85, -1.3, -0.75, -0.2, 0.25, 3.4]
  leaves.forEach((angle, i) => {
    const length = size * (0.44 + 0.06 * Math.sin(i * 5 + x))
    const a = angle + Math.sin(time * 1.3 + i + x) * 0.03
    const tip = { x: top.x + Math.cos(a) * length, y: top.y + Math.sin(a) * length * 0.55 + length * 0.42 }
    const mid = { x: top.x + Math.cos(a) * length * 0.6, y: top.y + Math.sin(a) * length * 0.55 - length * 0.14 }
    ctx.fillStyle = i % 2 ? '#3f8a48' : '#2f7240'
    ctx.beginPath()
    ctx.moveTo(top.x, top.y)
    ctx.quadraticCurveTo(mid.x, mid.y - length * 0.07, tip.x, tip.y)
    ctx.quadraticCurveTo(mid.x, mid.y + length * 0.16, top.x, top.y)
    ctx.fill()
  })
  ctx.fillStyle = '#5d4230'
  ctx.beginPath()
  ctx.arc(top.x - size * 0.02, top.y + size * 0.03, size * 0.024, 0, 2 * Math.PI)
  ctx.arc(top.x + size * 0.025, top.y + size * 0.025, size * 0.022, 0, 2 * Math.PI)
  ctx.fill()
}
