import { describe, expect, it } from 'vitest'
import { MouseAim, sway } from './aimSource.ts'
import {
  AIM_ZOOM,
  createGame as createNewGame,
  HIP_SPREAD,
  MAX_HEALTH,
  MAX_SHOOTERS,
  recoil,
  RELOAD_SECONDS,
  RESTART_SECONDS,
  STEP,
  step,
  timeScale,
  type Game,
  type GameEvent,
  type Input,
} from './game.ts'
import { distanceOf, flightSeconds, landingDistance } from './ballistics.ts'
import { hits } from './pen.ts'
import { getScenery, isCovered, propAt, surfaceAt } from './scenery.ts'
import { AIM_AREA, coverFoot, deckY, depthOf, groundAt, personHeight, SPOTS, toAimArea, WORLD, type Point, type Spot } from './terrain.ts'
import { reactionTime, STANDING, type Zone } from './falls.ts'
import { GAIT_SPEED } from './gait.ts'
import { alarm, createPerson, HEAD_RADIUS, isAlive, isShooting, MAX_DAMAGE, poseOf, shootPerson, speedOf, type Pose } from './person.ts'
import { BOLT, reloadAt, rifleOf } from './rifle.ts'
import { RANGE } from './stroll.ts'
import { createView, toScene, toScreen, updateView } from './view.ts'

const SKY = { x: 800, y: 50 }

/** Neues Spiel gegen einen einzigen Gegner an diesem Platz, mit dem Gewehr im Anschlag. */
function createGameAt(spot: Spot, direction: 1 | -1 = 1, seed = 2): Game {
  const game: Game = { ...createNewGame(seed), aiming: true, raise: 1 }
  game.soldiers = [createPerson(spot, direction, game.random)]
  return game
}

const createGame = (seed: number): Game => createGameAt(SPOTS[2], 1, seed)

/** Der einzige Gegner. */
const foe = (game: Game) => game.soldiers[0]
const killsOf = (game: Game) => game.soldiers.filter((soldier) => !isAlive(soldier)).length

/** Zielt auf einen Punkt der Szene. Der Abzug gilt nur im ersten Zeittakt, wie bei der echten Eingabe. */
function run(game: Game, seconds: number, { aim = SKY, fire = false } = {}): GameEvent[] {
  const events: GameEvent[] = []
  for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
    const input: Input = { pointer: toScreen(game.view, aim), fire: fire && i === 0, toggleAim: false }
    events.push(...step(game, input))
  }
  return events
}

const distance = (game: Game) => distanceOf(foe(game).spot.height)
const shoot = (game: Game, aim: Point, seconds = 1) => run(game, seconds, { aim, fire: true })
const flight = (game: Game) => flightSeconds(distance(game))
const headOf = (game: Game) => poseOf(foe(game), game.time).head

/** Wartet, bis die Person mindestens eine Sekunde lang still steht. */
function untilStanding(game: Game): void {
  const rest = () => {
    const { stroll } = foe(game)
    return stroll ? stroll.pause - stroll.age : 0
  }
  while (rest() < 1) run(game, STEP)
}

describe('Schuss', () => {
  it('trifft die Person nach der Flugzeit', () => {
    const game = createGame(1)
    const head = headOf(game)
    expect(shoot(game, head, flight(game) - 0.02)).toEqual(['shot'])
    expect(run(game, 0.05, { aim: head })).toEqual(['hit'])
    expect(foe(game).hit).not.toBeNull()
  })

  it('geht knapp neben dem Kopf vorbei', () => {
    const game = createGame(1)
    const head = headOf(game)
    const { height } = foe(game).spot
    expect(shoot(game, { x: head.x + height * 0.11, y: head.y })).toEqual(['shot', 'water'])
    expect(foe(game).hit).toBeNull()
  })

  it('zählt der Moment des Abdrückens, nicht die Bewegung danach', () => {
    const game = createGame(1)
    step(game, { pointer: toScreen(game.view, headOf(game)), fire: true, toggleAim: false })
    expect(run(game, 0.3, { aim: SKY })).toEqual(['hit'])
  })

  it('ist erst nach dem Repetieren wieder möglich', () => {
    const game = createGame(1)
    expect(shoot(game, SKY, RELOAD_SECONDS - 0.1)).toContain('shot')
    expect(shoot(game, SKY, 0.2)).toEqual([])
    expect(shoot(game, SKY, 0.1)).toEqual(['shot'])
  })

  it('schlägt den Lauf hoch, der schnell wieder zurück ist', () => {
    const game = createGame(1)
    shoot(game, SKY, 0.05)
    expect(recoil(game).y).toBeLessThan(-20)
    run(game, 0.35)
    expect(Math.abs(recoil(game).y)).toBeLessThan(1)
  })
})

