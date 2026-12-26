import type { GameEvent } from './game.ts'
import { BOLT } from './rifle.ts'

/** Alle Töne werden berechnet, es gibt keine Tondateien. */
type Audio = BaseAudioContext

function noise(audio: Audio, seconds: number): AudioBufferSourceNode {
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * seconds), audio.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const source = audio.createBufferSource()
  source.buffer = buffer
  return source
}

function fade(audio: Audio, at: number, peak: number, seconds: number): GainNode {
  const gain = audio.createGain()
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.002)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds)
  return gain
}

function filter(audio: Audio, type: BiquadFilterType, frequency: number, q = 0.7): BiquadFilterNode {
  const node = audio.createBiquadFilter()
  node.type = type
  node.frequency.value = frequency
  node.Q.value = q
  return node
}

function burst(audio: Audio, out: AudioNode, at: number, peak: number, seconds: number, tone: BiquadFilterNode) {
  const source = noise(audio, seconds)
  source.connect(tone).connect(fade(audio, at, peak, seconds)).connect(out)
  source.start(at)
}

function thump(audio: Audio, out: AudioNode, at: number, peak: number, seconds: number, from: number, to: number) {
  const oscillator = audio.createOscillator()
  oscillator.frequency.setValueAtTime(from, at)
  oscillator.frequency.exponentialRampToValueAtTime(to, at + seconds * 0.6)
  oscillator.connect(fade(audio, at, peak, seconds)).connect(out)
  oscillator.start(at)
  oscillator.stop(at + seconds)
}

export function playShot(audio: Audio, out: AudioNode, at: number): void {
  // Knall, Druckwelle und Nachhall über dem Wasser
  burst(audio, out, at, 0.3, 0.09, filter(audio, 'highpass', 900))
  const body = filter(audio, 'lowpass', 5000)
  body.frequency.setValueAtTime(5000, at)
  body.frequency.exponentialRampToValueAtTime(260, at + 0.5)
  burst(audio, out, at, 0.4, 0.75, body)
  thump(audio, out, at, 0.45, 0.38, 130, 38)
  for (const [delay, peak, tone] of [[0.31, 0.45, 900], [0.62, 0.3, 620], [1.05, 0.18, 420]]) {
    burst(audio, out, at + delay, peak, 1.1, filter(audio, 'lowpass', tone))
  }
}

/** Verschluss öffnen, Patrone einlegen, wieder schliessen. */
export function playBolt(audio: Audio, out: AudioNode, at: number): void {
  const { up, back, insert, forward, down } = BOLT
  for (const [delay, frequency, peak] of [[up, 2100, 0.8], [back, 1500, 0.8], [back + 0.1, 1100, 0.9], [insert, 3100, 0.5], [forward, 1700, 0.8], [forward + 0.1, 1250, 0.9], [down, 2600, 1]]) {
    burst(audio, out, at + delay, peak, 0.05, filter(audio, 'bandpass', frequency, 3))
  }
}

const IMPACT_TONES = { sand: 700, grass: 480, water: 1500, wood: 1100, stone: 2400 }

/** Hörbarer Atemzug: Rauschen, das an- und wieder abschwillt. */
function playBreath(audio: Audio, out: AudioNode, at: number, tone: number, peak: number, seconds: number) {
  const source = noise(audio, seconds)
  const level = audio.createGain()
  level.gain.setValueAtTime(0, at)
  level.gain.linearRampToValueAtTime(peak, at + seconds * 0.4)
  level.gain.linearRampToValueAtTime(0, at + seconds)
  source.connect(filter(audio, 'bandpass', tone, 1.2)).connect(level).connect(out)
  source.start(at)
}

