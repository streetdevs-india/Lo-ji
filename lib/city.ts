/** Selected city — shared between navbar picker and outlets filter */

export const CITY_STORAGE_KEY = 'loji_selected_city'
export const CITY_CHANGED_EVENT = 'loji:city-changed'

export const DEFAULT_CITIES = [
  'Jaipur',
  'Noida',
  'Delhi',
  'Gurgaon',
  'Mumbai',
  'Bengaluru',
  'Pune',
  'Hyderabad',
  'Chandigarh',
] as const

export function getStoredCity(): string {
  if (typeof window === 'undefined') return 'Jaipur'
  try {
    return localStorage.getItem(CITY_STORAGE_KEY)?.trim() || 'Jaipur'
  } catch {
    return 'Jaipur'
  }
}

export function setStoredCity(city: string) {
  const next = city.trim() || 'Jaipur'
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
