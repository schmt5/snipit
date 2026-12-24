import { describe, expect, it } from 'vitest'
import { SCOPE_ZOOM } from '../game/game.ts'
import { AIM_AREA, WORLD } from '../game/terrain.ts'
import { PhoneAim } from './phoneAim.ts'

const CENTER = { x: WORLD.width / 2, y: WORLD.height / 2 }
/** 1 cm auf dem Bildschirm. */
const CM = WORLD.width / 30

function settle(aim: PhoneAim, zoom = 1, steps = 240) {
  let input = aim.read(0, zoom)
  for (let i = 1; i < steps; i++) input = aim.read(0, zoom)
  return input.aim
}

function centered(yaw = 0, pitch = 0) {
  const aim = new PhoneAim()
  aim.receive({ type: 'aim', direction: { yaw, pitch } })
  aim.receive({ type: 'center', direction: { yaw, pitch } })
  return aim
}

describe('PhoneAim', () => {
  it('zielt nach dem Zentrieren auf die Mitte, egal wohin das Handy zeigt', () => {
    expect(settle(centered(173, -12))).toEqual(CENTER)
  })

  it('zeigt dorthin, wo die Verlängerung des Handys den Bildschirm trifft', () => {
    const aim = centered(175, 5)
    // 60 cm Abstand: 10 Grad sind 10.6 cm, auch über den Sprung von 180 auf -180 Grad
    aim.receive({ type: 'aim', direction: { yaw: -175, pitch: 5 } })
    expect(settle(aim).x).toBeCloseTo(CENTER.x + 60 * Math.tan(Math.PI / 18) * CM, 0)

    aim.receive({ type: 'aim', direction: { yaw: 175, pitch: 10 } })
    const { x, y } = settle(aim)
    expect(x).toBeCloseTo(CENTER.x, 0)
    expect(y).toBeCloseTo(CENTER.y - 60 * Math.tan(Math.PI / 36) * CM, 0)
  })

  it('trifft auch dann, wenn die Szene nur einen Teil des Bildschirms füllt', () => {
    const aim = centered()
    aim.sceneWidthCm = 15
    aim.receive({ type: 'aim', direction: { yaw: 5, pitch: 0 } })
    expect(settle(aim).x).toBeCloseTo(CENTER.x + 60 * Math.tan(Math.PI / 36) * CM * 2, 0)
  })

  it('bleibt im Zielbereich', () => {
    const aim = centered()
    aim.receive({ type: 'aim', direction: { yaw: 120, pitch: -89 } })
    expect(settle(aim)).toEqual({ x: AIM_AREA.right, y: AIM_AREA.bottom })
  })

  it('dämpft im Zielfernrohr und kehrt danach zur Richtung des Handys zurück', () => {
    const aim = centered()
    settle(aim)
    settle(aim, SCOPE_ZOOM)
    aim.receive({ type: 'aim', direction: { yaw: 4, pitch: 0 } })
    const full = 60 * Math.tan((4 * Math.PI) / 180) * CM
    expect(settle(aim, SCOPE_ZOOM).x).toBeCloseTo(CENTER.x + full / 4, 0)
    expect(settle(aim, 1).x).toBeCloseTo(CENTER.x + full, 0)
  })

  it('schiesst in die Richtung von vor dem Tippen', () => {
    const aim = centered()
    aim.receive({ type: 'aim', direction: { yaw: 2, pitch: -3 } })
    settle(aim)
    aim.receive({ type: 'fire', direction: { yaw: 0, pitch: 0 } })
    const shot = aim.read(0, 1)
    expect(shot.fire).toBe(true)
    expect(shot.aim.x).toBeCloseTo(CENTER.x)
    expect(shot.aim.y).toBeCloseTo(CENTER.y)
    expect(aim.read(0, 1).fire).toBe(false)
  })

  it('meldet die Abweichung vom letzten Nullpunkt', () => {
    const offset = centered(179, 2).offset({ yaw: -179.5, pitch: 1 })
    expect(offset?.yaw).toBeCloseTo(1.5)
    expect(offset?.pitch).toBeCloseTo(-1)
  })
})
