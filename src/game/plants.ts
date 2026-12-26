import { INK, mix, type Pen } from './pen.ts'
import { curve, type Point } from './shapes.ts'

type Random = () => number

export interface Foliage {
  dark: string
  mid: string
  light: string
  glow: string
}

export const OAK: Foliage = { dark: '#4c6132', mid: '#66803c', light: '#839a48', glow: '#a3b45a' }
export const OLIVE: Foliage = { dark: '#5f6a34', mid: '#7f8842', light: '#9da04e', glow: '#b9b562' }
export const SHRUB: Foliage = { dark: '#435a31', mid: '#5b763a', light: '#789044', glow: '#97a951' }
const NEEDLES: Foliage = { dark: '#33503a', mid: '#436546', light: '#587a4e', glow: '#6f8d57' }

const BARK = '#7a5a3e'

/** Rundliche Laubmasse. */
interface Leaf extends Point {
  rx: number
  ry: number
}

/** Rundlicher Umriss mit Blattrand. */
function clump({ x, y, rx, ry }: Leaf, random: Random): Point[] {
  const bumps = Math.round(7 + Math.min(9, Math.sqrt(rx * ry) * 0.35))
  const turn = random() * 6.28
  const outline: Point[] = []
  const push = (angle: number, reach: number) =>
    outline.push({ x: x + Math.cos(angle) * rx * reach, y: y + Math.sin(angle) * ry * reach })
  for (let i = 0; i < bumps; i++) {
    const step = 6.283 / bumps
    const angle = turn + (i + (random() - 0.5) * 0.4) * step
    push(angle, 0.84 + random() * 0.06)
    push(angle + step * 0.25, 1.02 + random() * 0.08)
    push(angle + step * 0.7, 1 + random() * 0.08)
  }
  return outline
}

/** Kleine Blätter, die Ecken werden beim Zeichnen gerundet. */
function leaves(area: Leaf, count: number, size: number, random: Random): Point[][] {
  return Array.from({ length: count }, () => {
    const angle = random() * 6.28
    const reach = Math.sqrt(random()) * 0.92
    const x = area.x + Math.cos(angle) * reach * area.rx
    const y = area.y + Math.sin(angle) * reach * area.ry
    const tilt = random() * 3.14
    const dx = Math.cos(tilt) * size
    const dy = Math.sin(tilt) * size
    return [
      { x: x - dx, y: y - dy },
      { x: x - dy * 0.4, y: y + dx * 0.4 },
      { x: x + dx, y: y + dy },
      { x: x + dy * 0.4, y: y - dx * 0.4 },
    ]
  })
}

/** Laub aus Büscheln. Das Licht kommt von links oben. `detail` ist die Zahl der Blätter je Büschel. */
export function drawFoliage(pen: Pen, areas: Leaf[], colors: Foliage, random: Random, detail = 26): void {
  const outlines = areas.map((area) => clump(area, random))
  pen.line(outlines, pen.ink * 2, INK, { smooth: true, closed: true })
  // Untere Büschel liegen vor den oberen, so entstehen Licht und Schatten dazwischen
  const order = areas.map((_, i) => i).sort((a, b) => areas[a].y - areas[b].y)
  for (const i of order) {
    const area = areas[i]
    pen.fill([outlines[i]], colors.dark, { smooth: true })
    for (const [color, count, size, up, spread] of [
      [colors.mid, 8, 0.44, 0.14, 0.52],
      [colors.light, 7, 0.28, 0.32, 0.5],
      [colors.glow, 5, 0.17, 0.5, 0.42],
    ] as const) {
      const spots = Array.from({ length: count }, () => {
        const angle = random() * 6.28
        const reach = Math.sqrt(random()) * spread
        const scale = size * (0.7 + random() * 0.6)
        return clump(
          {
            x: area.x + (Math.cos(angle) * reach - up * 0.5) * area.rx,
            y: area.y + (Math.sin(angle) * reach * 0.8 - up) * area.ry,
            rx: area.rx * scale,
            ry: area.ry * scale * 0.85,
          },
          random,
        )
      })
      pen.fill(spots, color, { smooth: true })
    }
    const size = Math.sqrt(area.rx * area.ry) * 0.055
    pen.fill(leaves(area, detail, size, random), colors.dark, { smooth: true })
    const lit = { ...area, x: area.x - area.rx * 0.15, y: area.y - area.ry * 0.25, rx: area.rx * 0.75, ry: area.ry * 0.7 }
    pen.fill(leaves(lit, detail, size, random), colors.glow, { smooth: true })
  }
}

