import { TimeWindow } from '../detection/stats.ts'
import { sendToLaptop, watchConnection } from './link.ts'
import { directionOf, OrientationFilter, type Direction } from './orientation.ts'

export interface RemoteState {
  status: 'idle' | 'starting' | 'running'
  connected: boolean
  error: string | null
}

const HERTZ = 60
/** So weit vor dem Tippen gilt die Richtung. Danach bewegt der Daumen bereits das Handy. */
const BEFORE_TAP_MS = 100
/** Ohne Messwert in dieser Zeit fehlt der Sensor oder er ist gesperrt. */
const SENSOR_TIMEOUT = 3000

const NO_SENSOR = 'Der Bewegungssensor liefert keine Daten. Öffne die Seite in Chrome auf Android und erlaube in den Website-Einstellungen die Bewegungssensoren.'

/** Liest die Sensoren des Handys und schickt die Richtung an den Laptop. Läuft ausserhalb von React. */
export class Remote {
  private state: RemoteState = { status: 'idle', connected: true, error: null }
  private readonly listeners = new Set<() => void>()
  private readonly recent = new TimeWindow<Direction>(BEFORE_TAP_MS)
  private sensors: MotionSensor[] = []
  private timeout = 0

  constructor() {
    watchConnection((connected) => this.update({ connected }))
    // Chrome gibt die Sperre frei, sobald die Seite verdeckt ist
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && this.state.status === 'running') keepAwake()
    })
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  readonly getState = () => this.state

  /** Muss aus einem Tippen heraus aufgerufen werden, sonst verweigert Chrome das Vollbild. */
  start(): void {
    if (!('Gyroscope' in window && 'RelativeOrientationSensor' in window)) {
      this.update({ error: NO_SENSOR })
      return
    }
    document.documentElement.requestFullscreen().catch(() => {})
    keepAwake()

    const filter = new OrientationFilter()
    const gyroscope = new Gyroscope({ frequency: HERTZ })
    const orientation = new RelativeOrientationSensor({ frequency: HERTZ })
    this.sensors = [gyroscope, orientation]

    orientation.addEventListener('reading', () => {
      const [x, y, z, w] = orientation.quaternion!
      filter.correct({ x, y, z, w }, orientation.timestamp! / 1000)
    })
    gyroscope.addEventListener('reading', () => {
      const { x, y, z, timestamp } = gyroscope
      const pose = filter.turn({ x: x!, y: y!, z: z! }, timestamp! / 1000)
      if (pose) this.onDirection(directionOf(pose))
    })
    for (const sensor of this.sensors) {
      sensor.addEventListener('error', () => this.stop(NO_SENSOR))
      sensor.start()
    }
    this.timeout = window.setTimeout(() => this.stop(NO_SENSOR), SENSOR_TIMEOUT)
    this.update({ status: 'starting', error: null })
  }

  /** Richtung von kurz vor dem Tippen. */
  press(type: 'center' | 'fire'): void {
    const before = this.recent.entries[0]
    if (before) sendToLaptop({ type, direction: before.value })
  }

  toggleScope(): void {
    sendToLaptop({ type: 'scope' })
  }

  private onDirection(direction: Direction): void {
    this.recent.add(performance.now(), direction)
    sendToLaptop({ type: 'aim', direction })
    if (this.state.status === 'running') return
    clearTimeout(this.timeout)
    this.update({ status: 'running' })
  }

  private stop(error: string): void {
    clearTimeout(this.timeout)
    for (const sensor of this.sensors) sensor.stop()
    this.sensors = []
    this.update({ status: 'idle', error })
  }

  private update(change: Partial<RemoteState>): void {
    this.state = { ...this.state, ...change }
    for (const listener of this.listeners) listener()
  }
}

/** Ohne diese Sperre schaltet das Handy den Bildschirm ab und die Sensoren verstummen. */
function keepAwake(): void {
  navigator.wakeLock?.request('screen').catch(() => {})
}

export const remote = new Remote()
