/** Bewegungssensoren, die TypeScript noch nicht kennt. In Chrome auf Android vorhanden. */
interface MotionSensorEventMap {
  reading: Event
  error: Event & { error: DOMException }
}

declare class MotionSensor extends EventTarget {
  constructor(options?: { frequency?: number })
  readonly timestamp: number | null
  start(): void
  stop(): void
  addEventListener<K extends keyof MotionSensorEventMap>(
    type: K,
    listener: (event: MotionSensorEventMap[K]) => void,
  ): void
}

/** Drehgeschwindigkeit um die Achsen des Geräts in Radiant pro Sekunde. */
declare class Gyroscope extends MotionSensor {
  readonly x: number | null
  readonly y: number | null
  readonly z: number | null
}

/** Lage aus Gyroskop und Schwerkraft, ohne Kompass. */
declare class RelativeOrientationSensor extends MotionSensor {
  /** x, y, z, w. Dreht vom Gerät in den Raum. */
  readonly quaternion: [number, number, number, number] | null
}

interface MediaTrackCapabilities {
  exposureCompensation?: { min: number; max: number; step: number }
}

interface MediaTrackConstraintSet {
  /** Korrektur der automatischen Belichtung in Blendenstufen. */
  exposureCompensation?: number
}

interface ScreenOrientation {
  /** Nur im Vollbild erlaubt. */
  lock(orientation: 'landscape'): Promise<void>
}
