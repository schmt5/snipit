import { INK, mix, shade, type Pen } from './pen.ts'
import { drawShadow } from './plants.ts'
import type { Point } from './shapes.ts'

type Random = () => number

/**
 * Rechnet Meter in Punkte der Szene um. `a` und `b` laufen auf dem Boden von der vordersten Ecke
 * nach hinten, `c` nach oben. Zu sehen sind darum immer die Seiten `a = 0` und `b = 0`.
 */
export type Project = (a: number, b: number, c: number) => Point
type Direction = [x: number, y: number]

export const projection =
  (x: number, y: number, scale: number, a: Direction, b: Direction): Project =>
  (u, v, w) => ({
    x: x + (u * a[0] + v * b[0]) * scale,
    y: y + (u * a[1] + v * b[1] - w) * scale,
  })

/** Wand: `s` läuft der Breite nach, `c` nach oben. */
type Wall = (s: number, c: number) => Point

export const WOOD = '#a5794f'
const DARK_WOOD = '#7d5a3c'
const HOLE = '#2f261f'
const TIN = ['#9ba3a0', '#8b9694', '#a9aea6', '#96a09f', '#b0704a', '#a5633f', '#b98259']

const rect = (wall: Wall, s0: number, s1: number, c0: number, c1: number) => [
  wall(s0, c0),
  wall(s1, c0),
  wall(s1, c1),
  wall(s0, c1),
]

interface Boards {
  from: number
  to: number
  bottom?: number
  top: (s: number) => number
  color?: string
  width?: number
}

/** Bretterwand mit Fugen, Maserung und Nägeln. */
function boards(pen: Pen, wall: Wall, { from, to, bottom = 0, top, color = WOOD, width = 0.25 }: Boards, random: Random) {
  const count = Math.max(2, 2 * Math.round((to - from) / width / 2))
  const step = (to - from) / count
  const gaps: Point[][] = []
  const grain: Point[][] = []
  const nails: Point[][] = []
  for (let i = 0; i < count; i++) {
    const s0 = from + i * step
    const s1 = s0 + step
    const plank = [wall(s0, bottom), wall(s1, bottom), wall(s1, top(s1)), wall(s0, top(s0))]
    pen.fill([plank], shade(color, (random() - 0.55) * 0.32))
    if (i > 0) gaps.push([plank[0], plank[3]])
    const height = Math.min(top(s0), top(s1)) - bottom
    for (let j = 0; j < 3; j++) {
      const s = s0 + step * (0.2 + 0.6 * random())
      const c = bottom + random() * height * 0.75
      grain.push([wall(s, c), wall(s + step * 0.06, c + height * (0.08 + random() * 0.16))])
    }
    for (const c of [bottom + height * 0.08, bottom + height * 0.92]) {
      nails.push(rect(wall, s0 + step * 0.46, s0 + step * 0.54, c, c + 0.025))
    }
  }
  pen.line(grain, pen.ink * 0.35, mix(color, INK, 0.4))
  pen.fill(nails, mix(color, INK, 0.7))
  pen.line(gaps, pen.ink * 0.55, mix(color, INK, 0.72))
  const corners = [wall(from, bottom), wall(to, bottom), wall(to, top(to)), wall((from + to) / 2, top((from + to) / 2)), wall(from, top(from))]
  pen.line([corners], pen.ink, INK, { closed: true })
}

/** Schräges Brett von einer Ecke zur anderen. */
function plank(pen: Pen, a: Point, b: Point, width: number, color = DARK_WOOD): void {
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const nx = (-(b.y - a.y) / length) * (width / 2)
  const ny = ((b.x - a.x) / length) * (width / 2)
  pen.draw([{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }], color)
}

function frame(pen: Pen, wall: Wall, s0: number, s1: number, c0: number, c1: number): void {
  const w = 0.1
  pen.draw(rect(wall, s0 - w, s0, c0, c1), DARK_WOOD)
  pen.draw(rect(wall, s1, s1 + w, c0, c1), DARK_WOOD)
  pen.draw(rect(wall, s0 - w * 1.5, s1 + w * 1.5, c1, c1 + w * 1.2), shade(DARK_WOOD, 0.12))
}

