import { MARKER_HALO, MARKERS } from '../phone/markers.ts'
import { easeRaise, MAX_HEALTH, RESTART_SECONDS, type Game } from './game.ts'
import { isAlive } from './person.ts'
import { WORLD } from './terrain.ts'

type Context = CanvasRenderingContext2D

const PANEL = 'rgb(8 10 14 / 0.8)'
/** Abstand der Anzeige vom linken Rand. Mit Farbpunkten steht sie rechts vom Punkt in der Ecke. */
const LEFT = 24
const LEFT_WITH_MARKER = MARKERS.pink.x + MARKER_HALO + 12

/** Eigenes Leben und verbleibende Gegner oben links, am Ende das Ergebnis. */
export function drawStatus(ctx: Context, game: Game, markers: boolean): void {
  const visible = 1 - easeRaise(game.closeup)
  if (visible === 0) return
  ctx.save()
  ctx.textBaseline = 'middle'
  ctx.globalAlpha = visible
  if (game.result) drawResult(ctx, game, game.result)
  else drawFight(ctx, game, markers ? LEFT_WITH_MARKER : LEFT)
  ctx.restore()
}

function drawFight(ctx: Context, { health, soldiers }: Game, x: number): void {
  const [y, width] = [24, 216]
  ctx.fillStyle = PANEL
  ctx.beginPath()
  ctx.roundRect(x, y, width, 94, 8)
  ctx.fill()

  ctx.font = '600 18px system-ui, sans-serif'
  ctx.fillStyle = '#ffffff'
  ctx.textAlign = 'left'
  ctx.fillText('Leben', x + 14, y + 22)
  ctx.fillText('Gegner', x + 14, y + 73)
  ctx.textAlign = 'right'
  ctx.fillText(String(soldiers.filter(isAlive).length), x + width - 14, y + 73)

  // Ein Feld je Treffer, den man noch erträgt
  const gap = 6
  const field = (width - 28 - gap * (MAX_HEALTH - 1)) / MAX_HEALTH
  for (let i = 0; i < MAX_HEALTH; i++) {
    ctx.fillStyle = i >= health ? '#3a414c' : health > 1 ? '#8fcf7a' : '#ff6b57'
    ctx.beginPath()
    ctx.roundRect(x + 14 + i * (field + gap), y + 38, field, 12, 4)
    ctx.fill()
  }
}

function drawResult(ctx: Context, { soldiers, health }: Game, { won, age }: { won: boolean; age: number }): void {
  const x = WORLD.width / 2
  const y = WORLD.height / 2
  ctx.globalAlpha *= Math.min(1, age * 3)
  ctx.fillStyle = 'rgb(5 6 8 / 0.6)'
  ctx.fillRect(0, 0, WORLD.width, WORLD.height)
  ctx.fillStyle = PANEL
  ctx.beginPath()
  ctx.roundRect(x - 230, y - 110, 460, 220, 12)
  ctx.fill()

  const down = soldiers.filter((soldier) => !isAlive(soldier)).length
  ctx.textAlign = 'center'
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 52px system-ui, sans-serif'
  ctx.fillText(won ? 'Gewonnen' : 'Gefallen', x, y - 50)
  ctx.font = '600 26px system-ui, sans-serif'
  ctx.fillText(won ? `Leben übrig: ${health} von ${MAX_HEALTH}` : `${down} von ${soldiers.length} Gegnern ausgeschaltet`, x, y + 10)
  if (age < RESTART_SECONDS) return
  ctx.fillStyle = '#ffb35c'
  ctx.font = '600 20px system-ui, sans-serif'
  ctx.fillText('Schiessen startet ein neues Gefecht', x, y + 66)
}
