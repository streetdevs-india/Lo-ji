/** Selected city — Lo-ji launches in Rohtak only for now */

export const CITY_STORAGE_KEY = 'loji_selected_city'
export const CITY_CHANGED_EVENT = 'loji:city-changed'

export const DEFAULT_CITY = 'Rohtak'

export const DEFAULT_CITIES = [DEFAULT_CITY] as const

export function getStoredCity(): string {
  return DEFAULT_CITY
}

export function setStoredCity(_city?: string) {
  const next = DEFAULT_CITY
  try {
    localStorage.setItem(CITY_STORAGE_KEY, next)
  } catch {
    /* ignore */
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(CITY_CHANGED_EVENT, { detail: { city: next } }),
    )
  }
}
