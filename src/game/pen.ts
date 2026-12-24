import { inside, type Point } from './shapes.ts'
import type { Surface } from './terrain.ts'

export interface Bounds {
  left: number
  right: number
  top: number
  bottom: number
}

/** Senkrechter Farbverlauf. */
export interface Gradient {
  from: number
  to: number
  colors: string[]
}

export interface Shape {
  polygons: Point[][]
  bounds: Bounds
  /** Ecken abrunden, für Laub, Säcke und Steine. */
  smooth: boolean
  closed: boolean
  fill?: string | Gradient
  stroke?: string
  width: number
}

/** Gegenstand der Landschaft. `surface` bestimmt, wie ein Einschlag aussieht und klingt. */
export interface Prop {
  surface: Surface
  shapes: Shape[]
  bounds: Bounds
  /** Wo der Gegenstand auf dem Boden steht. Fehlt beim Gelände selbst. */
  foot?: number
}

export const INK = '#33271c'
const HAZE = '#d8dcc0'

const channels = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16))

/** Mischt zwei Farben. Die Deckkraft der ersten bleibt. */
export function mix(a: string, b: string, t: number): string {
  const other = channels(b)
  const mixed = channels(a).map((value, i) => Math.round(value + (other[i] - value) * t))
  return `#${mixed.map((value) => value.toString(16).padStart(2, '0')).join('')}${a.slice(7)}`
}

/** Heller (positiv) oder dunkler (negativ), je von -1 bis 1. */
export const shade = (color: string, amount: number) =>
  amount > 0 ? mix(color, '#fff3d0', amount) : mix(color, '#2a2018', -amount)

export function boundsOf(polygons: Point[][], extra = 0): Bounds {
  const bounds = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity }
  for (const { x, y } of polygons.flat()) {
    bounds.left = Math.min(bounds.left, x - extra)
    bounds.right = Math.max(bounds.right, x + extra)
    bounds.top = Math.min(bounds.top, y - extra)
    bounds.bottom = Math.max(bounds.bottom, y + extra)
  }
  return bounds
}

interface Options {
  smooth?: boolean
  closed?: boolean
}

/** Sammelt Formen, statt sie zu zeichnen. So lassen sie sich ohne Canvas auf Treffer prüfen. */
export class Pen {
  readonly shapes: Shape[] = []
  /** Strichstärke der Umrisse. */
  readonly ink: number
  private readonly haze: number

  /** `haze` von 0 bis 1 lässt Entferntes im Dunst verschwinden. */
  constructor(ink: number, haze = 0) {
    this.ink = ink
    this.haze = haze
  }

  fill(polygons: Point[][], color: string | Gradient, { smooth = false }: Options = {}): void {
    const fill =
      typeof color === 'string' ? this.tint(color) : { ...color, colors: color.colors.map((c) => this.tint(c)) }
    this.add({ polygons, smooth, closed: true, fill, width: 0 })
  }

  line(polygons: Point[][], width: number, color = INK, { smooth = false, closed = false }: Options = {}): void {
    this.add({ polygons, smooth, closed, stroke: this.tint(color), width })
  }

  /** Fläche mit Umriss. */
  draw(polygon: Point[], color: string, options: Options = {}): void {
    this.fill([polygon], color, options)
    this.line([polygon], this.ink, INK, { ...options, closed: true })
  }

  prop(surface: Surface): Prop {
    const corners = this.shapes.map(({ bounds: b }) => [{ x: b.left, y: b.top }, { x: b.right, y: b.bottom }])
    return { surface, shapes: this.shapes, bounds: boundsOf(corners) }
  }

  private tint(color: string): string {
    return this.haze > 0 ? mix(color, HAZE, this.haze) : color
  }

  private add(shape: Omit<Shape, 'bounds'>): void {
    if (shape.polygons.length > 0) this.shapes.push({ ...shape, bounds: boundsOf(shape.polygons, shape.width) })
  }
}

const contains = ({ left, right, top, bottom }: Bounds, { x, y }: Point) =>
  x >= left && x <= right && y >= top && y <= bottom

/** Halb durchsichtige Schatten zählen nicht als Treffer. */
const isSolid = ({ fill }: Shape) => fill !== undefined && (typeof fill !== 'string' || fill.length === 7)

export const hits = (prop: Prop, point: Point) =>
  contains(prop.bounds, point) &&
  prop.shapes.some(
    (shape) =>
      isSolid(shape) &&
      contains(shape.bounds, point) &&
      shape.polygons.some((polygon) => inside(point, polygon)),
  )