function drawWindow(pen: Pen, wall: Wall, s: number, c: number, width: number, height: number, crossed = false): void {
  pen.draw(rect(wall, s, s + width, c, c + height), HOLE)
  pen.fill([rect(wall, s + width * 0.2, s + width, c, c + height * 0.75)], '#43372b')
  if (crossed) plank(pen, wall(s, c + height * 0.15), wall(s + width, c + height * 0.85), 0.16 * scaleOf(wall))
  frame(pen, wall, s, s + width, c, c + height)
  pen.draw(rect(wall, s - 0.16, s + width + 0.16, c - 0.11, c), shade(DARK_WOOD, 0.18))
}

const scaleOf = (wall: Wall) => wall(0, 0).y - wall(0, 1).y

function door(pen: Pen, wall: Wall, s: number, width: number, height: number, c: number, open: boolean, random: Random) {
  if (open) {
    pen.draw(rect(wall, s, s + width, c, c + height), HOLE)
    pen.fill([rect(wall, s + width * 0.3, s + width, c, c + height * 0.8)], '#43372b')
  } else {
    boards(pen, wall, { from: s, to: s + width, bottom: c, top: () => c + height, color: shade(WOOD, -0.14), width: 0.2 }, random)
    const size = 0.13 * scaleOf(wall)
    plank(pen, wall(s + 0.05, c + 0.3), wall(s + width - 0.05, c + height - 0.35), size)
    for (const level of [0.25, height - 0.3]) plank(pen, wall(s, c + level), wall(s + width, c + level), size)
    pen.draw(rect(wall, s + width * 0.84, s + width * 0.9, c + height * 0.44, c + height * 0.54), INK)
  }
  frame(pen, wall, s, s + width, c, c + height)
}

/** Wellblech, teils rostig. `at` läuft quer (`s`) und von oben nach unten (`t`), beide von 0 bis 1. */
function tinRoof(pen: Pen, at: (s: number, t: number) => Point, length: number, random: Random): void {
  const sheets = Math.max(2, Math.round(length / 0.95))
  const quad = (s0: number, s1: number, t0: number, t1: number) => [at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)]
  const seams: Point[][] = []
  for (const row of [1, 0]) {
    for (let i = 0; i < sheets; i++) {
      const color = TIN[Math.floor(random() * TIN.length)]
      const end = (row === 0 ? 0.53 : 1) + (random() - 0.5) * 0.03
      const [s0, s1, t0] = [i / sheets, (i + 1) / sheets, row / 2]
      pen.fill([quad(s0, s1, t0, end)], color)
      // Rostfahnen
      for (let j = 0; j < 3; j++) {
        const s = s0 + random() * 0.8 * (s1 - s0)
        const t = t0 + random() * 0.3
        const rust = quad(s, s + (0.08 + random() * 0.2) * (s1 - s0), t, Math.min(end, t + 0.08 + random() * 0.22))
        pen.fill([rust], mix(color, '#8f4c2c', 0.35 + random() * 0.4))
      }
      seams.push(quad(s0, s1, t0, end))
    }
  }
  const waves = Math.round(length / 0.13)
  const furrow = (shift: number) =>
    Array.from({ length: waves }, (_, i) => [at((i + shift) / waves, 0), at((i + shift) / waves, 1)])
  pen.line(furrow(0.5), pen.ink * 0.45, '#4a4540aa')
  pen.line(furrow(0.75), pen.ink * 0.4, '#f1e8d066')
  pen.line(seams, pen.ink * 0.5, '#4a3a2e', { closed: true })
  pen.line([quad(0, 1, 0, 1)], pen.ink, INK, { closed: true })
}

interface House {
  width: number
  length: number
  wall: number
  rise: number
}

/** Giebelhaus. Der Giebel steht auf `b = 0`, die sichtbare Dachfläche liegt über `a = 0`. */
function houseShell(pen: Pen, at: Project, { width, length, wall, rise }: House, random: Random) {
  const gable: Wall = (s, c) => at(s, 0, c)
  const side: Wall = (s, c) => at(0, s, c)
  pen.fill([[at(-0.5, -0.5, 0), at(width + 0.4, -0.5, 0), at(width, 0, 0), at(0, 0, 0), at(0, length, 0), at(-0.9, length + 0.2, 0)]], '#4d4a2455')
  boards(pen, side, { from: 0, to: length, top: () => wall, color: shade(WOOD, -0.2) }, random)
  boards(pen, gable, { from: 0, to: width, top: (s) => wall + rise * (1 - Math.abs((2 * s) / width - 1)) }, random)
  return { gable, side }
}

