import {
  mixAngles,
  reactionAngles,
  reactionTime,
  smooth,
  STANDING,
  swapAngles,
  type Angles,
  type Reaction,
  type Swap,
  type Zone,
} from './falls.ts'
import { GAIT_CYCLE, GAIT_SPEED, gaitAngles, type DashGait, type Gait } from './gait.ts'
import { createGuard, guardAngles, isUp, raisedOf, updateGuard, type Guard } from './guard.ts'
import { nextStroll, turnOf, walkOf, type Stroll } from './stroll.ts'
import type { Drop } from './blood.ts'
import { groundAt, type Point, type Spot } from './terrain.ts'

/** Einschuss am Körper. Wandert bei jeder Bewegung mit. */
export interface Wound {
  part: 'head' | 'torso' | 'arms' | 'legs'
  /** Hinten (0) oder vorne (1) bei Armen und Beinen. */
  side: number
  segment: number
  /** Lage auf dem Abschnitt von 0 bis 1. */
  along: number
  /** Zeitpunkt des Treffers im Spiel. */
  at: number
}

/** So viel Schaden erträgt eine Person, dann stirbt sie. */
export const MAX_DAMAGE = 100
/** Schaden je Treffer: Der Kopf tötet sofort, der Rumpf beim zweiten Mal, Beine beim dritten, Arme beim vierten. */
const DAMAGE: Record<Zone, number> = { head: MAX_DAMAGE, chest: 50, belly: 50, leg: 34, arm: 25 }

/** Laufende Reaktion auf einen Treffer. */
export interface Hit {
  zone: Zone
  reaction: Reaction
  lethal: boolean
  /** Schaden vor und nach diesem Treffer. */
  damage: { before: number; after: number }
  wound: Wound
  point: Point
  /** Haltung im Moment des Treffers. */
  start: Angles
  swap: Swap
  /** Sekunden seit dem Treffer. */
  age: number
}

/** Lauf zur eigenen Deckung. */
export interface Dash {
  gait: DashGait
  swap: Swap
  /** Haltung, aus der die Person losläuft. */
  from: Angles
  /** Sekunden seit dem Aufbruch. Negativ, solange sie noch zögert. */
  age: number
  phase: number
}

export interface Person {
  /** Platz, an dem sie erschienen ist. */
  spot: Spot
  x: number
  direction: 1 | -1
  /** Haltung, solange sie sich nicht bewegt: stehend, erschrocken erstarrt, oder verletzt gekrümmt oder kniend. */
  rest: Angles
  restSince: number
  /** Bein, auf dem die verletzte Person kniet, `null` solange sie steht. */
  kneeling: number | null
  wounds: Wound[]
  /** Blut, das fliegt oder am Boden liegt. */
  drops: Drop[]
  /** Schaden aus allen Treffern zusammen, höchstens `MAX_DAMAGE`. */
  damage: number
  hit: Hit | null
  /** Ruhiges Umhergehen, `null` sobald sie einen Schuss gehört hat. */
  stroll: Stroll | null
  dash: Dash | null
  /** Kampf aus der Deckung, sobald sie dort angekommen ist. */
  guard: Guard | null
  /** Gewehr, das ihr beim tödlichen Treffer aus den Händen gefallen ist. */
  lostGun: Gun | null
  /** Zeitpunkt des letzten eigenen Schusses. */
  firedAt: number
}

const opposite = (direction: 1 | -1) => (direction === 1 ? -1 : 1)

/** Richtung vom Platz zur Deckung. */
const towardsCover = ({ x, coverX }: Spot) => (coverX > x ? 1 : -1)

export const createPerson = (spot: Spot, direction: 1 | -1, random: () => number): Person => ({
  spot,
  x: spot.x,
  direction,
  rest: STANDING,
  restSince: -Infinity,
  kneeling: null,
  wounds: [],
  drops: [],
  damage: 0,
  hit: null,
  dash: null,
  guard: null,
  lostGun: null,
  firedAt: -Infinity,
  stroll: nextStroll(0, direction * towardsCover(spot), random),
})

