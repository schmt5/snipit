import { mean, TimeWindow } from '../detection/stats.ts'
import type { PhoneMessage } from './messages.ts'
import { angleBetween, type Direction } from './orientation.ts'

/** Wie weit die Richtung beim Zentrieren vom letzten Nullpunkt entfernt war. */
export interface Drift extends Direction {
  /** Sekunden seit dem letzten Zentrieren. */
  seconds: number
}

/** So lange nach der letzten Nachricht gilt das Handy noch als verbunden. */
const TIMEOUT = 1000
/** So lange zurück wird die längste Lücke gesucht. */
const GAP_WINDOW = 10_000

/** Misst, wie gleichmässig und wie ruhig die Richtung ankommt. Zeiten in Millisekunden. */
export class PhoneStats {
  readonly drifts: Drift[] = []
  private readonly directions = new TimeWindow<Direction>(TIMEOUT)
  private readonly gaps = new TimeWindow<number>(GAP_WINDOW)
  private zero: { time: number; direction: Direction } | null = null

  add(message: PhoneMessage, time: number): void {
    if (message.type === 'aim') {
      const last = this.directions.entries.at(-1)
      if (last) this.gaps.add(time, time - last.time)
      this.directions.add(time, message.direction)
    }
    if (message.type === 'center') {
      const { direction } = message
      if (this.zero) {
        this.drifts.push({
          yaw: angleBetween(this.zero.direction.yaw, direction.yaw),
          pitch: direction.pitch - this.zero.direction.pitch,
          seconds: (time - this.zero.time) / 1000,
        })
      }
      this.zero = { time, direction }
    }
  }

  isConnected(time: number): boolean {
    const last = this.directions.entries.at(-1)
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
}
