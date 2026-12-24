import type { Angles } from './falls.ts'

/** Gangart auf der Flucht. Wie bei den Reaktionen ist immer Arm oder Bein vorne verletzt. */
export type Gait = 'run' | 'limp'

/** Tempo in Körpergrössen pro Sekunde. */
export const GAIT_SPEED: Record<Gait, number> = { run: 0.85, limp: 0.36 }
/** Zurückgelegter Weg für einen Doppelschritt, in Körpergrössen. Sonst rutschen die Füsse. */
export const GAIT_CYCLE: Record<Gait, number> = { run: 0.92, limp: 0.56 }

const GAITS: Record<Gait, (phase: number) => Angles> = {
  // Gebückt, der verletzte Arm baumelt, die andere Hand hält ihn
  run: (phase) => {
    const leg = (p: number) => {
      const thigh = 6 + 29 * Math.sin(p)
      return [thigh, thigh - 10 - 46 * Math.max(0, Math.cos(p))]
    }
    const [legF1, legF2] = leg(phase)
    const [legB1, legB2] = leg(phase + Math.PI)
    const swing = Math.sin(phase * 2)
    return {
      x: 0,
      turn: 1,
      torso: 21 + 2 * swing,
      head: -4,
      armF1: 10 + 7 * swing,
      armF2: 20 + 9 * swing,
      armB1: 40 + 4 * swing,
      armB2: 96,
      legF1,
      legF2,
      legB1,
      legB2,
    }
  },
  // Das verletzte Bein bleibt steif und wird nachgezogen, der Oberkörper wippt mit
  limp: (phase) => {
    const s = Math.sin(phase)
    const good = 10 - 21 * s
    return {
      x: 0,
      turn: 1,
      torso: 22 + 8 * s,
      head: 2 - 5 * s,
      armF1: 14 + 5 * s,
      armF2: 26,
      armB1: -34 + 20 * s,
      armB2: -8 + 24 * s,
      legF1: -7 + 13 * s,
      legF2: -15 + 11 * s,
      legB1: good,
      legB2: good - 8 - 34 * Math.max(0, -Math.cos(phase)),
    }
  },
}

export const gaitAngles = (gait: Gait, phase: number): Angles => GAITS[gait](phase)