export interface Pose {
  /** Blickrichtung, bei einer Drehung zwischen 1 und -1. */
  facing: number
  /** Neigung des Kopfs in Grad, positiv in Blickrichtung. */
  headAngle: number
  head: Point
  /** Ansatz des Kopfs. */
  throat: Point
  /** Oberes und unteres Ende des Rumpfs. */
  neck: Point
  hip: Point
  /** Arme und Beine als Linienzüge, zuerst hinten, dann vorne. */
  arms: Point[][]
  legs: Point[][]
}

/** Masse als Anteil der Körpergrösse. */
export const HEAD_RADIUS = 0.08
export const TORSO_RADIUS = 0.1
export const ARM_RADIUS = 0.04
export const LEG_RADIUS = 0.05
const TORSO = 0.245
const SHOULDER = 0.25
const THROAT = 0.32
const HEAD_OFFSET = 0.115
const UPPER_ARM = 0.17
const FOREARM = 0.15
const THIGH = 0.24
const SHIN = 0.245

/** Punkt in dieser Richtung: 0 Grad zeigt nach unten, positiv in Blickrichtung. */
const from = (start: Point, degrees: number, length: number): Point => {
  const angle = (degrees * Math.PI) / 180
  return { x: start.x + Math.sin(angle) * length, y: start.y + Math.cos(angle) * length }
}

/** Haltung ohne laufende Reaktion: Atmen und leichtes Verlagern, verletzt schneller und stärker. */
function restingAngles({ rest, restSince, wounds }: Person, time: number): Angles {
  const hurt = wounds.length > 0
  const strength = Math.min(1, (time - restSince) / 0.8) * (hurt ? 2.2 : 1)
  const breath = Math.sin(time * (hurt ? 4.2 : 1.7)) * strength
  const lean = Math.sin(time * (hurt ? 1.1 : 0.6)) * strength
  return {
    ...rest,
    torso: rest.torso + lean * 1.2,
    armB1: rest.armB1 - breath,
    armF1: rest.armF1 + breath,
  }
}

/** Nach diesem Weg wiederholt sich der Gang. */
const phaseAfter = (moved: number, gait: Gait) => (moved / GAIT_CYCLE[gait]) * 2 * Math.PI

const anglesOf = (person: Person, time: number): Angles => {
  const { hit, dash, guard, stroll } = person
  if (hit) return reactionAngles(hit.reaction, hit.swap, hit.start, hit.age)
  if (guard) return guardAngles(guard)
  if (dash && dash.age >= 0) {
    const gait = swapAngles(gaitAngles(dash.gait, dash.phase), dash.swap)
    return mixAngles(dash.from, gait, smooth(Math.min(1, dash.age / RISE_SECONDS[dash.gait])))
  }
  const resting = restingAngles(person, time)
  if (!stroll) return resting
  const { moved, stride } = walkOf(stroll)
  return { ...mixAngles(resting, gaitAngles('walk', phaseAfter(moved, 'walk')), stride), turn: turnOf(stroll) }
}

/** Haltung der Person. Zeichnung und Trefferprüfung verwenden dieselbe. */
export function poseOf(person: Person, time: number): Pose {
  const { spot, direction } = person
  const angles = anglesOf(person, time)

  // Zuerst um die Hüfte herum aufbauen, in Anteilen der Körpergrösse
  const hip = { x: angles.x, y: 0 }
  const along = (length: number) => from(hip, 180 - angles.torso, length)
  const neck = along(TORSO)
  const shoulder = along(SHOULDER)
  const headAngle = angles.torso + angles.head
  const throat = along(THROAT)
  const head = from(throat, 180 - headAngle, HEAD_OFFSET)
  const limb = (start: Point, a: number, b: number, upper: number, lower: number) => {
    const joint = from(start, a, upper)
    return [start, joint, from(joint, b, lower)]
  }
  const arms = [
    limb(shoulder, angles.armB1, angles.armB2, UPPER_ARM, FOREARM),
    limb(shoulder, angles.armF1, angles.armF2, UPPER_ARM, FOREARM),
  ]
  const legs = [
    limb(hip, angles.legB1, angles.legB2, THIGH, SHIN),
    limb(hip, angles.legF1, angles.legF2, THIGH, SHIN),
  ]

  // Der tiefste Punkt des Körpers liegt auf dem Boden
  const lowest = (points: Point[], radius: number) =>
    Math.max(...points.map((p) => p.y)) + radius - LEG_RADIUS
  const ground = Math.max(
    lowest([hip, neck], TORSO_RADIUS),
    lowest([head], HEAD_RADIUS),
    lowest(arms.flat(), ARM_RADIUS),
    lowest(legs.flat(), LEG_RADIUS),
  )
  const place = ({ x, y }: Point): Point => {
    const worldX = person.x + x * angles.turn * direction * spot.height
    return { x: worldX, y: groundAt(spot, worldX) + (y - ground) * spot.height }
  }
  return {
    facing: angles.turn * direction,
    headAngle,
    head: place(head),
    throat: place(throat),
    neck: place(neck),
    hip: place(hip),
    arms: arms.map((points) => points.map(place)),
    legs: legs.map((points) => points.map(place)),
  }
}

