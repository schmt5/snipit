import { drawIsland } from './drawIsland.ts'
import { dropAt } from './blood.ts'
import type { Breath } from './breath.ts'
import { thudTime, type Zone } from './falls.ts'
import { easeScope, ESCAPE_SECONDS, recoil, zoomOf, type Game, type Impact } from './game.ts'
import { COVERS, groundAt, SPOTS, WORLD, type Leaf, type Point, type Spot, type Surface } from './island.ts'
import {
  ARM_RADIUS,
  HEAD_RADIUS,
  LEG_RADIUS,
  poseOf,
  TORSO_RADIUS,
  woundPoint,
  type Hit,
  type Person,
  type Pose,
} from './person.ts'

type Context = CanvasRenderingContext2D

const CENTER = { x: WORLD.width / 2, y: WORLD.height / 2 }
const SCOPE_RADIUS = 415
/** Höhe der stehenden Person in der Nahaufnahme, als Anteil der Bildhöhe. */
const CLOSEUP_SIZE = 0.52
const BLOOD = '#9c1216'

/** Zeichnet den Stand des Spiels auf die ganze Fläche. Verändert nichts am Spiel. */
export function drawGame(ctx: Context, game: Game, reducedMotion: boolean): void {
  const scale = ctx.canvas.width / WORLD.width
  const closeup = easeScope(game.closeup)
  // In der Nahaufnahme öffnet sich das Zielfernrohr nach aussen
  const scope = easeScope(game.scope) * (1 - closeup)
  const pose = poseOf(game.person, game.time)
  const { focus, cross, zoom } = cameraOf(game, pose, closeup, reducedMotion)

  ctx.setTransform(scale, 0, 0, scale, 0, 0)
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, WORLD.width, WORLD.height)
  ctx.save()
  ctx.translate(cross.x, cross.y)
  ctx.scale(zoom, zoom)
  ctx.translate(-focus.x, -focus.y)
  const left = focus.x - cross.x / zoom
  drawIsland(ctx, game.time, { left, right: left + WORLD.width / zoom, zoom })
  if (game.escapedFor === null) drawPerson(ctx, game, pose)
  drawCovers(ctx, game, { left, right: left + WORLD.width / zoom })
  for (const impact of game.impacts) drawImpact(ctx, impact)
  ctx.restore()

  if (game.scope > 0) {
    drawScope(ctx, scope, game.drift)
    drawBreath(ctx, game.breath, scope)
  } else if (closeup === 0) {
    drawCrosshair(ctx, cross)
  }
  if (game.escapedFor !== null) drawEscaped(ctx, game.escapedFor)
  if (closeup > 0) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, WORLD.width, 64 * closeup)
    ctx.fillRect(0, WORLD.height - 64 * closeup, WORLD.width, 64 * closeup)
    if (game.person.hit) drawCaption(ctx, game.person.hit, closeup)
  }
}

/** Welcher Punkt der Szene (`focus`) wo auf dem Bildschirm (`cross`) liegt und wie gross. */
function cameraOf(game: Game, pose: Pose, closeup: number, reducedMotion: boolean) {
  const kick = reducedMotion ? { x: 0, y: 0 } : recoil(game)
  const aim = { x: game.aim.x + kick.x, y: game.aim.y + kick.y }
  const mix = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  // Ohne Zielfernrohr wandert das Fadenkreuz über das Bild, mit Zielfernrohr das Bild darunter
  const cross = mix(aim, CENTER, easeScope(game.scope))
  const zoom = zoomOf(game)

  const { spot, x } = game.person
  const body = {
    x: (pose.hip.x + pose.neck.x) / 2,
    y: groundAt(spot, x) - spot.height * 0.36,
  }
  const bodyZoom = (WORLD.height * CLOSEUP_SIZE) / spot.height
  return {
    focus: mix(aim, body, closeup),
    cross: mix(cross, CENTER, closeup),
    zoom: zoom * (bodyZoom / zoom) ** closeup,
  }
}

