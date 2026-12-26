import { drawMarkers } from '../phone/drawMarkers.ts'
import { drawStatus } from './drawStatus.ts'
import { drawFront, drawTerrain, type Frame } from './drawTerrain.ts'
import { drawPerson } from './drawPerson.ts'
import { dropAt } from './ballistics.ts'
import type { Breath } from './breath.ts'
import type { Zone } from './falls.ts'
import { easeScope, ESCAPE_SECONDS, recoil, SCOPE_ZOOM, zoomOf, type Game, type Impact } from './game.ts'
import { groundAt, SPOTS, WORLD, type Point, type Surface } from './terrain.ts'
import { poseOf, type Hit, type Pose } from './person.ts'

type Context = CanvasRenderingContext2D

const CENTER = { x: WORLD.width / 2, y: WORLD.height / 2 }
const SCOPE_RADIUS = 415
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
  const closeup = easeScope(game.closeup)
  const scope = easeScope(game.scope)
  const pose = poseOf(game.person, game.time)
  const { focus, zoom } = cameraOf(game, pose, closeup, reducedMotion)

  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, WORLD.width, WORLD.height)
  ctx.save()
  ctx.translate(CENTER.x, CENTER.y)
  ctx.scale(zoom, zoom)
  ctx.translate(-focus.x, -focus.y)
  const frame = frameOf(focus, zoom, closeup === 0 ? lensOf(scope) : null)
  drawTerrain(ctx, game.time, frame)
  if (game.escapedFor === null) drawPerson(ctx, game, pose)
  // Das Gebüsch, in dem sie gerade verschwunden ist, raschelt
  const shaking = game.escapedFor === null ? -1 : SPOTS.indexOf(game.person.spot)
  const sway = Math.sin(game.time * 31) * Math.exp(-(game.escapedFor ?? 0) * 2.2) * 0.07
  drawFront(ctx, frame, shaking, sway)
  for (const impact of game.impacts) drawImpact(ctx, impact)
  ctx.restore()

  if (closeup < 1) {
    drawLens(ctx, scope, closeup, game.drift)
    drawBreath(ctx, game.breath, scope * (1 - closeup))
  }
  if (game.escapedFor !== null) drawEscaped(ctx, game.escapedFor)
  if (closeup > 0) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, WORLD.width, 64 * closeup)
    ctx.fillRect(0, WORLD.height - 64 * closeup, WORLD.width, 64 * closeup)
    if (game.person.hit) drawCaption(ctx, game.person.hit, closeup)
  }
  drawStatus(ctx, game, markers)
  if (markers) drawMarkers(ctx)
}

/** Sichtbarer Ausschnitt der Szene: nur, was in der Linse liegt. In der Nahaufnahme das ganze Bild. */
function frameOf(focus: Point, zoom: number, lens: Lens | null): Frame {
  const width = lens ? lens.radius + lens.offset : CENTER.x
  const height = lens ? lens.radius : CENTER.y
  return {
    left: focus.x - width / zoom,
    right: focus.x + width / zoom,
    top: focus.y - height / zoom,
    bottom: focus.y + height / zoom,
  }
}

/** Welcher Punkt der Szene (`focus`) in der Bildmitte liegt und wie gross alles ist. */
function cameraOf(game: Game, pose: Pose, closeup: number, reducedMotion: boolean) {
  const kick = reducedMotion ? { x: 0, y: 0 } : recoil(game)
  const aim = { x: game.aim.x + kick.x, y: game.aim.y + kick.y }
  const mix = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  const zoom = zoomOf(game)

  const { spot, x } = game.person
  const body = {
    x: (pose.hip.x + pose.neck.x) / 2,
    y: groundAt(spot, x) - spot.height * 0.36,
  }
  const bodyZoom = (WORLD.height * CLOSEUP_SIZE) / spot.height
  return {
    focus: mix(aim, body, closeup),
    zoom: zoom * (bodyZoom / zoom) ** closeup,
  }
}

function drawEscaped(ctx: Context, seconds: number): void {
  const alpha = Math.min(1, seconds * 5, (ESCAPE_SECONDS - seconds) * 3)
  ctx.save()
  ctx.globalAlpha = Math.max(0, alpha)
  ctx.font = '600 24px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = 'rgb(8 10 14 / 0.8)'
  ctx.beginPath()
  ctx.roundRect(CENTER.x - 90, WORLD.height - 78, 180, 46, 8)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.fillText('Entkommen', CENTER.x, WORLD.height - 54)
  ctx.restore()
}

const ZONE_NAMES: Record<Zone, string> = {
  head: 'Kopf',
  chest: 'Brust',
  belly: 'Bauch',
  arm: 'Arm',
  leg: 'Bein',
}

