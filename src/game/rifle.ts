import { easeRaise, RELOAD_SECONDS, type Game } from './game.ts'
import { mix, shade } from './pen.ts'
import { smooth } from './falls.ts'
import { WORLD, type Point } from './terrain.ts'

/**
 * Repetiergewehr aus dem Ersten Weltkrieg als einfaches räumliches Modell, in Metern. Der Nullpunkt ist die
 * Spitze des Korns, `x` zeigt nach rechts, `y` nach oben, `z` nach vorne. Auf `x = y = 0` liegt die
 * Visierlinie: Beim Zielen schaut das Auge genau daran entlang, darum decken sich Kimme und Korn.
 */
type Vec = readonly [x: number, y: number, z: number]

/** Abstand vom Auge zum Bildschirm, in Einheiten der Szene. */
const FOCAL = 1600
const EYE = { x: WORLD.width / 2, y: WORLD.height / 2 }
/** Vom Auge bis zum Korn. */
const EYE_TO_FRONT = 0.95
/** Näher am Auge wird nichts gezeichnet. */
const NEAR = 0.05

const WOOD = '#87572f'
const STEEL = '#5b6165'
const DARK_STEEL = '#3f4448'
const SIGHT = '#24272a'
const BRASS = '#c79f45'
const SKIN = '#c98f6b'
const SLEEVE = '#6d6a4c'

/** Zeitpunkte beim Nachladen, in Sekunden nach dem Schuss. Der Ton verwendet dieselben. */
export const BOLT = { up: 0.62, back: 0.78, insert: 1.08, forward: 1.3, down: 1.46 }
const LOWER = { from: 0.34, to: 0.62 }
const RAISE_AT = 1.56
const MOVE_SECONDS = 0.13
/** So weit gleitet der Verschluss zurück. */
const BOLT_TRAVEL = 0.1

/** Zustand des Nachladens, alle Werte von 0 bis 1. */
export interface Reload {
  /** Gewehr abgesetzt und zur Seite gekippt. */
  lowered: number
  /** Kammergriff aufgedreht. */
  turned: number
  /** Verschluss zurückgezogen. */
  opened: number
  /** Hand am Verschluss statt am Griff. */
  hand: number
}

const ramp = (time: number, from: number, to: number) => smooth(Math.min(1, Math.max(0, (time - from) / (to - from))))

export function reloadAt(sinceShot: number): Reload {
  const during = (from: number, to: number) => ramp(sinceShot, from, from + MOVE_SECONDS) - ramp(sinceShot, to, to + MOVE_SECONDS)
  return {
    lowered: ramp(sinceShot, LOWER.from, LOWER.to) - ramp(sinceShot, RAISE_AT, RELOAD_SECONDS),
    turned: during(BOLT.up, BOLT.down),
    opened: during(BOLT.back, BOLT.forward),
    hand: ramp(sinceShot, LOWER.from, BOLT.up) - ramp(sinceShot, BOLT.down + MOVE_SECONDS, RELOAD_SECONDS),
  }
}

/** Fläche oder rundes Glied, fertig auf den Bildschirm gerechnet. Kommt in der Reihenfolge des Zeichnens. */
export type Piece =
  | { kind: 'face'; points: Point[]; fill: string }
  | { kind: 'line'; points: Point[]; width: number }
  | { kind: 'limb'; from: Point; to: Point; widths: [number, number]; fill: string }

export interface Rifle {
  pieces: Piece[]
  /** Spitze des Korns und Mündung auf dem Bildschirm. */
  front: Point
  muzzle: Point
  /** Grösse eines Meters an der Mündung. */
  muzzleScale: number
}

