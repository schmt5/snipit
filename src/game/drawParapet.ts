import { createRandom } from '../random.ts'
import { drawSack } from './buildings.ts'
import { drawStill, type Frame } from './drawTerrain.ts'
import { easeRaise } from './game.ts'
import { Pen, type Prop } from './pen.ts'
import { WORLD } from './terrain.ts'

type Context = CanvasRenderingContext2D

const SACK = { width: 236, height: 96 }
/** Oberkante der eigenen Deckung, aufrecht und geduckt. */
const TOP = { standing: WORLD.height - 26, ducked: 170 }

let wall: Prop | null = null

/** Mauer aus Sandsäcken, die Oberkante liegt bei 0. */
function createWall(): Prop {
  const random = createRandom(77)
  const pen = new Pen(3)
  const rows = 11
  // Dunkler Grund, sonst schaut zwischen den Säcken die Landschaft durch
  const [right, bottom] = [WORLD.width + SACK.width, rows * SACK.height * 0.86]
  pen.fill([[{ x: -SACK.width, y: 48 }, { x: right, y: 48 }, { x: right, y: bottom }, { x: -SACK.width, y: bottom }]], '#5e4c34')
  for (let row = rows - 1; row >= 0; row--) {
    const shift = row % 2 ? 0.5 : 0
    for (let i = -1; i < WORLD.width / SACK.width + 1; i++) {
      const x = (i + shift + 0.5) * SACK.width * 0.95 + (random() - 0.5) * 14
      drawSack(pen, x, (row + 0.5) * SACK.height * 0.86 + (random() - 0.5) * 8, SACK.width, SACK.height, random)
    }
  }
  return pen.prop('sand')
}

/** Eigene Deckung: aufrecht nur ein schmaler Rand unten, geduckt fast das ganze Bild. */
export function drawParapet(ctx: Context, duck: number): void {
  wall ??= createWall()
  const t = easeRaise(duck)
  const top = TOP.standing + (TOP.ducked - TOP.standing) * t
  const frame: Frame = { left: 0, right: WORLD.width, top: -top, bottom: WORLD.height - top }
  ctx.save()
  ctx.translate(0, top)
  drawStill(ctx, [wall], wall.bounds, frame)
  // Unten wird es dunkler, dort kauert man im Schatten
  const shadow = ctx.createLinearGradient(0, 0, 0, WORLD.height - TOP.ducked)
  shadow.addColorStop(0, 'rgb(20 14 8 / 0.05)')
  shadow.addColorStop(1, 'rgb(20 14 8 / 0.62)')
  ctx.fillStyle = shadow
  ctx.fillRect(0, 20, WORLD.width, WORLD.height)
  ctx.restore()
}
