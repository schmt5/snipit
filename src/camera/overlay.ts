import type { Detection } from '../detection/detect.ts'
import { BALL_IDS } from '../rig/balls.ts'

/** Zeichnet das ausgewertete Bild und darüber die gefundenen Kugeln. */
export function drawFrame(canvas: HTMLCanvasElement, frame: VideoFrame, detection: Detection): void {
  const { displayWidth: width, displayHeight: height } = frame
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const context = canvas.getContext('2d')!
  context.drawImage(frame, 0, 0, width, height)

  context.font = '600 22px system-ui, sans-serif'
  BALL_IDS.forEach((id, index) => {
    const ball = detection[id]
    if (!ball) return
    const radius = ball.diameter / 2 + 5
    const path = new Path2D()
    path.arc(ball.x, ball.y, radius, 0, 2 * Math.PI)
    path.moveTo(ball.x - 6, ball.y)
    path.lineTo(ball.x + 6, ball.y)
    path.moveTo(ball.x, ball.y - 6)
    path.lineTo(ball.x, ball.y + 6)

    // Dunkler Rand unter der weissen Linie, damit sie auf jedem Hintergrund sichtbar ist.
    for (const [color, lineWidth] of [['rgb(0 0 0 / 0.7)', 5], ['white', 2]] as const) {
      context.strokeStyle = color
      context.lineWidth = lineWidth
      context.stroke(path)
    }
    const label = String(index + 1)
    context.lineWidth = 4
    context.strokeStyle = 'rgb(0 0 0 / 0.7)'
    context.strokeText(label, ball.x + radius + 4, ball.y - radius + 8)
    context.fillStyle = 'white'
    context.fillText(label, ball.x + radius + 4, ball.y - radius + 8)
  })
}