export function drawShadow(pen: Pen, x: number, y: number, rx: number, ry: number): void {
  const shadow = Array.from({ length: 18 }, (_, i) => ({
    x: x + Math.cos((i / 18) * 6.283) * rx,
    y: y + Math.sin((i / 18) * 6.283) * ry,
  }))
  pen.fill([shadow], '#4d4a2455', { smooth: true })
}

/** Ast oder Stamm, der von `from` nach `to` dünner wird. */
function branch(from: Point, bend: Point, to: Point, start: number, end: number): Point[] {
  const middle = curve([from, bend, to])
  const side = (sign: number) =>
    middle.map(({ x, y }, i) => {
      const next = middle[Math.min(i + 1, middle.length - 1)]
      const before = middle[Math.max(i - 1, 0)]
      const length = Math.hypot(next.x - before.x, next.y - before.y)
      const half = (sign * (start + (end - start) * (i / middle.length))) / 2
      return { x: x - ((next.y - before.y) / length) * half, y: y + ((next.x - before.x) / length) * half }
    })
  return [...side(1), ...side(-1).reverse()]
}

export function drawTree(pen: Pen, x: number, y: number, size: number, colors: Foliage, random: Random, detail = 26): void {
  drawShadow(pen, x + size * 0.06, y, size * 0.36, size * 0.035)
  const at = (dx: number, dy: number) => ({ x: x + dx * size, y: y - dy * size })
  const trunk = [
    branch(at(0, -0.01), at(0.012, 0.2), at(-0.01, 0.52), size * 0.085, size * 0.04),
    branch(at(0.005, 0.24), at(-0.07, 0.36), at(-0.17, 0.48), size * 0.04, size * 0.018),
    branch(at(0.01, 0.27), at(0.08, 0.37), at(0.19, 0.47), size * 0.036, size * 0.016),
    [at(-0.075, -0.012), at(-0.035, 0.05), at(0.045, 0.05), at(0.08, -0.015), at(0.03, -0.004), at(0, -0.018), at(-0.03, -0.002)],
  ]
  pen.line(trunk, pen.ink * 2, INK, { closed: true })
  pen.fill(trunk, BARK)
  // Rinde: dunkle Seite und Furchen
  pen.fill([branch(at(0.022, 0), at(0.028, 0.2), at(0.004, 0.5), size * 0.032, size * 0.012)], mix(BARK, INK, 0.35))
  const grooves = Array.from({ length: 16 }, () => {
    const dx = (random() - 0.5) * 0.06
    const dy = random() * 0.4
    return [at(dx, dy), at(dx * 0.9 + 0.004, dy + 0.02 + random() * 0.05)]
  })
  pen.line(grooves, size * 0.004, mix(BARK, INK, 0.6))

  const crown: Leaf[] = [{ x, y: y - 0.68 * size, rx: 0.27 * size, ry: 0.22 * size }]
  const parts = 9
  for (let i = 0; i < parts; i++) {
    const angle = ((i + random() * 0.5) / parts) * 6.283
    const radius = size * (0.13 + random() * 0.05)
    crown.push({
      x: x + Math.cos(angle) * 0.27 * size,
      y: y - 0.68 * size + Math.sin(angle) * 0.2 * size,
      rx: radius,
      ry: radius * 0.82,
    })
  }
  drawFoliage(pen, crown, colors, random, detail)
}

export function drawBush(pen: Pen, x: number, y: number, size: number, colors: Foliage, random: Random, detail = 20): void {
  drawShadow(pen, x + size * 0.1, y, size * 1.05, size * 0.12)
  const parts = Array.from({ length: 5 }, (_, i) => {
    const t = i / 4 - 0.5
    const radius = size * (0.36 + random() * 0.12)
    return {
      x: x + t * size * 1.35,
      y: y - radius * 0.72 - (0.25 - t * t) * size * (1.1 + random() * 0.6),
      rx: radius,
      ry: radius * 0.85,
    }
  })
  parts.push({ x, y: y - size * 0.24, rx: size * 0.62, ry: size * 0.27 })
  drawFoliage(pen, parts, colors, random, detail)
}

