import { DEFAULT_COLORS, type BallColor } from '../detection/color.ts'
import type { Detection } from '../detection/detect.ts'
import { jitter, mean, TimeWindow } from '../detection/stats.ts'
import { perBall, type BallId, type PerBall } from '../rig/balls.ts'
import { loadColors, saveColors } from './colorStorage.ts'
import type { FromWorker, ToWorker } from './messages.ts'
import { drawFrame } from './overlay.ts'
import { openCamera, openRecording, openSimulation, type Source } from './sources.ts'

export type SourceKind = 'camera' | 'recording' | 'simulation'

export interface BallStats {
  /** Anteil der Bilder der letzten Sekunde, in denen die Kugel gefunden wurde. */
  foundShare: number
  diameter: number | null
  jitter: number | null
}

export interface TrackerState {
  status: 'idle' | 'starting' | 'running'
  source: SourceKind | null
  error: string | null
  colors: PerBall<BallColor>
  recording: boolean
  stats: {
    width: number
    height: number
    fps: number | null
    /** Bildrate, die die Quelle laut Browser liefern will. */
    nominalFps: number | null
    duration: number
    balls: PerBall<BallStats>
  } | null
}

interface Sample {
  detection: Detection
  duration: number
}

/** Die Oberfläche zeigt Messwerte nur viermal pro Sekunde, sonst wären sie unlesbar. */
const STATS_INTERVAL = 250
const RECORDING_DURATION = 10_000

/** Verbindet Quelle, Worker und Vorschau. Läuft unabhängig von React. */
export class Tracker {
  private state: TrackerState = {
    status: 'idle',
    source: null,
    error: null,
    colors: loadColors(),
    recording: false,
    stats: null,
  }
  private readonly listeners = new Set<() => void>()
  private canvas: HTMLCanvasElement | null = null
  private source: Source | null = null
  private worker: Worker | null = null
  private recorder: MediaRecorder | null = null
  private samples = new TimeWindow<Sample>(1000)
  private lastStats = 0
  /** Zählt Starts, damit eine spät geöffnete Quelle einen neueren Start nicht überschreibt. */
  private run = 0

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  readonly getState = () => this.state

  readonly attachCanvas = (canvas: HTMLCanvasElement | null) => {
    this.canvas = canvas
  }

  startCamera(): Promise<void> {
    return this.start('camera', openCamera)
  }

  startRecording(file: File): Promise<void> {
    return this.start('recording', () => openRecording(file))
  }

  startSimulation(): Promise<void> {
    return this.start('simulation', async () => openSimulation())
  }

  stop(error: string | null = null): void {
    this.run++
    if (this.recorder?.state === 'recording') this.recorder.stop()
    this.recorder = null
    this.worker?.terminate()
    this.worker = null
    this.source?.stop()
    this.source = null
    this.update({ status: 'idle', source: null, stats: null, recording: false, error })
  }

  /** Übernimmt die Farbe an einer Stelle des nächsten Bildes für diese Kugel. */
  pickColor(ball: BallId, x: number, y: number): void {
    this.update({ error: null })
    this.send({ type: 'sample', ball, x, y })
  }

  resetColors(): void {
    this.setColors(DEFAULT_COLORS)
  }

  /** Speichert 10 Sekunden der Quelle, ohne Markierungen, als Videodatei. */
  saveClip(): void {
    if (!this.source || this.state.recording) return
    const chunks: Blob[] = []
    const recorder = new MediaRecorder(this.source.stream, {
      mimeType: 'video/webm',
      videoBitsPerSecond: 20_000_000,
    })
    recorder.ondataavailable = ({ data }) => chunks.push(data)
    recorder.onstop = () => {
      download(new Blob(chunks, { type: 'video/webm' }))
      if (this.recorder === recorder) this.update({ recording: false })
    }
    this.recorder = recorder
    recorder.start()
    setTimeout(() => {
      if (recorder.state === 'recording') recorder.stop()
    }, RECORDING_DURATION)
    this.update({ recording: true })
  }