const between = (a: Point, b: Point, t: number): Point => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})

export function woundPoint(pose: Pose, { part, side, segment, along }: Wound): Point {
  if (part === 'head') return pose.head
  if (part === 'torso') return between(pose.neck, pose.hip, along)
  const points = pose[part][side]
  return between(points[segment], points[segment + 1], along)
}

/** Lage des nächsten Punkts auf der Strecke von 0 bis 1 und Abstand dazu. */
function nearest(p: Point, a: Point, b: Point): { along: number; distance: number } {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const length = dx * dx + dy * dy
  const along = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length))
  const q = between(a, b, along)
  return { along, distance: Math.hypot(p.x - q.x, p.y - q.y) }
}

/** So weit reicht die Brust vom Hals zur Hüfte, darunter ist der Bauch. */
const CHEST = 0.55

type Place = Omit<Wound, 'at'> & { zone: Zone }

/** Trefferstelle, oder `null` wenn der Schuss vorbeigeht. */
function placeOf(pose: Pose, height: number, point: Point): Place | null {
  if (Math.hypot(point.x - pose.head.x, point.y - pose.head.y) <= HEAD_RADIUS * height) {
    return { zone: 'head', part: 'head', side: 0, segment: 0, along: 0 }
  }
  const torso = nearest(point, pose.neck, pose.hip)
  if (torso.distance <= TORSO_RADIUS * height) {
    const zone = torso.along < CHEST ? 'chest' : 'belly'
    return { zone, part: 'torso', side: 0, segment: 0, along: torso.along }
  }
  for (const [part, zone, radius] of [
    ['arms', 'arm', ARM_RADIUS],
    ['legs', 'leg', LEG_RADIUS],
  ] as const) {
    // Vorne liegt über hinten
    for (const side of [1, 0]) {
      for (const segment of [0, 1]) {
        const points = pose[part][side]
        const { along, distance } = nearest(point, points[segment], points[segment + 1])
        if (distance <= radius * height) return { zone, part, side, segment, along }
      }
    }
  }
  return null
}

function reactionTo(zone: Zone, low: boolean, lethal: boolean): Reaction {
  if (zone === 'head') return low ? 'headLow' : 'head'
  if (!lethal) return low ? 'woundLow' : zone
  if (low) return 'collapseLow'
  return zone === 'chest' ? 'drop' : 'collapse'
}

/** Trifft der Schuss, beginnt die Reaktion darauf. */
export function shootPerson(person: Person, time: number, point: Point): Hit | null {
  if (person.hit?.lethal) return null
  const pose = poseOf(person, time)
  const place = placeOf(pose, person.spot.height, point)
  if (!place) return null
  const { zone, ...where } = place
  const { kneeling } = person
  const start = anglesOf(person, time)
  // Dreht sie sich gerade um, fällt sie zur näheren Seite. Umgedreht und gespiegelt sieht gleich aus
  if (start.turn < 0) {
    start.turn = -start.turn
    person.direction = opposite(person.direction)
  }
  const wound = { ...where, at: time }
  const damage = { before: person.damage, after: Math.min(MAX_DAMAGE, person.damage + DAMAGE[zone]) }
  person.damage = damage.after
  const lethal = damage.after === MAX_DAMAGE
  const gun = gunOf(person, pose)
  if (lethal && gun.hold !== 'back') person.lostGun = gun
  const hit: Hit = {
    zone,
    lethal,
    damage,
    wound,
    point,
    reaction: reactionTo(zone, kneeling !== null, lethal),
    start,
    swap: {
      arms: zone === 'arm' && place.side === 0,
      legs: kneeling === null ? zone === 'leg' && place.side === 0 : kneeling === 0,
    },
    age: 0,
  }
  if (hit.reaction === 'leg') person.kneeling = place.side
  person.wounds.push(wound)
  person.hit = hit
  return hit
}

