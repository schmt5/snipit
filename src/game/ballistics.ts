import { propAt } from './scenery.ts'
import { personHeight, type Point } from './terrain.ts'

const GRAVITY = 9.81
/** Meter pro Sekunde, im Mittel über den ganzen Flug. Etwas langsam, damit man den Fall gut sieht. */
const BULLET_SPEED = 600
const PERSON_METRES = 1.8
/** Distanz mal Körpergrösse in der Szene: Doppelt so weit weg ist eine Person halb so gross. */
const DISTANCE_SCALE = 9000

/** Auf diese Distanz ist das Zielfernrohr eingeschossen, hier trifft der Schuss genau die Mitte. */
export const ZERO_METRES = 150

/** Distanz in Metern bis dorthin, wo eine Person so gross ist. */
export const distanceOf = (height: number) => DISTANCE_SCALE / height

export const flightSeconds = (metres: number) => metres / BULLET_SPEED

/** So weit unter der Mitte des Fadenkreuzes trifft der Schuss, in Einheiten der Szene. */
export function dropAt(metres: number): number {
  const fall = (distance: number) => (GRAVITY / 2) * flightSeconds(distance) ** 2
  // Das eingeschossene Zielfernrohr hebt den Lauf leicht an, das gleicht den Fall bis zur Nulldistanz aus
  const raised = (fall(ZERO_METRES) / ZERO_METRES) * metres
  const unitsPerMetre = DISTANCE_SCALE / metres / PERSON_METRES
  return Math.max(0, fall(metres) - raised) * unitsPerMetre
}

/** Lage der Kugel in dieser Distanz, wenn das Fadenkreuz beim Schuss auf `aim` zeigt. */
export const bulletAt = (aim: Point, metres: number): Point => ({ x: aim.x, y: aim.y + dropAt(metres) })

const groundDistance = (y: number) => distanceOf(personHeight(y))
/** Weiter hinten ist im Spiel alles gleich weit weg. */
const FARTHEST = groundDistance(-Infinity)

/** Schrittweite entlang der Flugbahn in Metern. Die Kugel fällt darin weniger als einen Bildpunkt. */
const STRIDE = 2

/** Distanz, in der die Kugel auf die Landschaft trifft. Folgt ihr dafür Schritt um Schritt. */
export function landingDistance(aim: Point): number {
  let y = NaN
  let foot: number | undefined
  for (let metres = STRIDE; metres < FARTHEST; metres += STRIDE) {
    const point = bulletAt(aim, metres)
    const ground = groundDistance(point.y)
    if (ground <= metres) return ground
    // Bei einem Turm zählt, wo er steht, nicht wie hoch oben die Kugel trifft.
    // Bis zur Nulldistanz bleibt die Kugel im Bild an derselben Stelle
    if (point.y !== y) foot = propAt(point)?.foot
    y = point.y
    if (foot === undefined) continue
    const object = groundDistance(foot)
    if (object <= metres && object > metres - STRIDE) return object
  }
  return FARTHEST
}
