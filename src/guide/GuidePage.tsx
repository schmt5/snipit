import type { ReactNode } from 'react'
import type { BallId } from '../rig/balls.ts'
import { BallSection, CameraView, CutPlan, Overview, Setup, Template } from './drawings.tsx'
import {
  BALL,
  ballDistance,
  BUTT,
  cm,
  FRONT_DOWEL,
  GRIP,
  LATH,
  MOUSE_BOARD,
  PAIRS,
  PLATE,
  REAR_DOWEL,
} from './plan.ts'
import { useChecklist } from './useChecklist.ts'

const NAMES: Record<BallId, string> = { pink: 'Pink', green: 'Grün', yellow: 'Gelb', blue: 'Blau' }

const MATERIAL: [group: string, items: [id: string, text: string][]][] = [
  [
    'Holz',
    [
      ['lath', 'Latte aus Fichte, gehobelt, 24 × 48 mm, 1 m'],
      ['dowel', 'Rundstab aus Buche, 10 mm, 1 m'],
      ['plywood', 'Sperrholz, 15 mm dick, mindestens 30 × 20 cm'],
    ],
  ],
  [
    'Kugeln und Farbe',
    [
      ['balls', 'Tischtennisbälle aus Kunststoff, weiss, Aufschrift «40+», 4 Stück und 2 Reserve'],
      ['colors', 'Acrylfarbe auf Wasserbasis, matt: Pink, Grün, Gelb und Blau, alle kräftig'],
      ['grey', 'Acrylfarbe auf Wasserbasis, matt: Hellgrau oder Mittelgrau für das Holz'],
    ],
  ],
  [
    'Verbinden',
    [
      ['screws80', '4 Holzschrauben 4 × 80 mm, Senkkopf'],
      ['screws60', '2 Holzschrauben 4 × 60 mm, Senkkopf'],
      ['screws30', '2 Holzschrauben 3.5 × 30 mm, Senkkopf'],
      ['brackets', '2 Metallwinkel 40 × 40 × 15 mm mit Schrauben 3 × 12 mm'],
      ['glue', 'Holzleim'],
      ['epoxy', 'Zweikomponentenkleber für Kunststoff und Holz'],
      ['velcro', 'Klettband, selbstklebend und stark'],
    ],
  ],
  [
    'Abzug',
    [['mouse', 'Funkmaus, möglichst klein und flach. Prüfe, ob Schalter und Batterie gut erreichbar sind']],
  ],
  [
    'Werkzeug',
    [
      ['saw', 'Feine Handsäge und Stichsäge oder Laubsäge'],
      ['drill', 'Bohrmaschine, Holzbohrer 2.5, 4 und 10 mm, Senker'],
      ['clamps', '2 Schraubzwingen, Schraubendreher, Schutzbrille'],
      ['measure', 'Massstab, Winkel, Bleistift, Cutter'],
      ['paint', 'Pinsel, Schleifpapier 120 und 240'],
    ],
  ],
]

const PARTS: [part: string, name: string, size: string][] = [
  ['A', 'Lauf und Schaft', `Latte, ${cm(LATH.length)}`],
  ['B', 'Griff', `Latte, ${cm(GRIP.length)}, beide Enden ${GRIP.angle}° schräg`],
  ['C', 'Schulterstück', `Latte, ${cm(BUTT.length)}`],
  ['D', 'Kugelplatte', `Sperrholz, ${cm(PLATE.width)} × ${cm(PLATE.height)}, nach Schablone`],
  ['E', 'Mausbrett', `Sperrholz, ${cm(MOUSE_BOARD.length)} × ${cm(MOUSE_BOARD.width)}`],
  ['F', '3 lange Stäbe', `Rundstab, je ${cm(FRONT_DOWEL)}`],
  ['G', 'Kurzer Stab', `Rundstab, ${cm(REAR_DOWEL)}`],
  ['H', '4 Kugeln', `Tischtennisbälle, ${cm(BALL)}`],
]

function printTemplate() {
  const root = document.documentElement
  root.dataset.print = 'template'
  window.addEventListener('afterprint', () => delete root.dataset.print, { once: true })
  window.print()
}

function Step(props: { number: number; title: string; figure?: ReactNode; children: ReactNode }) {
  return (
    <li className={props.figure ? 'step with-figure' : 'step'}>
      <div className="step-text">
        <h3>
          <span className="step-number">{props.number}</span>
          {props.title}
        </h3>
        {props.children}
      </div>
      {props.figure}
    </li>
  )
}

