import { describe, expect, it } from 'vitest'
import { MouseAim, sway } from './aimSource.ts'
import {
  createGame,
  FLIGHT_SECONDS,
  recoil,
  RELOAD_SECONDS,
  SCOPE_ZOOM,
  STEP,
  step,
  timeScale,
  zoomOf,
  type Game,
  type GameEvent,
  type Input,
} from './game.ts'
import { groundAt, isCovered, SPOTS, surfaceAt, type Point } from './island.ts'
import { reactionTime, type Zone } from './falls.ts'
import { fleeSpeed, poseOf } from './person.ts'

const SKY = { x: 800, y: 50 }

/** Tasten gelten nur im ersten Zeittakt, wie bei der echten Eingabe. */
function run(game: Game, seconds: number, first: Partial<Input> = {}): GameEvent[] {
  const idle = { aim: first.aim ?? SKY, fire: false, toggleScope: false }
  const events = step(game, { ...idle, ...first })
  for (let i = 1; i < Math.round(seconds / STEP); i++) events.push(...step(game, idle))
  return events
}

const shoot = (game: Game, aim: Point, seconds = 1) => run(game, seconds, { aim, fire: true })
const headOf = (game: Game) => poseOf(game.person, game.time).head

describe('Schuss', () => {
  it('trifft die Person nach der Flugzeit', () => {
    const game = createGame(1)
    const head = headOf(game)
    expect(shoot(game, head, FLIGHT_SECONDS - 0.02)).toEqual(['shot'])
    expect(run(game, 0.05, { aim: head })).toEqual(['hit'])
    expect(game.person.hit).not.toBeNull()
  })

  it('geht knapp neben dem Kopf vorbei', () => {
    const game = createGame(1)
    const head = headOf(game)
    const { height } = game.person.spot
    expect(shoot(game, { x: head.x + height * 0.11, y: head.y })).toEqual(['shot', 'sand'])
    expect(game.person.hit).toBeNull()
  })

  it('zählt der Moment des Abdrückens, nicht die Bewegung danach', () => {
    const game = createGame(1)
    step(game, { aim: headOf(game), fire: true, toggleScope: false })
    expect(run(game, 1, { aim: SKY })).toEqual(['hit'])
  })

  it('ist erst nach dem Repetieren wieder möglich', () => {
    const game = createGame(1)
    expect(shoot(game, SKY, RELOAD_SECONDS - 0.1)).toContain('shot')
    expect(shoot(game, SKY, 0.2)).toEqual([])
    expect(shoot(game, SKY, 0.1)).toEqual(['shot'])
  })

  it('schlägt den Lauf hoch, der bis zum Einschlag fast zurück ist', () => {
    const game = createGame(1)
    shoot(game, SKY, 0.06)
    expect(recoil(game).y).toBeLessThan(-10)
    run(game, FLIGHT_SECONDS - 0.06)
    expect(Math.abs(recoil(game).y)).toBeLessThan(1)
  })
})