describe('Distanz', () => {
  const byDistance = [...SPOTS].sort((a, b) => b.height - a.height)

  it('trifft überall den Kopf, auf den das Korn zeigt', () => {
    for (const spot of SPOTS) {
      const game = createGameAt(spot)
      expect(shoot(game, headOf(game))).toContain('hit')
      expect(foe(game).hit?.zone).toBe('head')
    }
  })

  it('ist überall so kurz, dass man die Person ohne Fernglas sieht', () => {
    for (const spot of SPOTS) {
      expect(distanceOf(spot.height)).toBeLessThan(55)
      expect(spot.height).toBeGreaterThan(WORLD.height / 9)
    }
  })

  it('braucht für weitere Schüsse mehr Zeit', () => {
    const [near, far] = [createGameAt(byDistance[0]), createGameAt(byDistance.at(-1)!)]
    expect(flight(far)).toBeGreaterThan(flight(near) * 1.5)
    expect(shoot(far, headOf(far), flight(near) * 1.5)).toEqual(['shot'])
  })

  it('zählt am Turm, wo er steht, auch wenn man hoch oben hinzielt', () => {
    const top = { x: 965, y: 275 }
    expect(surfaceAt(top)).toBe('wood')
    expect(landingDistance(top)).toBeCloseTo(distanceOf(personHeight(452)))
  })
})

describe('Einschlag', () => {
  it.each([
    ['sky', 'Himmel', 800, 50],
    ['sky', 'Berg', 450, 190],
    ['water', 'Fluss', 740, 440],
    ['sand', 'Weg', 640, 760],
    ['grass', 'Wiese', 860, 690],
    ['grass', 'Baumkrone', 1575, 400],
    ['wood', 'Scheune', 500, 400],
    ['wood', 'Turm hinter dem Fluss', 965, 275],
    ['wood', 'Haus hinter dem Fluss', 1200, 230],
    ['metal', 'Fass', 566, 570],
  ] as const)('%s: %s', (surface, _name, x, y) => {
    expect(surfaceAt({ x, y })).toBe(surface)
  })

  it('geht unter der Brücke ins Wasser und auf der Brücke ins Holz', () => {
    expect(surfaceAt({ x: 900, y: deckY(900) })).toBe('wood')
    expect(surfaceAt({ x: 1100, y: deckY(1100) + 60 })).toBe('water')
  })
})

const FIRM = ['sand', 'grass', 'wood']

describe('Zielperson', () => {
  it('steht und läuft überall auf festem Boden', () => {
    for (const { x: from, coverX, ground } of SPOTS) {
      for (let x = Math.min(from, coverX); x <= Math.max(from, coverX); x += 5) {
        // Ohne die Deckungen, die davor stehen
        const below = getScenery().props.findLast((prop) => hits(prop, { x, y: ground(x) }))
        expect(FIRM).toContain(below?.surface)
      }
    }
  })

  it('verhält sich mit gleichem Startwert gleich', () => {
    const play = () => {
      const game = createGame(9)
      run(game, 30)
      for (let i = 0; i < 5; i++) shoot(game, headOf(game), 5)
      return JSON.stringify(game)
    }
    expect(play()).toBe(play())
  })
})

/** Zielpunkt für jede Trefferstelle in der aktuellen Haltung. */
function pointOn(game: Game, zone: Zone, side = 1): Point {
  const { head, neck, hip, arms, legs } = poseOf(foe(game), game.time)
  const between = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  return {
    head,
    chest: between(neck, hip, 0.3),
    belly: between(neck, hip, 0.8),
    arm: between(arms[side][1], arms[side][2], 0.5),
    leg: between(legs[side][1], legs[side][2], 0.5),
  }[zone]
}

const ZONES: Zone[] = ['head', 'chest', 'belly', 'arm', 'leg']

const pointsOf = ({ head, neck, hip, arms, legs }: Pose) => [head, neck, hip, ...arms.flat(), ...legs.flat()]

/** Weiteste Bewegung eines Körperpunkts zwischen zwei Haltungen, in Körpergrössen. */
function widestMove(before: Pose, after: Pose, height: number): number {
  const previous = pointsOf(before)
  return Math.max(...pointsOf(after).map((p, i) => Math.hypot(p.x - previous[i].x, p.y - previous[i].y))) / height
}

/** Höhe des tieferen Fusses über dem Boden, in Körpergrössen. */
const footHeight = ({ legs }: Pose, { ground, height }: Spot) =>
  Math.min(...legs.flat().map(({ x, y }) => ground(x) - y)) / height

/** Spielt die laufende Reaktion ab und prüft, dass nichts springt oder im Boden steckt. */
function watchReaction(game: Game) {
  const { spot, hit } = foe(game)
  let previous = poseOf(foe(game), game.time)
  for (let t = hit!.age; t < reactionTime(hit!.reaction) + 0.5; t += STEP) {
    run(game, STEP)
    const pose = poseOf(foe(game), game.time)
    for (const p of pointsOf(pose)) expect(p.y).toBeLessThan(spot.ground(p.x) + 0.001 + spot.height * 0.02)
    expect(widestMove(previous, pose, spot.height)).toBeLessThan(0.1)
    previous = pose
  }
}

