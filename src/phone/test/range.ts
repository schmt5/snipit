import { AIM_ZOOM, easeRaise, STEP } from '../../game/game.ts'
import { WORLD, type Point } from '../../game/terrain.ts'
import { createView, toScene, updateView } from '../../game/view.ts'
import { drawMarkers } from '../drawMarkers.ts'
import { listenToPhone } from '../link.ts'
import type { PhoneMessage } from '../messages.ts'
import { PhoneAim, SCREEN_WIDTH_CM, type PhoneAimSettings } from '../phoneAim.ts'
import { PhoneStats } from '../phoneStats.ts'
import { loadSettings, saveSettings } from '../settingsStorage.ts'

export interface RangeState {
  settings: PhoneAimSettings
  connected: boolean
  rate: number | null
  longestGap: number | null
  jitter: number | null
  /** Kamerabilder mit allen Farbpunkten pro Sekunde. */
  sightRate: number | null
  /** Abweichung der Kamera vom Gyroskop in Millimetern auf dem Bildschirm. */
  miss: number | null
  /** Anteile, mit denen das Kamerabild kurz und lang nachhinkt. */
  lags: readonly number[] | null
}

/** Die Oberfläche zeigt Messwerte nur viermal pro Sekunde, sonst wären sie unlesbar. */
const STATS_INTERVAL = 250
const MAX_CATCH_UP = 0.1
const RAISE_SECONDS = 0.24

/** Köpfe im Spiel haben einen Radius von etwa 9 bis 16. */
const TARGETS = [60, 36, 24, 16, 9].flatMap((radius, i) => [
  { x: 240 + i * 280, y: 220, radius },
  { x: 1360 - i * 280, y: 680, radius },
])
const CENTER: Point = { x: WORLD.width / 2, y: WORLD.height / 2 }
const MAX_SHOTS = 30

/** Schiessstand zum Ausprobieren und Messen, unabhängig vom Spiel. */
export class Range {
  private readonly aim = new PhoneAim(loadSettings())
  private readonly stats = new PhoneStats()
  private readonly shots: Point[] = []
  private readonly listeners = new Set<() => void>()
  private point: Point = CENTER
  private readonly view = createView()
  private aiming = false
  private raise = 0
  private lastStats = 0
  private state: RangeState = {
    settings: this.aim.settings,
    connected: false,
    rate: null,
    longestGap: null,
    jitter: null,
    sightRate: null,
    miss: null,
    lags: null,
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }

  readonly getState = () => this.state

  configure(change: Partial<PhoneAimSettings>): void {
    this.aim.settings = { ...this.aim.settings, ...change }
    saveSettings(this.aim.settings)
    this.update({ settings: this.aim.settings })
  }

  /** Als `ref` für das Canvas gedacht. */
  readonly attachCanvas = (canvas: HTMLCanvasElement | null) => {
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    const stopListening = listenToPhone((message) => this.receive(message))
    const listeners = new AbortController()
    const { signal } = listeners
    canvas.addEventListener(
      'mousedown',
      ({ button, ctrlKey }) => {
        // Auf dem Mac ist Ctrl+Klick ein Rechtsklick
        if (button === 2 || (button === 0 && ctrlKey)) this.aim.pressAim()
        else if (button === 0) this.aim.pressTrigger()
      },
      { signal },
    )
    canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal })

    let previous = performance.now()
    let pending = 0
    const frame = (now: number) => {
      pending = Math.min(MAX_CATCH_UP, pending + (now - previous) / 1000)
      previous = now
      this.aim.sceneWidthCm = (canvas.clientWidth / screen.width) * SCREEN_WIDTH_CM
      for (; pending >= STEP; pending -= STEP) this.step()
      const width = Math.round(canvas.clientWidth * devicePixelRatio)
      if (canvas.width !== width) {
        canvas.width = width
        canvas.height = Math.round((width * WORLD.height) / WORLD.width)
      }
      this.draw(ctx)
      if (now - this.lastStats > STATS_INTERVAL) this.publishStats(now)
      request = requestAnimationFrame(frame)
    }
    let request = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(request)
      stopListening()
      listeners.abort()
    }
  }

  private receive(message: PhoneMessage): void {
    this.aim.receive(message)
    this.stats.add(message, performance.now(), this.aim.pointer.miss)
  }

  private step(): void {
    const input = this.aim.read(0, easeRaise(this.raise))
    this.point = input.pointer
    if (input.fire) {
      this.shots.push(toScene(this.view, input.pointer))
      if (this.shots.length > MAX_SHOTS) this.shots.shift()
    }
    if (input.toggleAim) this.aiming = !this.aiming
    const change = STEP / RAISE_SECONDS
    this.raise = Math.min(1, Math.max(0, this.raise + (this.aiming ? change : -change)))
    updateView(this.view, AIM_ZOOM ** easeRaise(this.raise), this.point, STEP)
  }

  private draw(ctx: CanvasRenderingContext2D): void {
    const scale = ctx.canvas.width / WORLD.width
    const { zoom, left, top } = this.view
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, WORLD.width, WORLD.height)

    ctx.save()
    ctx.scale(zoom, zoom)
    ctx.translate(-left, -top)
    for (const target of TARGETS) {
      const hit = this.shots.some((shot) => distance(shot, target) <= target.radius)
      disc(ctx, target, target.radius, hit ? '#7ed491' : '#f0f0f0')
    }
    cross(ctx, CENTER, 14, 1.5 / zoom, '#b4b4b4')
    for (const shot of this.shots) disc(ctx, shot, 3 / zoom, '#ff9c8f')
    ctx.restore()

    cross(ctx, this.point, 26, 2, '#ffd166')
    if (this.state.connected) drawMarkers(ctx)
  }

  private publishStats(now: number): void {
    this.lastStats = now
    const { stats } = this
    const connected = stats.isConnected(now)
    const sighted = connected && stats.isSighted(now)
    const millimetres = (this.aim.sceneWidthCm * 10) / WORLD.width
    this.update({
      connected,
      rate: connected ? stats.rate() : null,
      longestGap: connected ? stats.longestGap() : null,
      jitter: connected ? stats.jitter() : null,
      sightRate: sighted ? stats.sightRate() : null,
      miss: sighted ? stats.miss()! * millimetres : null,
      lags: sighted ? this.aim.pointer.lags() : null,
    })
  }

  private update(change: Partial<RangeState>): void {
    this.state = { ...this.state, ...change }
    for (const listener of this.listeners) listener()
  }
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

function disc(ctx: CanvasRenderingContext2D, { x, y }: Point, radius: number, color: string) {
  ctx.fillStyle = color
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, 2 * Math.PI)
  ctx.fill()
}

function cross(
  ctx: CanvasRenderingContext2D,
  { x, y }: Point,
  size: number,
  width: number,
  color: string,
) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.beginPath()
  ctx.moveTo(x - size, y)
  ctx.lineTo(x + size, y)
  ctx.moveTo(x, y - size)
  ctx.lineTo(x, y + size)
  ctx.stroke()
}

export const range = new Range()