function houseRoof(pen: Pen, at: Project, { width, length, wall, rise }: House, random: Random): void {
  const over = 0.35
  const slope = rise / (width / 2)
  const eave = wall - over * slope
  const lift = 0.1
  // Schatten des Dachs auf der Wand
  pen.fill([[at(0, 0, wall), at(0, length, wall), at(0, length, wall - 0.45), at(0, 0, wall - 0.45)]], '#2a201866')
  plank(pen, at(width / 2, -over, wall + rise + lift), at(width + over, -over, eave + lift), 0.17 * (at(0, 0, 0).y - at(0, 0, 1).y))
  const roof = (s: number, t: number) =>
    at(width / 2 - t * (width / 2 + over), -over + s * (length + 2 * over), wall + rise + lift - t * (rise + over * slope))
  tinRoof(pen, roof, length + 2 * over, random)
  plank(pen, roof(0, 0), roof(0, 1), 0.17 * (at(0, 0, 0).y - at(0, 0, 1).y))
}

export function drawBarn(pen: Pen, at: Project, random: Random): void {
  const house = { width: 5.6, length: 7.4, wall: 3, rise: 1.9 }
  const { gable, side } = houseShell(pen, at, house, random)
  plank(pen, gable(0, 3), gable(5.6, 3), 0.16 * scaleOf(gable))
  door(pen, gable, 1.7, 1.35, 2.2, 0, false, random)
  drawWindow(pen, gable, 3.9, 1.35, 0.95, 0.95)
  drawWindow(pen, side, 1.7, 1.25, 1.2, 0.95, true)
  // Geflicktes Blech neben der Tür
  pen.draw(rect(gable, 0.7, 1.25, 1.1, 2.5), TIN[0])
  pen.line([0.14, 0.28, 0.42].map((s) => [gable(0.7 + s, 1.1), gable(0.7 + s, 2.5)]), pen.ink * 0.4, '#5d625e')
  houseRoof(pen, at, house, random)
  drawShed(pen, (a, b, c) => at(a - 1.5, b + 4.5, c), random)
}

/** Niedriger Anbau an der Längsseite, das Dach steigt zur Wand hin an. */
function drawShed(pen: Pen, at: Project, random: Random): void {
  const [depth, length] = [1.5, 2.7]
  const top = (s: number) => 1.75 + (s / depth) * 0.55
  boards(pen, (s, c) => at(0, s, c), { from: 0, to: length, top: () => 1.75, color: shade(WOOD, -0.26) }, random)
  boards(pen, (s, c) => at(s, 0, c), { from: 0, to: depth, top }, random)
  tinRoof(pen, (s, t) => at(depth - t * (depth + 0.25), -0.25 + s * (length + 0.5), 2.4 - t * 0.68), length, random)
}

