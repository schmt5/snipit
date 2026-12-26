import { useSyncExternalStore } from 'react'
import { BALL_IDS } from '../rig/balls.ts'
import { MARKER_FILL } from './markers.ts'
import { remote, type RemoteState } from './remote.ts'

export function PhonePage() {
  const state = useSyncExternalStore(remote.subscribe, remote.getState)
  return state.status === 'running' ? <Controls {...state} /> : <Welcome {...state} />
}

function Welcome({ status, error }: RemoteState) {
  return (
    <main className="welcome">
      <h1>Vierpunkt</h1>
      <p>
        Halte das Handy quer wie beim Fotografieren, aber so tief, dass du darüber auf den Laptop
        siehst. Aus etwa 60 cm Abstand sieht die Rückkamera alle vier Farbpunkte.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="primary"
        disabled={status === 'starting'}
        onClick={() => void remote.start()}
      >
        {status === 'starting' ? 'Startet …' : 'Start'}
      </button>
      <p className="note">Chrome fragt nach der Kamera. Die Bilder bleiben auf dem Handy.</p>
    </main>
  )
}

function hintOf({ connected, cameraError, sighted }: RemoteState): string {
  if (!connected) return 'Verbindung zum Laptop unterbrochen'
  if (cameraError) return cameraError
  return sighted ? 'Alle Farbpunkte im Bild' : 'Halte alle vier Farbpunkte ins Bild'
}

function Controls(state: RemoteState) {
  const { stream, found, needsCenter } = state
  // `pointerdown` statt `click`, damit der Schuss beim Berühren fällt und nicht beim Loslassen
  return (
    <main className="remote" onContextMenu={(event) => event.preventDefault()}>
      <video
        ref={(video) => {
          if (video && video.srcObject !== stream) video.srcObject = stream
        }}
        autoPlay
        muted
        playsInline
      />
      <div className="left">
        <button type="button" onPointerDown={() => remote.toggleAim()}>
          Zielen
        </button>
        <button
          type="button"
          onPointerDown={(event) => {
            // Der Daumen darf beim Halten von der Taste rutschen
            event.currentTarget.setPointerCapture(event.pointerId)
            remote.duck(true)
          }}
          onLostPointerCapture={() => remote.duck(false)}
        >
          Ducken
          <small>gedrückt halten</small>
        </button>
      </div>
      <section>
        <div className="screen" aria-hidden="true">
          {BALL_IDS.map((id) => (
            <span
              key={id}
              className={id}
              style={{ borderColor: MARKER_FILL[id], background: found[id] ? MARKER_FILL[id] : undefined }}
            />
          ))}
        </div>
        <p role="status">{hintOf(state)}</p>
        {needsCenter && (
          <button type="button" onPointerDown={() => remote.press('center')}>
            Zentrieren
            <small>Zuerst auf die Mitte des Bildschirms zeigen</small>
          </button>
        )}
      </section>
      <button type="button" onPointerDown={() => remote.press('fire')}>
        Schuss
      </button>
    </main>
  )
}
