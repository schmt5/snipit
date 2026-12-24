import { BALL_IDS } from '../rig/balls.ts'
import { BallShape, Dimension, Drawing, PartLabel } from './drawingParts.tsx'
import {
  BALL,
  BUTT,
  cm,
  DOWEL,
  FRONT_BALL_X,
  FRONT_DOWEL,
  GRIP,
  HOLES,
  LATH,
  MOUSE,
  MOUSE_BOARD,
  PLATE,
  PLATE_FRONT,
  PLYWOOD,
  REAR_BALL_X,
  REAR_DOWEL,
} from './plan.ts'

const points = (list: [number, number][]) => list.map((point) => point.join(',')).join(' ')

const half = LATH.height / 2
const gripShift = GRIP.length * Math.sin((GRIP.angle * Math.PI) / 180)
const gripBottom = half + GRIP.length * Math.cos((GRIP.angle * Math.PI) / 180)

/** Die Attrappe von der Seite, Kamera rechts. */
function RifleSide() {
  return (
    <>
      <rect className="wood" x={-LATH.width} y={-half} width={LATH.width} height={BUTT.length} />
      <polygon
        className="wood"
        points={points([
          [GRIP.start, half],
          [GRIP.end, half],
          [GRIP.end - gripShift, gripBottom],
          [GRIP.start - gripShift, gripBottom],
        ])}
      />
      <rect className="wood" x={0} y={-half} width={LATH.length} height={LATH.height} />
      <rect className="plywood" x={MOUSE_BOARD.start} y={half} width={MOUSE_BOARD.length} height={PLYWOOD} />
      <path
        className="mouse"
        d={`M${MOUSE_BOARD.start} ${half + PLYWOOD}h${MOUSE.length}v12q-8 ${MOUSE.height - 12} -45 ${MOUSE.height - 12}q-45 0 -55 -${MOUSE.height - 22}z`}
      />
      {(['pink', 'yellow'] as const).map((id) => (
        <rect
          key={id}
          className="dowel"
          x={PLATE_FRONT}
          y={HOLES[id].y - DOWEL / 2}
          width={FRONT_BALL_X - PLATE_FRONT}
          height={DOWEL}
        />
      ))}
      <rect className="dowel" x={PLATE_FRONT} y={-DOWEL / 2} width={REAR_BALL_X - PLATE_FRONT} height={DOWEL} />
      <rect className="plywood" x={LATH.length} y={PLATE.top} width={PLYWOOD} height={PLATE.height} />
      <rect className="metal" x={LATH.length - 40} y={-7.5} width={40} height={15} />
      <BallShape id="blue" x={REAR_BALL_X} y={0} />
      <BallShape id="pink" x={FRONT_BALL_X} y={HOLES.pink.y} />
      <BallShape id="yellow" x={FRONT_BALL_X} y={HOLES.yellow.y} />
    </>
  )
}

export function Overview() {
  return (
    <Drawing
      wide
      viewBox={[-60, -125, 930, 350]}
      label="Attrappe von der Seite mit den Teilen A bis H und den wichtigsten Massen"
      caption="Ansicht von der Seite, die Kamera steht rechts. Die grüne Kugel liegt genau hinter der pinken."
    >
      <RifleSide />
      <path className="center-line" d={`M-45 0H${FRONT_BALL_X + 45}`} />
      <Dimension from={[0, -90]} to={[LATH.length, -90]} label={cm(LATH.length)} />
      <Dimension
        from={[REAR_BALL_X, -90]}
        to={[FRONT_BALL_X, -90]}
        label={cm(FRONT_BALL_X - REAR_BALL_X)}
      />
      <Dimension from={[0, 175]} to={[GRIP.start, 175]} label={cm(GRIP.start)} />
      <Dimension from={[0, 208]} to={[MOUSE_BOARD.start, 208]} label={cm(MOUSE_BOARD.start)} />
      <PartLabel part="A" at={[480, -55]} to={[480, -10]} />
      <PartLabel part="B" at={[190, 90]} to={[245, 90]} />
      <PartLabel part="C" at={[35, 80]} to={[-10, 80]} />
      <PartLabel part="D" at={[570, 75]} to={[607, 60]} />
      <PartLabel part="E" at={[440, 60]} to={[395, 32]} />
      <PartLabel part="F" at={[705, 45]} to={[705, 78]} />
      <PartLabel part="G" at={[660, -62]} to={[621, 0]} />
      <PartLabel part="H" at={[845, 20]} to={[FRONT_BALL_X + 8, 72]} />
      <text className="note" x={MOUSE_BOARD.start + 40} y={102}>
        Funkmaus
      </text>
    </Drawing>
  )
}