export function drawFir(pen: Pen, x: number, y: number, size: number, random: Random): void {
  drawShadow(pen, x, y, size * 0.17, size * 0.02)
  pen.draw(branch({ x, y }, { x, y: y - size * 0.4 }, { x, y: y - size * 0.8 }, size * 0.045, size * 0.012), BARK)
  const tiers = 11
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1)
    const top = y - size * (0.3 + t * 0.7)
    const half = size * (0.215 - 0.185 * t) * (0.88 + random() * 0.24)
    const drop = size * (0.15 - 0.075 * t)
    const teeth = 7
    // Gezackte Unterkante, an den Seiten hängend
    const layer = (scale: number, shift: number) => {
      const outline = [{ x: x + shift * half, y: top }]
      for (let j = 0; j <= teeth * 2; j++) {
        const u = 1 - j / teeth
        const sag = j % 2 ? 0.62 : 0.95 + random() * 0.2
        outline.push({
          x: x + (u * scale + shift) * half,
          y: top + drop * scale * (sag - 0.25 * (1 - Math.abs(u))),
        })
      }
      return outline
    }
    pen.draw(layer(1, 0), NEEDLES.dark)
    pen.fill([layer(0.78, -0.08)], NEEDLES.mid)
    pen.fill([layer(0.5, -0.22)], NEEDLES.light)
    pen.fill([layer(0.24, -0.34)], NEEDLES.glow)
  }
}

/** Büschel aus spitzen Halmen, unten breit und zur Seite gebogen. */
export function blades(x: number, y: number, height: number, count: number, random: Random): Point[][] {
  return Array.from({ length: count }, (_, i) => {
    const side = count > 1 ? (i / (count - 1)) * 2 - 1 : 0
    const length = height * (0.6 + random() * 0.5)
    const foot = x + side * height * 0.16
    const lean = (side * 0.55 + (random() - 0.5) * 0.3) * length
    const width = height * 0.045
    return [
      { x: foot - width, y },
      { x: foot + lean * 0.35 - width * 0.6, y: y - length * 0.6 },
      { x: foot + lean, y: y - length * (1 - Math.abs(side) * 0.25) },
      { x: foot + lean * 0.35 + width * 0.6, y: y - length * 0.55 },
      { x: foot + width, y },
    ]
  })
}

const STONE = '#a08d78'

export function drawRock(pen: Pen, x: number, y: number, size: number, random: Random): void {
  drawShadow(pen, x + size * 0.12, y, size * 1.12, size * 0.2)
  const rim = [-1, -0.84, -0.42, 0.12, 0.6, 0.94, 1.02]
  const heights = [0.05, 0.42, 0.72, 0.8, 0.6, 0.3, 0.02]
  const top = rim.map((u, i) => ({
    x: x + (u + (random() - 0.5) * 0.12) * size,
    y: y - (heights[i] + (random() - 0.5) * 0.12) * size,
  }))
  const outline = [...top, { x: x + size * 0.5, y: y + size * 0.1 }, { x: x - size * 0.55, y: y + size * 0.1 }]
  pen.fill([outline], STONE)
  // Helle Oberseite und dunkle rechte Flanke
  const ridge = [
    { x: x - size * 0.6, y: y - size * 0.3 },
    { x: x - size * 0.05, y: y - size * 0.42 },
    { x: x + size * 0.48, y: y - size * 0.3 },
  ]
  pen.fill([[top[1], top[2], top[3], top[4], ridge[2], ridge[1], ridge[0]]], mix(STONE, '#e4d3b4', 0.45))
  pen.fill([[top[4], top[5], top[6], outline[7], ridge[2]]], mix(STONE, INK, 0.28))
  pen.line([outline], pen.ink, INK, { closed: true })
  const cracks = [
    [ridge[0], ridge[1], ridge[2]],
    [ridge[1], { x: x + size * 0.06, y: y - size * 0.16 }, { x: x - size * 0.02, y: y + size * 0.02 }],
  ]
  pen.line(cracks, pen.ink * 0.5, mix(STONE, INK, 0.6))
}
