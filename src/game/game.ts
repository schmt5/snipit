import { createRandom } from '../random.ts'
import { distanceOf, flightSeconds, landingDistance } from './ballistics.ts'
import { surfaceAt } from './scenery.ts'
import { depthOf, groundAt, isCovered, SPOTS, WORLD, type Point, type Surface } from './terrain.ts'
import { createView, toScene, updateView, type View } from './view.ts'
import { createDrops, drip, type Drop } from './blood.ts'
import { createBreath, updateBreath, type Breath, type BreathEvent } from './breath.ts'
import { reactionTime, thudTime } from './falls.ts'
import {
  createPerson,
  flee,
  isAlarmed,
  poseOf,
  scare,
  settle,
  shootPerson,
  stumble,
  wander,
  woundPoint,
  type Person,
} from './person.ts'

/** Fester Zeittakt der Simulation in Sekunden. */
export const STEP = 1 / 120

/** Vergrösserung, wenn man durch Kimme und Korn schaut. Vorher ist die ganze Szene zu sehen. */
export const AIM_ZOOM = 1.5
const RAISE_SECONDS = 0.24
/** So weit streut ein Schuss aus der Hüfte höchstens, in Einheiten der Szene. */
export const HIP_SPREAD = 34

/** Das Gewehr fasst einen Schuss. So lange dauert das Nachladen. */
export const RELOAD_SECONDS = 2
/** So lange bleibt die Nahaufnahme nach dem Sturz, danach geht es zurück ans Gewehr. */
const CLOSEUP_REST = 0.6
/** Nach einer Verletzung geht es schneller zurück, damit man nachsetzen kann. */
const WOUND_REST = 0.25
/** Abstand der Tropfen aus einer Wunde, in Sekunden. */
const DRIP_SECONDS = 0.9
const MAX_DROPS = 160
/** Etwas später steht die nächste Person an einem anderen Platz. */
const NEXT_PERSON_REST = 1.5
/** So lange steht «Entkommen» im Bild. */
export const ESCAPE_SECONDS = 2.2
/** Kamerafahrt zur Nahaufnahme und zurück, in echten Sekunden. */
const CLOSEUP_SECONDS = 0.4
const IMPACT_SECONDS = 1.1

/** So stark steigt die Aufmerksamkeit pro Sekunde, solange eine alarmierte Person lebt. */
export const ATTENTION_PER_SECOND = 0.03
/** Wer das Gebüsch erreicht, holt Hilfe: In dieser Zeit füllt sich der ganze Balken. */
export const ALARM_SECONDS = 0.8
/** So lange nach der Entdeckung startet der Abzug noch keine neue Runde. */
export const RESTART_SECONDS = 1

export interface Impact extends Point {
  surface: Surface
  age: number
}

/** Kugel im Flug. */
export interface Bullet {
  /** Wohin sie fliegt. */
  aim: Point
  /** Distanz bis zur Landschaft dahinter. */
  ground: number
  age: number
  /** Ist sie schon an der Person vorbei? */
  passed: boolean
}

export interface Game {
  random: () => number
  time: number
  person: Person
  /** Sekunden, seit die Person im Gebüsch verschwunden ist, sonst `null`. */
  escapedFor: number | null
  /** Von 0 (unbemerkt) bis 1 (entdeckt, die Runde ist vorbei). */
  attention: number
  /** Tödlich getroffene Personen in dieser Runde. */
  kills: number
  /** Sekunden seit der Entdeckung, sonst `null`. */
  discoveredFor: number | null
  /** Punkt auf dem Bildschirm, auf den der Lauf zeigt. */
  pointer: Point
  view: View
  aiming: boolean
  /** Gewehr an der Hüfte (0) bis im Anschlag (1). */
  raise: number
  breath: Breath
  /** Geglättetes Tempo von `pointer` pro Sekunde. */
  drift: Point
  sinceShot: number
  /** Seitlicher Anteil des letzten Rückstosses. */
  kickSide: number
  bullet: Bullet | null
  impacts: Impact[]
  drops: Drop[]
  /** Fortschritt der Nahaufnahme nach einem Treffer von 0 bis 1. */
  closeup: number
  closeupSkipped: boolean
}

export interface Input {
  /** Punkt auf dem Bildschirm, in Einheiten der Szene ohne Vergrösserung. */
  pointer: Point
  fire: boolean
  toggleAim: boolean
  /** Nur für die Maus: Wer mit dem Handy oder der Attrappe zielt, hält den eigenen Atem an. */
  holdBreath?: boolean
}

