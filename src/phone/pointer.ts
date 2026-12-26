import { WORLD, type Point } from '../game/terrain.ts'
import { Estimate, type Prior } from './estimate.ts'
import type { Corners } from './messages.ts'
import { angleBetween, type Direction } from './orientation.ts'
import { sightingOf } from './sighting.ts'

const CENTER: Point = { x: WORLD.width / 2, y: WORLD.height / 2 }

/** Richtung und ihr geglätteter Verlauf zu einem Zeitpunkt. */
interface Moment {
  /** Sekunden auf der Uhr des Handys. */
  time: number
  direction: Direction
  /** So hinkt eine Kamera mit den Zeiten aus `LAGS` der Bewegung nach. */
  late: Direction[]
}

/** So lange bleibt der Verlauf erhalten. Länger braucht auch auf einem langsamen Handy kein Kamerabild. */
const HISTORY = 1.5
/**
 * Sekunden, um die das Kamerabild nachhinkt: kurz, weil der Zeitpunkt der Aufnahme nur geschätzt ist, und
 * lang, weil viele Handys das Bild stabilisieren. Das lässt sich in Chrome nicht abschalten.
 */
const LAGS = [0.06, 0.4]
/** Nach dieser Pause ohne Farbpunkte beginnt die Schätzung der Lage neu. */
const PAUSE = 2
/**
 * So weit darf ein Kamerabild neben der Erwartung liegen, in Längen der längeren Bildseite. Weiter
 * verschiebt keine Stabilisierung das Bild, dann hat das Gyroskop seinen Nullpunkt verloren.
 */
const LOST = 0.15
/** So weit darf der Nullpunkt wegdriften, bevor er nachgeführt wird. In derselben Einheit. */
const FAR = 0.2

/**
 * Verschiebung des Zielpunkts bei 45 Grad Drehung, in Längen der längeren Bildseite. Das ist die Brennweite
 * der Kamera und ein Zuschlag, weil die Hand beim Drehen mitwandert.
 */
const TURN: Prior = { value: 1, deviation: 0.17, min: 0.6, max: 2 }
/** Lage des Handys und Drift, in Einheiten der Szene. */
const OFFSET: Prior = { value: 0, deviation: 20 }
/** Anteil, mit dem das Bild nachhinkt. Negativ, wenn der geschätzte Zeitpunkt zu früh liegt. */
const LAG: Prior = { value: 0, deviation: 0.25, min: -1, max: 1 }

/** Reihenfolge der geschätzten Werte. Danach folgt der Anteil für jede Zeit in `LAGS`. */
const [TURN_INDEX, X_INDEX, Y_INDEX, LAG_INDEX] = [0, 1, 2, 3]
/** So stark kann sich die Lage in einer Sekunde ändern. */
const OFFSET_CHANGE = 120
/** Nach so vielen Sekunden ist das meiste vergessen, was über Drehung und Nachhinken gelernt wurde. */
const TURN_MEMORY = 36
const LAG_MEMORY = 120
/** Genauigkeit eines Kamerabilds in Einheiten der Szene, bei Bewegung schlechter. */
const SIGHT_DEVIATION = 6
const BLUR_SECONDS = 0.02
/** Sekunden, über die der Abstand zum Bildschirm geglättet wird. */
const SCALE_SMOOTHING = 0.3

/** Weiter zur Seite schneidet der Lauf die Ebene des Bildschirms kaum noch. */
const MAX_ANGLE = 80
const DEGREES = 180 / Math.PI

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const tan = (degrees: number) => Math.tan(clamp(degrees, -MAX_ANGLE, MAX_ANGLE) / DEGREES)
const atan = (slope: number) => Math.atan(slope) * DEGREES

/** Richtung auf dem Weg von `from` (0) nach `to` (1). */
const between = (from: Direction, to: Direction, share: number): Direction => ({
  yaw: from.yaw + angleBetween(from.yaw, to.yaw) * share,
  pitch: from.pitch + (to.pitch - from.pitch) * share,
})

/**
 * Rechnet die Richtung des Handys in einen Punkt der Szene um. Das Gyroskop meldet jede Drehung sofort,
 * bemerkt aber nicht, wenn sich die Hand verschiebt, und läuft mit der Zeit davon. Die Farbpunkte zeigen,
 * wohin das Handy wirklich zeigt, aber verspätet. Aus dem Unterschied lernt der `Pointer` laufend, wie
 * beides zusammenhängt. Ohne Farbpunkte gilt der angenommene Abstand ab dem letzten Zentrieren.
 */
export class Pointer {
  /**
   * Verschiebung bei 45 Grad in Einheiten der Szene, solange noch keine Farbpunkte zu sehen waren. Sie
   * entspricht dem Abstand zum Bildschirm, zu Beginn das Doppelte seiner Breite.
   */
  assumedReach = WORLD.width * 2
  /** So weit lag das letzte Kamerabild neben der Erwartung, in Einheiten der Szene. */
  miss: number | null = null
  private zero: Direction | null = null
  /** Einheiten der Szene auf der Länge des Kamerabilds. */
  private scale: number | null = null
  private seenAt = -Infinity
  private readonly moments: Moment[] = []
  private readonly estimate = new Estimate([TURN, OFFSET, OFFSET, ...LAGS.map(() => LAG)])

