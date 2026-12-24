import { DEFAULT_SETTINGS, type PhoneAimSettings } from './phoneAim.ts'

const KEY = 'vierpunkt.handy'

/** Einstellungen der Testseite, die auch im Spiel gelten. */
export function loadSettings(): PhoneAimSettings {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return DEFAULT_SETTINGS
  }
}

export function saveSettings(settings: PhoneAimSettings): void {
  localStorage.setItem(KEY, JSON.stringify(settings))
}