/** Zweistöckiges Haus mit Balkon an der Längsseite und Vordach am Giebel. */
export function drawFarmhouse(pen: Pen, at: Project, random: Random): void {
  const house = { width: 5.4, length: 6, wall: 5, rise: 1.4 }
  const { gable, side } = houseShell(pen, at, house, random)
  const scale = scaleOf(gable)
  plank(pen, gable(0, 2.6), gable(5.4, 2.6), 0.16 * scale)
  door(pen, gable, 2.2, 1.1, 2, 0, true, random)
  drawWindow(pen, gable, 0.7, 1, 0.8, 0.8)
  for (const s of [0.9, 3.3]) {
    drawWindow(pen, gable, s, 3.5, 0.9, 1)
    for (const shutter of [s - 0.62, s + 1.08]) {
      boards(pen, gable, { from: shutter, to: shutter + 0.44, bottom: 3.45, top: () => 4.55, color: DARK_WOOD, width: 0.15 }, random)
    }
  }
  drawWindow(pen, side, 1, 1, 1, 0.85)
  door(pen, side, 1.1, 1, 1.95, 2.65, true, random)
  drawWindow(pen, side, 3.7, 3.5, 1.05, 0.9, true)
  houseRoof(pen, at, house, random)

  // Vordach
  const porch = 1.5
  for (const s of [0.1, 2.6, 5.2]) drawPost(pen, at(s, -porch, 0), at(s, -porch, 2.2), 0.14 * scale)
  tinRoof(pen, (s, t) => at(5.6 - s * 5.8, -t * (porch + 0.25), 2.75 - t * 0.55), 5.8, random)

  // Balkon
  const deck = 1.35
  const floor = 2.6
  const [start, end] = [0.4, 5.9]
  pen.fill([[at(0, start, floor), at(0, end, floor), at(0, end, floor - 0.8), at(0, start, floor - 0.8)]], '#2a201866')
  for (const s of [start + 0.1, end - 0.1]) drawPost(pen, at(-deck, s, 0), at(-deck, s, floor), 0.14 * scale)
  const planks = 18
  for (let i = 0; i < planks; i++) {
    const s0 = start + ((end - start) * i) / planks
    const s1 = start + ((end - start) * (i + 1)) / planks
    pen.fill([[at(-deck, s0, floor), at(-deck, s1, floor), at(0, s1, floor), at(0, s0, floor)]], shade(WOOD, 0.1 + (random() - 0.5) * 0.25))
  }
  pen.draw([at(-deck, start, floor), at(-deck, end, floor), at(-deck, end, floor - 0.18), at(-deck, start, floor - 0.18)], DARK_WOOD)
  pen.draw([at(-deck, start, floor), at(0, start, floor), at(0, start, floor - 0.18), at(-deck, start, floor - 0.18)], shade(DARK_WOOD, 0.1))
  for (const s of [start, 2.2, 4, end]) drawPost(pen, at(-deck, s, floor), at(-deck, s, floor + 1), 0.09 * scale)
  for (const c of [0.5, 0.98]) {
    plank(pen, at(-deck, start, floor + c), at(-deck, end, floor + c), 0.08 * scale, WOOD)
    plank(pen, at(0, start, floor + c), at(-deck, start, floor + c), 0.08 * scale, WOOD)
  }
}

function drawPost(pen: Pen, foot: Point, top: Point, width: number): void {
  plank(pen, foot, top, width)
}

/** Kleine Hütte auf der Anhöhe. */
export function drawCabin(pen: Pen, at: Project, random: Random): void {
  const house = { width: 3.4, length: 4.8, wall: 2.3, rise: 1 }
  const { gable, side } = houseShell(pen, at, house, random)
  door(pen, side, 1, 1, 1.85, 0, true, random)
  drawWindow(pen, side, 3, 1.05, 0.85, 0.75)
  drawWindow(pen, gable, 1.3, 1.05, 0.85, 0.75)
  houseRoof(pen, at, house, random)
}

