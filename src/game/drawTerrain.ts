import { AIM_ZOOM } from './game.ts'
import type { Bounds, Prop, Shape } from './pen.ts'
import { getScenery, type Glint } from './scenery.ts'
import type { Point } from './shapes.ts'
import { MARGIN, WORLD } from './terrain.ts'

type Context = CanvasRenderingContext2D

const LEFT = -MARGIN
const RIGHT = WORLD.width + MARGIN

interface Palm extends Point {
  size: number
  lean: number
}

/** Palmen wiegen sich im Wind. Vor ihnen steht nichts, darum kommen sie nach der übrigen Landschaft. */
const PALMS: Palm[] = [
  { x: 752, y: 520, size: 178, lean: 0.16 },
  { x: 1090, y: 470, size: 130, lean: -0.2 },
]

/** Sichtbarer Ausschnitt der Szene. Nur was darin liegt, wird gezeichnet. */
export type Frame = Bounds

const overlaps = (a: Bounds, b: Bounds) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

const paths = new WeakMap<Shape, Path2D>()

function pathOf(shape: Shape): Path2D {
  let path = paths.get(shape)
  if (!path) {
    path = new Path2D()
    for (const polygon of shape.polygons) addPolygon(path, polygon, shape)
    paths.set(shape, path)
  }
  return path
}

const area = (polygon: Point[]) =>
  polygon.reduce((sum, a, i) => {
    const b = polygon[(i + 1) % polygon.length]
    return sum + a.x * b.y - b.x * a.y
  }, 0)

function addPolygon(path: Path2D, polygon: Point[], { smooth, closed }: Shape): void {
  // Gleicher Umlaufsinn, sonst entstehen Löcher, wo sich zwei Flächen überlappen
  const points = closed && area(polygon) < 0 ? [...polygon].reverse() : polygon
  const count = points.length
  const middle = (a: Point, b: Point) => [(a.x + b.x) / 2, (a.y + b.y) / 2] as const
  if (smooth && closed) {
    path.moveTo(...middle(points[count - 1], points[0]))
    points.forEach((p, i) => path.quadraticCurveTo(p.x, p.y, ...middle(p, points[(i + 1) % count])))
  } else {
    path.moveTo(points[0].x, points[0].y)
    for (let i = 1; i < count; i++) path.lineTo(points[i].x, points[i].y)
  }
  if (closed) path.closePath()
}

function drawProp(ctx: Context | OffscreenCanvasRenderingContext2D, prop: Prop, frame: Frame): void {
  for (const shape of prop.shapes) {
    if (!overlaps(shape.bounds, frame)) continue
    const { fill, stroke, width } = shape
    if (fill) {
      ctx.fillStyle = typeof fill === 'string' ? fill : verticalGradient(ctx, fill.from, fill.to, fill.colors)
      ctx.fill(pathOf(shape))
    }
    if (stroke) {
      ctx.strokeStyle = stroke
      ctx.lineWidth = width
      ctx.stroke(pathOf(shape))
    }
  }
}

function verticalGradient(ctx: Context | OffscreenCanvasRenderingContext2D, from: number, to: number, colors: string[]) {
  const gradient = ctx.createLinearGradient(0, from, 0, to)
  colors.forEach((color, i) => gradient.addColorStop(i / (colors.length - 1), color))
  return gradient
}

interface Layer {
  image: OffscreenCanvas
  /** Bildpunkte pro Einheit der Szene. */
  scale: number
}

const layers = new WeakMap<Prop, Layer>()
const EVERYTHING: Bounds = { left: LEFT, right: RIGHT, top: -MARGIN, bottom: WORLD.height + MARGIN }

/**
 * Zeichnet Gegenstände, die sich nicht bewegen. Die ganze Szene hat Zehntausende Formen, das wäre für jedes
 * Bild zu viel. Darum entsteht einmal eine Ebene, fein genug für die Vergrösserung beim Zielen.
 */
function drawStill(ctx: Context, props: Prop[], bounds: Bounds, frame: Frame): void {
  if (!overlaps(bounds, frame)) return
  const scale = (ctx.canvas.width / WORLD.width) * AIM_ZOOM
  let layer = layers.get(props[0])
  if (layer?.scale !== scale) {
    layer = createLayer(props, bounds, scale)
    layers.set(props[0], layer)
  }
  const { image } = layer
  ctx.drawImage(image, bounds.left, bounds.top, image.width / scale, image.height / scale)
}

