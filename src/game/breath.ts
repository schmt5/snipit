/** So lange reicht ein voller Atemzug, in Sekunden. */
export const HOLD_SECONDS = 4.5
/** So lange dauert es, bis man sich ganz erholt hat. */
export const RECOVER_SECONDS = 6
/** Mit weniger Luft lässt sich der Atem nicht neu anhalten. */
const MINIMUM = 0.25

/** Schwanken bei angehaltenem Atem, 1 ist normal. */
const STEADY = 0.07
/** So viel stärker schwankt der Lauf ganz ausser Atem. */
const WINDED = 1.5

export interface Breath {
  /** Verbleibende Luft von 0 bis 1. */
  left: number
  holding: boolean
  /** Die Taste muss zuerst losgelassen werden, bevor man den Atem wieder anhalten kann. */
  blocked: boolean
  /** Stärke des Schwankens, 1 ist normal. */
  sway: number
  /** Sekunden bis zum nächsten Herzschlag. */
  nextBeat: number
}

export type BreathEvent = 'inhale' | 'exhale' | 'gasp' | 'heartbeat'

export const createBreath = (): Breath => ({
  left: 1,
  holding: false,
  blocked: false,
  sway: 1,
  nextBeat: 0,
})

/** `possible` ist nur wahr, solange man durch das Zielfernrohr schaut. */
export function updateBreath(
  breath: Breath,
  pressed: boolean,
  possible: boolean,
  seconds: number,
): BreathEvent[] {
  const events: BreathEvent[] = []
  if (!pressed) breath.blocked = false

  if (breath.holding) {
    breath.left = Math.max(0, breath.left - seconds / HOLD_SECONDS)
    if (!pressed || !possible || breath.left === 0) {
      breath.holding = false
      breath.blocked = pressed
      events.push(breath.left === 0 ? 'gasp' : 'exhale')
    }
  } else {
    breath.left = Math.min(1, breath.left + seconds / RECOVER_SECONDS)
    if (pressed && possible && !breath.blocked && breath.left >= MINIMUM) {
      breath.holding = true
      breath.nextBeat = 0.5
      events.push('inhale')
    }
  }

  if (breath.holding) {
    breath.nextBeat -= seconds
    if (breath.nextBeat <= 0) {
      // Je knapper die Luft, desto schneller schlägt das Herz
      breath.nextBeat = 0.5 + 0.45 * breath.left
      events.push('heartbeat')
    }
  }

  const target = breath.holding ? STEADY : 1 + WINDED * (1 - breath.left)
  const settle = breath.holding ? 0.16 : 0.35
  breath.sway += (target - breath.sway) * (1 - Math.exp(-seconds / settle))
  return events
}
