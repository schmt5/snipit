import { propAt } from './scenery.ts'
import { personHeight, type Point } from './terrain.ts'

/** Meter pro Sekunde, im Mittel über den ganzen Flug. */
const BULLET_SPEED = 600
/** Distanz mal Körpergrösse in der Szene: Doppelt so weit weg ist eine Person halb so gross. */
const DISTANCE_SCALE = 5200

/** Distanz in Metern bis dorthin, wo eine Person so gross ist. */
export const distanceOf = (height: number) => DISTANCE_SCALE / height

/** Auf diese kurzen Distanzen fällt die Kugel nur wenige Zentimeter, darum fliegt sie im Spiel gerade. */
export const flightSeconds = (metres: number) => metres / BULLET_SPEED

/** Distanz, in der die Kugel auf die Landschaft trifft. Bei einem Turm zählt, wo er steht. */
export const landingDistance = (aim: Point) => distanceOf(personHeight(propAt(aim)?.foot ?? aim.y))