export function CameraView() {
  return (
    <Drawing
      viewBox={[-150, -100, 300, 250]}
      label="Attrappe von vorne, wie die Kamera sie sieht: Pink oben links, Grün oben rechts, Gelb unten, Blau in der Mitte"
      caption="Von vorne, wie die Kamera es sieht. Wenn du zielst, ist Pink also rechts."
    >
      <polygon className="plywood" points={points(PLATE.outline)} />
      {BALL_IDS.toReversed().map((id) => (
        <BallShape key={id} id={id} {...HOLES[id]} />
      ))}
      <Dimension from={[HOLES.pink.x, -72]} to={[HOLES.green.x, -72]} label={cm(HOLES.green.x - HOLES.pink.x)} />
      <text className="note" x={-94} y={-36} textAnchor="end">Pink</text>
      <text className="note" x={94} y={-36}>Grün</text>
      <text className="note" x={26} y={5}>Blau</text>
      <text className="note" x={0} y={122} textAnchor="middle">Gelb</text>
    </Drawing>
  )
}

/** Bohrschablone im Massstab 1:1. */
export function Template() {
  const box = { x: -90, y: -62, width: 215, height: 164 }
  return (
    <svg
      className="template-drawing"
      width={`${box.width}mm`}
      height={`${box.height}mm`}
      viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
      role="img"
      aria-label="Bohrschablone für die Kugelplatte im Massstab 1 zu 1"
    >
      <polygon points={points(PLATE.outline)} />
      {BALL_IDS.map((id) => {
        const { x, y } = HOLES[id]
        return (
          <g key={id}>
            <circle cx={x} cy={y} r={DOWEL / 2} />
            <path d={`M${x - 8} ${y}h16M${x} ${y - 8}v16`} />
          </g>
        )
      })}
      {PLATE.screws.map((y) => (
        <path key={y} d={`M-2.5 ${y - 2.5}l5 5M2.5 ${y - 2.5}l-5 5`} />
      ))}
      <text x={-60} y={-28}>Pink</text>
      <text x={60} y={-28} textAnchor="end">Grün</text>
      <text x={0} y={70} textAnchor="middle">Gelb</text>
      <text x={11} y={1.5}>Blau</text>
      <text x={0} y={32} textAnchor="middle" className="strong">VORDERSEITE</text>
      <text x={0} y={38} textAnchor="middle">zeigt zur Kamera</text>
      <text x={0} y={-35} textAnchor="middle">oben, Ausschnitt</text>

      <path d="M70 60h50M70 57v6M120 57v6" />
      <text x={95} y={55} textAnchor="middle">genau 5 cm</text>
      <circle cx={76} cy={75} r={DOWEL / 2} />
      <text x={85} y={76.5}>Loch 10 mm</text>
      <path d="M73.5 84.5l5 5M78.5 84.5l-5 5" />
      <text x={85} y={88.5}>Schraube 4 mm</text>
    </svg>
  )
}

function CutBar(props: { y: number; title: string; pieces: { part: string; length: number }[] }) {
  // 5 mm Reserve je Schnitt.
  const startOf = (index: number) =>
    props.pieces.slice(0, index).reduce((sum, piece) => sum + piece.length + 5, 0)
  const end = startOf(props.pieces.length)
  return (
    <g>
      <text className="note" x={0} y={props.y - 12}>{props.title}</text>
      <rect className="offcut" x={0} y={props.y} width={1000} height={44} />
      {props.pieces.map(({ part, length }, index) => {
        const start = startOf(index)
        return (
          <g key={index}>
            <rect className="wood" x={start} y={props.y} width={length} height={44} />
            <text className="cut-label" x={start + length / 2} y={props.y + 29} textAnchor="middle">
              {part} {cm(length)}
            </text>
          </g>
        )
      })}
      <text className="cut-label" x={(end + 1000) / 2} y={props.y + 29} textAnchor="middle">Rest</text>
    </g>
  )
}

