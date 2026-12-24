import type { BallColor } from '../detection/color.ts'
import type { Detection } from '../detection/detect.ts'
import type { BallId, PerBall } from '../rig/balls.ts'

export type ToWorker =
  | { type: 'start'; frames: ReadableStream<VideoFrame> }
  | { type: 'colors'; colors: PerBall<BallColor> }
  | { type: 'sample'; ball: BallId; x: number; y: number }

export type FromWorker =
  | {
      type: 'frame'
      /** Muss vom Empfänger geschlossen werden, sonst liefert die Kamera keine Bilder mehr. */
      frame: VideoFrame
      detection: Detection
      /** Rechenzeit für dieses Bild in Millisekunden. */
      duration: number
    }
  | { type: 'sampled'; ball: BallId; color: BallColor | null }
  | { type: 'ended' }
  | { type: 'error'; message: string }
