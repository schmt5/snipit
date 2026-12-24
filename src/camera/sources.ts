import { BALL_IDS, type PerBall } from '../rig/balls.ts'
import { projectRig } from '../rig/geometry.ts'

export interface Source {
  stream: MediaStream
  stop(): void
}

const WIDTH = 1280
const HEIGHT = 720

export async function openCamera(): Promise<Source> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { width: { ideal: WIDTH }, height: { ideal: HEIGHT }, frameRate: { ideal: 60 } },
  })
  return { stream, stop: () => stream.getTracks().forEach((track) => track.stop()) }
}

/** Spielt eine gespeicherte Testaufnahme in einer Schleife ab. */
export async function openRecording(file: File): Promise<Source> {
  const video = document.createElement('video')
  const url = URL.createObjectURL(file)
  video.src = url
  video.muted = true
  video.loop = true
  const release = () => {
    video.pause()
    video.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
  try {
    await video.play()
  } catch (error) {
    release()
    throw error
  }
  const stream = video.captureStream()
  return {
    stream,
    stop: () => {
      stream.getTracks().forEach((track) => track.stop())
      release()
    },
  }
}

const SIMULATED_COLORS: PerBall<string> = {
  pink: 'rgb(235 50 140)',
  green: 'rgb(40 190 70)',
  yellow: 'rgb(240 215 40)',
  blue: 'rgb(35 100 220)',
}

/** Gezeichnete Attrappe, die abwechselnd 5 Sekunden stillsteht und 5 Sekunden schwenkt. */
export function openSimulation(): Source {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT
  const context = canvas.getContext('2d')!
  const start = performance.now()

  const draw = () => {
    const seconds = (performance.now() - start) / 1000
    const phase = seconds % 10 < 5 ? 0 : ((seconds % 5) / 5) * 2 * Math.PI
    const pose = {
      position: { x: 4 * Math.sin(phase), y: 5, z: 80 },
      yaw: 10 * Math.sin(phase),
      pitch: 6 * Math.sin(2 * phase),
    }
    context.fillStyle = 'rgb(105 100 96)'
    context.fillRect(0, 0, WIDTH, HEIGHT)
    const balls = projectRig(pose, WIDTH, HEIGHT)
    for (const id of BALL_IDS.toSorted((a, b) => balls[b].depth - balls[a].depth)) {
      const { x, y, diameter } = balls[id]
      context.fillStyle = SIMULATED_COLORS[id]
      context.beginPath()
      context.arc(x, y, diameter / 2, 0, 2 * Math.PI)
      context.fill()
    }
  }
  draw()
  const timer = setInterval(draw, 1000 / 30)
  const stream = canvas.captureStream()
  return {
    stream,
    stop: () => {
      clearInterval(timer)
      stream.getTracks().forEach((track) => track.stop())
    },
  }
}
