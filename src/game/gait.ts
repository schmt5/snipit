import type { Angles } from './falls.ts'

/**
 * Gangart auf dem Weg zur Deckung: `sprint` unverletzt, `run` mit verletztem Arm, `stagger` nach einem Treffer in
 * Brust oder Bauch, `limp` mit verletztem Bein.
 * Wie bei den Reaktionen ist immer Arm oder Bein vorne verletzt.
 */
export type DashGait = 'sprint' | 'run' | 'stagger' | 'limp'
/** `walk` ist der ruhige Gang, solange die Person nichts bemerkt hat. */
export type Gait = DashGait | 'walk'

/** Tempo in Körpergrössen pro Sekunde. */
export const GAIT_SPEED: Record<Gait, number> = { sprint: 1.2, run: 0.85, stagger: 0.52, limp: 0.36, walk: 0.42 }
/** Zurückgelegter Weg für einen Doppelschritt, in Körpergrössen. Sonst rutschen die Füsse. */
export const GAIT_CYCLE: Record<Gait, number> = { sprint: 1.14, run: 0.92, stagger: 0.62, limp: 0.56, walk: 0.58 }

/** Schwingt fast gleichmässig hin und her. Bei einem Sinus würde der Fuss am Boden rutschen. */
const sweep = (phase: number) => Math.asin(0.97 * Math.sin(phase)) / Math.asin(0.97)

const GAITS: Record<Gait, (phase: number) => Angles> = {
  // Aufrecht, die Arme schwingen leicht gegengleich mit. Beginnt mit dem vorderen Fuss dort, wo er im Stand steht
  walk: (phase) => {
    const leg = (p: number) => {
      const thigh = 5 + 16 * sweep(p)
      return [thigh, thigh - 5 - 40 * Math.max(0, Math.cos(p + 0.1))]
    }
    const front = phase + 2.68
    const [legF1, legF2] = leg(front)
    const [legB1, legB2] = leg(front + Math.PI)
    const swing = 17 * Math.sin(front)
    return {
      x: 0,
      turn: 1,
      torso: 2 + Math.sin(front * 2),
      head: 1,
      armF1: 2 - swing,
      armF2: 18 - 1.3 * swing,
      armB1: 2 + swing,
      armB2: 18 + 1.3 * swing,
      legF1,
      legF2,
      legB1,
      legB2,
    }
  },
  // Unverletzt: grosse Schritte, beide Hände halten das Gewehr vor dem Körper
  sprint: (phase) => {
    const leg = (p: number) => {
      const thigh = 8 + 36 * Math.sin(p)
      return [thigh, thigh - 8 - 66 * Math.max(0, Math.cos(p))]
    }
    const [legF1, legF2] = leg(phase)
    const [legB1, legB2] = leg(phase + Math.PI)
    const swing = 6 * Math.sin(phase)
    return {
      x: 0,
      turn: 1,
      torso: 14 + 2 * Math.sin(phase * 2),
      head: -6,
      armF1: 26 - swing,
      armF2: 98 - swing,
      armB1: 4 - swing,
      armB2: 88 - swing,
      legF1,
      legF2,
      legB1,
      legB2,
    }
  },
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
  // Tief gebückt mit kurzen Schritten, beide Hände am Körper
  stagger: (phase) => {
    const leg = (p: number) => {
      const thigh = 10 + 19 * Math.sin(p)
      return [thigh, thigh - 16 - 30 * Math.max(0, Math.cos(p))]
    }
    const [legF1, legF2] = leg(phase)
    const [legB1, legB2] = leg(phase + Math.PI)
    const swing = Math.sin(phase * 2)
    return {
      x: 0,
      turn: 1,
      torso: 33 + 3 * swing + 3 * Math.sin(phase),
      head: 2 - 4 * swing,
      armF1: -40 + 3 * swing,
      armF2: 75 + 3 * swing,
      armB1: -32 - 3 * swing,
      armB2: 82,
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
