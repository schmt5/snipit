import { describe, expect, it } from 'vitest'
import { STEP } from '../game/game.ts'
import { AIM_AREA, WORLD, type Point } from '../game/terrain.ts'
import type { Vec3 } from '../rig/geometry.ts'
import type { Direction } from './orientation.ts'
import { PhoneAim } from './phoneAim.ts'
import { directionTo, pointedAt, seeCorners } from './testCamera.ts'

const CENTER = { x: WORLD.width / 2, y: WORLD.height / 2 }
/** 1 cm auf dem Bildschirm. */
const CM = WORLD.width / 30

function settle(aim: PhoneAim, raise = 0, steps = 240) {
  let input = aim.read(0, raise)
  for (let i = 1; i < steps; i++) input = aim.read(0, raise)
  return input.pointer
}

let clock = 0
/** Nachricht des Gyroskops, 20 ms nach der letzten. */
const aimed = (direction: Direction) => ({ type: 'aim', time: (clock += 20), direction }) as const

function centered(yaw = 0, pitch = 0) {
  const aim = new PhoneAim()
  aim.receive(aimed({ yaw, pitch }))
  aim.receive({ type: 'center', direction: { yaw, pitch } })
  return aim
}

describe('PhoneAim ohne Farbpunkte', () => {
  it('zielt nach dem Zentrieren auf die Mitte, egal wohin das Handy zeigt', () => {
    expect(settle(centered(173, -12))).toEqual(CENTER)
  })

  it('zeigt dorthin, wo die Verlängerung des Handys den Bildschirm trifft', () => {
    const aim = centered(175, 5)
    // 60 cm Abstand: 10 Grad sind 10.6 cm, auch über den Sprung von 180 auf -180 Grad
    aim.receive(aimed({ yaw: -175, pitch: 5 }))
    expect(settle(aim).x).toBeCloseTo(CENTER.x + 60 * Math.tan(Math.PI / 18) * CM, 0)

    aim.receive(aimed({ yaw: 175, pitch: 10 }))
    const { x, y } = settle(aim)
    expect(x).toBeCloseTo(CENTER.x, 0)
    expect(y).toBeCloseTo(CENTER.y - 60 * Math.tan(Math.PI / 36) * CM, 0)
  })

  it('trifft auch dann, wenn die Szene nur einen Teil des Bildschirms füllt', () => {
    const aim = centered()
    aim.sceneWidthCm = 15
    aim.receive(aimed({ yaw: 5, pitch: 0 }))
    expect(settle(aim).x).toBeCloseTo(CENTER.x + 60 * Math.tan(Math.PI / 36) * CM * 2, 0)
  })

  it('bleibt im Zielbereich', () => {
    const aim = centered()
    aim.receive(aimed({ yaw: 120, pitch: -89 }))
    expect(settle(aim)).toEqual({ x: AIM_AREA.right, y: AIM_AREA.bottom })
  })

  it('folgt dem Handy im Anschlag genau so weit wie an der Hüfte', () => {
    const aim = centered()
    settle(aim, 1)
    aim.receive(aimed({ yaw: 4, pitch: 0 }))
    const full = 60 * Math.tan((4 * Math.PI) / 180) * CM
    expect(settle(aim, 1).x).toBeCloseTo(CENTER.x + full, 0)
    expect(settle(aim, 0).x).toBeCloseTo(CENTER.x + full, 0)
  })

  it('schiesst in die Richtung von vor dem Tippen', () => {
    const aim = centered()
    aim.receive(aimed({ yaw: 2, pitch: -3 }))
    settle(aim)
    aim.receive({ type: 'fire', direction: { yaw: 0, pitch: 0 } })
    const shot = aim.read(0, 0)
    expect(shot.fire).toBe(true)
    expect(shot.pointer.x).toBeCloseTo(CENTER.x)
    expect(shot.pointer.y).toBeCloseTo(CENTER.y)
    expect(aim.read(0, 0).fire).toBe(false)
  })
})

describe('Ducken', () => {
  it('gilt vom Drücken bis zum Loslassen der Taste', () => {
    const aim = new PhoneAim()
    expect(aim.read(0, 0).duck).toBe(false)
    aim.receive({ type: 'duck', down: true })
    expect([aim.read(0, 0).duck, aim.read(0, 0).duck]).toEqual([true, true])
    aim.receive({ type: 'duck', down: false })
    expect(aim.read(0, 0).duck).toBe(false)
  })
})

