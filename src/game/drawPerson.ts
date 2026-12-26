import { dropAt } from './blood.ts'
import { thudTime } from './falls.ts'
import type { Game } from './game.ts'
import { INK, mix, shade } from './pen.ts'
import {
  ARM_RADIUS,
  HEAD_RADIUS,
  LEG_RADIUS,
  TORSO_RADIUS,
  woundPoint,
  type Hit,
  type Person,
  type Pose,
} from './person.ts'
import { groundAt, type Point, type Spot } from './terrain.ts'

type Context = CanvasRenderingContext2D

const BLOOD = '#9c1216'
const SKIN = '#c98f6b'
const JACKET = '#69705c'
const TROUSERS = '#5b604f'
const VEST = '#474c3c'
const HELMET = '#525a45'
const LEATHER = '#3a3028'
const HAIR = '#4a3325'

/** Breite des Umrisses als Anteil der Körpergrösse, passend zu den Gebäuden. */
const OUTLINE = 0.011

export function drawPerson(ctx: Context, { person, drops, time }: Game, pose: Pose): void {
  const { spot, hit, wounds } = person
  const { height } = spot
  const groundY = groundAt(spot, person.x)
  const xs = [pose.head, pose.neck, pose.hip, ...pose.legs.flat()].map(({ x }) => x)
  const from = Math.min(...xs)
  const to = Math.max(...xs)
  ctx.fillStyle = 'rgb(60 52 30 / 0.35)'
  ctx.beginPath()
  ctx.ellipse((from + to) / 2, groundY + height * 0.03, (to - from) / 2 + height * 0.12, height * 0.045, 0, 0, 2 * Math.PI)
  ctx.fill()
  if (hit?.lethal) drawPool(ctx, hit, pose, height, spot)

  drawArm(ctx, pose.arms[0], height, shade(JACKET, -0.25))
  drawLeg(ctx, pose.legs[0], pose.facing, height, shade(TROUSERS, -0.25))
  drawLeg(ctx, pose.legs[1], pose.facing, height, TROUSERS)
  drawTorso(ctx, pose, height)
  drawHead(ctx, pose, height, hit)
  drawArm(ctx, pose.arms[1], height, JACKET)
  if (hit?.zone === 'head') drawLostHelmet(ctx, hit, person, time)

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

/** Linienzug mit Umriss. */
function limb(ctx: Context, width: number, height: number, color: string, points: Point[]): void {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  for (const { x, y } of points) ctx.lineTo(x, y)
  ctx.lineWidth = width + 2 * OUTLINE * height
  ctx.strokeStyle = INK
  ctx.stroke()
  ctx.lineWidth = width
  ctx.strokeStyle = color
  ctx.stroke()
}

/** Füllt den aktuellen Pfad und zieht den Umriss nach. `unit` ist die Körpergrösse im aktuellen Massstab. */
function paint(ctx: Context, color: string, unit: number, outline = OUTLINE): void {
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = unit * outline * 1.5
  ctx.strokeStyle = INK
  ctx.stroke()
}

const along = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

function drawForearm(ctx: Context, [, elbow, hand]: Point[], height: number, sleeve: string): void {
  const width = 2 * ARM_RADIUS * height
  limb(ctx, width * 0.72, height, SKIN, [along(elbow, hand, 0.72), hand])
  limb(ctx, width * 0.95, height, sleeve, [elbow, along(elbow, hand, 0.66)])
  // Bündchen
  limb(ctx, width * 0.86, 0, shade(sleeve, -0.3), [along(elbow, hand, 0.7), along(elbow, hand, 0.73)])
}

function drawArm(ctx: Context, arm: Point[], height: number, sleeve: string): void {
  const [shoulder, elbow, hand] = arm
  const width = 2 * ARM_RADIUS * height
  drawForearm(ctx, arm, height, sleeve)
  limb(ctx, width * 1.05, height, sleeve, [shoulder, elbow])
  // Über dem Ellbogen verschwindet der Umriss, damit der Ärmel aus einem Stück ist
  limb(ctx, width * 0.93, 0, sleeve, [along(shoulder, elbow, 0.7), elbow, along(elbow, hand, 0.4)])
  crease(ctx, height, sleeve, along(shoulder, elbow, 0.85), along(elbow, hand, 0.22))
}

/** Kurze Falte im Stoff. */
function crease(ctx: Context, height: number, color: string, a: Point, b: Point): void {
  ctx.lineWidth = height * 0.006
  ctx.strokeStyle = mix(color, INK, 0.5)
  ctx.beginPath()
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.stroke()
}

function drawLeg(ctx: Context, [hip, knee, foot]: Point[], facing: number, height: number, color: string): void {
  const width = 2 * LEG_RADIUS * height
  // Der Stiefel bleibt flach auf dem Boden, bis sich die Ferse hebt. Bei flach liegendem Bein ist er gestreckt
  const forward = facing < 0 ? -1 : 1
  const shin = Math.atan2((foot.x - knee.x) * forward, foot.y - knee.y)
  const raised = Math.max(0, -shin - 0.35)
  const toe = Math.PI / 2 + (shin > 0 ? shin : -Math.min(raised * 2.6, Math.PI / 2 - shin))
  const tip = {
    x: foot.x + Math.sin(toe) * 0.07 * height * forward,
    y: foot.y + Math.cos(toe) * 0.07 * height,
  }
  const cuff = along(knee, foot, 0.62)
  limb(ctx, width * 0.7, height, LEATHER, [cuff, foot, tip])
  limb(ctx, width * 0.9, height, color, [knee, along(knee, foot, 0.56)])
  limb(ctx, width * 1.1, height, color, [hip, knee])
  limb(ctx, width * 0.88, 0, color, [along(hip, knee, 0.7), knee, along(knee, foot, 0.4)])
  crease(ctx, height, color, along(hip, knee, 0.88), along(knee, foot, 0.14))
  // Aufgesetzte Tasche am Oberschenkel
  limb(ctx, width * 0.5, height * 0.5, shade(color, 0.08), [along(hip, knee, 0.46), along(hip, knee, 0.66)])
}

/** Rumpf mit Hals, Jacke, Weste mit Taschen und Gurt. */
function drawTorso(ctx: Context, { neck, hip, throat, facing }: Pose, height: number): void {
  const r = TORSO_RADIUS * height
  limb(ctx, 0.08 * height, height, shade(SKIN, -0.2), [neck, throat])
  const length = Math.hypot(neck.x - hip.x, neck.y - hip.y)
  ctx.save()
  ctx.translate(hip.x, hip.y)
  ctx.rotate(Math.atan2(neck.x - hip.x, hip.y - neck.y))
  ctx.scale(facing < 0 ? -1 : 1, 1)
  ctx.beginPath()
  ctx.arc(0, 0, r * 0.98, 0, 2 * Math.PI)
  paint(ctx, TROUSERS, height)

  ctx.beginPath()
  ctx.moveTo(-r * 0.98, r * 0.3)
  ctx.lineTo(-r * 0.95, -length)
  ctx.quadraticCurveTo(-r * 0.9, -length - r * 0.85, 0, -length - r * 0.88)
  ctx.quadraticCurveTo(r * 0.85, -length - r * 0.8, r * 0.95, -length)
  ctx.quadraticCurveTo(r * 1.12, -length * 0.4, r, r * 0.34)
  ctx.quadraticCurveTo(0, r * 0.52, -r * 0.98, r * 0.3)
  ctx.closePath()
  paint(ctx, JACKET, height)

  // Weste mit Schulterriemen
  ctx.beginPath()
  ctx.moveTo(-r * 0.99, -length * 0.22)
  ctx.lineTo(-r * 0.97, -length * 0.86)
  ctx.quadraticCurveTo(-r * 0.6, -length * 0.95, -r * 0.42, -length - r * 0.8)
  ctx.lineTo(r * 0.12, -length - r * 0.86)
  ctx.quadraticCurveTo(r * 0.3, -length * 0.98, r * 0.99, -length * 0.86)
  ctx.quadraticCurveTo(r * 1.1, -length * 0.5, r * 1.06, -length * 0.22)
  ctx.quadraticCurveTo(0, -length * 0.12, -r * 0.99, -length * 0.22)
  ctx.closePath()
  paint(ctx, VEST, height, OUTLINE * 0.6)
  for (const x of [-0.72, -0.1, 0.5]) {
    ctx.beginPath()
    ctx.roundRect(x * r, -length * 0.56, r * 0.5, length * 0.34, r * 0.08)
    paint(ctx, shade(VEST, 0.12), height, OUTLINE * 0.45)
    ctx.beginPath()
    ctx.roundRect(x * r - r * 0.03, -length * 0.58, r * 0.56, length * 0.11, r * 0.06)
    paint(ctx, shade(VEST, 0.02), height, OUTLINE * 0.45)
  }

  // Gurt mit Schnalle
  ctx.beginPath()
  ctx.moveTo(-r * 1.01, -r * 0.12)
  ctx.quadraticCurveTo(0, r * 0.1, r * 1.05, -r * 0.1)
  ctx.lineTo(r * 1.04, r * 0.16)
  ctx.quadraticCurveTo(0, r * 0.36, -r * 1.01, r * 0.12)
  ctx.closePath()
  paint(ctx, LEATHER, height, OUTLINE * 0.6)
  ctx.beginPath()
  ctx.rect(r * 0.5, -r * 0.06, r * 0.24, r * 0.26)
  paint(ctx, '#a89a6c', height, OUTLINE * 0.4)
  ctx.restore()
}

function drawHead(ctx: Context, pose: Pose, height: number, hit: Hit | null): void {
  const radius = HEAD_RADIUS * height
  const unit = 1 / HEAD_RADIUS
  // Bei der Drehung um die eigene Achse nie ganz flach
  const facing = Math.sign(pose.facing || 1) * Math.max(0.6, Math.abs(pose.facing))
  ctx.save()
  ctx.translate(pose.head.x, pose.head.y)
  ctx.scale(facing * radius, radius)
  ctx.rotate((pose.headAngle * Math.PI) / 180)

  // Gesicht im Profil, leicht zum Betrachter gedreht
  ctx.beginPath()
  ctx.moveTo(-0.72, -0.5)
  ctx.lineTo(0.8, -0.5)
  ctx.lineTo(0.86, -0.12)
  ctx.lineTo(1.08, 0.2)
  ctx.lineTo(0.88, 0.3)
  ctx.quadraticCurveTo(0.94, 0.62, 0.7, 0.88)
  ctx.quadraticCurveTo(0.36, 1.06, 0.02, 0.86)
  ctx.quadraticCurveTo(-0.6, 0.72, -0.8, 0.1)
  ctx.closePath()
  paint(ctx, SKIN, unit)
  ctx.lineWidth = 0.09
  ctx.strokeStyle = INK
  ctx.beginPath()
  ctx.moveTo(0.42, -0.04)
  ctx.lineTo(0.72, -0.06)
  if (!hit?.lethal) {
    ctx.moveTo(0.58, -0.02)
    ctx.lineTo(0.58, 0.1)
  }
  ctx.moveTo(0.56, 0.56)
  ctx.lineTo(0.82, 0.54)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(-0.2, 0.16, 0.15, 0.23, 0, 0, 2 * Math.PI)
  paint(ctx, shade(SKIN, -0.15), unit, OUTLINE * 0.5)

  if (hit?.zone === 'head') {
    ctx.beginPath()
    ctx.arc(-0.02, -0.06, 1.0, Math.PI * 0.88, Math.PI * 1.86)
    ctx.quadraticCurveTo(0.2, -0.5, -0.3, -0.2)
    ctx.quadraticCurveTo(-0.5, 0.3, -0.72, 0.5)
    ctx.closePath()
    paint(ctx, HAIR, unit)
  } else {
    // Kinnriemen
    ctx.lineWidth = 0.1
    ctx.strokeStyle = LEATHER
    ctx.beginPath()
    ctx.moveTo(-0.02, -0.2)
    ctx.quadraticCurveTo(0.1, 0.5, 0.44, 0.94)
    ctx.stroke()
    drawHelmet(ctx)
  }
  ctx.restore()
}

/** Helm mit Rand, hinten tiefer gezogen. In Kopfradien um die Kopfmitte. */
function drawHelmet(ctx: Context): void {
  const unit = 1 / HEAD_RADIUS
  ctx.beginPath()
  ctx.moveTo(-1.08, 0.12)
  ctx.bezierCurveTo(-1.22, -1.5, 1.02, -1.62, 1.06, -0.3)
  ctx.lineTo(1.26, -0.16)
  ctx.quadraticCurveTo(0.4, -0.24, -0.2, -0.12)
  ctx.quadraticCurveTo(-0.6, 0.14, -1.16, 0.26)
  ctx.closePath()
  paint(ctx, HELMET, unit)
  ctx.beginPath()
  ctx.ellipse(-0.1, -0.86, 0.5, 0.17, -0.12, 0, 2 * Math.PI)
  ctx.fillStyle = shade(HELMET, 0.2)
  ctx.fill()
  // Band um den Helm
  ctx.beginPath()
  ctx.moveTo(-1.08, -0.16)
  ctx.quadraticCurveTo(-0.1, -0.52, 1.03, -0.44)
  ctx.lineWidth = 0.1
  ctx.strokeStyle = mix(HELMET, INK, 0.45)
  ctx.stroke()
}

/** Beim Kopftreffer fliegt der Helm nach hinten weg. */
function drawLostHelmet(ctx: Context, { point, wound }: Hit, { spot, direction, x: personX }: Person, time: number): void {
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
  drawHelmet(ctx)
  ctx.restore()
}
