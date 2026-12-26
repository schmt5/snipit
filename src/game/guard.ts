import { mixAngles, smooth, type Angles } from './falls.ts'

/** Ein Gegner in Deckung: Er duckt sich, steht auf, zielt, schiesst einmal und duckt sich wieder. */
export interface Guard {
  /** Sekunden seit dem Ducken. */
  age: number
  /** So lange bleibt er unten. */
  wait: number
  /** So lange zielt er, bevor er schiesst. */
  aim: number
  /** Haltung, aus der er sich duckt. */
  from: Angles
}

/** Aufstehen und Ducken. */
const RISE_SECONDS = 0.45
/** So lange bleibt er nach dem Schuss noch stehen. */
const LINGER_SECONDS = 0.4
/** So lange dauert es, bis er nach dem Laufen hinter der Deckung kauert. */
const SETTLE_SECONDS = 0.5

/** Der erste Schuss kommt früher als die nächsten, denn sein Gewehr ist schon geladen. */
const FIRST_WAIT = { min: 0.6, max: 1.4 }
const WAIT = { min: 1.2, max: 2.8 }
/** Lang genug, dass man ihn sieht und sich noch ducken kann. */
const AIM = { min: 0.9, max: 1.5 }
/** Verletzte brauchen so viel mal länger. */
const HURT_SLOWNESS = 1.5

const pick = ({ min, max }: { min: number; max: number }, random: () => number) => min + random() * (max - min)

export function createGuard(from: Angles, first: boolean, hurt: boolean, random: () => number): Guard {
  const slowness = hurt ? HURT_SLOWNESS : 1
  return { age: 0, wait: pick(first ? FIRST_WAIT : WAIT, random) * slowness, aim: pick(AIM, random) * slowness, from }
}

const shotAt = ({ wait, aim }: Guard) => wait + RISE_SECONDS + aim

const clamp = (value: number) => Math.min(1, Math.max(0, value))

/** Geduckt (0) bis aufrecht im Anschlag (1). */
export const raisedOf = (guard: Guard) =>
  smooth(clamp((guard.age - guard.wait) / RISE_SECONDS)) *
  (1 - smooth(clamp((guard.age - shotAt(guard) - LINGER_SECONDS) / RISE_SECONDS)))

/** Ist er aufgestanden, um zu schiessen? */
export const isUp = (guard: Guard) => guard.age > guard.wait

/**
 * Rechnet einen Zeittakt weiter. `mayRise` ist falsch, solange schon genug andere zielen. Dann wartet er
 * geduckt. `done` heisst, dass er wieder unten ist.
 */
export function updateGuard(guard: Guard, seconds: number, mayRise: boolean): { fired: boolean; done: boolean } {
  const before = guard.age
  guard.age += seconds
  if (before <= guard.wait && !mayRise) guard.age = Math.min(guard.age, guard.wait)
  const shot = shotAt(guard)
  return {
    fired: before < shot && guard.age >= shot,
    done: guard.age >= shot + LINGER_SECONDS + RISE_SECONDS,
  }
}

/** Auf einem Knie, klein genug für jede Deckung, das Gewehr vor dem Körper. */
export const CROUCHED: Angles = {
  x: 0,
  turn: 0.8,
  torso: 62,
  head: 0,
  armB1: 10,
  armB2: 92,
  armF1: 26,
  armF2: 104,
  legB1: 28,
  legB2: -82,
  legF1: 82,
  legF2: -16,
}

/** Aufrecht und zum Betrachter gewandt: Die Ellbogen stehen zu beiden Seiten ab, die Hände treffen sich am Gewehr. */
export const AIMING: Angles = {
  x: 0,
  turn: 0.9,
  torso: 2,
  head: 4,
  armB1: -62,
  armB2: 127,
  armF1: 80,
  armF2: 226,
  legB1: -14,
  legB2: -10,
  legF1: 18,
  legF2: 2,
}

export function guardAngles(guard: Guard): Angles {
  const low = mixAngles(guard.from, CROUCHED, smooth(clamp(guard.age / SETTLE_SECONDS)))
  const angles = mixAngles(low, AIMING, raisedOf(guard))
  // Der Rückstoss drückt die Schulter zurück
  const since = guard.age - shotAt(guard)
  if (since >= 0) angles.torso -= 9 * (since / 0.05) * Math.exp(1 - since / 0.05)
  return angles
}
