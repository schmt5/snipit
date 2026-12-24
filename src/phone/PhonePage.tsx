import { useSyncExternalStore } from 'react'
import { remote } from './remote.ts'

export function PhonePage() {
  const { status, connected, error } = useSyncExternalStore(remote.subscribe, remote.getState)

  if (status !== 'running') {
    return (
      <main className="welcome">
        <h1>Vierpunkt</h1>
        <p>Halte das Handy flach wie eine Fernbedienung. Die Oberkante zeigt zum Laptop.</p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="primary"
          disabled={status === 'starting'}
          onClick={() => remote.start()}
        >
          {status === 'starting' ? 'Sensor startet …' : 'Start'}
        </button>
      </main>
    )
  }

  // `pointerdown` statt `click`, damit der Schuss beim Berühren fällt und nicht beim Loslassen
  return (
    <main className="remote" onContextMenu={(event) => event.preventDefault()}>
      <p className="status" role="status">
        {connected ? 'Verbunden' : 'Verbindung zum Laptop unterbrochen'}
      </p>
      <button type="button" onPointerDown={() => remote.press('center')}>
        Zentrieren
        <small>Zuerst auf die Mitte des Bildschirms zeigen</small>
      </button>
      <button type="button" onPointerDown={() => remote.toggleScope()}>
        Zielfernrohr
      </button>
      <button type="button" className="trigger" onPointerDown={() => remote.press('fire')}>
        Schuss
      </button>
    </main>
  )
}
