import type { AimSource } from '../game/aimSource.ts'
import { scopeAmount, STEP, type Input } from '../game/game.ts'
import { toAimArea, WORLD, type Point } from '../game/terrain.ts'
import type { PhoneMessage } from './messages.ts'
import type { Direction } from './orientation.ts'
import { Pointer } from './pointer.ts'

/** Breite des ganzen Bildschirms. Gilt für ein MacBook mit 14 Zoll. */
export const SCREEN_WIDTH_CM = 30
const CENTER: Point = { x: WORLD.width / 2, y: WORLD.height / 2 }

/** Glättet Zittern und ungleichmässig eintreffende Daten. In Sekunden. */
const LAG = 0.035
/**
 * Sekunden, in denen das Fadenkreuz dorthin wandert, wohin das Handy zeigt: nach dem Zielfernrohr und wenn
 * die Farbpunkte eine Abweichung zeigen.
 */
const RETURN = 0.15

export interface PhoneAimSettings {
  /** Vom Handy bis zum Bildschirm. Gilt nur, bis das Handy die Farbpunkte zum ersten Mal sieht. */
  distanceCm: number
  /** So viel langsamer bewegt sich der Zielpunkt im Zielfernrohr. */
  scopeDamping: number
}

export const DEFAULT_SETTINGS: PhoneAimSettings = { distanceCm: 60, scopeDamping: 4 }

/** Macht aus den Nachrichten des Handys einen Zielpunkt. Kennt weder Browser noch Verbindung. */
export class PhoneAim implements AimSource {
  settings: PhoneAimSettings
  /** Breite der Szene auf dem Bildschirm. In einem Fenster ist sie kleiner als im Vollbild. */
  sceneWidthCm = SCREEN_WIDTH_CM
  readonly pointer = new Pointer()
  private direction: Direction | null = null
  /** Richtung im letzten Takt. */
  private before: Direction | null = null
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
        this.pointer.turn(message.time / 1000, message.direction)
        break
      case 'sight':
        this.pointer.see(message.time / 1000, message.corners)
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

  read(_seconds: number, zoom: number): Input {
    const scoped = scopeAmount(zoom)
    const gain = this.settings.scopeDamping ** -scoped
    this.pointer.assumedReach = (this.settings.distanceCm * WORLD.width) / this.sceneWidthCm
    const pointed = this.pointAt(this.direction)
    const turnedFrom = this.pointAt(this.before)
    this.before = this.direction

    // Drehungen wirken sofort, im Zielfernrohr gedämpft. Verschiebt sich die Hand, merken das nur die
    // Farbpunkte. Das gleicht sich ohne Zielfernrohr weich aus. Im Zielfernrohr stört es beim Halten
    const back = (1 - scoped) * (1 - Math.exp(-STEP / RETURN))
    this.hand.x += (pointed.x - turnedFrom.x) * gain
    this.hand.y += (pointed.y - turnedFrom.y) * gain
    this.hand.x += (pointed.x - this.hand.x) * back
    this.hand.y += (pointed.y - this.hand.y) * back
    if (scoped > 0) this.hand = toAimArea(this.hand)

    const follow = 1 - Math.exp(-STEP / LAG)
    this.barrel.x += (this.hand.x - this.barrel.x) * follow
    this.barrel.y += (this.hand.y - this.barrel.y) * follow

    const aim = { ...this.barrel }
    if (this.shot) {
      const shot = this.pointAt(this.shot)
      aim.x = this.hand.x + (shot.x - pointed.x) * gain
      aim.y = this.hand.y + (shot.y - pointed.y) * gain
    }
    const input = { aim: toAimArea(aim), fire: this.fire, toggleScope: this.toggleScope }
    this.shot = null
    this.fire = false
    this.toggleScope = false
    return input
  }

  private center(direction: Direction): void {
    if (!this.pointer.center(direction)) return
    this.before = this.direction
    this.hand = { ...CENTER }
    this.barrel = { ...CENTER }
  }

  private pointAt(direction: Direction | null): Point {
    return direction ? this.pointer.at(direction) : CENTER
  }
}
