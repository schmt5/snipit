import { expect, it } from 'vitest'
import { ExposureSearch } from './exposure.ts'

/** Stufen, die in dieser Zeit eingestellt werden, wenn die Farbpunkte nur bei `visible` zu sehen sind. */
function run(search: ExposureSearch, from: number, seconds: number, visible: (step: number) => boolean) {
  const steps: number[] = []
  let current = 0
  for (let time = from; time < from + seconds * 1000; time += 50) {
    const next = search.next(time, visible(current))
    if (next !== null) steps.push((current = next))
  }
  return steps
}

it('probiert dunklere Bilder, bis die Farbpunkte zu sehen sind, und bleibt dann dabei', () => {
  expect(run(new ExposureSearch(), 0, 20, (step) => step === -2)).toEqual([-1, -2])
})

it('sucht weiter, solange nichts zu sehen ist', () => {
  expect(run(new ExposureSearch(), 0, 5, () => false)).toEqual([-1, -2, -3, 0, -1, -2])
})

it('verstellt nichts, wenn die Farbpunkte nur kurz fehlen', () => {
  const search = new ExposureSearch()
  run(search, 0, 5, () => true)
  expect(run(search, 5000, 2, () => false)).toEqual([])
  expect(run(search, 7000, 1, () => true)).toEqual([])
})
