import { BALL_IDS, perBall, type PerBall } from '../rig/balls.ts'
import { lookUp, type ColorTable } from './color.ts'

export interface Ball {
  /** Mitte in Bildpixeln. */
  x: number
  y: number
  diameter: number
}

export type Detection = PerBall<Ball | null>

/** Grenzen für den Durchmesser als Anteil der Bildbreite. */
export interface Limits {
  min: number
  max: number
}

/** Raster der groben Suche. Jedes zweite Pixel reicht, um die Kugeln zu finden. */
const STEP = 2
const BALL_LIMITS: Limits = { min: 0.008, max: 0.16 }
/** Mindestwerte für die Form. Ein voller Kreis hat bei beiden den Wert 1. */
const MIN_ASPECT = 0.6
const MIN_FILL = 0.6

interface Region {
  count: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  /** Linker und rechter Rand jeder Zeile ab minY. */
  spans: Map<number, [left: number, right: number]>
}

/** Sucht die vier Kugeln. Fehlt eine Kugel, ist ihr Wert null. */
export function detectBalls(image: ImageData, table: ColorTable): Detection {
  const discs = findDiscs(image, table, BALL_LIMITS, 1)
  return perBall((id) => discs[id][0] ?? null)
}

/** Sucht runde Flächen in den vier Farben, je Farbe höchstens `count` und die beste zuerst. */
export function findDiscs(
  image: ImageData,
  table: ColorTable,
  limits: Limits,
  count: number,
): PerBall<Ball[]> {
  const { data, width, height } = image
  const columns = Math.floor(width / STEP)
  const rows = Math.floor(height / STEP)
  const mask = new Uint8Array(columns * rows)
  for (let row = 0; row < rows; row++) {
    let i = row * STEP * width * 4
    for (let column = 0; column < columns; column++, i += STEP * 4) {
      mask[row * columns + column] = lookUp(table, data[i], data[i + 1], data[i + 2])
    }
  }

  const found = perBall<{ region: Region; score: number }[]>(() => [])
  const stack: number[] = []
  for (let start = 0; start < mask.length; start++) {
    const color = mask[start]
    if (color === 0) continue
    const region = takeRegion(mask, columns, start, color, stack)
    const score = scoreRegion(region, columns, limits)
    if (score > 0) found[BALL_IDS[color - 1]].push({ region, score })
  }

  return perBall((id) =>
    found[id]
      .sort((a, b) => b.score - a.score)
      .slice(0, count)
      .map(({ region }) => refine(image, table, region, BALL_IDS.indexOf(id) + 1)),
  )
}

/** Sammelt eine zusammenhängende Fläche ein und löscht sie aus der Maske. */
function takeRegion(
  mask: Uint8Array,
  columns: number,
  start: number,
  color: number,
  stack: number[],
): Region {
  const region: Region = {
    count: 0,
    minX: Infinity,
    maxX: -1,
    minY: Infinity,
    maxY: -1,
    spans: new Map(),
  }
  mask[start] = 0
  stack.push(start)
  while (stack.length > 0) {
    const index = stack.pop()!
    const x = index % columns
    const y = (index - x) / columns
    region.count++
    region.minX = Math.min(region.minX, x)
    region.maxX = Math.max(region.maxX, x)
    region.minY = Math.min(region.minY, y)
    region.maxY = Math.max(region.maxY, y)
    const span = region.spans.get(y)
    if (span) {
      span[0] = Math.min(span[0], x)
      span[1] = Math.max(span[1], x)
    } else {
      region.spans.set(y, [x, x])
    }

    const visit = (next: number) => {
      if (mask[next] !== color) return
      mask[next] = 0
      stack.push(next)
    }
    if (x > 0) visit(index - 1)
    if (x < columns - 1) visit(index + 1)
    if (y > 0) visit(index - columns)
    if (index + columns < mask.length) visit(index + columns)
  }
  return region
}

/** Bewertet Grösse und Kreisform. 0 heisst: kann keine Kugel sein. */
function scoreRegion(region: Region, columns: number, { min, max }: Limits): number {
  const w = region.maxX - region.minX + 1
  const h = region.maxY - region.minY + 1
  const diameter = Math.max(w, h)
  if (diameter < columns * min || diameter > columns * max) return 0

  const aspect = Math.min(w, h) / diameter
  // Zeilenränder statt Pixelzahl, damit Glanzlichter in der Mitte nicht stören.
  let area = 0
  for (const [left, right] of region.spans.values()) area += right - left + 1
  const fill = area / ((Math.PI / 4) * w * h)
  if (aspect < MIN_ASPECT || fill < MIN_FILL) return 0
  return aspect * Math.min(fill, 1 / fill) * diameter
}

/** Bestimmt Mitte und Durchmesser in voller Auflösung. Löcher in der Fläche zählen mit. */
function refine(image: ImageData, table: ColorTable, region: Region, color: number): Ball {
  const { data, width, height } = image
  const matches = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return lookUp(table, data[i], data[i + 1], data[i + 2]) === color
  }

  let area = 0
  let sumX = 0
  let sumY = 0
  const lastY = Math.min(height - 1, region.maxY * STEP + STEP - 1)
  for (let y = Math.max(0, region.minY * STEP - STEP + 1); y <= lastY; y++) {
    const row = Math.min(region.maxY, Math.max(region.minY, Math.floor(y / STEP)))
    const span = region.spans.get(row)
    if (!span) continue
    let left = Math.max(0, (span[0] - 1) * STEP)
    let right = Math.min(width - 1, (span[1] + 1) * STEP + 1)
    while (left <= right && !matches(left, y)) left++
    while (right >= left && !matches(right, y)) right--
    if (left > right) continue
    const length = right - left + 1
    area += length
    sumX += (length * (left + right)) / 2
    sumY += length * y
  }
  // Pixel (0, 0) reicht von 0 bis 1, seine Mitte liegt also bei 0.5.
  return {
    x: sumX / area + 0.5,
    y: sumY / area + 0.5,
    diameter: 2 * Math.sqrt(area / Math.PI),
  }
}