/** Wartet, bis die Person in Deckung ist, und prüft, dass sie ohne Sprünge und mit den Füssen am Boden läuft. */
function watchDash(game: Game) {
  const { spot } = foe(game)
  let previous = poseOf(foe(game), game.time)
  while (!foe(game).guard) {
    run(game, STEP)
    const pose = poseOf(foe(game), game.time)
    expect(widestMove(previous, pose, spot.height)).toBeLessThan(0.1)
    expect(Math.abs(footHeight(pose, spot))).toBeLessThan(0.06)
    previous = pose
  }
}

const hitZone = (zone: Zone, side = 1, game = createGame(2)) => {
  shoot(game, pointOn(game, zone, side), flight(game) + 0.05)
  expect(foe(game).hit).toMatchObject({ zone })
  return game
}

function expectLying(game: Game) {
  const { spot, hit } = foe(game)
  expect(hit?.lethal).toBe(true)
  const { head, hip } = poseOf(foe(game), game.time)
  expect(spot.y - head.y).toBeLessThan(spot.height * 0.2)
  expect(spot.y - hip.y).toBeLessThan(spot.height * 0.15)
}

/** Verletzt und wartet, bis man wieder schiessen kann. */
const wound = (zone: Zone, side = 1) => {
  const game = hitZone(zone, side)
  watchReaction(game)
  // Ohne Lauf zur Deckung, damit die Haltung nach der Verletzung geprüft werden kann
  foe(game).dash = null
  run(game, 1)
  return game
}

const SIDES = [0, 1]

