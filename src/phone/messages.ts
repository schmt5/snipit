import type { Direction } from './orientation.ts'

/**
 * Vom Handy an den Laptop. `center` und `fire` enthalten die Richtung von kurz vor dem Tippen, weil
 * das Tippen das Handy verreisst.
 */
export type PhoneMessage =
  /** Etwa 60-mal pro Sekunde. */
  | { type: 'aim'; direction: Direction }
  /** Die Oberkante zeigt auf die Mitte des Bildschirms. */
  | { type: 'center'; direction: Direction }
  | { type: 'fire'; direction: Direction }
  | { type: 'scope' }

/** Name des Ereignisses auf der Verbindung des Entwicklungsservers. */
export const PHONE_EVENT = 'vierpunkt:handy'
/** Port von `npm run dev:handy`. */
export const PHONE_PORT = 5174
/** Liefert die Adressen, unter denen das Handy den Laptop erreicht. */
export const ADDRESS_PATH = '/handy/adressen'
