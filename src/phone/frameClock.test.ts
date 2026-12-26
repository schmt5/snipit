import { expect, it } from 'vitest'
import { createRandom } from '../random.ts'
import { FrameClock } from './frameClock.ts'

const FRAME = 1000 / 30

/** Fehler der geschätzten Zeiten. Die Uhr der Kamera geht um `ahead` vor, Bilder brauchen 60 bis 120 ms. */
function errors(clock: FrameClock, from: number, ahead: number): number[] {
  const random = createRandom(from + 1)
  return Array.from({ length: 90 }, (_, i) => {
    const captured = from + i * FRAME
    return clock.capturedAt(captured + ahead, captured + 60 + random() * 60) - captured
  })
}

it('findet heraus, wann ein Bild aufgenommen wurde, auch wenn es verspätet ankommt', () => {
  const settled = errors(new FrameClock(), 0, 5_000_000).slice(30)
  expect(Math.max(...settled.map(Math.abs))).toBeLessThan(6)
})

it('kommt damit zurecht, wenn die Kamera neu startet und ihre Uhr springt', () => {
  const clock = new FrameClock()
  errors(clock, 0, 5_000_000)
  const settled = errors(clock, 4000, -80_000).slice(30)
  expect(Math.max(...settled.map(Math.abs))).toBeLessThan(6)
})
