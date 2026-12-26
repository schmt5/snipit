import { describe, expect, it } from 'vitest'
import { createRandom } from '../random.ts'
import {
  angleBetween,
  directionOf,
  fromRotation,
  IDENTITY,
  multiply,
  OrientationFilter,
} from './orientation.ts'

const radians = (degrees: number) => (degrees * Math.PI) / 180
/** Hochkant vor sich gehalten, die Rückkamera schaut geradeaus. */
const UPRIGHT = fromRotation({ x: radians(90), y: 0, z: 0 })
/** Nach rechts schwenken heisst von oben gesehen im Uhrzeigersinn drehen. */
const right = (degrees: number) => fromRotation({ x: 0, y: 0, z: -radians(degrees) })
const up = (degrees: number) => fromRotation({ x: radians(degrees), y: 0, z: 0 })
/** Dreht das Handy um die Achse der Kamera, zum Beispiel von hochkant nach quer. */
const roll = (degrees: number) => fromRotation({ x: 0, y: 0, z: radians(degrees) })
const pose = (yaw: number) => multiply(right(yaw), UPRIGHT)

describe('directionOf', () => {
  it('misst Schwenken nach rechts und Neigen nach oben', () => {
    const direction = directionOf(multiply(multiply(right(20), up(10)), UPRIGHT))
    expect(direction.yaw).toBeCloseTo(20)
    expect(direction.pitch).toBeCloseTo(10)
  })

  it('ist quer und hochkant gleich', () => {
    const upright = multiply(multiply(right(20), up(10)), UPRIGHT)
    const direction = directionOf(multiply(upright, roll(90)))
    expect(direction.yaw).toBeCloseTo(20)
    expect(direction.pitch).toBeCloseTo(10)
  })
})

it('nimmt zwischen zwei Winkeln den kürzeren Weg', () => {
  expect(angleBetween(170, -170)).toBe(20)
  expect(angleBetween(-170, 170)).toBe(-20)
})

describe('OrientationFilter', () => {
  const HERTZ = 60
  /** Wie Chrome: Winkel auf 0.1 Grad gerundet. */
  const rounded = (degrees: number) => Math.round(degrees * 10) / 10

  function run(seconds: number, yawAt: (time: number) => number, bias = 0) {
    const filter = new OrientationFilter()
    const yaws: number[] = []
    for (let i = 1; i <= seconds * HERTZ; i++) {
      const time = i / HERTZ
      filter.correct(pose(rounded(yawAt(time))), time)
      const speed = (yawAt(time) - yawAt(time - 1 / HERTZ)) * HERTZ + bias
      // Hochkant zeigt die y-Achse des Geräts nach oben
      const turned = filter.turn({ x: 0, y: -radians(rounded(speed)), z: 0 }, time)
      if (turned) yaws.push(directionOf(turned).yaw)
    }
    return yaws
  }

  it('folgt einer langsamen Bewegung ohne die Stufen der gerundeten Lage', () => {
    const yaws = run(4, (time) => time * 0.6)
    const steps = yaws.slice(1).map((yaw, i) => yaw - yaws[i])
    expect(Math.max(...steps)).toBeLessThan(0.03)
    expect(yaws.at(-1)).toBeCloseTo(2.4, 0)
  })

  it('läuft bei einem Fehler des Gyroskops nicht davon', () => {
    const yaws = run(60, () => 0, 0.5)
    expect(Math.abs(yaws.at(-1)!)).toBeLessThan(0.6)
  })

  it('beginnt nach einer Lücke bei der gemeldeten Lage', () => {
    const filter = new OrientationFilter()
    filter.correct(IDENTITY, 0)
    expect(filter.turn({ x: 0, y: 0, z: 5 }, 3)).toBeNull()
    filter.correct(pose(30), 3.01)
    const turned = filter.turn({ x: 0, y: 0, z: 0 }, 3.02)
    expect(directionOf(turned!).yaw).toBeCloseTo(30)
  })

  it('bleibt bei zufälligem Rauschen in der Nähe der wahren Richtung', () => {
    const random = createRandom(7)
    const yaws = run(20, (time) => 5 * Math.sin(time) + (random() - 0.5) * 0.1)
    expect(yaws.at(-1)).toBeCloseTo(5 * Math.sin(20), 0)
  })
})