describe('Treffer', () => {
  it('in den Kopf ist sofort tödlich', () => {
    const game = hitZone('head')
    watchReaction(game)
    expectLying(game)
  })

  it.each(['chest', 'belly'] as const)('%s verletzt nur, die Person bleibt gebückt stehen', (zone) => {
    const game = wound(zone)
    const { time } = game
    const person = foe(game)
    expect(person).toMatchObject({ hit: null, kneeling: null })
    expect(killsOf(game)).toBe(0)
    const headHeight = person.spot.y - poseOf(person, time).head.y
    expect(headHeight).toBeLessThan(person.spot.height * 0.92)
    expect(headHeight).toBeGreaterThan(person.spot.height * 0.6)
  })

  it.each(SIDES)('Arm (Seite %i) verletzt nur, die Person bleibt stehen', (side) => {
    const game = wound('arm', side)
    const { time } = game
    const person = foe(game)
    expect(person).toMatchObject({ hit: null, kneeling: null })
    expect(person.spot.y - poseOf(person, time).head.y).toBeGreaterThan(person.spot.height * 0.8)
  })

  it.each(SIDES)('Bein (Seite %i) verletzt nur, die Person geht aufs Knie', (side) => {
    const game = wound('leg', side)
    const { time } = game
    const person = foe(game)
    expect(person).toMatchObject({ hit: null, kneeling: side })
    const headHeight = person.spot.y - poseOf(person, time).head.y
    expect(headHeight).toBeLessThan(person.spot.height * 0.8)
    expect(headHeight).toBeGreaterThan(person.spot.height * 0.5)
  })

  const firsts = [['chest', 1], ['belly', 1], ['arm', 0], ['arm', 1], ['leg', 0], ['leg', 1]] as const
  it.each(firsts)('nach %s (Seite %i) tötet ein Kopftreffer sofort', (first, side) => {
    const killed = hitZone('head', 1, wound(first, side))
    watchReaction(killed)
    expectLying(killed)
    expect(killsOf(killed)).toBe(1)
  })

  /** Trifft genau diese Stelle. Der Arm liegt oft vor dem Körper, darum ohne Flug der Kugel. */
  const strike = (game: Game, zone: Zone) => {
    const hit = shootPerson(foe(game), game.time, pointOn(game, zone))!
    expect(hit.zone).toBe(zone)
    return hit
  }
  /** Schiesst auf dieselbe Stelle, bis die Person stirbt. */
  const shotsToKill = (zone: Zone) => {
    const game = createGame(2)
    for (let shots = 1; ; shots++) {
      if (strike(game, zone).lethal) return shots
      // Aufrecht, damit die Stelle nach jeder Verletzung wieder frei liegt
      Object.assign(foe(game), { hit: null, kneeling: null, rest: STANDING })
    }
  }

  it.each([['head', 1], ['chest', 2], ['belly', 2], ['leg', 3], ['arm', 4]] as const)(
    '%s tötet beim Treffer Nummer %i',
    (zone, shots) => expect(shotsToKill(zone)).toBe(shots),
  )

  it('zählt den Schaden aller Stellen zusammen', () => {
    const game = wound('leg')
    expect(foe(game).damage).toBe(34)
    shoot(game, pointOn(game, 'chest'), flight(game) + 0.05)
    expect(foe(game).hit!.damage.before).toBe(34)
    expect(foe(game).damage).toBeGreaterThan(34)
    expect(foe(game).hit!.lethal).toBe(false)
  })

  it.each(SPOTS.map((_, i) => i))('fällt nach zu viel Schaden ohne Sprünge um und zählt als ausgeschaltet (Platz %i)', (i) => {
    for (const direction of [1, -1] as const) {
      for (const zone of ZONES.filter((zone) => zone !== 'head')) {
        for (const low of [false, true]) {
          const game = createGameAt(SPOTS[i], direction)
          if (low) {
            hitZone('leg', 1, game)
            watchReaction(game)
            foe(game).dash = null
            run(game, 1)
          }
          foe(game).damage = MAX_DAMAGE - 1
          shoot(game, pointOn(game, zone), flight(game) + 0.05)
          watchReaction(game)
          expectLying(game)
          expect(killsOf(game)).toBe(1)
          expect(foe(game).hit!.reaction).toBe(low ? 'collapseLow' : zone === 'chest' ? 'drop' : 'collapse')
        }
      }
    }
  })

  it('stirbt auch auf dem Weg zur Deckung am zweiten Treffer im Rumpf', () => {
    const game = hitZone('belly', 1, createGameAt(SPOTS[1]))
    run(game, RELOAD_SECONDS)
    while (speedOf(foe(game)) < foe(game).spot.height * 0.3) run(game, STEP)
    const { neck, hip } = poseOf(foe(game), game.time)
    shoot(game, { x: (neck.x + hip.x) / 2, y: (neck.y + hip.y) / 2 }, flight(game) + 0.05)
    watchReaction(game)
    expectLying(game)
  })

  it('humpelt mit verletztem Bein weiter, auch wenn danach etwas anderes getroffen wird', () => {
    const game = hitZone('arm', 1, wound('leg', 0))
    while (!foe(game).dash) run(game, STEP)
    expect(foe(game).dash).toMatchObject({ gait: 'limp', swap: { legs: true } })
  })

  it('löst je nach Stelle eine andere Reaktion aus', () => {
    const reactions = ZONES.map((zone) => foe(hitZone(zone)).hit!.reaction)
    expect(new Set(reactions).size).toBe(ZONES.length)
  })

  it('lässt nach einer Verletzung sofort nachladen und schiessen', () => {
    const game = hitZone('arm')
    run(game, 2.4)
    expect(game.closeup).toBe(0)
    expect(shoot(game, SKY, 0.1)).toEqual(['shot'])
  })

  it('zeigt nur bei einem tödlichen Treffer eine Nahaufnahme in Zeitlupe', () => {
    const hurt = hitZone('arm')
    expect(timeScale(hurt)).toBe(1)
    run(hurt, 0.5)
    expect(hurt.closeup).toBe(0)

    const game = createGame(1)
    expect(timeScale(game)).toBe(1)
    shoot(game, headOf(game), flight(game) + 0.05)
    expect(timeScale(game)).toBeLessThan(0.5)
    run(game, 0.5)
    expect(game.closeup).toBe(1)
    run(game, 1.4)
    expect(timeScale(game)).toBe(1)
    expect(game.closeup).toBeLessThan(1)
  })

  it('lässt sich mit dem Abzug überspringen, ohne zu schiessen', () => {
    const game = createGame(1)
    shoot(game, headOf(game), 0.8)
    expect(game.closeup).toBe(1)
    expect(shoot(game, SKY, 0.45)).not.toContain('shot')
    expect(game.closeup).toBe(0)
  })
})

