import { smooth } from './falls.ts'
import { GAIT_CYCLE, GAIT_SPEED } from './gait.ts'

/** Ruhiges Umhergehen, solange die Person nichts bemerkt hat: eine Pause und danach ein paar Schritte. */
export interface Stroll {
  /** Sekunden seit Beginn der Pause. */
  age: number
  pause: number
  /** Zeitpunkte in der Pause, an denen sie sich umdreht. */
  turns: number[]
  /** Von wo nach wo, in Doppelschritten vom Platz aus. Positiv liegt zum Gebüsch hin. */
  from: number
  to: number
}

/**
 * So lange steht sie zwischen zwei Gängen. Das reicht, um in Ruhe zu zielen und ohne Vorhalt zu treffen.
 * Unter 4 Sekunden bliebe zu wenig Zeit, um sich umzuschauen.
 */
const PAUSE_SECONDS = { min: 4, max: 9 }
/**
 * So weit geht sie vom Platz weg, in Doppelschritten. Zum Gebüsch hin nur wenig, damit die Flucht lang
 * genug bleibt. Auf diesem Weg steht an keinem Platz etwas vor ihr.
 */
export const RANGE = { min: -3, max: 1 }
/** Anlaufen und Abbremsen. */
const EASE_SECONDS = 0.5
const TURN_SECONDS = 0.5
/** So lange steht sie vor und nach dem Umdrehen mindestens still. */
const LOOK_SECONDS = 1

/** Nächste Pause und nächstes Ziel. `facing` ist 1, wenn sie gerade zum Gebüsch schaut, sonst -1. */
export function nextStroll(from: number, facing: number, random: () => number): Stroll {
  const stops = []
  for (let stop = RANGE.min; stop <= RANGE.max; stop++) if (stop !== from) stops.push(stop)
  const to = stops[Math.floor(random() * stops.length)]
  const pause = PAUSE_SECONDS.min + random() * (PAUSE_SECONDS.max - PAUSE_SECONDS.min)
  // In jeder Pause schaut sie sich um. Geht sie in die gleiche Richtung weiter, dreht sie sich wieder zurück
  const count = Math.sign(to - from) === facing ? 2 : 1
  const spare = pause - count * TURN_SECONDS - (count + 1) * LOOK_SECONDS
  const turns = Array.from({ length: count }, () => random() * spare)
    .sort((a, b) => a - b)
    .map((at, i) => at + LOOK_SECONDS + i * (TURN_SECONDS + LOOK_SECONDS))
  return { age: 0, pause, turns, from, to }
}

/** Drehung um die eigene Achse wie bei `Angles`: springt beim Umdrehen auf -1 und geht zurück auf 1. */
export function turnOf({ age, turns }: Stroll): number {
  const last = turns.findLast((at) => age >= at)
  return last === undefined ? 1 : 2 * smooth(Math.min(1, (age - last) / TURN_SECONDS)) - 1
}

export interface Walk {
  /** Zurückgelegter Weg seit dem Losgehen, in Körpergrössen. */
  moved: number
  /** In Körpergrössen pro Sekunde. */
  speed: number
  /** Übergang vom Stand (0) in den Gang (1). */
  stride: number
  arrived: boolean
}

/** Stand des Gangs. In der Pause ist alles 0. */
export function walkOf({ age, pause, from, to }: Stroll): Walk {
  // Ganze Doppelschritte, damit sie am Ziel wieder so dasteht wie vorher
  const length = Math.abs(to - from) * GAIT_CYCLE.walk
  const seconds = length / GAIT_SPEED.walk + EASE_SECONDS
  const since = Math.min(seconds, Math.max(0, age - pause))
  const left = seconds - since
  const rate = Math.min(1, since / EASE_SECONDS, left / EASE_SECONDS)
  const speed = GAIT_SPEED.walk * rate
  const eased = (speed * rate * EASE_SECONDS) / 2
  let moved = GAIT_SPEED.walk * (since - EASE_SECONDS / 2)
  if (since < EASE_SECONDS) moved = eased
  else if (left < EASE_SECONDS) moved = length - eased
  return { moved, speed, stride: smooth(rate), arrived: left === 0 }
}
