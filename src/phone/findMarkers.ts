import type { ColorTable } from '../detection/color.ts'
import { findDiscs, type Ball } from '../detection/detect.ts'
import { perBall, type PerBall } from '../rig/balls.ts'
import type { Vec3 } from '../rig/geometry.ts'
import { MARKER_AREA, MARKER_RADIUS } from './markers.ts'
import type { Corners } from './messages.ts'
import { homographyOf } from './sighting.ts'

export interface MarkerSearch {
  /** Welche Farben als Punkt mit dunklem Hof im Bild sind. */
  found: PerBall<boolean>
  /** Nur gesetzt, wenn alle vier zusammen einen Bildschirm ergeben. */
  corners: Corners | null
}

const LIMITS = { min: 0.005, max: 0.12 }
/** So viele Punkte je Farbe kommen in die Auswahl. */
const FINALISTS = 4

/** Hier liegt der schwarze Hof, in Radien des Punkts. */
const HALO = 1.5
const HALO_SAMPLES = 16
/** Der Hof ist höchstens so hell, als Anteil der Helligkeit des Punkts. */
const HALO_BRIGHTNESS = 0.55
/** Am Rand des Fensters darf ein Teil des Hofs fehlen. */
const HALO_SHARE = 0.6

/** Sucht die Farbpunkte. Farbige Dinge im Zimmer stören nicht, solange der Bildschirm zu sehen ist. */
export function findMarkers(image: ImageData, table: ColorTable): MarkerSearch {
  // Erst alle Flächen, denn Holz oder Sand haben oft viele gelbliche Flecken. Einen dunklen Hof hat kaum eine
  const discs = findDiscs(image, table, LIMITS, Infinity)
  const { width, height } = image
  const size = Math.max(width, height)
  const dots = perBall((id) =>
    discs[id]
      .filter((disc) => hasHalo(image, disc))
      .slice(0, FINALISTS)
      .map(({ x, y, diameter }) => ({
        x: (x - width / 2) / size,
        y: (y - height / 2) / size,
        diameter: diameter / size,
      })),
  )
  const screen = pickScreen(dots)
  return {
    found: perBall((id) => dots[id].length > 0),
    corners: screen && perBall((id) => ({ x: screen[id].x, y: screen[id].y })),
  }
}

/** Ein leuchtender Punkt auf Schwarz: Rundherum ist es viel dunkler als in der Fläche. */
function hasHalo(image: ImageData, { x, y, diameter }: Ball): boolean {
  const { data, width, height } = image
  const brightness = (px: number, py: number): number | null => {
    const column = Math.floor(px)
    const row = Math.floor(py)
    if (column < 0 || row < 0 || column >= width || row >= height) return null
    const i = (row * width + column) * 4
    return Math.max(data[i], data[i + 1], data[i + 2])
  }
  const limit = (brightness(x, y) ?? 0) * HALO_BRIGHTNESS
  let dark = 0
  let seen = 0
  for (let i = 0; i < HALO_SAMPLES; i++) {
    const angle = (i / HALO_SAMPLES) * 2 * Math.PI
    const reach = (HALO * diameter) / 2
    const value = brightness(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach)
    if (value === null) continue
    seen++
    if (value <= limit) dark++
  }
  return seen >= HALO_SAMPLES / 2 && dark >= seen * HALO_SHARE
}

/** Übliche Brennweite einer Hauptkamera, in Längen der längeren Bildseite. */
const FOCAL = 0.78
/** So weit darf die Grösse der Punkte abweichen, von der Erwartung und voneinander. Als Faktoren. */
const SIZE_FACTOR = 1.5
const SIZE_SPREAD = 1.4
/** So schief dürfen die Seiten des Bildschirms zueinander stehen (Sinus des Winkels). */
const MAX_SKEW = 0.26
/** So weit darf das Verhältnis von Breite zu Höhe abweichen, als Faktor. */
const MAX_STRETCH = 1.3

/** Wählt je Farbe einen Punkt, sodass die vier wie die Ecken des Bildschirms liegen. */
function pickScreen({ pink, green, yellow, blue }: PerBall<Ball[]>): PerBall<Ball> | null {
  let best: PerBall<Ball> | null = null
  let bestError = Infinity
  for (const a of pink) {
    for (const b of green) {
      for (const c of yellow) {
        for (const d of blue) {
          const corners = { pink: a, green: b, yellow: c, blue: d }
          const error = screenError(corners)
          if (error >= bestError) continue
          best = corners
          bestError = error
        }
      }
    }
  }
  return best
}

/**
 * Wie schlecht vier Punkte zum Bildschirm passen, unendlich wenn es keiner sein kann. Aus vier Punkten
 * lässt sich immer eine Perspektive berechnen. Nur beim Bildschirm stimmen dann auch die Grösse der Punkte
 * und die rechten Winkel. So fällt auf, wenn ein farbiger Gegenstand einen fehlenden Punkt ersetzt.
 */
function screenError(corners: PerBall<Ball>): number {
  const quad = [corners.pink, corners.green, corners.yellow, corners.blue]
  // Im Uhrzeigersinn und ohne einspringende Ecke, auch wenn das Handy gedreht ist
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [quad[i], quad[(i + 1) % 4], quad[(i + 2) % 4]]
    if ((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) <= 0) return Infinity
  }
  const { across, down, start } = homographyOf(corners)
  const { width, height } = MARKER_AREA

  // Abweichung der Grössen, logarithmisch. Weit entfernte Ecken des Bildschirms erscheinen kleiner
  const determinant =
    across.x * (down.y - start.y * down.w) -
    down.x * (across.y - start.y * across.w) +
    start.x * (across.y * down.w - down.y * across.w)
  const sizes = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v], i) => {
    const depth = across.w * u + down.w * v + 1
    const expected = 2 * MARKER_RADIUS * Math.sqrt(Math.abs(determinant) / depth ** 3 / (width * height))
    return Math.log(quad[i].diameter / expected)
  })
  const spread = Math.max(...sizes) - Math.min(...sizes)

  // Seiten des Bildschirms im Raum. Sie stehen senkrecht aufeinander und haben denselben Massstab
  const side = ({ x, y, w }: typeof across, length: number): Vec3 => ({
    x: x / FOCAL / length,
    y: y / FOCAL / length,
    z: w / length,
  })
  const [a, b] = [side(across, width), side(down, height)]
  const lengths = [a, b].map(({ x, y, z }) => Math.hypot(x, y, z))
  const skew = Math.abs(a.x * b.x + a.y * b.y + a.z * b.z) / (lengths[0] * lengths[1])
  const stretch = Math.abs(Math.log(lengths[0] / lengths[1]))

  const possible =
    Math.max(...sizes.map(Math.abs)) <= Math.log(SIZE_FACTOR) &&
    spread <= Math.log(SIZE_SPREAD) &&
    skew <= MAX_SKEW &&
    stretch <= Math.log(MAX_STRETCH)
  return possible ? spread + skew + stretch : Infinity
}
