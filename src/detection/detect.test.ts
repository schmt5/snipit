import { describe, expect, it } from 'vitest'
import { BALL_IDS } from '../rig/balls.ts'
import { projectRig, type RigPose } from '../rig/geometry.ts'
import { buildColorTable, DEFAULT_COLORS } from './color.ts'
import { detectBalls } from './detect.ts'
import { TEST_COLORS, TestScene } from './testScene.ts'

const table = buildColorTable(DEFAULT_COLORS)
const pose = (yaw: number, pitch: number, z = 80): RigPose => ({
  position: { x: 3, y: 4, z },
  yaw,
  pitch,
})

describe('detectBalls', () => {
  it.each([
    ['gerade, 60 cm', pose(0, 0, 60)],
    ['gerade, 120 cm', pose(0, 0, 120)],
    ['geschwenkt', pose(8, -5)],
    ['anders geschwenkt', pose(-10, 7)],
  ])('findet alle Kugeln trotz Rauschen auf 0.5 Pixel genau: %s', (_, rigPose) => {
    const expected = projectRig(rigPose, 1280, 720)
    const found = detectBalls(new TestScene().balls(expected).noise(20).image, table)
    for (const id of BALL_IDS) {
      const ball = found[id]
      expect(ball, id).not.toBeNull()
      expect(Math.hypot(ball!.x - expected[id].x, ball!.y - expected[id].y), id).toBeLessThan(0.5)
      expect(Math.abs(ball!.diameter - expected[id].diameter), id).toBeLessThan(2)
    }
  })

  it('meldet eine fehlende Kugel als null', () => {
    const image = new TestScene().circle(300, 300, 50, TEST_COLORS.pink).image
    const found = detectBalls(image, table)
    expect(found.pink).not.toBeNull()
    expect(found.green).toBeNull()
    expect(found.yellow).toBeNull()
    expect(found.blue).toBeNull()
  })

  it('ignoriert grosse Flächen und schmale Streifen in Kugelfarbe', () => {
    const scene = new TestScene()
      .rect(700, 200, 400, 500, TEST_COLORS.blue)
      .rect(100, 600, 150, 12, TEST_COLORS.blue)
      .circle(400, 300, 45, TEST_COLORS.blue)
    const { blue } = detectBalls(scene.image, table)
    expect(blue!.x).toBeCloseTo(400, 0)
    expect(blue!.y).toBeCloseTo(300, 0)
  })

  it('lässt sich von einem Glanzlicht nicht verschieben', () => {
    const scene = new TestScene()
      .circle(400, 300, 50, TEST_COLORS.green)
      .circle(406, 290, 12, [255, 255, 255])
    const { green } = detectBalls(scene.image, table)
    expect(Math.hypot(green!.x - 400, green!.y - 300)).toBeLessThan(0.5)
  })
})
