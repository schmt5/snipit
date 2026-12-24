import { useState } from 'react'

function load(key: string): Set<string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return new Set(Array.isArray(stored) ? stored.filter((id) => typeof id === 'string') : [])
  } catch {
    return new Set()
  }
}

/** Abgehakte Einträge einer Liste, in diesem Browser gespeichert. */
export function useChecklist(key: string): [ReadonlySet<string>, (id: string) => void] {
  const [checked, setChecked] = useState(() => load(key))
  const toggle = (id: string) => {
    const next = new Set(checked)
    if (!next.delete(id)) next.add(id)
    localStorage.setItem(key, JSON.stringify([...next]))
    setChecked(next)
  }
  return [checked, toggle]
}
