import { createRandom } from '../random.ts'
import { groundAt, isCovered, SPOTS, surfaceAt, WORLD, type Point, type Surface } from './island.ts'
import { createDrops, drip, type Drop } from './blood.ts'
import { createBreath, updateBreath, type Breath, type BreathEvent } from './breath.ts'
import { reactionTime, thudTime } from './falls.ts'
import {
  createPerson,
  flee,
  poseOf,
  settle,
  shootPerson,
  stumble,
  woundPoint,
  type Person,
} from './person.ts'

/** Fester Zeittakt der Simulation in Sekunden. */
export const STEP = 1 / 120

export const SCOPE_ZOOM = 9
const SCOPE_SECONDS = 0.28

/** Vom Schuss bis zum Einschlag. */
export const FLIGHT_SECONDS = 0.35
/** Repetieren nach dem Schuss. */
export const RELOAD_SECONDS = 1.4
/** So lange bleibt die Nahaufnahme nach dem Sturz, danach geht es zurück ans Zielfernrohr. */
const CLOSEUP_REST = 0.6
/** Nach einer Verletzung geht es schneller zurück, damit man nachsetzen kann. */
const WOUND_REST = 0.25
/** Abstand der Tropfen aus einer Wunde, in Sekunden. */
const DRIP_SECONDS = 0.9
const MAX_DROPS = 160
/** Etwas später steht die nächste Person an einem anderen Platz. */
const NEXT_PERSON_REST = 1.5
/** So lange raschelt das Gebüsch, wenn die Person entkommen ist. */
export const ESCAPE_SECONDS = 2.2
/** Kamerafahrt zur Nahaufnahme und zurück, in echten Sekunden. */
const CLOSEUP_SECONDS = 0.4
const IMPACT_SECONDS = 1.1

export interface Impact extends Point {
  surface: Surface
  age: number
}

export interface Game {
  random: () => number
  time: number
  person: Person
  /** Sekunden, seit die Person im Gebüsch verschwunden ist, sonst `null`. */
  escapedFor: number | null
  /** Punkt in der Szene, auf den der Lauf zeigt. */
  aim: Point
  scoped: boolean
  /** Fortschritt des Zielfernrohrs von 0 (aus) bis 1 (ganz am Auge). */
  scope: number
  breath: Breath
  /** Schatten im Zielfernrohr hinkt der Bewegung nach, in Einheiten der Szene pro Sekunde. */
  drift: Point
  sinceShot: number
  /** Seitlicher Anteil des letzten Rückstosses. */
  kickSide: number
  bullet: { point: Point; timeLeft: number } | null
  impacts: Impact[]
  drops: Drop[]
  /** Fortschritt der Nahaufnahme nach einem Treffer von 0 bis 1. */
  closeup: number
  closeupSkipped: boolean
}

export interface Input {
  aim: Point
  fire: boolean
  toggleScope: boolean
  /** Nur für die Maus: Wer mit dem Handy oder der Attrappe zielt, hält den eigenen Atem an. */
  holdBreath?: boolean
}

export type GameEvent = 'shot' | 'hit' | 'thud' | 'escape' | Surface | BreathEvent

export function createGame(seed: number): Game {
  const random = createRandom(seed)
  return {
    random,
    time: 0,
    person: createPerson(SPOTS[1], 1),
    escapedFor: null,
    aim: { x: WORLD.width / 2, y: WORLD.height / 2 },
    scoped: false,
    scope: 0,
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

/** Vergrösserung beim aktuellen Fortschritt des Zielfernrohrs. */
export const zoomOf = (game: Game) => SCOPE_ZOOM ** easeScope(game.scope)

export const easeScope = (t: number) => t * t * (3 - 2 * t)

const KICK_HEIGHT = 11
const KICK_PEAK = 0.06

/** Der Lauf schlägt hoch und kommt bis zum Einschlag fast wieder zurück. */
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
  game.drift.x += ((input.aim.x - game.aim.x) / STEP - game.drift.x) * follow
  game.drift.y += ((input.aim.y - game.aim.y) / STEP - game.drift.y) * follow
  game.aim = input.aim

  if (input.toggleScope) game.scoped = !game.scoped
  const change = STEP / SCOPE_SECONDS
  game.scope = game.scoped ? Math.min(1, game.scope + change) : Math.max(0, game.scope - change)

  const lookingThrough = game.scoped && game.scope === 1 && game.closeup === 0
  events.push(...updateBreath(game.breath, input.holdBreath ?? false, lookingThrough, STEP))

  // Der Abzug überspringt die Nahaufnahme, sobald sie ganz zu sehen ist
  if (input.fire && game.closeup === 1) game.closeupSkipped = true
  const glide = STEP / timeScale(game) / CLOSEUP_SECONDS
  game.closeup = inCloseup(game)
    ? Math.min(1, game.closeup + glide)
    : Math.max(0, game.closeup - glide)

  const ready = game.sinceShot >= RELOAD_SECONDS && game.closeup === 0 && !game.person.hit?.lethal
  if (input.fire && ready) {
    game.sinceShot = 0
    game.kickSide = (game.random() - 0.5) * 0.6
    game.bullet = { point: game.aim, timeLeft: FLIGHT_SECONDS }
    events.push('shot')
  }

  events.push(...updatePerson(game))
  if (game.bullet) {
    game.bullet.timeLeft -= STEP
    if (game.bullet.timeLeft <= 0) {
      events.push(land(game, game.bullet.point))
      game.bullet = null
    }
  }
  for (const impact of game.impacts) impact.age += STEP / IMPACT_SECONDS
  game.impacts = game.impacts.filter((impact) => impact.age < 1)
  return events
}

function land(game: Game, point: Point): GameEvent {
  const { person } = game
  const hit =
    isCovered(point) || game.escapedFor !== null ? null : shootPerson(person, game.time, point)
  if (hit) {
    const { height } = person.spot
    const y = groundAt(person.spot, person.x)
    const { direction } = person
    game.drops.push(...createDrops(hit.zone, point, y, height, direction, game.time, game.random))
    game.closeupSkipped = false
    return 'hit'
  }
  const surface = isCovered(point) ? 'grass' : surfaceAt(point)
  if (surface !== 'sky') game.impacts.push({ ...point, surface, age: 0 })
  return surface
}

/** Lässt Reaktion, Flucht und Wechsel der Person ablaufen. */
function updatePerson(game: Game): GameEvent[] {
  const { person, time } = game
  const { hit } = person

  if (game.escapedFor !== null) {
    game.escapedFor += STEP
    if (game.escapedFor >= ESCAPE_SECONDS) nextPerson(game)
    return []
  }
  if (!hit?.lethal) bleed(game)
  if (!hit) {
    if (!flee(person, time, STEP)) return []
    game.escapedFor = 0
    return ['escape']
  }

  const before = hit.age
  hit.age += STEP
  stumble(person, STEP)
  const end = reactionTime(hit.reaction)
  if (!hit.lethal && hit.age >= end + WOUND_REST) settle(person, time)
  if (hit.lethal && hit.age >= end + NEXT_PERSON_REST) nextPerson(game)
  const thud = thudTime(hit.reaction)
  return before < thud && hit.age >= thud ? ['thud'] : []
}

function nextPerson(game: Game): void {
  const others = SPOTS.filter((spot) => spot !== game.person.spot)
  const next = others[Math.floor(game.random() * others.length)]
  game.person = createPerson(next, game.random() < 0.5 ? 1 : -1)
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
