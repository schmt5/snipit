/** Trefferstellen. */
export type Zone = 'head' | 'chest' | 'belly' | 'arm' | 'leg'

/**
 * Reaktionen auf einen Treffer. Nach `chest`, `belly`, `arm`, `leg` und `woundLow` lebt die Person weiter.
 * Ist der Schaden zu gross, fällt sie nach hinten (`drop`) oder bricht zusammen (`collapse`).
 * `Low` gilt, wenn sie schon kniet.
 */
export type Reaction = Zone | 'drop' | 'collapse' | 'headLow' | 'woundLow' | 'collapseLow'

/**
 * Gelenkwinkel in Grad. Der Rumpf zeigt bei 0 nach oben, Arme und Beine zeigen bei 0 nach unten.
 * Positive Winkel gehen in Blickrichtung, der Kopf gilt relativ zum Rumpf. `B` ist hinten, `F` vorne,
 * 1 der obere und 2 der untere Teil.
 */
export interface Angles {
  /** Verschiebung der Hüfte in Blickrichtung, als Anteil der Körpergrösse. */
  x: number
  /** Drehung um die eigene Achse: 1 normal, -1 umgedreht, dazwischen schmaler. */
  turn: number
  torso: number
  head: number
  armB1: number
  armB2: number
  armF1: number
  armF2: number
  legB1: number
  legB2: number
  legF1: number
  legF2: number
}

export const STANDING: Angles = {
  x: 0,
  turn: 1,
  torso: 0,
  head: 4,
  // Weit genug vom Rumpf weg, damit man beide Arme treffen kann
  armB1: -48,
  armB2: -6,
  armF1: 46,
  armF2: 14,
  legB1: -11,
  legB2: -7,
  legF1: 14,
  legF2: 2,
}

const EASE = {
  /** Fallen: immer schneller. */
  fall: (t: number) => t * t,
  /** Einschlag: sofort, dann abgebremst. */
  jerk: (t: number) => 1 - (1 - t) ** 3,
  move: (t: number) => t * t * (3 - 2 * t),
}

type Frame = [seconds: number, ease: keyof typeof EASE, change: Partial<Angles>]

interface Fall {
  frames: Frame[]
  /** Wann der Körper hörbar am Boden aufschlägt, falls überhaupt. */
  thud?: number
}

