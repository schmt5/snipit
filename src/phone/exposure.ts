/** Korrekturen der Belichtung in Blendenstufen, die der Reihe nach probiert werden. */
const STEPS = [0, -1, -2, -3]
/** Millisekunden, bis die nächste Stufe an die Reihe kommt. Eine bewährte Stufe bleibt länger. */
const TRY = 800
const KEEP = 2500

/**
 * Sucht eine Belichtung, bei der die Farbpunkte zu sehen sind. In einem dunklen Zimmer belichtet die Kamera
 * so lange, dass die leuchtenden Punkte weiss werden. Zeiten in Millisekunden.
 */
export class ExposureSearch {
  private step = 0
  private since = -Infinity
  private proven = false

  /** Gibt eine neue Korrektur zurück, wenn es Zeit für die nächste Stufe ist, sonst `null`. */
  next(time: number, sighted: boolean): number | null {
    if (sighted || this.since === -Infinity) {
      this.since = time
      this.proven = sighted
      return null
    }
    if (time - this.since < (this.proven ? KEEP : TRY)) return null
    this.since = time
    this.proven = false
    this.step = (this.step + 1) % STEPS.length
    return STEPS[this.step]
  }
}