/** Wachturm. `a` läuft der Vorderseite entlang, `b` nach hinten, `0/0` ist die Mitte des Turms. */
export function drawTower(pen: Pen, at: Project, height: number, random: Random): void {
  const scale = at(0, 0, 0).y - at(0, 0, 1).y
  const [foot, head] = [1.75, 1.25]
  const spread = (c: number) => foot + (head - foot) * (c / height)
  const corner = (a: number, b: number, c: number) => at(a * spread(c), b * spread(c), c)
  const ground = at(0.4, 0, 0)
  drawShadow(pen, ground.x, ground.y, 3.2 * scale, 0.7 * scale)

  const levels = [0.02, 0.36, 0.7, 1].map((t) => t * height)
  const face = (from: [number, number], to: [number, number], color: string) => {
    for (let i = 0; i < 3; i++) {
      const [low, high] = [levels[i], levels[i + 1]]
      plank(pen, corner(...from, low), corner(...to, high), 0.13 * scale, color)
      plank(pen, corner(...to, low), corner(...from, high), 0.13 * scale, color)
      if (i > 0) plank(pen, corner(...from, low), corner(...to, low), 0.14 * scale, color)
    }
  }
  const back = shade(DARK_WOOD, -0.35)
  face([-1, 1], [1, 1], back)
  for (const a of [-1, 1]) plank(pen, corner(a, 1, 0), corner(a, 1, height), 0.24 * scale, back)
  face([1, -1], [1, 1], shade(DARK_WOOD, -0.18))
  face([-1, -1], [1, -1], DARK_WOOD)
  for (const a of [-1, 1]) plank(pen, corner(a, -1, 0), corner(a, -1, height), 0.26 * scale, WOOD)

  // Leiter links
  const rail = (side: number, c: number) => at(-spread(c) * 0.75 + side * 0.22, -spread(c) - 0.35 * (1 - c / height), c)
  for (let c = 0.4; c < height; c += 0.4) plank(pen, rail(-1, c), rail(1, c), 0.06 * scale, WOOD)
  for (const side of [-1, 1]) plank(pen, rail(side, 0), rail(side, height + 0.2), 0.09 * scale)

  // Innenraum, Brüstung und Dach
  const half = 1.7
  const room = 2.35
  for (const a of [-1, 1]) plank(pen, at(a * half * 0.92, half * 0.92, height), at(a * half * 0.92, half * 0.92, height + room), 0.13 * scale, back)
  const wall = (color: string, side: Wall) => boards(pen, side, { from: -half, to: half, bottom: height - 0.15, top: () => height + 0.95, color, width: 0.3 }, random)
  wall(back, (s, c) => at(s, half, c))
  wall(shade(WOOD, -0.2), (s, c) => at(half, s, c))
  wall(WOOD, (s, c) => at(s, -half, c))
  plank(pen, at(-half - 0.1, -half, height + 1), at(half + 0.1, -half, height + 1), 0.13 * scale)
  plank(pen, at(half, -half, height + 1), at(half, half, height + 1), 0.13 * scale)
  for (const a of [-1, 1]) plank(pen, at(a * half * 0.95, -half * 0.95, height + 0.95), at(a * half * 0.95, -half * 0.95, height + room), 0.15 * scale)

  const eave = height + room
  const over = 2.15
  const tip = at(0, 0, eave + 1.35)
  pen.draw([at(-over, -over, eave), at(over, -over, eave), at(over, over, eave), at(-over, over, eave)], '#4c3829')
  const roof = (from: Point, to: Point, color: string) => {
    const between = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    const strips = 12
    for (let i = 0; i < strips; i++) {
      pen.fill([[tip, between(from, to, i / strips), between(from, to, (i + 1) / strips)]], shade(color, (random() - 0.5) * 0.28))
    }
    const seams = Array.from({ length: strips - 1 }, (_, i) => [between(tip, between(from, to, (i + 1) / strips), 0.12), between(from, to, (i + 1) / strips)])
    pen.line(seams, pen.ink * 0.5, mix(color, INK, 0.6))
    pen.line([[tip, from, to]], pen.ink, INK, { closed: true })
  }
  roof(at(over, -over, eave), at(over, over, eave), '#7f5237')
  roof(at(-over, -over, eave), at(over, -over, eave), '#a06a45')
}

export function drawCrate(pen: Pen, at: Project, size: number, random: Random): void {
  const color = '#b58a58'
  pen.fill([[at(-0.25, -0.1, 0), at(size, -0.2, 0), at(0, 0, 0), at(-0.1, size, 0)]], '#4d4a2455')
  for (const [wall, tone] of [
    [(s: number, c: number) => at(0, s, c), shade(color, -0.2)],
    [(s: number, c: number) => at(s, 0, c), color],
  ] as [Wall, string][]) {
    boards(pen, wall, { from: 0, to: size, top: () => size, color: tone, width: size / 5 }, random)
    const width = 0.13 * size * scaleOf(wall)
    const beam = shade(tone, 0.12)
    plank(pen, wall(0.08 * size, 0.1 * size), wall(0.92 * size, 0.9 * size), width, beam)
    for (const t of [0.06, 0.94]) {
      plank(pen, wall(0, t * size), wall(size, t * size), width, beam)
      plank(pen, wall(t * size, 0), wall(t * size, size), width, beam)
    }
  }
  const lid = (s: number, c: number) => at(s, c, size)
  boards(pen, lid, { from: 0, to: size, top: () => size, color: shade(color, 0.22), width: size / 5 }, random)
}

