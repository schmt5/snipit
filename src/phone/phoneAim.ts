import type { AimSource } from '../game/aimSource.ts'
import { SCOPE_ZOOM, STEP, type Input } from '../game/game.ts'
import { WORLD, type Point } from '../game/island.ts'
import type { PhoneMessage } from './messages.ts'
import { angleBetween, type Direction } from './orientation.ts'

/** Breite des ganzen Bildschirms. Gilt für ein MacBook mit 14 Zoll. */
export const SCREEN_WIDTH_CM = 30
const CENTER: Point = { x: WORLD.width / 2, y: WORLD.height / 2 }

/** Glättet Zittern und ungleichmässig eintreffende Daten. In Sekunden. */
const LAG = 0.035
/** Sekunden, in denen das Fadenkreuz nach dem Zielfernrohr wieder dorthin wandert, wohin das Handy zeigt. */
const RETURN = 0.15
/** Weiter zur Seite schneidet der Lauf die Ebene des Bildschirms kaum noch. */
const MAX_ANGLE = 80

export interface PhoneAimSettings {
  /** Vom Handy bis zum Bildschirm. */
  distanceCm: number
  /** So viel langsamer bewegt sich der Zielpunkt im Zielfernrohr. */
  scopeDamping: number
}

export const DEFAULT_SETTINGS: PhoneAimSettings = { distanceCm: 60, scopeDamping: 4 }

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const tan = (degrees: number) => Math.tan((clamp(degrees, -MAX_ANGLE, MAX_ANGLE) * Math.PI) / 180)

/** Rechnet die Richtung des Handys in einen Zielpunkt um. Kennt weder Browser noch Verbindung. */
export class PhoneAim implements AimSource {
  settings: PhoneAimSettings
  /** Breite der Szene auf dem Bildschirm. In einem Fenster ist sie kleiner als im Vollbild. */
  sceneWidthCm = SCREEN_WIDTH_CM
  private direction: Direction | null = null
  private zero: Direction | null = null
  /** Wohin das Handy zeigt. Kann ausserhalb der Szene liegen. */
  private pointed: Point = { ...CENTER }
  private hand: Point = { ...CENTER }
  private barrel: Point = { ...CENTER }
  private shot: Direction | null = null
  private fire = false
  private toggleScope = false

  constructor(settings = DEFAULT_SETTINGS) {
    this.settings = settings
  }

  receive(message: PhoneMessage): void {
    switch (message.type) {
      case 'aim':
        this.direction = message.direction
        // Bis zum ersten Zentrieren gilt die erste Richtung als Mitte
        this.zero ??= message.direction
        break
      case 'center':
        this.center(message.direction)
        break
      case 'fire':
        this.fire = true
        this.shot = message.direction
        break
      case 'scope':
        this.toggleScope = !this.toggleScope
    }
  }

  /** Abzug ohne Handy, zum Beispiel mit der Maus. */
  pressTrigger(): void {
    this.fire = true
  }

  pressScope(): void {
    this.toggleScope = !this.toggleScope
  }

  /** Abweichung vom Nullpunkt in Grad. */
  offset(direction: Direction): Direction | null {
    if (!this.zero) return null
    return {
      yaw: angleBetween(this.zero.yaw, direction.yaw),
      pitch: direction.pitch - this.zero.pitch,
    }
  }

  read(_seconds: number, zoom: number): Input {
    const scoped = Math.log(zoom) / Math.log(SCOPE_ZOOM)
    const gain = this.settings.scopeDamping ** -scoped
    const before = this.pointed
    if (this.direction) this.pointed = this.pointAt(this.direction)

    // Im Zielfernrohr zählt nur die gedämpfte Bewegung, ohne Zielfernrohr die Richtung selbst
    const back = (1 - scoped) * (1 - Math.exp(-STEP / RETURN))
    this.hand.x += (this.pointed.x - before.x) * gain
    this.hand.y += (this.pointed.y - before.y) * gain
    this.hand.x += (this.pointed.x - this.hand.x) * back
    this.hand.y += (this.pointed.y - this.hand.y) * back
    if (scoped > 0) this.hand = toWorld(this.hand)

    const follow = 1 - Math.exp(-STEP / LAG)
    this.barrel.x += (this.hand.x - this.barrel.x) * follow
    this.barrel.y += (this.hand.y - this.barrel.y) * follow

    const aim = { ...this.barrel }
    if (this.shot) {
      const shot = this.pointAt(this.shot)
      aim.x = this.hand.x + (shot.x - this.pointed.x) * gain
      aim.y = this.hand.y + (shot.y - this.pointed.y) * gain
    }
    const input = { aim: toWorld(aim), fire: this.fire, toggleScope: this.toggleScope }
    this.shot = null
    this.fire = false
    this.toggleScope = false
    return input
  }

  private center(direction: Direction): void {
    this.zero = direction
    this.pointed = { ...CENTER }
    this.hand = { ...CENTER }
    this.barrel = { ...CENTER }
  }

  /** Punkt, an dem die Verlängerung des Handys den Bildschirm trifft. */
  private pointAt(direction: Direction): Point {
    const offset = this.offset(direction)
    if (!offset) return { ...CENTER }
    const reach = (this.settings.distanceCm * WORLD.width) / this.sceneWidthCm
    const side = tan(offset.yaw)
    return {
      x: CENTER.x + reach * side,
      // Schräg zur Seite ist der Weg bis zum Bildschirm länger
      y: CENTER.y - reach * Math.hypot(1, side) * tan(offset.pitch),
    }
  }
}

const toWorld = ({ x, y }: Point): Point => ({
  x: clamp(x, 0, WORLD.width),
  y: clamp(y, 0, WORLD.height),
})
