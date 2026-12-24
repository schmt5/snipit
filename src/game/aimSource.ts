import { SCOPE_ZOOM, STEP, type Input } from './game.ts'
import { WORLD, type Point } from './island.ts'

/**
 * Woher das Spiel erfährt, wohin der Lauf zeigt. Die Maus ist die erste Quelle, die Attrappe kommt
 * als zweite dazu. `read` wird genau einmal pro Zeittakt aufgerufen. `swayStrength` ist die Stärke des
 * künstlichen Schwankens, 1 ist normal.
 */
export interface AimSource {
  read(seconds: number, zoom: number, swayStrength: number): Input
}

const SWAY = [
  // Atmen: vor allem auf und ab
  { x: 0.35, y: 1.5, hertz: 0.24, phase: 0 },
  { x: 0.9, y: 0.4, hertz: 0.37, phase: 1.3 },
  // Leichtes Zittern
  { x: 0.16, y: 0.12, hertz: 1.9, phase: 4 },
  { x: 0.05, y: 0.07, hertz: 5.3, phase: 2.2 },
]

/**
 * Künstliches Schwanken für die Maus, in Einheiten der Szene. Eine Attrappe wackelt von selbst. Die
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

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value))

/** Rechnet Mausbewegungen in einen Zielpunkt um. Kennt weder Browser noch Canvas. */
export class MouseAim implements AimSource {
  private hand: Point = { x: WORLD.width / 2, y: WORLD.height / 2 }
  private barrel: Point = { ...this.hand }
  private moved: Point = { x: 0, y: 0 }
  private fire = false
  private toggleScope = false

  /** Mausbewegung in Einheiten der Szene ohne Zoom. */
  move(x: number, y: number): void {
    this.moved.x += x
    this.moved.y += y
  }

  pressTrigger(): void {
    this.fire = true
  }

  pressScope(): void {
    this.toggleScope = !this.toggleScope
  }

  read(seconds: number, zoom: number, swayStrength = 1): Input {
    // Durch den Zoom geteilt bewegt sich das Bild im Zielfernrohr gleich schnell wie die Maus
    this.hand.x = clamp(this.hand.x + this.moved.x / zoom, WORLD.width)
    this.hand.y = clamp(this.hand.y + this.moved.y / zoom, WORLD.height)
    this.moved = { x: 0, y: 0 }
    const follow = 1 - Math.exp(-STEP / LAG)
    this.barrel.x += (this.hand.x - this.barrel.x) * follow
    this.barrel.y += (this.hand.y - this.barrel.y) * follow

    // Ohne Zielfernrohr steht das Fadenkreuz ruhig
    const strength = (swayStrength * (zoom - 1)) / (SCOPE_ZOOM - 1)
    const offset = sway(seconds)
    const input = {
      aim: { x: this.barrel.x + offset.x * strength, y: this.barrel.y + offset.y * strength },
      fire: this.fire,
      toggleScope: this.toggleScope,
    }
    this.fire = false
    this.toggleScope = false
    return input
  }
}
