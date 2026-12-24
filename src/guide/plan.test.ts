import { describe, expect, it } from 'vitest'
import * as plan from './plan.ts'

describe('Bauplan', () => {
  it('entspricht den Zielmassen des Konzepts', () => {
    const [front1, front2, front3, ...struts] = plan.PAIRS.map(plan.ballDistance)
    for (const side of [front1, front2, front3]) expect(side).toBeCloseTo(140, 0)
    for (const strut of struts) expect(strut).toBeCloseTo(170, -1)
    expect(plan.FRONT_BALL_X - plan.REAR_BALL_X).toBe(150)
  })

  it('passt aus je einem Meter Latte und Rundstab, mit Reserve für die Schnitte', () => {
    expect(plan.LATH.length + plan.GRIP.length + plan.BUTT.length).toBeLessThan(950)
    expect(3 * plan.FRONT_DOWEL + plan.REAR_DOWEL).toBeLessThan(950)
  })

  it('lässt Kugel 4 Abstand zur Platte', () => {
    expect(plan.REAR_BALL_OFFSET - plan.BALL / 2).toBeGreaterThanOrEqual(10)
  })

  it('passt als Schablone auf A4 quer mit 10 mm Rand', () => {
    expect(plan.PLATE.width).toBeLessThan(277)
    expect(plan.PLATE.height).toBeLessThan(190)
  })

  it('hält alle Löcher mindestens 14 mm vom Plattenrand entfernt', () => {
    const { outline } = plan.PLATE
    for (const { x, y } of Object.values(plan.HOLES)) {
      outline.forEach(([x1, y1], i) => {
        const [x2, y2] = outline[(i + 1) % outline.length]
        const t = ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / ((x2 - x1) ** 2 + (y2 - y1) ** 2)
        const u = Math.min(1, Math.max(0, t))
        const distance = Math.hypot(x - x1 - u * (x2 - x1), y - y1 - u * (y2 - y1))
        expect(distance).toBeGreaterThanOrEqual(14)
      })
    }
  })
})