function Check({ children }: { children: ReactNode }) {
  return (
    <p className="check">
      <strong>Prüfen:</strong> {children}
    </p>
  )
}

export function GuidePage() {
  const [checked, toggle] = useChecklist('vierpunkt.material')

  return (
    <>
      <header className="guide-header">
        <a href="/">Vierpunkt</a>
        <nav aria-label="Inhalt">
          <a href="#material">Material</a>
          <a href="#schablone">Schablone</a>
          <a href="#bauen">Bauen</a>
          <a href="#aufstellen">Aufstellen</a>
        </nav>
      </header>

      <main>
        <section className="intro">
          <h1>Gewehrattrappe bauen</h1>
          <p className="lead">
            Die Attrappe besteht aus einer Holzlatte, vier farbigen Kugeln und einer Funkmaus. Die
            Kamera erkennt an den Kugeln, wohin du zielst. Mit der Maus schiesst du.
          </p>
          <Overview />
        </section>

        <aside className="notice">
          <h2>Zuerst lesen</h2>
          <ul>
            <li>
              <strong>Nur zu Hause verwenden.</strong> In der Schweiz fallen Imitationswaffen unter
              das Waffengesetz, wenn man sie mit echten Feuerwaffen verwechseln kann (
              <a href="https://www.fedpol.admin.ch/dam/data/fedpol/sicherheit/waffen/merkblaetter/meldepflichtig/mb-handel-waffenrecht-d.pdf">
                Merkblatt von fedpol
              </a>
              ). Streich das Holz deshalb grau statt schwarz, lass die farbigen Kugeln dran und nimm
              die Attrappe nicht mit nach draussen.
            </li>
            <li>
              <strong>Bälle nie mit heissem Werkzeug bearbeiten.</strong> Alte Tischtennisbälle aus
              Zelluloid brennen sehr leicht. Bälle mit der Aufschrift «40+» sind aus Kunststoff.
            </li>
            <li>
              <strong>Teile zum Bohren und Sägen festklemmen</strong> und eine Schutzbrille tragen.
            </li>
          </ul>
        </aside>

        <section id="material">
          <h2>Material und Werkzeug</h2>
          <p>Hak ab, was du schon hast. Die Haken bleiben in diesem Browser gespeichert.</p>
          <div className="material">
            {MATERIAL.map(([group, items]) => (
              <fieldset key={group}>
                <legend>{group}</legend>
                {items.map(([id, text]) => (
                  <label key={id}>
                    <input type="checkbox" checked={checked.has(id)} onChange={() => toggle(id)} />
                    <span>{text}</span>
                  </label>
                ))}
              </fieldset>
            ))}
          </div>

          <h3>Teile</h3>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Teil</th>
                  <th scope="col">Name</th>
                  <th scope="col">Zuschnitt</th>
                </tr>
              </thead>
              <tbody>
                {PARTS.map(([part, name, size]) => (
                  <tr key={part}>
                    <th scope="row">{part}</th>
                    <td>{name}</td>
                    <td>{size}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <CutPlan />
        </section>

        <section id="schablone" className="template">
          <div className="template-text">
            <h2>Bohrschablone für die Kugelplatte</h2>
            <p>
              Druck die Schablone auf A4 im Querformat, mit Skalierung 100 % und ohne «An Seite
              anpassen». Miss danach die Kontrollstrecke nach. Sie muss genau 5&nbsp;cm lang sein.
            </p>
            <button type="button" onClick={printTemplate}>
              Schablone drucken
            </button>
          </div>
          <Template />
        </section>

        <section id="bauen">
          <h2>Bauen</h2>
          <p>
            Wichtig ist, dass am Schluss nichts wackelt. Ein Millimeter Abweichung bei den Massen
            schadet dagegen nicht, weil das Programm später mit den gemessenen Abständen rechnet.
          </p>

          <ol className="steps">
            <Step number={1} title="Kugeln vorbereiten und Farben testen" figure={<BallSection />}>
              <ol>
                <li>
                  Bohr in jeden Ball ein Loch von 4&nbsp;mm. Erweitere es mit dem Cutter vorsichtig, bis
                  der Rundstab streng hineinpasst.
                </li>
                <li>Schleif die Bälle mit Papier 240 leicht an und wisch sie ab.</li>
                <li>
                  Steck sie auf einen Stab und streich sie zwei- bis dreimal: Pink, Grün, Gelb und
                  Blau. Lass jede Schicht trocknen.
                </li>
              </ol>
              <Check>
                Öffne die <a href="/">Erkennung</a>, starte die Kamera und halte die Bälle in 80&nbsp;cm
                Abstand ins Bild. Wähl für jede Kugel die Farbe. Alle vier sollen dauerhaft bei
                100&nbsp;% stehen. Klappt das nicht, änderst du die Farbe jetzt und nicht erst am Schluss.
              </Check>
            </Step>

            <Step number={2} title="Holz zuschneiden">
              <ol>
                <li>
                  Säg die Latte in die Teile A, B und C. Schneide bei Teil B beide Enden{' '}
                  {GRIP.angle}° schräg und parallel zueinander.
                </li>
                <li>
                  Säg vom Rundstab drei Stücke von {cm(FRONT_DOWEL)} und eines von {cm(REAR_DOWEL)}.
                  Die drei langen Stäbe müssen genau gleich lang sein.
                </li>
                <li>
                  Säg das Mausbrett E aus dem Sperrholz. Die Platte D folgt im nächsten Schritt.
                </li>
                <li>Brich alle Kanten mit Papier 120. Runde den Griff gut ab.</li>
              </ol>
            </Step>

            <Step number={3} title="Kugelplatte bohren und aussägen" figure={<CameraView />}>
              <ol>
                <li>
                  Kleb die <a href="#schablone">Schablone</a> auf das Sperrholz. Diese Seite zeigt
                  später zur Kamera.
                </li>
                <li>
                  Bohr die vier Löcher mit 10&nbsp;mm, bevor du sägst. Halte die Bohrmaschine genau
                  senkrecht und leg ein Restholz darunter.
                </li>
                <li>Bohr die zwei Schraubenlöcher mit 4&nbsp;mm und senk sie auf der Vorderseite an.</li>
                <li>
                  Säg den Umriss aus. Durch den Ausschnitt oben siehst du später den Bildschirm.
                </li>
              </ol>
              <Check>
                Steck die drei langen Stäbe ein. Sie sollen streng sitzen und parallel stehen.
              </Check>
            </Step>

            <Step number={4} title="Schulterstück und Griff anbauen">
              <ol>
                <li>
                  Setz das Schulterstück C hinten an die Latte A, oben bündig. Bohr zwei Löcher vor,
                  gib Leim an und schraub es mit zwei Schrauben 4 × 80&nbsp;mm fest.
                </li>
                <li>
                  Zeichne unten an der Latte {cm(GRIP.start)} ab dem hinteren Ende an. Dort beginnt
                  der Griff B. Sein unteres Ende zeigt schräg nach hinten.
                </li>
                <li>
                  Bohr bei 26 und 28&nbsp;cm von oben durch die Latte bis in den Griff. Leim den Griff an und
                  schraub ihn mit zwei Schrauben 4 × 80&nbsp;mm fest.
                </li>
                <li>
                  Schraub das Mausbrett E bei {cm(MOUSE_BOARD.start)} unter die Latte, mit den
                  Schrauben 3.5 × 30&nbsp;mm. Die Köpfe müssen versenkt sein.
                </li>
              </ol>
              <p className="tip">
                Bohr in Latte und Griff mit 2.5&nbsp;mm vor, damit das Holz nicht reisst. Das Stück, durch
                das die Schraube zuerst geht, bohrst du mit 4&nbsp;mm.
              </p>
            </Step>

            <Step number={5} title="Kugelplatte montieren">
              <ol>
                <li>
                  Halte die Platte D vorne an die Latte, den Ausschnitt nach oben. Das mittlere Loch
                  liegt genau in der Mitte der Latte.
                </li>
                <li>Bohr durch das mittlere Loch 2&nbsp;cm tief mit 10&nbsp;mm in die Latte.</li>
                <li>
                  Steck den kurzen Stab G zum Ausrichten ein, ohne Leim. Schraub die Platte mit Leim
                  und den zwei Schrauben 4 × 60&nbsp;mm fest.
                </li>
                <li>
                  Zieh den Stab G wieder heraus und wisch Leimreste aus dem Loch.
                </li>
                <li>Schraub links und rechts je einen Metallwinkel an Latte und Platte.</li>
              </ol>
              <Check>
                Halte die Latte fest und drück an einer Ecke der Platte. Es darf sich nichts bewegen.
              </Check>
            </Step>

            <Step number={6} title="Holz grau streichen">
              <ol>
                <li>
                  Kleb alle Klebestellen ab, denn auf Farbe hält Leim schlecht: die Löcher der
                  Platte, vorne an jedem Stab 4&nbsp;cm für die Kugel und hinten 1.5&nbsp;cm bei F und 3.5&nbsp;cm
                  bei G.
                </li>
                <li>
                  Streich Holz, Stäbe und Metallwinkel matt grau. Rohes Holz ist gelblich und könnte
                  mit der gelben Kugel verwechselt werden.
                </li>
              </ol>
            </Step>

            <Step number={7} title="Trocken aufstecken und testen">
              <ol>
                <li>Steck die Stäbe in die Platte und die Kugeln auf die Stäbe, noch ohne Leim.</li>
                <li>
                  Aus Sicht der Kamera gehört Pink nach oben links, Grün nach oben rechts, Gelb nach
                  unten und Blau in die Mitte.
                </li>
              </ol>
              <Check>
                Ziel in der <a href="/">Erkennung</a> auf alle vier Ecken des Bildschirms. Die Kugeln
                sollen immer bei 100&nbsp;% bleiben. Leg die Attrappe dann ruhig ab. Das Zittern soll unter
                0.3 Pixel liegen, das sind rechnerisch etwa 1.5&nbsp;mm auf dem Bildschirm.
              </Check>
              <ul className="tip">
                <li>Eine Kugel verschwindet in den Ecken: Geh etwas weiter weg.</li>
                <li>Das Zittern ist zu gross: Mach mehr Licht oder geh näher heran.</li>
              </ul>
            </Step>

            <Step number={8} title="Alles festleimen">
              <ol>
                <li>
                  Leim die Stäbe mit Holzleim in die Platte. Alle drei langen Stäbe sollen hinten
                  bündig mit der Platte abschliessen.
                </li>
                <li>
                  Kleb die Kugeln mit Zweikomponentenkleber auf. Der Stab muss innen anstossen, und
                  der Kleber gehört auch aussen rund um das Loch.
                </li>
                <li>Lass alles nach Angabe auf der Packung aushärten, am besten über Nacht.</li>
              </ol>
            </Step>

            <Step number={9} title="Maus befestigen">
              <ol>
                <li>Kleb den Sensor der Maus ab.</li>
                <li>
                  Befestige die Maus mit Klettband kopfüber unter dem Mausbrett. Die Tasten zeigen
                  nach hinten zum Griff.
                </li>
                <li>
                  Verschieb sie so, dass dein Zeigefinger die linke Taste gut nach oben drücken kann.
                </li>
              </ol>
              <Check>
                Klick zwanzigmal in normaler Haltung. Jeder Klick soll ankommen. Nach einer Pause
                schläft die Maus vielleicht, dann weckt sie erst der erste Klick.
              </Check>
            </Step>

            <Step number={10} title="Nachmessen und aufschreiben">
              <p>
                Miss jeweils von Aussenkante zu Aussenkante der zwei Kugeln und zieh {cm(BALL)} ab.
                Schreib die sechs Werte auf den Millimeter genau auf. Das Programm braucht sie im
                nächsten Schritt für die Zielberechnung.
              </p>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Von</th>
                    <th scope="col">Bis</th>
                    <th scope="col">Zielwert</th>
                  </tr>
                </thead>
                <tbody>
                  {PAIRS.map((pair) => (
                    <tr key={pair.join()}>
                      {pair.map((id) => (
                        <td key={id}>
                          <span className={`dot ${id}`} aria-hidden="true" /> {NAMES[id]}
                        </td>
                      ))}
                      <td>{cm(ballDistance(pair))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Step>
          </ol>
        </section>

        <section id="aufstellen">
          <h2>Aufstellen</h2>
          <Setup />
          <ul className="setup-tips">
            <li>Setz dich so hin, dass der Lauf etwa auf der Höhe der Kamera liegt.</li>
            <li>Plan ungefähr 2&nbsp;m Platz zwischen Stuhllehne und Laptop ein.</li>
            <li>Das Licht soll von vorne auf die Kugeln fallen, nicht von hinten.</li>
            <li>
              Pass auf, dass Pink, Grün, Gelb und Blau sonst nirgends im Bild vorkommen, auch nicht
              auf deiner Kleidung.
            </li>
          </ul>
        </section>
      </main>
    </>
  )
}
