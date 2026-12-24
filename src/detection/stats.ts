import type { Ball } from './detect.ts'

export interface TimedValue<T> {
  /** Zeitpunkt in Millisekunden. */
  time: number
  value: T
}

/** Behält nur die Werte der letzten Millisekunden. */
export class TimeWindow<T> {
  readonly entries: TimedValue<T>[] = []
  private readonly duration: number

  constructor(duration: number) {
    this.duration = duration
  }

  add(time: number, value: T): void {
    // Springt die Zeit zurück, hat eine neue Quelle oder eine neue Runde begonnen.
    if (time < (this.entries.at(-1)?.time ?? -Infinity)) this.entries.length = 0
    this.entries.push({ time, value })
    while (this.entries[0].time < time - this.duration) this.entries.shift()
  }

  /** Werte pro Sekunde, oder null bei zu wenigen Werten. */
  rate(): number | null {
    if (this.entries.length < 2) return null
    const span = this.entries.at(-1)!.time - this.entries[0].time
    return span > 0 ? ((this.entries.length - 1) * 1000) / span : null
  }
}

export const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

/**
 * Zittern in Pixeln: mittlere Abweichung (RMS) von der mittleren Position.
 * Aussagekräftig ist der Wert nur, wenn die Kugel stillsteht.
 */
export function jitter(balls: (Ball | null)[], minCount = 10): number | null {
  const found = balls.filter((ball) => ball !== null)
  if (found.length < minCount) return null
  const x = mean(found.map((ball) => ball.x))
  const y = mean(found.map((ball) => ball.y))
  return Math.sqrt(mean(found.map((ball) => (ball.x - x) ** 2 + (ball.y - y) ** 2)))
}
