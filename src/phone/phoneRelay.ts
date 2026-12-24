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
      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify(server.resolvedUrls?.network ?? []))
    })
  },
}
