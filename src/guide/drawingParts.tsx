import type { ReactNode } from 'react'
import { BALL } from './plan.ts'
import type { BallId } from '../rig/balls.ts'

export function Drawing(props: {
  /** x, y, Breite und Höhe in Zeichnungseinheiten. */
  viewBox: [number, number, number, number]
  label: string
  caption?: ReactNode
  wide?: boolean
  children: ReactNode
}) {
  return (
    <figure className={props.wide ? 'drawing wide' : 'drawing'}>
      <div className="scroll">
        <svg viewBox={props.viewBox.join(' ')} role="img" aria-label={props.label}>
          {props.children}
        </svg>
      </div>
      {props.caption && <figcaption>{props.caption}</figcaption>}
    </figure>
  )
}

/** Masslinie, waagrecht oder senkrecht. */
export function Dimension(props: { from: [number, number]; to: [number, number]; label: string }) {
  const [x1, y1] = props.from
  const [x2, y2] = props.to
  const vertical = x1 === x2
  const tick = (x: number, y: number) =>
    vertical ? `M${x - 5} ${y}h10` : `M${x} ${y - 5}v10`
  return (
    <g className="dimension">
      <path d={`M${x1} ${y1}L${x2} ${y2}${tick(x1, y1)}${tick(x2, y2)}`} />
      <text
        x={vertical ? x1 + 9 : (x1 + x2) / 2}
        y={vertical ? (y1 + y2) / 2 + 5 : y1 - 7}
        textAnchor={vertical ? 'start' : 'middle'}
      >
        {props.label}
      </text>
    </g>
  )
}

export function BallShape(props: { id: BallId; x: number; y: number; diameter?: number }) {
  const { id, x, y, diameter = BALL } = props
  return <circle className={`ball ${id}`} cx={x} cy={y} r={diameter / 2} />
}

/** Buchstabe eines Teils, mit Linie zum Teil. */
export function PartLabel(props: { part: string; at: [number, number]; to?: [number, number] }) {
  const [x, y] = props.at
  return (
    <g className="part-label">
      {props.to && <path d={`M${x} ${y}L${props.to[0]} ${props.to[1]}`} />}
      <circle cx={x} cy={y} r={13} />
      <text x={x} y={y + 5.5} textAnchor="middle">
        {props.part}
      </text>
    </g>
  )
}