describe('Deckung der Gegner', () => {
  const alarmed = (spot: Spot, direction: 1 | -1 = 1) => {
    const game = createGameAt(spot, direction)
    shoot(game, SKY, STEP)
    return game
  }

  it('suchen alle auf, sobald sie einen Schuss hören, und schiessen dann zurück', () => {
    const game = createNewGame(5)
    game.health = Infinity
    run(game, 20)
    expect(game.soldiers).toHaveLength(SPOTS.length)
    expect(game.soldiers.every(({ stroll }) => stroll !== null)).toBe(true)

    const events = shoot(game, SKY, 25)
    for (const { x, spot, guard, firedAt } of game.soldiers) {
      expect(x).toBe(spot.coverX)
      expect(guard).not.toBeNull()
      expect(firedAt).toBeGreaterThan(0)
    }
    expect(events.filter((event) => event === 'enemyShot').length).toBeGreaterThan(8)
  })

  it('erreichen sie ohne Sprünge und mit den Füssen am Boden, auch verletzt', () => {
    for (const spot of SPOTS) {
      for (const direction of [1, -1] as const) watchDash(alarmed(spot, direction))
      for (const zone of ['arm', 'belly', 'leg'] as const) {
        for (const side of SIDES) watchDash(hitZone(zone, side, createGameAt(spot)))
      }
    }
  })

  it('verbirgt Geduckte fast ganz, beim Zielen sind Kopf und Brust frei', () => {
    for (const spot of SPOTS) {
      const game = alarmed(spot)
      while (!foe(game).guard) run(game, STEP)
      const isOpen = (zone: Zone) => !isCovered(pointOn(game, zone), depthOf(spot))
      while (foe(game).guard!.age < 0.6) run(game, STEP)
      for (const zone of ZONES) expect(isOpen(zone), `${zone} geduckt`).toBe(false)
      while (!isShooting(foe(game))) run(game, STEP)
      run(game, 0.6)
      expect(isOpen('head')).toBe(true)
      expect(isOpen('chest')).toBe(true)
      expect(isOpen('leg')).toBe(false)
    }
  })

  it('hält Kugeln auf', () => {
    for (const spot of SPOTS) {
      const game = alarmed(spot)
      while (!foe(game).guard || game.sinceShot < RELOAD_SECONDS) run(game, STEP)
      const events = shoot(game, { x: spot.coverX, y: depthOf(spot) - spot.height * 0.2 }, 0.3)
      expect(events[0]).toBe('shot')
      expect(['sand', 'wood', 'metal']).toContain(events.at(-1))
      expect(foe(game).wounds).toEqual([])
    }
  })

  it('lässt sie sich dort ohne Sprünge ducken, zielen und nach einem Treffer weiterkämpfen', () => {
    for (const spot of SPOTS) {
      const game = alarmed(spot)
      game.health = Infinity
      let previous = poseOf(foe(game), game.time)
      let shots = 0
      for (let t = 0; t < 40; t += STEP) {
        const aims = isShooting(foe(game)) && foe(game).guard!.age > foe(game).guard!.wait + 0.6
        const hits = aims && foe(game).wounds.length === 0
        if (hits) shoot(game, pointOn(game, 'chest'), STEP)
        else run(game, STEP)
        if (foe(game).wounds.length > 0 && foe(game).firedAt === game.time) shots++
        const pose = poseOf(foe(game), game.time)
        // Der Einschlag selbst reisst Arme und Oberkörper sehr schnell mit
        const limit = foe(game).hit && foe(game).hit!.age < 0.1 ? 0.2 : 0.1
        expect(widestMove(previous, pose, spot.height)).toBeLessThan(limit)
        previous = pose
      }
      expect(foe(game).damage).toBeGreaterThan(0)
      expect(foe(game).damage).toBeLessThan(MAX_DAMAGE)
      expect(shots).toBeGreaterThan(1)
    }
  })

  it('zielen nie mehr als erlaubt gleichzeitig', () => {
    const game = createNewGame(8)
    game.health = Infinity
    shoot(game, SKY, STEP)
    let most = 0
    for (let t = 0; t < 60; t += STEP) {
      run(game, STEP)
      most = Math.max(most, game.soldiers.filter(isShooting).length)
    }
    expect(most).toBe(MAX_SHOOTERS)
  })
})