/** Bei Arm und Bein ist jeweils das vordere getroffen, für das hintere wird getauscht. */
const FALLS: Record<Reaction, Fall> = {
  // Kopf schnellt zurück, der Körper kippt steif nach hinten
  head: {
    thud: 0.82,
    frames: [
      [0.07, 'jerk', { head: -48, torso: -7, armB1: -48, armB2: -12, armF1: 55, armF2: 62 }],
      [0.3, 'move', { x: -0.07, head: -38, torso: -17, legB1: 6, legB2: 8, legF1: 19, legF2: 15, armF1: 96, armF2: 128, armB1: -34, armB2: 20 }],
      [0.82, 'fall', { x: -0.46, head: -6, torso: -88, legB1: 86, legB2: 89, legF1: 93, legF2: 87, armF1: 225, armF2: 236, armB1: -78, armB2: -70 }],
      [0.94, 'jerk', { torso: -84, legF1: 103, legF2: 97, head: 8 }],
      [1.1, 'fall', { torso: -90, legF1: 91, legF2: 90, head: -2, armF1: 262, armF2: 268, armB1: -86, armB2: -88 }],
    ],
  },
  // Taumelt zurück, fasst sich an die Brust und bleibt schwankend stehen
  chest: {
    frames: [
      [0.08, 'jerk', { x: -0.04, torso: -15, head: 26, armF1: 68, armF2: 84, armB1: 46, armB2: 72 }],
      [0.46, 'move', { x: -0.14, torso: 4, head: 22, legB1: -26, legB2: -16, legF1: 10, legF2: -2, armF1: 24, armF2: 148, armB1: 8, armB2: 138 }],
      [1.05, 'move', { x: -0.1, torso: 21, head: 24, legB1: -12, legB2: -22, legF1: 20, legF2: -8, armF1: 20, armF2: 142, armB1: 8, armB2: 130 }],
    ],
  },
  // Klappt zusammen und bleibt mit beiden Händen am Bauch tief gebückt stehen
  belly: {
    frames: [
      [0.1, 'jerk', { x: -0.1, torso: 46, head: 18, armF1: 14, armF2: 72, armB1: 4, armB2: 78, legB1: 16, legB2: -8, legF1: 30, legF2: 6 }],
      [0.55, 'move', { x: -0.14, torso: 54, head: 26, legB1: 26, legB2: -24, legF1: 40, legF2: -12, armF1: -55, armF2: 62, armB1: -46, armB2: 70 }],
      [1.1, 'move', { x: -0.12, torso: 42, head: 6, legB1: 4, legB2: -22, legF1: 30, legF2: -8, armF1: -50, armF2: 65, armB1: -42, armB2: 72 }],
    ],
  },
  // Wankt zurück, bleibt gekrümmt stehen und hält sich den Arm
  arm: {
    frames: [
      [0.08, 'jerk', { torso: -14, head: 18, armF1: -62, armF2: -84, armB1: 20, armB2: 50 }],
      [0.42, 'move', { x: -0.1, torso: -6, head: 20, armF1: -28, armF2: -34, legB1: -27, legB2: -18, legF1: 12, legF2: 2 }],
      [0.95, 'move', { x: -0.06, torso: 15, head: 16, armF1: 9, armF2: 14, armB1: 34, armB2: 98, legB1: -16, legB2: -10, legF1: 17, legF2: -4 }],
    ],
  },
  // Das Bein knickt weg, bleibt auf einem Knie und hält sich das Bein
  leg: {
    thud: 0.5,
    frames: [
      [0.09, 'jerk', { torso: 14, head: -12, legF1: -26, legF2: -66, armF1: 74, armF2: 66, armB1: -58, armB2: -40 }],
      [0.5, 'fall', { x: 0.02, torso: 30, head: -6, legF1: -5, legF2: -90, legB1: 88, legB2: -2, armF1: 40, armF2: 52, armB1: 48, armB2: 60 }],
      [1, 'move', { torso: 20, head: 14, armF1: 2, armF2: 22, armB1: 46, armB2: 70 }],
    ],
  },
  // Taumelt zurück, die Beine geben nach, und sie fällt auf den Rücken
  drop: {
    thud: 1.05,
    frames: [
      [0.08, 'jerk', { x: -0.04, torso: -16, head: 26, armF1: 68, armF2: 84, armB1: 46, armB2: 72 }],
      [0.5, 'move', { x: -0.16, torso: -10, head: 20, legB1: -20, legB2: -30, legF1: 26, legF2: -6, armF1: 24, armF2: 140, armB1: 8, armB2: 130 }],
      [1.05, 'fall', { x: -0.44, torso: -86, head: 4, legB1: 92, legB2: 80, legF1: 100, legF2: 92, armF1: 40, armF2: 120, armB1: -70, armB2: -80 }],
      [1.4, 'move', { torso: -90, head: -4, legB1: 88, legB2: 89, legF1: 91, legF2: 90, armF1: 98, armF2: 250, armB1: -84, armB2: -88 }],
    ],
  },
  // Sackt auf die Knie, bleibt einen Moment und kippt nach vorne
  collapse: {
    thud: 1.25,
    frames: [
      [0.1, 'jerk', { torso: 18, head: 20, armF1: 20, armF2: 60, armB1: 10, armB2: 60 }],
      [0.55, 'fall', { x: 0.02, torso: 14, head: 28, legF1: 6, legF2: -86, legB1: -6, legB2: -90, armF1: 6, armF2: 40, armB1: 0, armB2: 34 }],
      [0.8, 'move', { torso: 24, head: 34, armF1: 2, armF2: 14, armB1: -4, armB2: 8 }],
      [1.25, 'fall', { x: 0.2, torso: 86, head: -30, legF1: -82, legF2: -90, legB1: -88, legB2: -92, armF1: 100, armF2: 80, armB1: 60, armB2: 96 }],
      [1.4, 'move', { torso: 90, head: -46, armF1: 94, armF2: 88, armB1: 78, armB2: 92 }],
    ],
  },
  headLow: {
    thud: 0.72,
    frames: [
      [0.07, 'jerk', { torso: 2, head: -50, armF1: 48, armF2: 60, armB1: 10, armB2: 30 }],
      [0.3, 'move', { torso: 6, head: -20, armF1: 20, armF2: 25, armB1: -5, armB2: 0 }],
      [0.72, 'fall', { x: 0.24, torso: 86, head: -34, legF1: -84, legF2: -90, legB1: 96, legB2: -98, armF1: -74, armF2: -84, armB1: 94, armB2: 100 }],
      [0.86, 'move', { torso: 90, head: -52, armF1: -84, armF2: -88 }],
    ],
  },
  // Sinkt langsam nach vorne, ohne dass der Kopf zurückschnellt
  collapseLow: {
    thud: 0.95,
    frames: [
      [0.08, 'jerk', { torso: 8, head: 22, armF1: 30, armF2: 60 }],
      [0.45, 'move', { torso: 30, head: 36, armF1: 4, armF2: 16, armB1: 0, armB2: 10 }],
      [0.95, 'fall', { x: 0.24, torso: 86, head: -34, legF1: -84, legF2: -90, legB1: 96, legB2: -98, armF1: -74, armF2: -84, armB1: 94, armB2: 100 }],
      [1.1, 'move', { torso: 90, head: -50, armF1: -84, armF2: -88 }],
    ],
  },
  // Zuckt zusammen, bleibt aber auf dem Knie
  woundLow: {
    frames: [
      [0.08, 'jerk', { torso: 4, head: 20, armF1: -40, armF2: -60 }],
      [0.5, 'move', { torso: 36, head: 22, legF1: -5, legF2: -90, legB1: 88, legB2: -2, armF1: 8, armF2: 40, armB1: 50, armB2: 74 }],
      [1, 'move', { torso: 24, head: 14, armF1: 2, armF2: 22, armB1: 46, armB2: 70 }],
    ],
  },
}

