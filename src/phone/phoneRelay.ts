import { networkInterfaces } from 'node:os'
import type { Plugin } from 'vite'
import { ADDRESS_PATH, PHONE_EVENT } from './messages.ts'

/** Teil des Entwicklungsservers: reicht Nachrichten des Handys an alle anderen offenen Seiten weiter. */
export const phoneRelay: Plugin = {
  name: 'vierpunkt-handy',
  apply: 'serve',
  configureServer(server) {
    server.ws.on(PHONE_EVENT, (message, sender) => {
      for (const client of server.ws.clients) {
        if (client !== sender) client.send(PHONE_EVENT, message)
      }
    })
    server.middlewares.use(ADDRESS_PATH, (_request, response) => {
      const { host } = server.config.server
      const reachable = host === true || host === '0.0.0.0'
      const [local] = server.resolvedUrls?.local ?? []
      // Bei jeder Anfrage neu, denn der Laptop kann inzwischen in einem anderen WLAN sein
      const urls = reachable && local ? networkUrls(local, networkInterfaces()) : []
      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify(urls))
    })
  },
}

/** Adressen, unter denen andere Geräte im selben Netz den Server erreichen. */
export function networkUrls(
  local: string,
  interfaces: ReturnType<typeof networkInterfaces>,
): string[] {
  return Object.values(interfaces)
    .flatMap((addresses) => addresses ?? [])
    .filter(({ family, internal }) => family === 'IPv4' && !internal)
    .map(({ address }) => {
      const url = new URL(local)
      url.hostname = address
      return url.href
    })
}