describe('Eigenes Leben', () => {
  /** Lässt das ganze Lager auf den Spieler schiessen. */
  const underFire = (seconds: number, duck: boolean, seed = 3) => {
    const game = createNewGame(seed)
    shoot(game, SKY, STEP)
    const events: GameEvent[] = []
    for (let t = 0; t < seconds; t += STEP) events.push(...step(game, { pointer: SKY, fire: false, toggleAim: false, duck }))
    return { game, events }
  }

  it('bleibt in Deckung ganz, auch wenn alle schiessen', () => {
    const { game, events } = underFire(60, true)
    expect(events).toContain('enemyShot')
    expect(events).toContain('cover')
    expect(events).not.toContain('hurt')
    expect(game).toMatchObject({ health: MAX_HEALTH, result: null })
  })

  it('ist ohne Deckung irgendwann aufgebraucht, und das Gefecht ist verloren', () => {
    const { game, events } = underFire(60, false)
    expect(events.filter((event) => event === 'hurt')).toHaveLength(MAX_HEALTH)
    expect(game).toMatchObject({ health: 0, result: { won: false } })

    expect(shoot(game, SKY, STEP)).not.toContain('shot')
    expect(game).toMatchObject({ health: MAX_HEALTH, result: null })
    expect(game.soldiers.every((soldier) => isAlive(soldier) && soldier.stroll !== null)).toBe(true)
  })

  it('schützt nicht, solange man schiessen kann, und umgekehrt', () => {
    const game = createGame(1)
    const press = (seconds: number, input: Partial<Input>) => {
      const events: GameEvent[] = []
      for (let i = 0; i < Math.round(seconds / STEP); i++) {
        events.push(...step(game, { pointer: SKY, toggleAim: false, ...input, fire: (input.fire ?? false) && i === 0 }))
      }
      return events
    }
    press(0.4, { duck: true })
    expect(game).toMatchObject({ duck: 1, aiming: false, raise: 0 })
    expect(press(0.1, { duck: true, fire: true })).toEqual([])
    press(0.4, {})
    expect(game.duck).toBe(0)
    expect(press(0.02, { fire: true })).toContain('shot')
  })

  it('kommt schon im Anschlag hoch, wer in Deckung auf «Zielen» drückt', () => {
    const game = createNewGame(1)
    const press = (seconds: number, duck: boolean) => {
      for (let i = 0; i < seconds / STEP; i++) step(game, { pointer: SKY, fire: false, toggleAim: false, duck })
    }
    press(0.4, true)
    step(game, { pointer: SKY, fire: false, toggleAim: true, duck: true })
    press(0.4, true)
    expect(game.raise).toBe(0)
    press(0.5, false)
    expect(game.raise).toBe(1)
  })

  it('gewinnt, wer alle ausschaltet, und danach beginnt ein neues Gefecht', () => {
    const game = createNewGame(4)
    Object.assign(game, { aiming: true, raise: 1 })
    for (const soldier of game.soldiers) {
      expect(game.result).toBeNull()
      soldier.damage = MAX_DAMAGE - 1
      shootPerson(soldier, game.time, poseOf(soldier, game.time).head)
    }
    run(game, STEP)
    expect(game.result).toMatchObject({ won: true })
    run(game, RESTART_SECONDS + 0.1)
    run(game, STEP, { fire: true })
    expect(game).toMatchObject({ health: MAX_HEALTH, result: null })
    expect(killsOf(game)).toBe(0)
  })

  it('verläuft mit gleichem Startwert gleich', () => {
    expect(JSON.stringify(underFire(30, false).game)).toBe(JSON.stringify(underFire(30, false).game))
  })
})

