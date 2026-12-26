import { BALL_IDS } from '../rig/balls.ts'
import { MARKER_FILL, MARKER_HALO, MARKER_RADIUS, MARKERS } from './markers.ts'

/** Zeichnet die Farbpunkte in Einheiten der Szene. Sie müssen über allem anderen liegen. */
export function drawMarkers(ctx: CanvasRenderingContext2D): void {
  for (const id of BALL_IDS) {
    const { x, y } = MARKERS[id]
    for (const [radius, color] of [[MARKER_HALO, '#000'], [MARKER_RADIUS, MARKER_FILL[id]]] as const) {
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x, y, radius, 0, 2 * Math.PI)
      ctx.fill()
    }
  }
}