/** Hält ein Handy vor den Laptop. Gyroskop mit 60 und Kamera mit 30 Messungen pro Sekunde. */
class Hand {
  readonly aim: PhoneAim
  /** Der Nullpunkt des Gyroskops hat nichts mit der Richtung des Bildschirms zu tun. */
  heading = 140
  /** So lange dauert es von der Aufnahme eines Kamerabilds, bis der Laptop das Ergebnis hat. */
  delay = 0.1
  position: Vec3 = { x: 4, y: -75, z: 8 }
  target: Point = { ...CENTER }
  /** Gewehr an der Hüfte (0) oder im Anschlag (1). */
  raise = 0
  /** Das Gyroskop läuft davon, in Grad pro Sekunde. */
  drift = 0
  camera = true
  /** Sekunden, um die das stabilisierte Kamerabild der Bewegung nachhinkt. */
  stabilizer = 0
  private step = 0
  private seen: Direction | null = null
  private readonly arriving: { step: number; send: () => void }[] = []

  constructor(aim = new PhoneAim()) {
    this.aim = aim
  }

  /** Fährt in `seconds` gleichmässig zum neuen Ziel und an den neuen Ort. Gibt den Zielpunkt am Ende zurück. */
  move(seconds: number, target = this.target, position = this.position): Point {
    const from = { target: this.target, position: this.position }
    const steps = Math.round(seconds / STEP)
    let aim = CENTER
    for (let i = 1; i <= steps; i++) {
      // Sanft anfahren und bremsen, wie eine Hand
      const share = (1 - Math.cos((Math.PI * i) / steps)) / 2
      const mix = (a: number, b: number) => a + (b - a) * share
      this.target = { x: mix(from.target.x, target.x), y: mix(from.target.y, target.y) }
      this.position = {
        x: mix(from.position.x, position.x),
        y: mix(from.position.y, position.y),
        z: mix(from.position.z, position.z),
      }
      aim = this.tick()
    }
    return aim
  }

  /** Abweichung des Fadenkreuzes vom Punkt, auf den das Handy zeigt. */
  error(aim: Point): number {
    return Math.hypot(aim.x - this.target.x, aim.y - this.target.y)
  }

  direction(): Direction {
    const { yaw, pitch } = directionTo(this.position, this.target)
    return { yaw: yaw + this.heading + this.drift * this.step * STEP, pitch }
  }

  private tick(): Point {
    const time = ++this.step * STEP * 1000
    const real = directionTo(this.position, this.target)
    const share = this.stabilizer > 0 ? 1 - Math.exp(-STEP / this.stabilizer) : 1
    this.seen ??= real
    this.seen = {
      yaw: this.seen.yaw + (real.yaw - this.seen.yaw) * share,
      pitch: this.seen.pitch + (real.pitch - this.seen.pitch) * share,
    }
    if (this.step % 2 === 0) {
      this.aim.receive({ type: 'aim', time, direction: this.direction() })
    }
    const corners = this.camera && this.step % 4 === 0 && seeCorners({ position: this.position, ...this.seen })
    if (corners) {
      this.arriving.push({
        step: this.step + this.delay / STEP,
        send: () => this.aim.receive({ type: 'sight', time, corners }),
      })
    }
    while (this.arriving.length > 0 && this.arriving[0].step <= this.step) this.arriving.shift()!.send()
    return this.aim.read(0, this.raise).pointer
  }
}

const LEFT = { x: 420, y: 620 }
const RIGHT = { x: 1180, y: 330 }