describe('Umhergehen', () => {
  /** Wartet, bis die Person in vollem Gang ist. */
  const untilWalking = (game: Game) => {
    while (speedOf(foe(game)) < GAIT_SPEED.walk * foe(game).spot.height * 0.99) run(game, STEP)
  }
  /** Wartet, bis sie so weit vom Platz weg steht, in Doppelschritten. */
  const untilStop = (game: Game, stop: number) => {
    while (foe(game).stroll?.from !== stop) run(game, STEP)
  }

  it('führt überall über festen Boden, und nichts steht vor der Person', () => {
    for (const spot of SPOTS) {
      const game = createGameAt(spot)
      const xs = [RANGE.min, RANGE.max].map((stop) => {
        untilStop(game, stop)
        return foe(game).x
      })
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2 * spot.height)
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 3) {
        const y = groundAt(spot, x)
        expect(FIRM).toContain(surfaceAt({ x, y }))
        expect(toAimArea({ x, y })).toEqual({ x, y })
        for (const side of [-0.4, -0.2, 0, 0.2, 0.4]) {
          for (const up of [0.05, 0.25, 0.5, 0.75, 1]) {
            const point = { x: x + side * spot.height, y: y - up * spot.height }
            expect(getScenery().screens.some((screen) => screen.foot === coverFoot(spot) && hits(screen, point))).toBe(false)
            // Nur weiter vorne darf etwas stehen, dahinter gehört es in die feste Landschaft
            const foot = propAt(point)?.foot ?? 0
            const isScreen = getScenery().screens.some((screen) => screen.foot === foot)
            if (!isScreen) expect(foot).toBeLessThanOrEqual(y + 1)
          }
        }
      }
    }
  })

  it('geht vorwärts und ohne Sprünge, und der Fuss am Boden rutscht nicht', () => {
    for (const spot of SPOTS) {
      const game = createGameAt(spot)
      let previous = poseOf(foe(game), game.time)
      let planted = { leg: -1, x: 0 }
      for (let t = 0; t < 60; t += STEP) {
        const { x } = foe(game)
        run(game, STEP)
        const pose = poseOf(foe(game), game.time)
        if (speedOf(foe(game)) > 0) expect(Math.sign(foe(game).x - x)).toBe(pose.facing)
        expect(widestMove(previous, pose, spot.height)).toBeLessThan(0.03)
        expect(Math.abs(footHeight(pose, spot))).toBeLessThan(0.01)
        previous = pose

        const feet = pose.legs.map(([, , foot]) => foot)
        const leg = spot.ground(feet[0].x) - feet[0].y < spot.ground(feet[1].x) - feet[1].y ? 0 : 1
        // Beim Umdrehen am Ort dürfen sich die Füsse bewegen
        if (leg !== planted.leg || speedOf(foe(game)) === 0) planted = { leg, x: feet[leg].x }
        expect(Math.abs(feet[leg].x - planted.x)).toBeLessThan(spot.height * 0.03)
      }
    }
  })

  it('trifft in der Pause und im Gehen den Kopf, auf den man zielt', () => {
    for (const spot of SPOTS) {
      const standing = createGameAt(spot)
      untilWalking(standing)
      untilStanding(standing)
      shoot(standing, headOf(standing), flight(standing) + 0.05)
      expect(foe(standing).hit).toMatchObject({ zone: 'head' })

      const walking = createGameAt(spot)
      untilWalking(walking)
      shoot(walking, headOf(walking), flight(walking) + 0.05)
      expect(foe(walking).hit).toMatchObject({ zone: 'head' })
    }
  })

  it('steht dazwischen lange genug zum Zielen, schaut sich um und schöpft keinen Verdacht', () => {
    const game = createGame(2)
    const pauses: { seconds: number; facings: number[] }[] = []
    let isStanding = false
    for (let t = 0; t < 300; t += STEP) {
      const wasStanding = isStanding
      isStanding = speedOf(foe(game)) === 0
      if (isStanding && !wasStanding) pauses.push({ seconds: 0, facings: [] })
      if (isStanding) {
        pauses.at(-1)!.seconds += STEP
        pauses.at(-1)!.facings.push(poseOf(foe(game), game.time).facing)
      }
      run(game, STEP)
    }
    // Die letzte ist vielleicht noch nicht zu Ende
    pauses.pop()
    expect(pauses.length).toBeGreaterThan(20)
    for (const { seconds, facings } of pauses) {
      expect(seconds).toBeGreaterThan(3.9)
      expect(facings).toContain(1)
      expect(facings).toContain(-1)
    }
    expect(foe(game)).toMatchObject({ dash: null, guard: null, wounds: [] })
  })

  it('geht bei Treffern und nahen Schüssen ohne Sprung in Reaktion und Lauf über', () => {
    /** Lässt die Person so lange umhergehen, dann passiert ihr etwas. */
    const surprise = (wait: number, act: (game: Game) => void) => {
      const game = createGameAt(SPOTS[2], 1, 6)
      run(game, wait)
      const before = poseOf(foe(game), game.time)
      act(game)
      expect(widestMove(before, poseOf(foe(game), game.time), 1)).toBeCloseTo(0)
      return { game, facing: before.facing }
    }
    const caughtTurning = new Set<number>()
    // Zu vielen Zeitpunkten, damit Stehen, Umdrehen, Anlaufen, Gehen und Anhalten vorkommen
    for (let i = 0; i < 70; i++) {
      const wait = 0.1 + i * 0.2
      const side = i % 2
      for (const zone of ['head', 'chest', 'arm', 'leg'] as const) {
        const { game, facing } = surprise(wait, (game) => {
          expect(shootPerson(foe(game), game.time, pointOn(game, zone, side))).not.toBeNull()
        })
        // Der Einschlag selbst reisst Arme und Beine absichtlich ruckartig weg
        run(game, 0.05)
        // Trifft es sie beim Umdrehen, fällt sie zur näheren Seite
        expect(Math.sign(poseOf(foe(game), game.time).facing)).toBe(Math.sign(facing))
        if (Math.abs(facing) < 1) caughtTurning.add(Math.sign(facing))
        watchReaction(game)
      }
      watchDash(surprise(wait, (game) => alarm(foe(game), game.time, game.random)).game)
    }
    expect(caughtTurning).toEqual(new Set([1, -1]))
  })
})

describe('Anschlag', () => {
  const middle = { x: 1200, y: 600 }

  it('vergrössert nur wenig und zeigt danach wieder die ganze Szene', () => {
    const game = createNewGame(1)
    expect(game.view).toEqual({ zoom: 1, left: 0, top: 0 })
    step(game, { pointer: middle, fire: false, toggleAim: true })
    for (let i = 0; i < 60; i++) step(game, { pointer: middle, fire: false, toggleAim: false })
    expect(game.view.zoom).toBeCloseTo(AIM_ZOOM)
    // Die Stelle unter dem Korn bleibt stehen
    expect(toScene(game.view, middle).x).toBeCloseTo(middle.x)
    expect(toScene(game.view, middle).y).toBeCloseTo(middle.y)
    step(game, { pointer: middle, fire: false, toggleAim: true })
    for (let i = 0; i < 60; i++) step(game, { pointer: middle, fire: false, toggleAim: false })
    expect(game.view).toEqual({ zoom: 1, left: 0, top: 0 })
  })

  it('trifft genau, aus der Hüfte streut der Schuss', () => {
    const miss = (raise: number, seed: number) => {
      const game = Object.assign(createNewGame(seed), { raise, aiming: raise === 1 })
      const aim = toScene(game.view, middle)
      step(game, { pointer: middle, fire: true, toggleAim: false })
      return Math.hypot(game.bullet!.aim.x - aim.x, game.bullet!.aim.y - aim.y)
    }
    const seeds = Array.from({ length: 40 }, (_, i) => i)
    expect(Math.max(...seeds.map((seed) => miss(1, seed)))).toBeCloseTo(0)
    const spread = seeds.map((seed) => miss(0, seed))
    expect(Math.max(...spread)).toBeLessThanOrEqual(HIP_SPREAD)
    expect(Math.max(...spread)).toBeGreaterThan(HIP_SPREAD * 0.7)
  })

  it('folgt am Rand bis zum Ende der Szene, zeigt aber nie darüber hinaus', () => {
    const view = createView()
    const edge = { x: AIM_AREA.left, y: AIM_AREA.bottom }
    updateView(view, AIM_ZOOM, middle, STEP)
    const before = view.left
    expect(before).toBeGreaterThan(100)
    for (let i = 0; i < 240; i++) updateView(view, AIM_ZOOM, edge, STEP)
    expect(view.left).toBe(0)
    expect(view.top).toBeCloseTo(WORLD.height - WORLD.height / AIM_ZOOM)
  })

  it('kann jeden Gegner und jede Deckung anvisieren', () => {
    for (const spot of SPOTS) {
      for (const x of [spot.x, spot.coverX]) {
        const point = { x, y: groundAt(spot, x) }
        expect(toAimArea(point)).toEqual(point)
      }
    }
  })
})

