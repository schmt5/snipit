import { WORLD, type Point } from './terrain.ts'

/** Ausschnitt der Szene auf dem Bildschirm. Ohne zu zielen ist es die ganze Szene. */
export interface View {
  zoom: number
  /** Punkt der Szene in der Ecke oben links. */
  left: number
  top: number
}

/** So nah am Rand rückt der vergrösserte Ausschnitt nach, damit man Fliehenden folgen kann. */
const EDGE = 130
/** Ganz am Rand, in Einheiten des Bildschirms pro Sekunde. */
const EDGE_SPEED = 900

export const createView = (): View => ({ zoom: 1, left: 0, top: 0 })

/** Punkt der Szene unter diesem Punkt des Bildschirms. */
export const toScene = ({ zoom, left, top }: View, { x, y }: Point): Point => ({
  x: left + x / zoom,
  y: top + y / zoom,
})

export const toScreen = ({ zoom, left, top }: View, { x, y }: Point): Point => ({
  x: (x - left) * zoom,
  y: (y - top) * zoom,
})

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value))

/** Wie schnell der Ausschnitt nachrückt. In der Mitte steht das Bild still. */
function push(position: number, size: number): number {
  if (position < EDGE) return -EDGE_SPEED * Math.min(1, (EDGE - position) / EDGE)
  if (position > size - EDGE) return EDGE_SPEED * Math.min(1, (position - size + EDGE) / EDGE)
  return 0
}

/** Vergrössert um die Stelle unter dem Korn. Sie bleibt dabei stehen, ausser der Rand der Szene käme ins Bild. */
export function updateView(view: View, zoom: number, pointer: Point, seconds: number): void {
  const { x, y } = toScene(view, pointer)
  view.zoom = zoom
  const left = x - pointer.x / zoom + (push(pointer.x, WORLD.width) / zoom) * seconds
  const top = y - pointer.y / zoom + (push(pointer.y, WORLD.height) / zoom) * seconds
  view.left = clamp(left, WORLD.width - WORLD.width / zoom)
  view.top = clamp(top, WORLD.height - WORLD.height / zoom)
}
