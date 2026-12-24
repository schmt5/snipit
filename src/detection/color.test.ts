import { describe, expect, it } from 'vitest'
import { BALL_IDS } from '../rig/balls.ts'
import { buildColorTable, DEFAULT_COLORS, hueDistance, lookUp, rgbToHsv, sampleColor } from './color.ts'
import { detectBalls } from './detect.ts'
import { TEST_COLORS, TestScene } from './testScene.ts'

describe('Farben', () => {
  it('misst den Abstand von Farbtönen über 0 Grad hinweg', () => {
    expect(hueDistance(350, 10)).toBe(20)
  })

  it('ordnet jede Kugelfarbe der richtigen Kugel zu', () => {
    const table = buildColorTable(DEFAULT_COLORS)
    BALL_IDS.forEach((id, index) => {
      expect(lookUp(table, ...TEST_COLORS[id]), id).toBe(index + 1)
    })
  })

  it.each([
    [[224, 172, 140]],
    [[141, 85, 56]],
    [[255, 205, 170]],
  ] as [[number, number, number]][])('hält Hautton %j für keine Kugel', (rgb) => {
    expect(lookUp(buildColorTable(DEFAULT_COLORS), ...rgb)).toBe(0)
  })

  it('findet eine Kugel anhand der angeklickten Farbe', () => {
    // Türkis liegt ausserhalb der Startwerte.
    const image = new TestScene().circle(500, 300, 50, [30, 180, 190]).noise(20).image
    expect(detectBalls(image, buildColorTable(DEFAULT_COLORS)).green).toBeNull()

    const green = sampleColor(image, 500, 300)
    expect(green).not.toBeNull()
    expect(hueDistance(green!.hue, rgbToHsv(30, 180, 190).h)).toBeLessThan(5)
    const found = detectBalls(image, buildColorTable({ ...DEFAULT_COLORS, green: green! }))
    expect(found.green!.x).toBeCloseTo(500, 0)
  })

  it('lehnt graue Stellen ab', () => {
    expect(sampleColor(new TestScene().image, 100, 100)).toBeNull()
  })
})
