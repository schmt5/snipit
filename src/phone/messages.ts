import type { PerBall } from '../rig/balls.ts'
import type { Direction } from './orientation.ts'

/** Mitten der Farbpunkte im Kamerabild, von der Bildmitte aus und in Längen der längeren Bildseite. */
export type Corners = PerBall<{ x: number; y: number }>

/**
 * Vom Handy an den Laptop. Zeiten sind Millisekunden auf der Uhr des Handys. `center` und `fire` enthalten
 * die Richtung von kurz vor dem Tippen, weil das Tippen das Handy verreisst.
 */
export type PhoneMessage =
  /** Etwa 60-mal pro Sekunde. */
  | { type: 'aim'; time: number; direction: Direction }
  /** Die Kamera hat zu dieser Zeit alle vier Farbpunkte gesehen. */
  | { type: 'sight'; time: number; corners: Corners }
  /** Die Kamera zeigt auf die Mitte des Bildschirms. */
  | { type: 'center'; direction: Direction }
  | { type: 'fire'; direction: Direction }
  /** Gewehr in den Anschlag nehmen oder absetzen. */
  | { type: 'raise' }
  /** Taste für die Deckung gedrückt oder losgelassen. */
  | { type: 'duck'; down: boolean }

/** Name des Ereignisses auf der Verbindung des Entwicklungsservers. */
export const PHONE_EVENT = 'vierpunkt:handy'
/** Port von `npm run dev:handy`. */
export const PHONE_PORT = 5174
/** Liefert die Adressen, unter denen das Handy den Laptop erreicht. */
export const ADDRESS_PATH = '/handy/adressen'
