import { expect, it } from 'vitest'
import { createRandom } from '../random.ts'
import { Estimate } from './estimate.ts'

it('trennt Werte, die in jeder Messung vermischt sind', () => {
  const random = createRandom(1)
  const estimate = new Estimate([
    { value: 0, deviation: 10 },
    { value: 0, deviation: 10 },
  ])
  for (let i = 0; i < 300; i++) {
    const weights = [random() * 2 - 1, random() * 2 - 1]
    const noise = (random() - 0.5) * 0.4
    estimate.observe(weights, 3 * weights[0] - 2 * weights[1] + noise, 0.12)
  }
  expect(estimate.values[0]).toBeCloseTo(3, 1)
  expect(estimate.values[1]).toBeCloseTo(-2, 1)
})

it('verändert vor allem den Wert, der noch unsicher ist', () => {
  const estimate = new Estimate([
    { value: 1, deviation: 0.1 },
    { value: 1, deviation: 10 },
  ])
  estimate.observe([1, 1], 8, 0.1)
  expect(estimate.values[0]).toBeCloseTo(1, 1)
  expect(estimate.values[1]).toBeCloseTo(7, 1)

  // Hat sich der erste Wert verändert, passt sich nur dieser an
  estimate.reset(0)
  estimate.loosen(0, 100)
  estimate.observe([1, 0], 5, 0.1)
  expect(estimate.values[0]).toBeCloseTo(5, 1)
  expect(estimate.values[1]).toBeCloseTo(7, 1)
})

it('hält Grenzen ein und erklärt den Rest mit den anderen Werten', () => {
  const estimate = new Estimate([
    { value: 1, deviation: 1, min: 0.5 },
    { value: 0, deviation: 1 },
  ])
  estimate.observe([1, 1], -4, 0.01)
  expect(estimate.values[0]).toBe(0.5)
  expect(estimate.values[1]).toBeCloseTo(-4.5, 1)
})

it('wandert ohne neue Messungen zum Anfangswert zurück', () => {
  const estimate = new Estimate([{ value: 1, deviation: 0.2 }])
  estimate.observe([1], 3, 0.001)
  expect(estimate.values[0]).toBeCloseTo(3, 1)
  for (let i = 0; i < 100; i++) estimate.forget(0, 0.1)
  expect(estimate.values[0]).toBeCloseTo(1, 3)

  // Und ist wieder so unsicher wie zu Beginn, nicht mehr
  estimate.observe([1], 2, 0.2)
  expect(estimate.values[0]).toBeCloseTo(1.5, 2)
})
