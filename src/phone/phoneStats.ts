import { mean, TimeWindow } from '../detection/stats.ts'
import type { PhoneMessage } from './messages.ts'
import { angleBetween, type Direction } from './orientation.ts'

/** So lange nach der letzten Nachricht gilt das Handy noch als verbunden. */
const TIMEOUT = 1000
/** So lange zurück wird die längste Lücke gesucht. */
const GAP_WINDOW = 10_000

/** Misst, wie gleichmässig und wie ruhig die Daten des Handys ankommen. Zeiten in Millisekunden. */
export class PhoneStats {
  private readonly directions = new TimeWindow<Direction>(TIMEOUT)
  private readonly gaps = new TimeWindow<number>(GAP_WINDOW)
  /** Abweichung jedes Kamerabilds von der Erwartung. */
  private readonly misses = new TimeWindow<number>(TIMEOUT)

  /** `miss` ist die Abweichung, falls die Nachricht ein Kamerabild mit allen Farbpunkten meldet. */
  add(message: PhoneMessage, time: number, miss: number | null = null): void {
    if (message.type === 'aim') {
      const last = this.directions.entries.at(-1)
      if (last) this.gaps.add(time, time - last.time)
      this.directions.add(time, message.direction)
    }
    if (message.type === 'sight') this.misses.add(time, miss ?? 0)
  }

  isConnected(time: number): boolean {
    const last = this.directions.entries.at(-1)
    return last !== undefined && time - last.time < TIMEOUT
  }

  isSighted(time: number): boolean {
    const last = this.misses.entries.at(-1)
    return last !== undefined && time - last.time < TIMEOUT
  }

  rate(): number | null {
    return this.directions.rate()
  }

  longestGap(): number | null {
    const { entries } = this.gaps
    return entries.length > 0 ? Math.max(...entries.map((entry) => entry.value)) : null
  }

  /** Mittlere Abweichung (RMS) in Grad von der mittleren Richtung der letzten Sekunde. */
  jitter(minCount = 10): number | null {
    const { entries } = this.directions
    if (entries.length < minCount) return null
    // Relativ zum ersten Wert gerechnet, damit der Sprung von 180 auf -180 Grad nicht stört
    const first = entries[0].value.yaw
    const yaws = entries.map((entry) => angleBetween(first, entry.value.yaw))
    const pitches = entries.map((entry) => entry.value.pitch)
    const yaw = mean(yaws)
    const pitch = mean(pitches)
    return Math.sqrt(mean(yaws.map((y, i) => (y - yaw) ** 2 + (pitches[i] - pitch) ** 2)))
  }

  /** Kamerabilder mit allen Farbpunkten pro Sekunde. */
  sightRate(): number | null {
    return this.misses.rate()
  }

  /** Mittlere Abweichung (RMS) der Kamera vom Gyroskop in der letzten Sekunde. */
  miss(): number | null {
    const { entries } = this.misses
    return entries.length > 0 ? Math.sqrt(mean(entries.map(({ value }) => value ** 2))) : null
  }
}