  /** Neue Richtung vom Gyroskop. `time` in Sekunden auf der Uhr des Handys. */
  turn(time: number, direction: Direction): void {
    const last = this.moments.at(-1)
    if (last && time < last.time) this.restart()
    // Bis zum ersten Zentrieren gilt die erste Richtung als Mitte
    this.zero ??= direction
    const before = this.moments.at(-1)
    const late = LAGS.map((lag, i) =>
      before
        ? between(before.late[i], direction, 1 - Math.exp((before.time - time) / lag))
        : direction,
    )
    this.moments.push({ time, direction, late })
    while (this.moments[0].time < time - HISTORY) this.moments.shift()
  }

  /** Das Handy zeigt gerade auf die Mitte. Sieht es die Farbpunkte, weiss es das selbst genauer. */
  center(direction: Direction): boolean {
    const now = this.moments.at(-1)?.time ?? 0
    if (now - this.seenAt < PAUSE) return false
    this.aimZero(direction, CENTER)
    return true
  }

  /** Lage der Farbpunkte in einem Kamerabild, das zu dieser Zeit aufgenommen wurde. */
  see(time: number, corners: Corners): void {
    const next = this.moments.findIndex((moment) => moment.time >= time)
    if (next < 1) return
    const [from, to] = [this.moments[next - 1], this.moments[next]]
    const span = to.time - from.time
    const share = (time - from.time) / span
    const direction = between(from.direction, to.direction, share)
    const { point, scale } = sightingOf(corners)
    const expected = this.at(direction)
    const off = Math.hypot(point.x - expected.x, point.y - expected.y)

    const pause = time - this.seenAt
    this.seenAt = time
    if (this.scale === null || pause > PAUSE || off > LOST * this.scale) {
      this.scale = scale
      this.miss = null
      this.aimZero(direction, point)
      return
    }
    this.scale += (scale - this.scale) * (1 - Math.exp(-pause / SCALE_SMOOTHING))

    const { estimate, scale: unit } = this
    estimate.forget(TURN_INDEX, 1 - Math.exp(-pause / TURN_MEMORY))
    LAGS.forEach((_, i) => estimate.forget(LAG_INDEX + i, 1 - Math.exp(-pause / LAG_MEMORY)))
    estimate.loosen(X_INDEX, OFFSET_CHANGE ** 2 * pause)
    estimate.loosen(Y_INDEX, OFFSET_CHANGE ** 2 * pause)

    const now = this.slopeOf(direction)
    const before = this.slopeOf(from.direction)
    const after = this.slopeOf(to.direction)
    const speed = (Math.hypot(after.x - before.x, after.y - before.y) * unit) / span
    const deviation = Math.hypot(SIGHT_DEVIATION, BLUR_SECONDS * speed)
    const late = LAGS.map((_, i) => this.slopeOf(between(from.late[i], to.late[i], share)))
    const weights = (axis: 'x' | 'y') => late.map((slope) => (slope[axis] - now[axis]) * unit)
    this.miss = Math.hypot(
      estimate.observe([now.x * unit, 1, 0, ...weights('x')], point.x - CENTER.x, deviation),
      estimate.observe([now.y * unit, 0, 1, ...weights('y')], point.y - CENTER.y, deviation),
    )

    // Weit neben dem Nullpunkt stimmt die Perspektive nicht mehr. Dorthin führt jede Drift mit der Zeit
    const { values } = estimate
    if (Math.hypot(values[X_INDEX], values[Y_INDEX]) > FAR * unit) {
      this.aimZero(direction, this.at(direction))
    }
  }

  /** Punkt, auf den das Handy in dieser Richtung zeigt. Kann ausserhalb der Szene liegen. */
  at(direction: Direction): Point {
    if (!this.zero) return { ...CENTER }
    const { values } = this.estimate
    const slope = this.slopeOf(direction)
    const reach = this.reach()
    return {
      x: CENTER.x + slope.x * reach + values[X_INDEX],
      y: CENTER.y + slope.y * reach + values[Y_INDEX],
    }
  }

  /** Gelernte Anteile, mit denen das Bild kurz und lang nachhinkt. */
  lags(): number[] {
    return this.estimate.values.slice(LAG_INDEX)
  }

  /** Die Seite auf dem Handy wurde neu geladen: Ihre Uhr und das Gyroskop beginnen von vorne. */
  private restart(): void {
    this.moments.length = 0
    this.zero = null
    this.seenAt = -Infinity
  }

  private reach(): number {
    return this.scale === null ? this.assumedReach : this.scale * this.estimate.values[TURN_INDEX]
  }

  /** Legt den Nullpunkt so, dass das Handy in dieser Richtung auf `point` zeigt. */
  private aimZero(direction: Direction, point: Point): void {
    const reach = this.reach()
    const side = (point.x - CENTER.x) / reach
    const down = (point.y - CENTER.y) / reach / Math.hypot(1, side)
    this.zero = { yaw: direction.yaw - atan(side), pitch: direction.pitch + atan(down) }
    this.estimate.reset(X_INDEX)
    this.estimate.reset(Y_INDEX)
  }

  /** Verschiebung des Zielpunkts gegenüber dem Nullpunkt, bei einem Abstand von 1 zum Bildschirm. */
  private slopeOf(direction: Direction): Point {
    const x = tan(angleBetween(this.zero!.yaw, direction.yaw))
    // Schräg zur Seite ist der Weg bis zum Bildschirm länger
    return { x, y: -Math.hypot(1, x) * tan(direction.pitch - this.zero!.pitch) }
  }
}
