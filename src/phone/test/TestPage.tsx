import { Suspense, useSyncExternalStore } from 'react'
import { PairingCode } from '../PairingCode.tsx'
import { range } from './range.ts'

const format = (value: number | null, digits: number, unit: string) =>
  value === null ? '–' : `${value.toFixed(digits)} ${unit}`

const percent = (value: number) => `${Math.round(value * 100)} %`

export function TestPage() {
  const state = useSyncExternalStore(range.subscribe, range.getState)
  const { settings, connected, lags } = state

  return (
    <main>
      <header>
        <h1>Handy testen</h1>
        <p role="status">{connected ? 'Handy verbunden' : 'Kein Handy verbunden'}</p>
      </header>
      <div className="layout">
        <div className="preview">
          <canvas ref={range.attachCanvas} />
        </div>
        <aside>
          {!connected && (
            <section>
              <h2>Verbinden</h2>
              <Suspense>
                <PairingCode />
              </Suspense>
            </section>
          )}
          <section>
            <h2>Farbpunkte</h2>
            <dl>
              <dt>Bilder mit allen vier</dt>
              <dd>{format(state.sightRate, 0, 'pro s')}</dd>
              <dt>Kamera neben Gyroskop (1 s)</dt>
              <dd>{format(state.miss, 1, 'mm')}</dd>
              <dt>Nachhinken kurz / lang</dt>
              <dd>{lags ? lags.map(percent).join(' / ') : '–'}</dd>
            </dl>
            <p className="note">
              Schwenke einige Male zwischen den Scheiben hin und her, damit der Laptop die Kamera
              kennenlernt. Bei «lang» zeigt sich, wie stark das Handy sein Bild stabilisiert.
            </p>
          </section>
          <section>
            <h2>Gyroskop</h2>
            <dl>
              <dt>Datenrate</dt>
              <dd>{format(state.rate, 0, 'pro s')}</dd>
              <dt>Längste Lücke (10 s)</dt>
              <dd>{format(state.longestGap, 0, 'ms')}</dd>
              <dt>Zittern (1 s)</dt>
              <dd>{format(state.jitter, 3, '°')}</dd>
            </dl>
          </section>
          <section>
            <h2>Einstellungen</h2>
            <label>
              Abstand zum Bildschirm, solange die Farbpunkte fehlen: {settings.distanceCm} cm
              <input
                type="range"
                min={20}
                max={200}
                step={5}
                value={settings.distanceCm}
                onChange={(event) => range.configure({ distanceCm: event.target.valueAsNumber })}
              />
            </label>
            <label>
              Dämpfung im Zielfernrohr: {settings.scopeDamping}×
              <input
                type="range"
                min={1}
                max={9}
                step={0.5}
                value={settings.scopeDamping}
                onChange={(event) => range.configure({ scopeDamping: event.target.valueAsNumber })}
              />
            </label>
          </section>
          <p className="note">
            Schiessen und Zielfernrohr gehen auch mit der linken und rechten Maustaste. Die kleinsten
            Scheiben sind so gross wie ein Kopf im Spiel.
          </p>
        </aside>
      </div>
    </main>
  )
}