function line(ctx: Context, width: number, color: string, points: Point[]): void {
  ctx.beginPath()
  for (const { x, y } of points) ctx.lineTo(x, y)
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()
}

/** Büsche vor der Person. Der, in dem sie gerade verschwunden ist, raschelt. */
function drawCovers(ctx: Context, game: Game, { left, right }: { left: number; right: number }): void {
  COVERS.forEach((leaves, i) => {
    const spot = SPOTS[i]
    if (spot.coverX + spot.height * 1.2 < left || spot.coverX - spot.height * 1.2 > right) return
    const shaking = game.escapedFor !== null && game.person.spot === spot
    const strength = shaking ? Math.exp(-game.escapedFor! * 2.2) * 0.05 * spot.height : 0
    drawBush(ctx, leaves, spot, Math.sin(game.time * 31) * strength)
  })
}

const LEAF_COLORS = ['#2d6a3a', '#317340', '#3f8a4a', '#469552', '#2a6236']

function drawBush(ctx: Context, leaves: Leaf[], spot: Spot, shake: number): void {
  const h = spot.height
  ctx.fillStyle = 'rgb(30 40 50 / 0.25)'
  ctx.beginPath()
  ctx.ellipse(spot.coverX, groundAt(spot, spot.coverX) + h * 0.03, h * 0.95, h * 0.07, 0, 0, 2 * Math.PI)
  ctx.fill()
  leaves.forEach(({ x, y, rx, ry }, i) => {
    const dx = shake * (i % 2 ? 1 : -1)
    ctx.fillStyle = LEAF_COLORS[i]
    ctx.beginPath()
    ctx.ellipse(x + dx, y, rx, ry, 0, 0, 2 * Math.PI)
    ctx.fill()
    // Hellere Blätter, damit der Busch im Zielfernrohr nicht flach wirkt
    ctx.fillStyle = 'rgb(150 200 110 / 0.3)'
    ctx.beginPath()
    for (let j = 0; j < 9; j++) {
      const angle = j * 2.4 + i
      const reach = 0.25 + 0.6 * ((j * 0.37) % 1)
      const lx = x + dx + Math.cos(angle) * rx * reach
      const ly = y + Math.sin(angle) * ry * reach
      ctx.moveTo(lx + 0.055 * h, ly)
      ctx.ellipse(lx, ly, 0.055 * h, 0.024 * h, angle, 0, 2 * Math.PI)
    }
    ctx.fill()
  })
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

const SKIN = '#c98f6b'
const SKIN_BACK = '#a97453'

function drawPerson(ctx: Context, { person, drops, time }: Game, pose: Pose): void {
  const { spot, hit, wounds } = person
  const { height } = spot
  const groundY = groundAt(spot, person.x)
  const points = [pose.head, pose.neck, pose.hip, ...pose.legs.flat()].map(({ x }) => x)
  const from = Math.min(...points)
  const to = Math.max(...points)
  ctx.fillStyle = 'rgb(30 40 50 / 0.28)'
  ctx.beginPath()
  ctx.ellipse((from + to) / 2, groundY + height * 0.03, (to - from) / 2 + height * 0.12, height * 0.045, 0, 0, 2 * Math.PI)
  ctx.fill()
  if (hit?.lethal) drawPool(ctx, hit, pose, height, spot)

  drawArm(ctx, pose.arms[0], height, '#2d6f9e', SKIN_BACK)
  drawLeg(ctx, pose.legs[0], pose.facing, height, '#1f2738')
  drawLeg(ctx, pose.legs[1], pose.facing, height, '#2a3449')
  drawTorso(ctx, pose, height)
  drawArm(ctx, pose.arms[1], height, '#3a84b4', SKIN)
  drawHead(ctx, pose, height, hit?.zone === 'head')
  if (hit?.zone === 'head') drawLostCap(ctx, hit, person, time)

  ctx.fillStyle = BLOOD
  for (const wound of wounds) {
    const { x, y } = woundPoint(pose, wound)
    ctx.beginPath()
    ctx.arc(x, y, height * (0.015 + 0.017 * Math.min(1, time - wound.at)), 0, 2 * Math.PI)
    ctx.fill()
  }
  ctx.beginPath()
  for (const drop of drops) {
    const { x, y, landed } = dropAt(drop, time, height)
    ctx.moveTo(x + drop.size, y)
    ctx.ellipse(x, y, drop.size * (landed ? 1.6 : 1), drop.size * (landed ? 0.6 : 1), 0, 0, 2 * Math.PI)
  }
  ctx.fill()
}

/** Rumpf mit Hals, etwas Bauch in Blickrichtung und Gürtel. */
function drawTorso(ctx: Context, pose: Pose, height: number): void {
  const { neck, hip, throat, facing } = pose
  const radius = TORSO_RADIUS * height
  line(ctx, 0.085 * height, SKIN_BACK, [neck, throat])
  const angle = Math.atan2(neck.x - hip.x, hip.y - neck.y)
  const length = Math.hypot(neck.x - hip.x, neck.y - hip.y)
  ctx.save()
  ctx.translate(hip.x, hip.y)
  ctx.rotate(angle)
  ctx.scale(facing < 0 ? -1 : 1, 1)
  // Hose bis zur Hüfte
  ctx.fillStyle = '#2a3449'
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, 2 * Math.PI)
  ctx.fill()
  // Pullover: Rücken fast gerade, vorne über dem Bauch gewölbt
  ctx.fillStyle = '#4a9acb'
  ctx.beginPath()
  ctx.moveTo(-radius * 0.98, radius * 0.2)
  ctx.lineTo(-radius * 0.95, -length)
  ctx.quadraticCurveTo(-radius * 0.9, -length - radius * 0.85, 0, -length - radius * 0.88)
  ctx.quadraticCurveTo(radius * 0.85, -length - radius * 0.8, radius * 0.95, -length)
  ctx.quadraticCurveTo(radius * 1.45, -length * 0.35, radius * 1.02, radius * 0.24)
  ctx.quadraticCurveTo(0, radius * 0.42, -radius * 0.98, radius * 0.2)
  ctx.fill()
  ctx.restore()
}

