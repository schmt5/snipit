import { MARKER_HALO, MARKERS } from '../phone/markers.ts'
import { easeScope, RESTART_SECONDS, type Game } from './game.ts'
import { WORLD } from './terrain.ts'

type Context = CanvasRenderingContext2D

const PANEL = 'rgb(8 10 14 / 0.8)'
/** Ab hier wird es eng. */
const HIGH_ATTENTION = 0.65
/** Abstand der Anzeige vom linken Rand. Mit Farbpunkten steht sie rechts vom Punkt in der Ecke. */
const LEFT = 24
const LEFT_WITH_MARKER = MARKERS.pink.x + MARKER_HALO + 12

/** Aufmerksamkeit und Treffer oben links, nach der Entdeckung das Ergebnis der Runde. */
export function drawStatus(ctx: Context, game: Game, markers: boolean): void {
  const visible = 1 - easeScope(game.closeup)
  if (visible === 0) return
  ctx.save()
  ctx.textBaseline = 'middle'
  ctx.globalAlpha = visible
  if (game.discoveredFor === null) drawAttention(ctx, game, markers ? LEFT_WITH_MARKER : LEFT)
  else drawDiscovered(ctx, game, game.discoveredFor)
  ctx.restore()
}

function drawAttention(ctx: Context, { attention, kills }: Game, x: number): void {
  const [y, width] = [24, 216]
  ctx.fillStyle = PANEL
  ctx.beginPath()
  ctx.roundRect(x, y, width, 94, 8)
  ctx.fill()

  ctx.font = '600 18px system-ui, sans-serif'
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.fillText('Aufmerksamkeit', x + 14, y + 22)
  ctx.fillText('Ausgeschaltet', x + 14, y + 73)
  ctx.textAlign = 'right'
  ctx.fillText(String(kills), x + width - 14, y + 73)

  const length = width - 28
  ctx.fillStyle = '#3a414c'
  ctx.beginPath()
  ctx.roundRect(x + 14, y + 38, length, 10, 5)
  ctx.fill()
  if (attention === 0) return
  ctx.fillStyle = attention < HIGH_ATTENTION ? '#ffb35c' : '#ff6b57'
  ctx.beginPath()
  // Nie schmaler als die Rundung
  ctx.roundRect(x + 14, y + 38, Math.max(10, length * attention), 10, 5)
  ctx.fill()
}

function drawDiscovered(ctx: Context, { kills }: Game, seconds: number): void {
  const x = WORLD.width / 2
  const y = WORLD.height / 2
  ctx.globalAlpha *= Math.min(1, seconds * 3)
  ctx.fillStyle = 'rgb(5 6 8 / 0.6)'
  ctx.fillRect(0, 0, WORLD.width, WORLD.height)
  ctx.fillStyle = PANEL
  ctx.beginPath()
  ctx.roundRect(x - 230, y - 110, 460, 220, 12)
  ctx.fill()

  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 52px system-ui, sans-serif'
  ctx.fillText('Entdeckt', x, y - 50)
  ctx.font = '600 26px system-ui, sans-serif'
  ctx.fillText(kills === 1 ? '1 Person ausgeschaltet' : `${kills} Personen ausgeschaltet`, x, y + 10)
  if (seconds < RESTART_SECONDS) return
  ctx.fillStyle = '#ffb35c'
  ctx.font = '600 20px system-ui, sans-serif'
  ctx.fillText('Schiessen startet eine neue Runde', x, y + 66)
}
