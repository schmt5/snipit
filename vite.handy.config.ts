import basicSsl from '@vitejs/plugin-basic-ssl'
import { mergeConfig } from 'vite'
import { PHONE_PORT } from './src/phone/messages.ts'
import { phoneRelay } from './src/phone/phoneRelay.ts'
import config from './vite.config.ts'

/**
 * Entwicklungsserver für die Steuerung mit dem Handy. Er ist im WLAN erreichbar und verwendet HTTPS
 * mit einem selbst ausgestellten Zertifikat, weil Chrome die Bewegungssensoren sonst sperrt.
 */
export default mergeConfig(config, {
  devtools: false,
  server: { host: true, port: PHONE_PORT, strictPort: true },
  plugins: [basicSsl(), phoneRelay],
})