describe('Zielperson', () => {
  it('steht nach einem Treffer an einem anderen Platz wieder da', () => {
    const game = createGame(4)
    for (let i = 0; i < 30; i++) {
      const before = game.person.spot
      expect(shoot(game, headOf(game), 1)).toContain('hit')
      run(game, 5)
      expect(game.person.spot).not.toBe(before)
      expect(game.person.hit).toBeNull()
    }
  })

  it('steht und flieht überall auf festem Boden', () => {
    for (const spot of SPOTS) {
      for (let x = spot.x; x <= spot.coverX; x += 5) {
        expect(['sand', 'grass']).toContain(surfaceAt({ x, y: groundAt(spot, x) }))
      }
    }
  })

  it('verhält sich mit gleichem Startwert gleich', () => {
    const play = () => {
      const game = createGame(9)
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

/** Spielt die laufende Reaktion ab und prüft, dass nichts springt oder im Boden steckt. */
function watchReaction(game: Game) {
  const { spot, hit } = game.person
  const pointsOf = () => {
    const pose = poseOf(game.person, game.time)
    return [pose.head, pose.neck, pose.hip, ...pose.arms.flat(), ...pose.legs.flat()]
  }
  let previous = pointsOf()
  for (let t = hit!.age; t < reactionTime(hit!.reaction) + 0.5; t += STEP) {
    run(game, STEP)
    const points = pointsOf()
    for (const [i, p] of points.entries()) {
      expect(p.y).toBeLessThan(spot.y + 0.001 + spot.height * 0.02)
      expect(Math.hypot(p.x - previous[i].x, p.y - previous[i].y)).toBeLessThan(spot.height * 0.1)
    }
    previous = points
  }
}

const hitZone = (zone: Zone, side = 1, game = createGame(2)) => {
  shoot(game, pointOn(game, zone, side), FLIGHT_SECONDS + 0.05)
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
const wound = (zone: 'arm' | 'leg', side: number) => {
  const game = hitZone(zone, side)
  watchReaction(game)
  // Ohne Flucht, damit die Haltung nach der Verletzung geprüft werden kann
  game.person.flight = null
  run(game, 1)
  return game
}

const SIDES = [0, 1]

describe('Treffer', () => {
  it.each(['head', 'chest', 'belly'] as Zone[])('%s ist sofort tödlich', (zone) => {
    const game = hitZone(zone)
    watchReaction(game)
    expectLying(game)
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

  const second = (['arm', 'leg'] as const).flatMap((first) =>
    SIDES.flatMap((side) => ZONES.map((zone) => [first, side, zone] as const)),
  )
  it.each(second)('nach %s (Seite %i) ist %s tödlich', (first, side, zone) => {
    const game = hitZone(zone, 1, wound(first, side))
    watchReaction(game)
    expectLying(game)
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
    shoot(game, headOf(game), FLIGHT_SECONDS + 0.05)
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
  const fleeing = (zone: 'arm' | 'leg', side = 1, spot = SPOTS[1]) => {
    const game = createGame(2)
    game.person.spot = spot
    game.person.x = spot.x
    hitZone(zone, side, game)
    while (fleeSpeed(game.person) < spot.height * 0.3) run(game, STEP)
    return game
  }

  it('führt an jedem Platz zum Gebüsch, danach kommt jemand anderes', () => {
    for (const spot of SPOTS) {
      for (const zone of ['arm', 'leg'] as const) {
        const game = fleeing(zone, 1, spot)
        const events: GameEvent[] = []
        for (let t = 0; t < 25 && !events.includes('escape'); t += STEP) events.push(...run(game, STEP))
        expect(events).toContain('escape')
        expect(isCovered(poseOf(game.person, game.time).hip)).toBe(true)
        run(game, 3)
        expect(game.person.spot).not.toBe(spot)
        expect(game.person.wounds).toEqual([])
      }
    }
  })

  it('lässt genug Zeit für einen zweiten Schuss, mit verletztem Bein mehr', () => {
    const seconds = (zone: 'arm' | 'leg') => {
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
    for (const zone of ['arm', 'leg'] as const) {
      for (const side of SIDES) {
        const game = hitZone(zone, side)
        let previous = poseOf(game.person, game.time)
        while (game.escapedFor === null) {
          run(game, STEP)
          const pose = poseOf(game.person, game.time)
          const { height } = game.person.spot
          expect(Math.hypot(pose.head.x - previous.head.x, pose.head.y - previous.head.y)).toBeLessThan(height * 0.1)
          const lowest = Math.max(...pose.legs.flat().map((p) => p.y))
          expect(Math.abs(lowest - groundAt(game.person.spot, pose.hip.x))).toBeLessThan(height * 0.06)
          previous = pose
        }
      }
    }
  })

  it.each(['arm', 'leg'] as const)('trifft Fliehende (%s) nur mit Vorhalt', (zone) => {
    const lead = (game: Game) => fleeSpeed(game.person) * game.person.direction * FLIGHT_SECONDS
    const torso = (game: Game) => {
      const { neck, hip } = poseOf(game.person, game.time)
      return { x: (neck.x + hip.x) / 2, y: (neck.y + hip.y) / 2 }
    }
    const leading = fleeing(zone)
    run(leading, 1)
    const target = torso(leading)
    shoot(leading, { x: target.x + lead(leading), y: target.y }, FLIGHT_SECONDS + 0.05)
    expect(leading.person.hit?.lethal).toBe(true)
    watchReaction(leading)
    expectLying(leading)

    if (zone === 'leg') return
    const direct = fleeing(zone)
    run(direct, 1)
    shoot(direct, torso(direct), FLIGHT_SECONDS + 0.05)
    expect(direct.person.hit).toBeNull()
  })

  it('hinter dem Gebüsch ist die Person geschützt', () => {
    const game = createGame(2)
    game.person.x = game.person.spot.coverX
    expect(shoot(game, poseOf(game.person, game.time).hip)).toEqual(['shot', 'grass'])
    expect(game.person.wounds).toEqual([])
  })
})

describe('Zielfernrohr', () => {
  it('vergrössert und geht wieder zurück', () => {
    const game = createGame(1)
    run(game, 0.5, { toggleScope: true })
    expect(zoomOf(game)).toBeCloseTo(SCOPE_ZOOM)
    run(game, 0.5, { toggleScope: true })
    expect(zoomOf(game)).toBe(1)
  })
})

describe('Maus', () => {
  /** Wo der Lauf nach der Bewegung hinzeigt, ohne Schwanken. */
  const settle = (mouse: MouseAim, zoom: number, seconds = 1) => {
    let aim = SKY
    for (let t = 0; t < seconds; t += STEP) aim = mouse.read(0, zoom).aim
    return aim
  }

  it('bewegt den Lauf im Zielfernrohr um die Vergrösserung feiner', () => {
    for (const zoom of [1, SCOPE_ZOOM]) {
      const mouse = new MouseAim()
      const before = settle(mouse, zoom)
      mouse.move(90, 0)
      const after = settle(mouse, zoom)
      expect(after.x - before.x).toBeCloseTo(90 / zoom)
      expect(after.y).toBeCloseTo(before.y)
    }
  })

  it('schwankt nur mit Zielfernrohr', () => {
    const mouse = new MouseAim()
    const spread = (zoom: number) => {
      const xs = Array.from({ length: 1200 }, (_, i) => mouse.read(i * STEP, zoom).aim.x)
      return Math.max(...xs) - Math.min(...xs)
    }
    expect(spread(1)).toBe(0)
    expect(spread(SCOPE_ZOOM)).toBeGreaterThan(1)
  })

  it('meldet jeden Klick genau einmal', () => {
    const mouse = new MouseAim()
    mouse.pressTrigger()
    mouse.pressScope()
    expect(mouse.read(0, 1)).toMatchObject({ fire: true, toggleScope: true })
    expect(mouse.read(0, 1)).toMatchObject({ fire: false, toggleScope: false })
  })

  it('schwankt im Zielfernrohr höchstens um etwa einen Kopf', () => {
    const smallestHead = Math.min(...SPOTS.map((spot) => spot.height)) * 0.075
    for (let t = 0; t < 60; t += 0.05) {
      expect(Math.hypot(sway(t).x, sway(t).y)).toBeLessThan(smallestHead * 1.5)
    }
  })
})