export type GameEvent = 'shot' | 'hit' | 'thud' | 'escape' | Surface | BreathEvent

export function createGame(seed: number): Game {
  const random = createRandom(seed)
  return {
    random,
    time: 0,
    person: createPerson(SPOTS[1], 1, random),
    escapedFor: null,
    attention: 0,
    kills: 0,
    discoveredFor: null,
    pointer: { x: WORLD.width / 2, y: WORLD.height / 2 },
    view: createView(),
    aiming: false,
    raise: 0,
    breath: createBreath(),
    drift: { x: 0, y: 0 },
    sinceShot: Infinity,
    kickSide: 0,
    bullet: null,
    impacts: [],
    drops: [],
    closeup: 0,
    closeupSkipped: false,
  }
}

export const easeRaise = (t: number) => t * t * (3 - 2 * t)

const KICK_HEIGHT = 24
const KICK_PEAK = 0.05

/** Der Rückstoss rüttelt das ganze Bild, in Einheiten des Bildschirms. */
export function recoil(game: Game): Point {
  if (game.sinceShot > 1) return { x: 0, y: 0 }
  const t = game.sinceShot / KICK_PEAK
  const strength = KICK_HEIGHT * t * Math.exp(1 - t)
  return { x: strength * game.kickSide, y: -strength }
}

const inCloseup = ({ person: { hit }, closeupSkipped }: Game) =>
  hit !== null && !closeupSkipped && hit.age < reactionTime(hit.reaction) + (hit.lethal ? CLOSEUP_REST : WOUND_REST)

/** Tempo der Spielzeit. Der Einschlag läuft in Zeitlupe, der Sturz etwas gebremst. */
export function timeScale(game: Game): number {
  if (!inCloseup(game)) return 1
  return game.person.hit!.age < 0.22 ? 0.22 : 0.75
}

/** Rechnet einen Zeittakt weiter und meldet, was dabei passiert ist. */
export function step(game: Game, input: Input): GameEvent[] {
  const events: GameEvent[] = []
  game.time += STEP
  game.sinceShot += STEP

  const follow = STEP / 0.08
  game.drift.x += ((input.pointer.x - game.pointer.x) / STEP - game.drift.x) * follow
  game.drift.y += ((input.pointer.y - game.pointer.y) / STEP - game.drift.y) * follow
  game.pointer = input.pointer
  const aim = toScene(game.view, game.pointer)

  if (input.toggleAim) game.aiming = !game.aiming
  const change = STEP / RAISE_SECONDS
  game.raise = game.aiming ? Math.min(1, game.raise + change) : Math.max(0, game.raise - change)
  updateView(game.view, AIM_ZOOM ** easeRaise(game.raise), game.pointer, STEP)

  const isLoaded = game.sinceShot >= RELOAD_SECONDS
  const lookingAlong = game.aiming && game.raise === 1 && isLoaded && game.closeup === 0
  events.push(...updateBreath(game.breath, input.holdBreath ?? false, lookingAlong, STEP))

  // Der Abzug überspringt die Nahaufnahme, sobald sie ganz zu sehen ist
  if (input.fire && game.closeup === 1) game.closeupSkipped = true
  const glide = STEP / timeScale(game) / CLOSEUP_SECONDS
  game.closeup = inCloseup(game)
    ? Math.min(1, game.closeup + glide)
    : Math.max(0, game.closeup - glide)

  const ready = isLoaded && game.closeup === 0 && !game.person.hit?.lethal
  if (game.discoveredFor !== null) {
    game.discoveredFor += STEP
    if (input.fire && game.closeup === 0 && game.discoveredFor >= RESTART_SECONDS) startRound(game)
  } else if (input.fire && ready) {
    game.sinceShot = 0
    game.kickSide = (game.random() - 0.5) * 0.6
    const target = scatter(game, aim)
    game.bullet = { aim: target, ground: landingDistance(target), age: 0, passed: false }
    events.push('shot')
  }

  events.push(...updatePerson(game))
  if (game.bullet) events.push(...fly(game, game.bullet))
  updateAttention(game)
  for (const impact of game.impacts) impact.age += STEP / IMPACT_SECONDS
  game.impacts = game.impacts.filter((impact) => impact.age < 1)
  return events
}