function createLayer(props: Prop[], bounds: Bounds, scale: number): Layer {
  const width = Math.ceil((bounds.right - bounds.left) * scale)
  const image = new OffscreenCanvas(width, Math.ceil((bounds.bottom - bounds.top) * scale))
  const ctx = image.getContext('2d')!
  ctx.scale(scale, scale)
  ctx.translate(-bounds.left, -bounds.top)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const prop of props) drawProp(ctx, prop, bounds)
  return { image, scale }
}

/** Landschaft hinter der Person, die in dieser Tiefe (`depth`) steht. */
export function drawTerrain(ctx: Context, time: number, frame: Frame, depth: number): void {
  const { props, screens, glints } = getScenery()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.fillStyle = verticalGradient(ctx, 0, 300, ['#b3d0d6', '#d3dfd0', '#f5e7c6'])
  ctx.fillRect(LEFT, -MARGIN, RIGHT - LEFT, MARGIN + 340)
  drawClouds(ctx, time)
  drawBirds(ctx, time)

  drawStill(ctx, props, EVERYTHING, frame)
  drawGlints(ctx, glints, time, frame)
  for (const palm of PALMS) {
    const { x, y, size } = palm
    if (overlaps({ left: x - size, right: x + size, top: y - size * 1.6, bottom: y + 5 }, frame)) drawPalm(ctx, palm, time)
  }
  for (const screen of screens) if (screen.foot < depth) drawStill(ctx, [screen], screen.bounds, frame)
}

/** Was gleich weit vorne oder weiter vorne steht als die Person. `shaking` ist das Gebüsch, das gerade raschelt. */
export function drawFront(ctx: Context, frame: Frame, depth: number, shaking: boolean, sway: number): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const screen of getScenery().screens) {
    if (screen.foot < depth) continue
    if (!shaking || screen.foot !== depth) {
      drawStill(ctx, [screen], screen.bounds, frame)
      continue
    }
    // Unten bleibt das Gebüsch stehen, oben schwingt es
    ctx.save()
    ctx.transform(1, 0, sway, 1, -sway * screen.bounds.bottom, 0)
    drawStill(ctx, [screen], screen.bounds, frame)
    ctx.restore()
  }
}

