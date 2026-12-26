import { TimeWindow } from '../detection/stats.ts'
import { BALL_IDS, perBall, type PerBall } from '../rig/balls.ts'
import type { MarkerSearch } from './findMarkers.ts'
import { sendToLaptop, watchConnection } from './link.ts'
import { openMarkerCamera } from './markerCamera.ts'
import { directionOf, OrientationFilter, type Direction } from './orientation.ts'

export interface RemoteState {
  status: 'idle' | 'starting' | 'running'
  connected: boolean
  error: string | null
  /** Bild der Rückkamera, sobald sie läuft. */
  stream: MediaStream | null
  /** Welche Farbpunkte die Kamera gerade sieht. */
  found: PerBall<boolean>
  /** Alle vier ergeben zusammen den Bildschirm. */
  sighted: boolean
  /** Ohne Farbpunkte weiss das Handy nur nach dem Zentrieren, wo der Bildschirm ist. */
  needsCenter: boolean
  cameraError: string | null
}

const HERTZ = 60
/** So weit vor dem Tippen gilt die Richtung. Danach bewegt der Daumen bereits das Handy. */
const BEFORE_TAP_MS = 100
/** Ohne Messwert in dieser Zeit fehlt der Sensor oder er ist gesperrt. */
const SENSOR_TIMEOUT = 3000
/** So lange dürfen die Farbpunkte fehlen, bevor «Zentrieren» erscheint. */
const BLIND_TIMEOUT = 3000

const NO_SENSOR = 'Der Bewegungssensor liefert keine Daten. Öffne die Seite in Chrome auf Android und erlaube in den Website-Einstellungen die Bewegungssensoren.'
const NO_CAMERA = 'Die Kamera ist gesperrt oder besetzt. Ohne sie musst du ab und zu neu zentrieren.'

const NONE_FOUND = perBall(() => false)

/** Liest Sensoren und Kamera des Handys und schickt die Messungen an den Laptop. Läuft ausserhalb von React. */
export class Remote {
  private state: RemoteState = {
    status: 'idle',
    connected: true,
    error: null,
    stream: null,
    found: NONE_FOUND,
    sighted: false,
    needsCenter: false,
    cameraError: null,
  }
  private readonly listeners = new Set<() => void>()
  private readonly recent = new TimeWindow<Direction>(BEFORE_TAP_MS)
  private sensors: MotionSensor[] = []
  private timeout = 0
  private sightedAt = 0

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
  async start(): Promise<void> {
    if (!('Gyroscope' in window && 'RelativeOrientationSensor' in window)) {
      this.update({ error: NO_SENSOR })
      return
    }
    this.update({ status: 'starting', error: null })
    void showLandscape()
    keepAwake()
    // Zuerst die Kamera, denn die Sensoren können ruhen, solange Chrome nach der Erlaubnis fragt
    await this.startCamera()
    this.startSensors()
  }

  /** Richtung von kurz vor dem Tippen. */
  press(type: 'center' | 'fire'): void {
    const before = this.recent.entries[0]
    if (before) sendToLaptop({ type, direction: before.value })
  }

  toggleAim(): void {
    sendToLaptop({ type: 'raise' })
  }

  /** In Deckung, solange die Taste gedrückt ist. */
  duck(down: boolean): void {
    sendToLaptop({ type: 'duck', down })
  }

  private startSensors(): void {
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
  }

  private async startCamera(): Promise<void> {
    if (this.state.stream) return
    try {
      const stream = await openMarkerCamera((search, time) => this.onSearch(search, time))
      this.sightedAt = performance.now()
      this.update({ stream, cameraError: null, needsCenter: false })
    } catch {
      this.update({ cameraError: NO_CAMERA, needsCenter: true })
    }
  }

  private onDirection(direction: Direction): void {
    const time = performance.now()
    this.recent.add(time, direction)
    sendToLaptop({ type: 'aim', time, direction })
    if (this.state.status !== 'running') {
      clearTimeout(this.timeout)
      this.update({ status: 'running' })
    }
    // Hier und nicht bei den Kamerabildern, falls die Kamera gar keine mehr liefert
    if (!this.state.needsCenter && time - this.sightedAt > BLIND_TIMEOUT) {
      this.update({ needsCenter: true, found: NONE_FOUND, sighted: false })
    }
  }

  private onSearch({ found, corners }: MarkerSearch, time: number): void {
    if (corners) {
      this.sightedAt = performance.now()
      if (this.state.status === 'running') sendToLaptop({ type: 'sight', time, corners })
    }
    const sighted = corners !== null
    const needsCenter = this.state.needsCenter && !sighted
    // Nur Änderungen melden, sonst zeichnet React die Seite für jedes Kamerabild neu
    const changed =
      sighted !== this.state.sighted ||
      needsCenter !== this.state.needsCenter ||
      BALL_IDS.some((id) => found[id] !== this.state.found[id])
    if (changed) this.update({ found, sighted, needsCenter })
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

/** Quer sieht die Kamera den ganzen Bildschirm, auch wenn man auf seinen Rand zielt. */
async function showLandscape(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen()
    await screen.orientation.lock('landscape')
  } catch {
    // Die Steuerung geht auch ohne Vollbild und hochkant
  }
}

/** Ohne diese Sperre schaltet das Handy den Bildschirm ab und die Sensoren verstummen. */
function keepAwake(): void {
  navigator.wakeLock?.request('screen').catch(() => {})
}

export const remote = new Remote()
