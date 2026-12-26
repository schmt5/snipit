import { drawMarkers } from '../phone/drawMarkers.ts'
import { drawStatus } from './drawStatus.ts'
import { drawRifle } from './drawRifle.ts'
import { drawParapet } from './drawParapet.ts'
import { drawScreen, drawTerrain } from './drawTerrain.ts'
import { drawPerson } from './drawPerson.ts'
import type { Breath } from './breath.ts'
import { smooth, type Zone } from './falls.ts'
import { getScenery } from './scenery.ts'
import { easeRaise, HIP_SPREAD, recoil, RELOAD_SECONDS, type Game, type Impact } from './game.ts'
import { rifleOf } from './rifle.ts'
import { depthOf, groundAt, WORLD, type Surface } from './terrain.ts'
import { toScene } from './view.ts'
import { isAlive, MAX_DAMAGE, poseOf, type Hit, type Person, type Pose } from './person.ts'

type Context = CanvasRenderingContext2D

const CENTER = { x: WORLD.width / 2, y: WORLD.height / 2 }
/** Höhe der stehenden Person in der Nahaufnahme, als Anteil der Bildhöhe. */
const CLOSEUP_SIZE = 0.52

export interface DrawOptions {
  reducedMotion: boolean
  /** Farbpunkte in den Ecken, an denen sich das Handy orientiert. */
  markers: boolean
}

/** Zeichnet den Stand des Spiels auf die ganze Fläche. Verändert nichts am Spiel. */
export function drawGame(ctx: Context, game: Game, { reducedMotion, markers }: DrawOptions): void {
  const scale = ctx.canvas.width / WORLD.width
  const closeup = easeRaise(game.closeup)
  const raise = easeRaise(game.raise)
  const { focus, zoom } = cameraOf(game, closeup)
  const kick = reducedMotion ? { x: 0, y: 0 } : recoil(game)
  const frame = {
    left: focus.x + (kick.x - CENTER.x) / zoom,
    right: focus.x + (kick.x + CENTER.x) / zoom,
    top: focus.y + (kick.y - CENTER.y) / zoom,
    bottom: focus.y + (kick.y + CENTER.y) / zoom,
  }

  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.save()
  ctx.scale(zoom, zoom)
  ctx.translate(-frame.left, -frame.top)
  drawTerrain(ctx, game.time, frame)
  // Gegner und Deckungen von hinten nach vorne
  const layers = [
    ...getScenery().screens.map((screen) => ({ depth: screen.foot, draw: () => drawScreen(ctx, screen, frame) })),
    ...game.soldiers.map((soldier) => ({
      depth: depthOf(soldier.spot),
      draw: () => drawPerson(ctx, soldier, game.time, poseOf(soldier, game.time)),
    })),
  ].sort((a, b) => a.depth - b.depth)
  for (const { draw } of layers) draw()
  for (const soldier of game.soldiers) drawLife(ctx, soldier, game.time, 1 - closeup)
  for (const impact of game.impacts) drawImpact(ctx, impact)
  ctx.restore()

  if (closeup < 1) {
    ctx.save()
    ctx.globalAlpha = 1 - closeup
    drawParapet(ctx, game.duck)
    ctx.restore()
    drawRifle(ctx, rifleOf(game, Math.max(closeup, easeRaise(game.duck) * DUCKED_RIFLE)), game.sinceShot)
    drawSpread(ctx, game, (1 - raise) * (1 - closeup) * (1 - game.duck) * (game.sinceShot < RELOAD_SECONDS ? 0.35 : 1))
    drawBreath(ctx, game.breath, raise * (1 - closeup))
  }
  if (game.sinceHurt < HURT_SECONDS) drawHurt(ctx, 1 - game.sinceHurt / HURT_SECONDS)
  if (closeup > 0) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, WORLD.width, 64 * closeup)
    ctx.fillRect(0, WORLD.height - 64 * closeup, WORLD.width, 64 * closeup)
    if (game.closeupOf?.hit) drawCaption(ctx, game.closeupOf.hit, closeup)
  }
  drawStatus(ctx, game, markers)
  if (markers) drawMarkers(ctx)
}

/** So weit senkt sich das Gewehr in Deckung. Beim Nachladen bleibt es zu sehen. */
const DUCKED_RIFLE = 0.12
/** So lange bleibt der Bildrand nach einem Treffer rot. */
const HURT_SECONDS = 0.9

/** Welcher Teil der Szene zu sehen ist: `focus` liegt in der Bildmitte. */
function cameraOf(game: Game, closeup: number) {
  const middle = toScene(game.view, CENTER)
  if (!game.closeupOf) return { focus: middle, zoom: game.view.zoom }
  const { spot, x } = game.closeupOf
  const pose: Pose = poseOf(game.closeupOf, game.time)
  const body = {
    x: (pose.hip.x + pose.neck.x) / 2,
    y: groundAt(spot, x) - spot.height * 0.36,
  }
  const { zoom } = game.view
  const bodyZoom = (WORLD.height * CLOSEUP_SIZE) / spot.height
  const mix = (a: number, b: number) => a + (b - a) * closeup
  return {
    focus: { x: mix(middle.x, body.x), y: mix(middle.y, body.y) },
    zoom: zoom * (bodyZoom / zoom) ** closeup,
  }
}