export function CutPlan() {
  return (
    <Drawing
      wide
      viewBox={[-10, -10, 1020, 200]}
      label="Zuschnitt von Latte und Rundstab aus je einem Meter"
      caption="Zuschnitt aus je einem Meter Latte und Rundstab."
    >
      <CutBar
        y={30}
        title="Latte 24 × 48 mm"
        pieces={[
          { part: 'A', length: LATH.length },
          { part: 'C', length: BUTT.length },
          { part: 'B', length: GRIP.length },
        ]}
      />
      <CutBar
        y={130}
        title="Rundstab 10 mm"
        pieces={[
          ...[1, 2, 3].map(() => ({ part: 'F', length: FRONT_DOWEL })),
          { part: 'G', length: REAR_DOWEL },
        ]}
      />
    </Drawing>
  )
}

export function BallSection() {
  const r = BALL / 2
  return (
    <Drawing
      viewBox={[-62, -38, 116, 72]}
      label="Schnitt durch eine Kugel: Der Stab steckt bis zur gegenüberliegenden Innenwand"
      caption="Schnitt durch eine Kugel. Der Stab stösst innen an."
    >
      <g className="small">
        <circle className="ball-wall" r={r} />
        <rect className="dowel" x={-60} y={-DOWEL / 2} width={60 + r - 1} height={DOWEL} />
        <path className="glue" d={`M${-r - 1} -7.5l5 2.5h-7zM${-r - 1} 7.5l5 -2.5h-7z`} />
        <path className="center-line" d="M0 -26V26" />
        <text x={0} y={-29} textAnchor="middle">Mitte</text>
        <text x={-58} y={-12}>Kleber</text>
        <path className="leader" d="M-36 -13L-22 -7" />
        <text x={24} y={2}>Anschlag</text>
      </g>
    </Drawing>
  )
}

export function Setup() {
  const frontX = 156
  const buttX = frontX - FRONT_BALL_X / 10
  const axis = 102
  // Zeichnung in cm, y läuft nach unten. Der Boden liegt bei 0.
  return (
    <Drawing
      wide
      viewBox={[0, -160, 300, 175]}
      label="Eine sitzende Person zielt auf den Laptop, die vorderen Kugeln sind 80 cm vom Laptop entfernt"
      caption="Abstand zwischen den vorderen Kugeln und dem Laptop: ideal 80 cm, möglich 60 bis 120 cm."
    >
      <path className="floor" d="M0 0H300" />
      <path className="furniture" d="M36 -92V-44H78M40 -44V0M74 -44V0" />
      <path className="furniture" d="M196 -74H284M204 -74V0M276 -74V0" />
      <path className="laptop" d="M210 -76H234L240 -98" />
      <path className="view-cone" d="M239 -97L130 -132M239 -97L130 -62" />
      <g className="person">
        <circle cx={buttX - 1} cy={-114} r={11} />
        <path d="M66 -100L58 -48L98 -46L100 0H108" />
        <path d="M66 -98L78 -80L98 -92" />
        <path d="M66 -98L98 -78L122 -98" />
      </g>
      <g transform={`translate(${buttX} ${-axis}) scale(0.1)`}>
        <RifleSide />
      </g>
      <g className="setup-text">
        <path className="dimension-line" d="M156 -140H240M156 -143v6M240 -143v6" />
        <text x={198} y={-144} textAnchor="middle">80 cm</text>
        <text x={240} y={-122} textAnchor="start">Kamera auf</text>
        <text x={240} y={-114} textAnchor="start">Höhe des Laufs</text>
      </g>
    </Drawing>
  )
}