describe('Gewehr', () => {
  it('zeigt im Anschlag mit dem Korn genau auf den Zielpunkt', () => {
    for (const pointer of [{ x: 800, y: 450 }, { x: 180, y: 700 }, { x: 1450, y: 240 }]) {
      const game = createGame(1)
      for (let i = 0; i < 120; i++) step(game, { pointer, fire: false, toggleAim: false })
      const { front } = rifleOf(game)
      expect(front.x).toBeCloseTo(pointer.x)
      expect(front.y).toBeCloseTo(pointer.y)
    }
  })

  it('öffnet beim Nachladen den Verschluss und ist rechtzeitig wieder bereit', () => {
    const closed = { lowered: 0, turned: 0, opened: 0, hand: 0 }
    expect(reloadAt(0)).toEqual(closed)
    expect(reloadAt((BOLT.back + BOLT.forward) / 2 + 0.05)).toMatchObject({ lowered: 1, turned: 1, opened: 1, hand: 1 })
    expect(reloadAt(RELOAD_SECONDS)).toEqual(closed)
    expect(reloadAt(Infinity)).toEqual(closed)
  })

  it('liegt in jeder Lage mit gültigen Punkten im Bild', () => {
    for (const raise of [0, 0.5, 1]) {
      for (const sinceShot of [0, 0.05, 0.5, 0.9, 1.2, 1.7, Infinity]) {
        const { pieces } = rifleOf({ ...createNewGame(1), raise, sinceShot, drift: { x: 900, y: -900 } })
        expect(pieces.length).toBeGreaterThan(50)
        const points = pieces.flatMap((piece) => (piece.kind === 'limb' ? [piece.from, piece.to] : piece.points))
        expect(points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true)
      }
    }
  })
})

describe('Maus', () => {
  /** Wo der Lauf nach der Bewegung hinzeigt, ohne Schwanken. */
  const settle = (mouse: MouseAim, seconds = 1) => {
    let pointer = SKY
    for (let t = 0; t < seconds; t += STEP) pointer = mouse.read(0, 0).pointer
    return pointer
  }

  it('bewegt den Lauf auf dem Bildschirm gleich weit wie die Hand', () => {
    const mouse = new MouseAim()
    const before = settle(mouse)
    mouse.move(90, 0)
    const after = settle(mouse)
    expect(after.x - before.x).toBeCloseTo(90)
    expect(after.y).toBeCloseTo(before.y)
  })

  it('schwankt nur im Anschlag', () => {
    const mouse = new MouseAim()
    const spread = (raise: number) => {
      const xs = Array.from({ length: 1200 }, (_, i) => mouse.read(i * STEP, raise).pointer.x)
      return Math.max(...xs) - Math.min(...xs)
    }
    expect(spread(0)).toBe(0)
    expect(spread(1)).toBeGreaterThan(6)
  })

  it('meldet jeden Klick genau einmal', () => {
    const mouse = new MouseAim()
    mouse.pressTrigger()
    mouse.pressAim()
    expect(mouse.read(0, 1)).toMatchObject({ fire: true, toggleAim: true })
    expect(mouse.read(0, 1)).toMatchObject({ fire: false, toggleAim: false })
  })

  it('schwankt im Anschlag höchstens um etwa einen Kopf', () => {
    const smallestHead = Math.min(...SPOTS.map((spot) => spot.height)) * HEAD_RADIUS * AIM_ZOOM
    for (let t = 0; t < 60; t += 0.05) {
      expect(Math.hypot(sway(t).x, sway(t).y)).toBeLessThan(smallestHead * 1.5)
    }
  })
})
