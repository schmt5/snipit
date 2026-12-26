import { describe, expect, it } from 'vitest'
import { buildColorTable } from '../detection/color.ts'
import { BALL_IDS } from '../rig/balls.ts'
import { findMarkers } from './findMarkers.ts'
import { MARKER_COLORS } from './markers.ts'
import { sightingOf } from './sighting.ts'
import { directionTo, pointedAt, seeCorners, takePhoto, type View } from './testCamera.ts'

const table = buildColorTable(MARKER_COLORS)
const FRONT: View = { position: { x: 2, y: -60, z: 6 }, yaw: 0, pitch: -6 }

/** Blick aus dieser Position auf einen Punkt der Szene. */
const lookAt = (position: View['position'], x: number, y: number, roll = 0): View => ({
  position,
  ...directionTo(position, { x, y }),
  roll,
})

describe('findMarkers', () => {
  it.each<[string, View]>([
    ['gerade davor', FRONT],
    ['auf den linken Rand gezielt', lookAt({ x: 0, y: -60, z: 5 }, 200, 700)],
    ['schräg von der Seite', lookAt({ x: 30, y: -55, z: 10 }, 800, 450)],
    ['aus 1.2 m', lookAt({ x: -5, y: -120, z: 15 }, 900, 400)],
    ['leicht verkantet', lookAt({ x: 0, y: -65, z: 5 }, 700, 500, 14)],
  ])('findet alle vier Punkte: %s', (_, view) => {
    const { corners } = findMarkers(takePhoto(view), table)
    const expected = seeCorners(view)!
    for (const id of BALL_IDS) {
      expect(Math.abs(corners![id].x - expected[id].x) * 1280, id).toBeLessThan(0.6)
      expect(Math.abs(corners![id].y - expected[id].y) * 1280, id).toBeLessThan(0.6)
    }
  })

  it.each([0.2, 0.6, 2, 5])('kommt mit der Belichtung %s zurecht', (exposure) => {
    expect(findMarkers(takePhoto(FRONT, { exposure }), table).corners).not.toBeNull()
  })

  it.each<[string, [number, number, number]]>([
    ['zu warmem', [1.3, 1, 0.7]],
    ['zu kaltem', [0.75, 1, 1.3]],
  ])('kommt mit %s Weissabgleich zurecht', (_, balance) => {
    expect(findMarkers(takePhoto(FRONT, { balance }), table).corners).not.toBeNull()
  })

  // Der pinke Punkt verlässt links das Bild. In der Nähe ist etwas anderes Pinkes
  it.each([17.85, 17.95, 18.4, 20])('hält nichts anderes für den fehlenden Punkt: %s Grad', (yaw) => {
    const view = { ...FRONT, yaw }
    const { corners } = findMarkers(takePhoto(view), table)
    if (corners === null) return
    // Angeschnitten darf er noch zählen, wenn das Ergebnis stimmt
    const { point } = sightingOf(corners)
    const { x, y } = pointedAt(view)
    expect(Math.hypot(point.x - x, point.y - y)).toBeLessThan(6)
  })

  it('meldet, welche Punkte noch im Bild sind, aber keinen Bildschirm', () => {
    const { found, corners } = findMarkers(takePhoto(lookAt(FRONT.position, -500, 450)), table)
    expect(corners).toBeNull()
    expect(found).toMatchObject({ pink: true, blue: true, green: false, yellow: false })
  })
})

describe('sightingOf', () => {
  it.each<[string, View]>([
    ['gerade davor', FRONT],
    ['schräg von der Seite', lookAt({ x: 35, y: -50, z: 12 }, 500, 700)],
    ['verkantet', lookAt({ x: -10, y: -70, z: 0 }, 1200, 300, 25)],
  ])('trifft den Punkt, auf den die Kamera zeigt: %s', (_, view) => {
    const { point } = sightingOf(seeCorners(view)!)
    const { x, y } = pointedAt(view)
    expect(point.x).toBeCloseTo(x, 6)
    expect(point.y).toBeCloseTo(y, 6)
  })

  it('misst den Abstand über die Grösse des Bildschirms im Bild', () => {
    const scaleFrom = (distance: number) =>
      sightingOf(seeCorners(lookAt({ x: 0, y: -distance, z: 0 }, 800, 450))!).scale
    expect(scaleFrom(120) / scaleFrom(60)).toBeCloseTo(2, 1)
  })
})