/** Zeigt im unteren Balken der Nahaufnahme, wo der Schuss getroffen hat. */
function drawCaption(ctx: Context, { zone, lethal }: Hit, alpha: number): void {
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.font = '600 24px system-ui, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = lethal ? '#ffffff' : '#ffb35c'
  ctx.fillText(`${ZONE_NAMES[zone]}: ${lethal ? 'tödlich' : 'verletzt'}`, CENTER.x, WORLD.height - 31)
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

interface Lens {
  radius: number
  /** So weit liegen die beiden Rohre des Feldstechers von der Mitte weg. */
  offset: number
}

const BINOCULARS: Lens = { radius: 395, offset: 205 }

/** Beim Wechsel schieben sich die beiden Kreise des Feldstechers zum Zielfernrohr zusammen. */
const lensOf = (scope: number): Lens => ({
  radius: BINOCULARS.radius + (SCOPE_RADIUS - BINOCULARS.radius) * scope,
  offset: BINOCULARS.offset * (1 - scope),
})

/** Feldstecher (`scope` = 0) oder Zielfernrohr (1). In der Nahaufnahme öffnet sich die Linse nach aussen. */
function drawLens(ctx: Context, scope: number, closeup: number, drift: Point): void {
  const { radius, offset } = lensOf(scope)
  const open = radius + closeup * 900
  if (offset === 0) {
    drawTube(ctx, CENTER, open, drift)
  } else {
    // Die Rohre überlappen sich, darum zeichnet jedes nur seine Hälfte. Die Grenze liegt genau auf
    // einem Bildpunkt, sonst wäre dort eine feine Linie zu sehen
    const scale = ctx.canvas.width / WORLD.width
    const middle = Math.round(CENTER.x * scale) / scale
    for (const side of [-1, 1]) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(side < 0 ? 0 : middle, 0, side < 0 ? middle : WORLD.width - middle, WORLD.height)
      ctx.clip()
      drawTube(ctx, { x: CENTER.x + side * offset, y: CENTER.y }, open, drift)
      ctx.restore()
    }
  }
  ctx.save()
  ctx.globalAlpha = scope * (1 - closeup)
  drawReticle(ctx, CENTER)
  ctx.globalAlpha = (1 - scope) * (1 - closeup)
  drawCenterMark(ctx, CENTER)
  ctx.restore()
}

/** Schwarzer Rand mit rundem Ausschnitt. */
function drawTube(ctx: Context, { x, y }: Point, radius: number, drift: Point): void {
  ctx.fillStyle = '#050608'
  ctx.beginPath()
  ctx.rect(0, 0, WORLD.width, WORLD.height)
  ctx.arc(x, y, radius, 0, 2 * Math.PI, true)
  ctx.fill()

  // Schatten am Rand der Linse, der bei schnellen Bewegungen ins Bild rutscht
  const length = Math.hypot(drift.x, drift.y)
  const shift = length > 0 ? (55 * length) / (length + 90) / length : 0
  const sx = x - drift.x * shift
  const sy = y - drift.y * shift
  const shade = ctx.createRadialGradient(sx, sy, radius * 0.72, sx, sy, radius * 1.02)
  shade.addColorStop(0, 'rgb(5 6 8 / 0)')
  shade.addColorStop(0.65, 'rgb(5 6 8 / 0.28)')
  shade.addColorStop(1, 'rgb(5 6 8 / 1)')
  ctx.fillStyle = shade
  ctx.beginPath()
  ctx.arc(x, y, radius + 1, 0, 2 * Math.PI)
  ctx.fill()

  ctx.strokeStyle = '#20242b'
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.arc(x, y, radius + 2, 0, 2 * Math.PI)
  ctx.stroke()
}

/** Kleine Marke im Feldstecher. Dort setzt das Zielfernrohr an. */
function drawCenterMark(ctx: Context, { x, y }: Point): void {
  ctx.strokeStyle = 'rgb(8 9 11 / 0.7)'
  ctx.lineWidth = 1.6
  ctx.lineCap = 'butt'
  ctx.beginPath()
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    ctx.moveTo(x + dx * 7, y + dy * 7)
    ctx.lineTo(x + dx * 20, y + dy * 20)
  }
  ctx.stroke()
}

/** Bogen am Rand der Linse mit der restlichen Luft. Bei voller Luft ist er unsichtbar. */
function drawBreath(ctx: Context, { left }: Breath, amount: number): void {
  const from = 0.12 * Math.PI
  const length = 0.26 * Math.PI
  const arc = (part: number, width: number, color: string) => {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    ctx.arc(CENTER.x, CENTER.y, SCOPE_RADIUS + 22, from, from + length * part)
    ctx.stroke()
  }
  ctx.save()
  ctx.globalAlpha = amount * Math.min(1, (1 - left) * 12)
  ctx.lineCap = 'round'
  arc(1, 8, '#262b33')
  if (left > 0) arc(left, 5, left < 0.3 ? '#ff9b45' : '#dfe6ec')
  ctx.restore()
}

const MARK_METRES = [200, 250, 300, 350]

function drawReticle(ctx: Context, { x, y }: Point): void {
  ctx.strokeStyle = '#08090b'
  ctx.lineCap = 'butt'
  const cross = (from: number, to: number, width: number) => {
    ctx.lineWidth = width
    ctx.beginPath()
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(x + dx * from, y + dy * from)
      ctx.lineTo(x + dx * to, y + dy * to)
    }
    ctx.stroke()
  }
  cross(0, 230, 1.6)
  cross(230, SCOPE_RADIUS, 7)

  ctx.lineWidth = 1.6
  ctx.beginPath()
  for (let offset = 46; offset < 230; offset += 46) {
    for (const side of [-offset, offset]) {
      ctx.moveTo(x + side, y - 6)
      ctx.lineTo(x + side, y + 6)
    }
  }
  // Haltemarken: Dort trifft der Schuss auf diese Distanzen
  for (const [i, metres] of MARK_METRES.entries()) {
    const markY = y + dropAt(metres) * SCOPE_ZOOM
    const width = 15 - i * 3
    ctx.moveTo(x - width, markY)
    ctx.lineTo(x + width, markY)
  }
  ctx.stroke()
}
