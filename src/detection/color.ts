import { BALL_IDS, type PerBall } from '../rig/balls.ts'

export interface Hsv {
  /** Farbton in Grad, 0 bis 360. */
  h: number
  /** Sättigung, 0 bis 1. */
  s: number
  /** Helligkeit, 0 bis 1. */
  v: number
}

export interface BallColor {
  hue: number
  hueTolerance: number
  minSaturation: number
  minValue: number
}

export const DEFAULT_COLORS: PerBall<BallColor> = {
  pink: { hue: 330, hueTolerance: 20, minSaturation: 0.4, minValue: 0.35 },
  green: { hue: 130, hueTolerance: 30, minSaturation: 0.4, minValue: 0.25 },
  yellow: { hue: 54, hueTolerance: 14, minSaturation: 0.5, minValue: 0.4 },
  blue: { hue: 215, hueTolerance: 22, minSaturation: 0.45, minValue: 0.25 },
}

export function rgbToHsv(r: number, g: number, b: number): Hsv {
  const max = Math.max(r, g, b)
  const delta = max - Math.min(r, g, b)
  let h = 0
  if (delta > 0) {
    if (max === r) h = ((g - b) / delta) * 60
    else if (max === g) h = ((b - r) / delta) * 60 + 120
    else h = ((r - g) / delta) * 60 + 240
    if (h < 0) h += 360
  }
  return { h, s: max === 0 ? 0 : delta / max, v: max / 255 }
}

export function hueDistance(a: number, b: number): number {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}

/** Tabelle von Farbe zu Klasse. 0 heisst keine Kugel, sonst Index in BALL_IDS plus 1. */
export type ColorTable = Uint8Array

const BITS = 6
const SHIFT = 8 - BITS

/** Eine fertige Tabelle erspart die Farbumrechnung für jedes Pixel. */
export function buildColorTable(colors: PerBall<BallColor>): ColorTable {
  const size = 1 << BITS
  const table = new Uint8Array(size ** 3)
  const center = (1 << SHIFT) / 2
  for (let r = 0; r < size; r++) {
    for (let g = 0; g < size; g++) {
      for (let b = 0; b < size; b++) {
        const hsv = rgbToHsv((r << SHIFT) + center, (g << SHIFT) + center, (b << SHIFT) + center)
        table[(r << (2 * BITS)) | (g << BITS) | b] = classify(hsv, colors)
      }
    }
  }
  return table
}

function classify(hsv: Hsv, colors: PerBall<BallColor>): number {
  let best = 0
  let bestDistance = Infinity
  BALL_IDS.forEach((id, index) => {
    const color = colors[id]
    if (hsv.s < color.minSaturation || hsv.v < color.minValue) return
    const distance = hueDistance(hsv.h, color.hue)
    if (distance <= color.hueTolerance && distance < bestDistance) {
      best = index + 1
      bestDistance = distance
    }
  })
  return best
}

export function lookUp(table: ColorTable, r: number, g: number, b: number): number {
  return table[((r >> SHIFT) << (2 * BITS)) | ((g >> SHIFT) << BITS) | (b >> SHIFT)]
}

const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

/**
 * Leitet die Farbe einer Kugel aus einem kleinen Ausschnitt um den angeklickten Punkt ab.
 * Gibt null zurück, wenn dort keine kräftige Farbe ist.
 */
export function sampleColor(
  image: ImageData,
  centerX: number,
  centerY: number,
  radius = 6,
): BallColor | null {
  const { data, width, height } = image
  const samples: Hsv[] = []
  for (let y = Math.max(0, centerY - radius); y <= Math.min(height - 1, centerY + radius); y++) {
    for (let x = Math.max(0, centerX - radius); x <= Math.min(width - 1, centerX + radius); x++) {
      const i = (y * width + x) * 4
      samples.push(rgbToHsv(data[i], data[i + 1], data[i + 2]))
    }
  }
  if (samples.length === 0) return null

  const saturation = median(samples.map((c) => c.s))
  const value = median(samples.map((c) => c.v))
  if (saturation < 0.2 || value < 0.12) return null

  let sin = 0
  let cos = 0
  for (const { h } of samples) {
    sin += Math.sin((h * Math.PI) / 180)
    cos += Math.cos((h * Math.PI) / 180)
  }
  const hue = ((Math.atan2(sin, cos) * 180) / Math.PI + 360) % 360
  const variance = samples.reduce((sum, c) => sum + hueDistance(c.h, hue) ** 2, 0) / samples.length

  return {
    hue,
    hueTolerance: clamp(3 * Math.sqrt(variance), 12, 25),
    minSaturation: Math.max(0.2, saturation * 0.6),
    minValue: Math.max(0.12, value * 0.45),
  }
}
