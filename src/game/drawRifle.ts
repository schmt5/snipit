import { INK } from './pen.ts'
import type { Rifle } from './rifle.ts'
import type { Point } from './terrain.ts'

type Context = CanvasRenderingContext2D

const FLASH_SECONDS = 0.05
const SMOKE_SECONDS = 0.9

/** Zeichnet das Gewehr, das Mündungsfeuer und den Rauch in Einheiten des Bildschirms. */
export function drawRifle(ctx: Context, { pieces, muzzle, muzzleScale }: Rifle, sinceShot: number): void {
  drawSmoke(ctx, muzzle, muzzleScale, sinceShot)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const piece of pieces) {
    if (piece.kind === 'limb') {
      const { from, to, widths, fill } = piece
      const rim = Math.min(3.2, 0.7 + widths[0] * 0.03)
      drawLimb(ctx, from, to, widths[0] / 2 + rim, widths[1] / 2 + rim, INK)
      drawLimb(ctx, from, to, widths[0] / 2, widths[1] / 2, fill)
      continue
    }
    ctx.beginPath()
    for (const { x, y } of piece.points) ctx.lineTo(x, y)
    if (piece.kind === 'face') {
      ctx.closePath()
      ctx.fillStyle = piece.fill
      ctx.fill()
      // Schliesst die feinen Lücken zwischen benachbarten Flächen
      ctx.strokeStyle = piece.fill
      ctx.lineWidth = 0.8
    } else {
      ctx.strokeStyle = INK
      ctx.lineWidth = piece.width
    }
    ctx.stroke()
  }
}

/** Glied mit runden Enden und verschiedenen Radien. */
function drawLimb(ctx: Context, a: Point, b: Point, ra: number, rb: number, fill: string): void {
  const length = Math.hypot(b.x - a.x, b.y - a.y)
  const direction = Math.atan2(b.y - a.y, b.x - a.x)
  // Winkel, an dem die gemeinsame Tangente die Kreise berührt
  const touch = length > Math.abs(ra - rb) ? Math.acos((ra - rb) / length) : ra > rb ? 0 : Math.PI
  ctx.fillStyle = fill
  ctx.beginPath()
  ctx.arc(a.x, a.y, ra, direction + touch, direction - touch + 2 * Math.PI)
  ctx.arc(b.x, b.y, rb, direction - touch, direction + touch)
  ctx.closePath()
  ctx.fill()
}

function drawSmoke(ctx: Context, { x, y }: Point, scale: number, age: number): void {
  if (age > SMOKE_SECONDS) return
  const t = age / SMOKE_SECONDS
  for (let i = 0; i < 5; i++) {
    const angle = i * 2.4
    const spread = scale * (0.02 + 0.07 * Math.sqrt(t))
    const radius = scale * (0.015 + 0.05 * Math.sqrt(t)) * (1 - i * 0.1)
    ctx.fillStyle = `rgb(236 230 214 / ${0.4 * (1 - t) ** 2})`
    ctx.beginPath()
    ctx.arc(x + Math.cos(angle) * spread, y + Math.sin(angle) * spread * 0.7 - scale * 0.08 * t, radius, 0, 2 * Math.PI)
    ctx.fill()
  }
  if (age > FLASH_SECONDS) return
  for (const [size, color] of [[0.085, '#ffb648'], [0.05, '#fff3c4']] as const) {
    ctx.fillStyle = color
    ctx.beginPath()
    for (let i = 0; i < 14; i++) {
      const reach = scale * size * (i % 2 ? 0.42 : 0.8 + 0.2 * Math.sin(i * 5))
      ctx.lineTo(x + Math.cos((i / 14) * 6.283) * reach, y + Math.sin((i / 14) * 6.283) * reach)
    }
    ctx.closePath()
    ctx.fill()
  }
}
