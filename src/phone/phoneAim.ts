import type { AimSource } from '../game/aimSource.ts'
import { STEP, type Input } from '../game/game.ts'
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
 * Sekunden, in denen das Korn dorthin wandert, wohin das Handy zeigt, wenn die Farbpunkte eine Abweichung
 * zeigen. Im Anschlag langsamer, sonst wäre das Rauschen der Kamera zu sehen.
 */
const RETURN = 0.15
const RETURN_AIMING = 0.6

export interface PhoneAimSettings {
  /** Vom Handy bis zum Bildschirm. Gilt nur, bis das Handy die Farbpunkte zum ersten Mal sieht. */
  distanceCm: number
}

export const DEFAULT_SETTINGS: PhoneAimSettings = { distanceCm: 60 }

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
  private toggleAim = false
  /** Ob die Taste für die Deckung auf dem Handy gedrückt ist. */
  duck = false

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
      case 'duck':
        this.duck = message.down
        break
      case 'raise':
        this.pressAim()
    }
  }

  /** Abzug ohne Handy, zum Beispiel mit der Maus. */
  pressTrigger(): void {
    this.fire = true
  }

  pressAim(): void {
    this.toggleAim = !this.toggleAim
  }

  read(_seconds: number, raise: number): Input {
    this.pointer.assumedReach = (this.settings.distanceCm * WORLD.width) / this.sceneWidthCm
    const pointed = this.pointAt(this.direction)
    const turnedFrom = this.pointAt(this.before)
    this.before = this.direction

    // Drehungen wirken sofort und immer gleich stark: Das Korn liegt dort, wohin das Handy zeigt. Verschiebt
    // sich die Hand, merken das nur die Farbpunkte. Das gleicht sich weich aus
    const back = 1 - Math.exp(-STEP / (RETURN + (RETURN_AIMING - RETURN) * raise))
    this.hand.x += pointed.x - turnedFrom.x
    this.hand.y += pointed.y - turnedFrom.y
    this.hand.x += (pointed.x - this.hand.x) * back
    this.hand.y += (pointed.y - this.hand.y) * back

    const follow = 1 - Math.exp(-STEP / LAG)
    this.barrel.x += (this.hand.x - this.barrel.x) * follow
    this.barrel.y += (this.hand.y - this.barrel.y) * follow

    const pointer = { ...this.barrel }
    if (this.shot) {
      const shot = this.pointAt(this.shot)
      pointer.x = this.hand.x + shot.x - pointed.x
      pointer.y = this.hand.y + shot.y - pointed.y
    }
    const input = { pointer: toAimArea(pointer), fire: this.fire, toggleAim: this.toggleAim, duck: this.duck }
    this.shot = null
    this.fire = false
    this.toggleAim = false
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
