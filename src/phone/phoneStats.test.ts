import { expect, it } from 'vitest'
import { PhoneStats } from './phoneStats.ts'

it('misst Datenrate, längste Lücke und Zittern', () => {
  const stats = new PhoneStats()
  for (let i = 0; i <= 60; i++) {
    const yaw = i % 2 ? 179.9 : -179.9
    const time = i * 20 + (i > 30 ? 80 : 0)
    stats.add({ type: 'aim', time, direction: { yaw, pitch: 3 } }, time)
  }
  expect(stats.rate()).toBeCloseTo(46, 0)
  expect(stats.longestGap()).toBe(100)
  expect(stats.jitter()).toBeCloseTo(0.1)
  expect(stats.isConnected(2000)).toBe(true)
  expect(stats.isConnected(2300)).toBe(false)
})

it('misst, wie oft die Kamera die Farbpunkte sieht und wie gut sie zum Gyroskop passt', () => {
  const stats = new PhoneStats()
  const corner = { x: 0, y: 0 }
  const corners = { pink: corner, green: corner, yellow: corner, blue: corner }
  for (let time = 0; time <= 1500; time += 50) {
    stats.add({ type: 'sight', time, corners }, time, time % 100 === 0 ? 3 : 4)
  }
  expect(stats.sightRate()).toBeCloseTo(20)
  expect(stats.miss()).toBeCloseTo(Math.sqrt(12.5), 0)
  expect(stats.isSighted(2000)).toBe(true)
  expect(stats.isSighted(2600)).toBe(false)
})
