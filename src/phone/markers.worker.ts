import { buildColorTable } from '../detection/color.ts'
import { findMarkers, type MarkerSearch } from './findMarkers.ts'
import { MARKER_COLORS } from './markers.ts'

/** Ergebnis für ein Kamerabild. Zeiten in Millisekunden. */
export interface MarkerFrame extends MarkerSearch {
  /** Zeitstempel der Kamera. */
  timestamp: number
  /** Ankunft in Millisekunden seit 1970, damit sie auch ausserhalb des Workers gilt. */
  arrived: number
}

const table = buildColorTable(MARKER_COLORS)
const canvas = new OffscreenCanvas(1, 1)
const context = canvas.getContext('2d', { willReadFrequently: true })!

self.onmessage = async ({ data }: MessageEvent<ReadableStream<VideoFrame>>) => {
  const reader = data.getReader()
  for (;;) {
    const { done, value: frame } = await reader.read()
    if (done) return
    self.postMessage(search(frame))
  }
}

function search(frame: VideoFrame): MarkerFrame {
  const arrived = performance.timeOrigin + performance.now()
  const timestamp = frame.timestamp / 1000
  const { displayWidth: width, displayHeight: height } = frame
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  context.drawImage(frame, 0, 0, width, height)
  // Ohne das liefert die Kamera keine Bilder mehr
  frame.close()
  return { ...findMarkers(context.getImageData(0, 0, width, height), table), timestamp, arrived }
}
