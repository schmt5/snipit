import { ExposureSearch } from './exposure.ts'
import { FrameClock } from './frameClock.ts'
import type { MarkerSearch } from './findMarkers.ts'
import type { MarkerFrame } from './markers.worker.ts'

/** `time` ist der geschätzte Zeitpunkt der Aufnahme auf der Uhr von `performance.now()`. */
type Listener = (search: MarkerSearch, time: number) => void

/** Öffnet die Rückkamera und sucht in jedem Bild die Farbpunkte. Wirft, wenn die Kamera gesperrt ist. */
export async function openMarkerCamera(listener: Listener): Promise<MediaStream> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: {
      facingMode: 'environment',
      width: { ideal: 1280 },
      height: { ideal: 720 },
      frameRate: { ideal: 60 },
    },
  })
  const [track] = stream.getVideoTracks()
  const clock = new FrameClock()
  const exposure = new ExposureSearch()

  const worker = new Worker(new URL('./markers.worker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = ({ data }: MessageEvent<MarkerFrame>) => {
    const time = clock.capturedAt(data.timestamp, data.arrived - performance.timeOrigin)
    listener(data, time)
    const correction = exposure.next(time, data.corners !== null)
    if (correction !== null) correctExposure(track, correction)
  }
  // Nur ein Bild im Puffer: Ist die Erkennung zu langsam, fallen Bilder weg statt sich zu stauen
  const { readable } = new MediaStreamTrackProcessor({ track, maxBufferSize: 1 })
  worker.postMessage(readable, [readable])
  return stream
}

/** Nicht jede Kamera lässt sich korrigieren. Dann bleibt es bei der Automatik. */
function correctExposure(track: MediaStreamTrack, stops: number): void {
  const range = track.getCapabilities().exposureCompensation
  if (!range) return
  const exposureCompensation = Math.min(range.max, Math.max(range.min, stops))
  track.applyConstraints({ advanced: [{ exposureCompensation }] }).catch(() => {})
}