describe('PhoneAim mit Farbpunkten', () => {
  it('zeigt ohne Zentrieren und aus jedem Abstand dorthin, wohin das Handy zeigt', () => {
    for (const distance of [55, 75, 110]) {
      const hand = new Hand()
      hand.position = { x: -8, y: -distance, z: 12 }
      hand.target = LEFT
      expect(hand.error(hand.move(1)), `${distance} cm`).toBeLessThan(3)
      expect(pointedAt({ position: hand.position, ...directionTo(hand.position, LEFT) }).x).toBeCloseTo(LEFT.x)
    }
  })

  it('gleicht aus, dass das Gyroskop davonläuft', () => {
    const drifting = (camera: boolean) => {
      const hand = new Hand()
      hand.drift = 0.1
      hand.move(1)
      hand.camera = camera
      return hand.error(hand.move(20))
    }
    expect(drifting(true)).toBeLessThan(4)
    expect(drifting(false)).toBeGreaterThan(100)
  })

  it('merkt, wenn sich die Hand zur Seite oder nach vorne verschiebt', () => {
    const hand = new Hand()
    hand.move(1, RIGHT)
    // Zeigt immer auf denselben Punkt, dreht sich dabei aber um mehrere Grad
    hand.move(0.7, RIGHT, { x: -2, y: -70, z: 6 })
    expect(hand.error(hand.move(1))).toBeLessThan(6)

    // Auch eine grosse Verschiebung verdirbt den nächsten Schwenk nicht
    hand.move(1, RIGHT, { x: -16, y: -60, z: 2 })
    hand.move(1)
    hand.move(0.5, LEFT)
    expect(hand.error(hand.move(0.2))).toBeLessThan(60)
  })

  it('schwimmt nach einem Schwenk nicht mehr, sobald es das Nachhinken der Kamera kennt', () => {
    const hand = new Hand()
    hand.stabilizer = 0.4
    /** Grösste Abweichung in der ersten Sekunde nach einem Schwenk. */
    const swing = (target: Point) => {
      hand.move(0.5, target)
      // Die Glättung des Fadenkreuzes selbst ist nach 0.1 s fertig
      hand.move(0.1)
      return Math.max(...Array.from({ length: 30 }, () => hand.error(hand.move(4 * STEP))))
    }
    const first = swing(RIGHT)
    for (let i = 0; i < 6; i++) swing(i % 2 === 0 ? LEFT : RIGHT)
    const later = swing(LEFT)
    expect(first).toBeGreaterThan(80)
    expect(later).toBeLessThan(first / 3)
  })

  it('findet auch im Anschlag zurück, wenn sich die Hand verschiebt', () => {
    const hand = new Hand()
    hand.raise = 1
    hand.move(1, RIGHT)
    // Gleiche Richtung von einem Ort 3 cm daneben: Das Handy zeigt 3 cm weiter rechts
    const { x, y, z } = hand.position
    hand.move(0.5, { x: RIGHT.x + 3 * CM, y: RIGHT.y }, { x: x + 3, y, z })
    expect(hand.error(hand.move(3))).toBeLessThan(6)
  })

  it('beginnt neu, wenn die Seite auf dem Handy neu geladen wurde', () => {
    const old = new Hand()
    old.move(3, RIGHT)
    // Uhr und Nullpunkt des Gyroskops sind danach andere
    const hand = new Hand(old.aim)
    hand.heading = -60
    hand.move(1, LEFT)
    expect(hand.error(hand.move(1))).toBeLessThan(6)

    const blind = new Hand(old.aim)
    blind.camera = false
    blind.move(0.2, LEFT)
    blind.aim.receive({ type: 'center', direction: blind.direction() })
    expect(blind.move(0.5).x).toBeCloseTo(CENTER.x, 0)
  })

  it('findet zurück, wenn das Gyroskop seinen Nullpunkt verliert', () => {
    const hand = new Hand()
    hand.move(3, RIGHT)
    hand.heading += 60
    hand.move(0.6, LEFT)
    expect(hand.error(hand.move(1))).toBeLessThan(6)
  })

  it('bleibt genau, auch wenn sich viel Drift angesammelt hat', () => {
    const hand = new Hand()
    hand.drift = 0.8
    for (let i = 0; i < 30; i++) hand.move(1.25, i % 2 ? LEFT : RIGHT)
    hand.move(1.25)
    // Gleich nach einem schnellen Schwenk zählt vor allem die gelernte Umrechnung
    expect(hand.error(hand.move(0.5, RIGHT))).toBeLessThan(40)
  })

  it('verwendet auch Bilder, die spät ankommen', () => {
    const hand = new Hand()
    hand.delay = 0.9
    hand.move(1.5, LEFT)
    expect(hand.error(hand.move(2))).toBeLessThan(6)
  })

  it('zentriert nur, solange keine Farbpunkte zu sehen sind', () => {
    const hand = new Hand()
    hand.move(1, LEFT)
    hand.aim.receive({ type: 'center', direction: hand.direction() })
    expect(hand.error(hand.move(1))).toBeLessThan(6)

    hand.camera = false
    hand.move(2.5)
    hand.aim.receive({ type: 'center', direction: hand.direction() })
    const { x, y } = hand.move(0.5)
    expect(x).toBeCloseTo(CENTER.x, 0)
    expect(y).toBeCloseTo(CENTER.y, 0)
  })
})