/** So lange sammelt sich die Person nach einem Treffer, bevor sie weiterläuft. */
const HESITATE_SECONDS: Record<DashGait, number> = { sprint: 0.25, run: 0.15, stagger: 0.35, limp: 0.9 }
/** So lange horcht sie nach dem ersten Schuss, bevor sie losläuft. Nicht alle reagieren gleich schnell. */
const LISTEN_SECONDS = { min: 0.2, max: 0.7 }
/** So lange dauert der Übergang vom Stand oder von der Verletzung in den Gang. */
const RISE_SECONDS: Record<DashGait, number> = { sprint: 0.35, run: 0.5, stagger: 0.7, limp: 0.9 }

const isHurt = ({ wounds }: Person) => wounds.length > 0

/** Nach einer Verletzung kämpft die Person weiter: Sie schleppt sich zur Deckung oder duckt sich dort. */
export function settle(person: Person, time: number, random: () => number): void {
  if (!person.hit) return
  const { reaction, swap, start } = person.hit
  person.rest = reactionAngles(reaction, swap, start, reactionTime(reaction))
  person.restSince = time
  person.hit = null
  if (person.guard) {
    person.kneeling = null
    person.guard = createGuard(person.rest, false, true, random)
    return
  }
  // Auch frühere Verletzungen zählen: Mit verletztem Bein humpelt sie, egal was danach getroffen wird
  const leg = person.wounds.findLast(({ part }) => part === 'legs')
  const isBodyHurt = person.wounds.some(({ part }) => part === 'torso')
  const gait = leg ? 'limp' : isBodyHurt ? 'stagger' : 'run'
  person.stroll = null
  person.dash = { gait, swap: { arms: swap.arms, legs: leg?.side === 0 }, from: person.rest, age: -HESITATE_SECONDS[gait], phase: 0 }
}

/** Beim ersten Schuss horcht die Person auf und rennt danach in Deckung. */
export function alarm(person: Person, time: number, random: () => number): void {
  if (!person.stroll || person.hit) return
  // Sie erstarrt mitten in der Bewegung
  person.rest = anglesOf(person, time)
  person.restSince = time
  person.stroll = null
  person.dash = {
    gait: 'sprint',
    swap: { arms: false, legs: false },
    from: person.rest,
    age: -(LISTEN_SECONDS.min + random() * (LISTEN_SECONDS.max - LISTEN_SECONDS.min)),
    phase: 0,
  }
}

export const isAlive = ({ hit }: Person) => !hit?.lethal

/** Steht sie gerade hinter der Deckung auf oder zielt? */
export const isShooting = ({ hit, guard }: Person) => hit === null && guard !== null && isUp(guard)

/** Lässt die Person umhergehen, solange sie nichts bemerkt hat. */
export function wander(person: Person, seconds: number, random: () => number): void {
  const { stroll, spot } = person
  if (!stroll || person.hit) return
  const before = stroll.age
  stroll.age += seconds
  const { turns, from, to } = stroll
  if (turns.some((at) => before < at && stroll.age >= at)) person.direction = opposite(person.direction)

  const { moved, arrived } = walkOf(stroll)
  const cover = towardsCover(spot)
  person.x = spot.x + (from * GAIT_CYCLE.walk + Math.sign(to - from) * moved) * cover * spot.height
  if (arrived) person.stroll = nextStroll(to, person.direction * cover, random)
}

