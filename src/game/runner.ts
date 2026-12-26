import { listenToPhone } from '../phone/link.ts'
import { PhoneAim, SCREEN_WIDTH_CM } from '../phone/phoneAim.ts'
import { loadSettings } from '../phone/settingsStorage.ts'
import { MouseAim } from './aimSource.ts'
import { drawGame } from './draw.ts'
import { createGame, easeRaise, STEP, step, timeScale } from './game.ts'
import { WORLD } from './terrain.ts'
import { Sound } from './sound.ts'

/** Nach einem Aussetzer wird höchstens so viel nachgerechnet. */
const MAX_CATCH_UP = 0.1
/** So viele Millisekunden nach der letzten Nachricht des Handys übernimmt wieder die Maus. */
const PHONE_TIMEOUT = 1000
/** So lange nach dem letzten Kamerabild mit allen Farbpunkten gelten sie noch als gesehen. */
const SIGHT_TIMEOUT = 3000

/** `blind`: Das Handy ist verbunden, sieht aber die Farbpunkte nicht. */
export type PhoneState = 'missing' | 'blind' | 'sighted'

/** Verbindet Zeit, Eingabe, Simulation, Zeichnung und Ton. Läuft ausserhalb von React. */
export class GameRunner {
  private readonly game = createGame(Math.floor(Math.random() * 1_000_000))
  private readonly mouse = new MouseAim()
  private readonly phone = new PhoneAim(loadSettings())
  private phoneSeen = -Infinity
  private sightSeen = -Infinity
  private phoneState: PhoneState = 'missing'
  private readonly sound = new Sound()
  private readonly listeners = new Set<() => void>()
  private canvas: HTMLCanvasElement | null = null
  private playing = false
  private breathPressed = false
  private duckPressed = false

  readonly isPlaying = () => this.playing

  /** Solange das Handy verbunden ist, zielt es statt der Maus. Deren Tasten bleiben in Betrieb. */
  readonly getPhoneState = () => this.phoneState

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  /** Muss aus einem Klick heraus aufgerufen werden, sonst sperrt Chrome Mauszeiger und Ton. */
  start(): void {
    this.sound.resume()
    this.lockPointer()
    this.setPlaying(true)
  }

  /** Als `ref` für das Canvas gedacht. */
  readonly attachCanvas = (canvas: HTMLCanvasElement | null) => {
    if (!canvas) return
    this.canvas = canvas
    const ctx = canvas.getContext('2d')!
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
    const listeners = new AbortController()
    this.listenToMouse(canvas, listeners.signal)
    const stopListening = this.listenToPhone()

    let previous = performance.now()
    let pending = 0
    const frame = (now: number) => {
      const elapsed = Math.min(MAX_CATCH_UP, (now - previous) / 1000)
      pending = this.playing ? pending + elapsed * timeScale(this.game) : 0
      previous = now
      this.updatePhoneState(now)
      this.phone.sceneWidthCm = (canvas.clientWidth / screen.width) * SCREEN_WIDTH_CM
      while (pending >= STEP) {
        const { time, breath, raise } = this.game
        const input = this.source().read(time, easeRaise(raise), breath.sway)
        input.holdBreath = this.breathPressed && this.phoneState === 'missing'
        input.duck ||= this.duckPressed
        for (const event of step(this.game, input)) this.sound.play(event)
        pending -= STEP
      }
      const width = Math.round(canvas.clientWidth * devicePixelRatio)
      if (canvas.width !== width) {
        canvas.width = width
        canvas.height = Math.round((width * WORLD.height) / WORLD.width)
      }
      // In einem ausgeblendeten Bereich hat das Canvas keine Fläche
      if (width > 0) {
        const markers = this.phoneState !== 'missing'
        drawGame(ctx, this.game, { reducedMotion: reducedMotion.matches, markers })
      }
      request = requestAnimationFrame(frame)
    }
    let request = requestAnimationFrame(frame)

    return () => {
      cancelAnimationFrame(request)
      listeners.abort()
      stopListening()
      this.canvas = null
    }
  }

  private listenToMouse(canvas: HTMLCanvasElement, signal: AbortSignal): void {
    const onMove = (event: MouseEvent) => {
      if (!this.playing) return
      const scale = WORLD.width / canvas.clientWidth
      this.mouse.move(event.movementX * scale, event.movementY * scale)
    }
    // `mousedown` statt `pointerdown`: Nur das meldet jede Taste, auch wenn schon eine gedrückt ist
    const onDown = (event: MouseEvent) => {
      if (!this.playing) return
      if (document.pointerLockElement !== canvas) this.lockPointer()
      // Auf dem Mac ist Ctrl+Klick ein Rechtsklick
      if (event.button === 2 || (event.button === 0 && event.ctrlKey)) this.source().pressAim()
      else if (event.button === 0) this.source().pressTrigger()
    }
    canvas.addEventListener('mousemove', onMove, { signal })
    canvas.addEventListener('mousedown', onDown, { signal })
    canvas.addEventListener('contextmenu', (event) => event.preventDefault(), { signal })

    // Esc gibt den Mauszeiger frei und hält das Spiel an
    const pause = () => this.setPlaying(false)
    const onLockChange = () => {
      if (document.pointerLockElement !== canvas) pause()
    }
    document.addEventListener('pointerlockchange', onLockChange, { signal })
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') pause()
      if (!this.playing) return
      const isDown = event.type === 'keydown'
      if (event.key === 'Shift') this.breathPressed = isDown
      if (event.code !== 'Space') return
      event.preventDefault()
      this.duckPressed = isDown
    }
    document.addEventListener('keydown', onKey, { signal })
    document.addEventListener('keyup', onKey, { signal })
    window.addEventListener('blur', pause, { signal })
  }

  private listenToPhone(): () => void {
    return listenToPhone((message) => {
      this.phoneSeen = performance.now()
      if (message.type === 'sight') this.sightSeen = this.phoneSeen
      const isButton = message.type === 'fire' || message.type === 'raise'
      if (this.playing || !isButton) this.phone.receive(message)
    })
  }

  private source(): MouseAim | PhoneAim {
    return this.phoneState === 'missing' ? this.mouse : this.phone
  }

  /** Direkt nach Esc lehnt Chrome kurz ab. Dann läuft das Spiel ohne Sperre bis zum nächsten Klick. */
  private lockPointer(): void {
    this.canvas?.requestPointerLock()?.catch(() => {})
  }

  private setPlaying(playing: boolean): void {
    if (this.playing === playing) return
    this.playing = playing
    this.breathPressed = false
    this.duckPressed = false
    if (!playing) this.sound.pause()
    this.notify()
  }

  private updatePhoneState(now: number): void {
    const sighted = now - this.sightSeen < SIGHT_TIMEOUT
    const connected = now - this.phoneSeen < PHONE_TIMEOUT
    const state = connected ? (sighted ? 'sighted' : 'blind') : 'missing'
    if (this.phoneState === state) return
    this.phoneState = state
    // Das Loslassen der Taste käme nicht mehr an
    if (state === 'missing') this.phone.duck = false
    this.notify()
  }

  private notify(): void {
    for (const listener of this.listeners) listener()
  }
}

export const runner = new GameRunner()