/** Nur im Anschlag trifft der Schuss genau dort, wo das Korn hinzeigt. */
function scatter(game: Game, { x, y }: Point): Point {
  const reach = HIP_SPREAD * (1 - easeRaise(game.raise)) * Math.sqrt(game.random())
  const angle = game.random() * 2 * Math.PI
  return { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach }
}

/** Die Kugel kommt zuerst an der Person vorbei und trifft sonst dahinter auf die Landschaft. */
function fly(game: Game, bullet: Bullet): GameEvent[] {
  bullet.age += STEP
  const { ground } = bullet
  const person = distanceOf(game.person.spot.height)
  if (!bullet.passed && bullet.age >= flightSeconds(Math.min(person, ground))) {
    bullet.passed = true
    if (hitPerson(game, bullet.aim)) {
      game.bullet = null
      return ['hit']
    }
  }
  if (bullet.age < flightSeconds(ground)) return []
  game.bullet = null
  return [land(game, bullet.aim)]
}

function hitPerson(game: Game, point: Point): boolean {
  const { person } = game
  if (isCovered(point, depthOf(person.spot)) || game.escapedFor !== null) return false
  const hit = shootPerson(person, game.time, point)
  if (!hit) return false
  const { height } = person.spot
  const y = groundAt(person.spot, person.x)
  const { direction } = person
  game.drops.push(...createDrops(hit.zone, point, y, height, direction, game.time, game.random))
  game.closeupSkipped = false
  if (hit.lethal && game.discoveredFor === null) game.kills++
  return true
}

function land(game: Game, point: Point): Surface {
  if (game.escapedFor === null) scare(game.person, game.time, point)
  const surface = isCovered(point) ? 'grass' : surfaceAt(point)
  if (surface !== 'sky') game.impacts.push({ ...point, surface, age: 0 })
  return surface
}

/** Je länger eine alarmierte Person lebt, desto mehr Aufmerksamkeit erregt sie. Entkommt sie, ist die Runde verloren. */
function updateAttention(game: Game): void {
  if (game.discoveredFor !== null) return
  if (game.escapedFor !== null) game.attention += STEP / ALARM_SECONDS
  else if (isAlarmed(game.person)) game.attention += ATTENTION_PER_SECOND * STEP
  if (game.attention < 1) return
  game.attention = 1
  game.discoveredFor = 0
}

function startRound(game: Game): void {
  game.attention = 0
  game.kills = 0
  game.discoveredFor = null
  game.bullet = null
  nextPerson(game)
}

/** Lässt Umhergehen, Reaktion, Flucht und Wechsel der Person ablaufen. */
function updatePerson(game: Game): GameEvent[] {
  const { person, time } = game
  const { hit } = person

  if (game.escapedFor !== null) {
    game.escapedFor += STEP
    return []
  }
  if (!hit?.lethal) bleed(game)
  if (!hit) {
    wander(person, STEP, game.random)
    if (!flee(person, time, STEP)) return []
    game.escapedFor = 0
    return ['escape']
  }

  const before = hit.age
  hit.age += STEP
  stumble(person, STEP)
  const end = reactionTime(hit.reaction)
  if (!hit.lethal && hit.age >= end + WOUND_REST) settle(person, time)
  const done = hit.lethal && hit.age >= end + NEXT_PERSON_REST
  if (done && game.discoveredFor === null) nextPerson(game)
  const thud = thudTime(hit.reaction)
  return before < thud && hit.age >= thud ? ['thud'] : []
}

function nextPerson(game: Game): void {
  const others = SPOTS.filter((spot) => spot !== game.person.spot)
  const next = others[Math.floor(game.random() * others.length)]
  game.person = createPerson(next, game.random() < 0.5 ? 1 : -1, game.random)
  game.escapedFor = null
  game.drops = []
}

/** Aus offenen Wunden tropft es in festen Abständen. */
function bleed({ person, time, drops }: Game): void {
  for (const wound of person.wounds) {
    const age = time - wound.at
    const due = Math.floor(age / DRIP_SECONDS) > Math.floor((age - STEP) / DRIP_SECONDS)
    if (!due || drops.length >= MAX_DROPS) continue
    const point = woundPoint(poseOf(person, time), wound)
    drops.push(drip(point, groundAt(person.spot, point.x), person.spot.height, time))
  }
}
