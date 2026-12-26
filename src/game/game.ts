import { createRandom } from '../random.ts'
import { distanceOf, flightSeconds, landingDistance } from './ballistics.ts'
import { isCovered, surfaceAt } from './scenery.ts'
import { depthOf, groundAt, SPOTS, WORLD, type Point, type Surface } from './terrain.ts'
import { createView, toScene, updateView, type View } from './view.ts'
import { createDrops, drip } from './blood.ts'
import { createBreath, updateBreath, type Breath, type BreathEvent } from './breath.ts'
import { reactionTime, thudTime } from './falls.ts'
import {
  alarm,
  createPerson,
  dashToCover,
  fight,
  isAlive,
  isShooting,
  poseOf,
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
/** Nach einer Verletzung kämpft der Gegner so lange nach der Reaktion weiter. */
const WOUND_REST = 0.25
/** Abstand der Tropfen aus einer Wunde, in Sekunden. */
const DRIP_SECONDS = 0.9
/** So viele Tropfen bleiben je Gegner höchstens liegen. */
const MAX_DROPS = 90
/** Kamerafahrt zur Nahaufnahme und zurück, in echten Sekunden. */
const CLOSEUP_SECONDS = 0.4
const IMPACT_SECONDS = 1.1

/** So viele Treffer erträgt man in einem Gefecht. Es kommt nichts zurück. */
export const MAX_HEALTH = 5
/** So lange dauert es, bis man sich geduckt hat oder wieder steht. */
const DUCK_SECONDS = 0.22
/** So viele Gegner zielen höchstens gleichzeitig. */
export const MAX_SHOOTERS = 3
/** Wie oft ein Gegner trifft, der in Ruhe auf einen ungeschützten Spieler zielt. */
const ACCURACY = 0.6
/** Verletzte treffen so viel seltener. */
const HURT_ACCURACY = 0.55
/** Wer erst gerade aufgetaucht ist, wird seltener getroffen. Nach dieser Zeit gilt die volle Quote. */
const SPOTTED_SECONDS = 1
/** So lange nach dem Ende startet der Abzug noch kein neues Gefecht. */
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
}

export interface Game {
  random: () => number
  time: number
  /** Alle Gegner dieses Gefechts, auch die toten. */
  soldiers: Person[]
  /** Verbleibende Treffer, die man noch erträgt. */
  health: number
  /** Sekunden seit dem letzten Treffer, den man eingesteckt hat. */
  sinceHurt: number
  /** Ausgang des Gefechts, `null` solange es läuft. */
  result: { won: boolean; age: number } | null
  /** Punkt auf dem Bildschirm, auf den der Lauf zeigt. */
  pointer: Point
  view: View
  aiming: boolean
  /** Gewehr an der Hüfte (0) bis im Anschlag (1). */
  raise: number
  /** Aufrecht (0) bis ganz in Deckung (1). */
  duck: number
  /** Sekunden, seit man aus der Deckung ist. */
  exposed: number
  breath: Breath
  /** Geglättetes Tempo von `pointer` pro Sekunde. */
  drift: Point
  sinceShot: number
  /** Seitlicher Anteil des letzten Rückstosses. */
  kickSide: number
  bullet: Bullet | null
  impacts: Impact[]
  /** Fortschritt der Nahaufnahme nach einem tödlichen Treffer von 0 bis 1. */
  closeup: number
  closeupOf: Person | null
  closeupSkipped: boolean
}

export interface Input {
  /** Punkt auf dem Bildschirm, in Einheiten der Szene ohne Vergrösserung. */
  pointer: Point
  fire: boolean
  toggleAim: boolean
  /** In Deckung, solange die Taste gedrückt ist. */
  duck?: boolean
  /** Nur für die Maus: Wer mit dem Handy oder der Attrappe zielt, hält den eigenen Atem an. */
  holdBreath?: boolean
}

export type GameEvent =
  | 'shot'
  | 'hit'
  | 'thud'
  /** Schuss eines Gegners und was er bewirkt: vorbei, in die eigene Deckung oder getroffen. */
  | 'enemyShot'
  | 'whizz'
  | 'cover'
  | 'hurt'
  | Surface
  | BreathEvent

const createSoldiers = (random: () => number) =>
  SPOTS.map((spot) => createPerson(spot, random() < 0.5 ? 1 : -1, random))

