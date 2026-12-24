import { describe, expect, it } from 'vitest'
import { jitter, TimeWindow } from './stats.ts'

describe('TimeWindow', () => {
  it('berechnet die Bildrate über das Zeitfenster', () => {
    const frames = new TimeWindow<null>(1000)
    for (let i = 0; i < 100; i++) frames.add(i * 40, null)
    expect(frames.entries).toHaveLength(26)
    expect(frames.rate()).toBeCloseTo(25)
  })

  it('beginnt neu, wenn die Zeit zurückspringt', () => {
    const frames = new TimeWindow<null>(1000)
    frames.add(5000, null)
    frames.add(10, null)
    expect(frames.entries).toHaveLength(1)
    expect(frames.rate()).toBeNull()
  })
})

describe('jitter', () => {
  const ball = (x: number) => ({ x, y: 50, diameter: 40 })

  it('ist 0, wenn die Kugel stillsteht', () => {
    expect(jitter(Array.from({ length: 10 }, () => ball(100)))).toBe(0)
  })

  it('misst die Abweichung und übergeht Bilder ohne Kugel', () => {
    const balls = Array.from({ length: 20 }, (_, i) => ball(i % 2 ? 99 : 101))
    expect(jitter([null, ...balls])).toBeCloseTo(1)
  })

  it('braucht genügend Werte', () => {
    expect(jitter([ball(1), ball(2)])).toBeNull()
  })
})