export function drawBarrel(pen: Pen, x: number, y: number, scale: number, color: string): void {
  const [rx, ry, height] = [0.3 * scale, 0.11 * scale, 0.92 * scale]
  drawShadow(pen, x + rx * 0.4, y, rx * 1.4, ry * 1.4)
  const arc = (level: number, from: number, to: number) =>
    Array.from({ length: 13 }, (_, i) => {
      const angle = from + ((to - from) * i) / 12
      return { x: x + Math.cos(angle) * rx, y: y - level + Math.sin(angle) * ry }
    })
  const body = [...arc(0, Math.PI, 0), ...arc(height, 0, Math.PI)]
  pen.fill([body], color)
  const strip = (from: number, to: number) => [
    { x: x + from * rx, y: y - height },
    { x: x + to * rx, y: y - height },
    { x: x + to * rx, y: y + ry * 0.7 },
    { x: x + from * rx, y: y + ry * 0.7 },
  ]
  pen.fill([strip(0.45, 0.97)], '#2a201844')
  pen.fill([strip(-0.7, -0.4)], '#fff3d033')
  pen.line([0.33, 0.66].map((t) => arc(height * t, Math.PI, 0)), pen.ink * 1.1, mix(color, INK, 0.55))
  pen.line([body], pen.ink, INK, { closed: true })
  pen.draw(arc(height, 0, 2 * Math.PI), shade(color, 0.2))
  pen.line([arc(height - ry * 0.12, 0.3, Math.PI - 0.3)], pen.ink * 0.5, mix(color, INK, 0.5))
}

/** Gestapelte Sandsäcke, die Reihen werden nach oben kürzer. */
export function drawSandbags(pen: Pen, x: number, y: number, scale: number, perRow: number, rows: number, random: Random): void {
  const [width, height] = [0.62 * scale, 0.25 * scale]
  drawShadow(pen, x, y, (perRow * width) / 2 + height, height * 0.8)
  for (let depth = 1; depth >= 0; depth--) {
    for (let row = 0; row < rows; row++) {
      const count = perRow - row
      for (let i = 0; i < count; i++) {
        const cx = x + (i - (count - 1) / 2) * width * 0.96 + depth * width * 0.45 + (random() - 0.5) * width * 0.08
        const cy = y - (row + 0.5) * height * 0.86 - depth * height * 0.75 + (random() - 0.5) * height * 0.1
        drawSack(pen, cx, cy, width, height, random)
      }
    }
  }
}

function drawSack(pen: Pen, x: number, y: number, width: number, height: number, random: Random): void {
  const color = shade('#c2a878', (random() - 0.5) * 0.2)
  const tilt = (random() - 0.5) * 0.14
  const at = (u: number, v: number) => ({ x: x + (u * width) / 2, y: y + (v * height) / 2 + (u * tilt * width) / 2 })
  const outline = [at(-1, -0.45), at(-0.72, -0.95), at(0, -1.12), at(0.72, -0.95), at(1.02, -0.4), at(1.02, 0.5), at(0.72, 1), at(0, 1.08), at(-0.72, 1), at(-1.02, 0.5)]
  pen.draw(outline, color, { smooth: true })
  pen.fill([[at(-0.75, -0.6), at(0, -0.88), at(0.7, -0.65), at(0.6, -0.25), at(-0.6, -0.2)]], shade(color, 0.3), { smooth: true })
  pen.fill([[at(-0.9, 0.45), at(0, 0.62), at(0.92, 0.4), at(0.7, 0.9), at(0, 0.98), at(-0.7, 0.9)]], mix(color, INK, 0.25), { smooth: true })
  pen.line([[at(-0.84, -0.5), at(-0.78, 0.1), at(-0.86, 0.6)]], pen.ink * 0.5, mix(color, INK, 0.55))
}