  private async start(kind: SourceKind, open: () => Promise<Source>): Promise<void> {
    this.stop()
    const run = this.run
    if (!('MediaStreamTrackProcessor' in window)) {
      this.update({ error: 'Dieser Browser wird nicht unterstützt. Bitte Chrome verwenden.' })
      return
    }
    this.update({ status: 'starting', source: kind })
    let source: Source
    try {
      source = await open()
    } catch (error) {
      if (run === this.run) this.stop(describeError(kind, error))
      return
    }
    if (run !== this.run) {
      source.stop()
      return
    }

    this.source = source
    this.samples = new TimeWindow(1000)
    this.lastStats = 0
    this.worker = new Worker(new URL('./detector.worker.ts', import.meta.url), { type: 'module' })
    this.worker.onmessage = ({ data }: MessageEvent<FromWorker>) => this.receive(data)
    this.worker.onerror = (event) => this.stop(`Fehler in der Erkennung: ${event.message}`)
    this.send({ type: 'colors', colors: this.state.colors })
    // Nur ein Bild im Puffer: Ist die Erkennung zu langsam, fallen Bilder weg statt sich zu stauen.
    const [track] = source.stream.getVideoTracks()
    const { readable } = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 })
    this.send({ type: 'start', frames: readable }, [readable])
    this.update({ status: 'running' })
  }

  private receive(message: FromWorker): void {
    switch (message.type) {
      case 'frame':
        this.receiveFrame(message)
        break
      case 'sampled':
        if (message.color) this.setColors({ ...this.state.colors, [message.ball]: message.color })
        else this.update({ error: 'Dort ist keine kräftige Farbe. Klick mitten auf die Kugel.' })
        break
      case 'ended':
        this.stop('Die Bildquelle wurde beendet.')
        break
      case 'error':
        this.stop(`Fehler in der Erkennung: ${message.message}`)
        break
    }
  }

  private receiveFrame({ frame, detection, duration }: Extract<FromWorker, { type: 'frame' }>) {
    if (this.canvas) drawFrame(this.canvas, frame, detection)
    this.samples.add(frame.timestamp / 1000, { detection, duration })
    const { displayWidth: width, displayHeight: height } = frame
    frame.close()

    const now = performance.now()
    if (now - this.lastStats < STATS_INTERVAL) return
    this.lastStats = now
    const samples = this.samples.entries.map((entry) => entry.value)
    this.update({
      stats: {
        width,
        height,
        fps: this.samples.rate(),
        nominalFps: this.source?.stream.getVideoTracks()[0]?.getSettings().frameRate ?? null,
        duration: mean(samples.map((sample) => sample.duration)),
        balls: perBall((id) => {
          const balls = samples.map((sample) => sample.detection[id])
          return {
            foundShare: balls.filter((ball) => ball !== null).length / balls.length,
            diameter: detection[id]?.diameter ?? null,
            jitter: jitter(balls),
          }
        }),
      },
    })
  }

  private setColors(colors: PerBall<BallColor>): void {
    saveColors(colors)
    this.send({ type: 'colors', colors })
    this.update({ colors })
  }

  private send(message: ToWorker, transfer: Transferable[] = []): void {
    this.worker?.postMessage(message, transfer)
  }

  private update(changes: Partial<TrackerState>): void {
    this.state = { ...this.state, ...changes }
    this.listeners.forEach((listener) => listener())
  }
}

function describeError(kind: SourceKind, error: unknown): string {
  const name = error instanceof DOMException ? error.name : ''
  if (kind === 'recording') return 'Diese Aufnahme lässt sich nicht abspielen.'
  if (name === 'NotAllowedError') return 'Der Zugriff auf die Kamera ist nicht erlaubt.'
  if (name === 'NotFoundError') return 'Es wurde keine Kamera gefunden.'
  if (name === 'NotReadableError') return 'Die Kamera wird schon von einem anderen Programm benutzt.'
  return `Die Quelle lässt sich nicht starten: ${String(error)}`
}

function download(clip: Blob): void {
  const url = URL.createObjectURL(clip)
  const link = document.createElement('a')
  link.href = url
  link.download = `vierpunkt-${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}.webm`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export const tracker = new Tracker()
