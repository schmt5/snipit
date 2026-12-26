import { describe, expect, it } from 'vitest'
import { MouseAim, sway } from './aimSource.ts'
import {
  AIM_ZOOM,
  ALARM_SECONDS,
  createGame as createNewGame,
  HIP_SPREAD,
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
import { propAt, surfaceAt } from './scenery.ts'
import { AIM_AREA, deckY, depthOf, groundAt, isCovered, personHeight, SPOTS, toAimArea, WORLD, type Point, type Spot } from './terrain.ts'
import { reactionTime, STANDING, type Zone } from './falls.ts'
import { GAIT_SPEED } from './gait.ts'
import { createPerson, HEAD_RADIUS, MAX_DAMAGE, poseOf, scare, shootPerson, speedOf, type Pose } from './person.ts'
import { BOLT, reloadAt, rifleOf } from './rifle.ts'
import { RANGE } from './stroll.ts'
import { createView, toScene, toScreen, updateView } from './view.ts'

const SKY = { x: 800, y: 50 }

/** Neues Spiel mit dem Gewehr im Anschlag, weil der Schuss nur so genau trifft. */
const createGame = (seed: number): Game => ({ ...createNewGame(seed), aiming: true, raise: 1 })

/** Neues Spiel mit der Person an diesem Platz. */
function createGameAt(spot: Spot, direction: 1 | -1 = 1, seed = 2): Game {
  const game = createGame(seed)
  game.person = createPerson(spot, direction, game.random)
  return game
}

/** Zielt auf einen Punkt der Szene. Der Abzug gilt nur im ersten Zeittakt, wie bei der echten Eingabe. */
function run(game: Game, seconds: number, { aim = SKY, fire = false } = {}): GameEvent[] {
  const events: GameEvent[] = []
  for (let i = 0; i < Math.max(1, Math.round(seconds / STEP)); i++) {
    const input: Input = { pointer: toScreen(game.view, aim), fire: fire && i === 0, toggleAim: false }
    events.push(...step(game, input))
  }
  return events
}

const distance = (game: Game) => distanceOf(game.person.spot.height)
const shoot = (game: Game, aim: Point, seconds = 1) => run(game, seconds, { aim, fire: true })
const flight = (game: Game) => flightSeconds(distance(game))
const headOf = (game: Game) => poseOf(game.person, game.time).head

/** Wartet, bis die Person mindestens eine Sekunde lang still steht. */
function untilStanding(game: Game): void {
  const rest = () => (game.person.stroll ? game.person.stroll.pause - game.person.stroll.age : 0)
  while (rest() < 1) run(game, STEP)
}

describe('Schuss', () => {
  it('trifft die Person nach der Flugzeit', () => {
    const game = createGame(1)
    const head = headOf(game)
    expect(shoot(game, head, flight(game) - 0.02)).toEqual(['shot'])
    expect(run(game, 0.05, { aim: head })).toEqual(['hit'])
    expect(game.person.hit).not.toBeNull()
  })

  it('geht knapp neben dem Kopf vorbei', () => {
    const game = createGame(1)
    const head = headOf(game)
    const { height } = game.person.spot
    expect(shoot(game, { x: head.x + height * 0.11, y: head.y })).toEqual(['shot', 'water'])
    expect(game.person.hit).toBeNull()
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
      expect(game.person.hit?.zone).toBe('head')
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
    ['grass', 'Wiese', 980, 700],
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
  it('steht nach einem Treffer an einem anderen Platz wieder da', () => {
    const game = createGame(4)
    for (let i = 0; i < 30; i++) {
      const before = game.person.spot
      expect(shoot(game, headOf(game), 1)).toContain('hit')
      run(game, 5)
      expect(game.person.spot).not.toBe(before)
      expect(game.person.hit).toBeNull()
      untilStanding(game)
    }
  })

  it('steht und flieht überall auf festem Boden', () => {
    for (const { x: from, coverX, ground } of SPOTS) {
      for (let x = Math.min(from, coverX); x <= Math.max(from, coverX); x += 5) {
        expect(FIRM).toContain(surfaceAt({ x, y: ground(x) }))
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
  const { head, neck, hip, arms, legs } = poseOf(game.person, game.time)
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
  const { spot, hit } = game.person
  let previous = poseOf(game.person, game.time)
  for (let t = hit!.age; t < reactionTime(hit!.reaction) + 0.5; t += STEP) {
    run(game, STEP)
    const pose = poseOf(game.person, game.time)
    for (const p of pointsOf(pose)) expect(p.y).toBeLessThan(spot.ground(p.x) + 0.001 + spot.height * 0.02)
    expect(widestMove(previous, pose, spot.height)).toBeLessThan(0.1)
    previous = pose
  }
}

/** Wartet, bis die Person im Gebüsch ist, und prüft, dass sie ohne Sprünge und mit den Füssen am Boden flieht. */
function watchFlight(game: Game) {
  const { spot } = game.person
  let previous = poseOf(game.person, game.time)
  while (game.escapedFor === null) {
    run(game, STEP)
    const pose = poseOf(game.person, game.time)
    expect(widestMove(previous, pose, spot.height)).toBeLessThan(0.1)
    expect(Math.abs(footHeight(pose, spot))).toBeLessThan(0.06)
    previous = pose
  }
}

const hitZone = (zone: Zone, side = 1, game = createGame(2)) => {
  shoot(game, pointOn(game, zone, side), flight(game) + 0.05)
  expect(game.person.hit).toMatchObject({ zone })
  return game
}

function expectLying(game: Game) {
  const { spot, hit } = game.person
  expect(hit?.lethal).toBe(true)
  const { head, hip } = poseOf(game.person, game.time)
  expect(spot.y - head.y).toBeLessThan(spot.height * 0.2)
  expect(spot.y - hip.y).toBeLessThan(spot.height * 0.15)
}

/** Verletzt und wartet, bis man wieder schiessen kann. */
const wound = (zone: Zone, side = 1) => {
  const game = hitZone(zone, side)
  watchReaction(game)
  // Ohne Flucht, damit die Haltung nach der Verletzung geprüft werden kann
  game.person.flight = null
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
    const { person, time } = game
    expect(person).toMatchObject({ hit: null, kneeling: null })
    expect(game.kills).toBe(0)
    const headHeight = person.spot.y - poseOf(person, time).head.y
    expect(headHeight).toBeLessThan(person.spot.height * 0.92)
    expect(headHeight).toBeGreaterThan(person.spot.height * 0.6)
  })

  it.each(SIDES)('Arm (Seite %i) verletzt nur, die Person bleibt stehen', (side) => {
    const game = wound('arm', side)
    const { person, time } = game
    expect(person).toMatchObject({ hit: null, kneeling: null })
    expect(person.spot.y - poseOf(person, time).head.y).toBeGreaterThan(person.spot.height * 0.8)
  })

  it.each(SIDES)('Bein (Seite %i) verletzt nur, die Person geht aufs Knie', (side) => {
    const game = wound('leg', side)
    const { person, time } = game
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
    expect(killed.kills).toBe(1)
  })

  /** Trifft genau diese Stelle. Der Arm liegt oft vor dem Körper, darum ohne Flug der Kugel. */
  const strike = (game: Game, zone: Zone) => {
    const hit = shootPerson(game.person, game.time, pointOn(game, zone))!
    expect(hit.zone).toBe(zone)
    return hit
  }
  /** Schiesst auf dieselbe Stelle, bis die Person stirbt. */
  const shotsToKill = (zone: Zone) => {
    const game = createGame(2)
    for (let shots = 1; ; shots++) {
      if (strike(game, zone).lethal) return shots
      // Aufrecht, damit die Stelle nach jeder Verletzung wieder frei liegt
      Object.assign(game.person, { hit: null, kneeling: null, rest: STANDING })
    }
  }

  it.each([['head', 1], ['chest', 2], ['belly', 2], ['leg', 3], ['arm', 4]] as const)(
    '%s tötet beim Treffer Nummer %i',
    (zone, shots) => expect(shotsToKill(zone)).toBe(shots),
  )

  it('zählt den Schaden aller Stellen zusammen', () => {
    const game = wound('leg')
    expect(game.person.damage).toBe(34)
    shoot(game, pointOn(game, 'chest'), flight(game) + 0.05)
    expect(game.person.hit!.damage.before).toBe(34)
    expect(game.person.damage).toBeGreaterThan(34)
    expect(game.person.hit!.lethal).toBe(false)
  })

  it.each(SPOTS.map((_, i) => i))('fällt nach zu viel Schaden ohne Sprünge um und zählt als ausgeschaltet (Platz %i)', (i) => {
    for (const direction of [1, -1] as const) {
      for (const zone of ZONES.filter((zone) => zone !== 'head')) {
        for (const low of [false, true]) {
          const game = createGameAt(SPOTS[i], direction)
          if (low) {
            hitZone('leg', 1, game)
            watchReaction(game)
            game.person.flight = null
            run(game, 1)
          }
          game.person.damage = MAX_DAMAGE - 1
          shoot(game, pointOn(game, zone), flight(game) + 0.05)
          watchReaction(game)
          expectLying(game)
          expect(game.kills).toBe(1)
          expect(game.person.hit!.reaction).toBe(low ? 'collapseLow' : zone === 'chest' ? 'drop' : 'collapse')
        }
      }
    }
  })

  it('stirbt auch auf der Flucht am zweiten Treffer im Rumpf', () => {
    const game = hitZone('belly')
    while (speedOf(game.person) < game.person.spot.height * 0.3) run(game, STEP)
    run(game, 0.5)
    const { neck, hip } = poseOf(game.person, game.time)
    shoot(game, { x: (neck.x + hip.x) / 2, y: (neck.y + hip.y) / 2 }, flight(game) + 0.05)
    watchReaction(game)
    expectLying(game)
    run(game, 3)
    expect(game.person).toMatchObject({ damage: 0, wounds: [], hit: null })
  })

  it('lässt genug Zeit, um Fliehende mit weiteren Körpertreffern zu töten', () => {
    for (const spot of SPOTS) {
      for (const zone of ['belly', 'leg', 'arm'] as const) {
        const game = hitZone(zone, 1, createGameAt(spot))
        while (game.kills === 0 && game.escapedFor === null) {
          const canShoot = game.sinceShot > RELOAD_SECONDS + 0.8 && game.closeup === 0
          if (!canShoot || game.person.hit) run(game, STEP)
          else shoot(game, pointOn(game, zone), flight(game) + 0.05)
        }
        expect(game.kills).toBe(1)
      }
    }
  })

  it('humpelt mit verletztem Bein weiter, auch wenn danach etwas anderes getroffen wird', () => {
    const game = hitZone('arm', 1, wound('leg', 0))
    while (!game.person.flight) run(game, STEP)
    expect(game.person.flight).toMatchObject({ gait: 'limp', swap: { legs: true } })
  })

  it('löst je nach Stelle eine andere Reaktion aus', () => {
    const reactions = ZONES.map((zone) => hitZone(zone).person.hit!.reaction)
    expect(new Set(reactions).size).toBe(ZONES.length)
  })

  it('lässt nach einer Verletzung sofort nachladen und schiessen', () => {
    const game = hitZone('arm')
    run(game, 2.4)
    expect(game.closeup).toBe(0)
    expect(shoot(game, SKY, 0.1)).toEqual(['shot'])
  })

  it('zeigt eine Nahaufnahme in Zeitlupe und kehrt danach zurück', () => {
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

describe('Flucht', () => {
  /** Verletzt und wartet, bis die Person unterwegs ist. */
  const fleeing = (zone: Zone, side = 1, spot = SPOTS[1]) => {
    const game = hitZone(zone, side, createGameAt(spot))
    while (speedOf(game.person) < spot.height * 0.3) run(game, STEP)
    return game
  }

  it('führt an jedem Platz hinter das Gebüsch', () => {
    for (const spot of SPOTS) {
      for (const zone of ['arm', 'belly', 'leg'] as const) {
        const game = fleeing(zone, 1, spot)
        const events: GameEvent[] = []
        for (let t = 0; t < 25 && !events.includes('escape'); t += STEP) events.push(...run(game, STEP))
        expect(events).toContain('escape')
        expect(isCovered(poseOf(game.person, game.time).hip)).toBe(true)
      }
    }
  })

  it('lässt genug Zeit für einen zweiten Schuss, mit verletztem Bein mehr', () => {
    const seconds = (zone: Zone) => {
      const game = hitZone(zone)
      while (game.closeup > 0) run(game, STEP)
      const start = game.time
      while (game.escapedFor === null) run(game, STEP)
      return game.time - start
    }
    expect(seconds('arm')).toBeGreaterThan(4)
    expect(seconds('leg')).toBeGreaterThan(seconds('arm') + 4)
  })

  it('läuft ohne Sprünge und mit den Füssen am Boden', () => {
    for (const zone of ['arm', 'belly', 'leg'] as const) {
      for (const side of SIDES) watchFlight(hitZone(zone, side))
    }
  })

  it.each(['arm', 'leg'] as const)('trifft Fliehende (%s) auf diese Distanz ohne Vorhalt', (zone) => {
    const torso = (game: Game) => {
      const { neck, hip } = poseOf(game.person, game.time)
      return { x: (neck.x + hip.x) / 2, y: (neck.y + hip.y) / 2 }
    }
    const game = fleeing(zone)
    run(game, 1)
    shoot(game, torso(game), flight(game) + 0.05)
    expect(game.person.hit).toMatchObject({ lethal: false })
    watchReaction(game)
  })

  it('hinter dem Gebüsch ist die Person geschützt', () => {
    const game = createGame(2)
    game.person.x = game.person.spot.coverX
    // Ruhig umhergehend wäre sie gleich wieder an ihrem Platz
    game.person.stroll = null
    expect(shoot(game, poseOf(game.person, game.time).hip, flight(game) + 0.05)).toEqual(['shot', 'grass'])
    expect(game.person.wounds).toEqual([])
  })
})

describe('Umhergehen', () => {
  /** Wartet, bis die Person in vollem Gang ist. */
  const untilWalking = (game: Game) => {
    while (speedOf(game.person) < GAIT_SPEED.walk * game.person.spot.height * 0.99) run(game, STEP)
  }
  /** Wartet, bis sie so weit vom Platz weg steht, in Doppelschritten. */
  const untilStop = (game: Game, stop: number) => {
    while (game.person.stroll?.from !== stop) run(game, STEP)
  }

  it('führt überall über festen Boden, und nichts steht vor der Person', () => {
    for (const spot of SPOTS) {
      const game = createGameAt(spot)
      const xs = [RANGE.min, RANGE.max].map((stop) => {
        untilStop(game, stop)
        return game.person.x
      })
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(2 * spot.height)
      for (let x = Math.min(...xs); x <= Math.max(...xs); x += 3) {
        const y = groundAt(spot, x)
        expect(FIRM).toContain(surfaceAt({ x, y }))
        expect(toAimArea({ x, y })).toEqual({ x, y })
        for (const side of [-0.4, -0.2, 0, 0.2, 0.4]) {
          for (const up of [0.05, 0.25, 0.5, 0.75, 1]) {
            const point = { x: x + side * spot.height, y: y - up * spot.height }
            expect(isCovered(point, depthOf(spot))).toBe(false)
            // Nur das Geländer der Brücke darf vor ihr stehen
            if (spot.ground !== deckY) expect(propAt(point)?.foot ?? 0).toBeLessThanOrEqual(y + 1)
          }
        }
      }
    }
  })

  it('geht vorwärts und ohne Sprünge, und der Fuss am Boden rutscht nicht', () => {
    for (const spot of SPOTS) {
      const game = createGameAt(spot)
      let previous = poseOf(game.person, game.time)
      let planted = { leg: -1, x: 0 }
      for (let t = 0; t < 60; t += STEP) {
        const { x } = game.person
        run(game, STEP)
        const pose = poseOf(game.person, game.time)
        if (speedOf(game.person) > 0) expect(Math.sign(game.person.x - x)).toBe(pose.facing)
        expect(widestMove(previous, pose, spot.height)).toBeLessThan(0.03)
        expect(Math.abs(footHeight(pose, spot))).toBeLessThan(0.01)
        previous = pose

        const feet = pose.legs.map(([, , foot]) => foot)
        const leg = spot.ground(feet[0].x) - feet[0].y < spot.ground(feet[1].x) - feet[1].y ? 0 : 1
        // Beim Umdrehen am Ort dürfen sich die Füsse bewegen
        if (leg !== planted.leg || speedOf(game.person) === 0) planted = { leg, x: feet[leg].x }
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
      expect(standing.person.hit).toMatchObject({ zone: 'head' })

      const walking = createGameAt(spot)
      untilWalking(walking)
      shoot(walking, headOf(walking), flight(walking) + 0.05)
      expect(walking.person.hit).toMatchObject({ zone: 'head' })
    }
  })

  it('steht dazwischen lange genug zum Zielen, schaut sich um und schöpft keinen Verdacht', () => {
    const game = createGame(2)
    const pauses: { seconds: number; facings: number[] }[] = []
    let isStanding = false
    for (let t = 0; t < 300; t += STEP) {
      const wasStanding = isStanding
      isStanding = speedOf(game.person) === 0
      if (isStanding && !wasStanding) pauses.push({ seconds: 0, facings: [] })
      if (isStanding) {
        pauses.at(-1)!.seconds += STEP
        pauses.at(-1)!.facings.push(poseOf(game.person, game.time).facing)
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
    expect(game).toMatchObject({ attention: 0, person: { flight: null, wounds: [] } })
  })

  it('geht bei Treffern und nahen Schüssen ohne Sprung in Reaktion und Flucht über', () => {
    /** Lässt die Person so lange umhergehen, dann passiert ihr etwas. */
    const surprise = (wait: number, act: (game: Game) => void) => {
      const game = createGameAt(SPOTS[2], 1, 6)
      run(game, wait)
      const before = poseOf(game.person, game.time)
      act(game)
      expect(widestMove(before, poseOf(game.person, game.time), 1)).toBeCloseTo(0)
      return { game, facing: before.facing }
    }
    const caughtTurning = new Set<number>()
    // Zu vielen Zeitpunkten, damit Stehen, Umdrehen, Anlaufen, Gehen und Anhalten vorkommen
    for (let i = 0; i < 70; i++) {
      const wait = 0.1 + i * 0.2
      const side = i % 2
      for (const zone of ['head', 'chest', 'arm', 'leg'] as const) {
        const { game, facing } = surprise(wait, (game) => {
          expect(shootPerson(game.person, game.time, pointOn(game, zone, side))).not.toBeNull()
        })
        // Der Einschlag selbst reisst Arme und Beine absichtlich ruckartig weg
        run(game, 0.05)
        // Trifft es sie beim Umdrehen, fällt sie zur näheren Seite
        expect(Math.sign(poseOf(game.person, game.time).facing)).toBe(Math.sign(facing))
        if (Math.abs(facing) < 1) caughtTurning.add(Math.sign(facing))
        watchReaction(game)
      }
      watchFlight(surprise(wait, (game) => scare(game.person, game.time, headOf(game))).game)
    }
    expect(caughtTurning).toEqual(new Set([1, -1]))
  })

  it('lässt nahe am Gebüsch Zeit für einen zweiten Schuss und führt am anderen Ende nicht zur Entdeckung', () => {
    for (const spot of SPOTS) {
      const near = createGameAt(spot)
      untilStop(near, RANGE.max)
      hitZone('arm', 1, near)
      while (near.closeup > 0) run(near, STEP)
      const start = near.time
      while (near.escapedFor === null) run(near, STEP)
      expect(near.time - start).toBeGreaterThan(4)

      const far = createGameAt(spot)
      untilStop(far, RANGE.min)
      hitZone('leg', 1, far)
      while (far.escapedFor === null) run(far, STEP)
      expect(far.attention).toBeLessThan(1)
    }
  })
})

describe('Aufmerksamkeit', () => {
  /** Schiesst so viele Körpergrössen neben die Füsse. */
  const missBy = (game: Game, heights: number, seconds = 1) => {
    const { x, spot } = game.person
    // Vom Gebüsch weg, damit es den Schuss nicht aufhält
    const side = spot.coverX > x ? -1 : 1
    shoot(game, { x: x + side * heights * spot.height, y: groundAt(spot, x) }, seconds)
  }
  const untilEscape = (game: Game) => {
    while (game.escapedFor === null) run(game, STEP)
  }

  it('bleibt bei einem sofort tödlichen Treffer und bei weiten Fehlschüssen aus', () => {
    const game = createGame(1)
    missBy(game, 2.5, RELOAD_SECONDS + 0.1)
    expect(game.person.flight).toBeNull()
    untilStanding(game)
    shoot(game, headOf(game), 3)
    expect(game).toMatchObject({ attention: 0, kills: 1 })
  })

  it('steigt, solange eine verletzte Person lebt', () => {
    const game = hitZone('leg')
    run(game, 3)
    const early = game.attention
    expect(early).toBeGreaterThan(0)
    run(game, 3)
    expect(game.attention).toBeGreaterThan(early * 1.5)

    // Ohne Flucht, damit der Schuss ohne Vorhalt trifft
    game.person.flight = null
    shoot(game, headOf(game), flight(game) + 0.05)
    expect(game.person.hit?.lethal).toBe(true)
    const dead = game.attention
    run(game, 1)
    expect(game.attention).toBe(dead)
  })

  it('steigt auch, wenn ein naher Schuss die Person erschreckt und sie flieht', () => {
    const game = createGame(2)
    missBy(game, 0.8)
    expect(game.person).toMatchObject({ wounds: [], flight: { gait: 'sprint' } })
    const early = game.attention
    expect(early).toBeGreaterThan(0)
    run(game, 0.5)
    expect(game.attention).toBeGreaterThan(early)
  })

  it('läuft erschrocken ohne Sprünge und mit den Füssen am Boden', () => {
    for (const spot of SPOTS) {
      for (const direction of [1, -1] as const) {
        const game = createGameAt(spot, direction)
        missBy(game, 0.8, flight(game) + 0.05)
        watchFlight(game)
      }
    }
  })

  it('füllt sich ganz, sobald jemand entkommt, und die Runde ist verloren', () => {
    for (const spot of SPOTS) {
      const wounded = hitZone('leg', 1, createGameAt(spot))
      const scared = createGameAt(spot)
      missBy(scared, 0.8)
      for (const game of [wounded, scared]) {
        untilEscape(game)
        // Bis zum Gebüsch reicht die Zeit einer einzelnen Person nie zur Entdeckung
        expect(game.attention).toBeLessThan(1)
        expect(game.discoveredFor).toBeNull()
        run(game, ALARM_SECONDS)
        expect(game.attention).toBe(1)
        expect(game.discoveredFor).not.toBeNull()
        // Es kommt niemand mehr nach, bis die neue Runde beginnt
        run(game, 5)
        expect(game.person.spot).toBe(spot)
        run(game, STEP, { fire: true })
        expect(game).toMatchObject({ attention: 0, kills: 0, escapedFor: null, discoveredFor: null })
        expect(game.person.spot).not.toBe(spot)
      }
    }
  })

  it('beendet die Runde, wenn sie voll ist, und der Abzug startet eine neue', () => {
    const game = createGame(2)
    game.kills = 3
    game.attention = 0.99
    missBy(game, 0.8, 2)
    expect(game.discoveredFor).not.toBeNull()
    expect(game).toMatchObject({ attention: 1, kills: 3 })

    // Ein Klick direkt nach der Entdeckung überspringt das Ergebnis nicht
    game.discoveredFor = 0
    expect(shoot(game, SKY, STEP)).not.toContain('shot')
    expect(game.discoveredFor).not.toBeNull()

    run(game, RESTART_SECONDS)
    expect(shoot(game, SKY, STEP)).not.toContain('shot')
    expect(game).toMatchObject({ attention: 0, kills: 0, discoveredFor: null })
    expect(game.person).toMatchObject({ wounds: [], flight: null })
    expect(shoot(game, SKY, STEP)).toContain('shot')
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

  it('kann jede Person und jedes Gebüsch anvisieren', () => {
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
