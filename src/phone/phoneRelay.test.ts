import { createServer, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { ADDRESS_PATH, PHONE_EVENT, type PhoneMessage } from './messages.ts'
import { networkUrls, phoneRelay } from './phoneRelay.ts'

let server: ViteDevServer
const sockets: WebSocket[] = []

beforeAll(async () => {
  server = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 5190 },
    optimizeDeps: { noDiscovery: true },
    plugins: [phoneRelay],
  })
  await server.listen()
})

afterAll(async () => {
  for (const socket of sockets) socket.close()
  await server.close()
})

/** Öffnet dieselbe Verbindung wie eine Seite und sammelt die Nachrichten des Handys. */
async function openPage() {
  const token = (server.config as unknown as { webSocketToken: string }).webSocketToken
  const url = server.resolvedUrls!.local[0].replace('http', 'ws')
  const socket = new WebSocket(`${url}?token=${token}`, 'vite-hmr')
  sockets.push(socket)
  const received: PhoneMessage[] = []
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(String(data))
    if (message.event === PHONE_EVENT) received.push(message.data)
  })
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }))
  const send = (data: PhoneMessage) =>
    socket.send(JSON.stringify({ type: 'custom', event: PHONE_EVENT, data }))
  return { received, send }
}

it('reicht Nachrichten in der richtigen Reihenfolge weiter, aber nicht an den Absender', async () => {
  const phone = await openPage()
  const laptop = await openPage()
  const messages: PhoneMessage[] = [
    { type: 'aim', time: 12, direction: { yaw: 1.25, pitch: -2 } },
    { type: 'fire', direction: { yaw: 1.2, pitch: -2 } },
    { type: 'raise' },
    { type: 'duck', down: true },
  ]
  messages.forEach(phone.send)
  await expect.poll(() => laptop.received).toEqual(messages)
  expect(phone.received).toEqual([])
})

it('nennt keine Adresse, wenn der Server nur lokal erreichbar ist', async () => {
  const response = await fetch(new URL(ADDRESS_PATH, server.resolvedUrls!.local[0]))
  expect(await response.json()).toEqual([])
})

it('nennt die Adresse im WLAN, aber nicht jene des Laptops für sich selbst', () => {
  const address = (value: string, family: 'IPv4' | 'IPv6', internal: boolean) => ({
    address: value,
    family,
    internal,
    netmask: '',
    mac: '',
    cidr: null,
    scopeid: 0,
  })
  const interfaces = {
    lo0: [address('127.0.0.1', 'IPv4', true)],
    en0: [address('fe80::1', 'IPv6', false), address('192.168.0.32', 'IPv4', false)],
  }
  expect(networkUrls('https://localhost:5174/', interfaces as never)).toEqual([
    'https://192.168.0.32:5174/',
  ])
})
