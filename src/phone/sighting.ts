import type { Point } from '../game/terrain.ts'
import { MARKER_AREA } from './markers.ts'
import type { Corners } from './messages.ts'

/**
 * Abbildung vom Bildschirm ins Kamerabild (Homografie). Sie berücksichtigt, dass man schräg auf den
 * Bildschirm schaut. Ein Ort zwischen den Farbpunkten, mit u und v von 0 bis 1, liegt im Bild bei
 * x = (across.x·u + down.x·v + start.x) / (across.w·u + down.w·v + 1), für y gleich.
 */
export interface Homography {
  across: Point & { w: number }
  down: Point & { w: number }
  start: Point
}

/** Berechnet die Abbildung aus den vier Ecken. Nach Heckbert, 1989. */
export function homographyOf({ pink: a, green: b, yellow: c, blue: d }: Corners): Homography {
  const right = { x: b.x - c.x, y: b.y - c.y }
  const bottom = { x: d.x - c.x, y: d.y - c.y }
  const sum = { x: a.x - b.x + c.x - d.x, y: a.y - b.y + c.y - d.y }
  const area = right.x * bottom.y - bottom.x * right.y
  const g = (sum.x * bottom.y - bottom.x * sum.y) / area
  const h = (right.x * sum.y - sum.x * right.y) / area
  return {
    across: { x: b.x - a.x + g * b.x, y: b.y - a.y + g * b.y, w: g },
    down: { x: d.x - a.x + h * d.x, y: d.y - a.y + h * d.y, w: h },
    start: { x: a.x, y: a.y },
  }
}

export interface Sighting {
  /** Punkt der Szene in der Mitte des Kamerabilds. Dorthin zeigt das Handy. */
  point: Point
  /** Einheiten der Szene auf der Länge der längeren Bildseite. Wächst mit dem Abstand. */
  scale: number
}

/** Rechnet aus den vier Ecken zurück, wohin die Kamera schaut. Braucht weder Abstand noch Brennweite. */
export function sightingOf(corners: Corners): Sighting {
  // Gesucht sind u und v für die Bildmitte, also für x = y = 0
  const { across, down, start } = homographyOf(corners)
  const determinant = across.x * down.y - down.x * across.y
  const u = (down.x * start.y - down.y * start.x) / determinant
  const v = (across.y * start.x - across.x * start.y) / determinant

  const { pink: a, green: b, yellow: c, blue: d } = corners
  const quad = Math.abs((c.x - a.x) * (d.y - b.y) - (d.x - b.x) * (c.y - a.y)) / 2
  return {
    point: { x: MARKER_AREA.left + u * MARKER_AREA.width, y: MARKER_AREA.top + v * MARKER_AREA.height },
    scale: Math.sqrt((MARKER_AREA.width * MARKER_AREA.height) / quad),
  }
}