/** Lässt die Person zur Deckung laufen. Dort duckt sie sich. */
export function dashToCover(person: Person, time: number, seconds: number, random: () => number): void {
  const { dash, spot } = person
  if (!dash || person.hit) return
  const before = dash.age
  if (before < 0 && before + seconds >= 0) {
    dash.from = restingAngles(person, time)
    const direction = spot.coverX > person.x ? 1 : -1
    // Umgedreht und gespiegelt sieht gleich aus, von dort aus dreht sie sich um
    if (direction !== person.direction) dash.from = { ...dash.from, turn: -dash.from.turn }
    person.direction = direction
    person.kneeling = null
  }
  dash.age += seconds
  if (dash.age < 0) return

  const moved = speedOf(person) * seconds
  person.x += moved * person.direction
  dash.phase += phaseAfter(moved / spot.height, dash.gait)
  if ((spot.coverX - person.x) * person.direction > 0) return
  const from = anglesOf(person, time)
  person.x = spot.coverX
  person.dash = null
  person.guard = createGuard(from, true, isHurt(person), random)
}

/** Lässt die Person aus der Deckung kämpfen und meldet, ob sie gerade schiesst. */
export function fight(person: Person, time: number, seconds: number, mayRise: boolean, random: () => number): boolean {
  if (!person.guard || person.hit) return false
  const { fired, done } = updateGuard(person.guard, seconds, mayRise)
  if (fired) person.firedAt = time
  if (done) person.guard = createGuard(guardAngles(person.guard), false, isHurt(person), random)
  return fired
}

/** Aktuelles Tempo in Einheiten der Szene pro Sekunde. Beim Aufstehen kommt sie erst in Fahrt. */
export function speedOf({ dash, stroll, spot }: Person): number {
  if (stroll) return walkOf(stroll).speed * spot.height
  if (!dash || dash.age < 0) return 0
  const rise = Math.min(1, dash.age / RISE_SECONDS[dash.gait])
  return GAIT_SPEED[dash.gait] * spot.height * rise * rise
}

/** Trifft es sie im Laufen, stolpert sie noch ein Stück weiter, aber nie an der Deckung vorbei. */
export function stumble(person: Person, seconds: number): void {
  if (!person.hit) return
  const moved = speedOf(person) * Math.exp(-person.hit.age / 0.16) * seconds
  const left = Math.max(0, (person.spot.coverX - person.x) * person.direction)
  person.x += Math.min(moved, left) * person.direction
}

/** Gewehr der Person als Strecke vom Kolben zur Mündung. */
export interface Gun {
  /** Auf dem Rücken, in den Händen oder im Anschlag, auf den Betrachter gerichtet. */
  hold: 'back' | 'hands' | 'shoulder'
  butt: Point
  muzzle: Point
}

/** Wo das Gewehr in dieser Haltung ist. */
export function gunOf(person: Person, pose: Pose): Gun {
  const h = person.spot.height
  const { facing, neck, hip } = pose
  const { dash, guard } = person
  const inHands = guard !== null || (dash?.gait === 'sprint' && dash.age >= 0)
  if (!inHands) {
    return {
      hold: 'back',
      butt: { x: hip.x - facing * 0.03 * h, y: hip.y + 0.06 * h },
      muzzle: { x: neck.x - facing * 0.17 * h, y: neck.y - 0.27 * h },
    }
  }
  const grip = between(pose.arms[1][2], pose.arms[0][2], 0.35)
  const low = {
    butt: { x: grip.x - facing * 0.17 * h, y: grip.y + 0.15 * h },
    muzzle: { x: grip.x + facing * 0.28 * h, y: grip.y - 0.27 * h },
  }
  const raised = guard && !person.hit ? raisedOf(guard) : 0
  // Auf den Betrachter gerichtet: Man blickt in die Mündung, der Schaft liegt dahinter
  const shoulder = pose.arms[1][0]
  const x = shoulder.x + facing * 0.02 * h
  const high = {
    butt: { x, y: shoulder.y - 0.045 * h },
    muzzle: { x, y: shoulder.y - 0.095 * h },
  }
  return {
    hold: raised > 0.6 ? 'shoulder' : 'hands',
    butt: between(low.butt, high.butt, raised),
    muzzle: between(low.muzzle, high.muzzle, raised),
  }
}
