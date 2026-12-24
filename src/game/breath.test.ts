import { describe, expect, it } from 'vitest'
import { createBreath, HOLD_SECONDS, RECOVER_SECONDS, updateBreath, type Breath } from './breath.ts'

const STEP = 1 / 120

function run(breath: Breath, seconds: number, pressed: boolean, possible = true) {
  const events = []
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    events.push(...updateBreath(breath, pressed, possible, STEP))
  }
  return events
}

describe('Atem anhalten', () => {
  it('beruhigt den Lauf nach kurzer Zeit fast ganz', () => {
    const breath = createBreath()
    run(breath, 0.6, true)
    expect(breath.sway).toBeLessThan(0.12)
  })

  it('geht nur durch das Zielfernrohr und endet, wenn man es absetzt', () => {
    const breath = createBreath()
    expect(run(breath, 1, true, false)).toEqual([])
    expect(run(breath, 0.1, true)).toEqual(['inhale'])
    expect(run(breath, 0.1, true, false)).toEqual(['exhale'])
  })

  it('reicht nur für eine begrenzte Zeit, danach schwankt der Lauf stärker', () => {
    const breath = createBreath()
    expect(run(breath, HOLD_SECONDS - 0.1, true)).not.toContain('gasp')
    expect(run(breath, 1, true)).toContain('gasp')
    expect(breath.holding).toBe(false)
    expect(breath.sway).toBeGreaterThan(1.8)
  })

  it('beginnt erst mit neuem Tastendruck und genug Luft wieder', () => {
    const breath = createBreath()
    run(breath, HOLD_SECONDS + 3, true)
    expect(breath.holding).toBe(false)
    run(breath, STEP, false)
    expect(run(breath, STEP, true)).toEqual(['inhale'])

    while (breath.holding) run(breath, STEP, true)
    run(breath, 0.5, false)
    expect(run(breath, 0.1, true)).toEqual([])
  })

  it('erholt sich vollständig', () => {
    const breath = createBreath()
    run(breath, HOLD_SECONDS + 0.1, true)
    run(breath, RECOVER_SECONDS + 2, false)
    expect(breath.left).toBe(1)
    expect(breath.sway).toBeCloseTo(1, 1)
  })

  it('lässt das Herz gegen Ende schneller schlagen', () => {
    const breath = createBreath()
    const beats: number[] = []
    for (let t = 0; t < HOLD_SECONDS; t += STEP) {
      if (run(breath, STEP, true).includes('heartbeat')) beats.push(t)
    }
    const pauses = beats.slice(1).map((t, i) => t - beats[i])
    expect(pauses.length).toBeGreaterThan(3)
    expect(pauses.at(-1)).toBeLessThan(pauses[0] * 0.8)
  })
})
