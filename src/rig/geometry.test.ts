import { describe, expect, it } from 'vitest'
import { projectRig, type RigPose } from './geometry.ts'

const pose = (yaw: number): RigPose => ({ position: { x: 0, y: 0, z: 80 }, yaw, pitch: 0 })

describe('projectRig', () => {
  it('zeigt die hintere Kugel genau in der Mitte, wenn die Attrappe zur Kamera zeigt', () => {
    const { blue } = projectRig(pose(0), 1280, 720)
    expect(blue.x).toBeCloseTo(640)
    expect(blue.y).toBeCloseTo(360)
  })

  it('verschiebt die hintere Kugel bei 5° Schwenk um rund 15 Pixel, das Dreieck kaum', () => {
    const straight = projectRig(pose(0), 1280, 720)
    const turned = projectRig(pose(5), 1280, 720)
    expect(turned.blue.x - straight.blue.x).toBeGreaterThan(14.5)
    expect(turned.blue.x - straight.blue.x).toBeLessThan(16)
    const width = (p: typeof straight) => p.green.x - p.pink.x
    expect(Math.abs(width(turned) - width(straight))).toBeLessThan(1)
  })
})