/** Zaun entlang der Pfosten. */
export function drawFence(pen: Pen, posts: Point[], scale: number, random: Random): void {
  for (let i = 1; i < posts.length; i++) {
    for (const level of [0.4, 0.82]) {
      const [a, b] = [posts[i - 1], posts[i]]
      const sag = () => (random() - 0.5) * 0.12 * scale
      plank(pen, { x: a.x, y: a.y - level * scale + sag() }, { x: b.x, y: b.y - level * scale + sag() }, 0.12 * scale, WOOD)
    }
  }
  for (const { x, y } of posts) {
    plank(pen, { x, y: y + 0.05 * scale }, { x: x + (random() - 0.5) * 0.08 * scale, y: y - 1.1 * scale }, 0.17 * scale)
  }
}

const OLIVE_PAINT = '#6f7048'
const CANVAS_TOP = '#8d865c'

/** Geländewagen: Front auf `b = 0`, Fahrerseite auf `a = 0`. */
export function drawJeep(pen: Pen, at: Project): void {
  const [width, length] = [1.7, 4]
  const front: Wall = (s, c) => at(s, 0, c)
  const side: Wall = (s, c) => at(0, s, c)
  const disc = (wall: Wall, s: number, c: number, radius: number) =>
    Array.from({ length: 24 }, (_, i) => wall(s + Math.cos(i * 0.2618) * radius, c + Math.sin(i * 0.2618) * radius))

  pen.fill([[at(-0.35, -0.3, 0), at(width + 0.1, -0.3, 0), at(width, length, 0), at(-0.35, length + 0.2, 0)]], '#4d4a2477')
  // Räder, vorne von der Stirnseite aus auch in der Tiefe
  for (const s of [0, width - 0.3]) pen.draw(rect((a, c) => at(a, 0.35, c), s, s + 0.3, 0, 0.65), '#2f2b27')
  pen.draw([side(0, 0.42), side(length, 0.42), side(length, 1.1), side(1.35, 1.1), side(1.25, 1.08), side(0, 1)], shade(OLIVE_PAINT, -0.16))
  pen.draw(rect(front, 0, width, 0.42, 1), OLIVE_PAINT)
  pen.draw([at(0, 0, 1), at(width, 0, 1), at(width, 1.3, 1.1), at(0, 1.3, 1.1)], shade(OLIVE_PAINT, 0.2))
  pen.line([[at(width / 2, 0, 1), at(width / 2, 1.3, 1.1)]], pen.ink * 0.5, mix(OLIVE_PAINT, INK, 0.5))

  // Kühlergrill, Scheinwerfer, Stossstange
  pen.draw(rect(front, 0.45, 1.25, 0.52, 0.92), shade(OLIVE_PAINT, -0.12))
  pen.fill(Array.from({ length: 7 }, (_, i) => rect(front, 0.5 + i * 0.105, 0.555 + i * 0.105, 0.56, 0.88)), HOLE)
  for (const s of [0.22, width - 0.22]) {
    pen.draw(disc(front, s, 0.76, 0.13), shade(OLIVE_PAINT, -0.3))
    pen.draw(disc(front, s, 0.76, 0.095), '#e9e3c4')
  }
  pen.draw(rect((s, c) => at(s, -0.12, c), -0.08, width + 0.08, 0.38, 0.54), shade(OLIVE_PAINT, -0.25))

  // Scheibe, Plane und Tür
  const roof = 1.86
  pen.draw([at(0, 1.3, 1.1), at(width, 1.3, 1.1), at(width, 1.5, roof), at(0, 1.5, roof)], shade(OLIVE_PAINT, -0.05))
  for (const s of [0.1, 0.9]) {
    pen.draw([at(s, 1.33, 1.2), at(s + 0.7, 1.33, 1.2), at(s + 0.7, 1.47, 1.76), at(s, 1.47, 1.76)], '#a9bdb8')
    pen.fill([[at(s + 0.15, 1.34, 1.22), at(s + 0.3, 1.34, 1.22), at(s + 0.5, 1.47, 1.74), at(s + 0.35, 1.47, 1.74)]], '#d7e2d9')
  }
  pen.draw([side(1.3, 1.1), side(length, 1.1), side(length + 0.02, roof - 0.04), side(1.5, roof)], shade(CANVAS_TOP, -0.14))
  pen.draw([at(0, 1.5, roof), at(width, 1.5, roof), at(width, length, roof - 0.02), at(0, length, roof - 0.04)], shade(CANVAS_TOP, 0.15))
  pen.line([2.35, 3.1, 3.8].map((s) => [side(s, 1.1), side(s, roof), at(width, s, roof)]), pen.ink * 0.55, mix(CANVAS_TOP, INK, 0.5))
  pen.draw([side(1.42, 1.16), side(2.2, 1.16), side(2.2, 1.72), side(1.58, 1.72)], '#8fa5a2')
  pen.line([[side(1.38, 0.5), side(1.38, 1.1), side(2.28, 1.1), side(2.28, 0.5)]], pen.ink * 0.6, INK)
  pen.fill([rect(side, 2.05, 2.2, 0.92, 0.97)], INK)

  for (const s of [0.72, 3.2]) {
    pen.fill([[...disc(side, s, 0.42, 0.5)]], HOLE)
    const wheel: Wall = (b, c) => at(-0.06, b, c)
    pen.draw(disc(wheel, s, 0.38, 0.4), '#37322d')
    pen.line([disc(wheel, s, 0.38, 0.31)], pen.ink * 0.5, '#5d564c', { closed: true })
    pen.draw(disc(wheel, s, 0.38, 0.21), shade(OLIVE_PAINT, 0.05))
    pen.draw(disc(wheel, s, 0.38, 0.07), shade(OLIVE_PAINT, -0.3))
  }
}

