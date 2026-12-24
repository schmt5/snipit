import type { Zone } from './falls.ts'
import type { Point } from './terrain.ts'

/** Tropfen auf einer Wurfbahn. Masse in Anteilen der Körpergrösse, Zeiten in Sekunden. */
export interface Drop {
  start: Point
  velocity: Point
  size: number
  /** Höhe, auf der er liegen bleibt. */
  ground: number
  /** Zeitpunkt im Spiel, zu dem er losfliegt. */
  at: number
}

const GRAVITY = 5.6
const AMOUNT: Record<Zone, number> = { head: 24, chest: 20, belly: 16, arm: 11, leg: 11 }

/** Kleiner Spritzer, der vor allem hinter die Person geht. */
export function createDrops(
  zone: Zone,
  start: Point,
  groundY: number,
  height: number,
  direction: number,
  at: number,
  random: () => number,
): Drop[] {
  return Array.from({ length: AMOUNT[zone] }, () => {
    const speed = 0.3 + random() ** 1.5 * 1.7
    const angle = (random() - 0.35) * 2.2
    return {
      start,
      velocity: {
        x: -direction * Math.cos(angle) * speed * height,
        y: -Math.sin(angle) * speed * height,
      },
      size: (0.004 + random() ** 2 * 0.011) * height,
      ground: groundY + (random() * 0.06 - 0.02) * height,
      at,
    }
  })
}

/** Einzelner Tropfen aus einer Wunde, solange die Person noch lebt. */
export const drip = (start: Point, groundY: number, height: number, at: number): Drop => ({
  start,
  velocity: { x: 0, y: 0 },
  size: 0.008 * height,
  ground: groundY + 0.015 * height,
  at,
})

export function dropAt({ start, velocity, ground, at }: Drop, time: number, height: number) {
  const age = time - at
  const g = GRAVITY * height
  const landing =
    (-velocity.y + Math.sqrt(velocity.y ** 2 + 2 * g * Math.max(0, ground - start.y))) / g
  const t = Math.min(age, landing)
  return {
    x: start.x + velocity.x * t,
    y: start.y + velocity.y * t + (g * t * t) / 2,
    landed: age >= landing,
  }
}
