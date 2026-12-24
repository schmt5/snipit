import { perBall, type PerBall } from './balls.ts'

/**
 * Koordinaten in cm aus Sicht der Kamera: x nach rechts im Bild, y nach unten,
 * z von der Kamera weg. Ursprung ist die Mitte der drei vorderen Kugeln.
 */
export interface Vec3 {
  x: number
  y: number
  z: number
}

/** Zielwerte aus dem Konzept. Nach dem Bau durch gemessene Werte ersetzen. */
export const BALL_DIAMETER_CM = 4
export const RIG_CM: PerBall<Vec3> = {
  pink: { x: -7, y: -4.04, z: 0 },
  green: { x: 7, y: -4.04, z: 0 },
  yellow: { x: 0, y: 8.08, z: 0 },
  blue: { x: 0, y: 0, z: 15 },
}

export interface RigPose {
  /** Position der vorderen Mitte in cm. */
  position: Vec3
  /** Schwenk nach links und rechts in Grad. */
  yaw: number
  /** Neigung nach oben und unten in Grad. */
  pitch: number
}

export interface ProjectedBall {
  x: number
  y: number
  diameter: number
  depth: number
}

const toRadians = (degrees: number) => (degrees * Math.PI) / 180

/** Brennweite in Pixeln für einen waagrechten Bildwinkel. */
export function focalLength(imageWidth: number, horizontalFov = 60): number {
  return imageWidth / 2 / Math.tan(toRadians(horizontalFov) / 2)
}

/** Berechnet, wo die Kugeln einer Attrappe im Kamerabild erscheinen (Lochkamera). */
export function projectRig(
  pose: RigPose,
  imageWidth: number,
  imageHeight: number,
): PerBall<ProjectedBall> {
  const focal = focalLength(imageWidth)
  const yaw = toRadians(pose.yaw)
  const pitch = toRadians(pose.pitch)

  return perBall((id) => {
    const p = RIG_CM[id]
    const y = p.y * Math.cos(pitch) - p.z * Math.sin(pitch)
    const zPitched = p.y * Math.sin(pitch) + p.z * Math.cos(pitch)
    const x = p.x * Math.cos(yaw) + zPitched * Math.sin(yaw)
    const z = -p.x * Math.sin(yaw) + zPitched * Math.cos(yaw)
    const depth = pose.position.z + z

    return {
      x: imageWidth / 2 + (focal * (pose.position.x + x)) / depth,
      y: imageHeight / 2 + (focal * (pose.position.y + y)) / depth,
      diameter: (focal * BALL_DIAMETER_CM) / depth,
      depth,
    }
  })
}
