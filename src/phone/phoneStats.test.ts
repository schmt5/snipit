import { expect, it } from 'vitest'
import { PhoneStats } from './phoneStats.ts'

it('misst Datenrate, längste Lücke und Zittern', () => {
  const stats = new PhoneStats()
  for (let i = 0; i <= 60; i++) {
    const yaw = i % 2 ? 179.9 : -179.9
    stats.add({ type: 'aim', direction: { yaw, pitch: 3 } }, i * 20 + (i > 30 ? 80 : 0))
  }
  expect(stats.rate()).toBeCloseTo(46, 0)
  expect(stats.longestGap()).toBe(100)
  expect(stats.jitter()).toBeCloseTo(0.1)
  expect(stats.isConnected(2000)).toBe(true)
  expect(stats.isConnected(2300)).toBe(false)
})

it('merkt sich bei jedem Zentrieren die Drift seit dem letzten Mal', () => {
  const stats = new PhoneStats()
  stats.add({ type: 'center', direction: { yaw: 179, pitch: 1 } }, 0)
  expect(stats.drifts).toEqual([])
  stats.add({ type: 'center', direction: { yaw: -178, pitch: 0.5 } }, 90_000)
  expect(stats.drifts).toEqual([{ yaw: 3, pitch: -0.5, seconds: 90 }])
})
