import { useRef, useState, useSyncExternalStore, type MouseEvent } from 'react'
import { tracker, type BallStats, type SourceKind, type TrackerState } from '../camera/tracker.ts'
import { BALL_IDS, type BallId, type PerBall } from '../rig/balls.ts'

const BALLS: PerBall<{ name: string; position: string }> = {
  pink: { name: 'Pink', position: 'vorne, oben links' },
  green: { name: 'Grün', position: 'vorne, oben rechts' },
  yellow: { name: 'Gelb', position: 'vorne, unten' },
  blue: { name: 'Blau', position: 'hinten, Laufachse' },
}

const SOURCES: Record<SourceKind, string> = {
  camera: 'Kamera',
  recording: 'Aufnahme',
  simulation: 'Simulation',
}

const formatNumber = (value: number | null | undefined, digits = 0) =>
  value == null ? '–' : value.toFixed(digits)

export function DetectionView() {
  const state = useSyncExternalStore(tracker.subscribe, tracker.getState)
  const [picking, setPicking] = useState<BallId | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const running = state.status === 'running'
  const activePick = running ? picking : null

  const pick = (event: MouseEvent<HTMLCanvasElement>) => {
    if (!activePick) return
    const canvas = event.currentTarget
    const box = canvas.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * canvas.width
    const y = ((event.clientY - box.top) / box.height) * canvas.height
    tracker.pickColor(activePick, x, y)
    setPicking(null)
  }

  return (
    <main>
      <header>
        <h1>Vierpunkt: Erkennung</h1>
        <div className="actions">
          <a href="/spiel/">Spiel</a>
          <a href="/anleitung/">Anleitung</a>
          {state.status === 'idle' ? (
            <>
              <button type="button" className="primary" onClick={() => tracker.startCamera()}>
                Kamera starten
              </button>
              <button type="button" onClick={() => fileInput.current?.click()}>
                Aufnahme öffnen
              </button>
              <button type="button" onClick={() => tracker.startSimulation()}>
                Simulation
              </button>
            </>
          ) : (
            <>
              <button type="button" disabled={!running || state.recording} onClick={() => tracker.saveClip()}>
                {state.recording ? 'Nimmt 10 s auf …' : '10 s aufnehmen'}
              </button>
              <button type="button" onClick={() => tracker.stop()}>
                Stoppen
              </button>
            </>
          )}
          <input
            ref={fileInput}
            type="file"
            accept="video/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (file) tracker.startRecording(file)
            }}
          />
        </div>
      </header>

      {state.error && (
        <p className="error" role="alert">
          {state.error}
        </p>
      )}

      <div className="layout">
        <div className="preview">
          <canvas
            ref={tracker.attachCanvas}
            width={1280}
            height={720}
            hidden={!running}
            className={activePick ? 'picking' : undefined}
            onClick={pick}
          />
          {!running && (
            <p className="placeholder">
              {state.status === 'starting' ? 'Quelle wird gestartet …' : 'Noch kein Bild'}
            </p>
          )}
          {activePick && (
            <p className="hint">Klick im Bild auf die Kugel {BALLS[activePick].name}.</p>
          )}
        </div>

        <aside>
          <Measurements state={state} />
          <section>
            <h2>Kugeln</h2>
            <ul className="balls">
              {BALL_IDS.map((id, index) => (
                <BallRow
                  key={id}
                  number={index + 1}
                  name={BALLS[id].name}
                  position={BALLS[id].position}
                  hue={state.colors[id].hue}
                  stats={state.stats?.balls[id]}
                  picking={activePick === id}
                  disabled={!running}
                  onPick={() => setPicking(activePick === id ? null : id)}
                />
              ))}
            </ul>
            <button type="button" onClick={() => tracker.resetColors()}>
              Farben zurücksetzen
            </button>
          </section>
          <p className="note">
            Das Zittern ist nur aussagekräftig, wenn die Kugeln still stehen. Leg sie dafür ab. Das
            Bild ist nicht gespiegelt.
          </p>
        </aside>
      </div>
    </main>
  )
}

function Measurements({ state: { source, stats } }: { state: TrackerState }) {
  return (
    <section>
      <h2>Messwerte</h2>
      <dl>
        <dt>Quelle</dt>
        <dd>{source ? SOURCES[source] : '–'}</dd>
        <dt>Auflösung</dt>
        <dd>{stats ? `${stats.width} × ${stats.height}` : '–'}</dd>
        <dt>Bilder pro Sekunde</dt>
        <dd>
          {formatNumber(stats?.fps, 1)}
          {stats?.nominalFps ? ` von ${formatNumber(stats.nominalFps)}` : ''}
        </dd>
        <dt>Rechenzeit pro Bild</dt>
        <dd>{formatNumber(stats?.duration, 1)} ms</dd>
      </dl>
    </section>
  )
}

interface BallRowProps {
  number: number
  name: string
  position: string
  hue: number
  stats: BallStats | undefined
  picking: boolean
  disabled: boolean
  onPick: () => void
}

function BallRow({ number, name, position, hue, stats, picking, disabled, onPick }: BallRowProps) {
  return (
    <li>
      <span className="swatch" style={{ background: `hsl(${hue} 85% 55%)` }} aria-hidden="true" />
      <div>
        <strong>
          {number} {name}
        </strong>
        <span className="position">{position}</span>
      </div>
      <button type="button" aria-pressed={picking} disabled={disabled} onClick={onPick}>
        Farbe wählen
      </button>
      <dl>
        <div>
          <dt>Erkannt</dt>
          <dd>{stats ? `${Math.round(stats.foundShare * 100)} %` : '–'}</dd>
        </div>
        <div>
          <dt>Grösse</dt>
          <dd>{formatNumber(stats?.diameter)} px</dd>
        </div>
        <div>
          <dt>Zittern</dt>
          <dd>{formatNumber(stats?.jitter, 2)} px</dd>
        </div>
      </dl>
    </li>
  )
}
