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
import { GAIT_CYCLE, GAIT_SPEED, gaitAngles, type FlightGait, type Gait } from './gait.ts'
import { nextStroll, turnOf, walkOf, type Stroll } from './stroll.ts'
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

/** Flucht ins nächste Gebüsch, verletzt oder erschrocken. */
export interface Flight {
  gait: FlightGait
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
  /** Schaden aus allen Treffern zusammen, höchstens `MAX_DAMAGE`. */
  damage: number
  hit: Hit | null
  flight: Flight | null
  /** Ruhiges Umhergehen, `null` sobald sie etwas bemerkt hat. */
  stroll: Stroll | null
}

const opposite = (direction: 1 | -1) => (direction === 1 ? -1 : 1)

/** Richtung vom Platz zum Gebüsch. */
const towardsCover = ({ x, coverX }: Spot) => (coverX > x ? 1 : -1)

export const createPerson = (spot: Spot, direction: 1 | -1, random: () => number): Person => ({
  spot,
  x: spot.x,
  direction,
  rest: STANDING,
  restSince: -Infinity,
  kneeling: null,
  wounds: [],
  damage: 0,
  hit: null,
  flight: null,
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
  const { hit, flight, stroll } = person
  if (hit) return reactionAngles(hit.reaction, hit.swap, hit.start, hit.age)
  if (flight && flight.age >= 0) {
    const gait = swapAngles(gaitAngles(flight.gait, flight.phase), flight.swap)
    return mixAngles(flight.from, gait, smooth(Math.min(1, flight.age / RISE_SECONDS[flight.gait])))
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
  const place = placeOf(poseOf(person, time), person.spot.height, point)
  if (!place) return null
  const { zone, ...where } = place
  const { kneeling } = person
  const start = anglesOf(person, time)
  // Dreht sie sich in der Pause gerade um, fällt sie zur näheren Seite. Umgedreht und gespiegelt sieht gleich aus
  if (person.stroll && start.turn < 0) {
    start.turn = -start.turn
    person.direction = opposite(person.direction)
  }
  const wound = { ...where, at: time }
  const damage = { before: person.damage, after: Math.min(MAX_DAMAGE, person.damage + DAMAGE[zone]) }
  person.damage = damage.after
  const lethal = damage.after === MAX_DAMAGE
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

/** So lange zögert die Person, bevor sie flieht. */
const HESITATE_SECONDS: Record<FlightGait, number> = { sprint: 0.25, run: 0.15, stagger: 0.35, limp: 0.9 }
/** So lange dauert der Übergang vom Stand oder von der Verletzung in den Gang. */
const RISE_SECONDS: Record<FlightGait, number> = { sprint: 0.35, run: 0.5, stagger: 0.7, limp: 0.9 }

/** Nach einer Verletzung bleibt die Person kurz in der letzten Haltung und flieht dann. */
export function settle(person: Person, time: number): void {
  if (!person.hit) return
  const { reaction, swap, start } = person.hit
  // Auch frühere Verletzungen zählen: Mit verletztem Bein humpelt sie, egal was danach getroffen wird
  const leg = person.wounds.findLast(({ part }) => part === 'legs')
  const isBodyHurt = person.wounds.some(({ part }) => part === 'torso')
  const gait = leg ? 'limp' : isBodyHurt ? 'stagger' : 'run'
  person.rest = reactionAngles(reaction, swap, start, reactionTime(reaction))
  person.restSince = time
  person.hit = null
  person.stroll = null
  person.flight = { gait, swap: { arms: swap.arms, legs: leg?.side === 0 }, from: person.rest, age: -HESITATE_SECONDS[gait], phase: 0 }
}

/** So nah am Körper erschreckt ein Einschlag, in Körpergrössen. */
const SCARE_DISTANCE = 1.2

/** Ein Schuss knapp daneben erschreckt die Person, und sie rennt davon. */
export function scare(person: Person, time: number, point: Point): void {
  if (person.hit || person.flight) return
  const { head, hip } = poseOf(person, time)
  const feet = { x: hip.x, y: groundAt(person.spot, hip.x) }
  if (nearest(point, head, feet).distance > SCARE_DISTANCE * person.spot.height) return
  // Sie erstarrt mitten in der Bewegung
  person.rest = anglesOf(person, time)
  person.restSince = time
  person.stroll = null
  person.flight = {
    gait: 'sprint',
    swap: { arms: false, legs: false },
    from: person.rest,
    age: -HESITATE_SECONDS.sprint,
    phase: 0,
  }
}

/** Lebt und weiss, dass jemand schiesst. */
export const isAlarmed = ({ hit, wounds, flight }: Person) =>
  !hit?.lethal && (wounds.length > 0 || flight !== null)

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

/** Lässt die Person fliehen und meldet, ob sie das Gebüsch erreicht hat. */
export function flee(person: Person, time: number, seconds: number): boolean {
  const { flight, spot } = person
  if (!flight || person.hit) return false
  const before = flight.age
  if (before < 0 && before + seconds >= 0) {
    flight.from = restingAngles(person, time)
    const direction = spot.coverX > person.x ? 1 : -1
    // Umgedreht und gespiegelt sieht gleich aus, von dort aus dreht sie sich um
    if (direction !== person.direction) flight.from = { ...flight.from, turn: -flight.from.turn }
    person.direction = direction
    person.kneeling = null
  }
  flight.age += seconds
  if (flight.age < 0) return false

  const moved = speedOf(person) * seconds
  person.x += moved * person.direction
  flight.phase += phaseAfter(moved / spot.height, flight.gait)
  return (spot.coverX - person.x) * person.direction <= 0
}

/** Aktuelles Tempo in Einheiten der Szene pro Sekunde. Beim Aufstehen kommt sie erst in Fahrt. */
export function speedOf({ flight, stroll, spot }: Person): number {
  if (stroll) return walkOf(stroll).speed * spot.height
  if (!flight || flight.age < 0) return 0
  const rise = Math.min(1, flight.age / RISE_SECONDS[flight.gait])
  return GAIT_SPEED[flight.gait] * spot.height * rise * rise
}

/** Trifft es sie im Gehen oder Laufen, stolpert sie noch ein Stück weiter. */
export function stumble(person: Person, seconds: number): void {
  if (!person.hit) return
  person.x += speedOf(person) * person.direction * Math.exp(-person.hit.age / 0.16) * seconds
}
