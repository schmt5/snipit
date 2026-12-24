export interface Point {
  x: number
  y: number
}

/** Weiche Kurve durch alle Punkte (Catmull-Rom). */
export function curve(points: Point[], closed = false, steps = 8): Point[] {
  const at = (i: number) =>
    closed ? points[(i + points.length) % points.length] : points[Math.min(points.length - 1, Math.max(0, i))]
  const spline = (a: number, b: number, c: number, d: number, t: number) =>
    b + (t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * b - 3 * c + d - a)))) / 2
  const result: Point[] = []
  for (let i = 0; i < points.length - (closed ? 0 : 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    for (let j = 0; j < steps; j++) {
      result.push({ x: spline(a.x, b.x, c.x, d.x, j / steps), y: spline(a.y, b.y, c.y, d.y, j / steps) })
    }
  }
  if (!closed) result.push(points[points.length - 1])
  return result
}

/** Der Boden ist schräg von oben zu sehen, darum sind Breiten nach hinten gestaucht. */
const FLATTEN = 0.5

/** Weg auf dem Boden, beschrieben durch Mittellinie und Breite. */
export function ribbon(path: [x: number, y: number, width: number][]): Point[] {
  const center = curve(path.map(([x, y]) => ({ x, y })))
  const widths = curve(path.map(([, , width], i) => ({ x: i, y: width })))
  const side = (sign: number) =>
    center.map(({ x, y }, i) => {
      const before = center[Math.max(0, i - 1)]
      const after = center[Math.min(center.length - 1, i + 1)]
      const dx = after.x - before.x
      const dy = (after.y - before.y) / FLATTEN
      const half = (sign * widths[i].y) / 2 / Math.hypot(dx, dy)
      return { x: x - dy * half, y: y + dx * half * FLATTEN }
    })
  return [...side(1), ...side(-1).reverse()]
}

/** Zählt Umläufe statt Kreuzungen, damit ein Weg in engen Kurven keine Löcher bekommt. */
export function inside({ x, y }: Point, polygon: Point[]): boolean {
  let winding = 0
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j]
    const b = polygon[i]
    const side = (b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)
    if (a.y <= y && b.y > y && side > 0) winding++
    else if (a.y > y && b.y <= y && side < 0) winding--
  }
  return winding !== 0
}

/** Höhe eines Linienzugs, dessen x-Werte aufsteigen. */
export function heightAt(line: Point[], x: number): number {
  const i = Math.min(line.length - 1, Math.max(1, line.findIndex((p) => p.x >= x)))
  const [a, b] = [line[i - 1], line[i]]
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x)
}