/** Zeigt ohne zu zielen, wohin der Lauf ungefähr schiesst. Im Anschlag gibt es nur Kimme und Korn. */
function drawSpread(ctx: Context, { pointer }: Game, alpha: number): void {
  if (alpha === 0) return
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.lineCap = 'round'
  for (const [width, color] of [[6.5, 'rgb(20 16 12 / 0.7)'], [3, '#fff6e0']] as const) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(pointer.x + dx * HIP_SPREAD, pointer.y + dy * HIP_SPREAD)
      ctx.lineTo(pointer.x + dx * (HIP_SPREAD + 12), pointer.y + dy * (HIP_SPREAD + 12))
    }
    ctx.stroke()
  }
  ctx.restore()
}

/** Restliche Luft als Balken unten in der Mitte. Bei voller Luft ist er unsichtbar. */
function drawBreath(ctx: Context, { left }: Breath, amount: number): void {
  const alpha = amount * Math.min(1, (1 - left) * 12)
  if (alpha === 0) return
  const [width, y] = [220, WORLD.height - 34]
  const x = CENTER.x - width / 2
  const bar = (length: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x, y, Math.max(10, length), 10, 5)
    ctx.fill()
  }
  ctx.save()
  ctx.globalAlpha = alpha
  bar(width, 'rgb(8 10 14 / 0.8)')
  if (left > 0) bar(width * left, left < 0.3 ? '#ff9b45' : '#dfe6ec')
  ctx.restore()
}

/** Roter Bildrand, wenn man selber getroffen wird. */
function drawHurt(ctx: Context, strength: number): void {
  const { width, height } = WORLD
  const glow = ctx.createRadialGradient(CENTER.x, CENTER.y, height * 0.35, CENTER.x, CENTER.y, width * 0.6)
  glow.addColorStop(0, 'rgb(150 12 12 / 0)')
  glow.addColorStop(1, `rgb(150 12 12 / ${0.85 * strength})`)
  ctx.fillStyle = glow
  ctx.fillRect(0, 0, width, height)
}

/** So lange zeigt ein Balken über einem Verletzten, wie viel Leben ihm bleibt. */
const LIFE_SECONDS = 1.8
/** In dieser Zeit sinkt das Leben nach einem Treffer. */
const DRAIN_SECONDS = 0.5

function drawLife(ctx: Context, soldier: Person, time: number, alpha: number): void {
  const wound = soldier.wounds.at(-1)
  if (!wound || !isAlive(soldier)) return
  const age = time - wound.at
  if (age > LIFE_SECONDS || alpha === 0) return
  const { height } = soldier.spot
  const { head } = poseOf(soldier, time)
  const [width, thick] = [height * 0.42, height * 0.035]
  const [x, y] = [head.x - width / 2, head.y - height * 0.2]
  const before = soldier.hit?.damage.before ?? soldier.damage
  const lost = before + (soldier.damage - before) * smooth(Math.min(1, age / DRAIN_SECONDS))
  ctx.save()
  ctx.globalAlpha = alpha * Math.min(1, (LIFE_SECONDS - age) * 4)
  const bar = (inset: number, share: number, color: string) => {
    ctx.fillStyle = color
    ctx.beginPath()
    ctx.roundRect(x - inset, y - inset, width * share + 2 * inset, thick + 2 * inset, thick / 2 + inset)
    ctx.fill()
  }
  bar(thick * 0.45, 1, 'rgb(8 10 14 / 0.8)')
  bar(0, 1 - lost / MAX_DAMAGE, '#ffb35c')
  ctx.restore()
}

const ZONE_NAMES: Record<Zone, string> = {
  head: 'Kopf',
  chest: 'Brust',
  belly: 'Bauch',
  arm: 'Arm',
  leg: 'Bein',
}

/** Zeigt im unteren Balken der Nahaufnahme, wo der tödliche Schuss getroffen hat. */
function drawCaption(ctx: Context, { zone }: Hit, alpha: number): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.font = '600 24px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText(`${ZONE_NAMES[zone]}: tödlich`, CENTER.x, WORLD.height - 31)
  ctx.restore()
}

const DEBRIS: Record<Exclude<Surface, 'sky'>, string> = {
  sand: '176 138 88',
  grass: '122 104 70',
  water: '255 255 255',
  wood: '214 170 116',
  metal: '255 214 130',
  stone: '196 180 158',
}

function drawImpact(ctx: Context, { x, y, surface, age }: Impact): void {
  if (surface === 'sky') return
  const color = DEBRIS[surface]
  if (surface === 'water') {
    ctx.strokeStyle = `rgb(${color} / ${0.8 * (1 - age)})`
    ctx.lineWidth = 0.7
    ctx.beginPath()
    ctx.ellipse(x, y, 3 + age * 16, 1 + age * 4, 0, 0, 2 * Math.PI)
    ctx.stroke()
  } else {
    // Einschussloch, das mit der Staubwolke verschwindet
    ctx.fillStyle = `rgb(60 45 35 / ${0.7 * (1 - age)})`
    ctx.beginPath()
    ctx.ellipse(x, y, 1.3, 0.8, 0, 0, 2 * Math.PI)
    ctx.fill()
  }
  // Spritzer nach oben: schnell hinaus, dann langsamer und zurück zum Boden
  const spread = 1 - (1 - age) ** 3
  ctx.fillStyle = `rgb(${color} / ${0.85 * (1 - age)})`
  for (let i = 0; i < 9; i++) {
    const side = (i - 4) / 4
    const height = (1 - side * side * 0.7) * (surface === 'water' ? 20 : 13)
    ctx.beginPath()
    ctx.arc(
      x + side * spread * 7,
      y - height * spread + age * age * height * 0.8,
      0.8 + spread * (2.4 - Math.abs(side)),
      0,
      2 * Math.PI,
    )
    ctx.fill()
  }
}