function drawArm(ctx: Context, [shoulder, elbow, hand]: Point[], height: number, sleeve: string, skin: string): void {
  const width = 2 * ARM_RADIUS * height
  ctx.fillStyle = skin
  ctx.beginPath()
  ctx.arc(hand.x, hand.y, 0.036 * height, 0, 2 * Math.PI)
  ctx.fill()
  // Der Ärmel hört kurz vor der Hand auf
  const cuff = { x: elbow.x + (hand.x - elbow.x) * 0.72, y: elbow.y + (hand.y - elbow.y) * 0.72 }
  line(ctx, width * 0.92, sleeve, [elbow, cuff])
  line(ctx, width * 1.1, sleeve, [shoulder, elbow])
}

function drawLeg(ctx: Context, [hip, knee, foot]: Point[], facing: number, height: number, color: string): void {
  const width = 2 * LEG_RADIUS * height
  // Der Schuh steht quer zum Schienbein, bei flach liegendem Bein ist er gestreckt
  const forward = facing < 0 ? -1 : 1
  const shin = Math.atan2((foot.x - knee.x) * forward, foot.y - knee.y)
  const toe = shin + (Math.PI / 2) * Math.min(1, Math.max(0, 1 + shin / 1.4))
  const tip = {
    x: foot.x + Math.sin(toe) * 0.075 * height * forward,
    y: foot.y + Math.cos(toe) * 0.075 * height,
  }
  line(ctx, width * 0.72, '#14181f', [foot, tip])
  line(ctx, width * 0.88, color, [knee, foot])
  line(ctx, width * 1.12, color, [hip, knee])
}