/** Flache Quellwolken: rosa Bauch, helle Oberseite. */
function drawClouds(ctx: Context, time: number): void {
  for (const [x, y, size, speed] of [
    [380, 118, 74, 1.3],
    [1240, 98, 62, 1.7],
    [1560, 120, 46, 1.5],
    [860, 62, 34, 1],
  ]) {
    const cx = LEFT - 100 + ((x - LEFT + 100 + time * speed) % (RIGHT - LEFT + 300))
    const puffs = [[-1.5, 0.05, 0.42], [-0.85, -0.16, 0.55], [-0.15, -0.42, 0.72], [0.6, -0.2, 0.58], [1.25, 0.02, 0.44], [1.9, 0.12, 0.3]]
    for (const [color, shift, scale] of [['#f0cfb0', 0.1, 1.04], ['#f8e9cf', 0, 1], ['#fdf6e4', -0.1, 0.78]] as const) {
      ctx.fillStyle = color
      ctx.beginPath()
      for (const [dx, dy, r] of puffs) {
        ctx.moveTo(cx + (dx + r * scale) * size, y + (dy + shift) * size)
        ctx.ellipse(cx + dx * size, y + (dy + shift) * size, r * scale * size, r * scale * size * 0.62, 0, 0, 2 * Math.PI)
      }
      // Flacher, ausgefranster Boden
      ctx.moveTo(cx + 2.7 * size * scale, y + (0.3 + shift) * size)
      ctx.ellipse(cx + 0.2 * size, y + (0.3 + shift) * size, 2.5 * size * scale, 0.13 * size, 0, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
}

function drawBirds(ctx: Context, time: number): void {
  ctx.strokeStyle = '#5b5a52'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  for (let i = 0; i < 4; i++) {
    const angle = time * 0.13 + i * 0.3
    const x = 800 + Math.cos(angle) * (190 + i * 24)
    const y = 130 + Math.sin(angle * 1.7) * 24 + i * 11
    const wing = 6 + Math.sin(time * 5 + i * 2) * 2.4
    ctx.moveTo(x - 7, y - wing + 4)
    ctx.quadraticCurveTo(x - 3, y - wing, x, y)
    ctx.quadraticCurveTo(x + 3, y - wing, x + 7, y - wing + 4)
  }
  ctx.stroke()
}

function drawGlints(ctx: Context, glints: Glint[], time: number, frame: Frame): void {
  ctx.fillStyle = 'rgb(240 244 228 / 0.6)'
  ctx.beginPath()
  for (const { x, y, length, phase } of glints) {
    if (x + length < frame.left || x - length > frame.right) continue
    const swell = Math.sin(time * 0.9 + phase)
    if (swell < 0.05) continue
    const cx = x + Math.sin(time * 0.35 + phase) * length * 0.25
    ctx.moveTo(cx + length * swell, y)
    ctx.ellipse(cx, y, length * swell, 0.3 + length * 0.03, 0, 0, 2 * Math.PI)
  }
  ctx.fill()
}

function drawPalm(ctx: Context, { x, y, size, lean }: Palm, time: number): void {
  const ink = size * 0.008
  const wind = Math.sin(time * 0.9 + x) * 0.012 + 0.01
  const top = { x: x + (lean + wind) * size, y: y - size }
  const bend = { x: x + lean * size * 0.1, y: y - size * 0.55 }
  const base = size * 0.036
  ctx.strokeStyle = '#33271c'
  ctx.lineWidth = ink
  ctx.fillStyle = '#94714c'
  ctx.beginPath()
  ctx.moveTo(x - base * 1.3, y)
  ctx.quadraticCurveTo(bend.x - base * 0.8, bend.y, top.x - base * 0.5, top.y)
  ctx.lineTo(top.x + base * 0.5, top.y)
  ctx.quadraticCurveTo(bend.x + base * 0.8, bend.y, x + base * 1.3, y)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  // Ringe am Stamm
  ctx.lineWidth = ink * 0.6
  ctx.beginPath()
  for (let t = 0.05; t < 0.95; t += 0.05) {
    const cx = (1 - t) ** 2 * x + 2 * t * (1 - t) * bend.x + t * t * top.x
    const cy = (1 - t) ** 2 * y + 2 * t * (1 - t) * bend.y + t * t * top.y
    const half = base * (1.15 - 0.7 * t)
    ctx.moveTo(cx - half, cy)
    ctx.quadraticCurveTo(cx, cy + half * 0.5, cx + half, cy - half * 0.1)
  }
  ctx.stroke()

  const fronds = [-2.6, -0.5, -3.05, -0.08, -2.1, -1.05, -1.55, 3.55, 0.35]
  fronds.forEach((angle, i) => {
    const length = size * (0.42 + 0.05 * Math.sin(i * 5 + x))
    const a = angle + Math.sin(time * 1.3 + i + x) * 0.03
    const mid = { x: top.x + Math.cos(a) * length * 0.6, y: top.y + Math.sin(a) * length * 0.6 - length * 0.16 }
    const tip = { x: top.x + Math.cos(a) * length, y: top.y + Math.sin(a) * length * 0.5 + length * 0.4 }
    drawFrond(ctx, top, mid, tip, length, i % 2 ? '#7f9446' : '#5f7a3c', ink)
  })
}

/** Wedel mit einzelnen Fiedern, die zur Spitze hin kürzer werden. */
function drawFrond(ctx: Context, from: Point, mid: Point, tip: Point, length: number, color: string, ink: number): void {
  const at = (t: number) => ({
    x: (1 - t) ** 2 * from.x + 2 * t * (1 - t) * mid.x + t * t * tip.x,
    y: (1 - t) ** 2 * from.y + 2 * t * (1 - t) * mid.y + t * t * tip.y,
  })
  const count = 13
  const edge = (side: number) =>
    Array.from({ length: count }, (_, i) => {
      const t = (i + 1) / (count + 1)
      const p = at(t)
      const q = at(Math.min(1, t + 0.05))
      const along = Math.hypot(q.x - p.x, q.y - p.y)
      const [dx, dy] = [(q.x - p.x) / along, (q.y - p.y) / along]
      const reach = length * 0.2 * Math.sin(Math.PI * (0.18 + 0.78 * t))
      return [
        p,
        { x: p.x + dx * reach * 0.75 - dy * reach * side * 0.8, y: p.y + dy * reach * 0.75 + dx * reach * side * 0.8 + reach * 0.3 },
      ]
    }).flat()
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  for (const { x, y } of edge(1)) ctx.lineTo(x, y)
  ctx.lineTo(tip.x, tip.y)
  for (const { x, y } of edge(-1).reverse()) ctx.lineTo(x, y)
  ctx.closePath()
  ctx.lineWidth = ink
  ctx.strokeStyle = '#33371f'
  ctx.stroke()
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = ink * 0.7
  ctx.beginPath()
  ctx.moveTo(from.x, from.y)
  ctx.quadraticCurveTo(mid.x, mid.y, tip.x, tip.y)
  ctx.stroke()
}