export function createGame(seed: number): Game {
  const random = createRandom(seed)
  return {
    random,
    time: 0,
    soldiers: createSoldiers(random),
    health: MAX_HEALTH,
    sinceHurt: Infinity,
    result: null,
    pointer: { x: WORLD.width / 2, y: WORLD.height / 2 },
    view: createView(),
    aiming: false,
    raise: 0,
    duck: 0,
    exposed: 0,
    breath: createBreath(),
    drift: { x: 0, y: 0 },
    sinceShot: Infinity,
    kickSide: 0,
    bullet: null,
    impacts: [],
    closeup: 0,
    closeupOf: null,
    closeupSkipped: false,
  }
}

/** Neues Gefecht. Lauf und Blick bleiben, wo sie sind. */
function restart(game: Game): void {
  const { random, time, pointer, view, breath, drift } = game
  Object.assign(game, createGame(0), { random, time, pointer, view, breath, drift, soldiers: createSoldiers(random) })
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

const inCloseup = ({ closeupOf, closeupSkipped }: Game) =>
  closeupOf?.hit != null && !closeupSkipped && closeupOf.hit.age < reactionTime(closeupOf.hit.reaction) + CLOSEUP_REST

/** Tempo der Spielzeit. Der Einschlag läuft in Zeitlupe, der Sturz etwas gebremst. */
export function timeScale(game: Game): number {
  if (!inCloseup(game)) return 1
  return game.closeupOf!.hit!.age < 0.22 ? 0.22 : 0.75
}

/** Ab der Hälfte der Bewegung ist man geschützt. */
export const isDucked = ({ duck }: Game) => duck >= 0.5

/** Rechnet einen Zeittakt weiter und meldet, was dabei passiert ist. */
export function step(game: Game, input: Input): GameEvent[] {
  const events: GameEvent[] = []
  game.time += STEP
  game.sinceShot += STEP
  game.sinceHurt += STEP

  const follow = STEP / 0.08
  game.drift.x += ((input.pointer.x - game.pointer.x) / STEP - game.drift.x) * follow
  game.drift.y += ((input.pointer.y - game.pointer.y) / STEP - game.drift.y) * follow
  game.pointer = input.pointer
  const aim = toScene(game.view, game.pointer)

  updateDuck(game, input.duck ?? false)
  if (input.toggleAim) game.aiming = !game.aiming
  const change = STEP / RAISE_SECONDS
  // Wer schon in Deckung auf «Zielen» drückt, kommt im Anschlag hoch
  const raising = game.aiming && !isDucked(game)
  game.raise = raising ? Math.min(1, game.raise + change) : Math.max(0, game.raise - change)
  updateView(game.view, AIM_ZOOM ** easeRaise(game.raise), game.pointer, STEP)

  const isLoaded = game.sinceShot >= RELOAD_SECONDS
  const lookingAlong = raising && game.raise === 1 && isLoaded && game.closeup === 0
  events.push(...updateBreath(game.breath, input.holdBreath ?? false, lookingAlong, STEP))

  // Der Abzug überspringt die Nahaufnahme, sobald sie ganz zu sehen ist
  if (input.fire && game.closeup === 1) game.closeupSkipped = true
  const glide = STEP / timeScale(game) / CLOSEUP_SECONDS
  game.closeup = inCloseup(game)
    ? Math.min(1, game.closeup + glide)
    : Math.max(0, game.closeup - glide)

  if (game.result) {
    if (game.closeup === 0) game.result.age += STEP
    if (input.fire && game.result.age >= RESTART_SECONDS) restart(game)
  } else if (input.fire && isLoaded && game.closeup === 0 && game.duck < 0.2) {
    game.sinceShot = 0
    game.kickSide = (game.random() - 0.5) * 0.6
    const target = scatter(game, aim)
    game.bullet = { aim: target, ground: landingDistance(target), age: 0 }
    events.push('shot')
    // Den ersten Schuss hört das ganze Lager
    for (const soldier of game.soldiers) alarm(soldier, game.time, game.random)
  }

  // Während der Nahaufnahme steht das Gefecht still, sonst träfe es einen, ohne dass man etwas sieht
  const paused = inCloseup(game) || game.closeup > 0
  for (const soldier of game.soldiers) {
    if (!paused || soldier === game.closeupOf) events.push(...updateSoldier(game, soldier))
  }
  if (game.bullet) events.push(...fly(game, game.bullet))
  if (!game.result && game.soldiers.every((soldier) => !isAlive(soldier))) game.result = { won: true, age: 0 }

  for (const impact of game.impacts) impact.age += STEP / IMPACT_SECONDS
  game.impacts = game.impacts.filter((impact) => impact.age < 1)
  return events
}

function updateDuck(game: Game, pressed: boolean): void {
  // Wer sich duckt, setzt das Gewehr ab
  if (pressed && game.duck === 0) game.aiming = false
  const change = STEP / DUCK_SECONDS
  game.duck = pressed ? Math.min(1, game.duck + change) : Math.max(0, game.duck - change)
  game.exposed = isDucked(game) ? 0 : game.exposed + STEP
}

/** Nur im Anschlag trifft der Schuss genau dort, wo das Korn hinzeigt. */
function scatter(game: Game, { x, y }: Point): Point {
  const reach = HIP_SPREAD * (1 - easeRaise(game.raise)) * Math.sqrt(game.random())
  const angle = game.random() * 2 * Math.PI
  return { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach }
}

/** Die Kugel trifft den vordersten Gegner auf ihrem Weg, sonst eine Deckung oder die Landschaft dahinter. */
function fly(game: Game, bullet: Bullet): GameEvent[] {
  const before = bullet.age
  bullet.age += STEP
  for (const soldier of game.soldiers.toSorted((a, b) => depthOf(b.spot) - depthOf(a.spot))) {
    const at = flightSeconds(Math.min(distanceOf(soldier.spot.height), bullet.ground))
    if (before >= at || bullet.age < at || !hitSoldier(game, soldier, bullet.aim)) continue
    game.bullet = null
    return ['hit']
  }
  if (bullet.age < flightSeconds(bullet.ground)) return []
  game.bullet = null
  const surface = surfaceAt(bullet.aim)
  if (surface !== 'sky') game.impacts.push({ ...bullet.aim, surface, age: 0 })
  return [surface]
}

function hitSoldier(game: Game, soldier: Person, point: Point): boolean {
  const { spot, x } = soldier
  if (isCovered(point, depthOf(spot))) return false
  const hit = shootPerson(soldier, game.time, point)
  if (!hit) return false
  soldier.drops.push(
    ...createDrops(hit.zone, point, groundAt(spot, x), spot.height, soldier.direction, game.time, game.random),
  )
  // Verletzte kämpfen weiter, darum gibt es die Nahaufnahme nur bei einem tödlichen Treffer
  if (hit.lethal) {
    game.closeupOf = soldier
    game.closeupSkipped = false
  }
  return true
}

/** Lässt Umhergehen, Reaktion, Lauf zur Deckung und Kampf eines Gegners ablaufen. */
function updateSoldier(game: Game, soldier: Person): GameEvent[] {
  const { time, random } = game
  const { hit } = soldier
  if (isAlive(soldier)) bleed(soldier, time)
  if (!hit) {
    wander(soldier, STEP, random)
    dashToCover(soldier, time, STEP, random)
    const mayRise = !game.result && game.soldiers.filter(isShooting).length < MAX_SHOOTERS
    return fight(soldier, time, STEP, mayRise, random) && !game.result ? shootAtPlayer(game, soldier) : []
  }

  const before = hit.age
  hit.age += STEP
  stumble(soldier, STEP)
  if (!hit.lethal && hit.age >= reactionTime(hit.reaction) + WOUND_REST) settle(soldier, time, random)
  const thud = thudTime(hit.reaction)
  return before < thud && hit.age >= thud ? ['thud'] : []
}

function shootAtPlayer(game: Game, soldier: Person): GameEvent[] {
  if (isDucked(game)) return ['enemyShot', 'cover']
  const spotted = Math.min(1, game.exposed / SPOTTED_SECONDS)
  const chance = ACCURACY * spotted * (soldier.wounds.length > 0 ? HURT_ACCURACY : 1)
  if (game.random() >= chance) return ['enemyShot', 'whizz']
  game.health--
  game.sinceHurt = 0
  if (game.health === 0) game.result = { won: false, age: 0 }
  return ['enemyShot', 'hurt']
}

/** Aus offenen Wunden tropft es in festen Abständen. */
function bleed(soldier: Person, time: number): void {
  for (const wound of soldier.wounds) {
    const age = time - wound.at
    const due = Math.floor(age / DRIP_SECONDS) > Math.floor((age - STEP) / DRIP_SECONDS)
    if (!due || soldier.drops.length >= MAX_DROPS) continue
    const point = woundPoint(poseOf(soldier, time), wound)
    soldier.drops.push(drip(point, groundAt(soldier.spot, point.x), soldier.spot.height, time))
  }
}
