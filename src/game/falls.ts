/** Trefferstellen. */
export type Zone = 'head' | 'chest' | 'belly' | 'arm' | 'leg'

/**
 * Reaktionen auf einen Treffer. Ohne Zusatz ist es der tödliche Sturz aus dem Stand, `Low` der aus
 * dem Knien. Nach `Wound` lebt die Person weiter.
 */
export type Reaction =
  | Zone
  | 'armWound'
  | 'legWound'
  | 'headLow'
  | 'chestLow'
  | 'bellyLow'
  | 'limbLow'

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
  // Taumelt zurück, fasst sich an die Brust, sinkt auf die Knie und kippt nach vorne
  chest: {
    thud: 1.72,
    frames: [
      [0.08, 'jerk', { x: -0.04, torso: -15, head: 26, armF1: 68, armF2: 84, armB1: 46, armB2: 72 }],
      [0.42, 'move', { x: -0.14, torso: 9, head: 18, legB1: -26, legB2: -16, legF1: 10, legF2: -2, armF1: 24, armF2: 148, armB1: 8, armB2: 138 }],
      [0.86, 'fall', { x: -0.12, torso: 13, head: 28, legB1: -8, legB2: -91, legF1: 12, legF2: -88 }],
      [1.28, 'move', { torso: 22, head: 44, armF1: 26, armF2: 34, armB1: 12, armB2: 20 }],
      [1.72, 'fall', { x: 0.13, torso: 87, head: -30, legB1: -84, legB2: -89, legF1: -80, legF2: -92, armF1: 98, armF2: 92, armB1: -72, armB2: -82 }],
      [1.86, 'move', { torso: 90, head: -58, armB1: -84, armB2: -88 }],
    ],
  },
  // Krümmt sich, sackt auf den Hintern und legt sich langsam zurück
  belly: {
    thud: 1,
    frames: [
      [0.1, 'jerk', { x: -0.1, torso: 46, head: 18, armF1: 14, armF2: 72, armB1: 4, armB2: 78, legB1: 16, legB2: -8, legF1: 30, legF2: 6 }],
      [0.58, 'move', { x: -0.16, torso: 57, head: 32, legB1: 40, legB2: -26, legF1: 48, legF2: -12 }],
      [1, 'fall', { x: -0.3, torso: 14, head: 38, legB1: 106, legB2: 50, legF1: 117, legF2: 42, armF1: 22, armF2: 84, armB1: 10, armB2: 88 }],
      [1.55, 'move', { torso: 2, head: 50 }],
      [2.1, 'fall', { x: -0.32, torso: -87, head: -4, legB1: 92, legB2: 86, legF1: 112, legF2: 62, armF1: 104, armF2: 84, armB1: 84, armB2: 90 }],
      [2.25, 'move', { torso: -90, head: 2 }],
    ],
  },
  // Wird herumgerissen, der Arm hängt schlaff, geht auf ein Knie und sackt zusammen
  arm: {
    thud: 1.8,
    frames: [
      [0.08, 'jerk', { torso: -13, head: 16, armF1: -58, armF2: -82, armB1: 20, armB2: 50 }],
      [0.34, 'move', { x: -0.06, turn: -1, torso: 6, armF1: -40, armF2: -60, armB1: 52, armB2: 84, legB1: -22, legB2: -12, legF1: 22, legF2: 8 }],
      [0.6, 'move', { x: 0, turn: 1, torso: 12, head: 24, armF1: 6, armF2: 2, armB1: 26, armB2: 112, legB1: -14, legB2: -16, legF1: 20, legF2: -4 }],
      [0.98, 'fall', { x: 0.02, torso: 26, head: 30, legB1: -5, legB2: -90, legF1: 88, legF2: -2 }],
      [1.4, 'move', { torso: 34, head: 42 }],
      [1.8, 'fall', { x: 0.2, torso: 87, head: -30, legB1: -86, legB2: -91, legF1: 97, legF2: -100, armF1: 94, armF2: 84, armB1: 100, armB2: 128 }],
      [1.94, 'move', { torso: 90, head: -58, armB2: 96 }],
    ],
  },
  // Das Bein wird weggerissen, stürzt auf den Bauch, stemmt sich nochmals hoch und bricht zusammen
  leg: {
    thud: 0.62,
    frames: [
      [0.09, 'jerk', { torso: 18, head: -14, legF1: -28, legF2: -72, armF1: 78, armF2: 70, armB1: -66, armB2: -44 }],
      [0.4, 'fall', { x: 0.1, torso: 58, head: -10, legB1: -10, legB2: -82, legF1: -42, legF2: -94, armF1: 52, armF2: 34, armB1: 38, armB2: 26 }],
      [0.62, 'fall', { x: 0.24, torso: 86, head: -16, legB1: -84, legB2: -88, legF1: -80, legF2: -96, armF1: 92, armF2: 90, armB1: 98, armB2: 88 }],
      [1.15, 'move', { torso: 66, head: -34, armF1: 56, armF2: 78, armB1: 46, armB2: 82 }],
      [1.55, 'move', { torso: 62, head: -20 }],
      [1.9, 'fall', { torso: 88, head: -40, armF1: 95, armF2: 90, armB1: 100, armB2: 88 }],
      [2.05, 'move', { torso: 90, head: -58 }],
    ],
  },
  // Wankt zurück, bleibt gekrümmt stehen und hält sich den Arm
  armWound: {
    frames: [
      [0.08, 'jerk', { torso: -14, head: 18, armF1: -62, armF2: -84, armB1: 20, armB2: 50 }],
      [0.42, 'move', { x: -0.1, torso: -6, head: 20, armF1: -28, armF2: -34, legB1: -27, legB2: -18, legF1: 12, legF2: 2 }],
      [0.95, 'move', { x: -0.06, torso: 15, head: 16, armF1: 9, armF2: 14, armB1: 34, armB2: 98, legB1: -16, legB2: -10, legF1: 17, legF2: -4 }],
    ],
  },
  // Das Bein knickt weg, bleibt auf einem Knie und hält sich das Bein
  legWound: {
    thud: 0.5,
    frames: [
      [0.09, 'jerk', { torso: 14, head: -12, legF1: -26, legF2: -66, armF1: 74, armF2: 66, armB1: -58, armB2: -40 }],
      [0.5, 'fall', { x: 0.02, torso: 30, head: -6, legF1: -5, legF2: -90, legB1: 88, legB2: -2, armF1: 40, armF2: 52, armB1: 48, armB2: 60 }],
      [1, 'move', { torso: 20, head: 14, armF1: 2, armF2: 22, armB1: 46, armB2: 70 }],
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
  chestLow: {
    thud: 1.4,
    frames: [
      [0.08, 'jerk', { torso: -4, head: 28, armF1: 66, armF2: 82, armB1: 50, armB2: 74 }],
      [0.45, 'move', { torso: 18, head: 24, armF1: 24, armF2: 146, armB1: 10, armB2: 136 }],
      [0.95, 'move', { torso: 30, head: 42, armF1: 30, armF2: 60, armB1: 18, armB2: 40 }],
      [1.4, 'fall', { x: 0.24, torso: 87, head: -30, legF1: -84, legF2: -90, legB1: 96, legB2: -98, armF1: 98, armF2: 92, armB1: -74, armB2: -84 }],
      [1.55, 'move', { torso: 90, head: -58, armB1: -84, armB2: -88 }],
    ],
  },
  bellyLow: {
    thud: 1.5,
    frames: [
      [0.1, 'jerk', { torso: 52, head: 16, armF1: 14, armF2: 78, armB1: 4, armB2: 82 }],
      [0.95, 'move', { torso: 64, head: 34, armF1: 18, armF2: 88 }],
      [1.5, 'fall', { x: 0.24, torso: 87, head: -14, legF1: -84, legF2: -90, legB1: 97, legB2: -100, armF1: 88, armF2: -92, armB1: 92, armB2: 86 }],
      [1.65, 'move', { torso: 90, head: -40 }],
    ],
  },
  limbLow: {
    thud: 0.95,
    frames: [
      [0.08, 'jerk', { torso: 4, head: 20, armF1: -52, armF2: -76 }],
      [0.4, 'move', { torso: 34, head: 26, armF1: -10, armF2: 0, armB1: 58, armB2: 70 }],
      [0.95, 'fall', { x: 0.24, torso: 87, head: -34, legF1: -84, legF2: -90, legB1: 96, legB2: -98, armF1: 94, armF2: 84, armB1: 100, armB2: 92 }],
      [1.1, 'move', { torso: 90, head: -58 }],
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
