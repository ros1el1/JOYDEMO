import { useState } from 'react'

export function useStored<T>(key: string, initial: T) {
  const [state, setState] = useState<T>(() => {
    try { const raw = localStorage.getItem(key); return raw == null ? initial : JSON.parse(raw) as T }
    catch { return initial }
  })
  function save(value: T | ((current: T) => T)) {
    setState(current => {
      const next = typeof value === 'function' ? (value as (current: T) => T)(current) : value
      try { localStorage.setItem(key, JSON.stringify(next)) }
      catch { window.dispatchEvent(new Event('joliday-storage-error')) }
      return next
    })
  }
  return [state, save] as const
}
