import { Suspense, useRef, useSyncExternalStore } from 'react'
import { runner } from '../game/runner.ts'
import { PairingCode } from '../phone/PairingCode.tsx'

export function GamePage() {
  const playing = useSyncExternalStore(runner.subscribe, runner.isPlaying)
  const phone = useSyncExternalStore(runner.subscribe, runner.getPhoneState)
  const stage = useRef<HTMLDivElement>(null)

  const startFullscreen = async () => {
    // Zuerst das Vollbild, weil Chrome den Mauszeiger beim Wechsel wieder freigibt
    await stage.current?.requestFullscreen().catch(() => {})
    runner.start()
  }

  return (
    <div className="stage" ref={stage}>
      <canvas ref={runner.attachCanvas} className={playing ? 'aiming' : undefined} />
      {!playing && (
        <section className="start">
          <div className="actions">
            <button type="button" className="primary" onClick={startFullscreen}>
              Im Vollbild spielen
            </button>
            <button type="button" onClick={() => runner.start()}>
              Im Fenster spielen
            </button>
          </div>
          <dl>
            <dt>Zielen</dt>
            <dd>rechte Maustaste</dd>
            <dt>Schuss</dt>
            <dd>linke Maustaste, danach lädt das Gewehr nach</dd>
            <dt>In Deckung gehen</dt>
            <dd>Leertaste halten</dd>
            <dt>Beim Zielen Atem anhalten</dt>
            <dd>Umschalttaste halten</dd>
            <dt>Pause</dt>
            <dd>Esc</dd>
          </dl>
          {phone !== 'missing' && (
            <p role="status">
              {phone === 'sighted'
                ? 'Handy verbunden, es sieht alle vier Farbpunkte.'
                : 'Handy verbunden. Halte es quer, sodass die Kamera alle vier Farbpunkte sieht.'}
            </p>
          )}
          {/* Die Verbindung zum Handy gibt es bisher nur im Entwicklungsserver */}
          {import.meta.env.DEV && phone === 'missing' && (
            <details>
              <summary>Mit dem Handy zielen</summary>
              <Suspense>
                <PairingCode />
              </Suspense>
            </details>
          )}
        </section>
      )}
    </div>
  )
}