export function playEvent(audio: Audio, out: AudioNode, event: GameEvent, at: number): void {
  if (event === 'shot') {
    playShot(audio, out, at)
    playBolt(audio, out, at)
  } else if (event === 'hit') {
    thump(audio, out, at, 0.5, 0.16, 190, 70)
    burst(audio, out, at, 0.3, 0.09, filter(audio, 'lowpass', 1100))
  } else if (event === 'thud') {
    thump(audio, out, at, 0.35, 0.2, 95, 42)
    burst(audio, out, at, 0.5, 0.14, filter(audio, 'lowpass', 380))
  } else if (event === 'enemyShot') {
    // Weiter weg: dumpfer und leiser als das eigene Gewehr
    burst(audio, out, at, 0.22, 0.06, filter(audio, 'bandpass', 1600, 0.6))
    burst(audio, out, at, 0.32, 0.4, filter(audio, 'lowpass', 1100))
    burst(audio, out, at + 0.24, 0.14, 0.8, filter(audio, 'lowpass', 520))
  } else if (event === 'whizz') {
    // Die Kugel pfeift vorbei
    const tone = filter(audio, 'bandpass', 4200, 5)
    tone.frequency.setValueAtTime(4200, at)
    tone.frequency.exponentialRampToValueAtTime(1300, at + 0.2)
    burst(audio, out, at + 0.02, 0.9, 0.22, tone)
  } else if (event === 'cover') {
    // Einschlag im Sandsack direkt vor einem
    thump(audio, out, at + 0.03, 0.4, 0.14, 120, 55)
    burst(audio, out, at + 0.03, 0.7, 0.2, filter(audio, 'lowpass', 900))
  } else if (event === 'hurt') {
    thump(audio, out, at + 0.02, 0.8, 0.3, 150, 40)
    burst(audio, out, at + 0.02, 0.5, 0.12, filter(audio, 'lowpass', 1400))
    playBreath(audio, out, at + 0.12, 620, 0.7, 0.4)
  } else if (event === 'inhale') {
    playBreath(audio, out, at, 1500, 0.3, 0.45)
  } else if (event === 'exhale') {
    playBreath(audio, out, at, 800, 0.35, 0.7)
  } else if (event === 'gasp') {
    playBreath(audio, out, at, 900, 0.6, 0.6)
    playBreath(audio, out, at + 0.7, 1500, 0.45, 0.5)
    playBreath(audio, out, at + 1.25, 800, 0.35, 0.8)
  } else if (event === 'heartbeat') {
    thump(audio, out, at, 0.4, 0.13, 110, 60)
    thump(audio, out, at + 0.17, 0.28, 0.12, 95, 55)
  } else if (event === 'metal') {
    // Heller Klang, der kurz nachschwingt
    burst(audio, out, at, 0.5, 0.05, filter(audio, 'highpass', 1800))
    thump(audio, out, at, 0.18, 0.35, 1450, 1380)
    thump(audio, out, at, 0.1, 0.22, 2630, 2560)
  } else if (event !== 'sky') {
    burst(audio, out, at, 0.9, event === 'water' ? 0.4 : 0.16, filter(audio, 'lowpass', IMPACT_TONES[event]))
  }
}

/** Leises Rauschen des Flusses, das langsam an- und abschwillt. */
export function playSea(audio: Audio, out: AudioNode): void {
  const source = noise(audio, 8)
  source.loop = true
  const level = audio.createGain()
  level.gain.value = 0.045
  const swell = audio.createOscillator()
  swell.frequency.value = 0.11
  const depth = audio.createGain()
  depth.gain.value = 0.025
  swell.connect(depth).connect(level.gain)
  source.connect(filter(audio, 'lowpass', 520)).connect(level).connect(out)
  source.start()
  swell.start()
}

export class Sound {
  private audio: AudioContext | null = null
  private out: AudioNode | null = null

  /** Muss aus einem Klick heraus aufgerufen werden, sonst bleibt Chrome stumm. */
  resume(): void {
    if (!this.audio) {
      this.audio = new AudioContext({ latencyHint: 'interactive' })
      const limiter = this.audio.createDynamicsCompressor()
      limiter.threshold.value = -8
      limiter.attack.value = 0.001
      limiter.connect(this.audio.destination)
      this.out = limiter
      playSea(this.audio, limiter)
    }
    void this.audio.resume()
  }

  pause(): void {
    void this.audio?.suspend()
  }

  play(event: GameEvent): void {
    if (this.audio && this.out) playEvent(this.audio, this.out, event, this.audio.currentTime)
  }
}
