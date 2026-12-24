/** Schnittstellen von Chrome, die in den Typen von TypeScript fehlen. */
declare class MediaStreamTrackProcessor {
  constructor(init: { track: MediaStreamTrack; maxBufferSize?: number })
  readonly readable: ReadableStream<VideoFrame>
}

interface HTMLVideoElement {
  captureStream(): MediaStream
}
