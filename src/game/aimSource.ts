import { STEP, type Input } from './game.ts'
import { toAimArea, WORLD, type Point } from './terrain.ts'

/**
 * Woher das Spiel erfährt, wohin der Lauf zeigt. Die Maus ist die erste Quelle, die Attrappe kommt
 * als zweite dazu. `read` wird genau einmal pro Zeittakt aufgerufen. `raise` geht vom Gewehr an der Hüfte
 * (0) bis in den Anschlag (1). `swayStrength` ist die Stärke des künstlichen Schwankens, 1 ist normal.
 */
export interface AimSource {
  read(seconds: number, raise: number, swayStrength: number): Input
}

const SWAY = [
  // Atmen: vor allem auf und ab
  { x: 2.1, y: 9, hertz: 0.24, phase: 0 },
  { x: 5.4, y: 2.4, hertz: 0.37, phase: 1.3 },
  // Leichtes Zittern
  { x: 1, y: 0.7, hertz: 1.9, phase: 4 },
  { x: 0.3, y: 0.4, hertz: 5.3, phase: 2.2 },
]

/**
 * Künstliches Schwanken für die Maus, in Einheiten des Bildschirms. Eine Attrappe wackelt von selbst. Die
 * Stärke ist geschätzt und wird angepasst, sobald Messungen mit der Attrappe vorliegen.
 */
export function sway(seconds: number): Point {
  const point = { x: 0, y: 0 }
  for (const { x, y, hertz, phase } of SWAY) {
    point.x += x * Math.sin(2 * Math.PI * hertz * seconds + phase)
    point.y += y * Math.sin(2 * Math.PI * hertz * 0.9 * seconds + phase + 1)
  }
  return point
}

/** Sekunden, die der Lauf der Hand nachhinkt. Gibt dem Gewehr etwas Gewicht. */
const LAG = 0.035

/** Rechnet Mausbewegungen in einen Zielpunkt um. Kennt weder Browser noch Canvas. */
export class MouseAim implements AimSource {
  private hand: Point = { x: WORLD.width / 2, y: WORLD.height / 2 }
  private barrel: Point = { ...this.hand }
  private moved: Point = { x: 0, y: 0 }
  private fire = false
  private toggleAim = false

  /** Mausbewegung in Einheiten des Bildschirms. */
  move(x: number, y: number): void {
    this.moved.x += x
    this.moved.y += y
  }

  pressTrigger(): void {
    this.fire = true
  }

  pressAim(): void {
    this.toggleAim = !this.toggleAim
  }

  read(seconds: number, raise: number, swayStrength = 1): Input {
    this.hand = toAimArea({ x: this.hand.x + this.moved.x, y: this.hand.y + this.moved.y })
    this.moved = { x: 0, y: 0 }
    const follow = 1 - Math.exp(-STEP / LAG)
    this.barrel.x += (this.hand.x - this.barrel.x) * follow
    this.barrel.y += (this.hand.y - this.barrel.y) * follow

    // An der Hüfte streut der Schuss ohnehin
    const strength = swayStrength * raise
    const offset = sway(seconds)
    const input = {
      pointer: { x: this.barrel.x + offset.x * strength, y: this.barrel.y + offset.y * strength },
      fire: this.fire,
      toggleAim: this.toggleAim,
    }
    this.fire = false
    this.toggleAim = false
    return input
  }
}
