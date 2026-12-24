/** Die vier Kugeln der Attrappe. Links und rechts gelten aus Sicht der Kamera. */
export const BALL_IDS = ['pink', 'green', 'yellow', 'blue'] as const

export type BallId = (typeof BALL_IDS)[number]

export type PerBall<T> = Record<BallId, T>

export function perBall<T>(create: (id: BallId) => T): PerBall<T> {
  return {
    pink: create('pink'),
    green: create('green'),
    yellow: create('yellow'),
    blue: create('blue'),
  }
}