export const reactionTime = (reaction: Reaction) => FALLS[reaction].frames.at(-1)![0]
export const thudTime = (reaction: Reaction) => FALLS[reaction].thud ?? Infinity

const ANGLES = Object.keys(STANDING) as (keyof Angles)[]

export const smooth = EASE.move

export function mixAngles(from: Angles, to: Angles, t: number): Angles {
  const angles = { ...from }
  for (const key of ANGLES) angles[key] += (to[key] - from[key]) * t
  return angles
}

/** Welche Gliedmassen vertauscht sind: Die Schlüsselbilder treffen immer Arm und Bein vorne. */
export interface Swap {
  arms: boolean
  legs: boolean
}

function swapped(key: keyof Angles, swap: Swap): keyof Angles {
  if (!(key.startsWith('arm') && swap.arms) && !(key.startsWith('leg') && swap.legs)) return key
  return key.replace(/[BF]/, (side) => (side === 'B' ? 'F' : 'B')) as keyof Angles
}

export function swapAngles(angles: Angles, swap: Swap): Angles {
  const result = { ...angles }
  for (const key of ANGLES) result[swapped(key, swap)] = angles[key]
  return result
}

export function reactionAngles(
  reaction: Reaction,
  swap: Swap,
  start: Angles,
  seconds: number,
): Angles {
  let from = start
  let since = 0
  for (const [at, ease, change] of FALLS[reaction].frames) {
    // Trifft der Schuss mitten in einer Drehung, wird sie zu Ende geführt
    const to = { ...from, turn: 1 }
    for (const key of Object.keys(change) as (keyof Angles)[]) {
      to[swapped(key, swap)] = change[key]!
    }
    if (seconds < at) {
      return mixAngles(from, to, EASE[ease]((seconds - since) / (at - since)))
    }
    from = to
    since = at
  }
  return from
}
