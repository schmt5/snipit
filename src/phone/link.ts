import { ADDRESS_PATH, PHONE_EVENT, type PhoneMessage } from './messages.ts'

/** Die Verbindung gibt es nur im Entwicklungsserver, gestartet mit `npm run dev:handy`. */
const hot = import.meta.hot

export function sendToLaptop(message: PhoneMessage): void {
  hot?.send(PHONE_EVENT, message)
}

/** Gibt eine Funktion zurück, die das Zuhören beendet. */
export function listenToPhone(listener: (message: PhoneMessage) => void): () => void {
  hot?.on(PHONE_EVENT, listener)
  return () => hot?.off(PHONE_EVENT, listener)
}

/** Meldet, ob die Verbindung zum Laptop steht. */
export function watchConnection(listener: (connected: boolean) => void): () => void {
  const onConnect = () => listener(true)
  const onDisconnect = () => listener(false)
  hot?.on('vite:ws:connect', onConnect)
  hot?.on('vite:ws:disconnect', onDisconnect)
  return () => {
    hot?.off('vite:ws:connect', onConnect)
    hot?.off('vite:ws:disconnect', onDisconnect)
  }
}

/** Adressen der Handy-Seite. Leer, wenn der Server im WLAN nicht erreichbar ist. */
export async function phoneAddresses(): Promise<string[]> {
  if (!hot) return []
  try {
    const response = await fetch(ADDRESS_PATH)
    const urls: string[] = await response.json()
    return urls.map((url) => new URL('/handy/', url).href)
  } catch {
    // Der normale Entwicklungsserver kennt diese Adresse nicht
    return []
  }
}
