import { perBall, type PerBall } from '../rig/balls.ts'

type Rgb = [r: number, g: number, b: number]

export const TEST_COLORS: PerBall<Rgb> = {
  pink: [235, 50, 140],
  green: [40, 190, 70],
  yellow: [240, 215, 40],
  blue: [35, 100, 220],
}

/** Zufall mit festem Startwert, damit Tests wiederholbar sind (mulberry32). */
export function createRandom(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Künstliches Kamerabild für Tests in Node, wo es kein Canvas gibt. */
export class TestScene {
  readonly image: ImageData
  private readonly random = createRandom(1)

  constructor(width = 1280, height = 720, background: Rgb = [120, 112, 105]) {
    const data = new Uint8ClampedArray(width * height * 4)
    this.image = { width, height, data, colorSpace: 'srgb' } as ImageData
    this.rect(0, 0, width, height, background)
  }

  rect(x0: number, y0: number, w: number, h: number, color: Rgb): this {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) this.blend(x, y, color, 1)
    }
    return this
  }

  /** Kreis mit weichem Rand, unten dunkler als oben wie bei Licht von der Decke. */
  circle(cx: number, cy: number, diameter: number, color: Rgb): this {
    const radius = diameter / 2
    for (let y = Math.floor(cy - radius - 1); y <= cy + radius + 1; y++) {
      for (let x = Math.floor(cx - radius - 1); x <= cx + radius + 1; x++) {
        const coverage = radius + 0.5 - Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
        const shade = 0.85 - (0.2 * (y + 0.5 - cy)) / radius
        this.blend(x, y, color.map((c) => c * shade) as Rgb, Math.min(1, Math.max(0, coverage)))
      }
    }
    return this
  }

  balls(positions: PerBall<{ x: number; y: number; diameter: number; depth: number }>): this {
    const ids = Object.keys(perBall(() => 0)) as (keyof typeof positions)[]
    ids.sort((a, b) => positions[b].depth - positions[a].depth)
    for (const id of ids) {
      this.circle(positions[id].x, positions[id].y, positions[id].diameter, TEST_COLORS[id])
    }
    return this
  }

  noise(amplitude: number): this {
    const { data } = this.image
    for (let i = 0; i < data.length; i++) {
      if (i % 4 !== 3) data[i] += (this.random() + this.random() - 1) * amplitude
    }
    return this
  }

  private blend(x: number, y: number, color: Rgb, alpha: number): void {
    const { width, height, data } = this.image
    if (x < 0 || y < 0 || x >= width || y >= height) return
    const i = (y * width + x) * 4
    for (let c = 0; c < 3; c++) data[i + c] = data[i + c] * (1 - alpha) + color[c] * alpha
    data[i + 3] = 255
  }
}