/** Holzbrücke. Gibt das vordere Geländer nicht mit, weil es vor der Person liegt. */
export function drawBridge(pen: Pen, [left, right]: number[], deckY: (x: number) => number, random: Random): void {
  const edge = (x: number, side: number) => ({ x: x + side * 9, y: deckY(x) + side * 7 })
  // Pfähle im Wasser
  for (let i = 1; i < 7; i++) {
    const x = left + ((right - left) * i) / 7
    for (const side of [-1, 1]) {
      const top = edge(x, side)
      const foot = { x: top.x, y: top.y + 30 }
      pen.fill([[{ x: foot.x - 9, y: foot.y }, { x: foot.x, y: foot.y - 1.6 }, { x: foot.x + 10, y: foot.y }, { x: foot.x, y: foot.y + 1.8 }]], '#4f6d6c88', { smooth: true })
      plank(pen, foot, top, 4, side < 0 ? shade(DARK_WOOD, -0.35) : DARK_WOOD)
    }
    plank(pen, { x: edge(x, -1).x, y: edge(x, -1).y + 18 }, { x: edge(x, 1).x, y: edge(x, 1).y + 8 }, 2, shade(DARK_WOOD, -0.2))
  }
  drawRail(pen, left, right, (x) => edge(x, -1), shade(WOOD, -0.12))
  const count = 52
  const step = (right - left) / count
  for (let i = 0; i < count; i++) {
    const x = left + i * step
    const board = [edge(x, -1), edge(x + step, -1), edge(x + step, 1), edge(x, 1)]
    pen.fill([board], shade(WOOD, 0.14 + (random() - 0.5) * 0.3))
    pen.line([board], pen.ink * 0.4, mix(WOOD, INK, 0.6), { closed: true })
  }
  const near = Array.from({ length: 25 }, (_, i) => edge(left + ((right - left) * i) / 24, 1))
  pen.draw([...near, ...near.map(({ x, y }) => ({ x, y: y + 4.5 })).reverse()], DARK_WOOD)
}

export const drawBridgeRail = (pen: Pen, [left, right]: number[], deckY: (x: number) => number): void =>
  drawRail(pen, left, right, (x) => ({ x: x + 9, y: deckY(x) + 7 }), WOOD)

function drawRail(pen: Pen, left: number, right: number, edge: (x: number) => Point, color: string): void {
  const spans = 10
  const posts = Array.from({ length: spans + 1 }, (_, i) => edge(left + ((right - left) * i) / spans))
  for (let i = 0; i < spans; i++) {
    for (const level of [8, 16]) {
      const up = ({ x, y }: Point) => ({ x, y: y - level })
      plank(pen, up(posts[i]), up(posts[i + 1]), 2, color)
    }
  }
  for (const { x, y } of posts) plank(pen, { x, y: y + 3 }, { x, y: y - 18 }, 2.8, shade(color, -0.2))
}