const add = (a: Vec, b: Vec, factor = 1): Vec => [a[0] + b[0] * factor, a[1] + b[1] * factor, a[2] + b[2] * factor]
const normalize = (a: Vec): Vec => {
  const length = Math.hypot(...a)
  return [a[0] / length, a[1] / length, a[2] / length]
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const turn = (a: number, b: number, angle: number) => [
  a * Math.cos(angle) - b * Math.sin(angle),
  a * Math.sin(angle) + b * Math.cos(angle),
]

/** Punkt am Schaft, um den das Gewehr beim Rückstoss und beim Nachladen kippt. */
const PIVOT: Vec = [0, -0.06, -0.8]

/** So weit rückt das Gewehr beim Nachladen vor, damit der Verschluss zu sehen ist. */
const RELOADING: Vec = [0.06, 0.05, 0.22]

/** Rechnet Punkte des Gewehrs in den Raum vor dem Auge um. */
function placer(game: Game, hidden: number): (point: Vec) => Vec {
  const { pointer, drift, sinceShot } = game
  const { lowered } = reloadAt(sinceShot)
  const raised = easeRaise(game.raise) * (1 - lowered)
  const target = normalize([(pointer.x - EYE.x) / FOCAL, (EYE.y - pointer.y) / FOCAL, 1])

  // An der Hüfte bleibt der Kolben unten im Bild, egal wohin der Lauf zeigt
  const across = pointer.x / WORLD.width
  const down = pointer.y / WORLD.height
  const hip: Vec = [lerp(0.3, 0, across), lerp(-0.2, -0.1, down), 0.36]
  const offset = add(add([0, -0.5 * hidden, 0], hip, 1 - raised), RELOADING, lowered)

  // Bei schnellen Bewegungen hinkt der Kolben dem Korn nach
  const lag = (speed: number) => 0.014 * Math.tanh(speed / 1500)
  const kick = sinceShot < 1 ? (sinceShot / 0.05) * Math.exp(1 - sinceShot / 0.05) : 0
  const pitch = 0.075 * kick + 0.1 * lowered
  const roll = -0.45 * lowered - 0.03 * kick * Math.sign(game.kickSide)

  const forward = target
  const right = normalize([forward[2], 0, -forward[0]])
  const up: Vec = [
    forward[1] * right[2] - forward[2] * right[1],
    forward[2] * right[0] - forward[0] * right[2],
    forward[0] * right[1] - forward[1] * right[0],
  ]
  const origin = add(offset, target, EYE_TO_FRONT - 0.035 * kick)

  return ([x, y, z]) => {
    let [px, py, pz] = [x + lag(drift.x) * z, y - lag(drift.y) * z, z]
    ;[px, py] = turn(px - PIVOT[0], py - PIVOT[1], roll)
    ;[pz, py] = turn(pz - PIVOT[2], py, pitch)
    const [ax, ay, az] = [px + PIVOT[0], py + PIVOT[1], pz + PIVOT[2]]
    return add(add(add(origin, right, ax), up, ay), forward, az)
  }
}

const project = ([x, y, z]: Vec): Point => ({ x: EYE.x + (x / z) * FOCAL, y: EYE.y - (y / z) * FOCAL })

/** Querschnitt an der Stelle `z`: Mitte, halbe Breite und Höhe. `corners` unter 1 macht ihn kantiger. */
type Ring = readonly [z: number, y: number, rx: number, ry: number]

/** Licht von links oben, etwas von hinten. */
const LIGHT = normalize([-0.55, 0.8, -0.35])

class Builder {
  readonly pieces: Piece[] = []
  private readonly place: (point: Vec) => Vec

  constructor(place: (point: Vec) => Vec) {
    this.place = place
  }

  /**
   * Körper aus Querschnitten von vorne nach hinten. `cap` zeichnet die Fläche am hinteren Ende. Ohne sie geht
   * dort das nächste Teil weiter.
   */
  loft(rings: Ring[], color: string, { sides = 12, corners = 1, cap = false } = {}): void {
    const outline = (ring: Ring): Vec[] =>
      Array.from({ length: sides }, (_, i) => {
        const angle = ((i + 0.5) / sides) * 2 * Math.PI
        const round = (value: number) => Math.sign(value) * Math.abs(value) ** corners
        return this.place([round(Math.sin(angle)) * ring[2], ring[1] + round(Math.cos(angle)) * ring[3], ring[0]])
      })
    this.solid(rings.map(outline), color, cap)
  }

  /** Verbindet gleich lange Umrisse. Gezeichnet werden nur die Seiten, die zum Auge zeigen. */
  private solid(outlines: Vec[][], color: string, cap: boolean): void {
    for (let i = 1; i < outlines.length; i++) {
      const clipped = clip(outlines[i - 1], outlines[i])
      if (!clipped) return
      const [far, near] = clipped
      const count = far.length
      const quads = far.map((_, j) => [far[j], far[(j + 1) % count], near[(j + 1) % count], near[j]])
      const visible = quads.map((quad) => facesEye(quad))
      quads.forEach((quad, j) => {
        if (visible[j]) this.face(quad, color)
      })
      // Umriss: Kanten zwischen sichtbaren und verdeckten Seiten
      quads.forEach((_, j) => {
        if (visible[j] !== visible[(j + count - 1) % count]) this.line([far[j], near[j]])
      })
      if (cap && i === outlines.length - 1 && facesEye(near)) {
        this.face(near, color)
        this.line([...near, near[0]])
      }
    }
  }

  /** Dünnes Blech quer zum Lauf. */
  plate(points: [x: number, y: number][], z: number, color: string): void {
    const corners = points.map(([x, y]) => this.place([x, y, z]))
    if (corners.some((corner) => corner[2] < NEAR)) return
    this.pieces.push({ kind: 'face', points: corners.map(project), fill: color })
    this.line([...corners, corners[0]])
  }

  limb(from: Vec, to: Vec, radii: [number, number], color: string): void {
    const [a, b] = [this.place(from), this.place(to)]
    if (a[2] < NEAR || b[2] < NEAR) return
    const width = (radius: number, depth: number) => (2 * radius * FOCAL) / depth
    this.pieces.push({
      kind: 'limb',
      from: project(a),
      to: project(b),
      widths: [width(radii[0], a[2]), width(radii[1], b[2])],
      fill: color,
    })
  }

  private face(corners: Vec[], color: string): void {
    const light = normalOf(corners).reduce((sum, value, i) => sum + value * LIGHT[i], 0)
    this.pieces.push({ kind: 'face', points: corners.map(project), fill: shade(color, light * 0.42 - 0.12) })
  }

  private line(corners: Vec[]): void {
    const depth = corners.reduce((sum, corner) => sum + corner[2], 0) / corners.length
    this.pieces.push({ kind: 'line', points: corners.map(project), width: Math.min(3.4, 1.1 / depth) })
  }
}

function normalOf(corners: Vec[]): Vec {
  // Über die Diagonalen, damit auch zusammenlaufende Seiten eine Richtung haben
  const [a, b] = [add(corners[2], corners[0], -1), add(corners[3] ?? corners[1], corners[1], -1)]
  const normal: Vec = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  return Math.hypot(...normal) === 0 ? [0, 0, -1] : normalize(normal)
}

const facesEye = (corners: Vec[]) => {
  const normal = normalOf(corners)
  return normal[0] * corners[0][0] + normal[1] * corners[0][1] + normal[2] * corners[0][2] < 0
}

/** Schneidet ab, was zu nah am Auge liegt. `null`, wenn nichts übrig bleibt. */
function clip(far: Vec[], near: Vec[]): [Vec[], Vec[]] | null {
  if (far.some((point) => point[2] <= NEAR)) return null
  const cut = near.map((point, i) => {
    if (point[2] >= NEAR) return point
    const start = far[i]
    const t = (start[2] - NEAR) / (start[2] - point[2])
    return add(start, add(point, start, -1), t)
  })
  return [far, cut]
}

const REAR_SIGHT = -0.5

/** Gewehr mit Händen, wie es im Bild liegt. `hidden` von 0 bis 1 schiebt es nach unten aus dem Bild. */
export function rifleOf(game: Game, hidden = 0): Rifle {
  const place = placer(game, hidden)
  const build = new Builder(place)
  const { turned, opened, hand } = reloadAt(game.sinceShot)

  // Linker Arm und Handfläche liegen unter dem Schaft
  build.limb([-0.17, -0.3, -0.62], [-0.05, -0.135, -0.37], [0.05, 0.036], SLEEVE)
  build.limb([-0.045, -0.125, -0.365], [-0.004, -0.092, -0.31], [0.03, 0.034], SKIN)

  build.loft([[0.05, -0.026, 0.0085, 0.0085], [-0.08, -0.026, 0.009, 0.009]], DARK_STEEL)
  build.loft([[0.014, -0.0165, 0.0055, 0.0045], [-0.014, -0.0165, 0.0055, 0.0045]], DARK_STEEL, { sides: 4, corners: 0.6, cap: true })
  // Dachkorn
  build.plate([[-0.0046, -0.0125], [0.0046, -0.0125], [0.0014, 0], [-0.0014, 0]], 0, SIGHT)
  // Heller Punkt an der Spitze, sonst verschwindet das Korn vor dunkler Kleidung
  build.plate([[-0.0029, -0.006], [0.0029, -0.006], [0.0014, 0], [-0.0014, 0]], 0, '#f3e7c0')

  const stock = { corners: 0.75, sides: 16 }
  build.loft([[-0.075, -0.05, 0.015, 0.018], [-0.09, -0.052, 0.018, 0.021], [-0.3, -0.056, 0.021, 0.024], [-0.56, -0.062, 0.024, 0.028]], WOOD, stock)
  build.loft([[-0.075, -0.026, 0.009, 0.009], [-0.27, -0.026, 0.0105, 0.0105]], DARK_STEEL)
  build.loft([[-0.115, -0.045, 0.021, 0.03], [-0.13, -0.045, 0.021, 0.03]], STEEL, stock)
  // Handschutz über dem Lauf
  build.loft([[-0.27, -0.036, 0.019, 0.0145], [-0.45, -0.038, 0.021, 0.017]], shade(WOOD, 0.08), stock)
  build.loft([[-0.265, -0.048, 0.0235, 0.0285], [-0.283, -0.048, 0.0235, 0.0285]], STEEL, stock)
  // Finger der linken Hand greifen um den Schaft
  for (const z of [-0.3, -0.322, -0.344, -0.366]) build.limb([0.018, -0.088, z], [0.027, -0.056, z], [0.0115, 0.0095], SKIN)
  build.limb([-0.026, -0.082, -0.36], [-0.027, -0.05, -0.318], [0.0125, 0.0105], SKIN)

  // Kimme
  build.loft([[-0.44, -0.027, 0.011, 0.007], [-0.53, -0.029, 0.0115, 0.009]], DARK_STEEL, { sides: 8, corners: 0.6, cap: true })
  build.plate(
    [[-0.0115, -0.022], [0.0115, -0.022], [0.0135, -0.004], [0.0125, 0.0004], [0.0078, 0.0004], [0.0022, -0.0095], [-0.0022, -0.0095], [-0.0078, 0.0004], [-0.0125, 0.0004], [-0.0135, -0.004]],
    REAR_SIGHT,
    SIGHT,
  )

  build.loft([[-0.55, -0.074, 0.025, 0.029], [-0.74, -0.08, 0.027, 0.033], [-0.84, -0.086, 0.023, 0.026]], WOOD, stock)
  // Hülse mit offenem Fenster, sobald der Verschluss zurück ist
  build.loft([[-0.545, -0.044, 0.0145, 0.0145], [-0.6, -0.045, 0.0155, 0.0155]], STEEL, { cap: true })
  build.loft([[-0.6, -0.054, 0.0155, 0.01], [-0.69, -0.054, 0.0155, 0.01]], shade(STEEL, -0.35))
  const back = -BOLT_TRAVEL * opened
  const boltFront = -0.6 + back
  build.loft([[boltFront, -0.045, 0.009, 0.009], [-0.7 + back, -0.045, 0.009, 0.009]], shade(STEEL, 0.28))
  build.loft([[-0.69, -0.047, 0.0155, 0.0145], [-0.725, -0.047, 0.0155, 0.0145]], STEEL, { cap: true })
  build.loft([[-0.725, -0.045, 0.009, 0.009], [-0.775 + back, -0.045, 0.01, 0.01], [-0.8 + back, -0.045, 0.0075, 0.0075]], shade(STEEL, 0.1), { cap: true })

  // Kammergriff: liegt rechts an, aufgedreht steht er nach oben ab
  const angle = lerp(-0.62, 0.5, turned)
  const reach = (length: number): Vec => [Math.cos(angle) * length, -0.045 + Math.sin(angle) * length, -0.752 + back]
  build.limb(reach(0.008), reach(0.05), [0.0052, 0.0052], shade(STEEL, 0.1))
  build.limb(reach(0.052), reach(0.054), [0.0105, 0.0105], shade(STEEL, 0.2))

  build.loft([[-0.84, -0.086, 0.023, 0.026], [-0.93, -0.098, 0.022, 0.028], [-1.15, -0.125, 0.024, 0.05]], WOOD, stock)

  // Rechte Hand: am Griff, beim Nachladen am Kammergriff
  const knob = reach(0.056)
  const grip: Vec = [0.028, -0.095, -0.9]
  const palm: Vec = [lerp(grip[0], knob[0] + 0.022, hand), lerp(grip[1], knob[1] - 0.012, hand), lerp(grip[2], knob[2] - 0.03, hand)]
  build.limb(add(palm, [0.13, -0.2, -0.16]), add(palm, [0.03, -0.035, -0.03]), [0.05, 0.034], SLEEVE)
  build.limb(add(palm, [0.02, -0.022, -0.02]), palm, [0.03, 0.029], SKIN)
  if (hand > 0.5) {
    for (const [dx, dz] of [[-0.026, 0.03], [-0.03, 0.008]]) build.limb(add(palm, [0, 0.008, dz]), add(palm, [dx, 0.018, dz]), [0.012, 0.0095], SKIN)
  }

  const muzzle = place([0, -0.026, 0.06])
  const pieces = [...build.pieces, ...caseOf(game.sinceShot, place)]
  return { pieces, front: project(place([0, 0, 0])), muzzle: project(muzzle), muzzleScale: FOCAL / muzzle[2] }
}

const CASE_SECONDS = 0.55

/** Leere Hülse, die beim Öffnen nach rechts wegfliegt. */
function caseOf(sinceShot: number, place: (point: Vec) => Vec): Piece[] {
  const age = sinceShot - BOLT.back - MOVE_SECONDS * 0.8
  if (age < 0 || age > CASE_SECONDS) return []
  const center: Vec = [0.02 + age * 0.55, -0.02 + age * 0.75 - 2.6 * age * age, -0.66 - age * 0.05]
  const [dx, dy] = [Math.cos(age * 16) * 0.022, Math.sin(age * 16) * 0.022]
  const [a, b] = [place(add(center, [-dx, -dy, 0.006])), place(add(center, [dx, dy, -0.006]))]
  if (a[2] < NEAR || b[2] < NEAR) return []
  const width = (depth: number) => (0.012 * FOCAL) / depth
  return [{ kind: 'limb', from: project(a), to: project(b), widths: [width(a[2]) * 0.8, width(b[2])], fill: mix(BRASS, '#ffffff', 0.15) }]
}