/** Kleine Lache unter der Wunde, sobald der Körper liegt. */
function drawPool(ctx: Context, hit: Hit, pose: Pose, height: number, spot: Spot): void {
  const growth = Math.min(1, Math.max(0, hit.age - thudTime(hit.reaction)) / 1.4)
  if (growth === 0) return
  const size = height * 0.14 * Math.sqrt(growth)
  const { x } = woundPoint(pose, hit.wound)
  ctx.fillStyle = BLOOD
  ctx.beginPath()
  ctx.ellipse(x, groundAt(spot, x) + height * 0.05, size, size * 0.24, 0, 0, 2 * Math.PI)
  ctx.fill()
}

function drawHead(ctx: Context, pose: Pose, height: number, bare: boolean): void {
  const radius = HEAD_RADIUS * height
  // Bei der Drehung um die eigene Achse nie ganz flach
  const facing = Math.sign(pose.facing || 1) * Math.max(0.6, Math.abs(pose.facing))
  ctx.save()
  ctx.translate(pose.head.x, pose.head.y)
  ctx.scale(facing * radius, radius)
  ctx.rotate((pose.headAngle * Math.PI) / 180)
  ctx.fillStyle = SKIN
  ctx.beginPath()
  ctx.arc(0, 0, 1, 0, 2 * Math.PI)
  ctx.fill()
  if (bare) {
    ctx.fillStyle = '#4a3325'
    ctx.beginPath()
    ctx.arc(0, 0, 1.03, Math.PI * 0.85, Math.PI * 1.85)
    ctx.quadraticCurveTo(-0.1, -0.5, -0.92, 0.46)
    ctx.fill()
  } else {
    drawCap(ctx)
  }
  ctx.restore()
}

/** Mütze mit Schirm in Blickrichtung, in Kopfradien um die Kopfmitte. */
function drawCap(ctx: Context): void {
  ctx.fillStyle = '#1f2636'
  ctx.beginPath()
  ctx.arc(0, -0.1, 1.04, Math.PI, 0)
  ctx.lineTo(1.75, -0.05)
  ctx.lineTo(1.7, 0.12)
  ctx.lineTo(-1.04, 0.1)
  ctx.fill()
}

/** Beim Kopftreffer fliegt die Mütze nach hinten weg. */
function drawLostCap(ctx: Context, { point, wound }: Hit, { spot, direction, x: personX }: Person, time: number): void {
  const { height } = spot
  const flight = {
    start: point,
    velocity: { x: -direction * height * 1.4, y: -height * 1.5 },
    size: 0,
    ground: groundAt(spot, personX) + height * 0.03,
    at: wound.at,
  }
  const { x, y, landed } = dropAt(flight, time, height)
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(direction * HEAD_RADIUS * height, HEAD_RADIUS * height)
  if (!landed) ctx.rotate(-(time - wound.at) * 7)
  drawCap(ctx)
  ctx.restore()
}

const DEBRIS: Record<Exclude<Surface, 'sky'>, string> = {
  sand: '176 138 88',
  grass: '122 104 70',
  water: '255 255 255',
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

function drawCrosshair(ctx: Context, { x, y }: Point): void {
  for (const [width, color] of [[5, 'rgb(0 0 0 / 0.45)'], [2, '#ffffff']] as const) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.lineCap = 'butt'
    ctx.beginPath()
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.moveTo(x + dx * 7, y + dy * 7)
      ctx.lineTo(x + dx * 18, y + dy * 18)
    }
    ctx.stroke()
  }
}

/** `amount` läuft von 0 (vor dem Auge) bis 1 (ganz am Auge). */
function drawScope(ctx: Context, amount: number, drift: Point): void {
  const { x, y } = CENTER
  // Beim Ansetzen schliesst sich das Rohr von aussen um das Bild
  const radius = SCOPE_RADIUS + (1 - amount) * 700
  ctx.save()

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

  ctx.globalAlpha = amount
  drawReticle(ctx, CENTER)
  ctx.restore()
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
      ctx.moveTo(x - 6, y + side)
      ctx.lineTo(x + 6, y + side)
    }
  }
  ctx.stroke()
}
