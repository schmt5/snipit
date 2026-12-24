import { buildColorTable, DEFAULT_COLORS, sampleColor } from '../detection/color.ts'
import { detectBalls } from '../detection/detect.ts'
import type { FromWorker, ToWorker } from './messages.ts'

let table = buildColorTable(DEFAULT_COLORS)
let pendingSample: Extract<ToWorker, { type: 'sample' }> | null = null

const canvas = new OffscreenCanvas(1, 1)
const context = canvas.getContext('2d', { willReadFrequently: true })!

function send(message: FromWorker, transfer: Transferable[] = []): void {
  self.postMessage(message, { transfer })
}

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  switch (data.type) {
    case 'start':
      run(data.frames).catch((error: unknown) => send({ type: 'error', message: String(error) }))
      break
    case 'colors':
      table = buildColorTable(data.colors)
      break
    case 'sample':
      pendingSample = data
      break
  }
}

async function run(frames: ReadableStream<VideoFrame>): Promise<void> {
  const reader = frames.getReader()
  for (;;) {
    const { done, value: frame } = await reader.read()
    if (done) break
    process(frame)
  }
  send({ type: 'ended' })
}

function process(frame: VideoFrame): void {
  const start = performance.now()
  const { displayWidth: width, displayHeight: height } = frame
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  context.drawImage(frame, 0, 0, width, height)
  const image = context.getImageData(0, 0, width, height)
  const detection = detectBalls(image, table)

  if (pendingSample) {
    const { ball, x, y } = pendingSample
    pendingSample = null
    send({ type: 'sampled', ball, color: sampleColor(image, Math.floor(x), Math.floor(y)) })
  }
  send({ type: 'frame', frame, detection, duration: performance.now() - start }, [frame])
}
