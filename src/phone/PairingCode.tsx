import { use } from 'react'
import qrcode from 'qrcode-generator'
import { phoneAddresses } from './link.ts'
import { PHONE_PORT } from './messages.ts'
import './pairing.css'

const addresses = phoneAddresses()

/** Rand, den ein QR-Code zum Erkennen braucht. */
const QUIET = 4

function codePath(text: string) {
  const code = qrcode(0, 'M')
  code.addData(text)
  code.make()
  const count = code.getModuleCount()
  let path = ''
  for (let row = 0; row < count; row++) {
    for (let column = 0; column < count; column++) {
      if (code.isDark(row, column)) path += `M${column + QUIET} ${row + QUIET}h1v1h-1z`
    }
  }
  return { path, size: count + 2 * QUIET }
}

/** QR-Code zur Handy-Seite. Braucht einen Server, der im WLAN erreichbar ist. */
export function PairingCode() {
  const [address] = use(addresses)
  if (!address) {
    return (
      <p>
        Diese Seite läuft auf dem normalen Server, den das Handy nicht erreicht.{' '}
        <a href={`https://localhost:${PHONE_PORT}${location.pathname}`}>Zum Handy-Server wechseln</a>
        Falls er nicht läuft: <code>npm run dev:handy</code>.
      </p>
    )
  }
  const { path, size } = codePath(address)
  return (
    <figure className="pairing">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR-Code zur Handy-Seite">
        <rect width={size} height={size} fill="#fff" />
        <path d={path} fill="#000" shapeRendering="crispEdges" />
      </svg>
      <figcaption>
        Mit dem Android scannen, beide Geräte im selben WLAN. Chrome warnt vor dem Zertifikat:
        «Erweitert» und dann weiter zur Seite.{' '}
        <a href={address}>{address}</a>
      </figcaption>
    </figure>
  )
}
