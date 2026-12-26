/** So lange braucht ein Bild mindestens von der Aufnahme bis hierher. Geschätzt, in Millisekunden. */
const CAMERA_DELAY = 60
/** So viel darf sich der Abstand der beiden Uhren pro Bild ändern. */
const CLOCK_CHANGE = 0.05
/** Bei einem grösseren Sprung hat die Kamera ihre Uhr neu gestellt. */
const CLOCK_JUMP = 1000

/**
 * Schätzt, wann ein Kamerabild aufgenommen wurde. Sein Zeitstempel ist genau, stammt aber von einer Uhr mit
 * unbekanntem Nullpunkt. Das Bild, das am schnellsten ankam, verrät den Abstand zur eigenen Uhr am besten.
 * Alle Zeiten in Millisekunden.
 */
export class FrameClock {
  private offset = Infinity

  capturedAt(timestamp: number, arrived: number): number {
    const offset = arrived - timestamp
    const jumped = Math.abs(offset - this.offset) > CLOCK_JUMP
    this.offset = jumped ? offset : Math.min(offset, this.offset + CLOCK_CHANGE)
    return timestamp + this.offset - CAMERA_DELAY
  }
}
