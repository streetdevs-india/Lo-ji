/** Client-only helpers: remember outlet partners for soft redirect to /outlet */

export const OUTLET_EMAIL_KEY = 'loji_outlet_email'
export const OUTLET_PENDING_KEY = 'loji_outlet_pending'
export const OUTLET_PARTNER_KEY = 'loji_outlet_partner'

export function markOutletPartner(email?: string | null) {
  try {
    localStorage.setItem(OUTLET_PARTNER_KEY, '1')
    const e = email?.trim()
    if (e) {
      localStorage.setItem(OUTLET_EMAIL_KEY, e)
      sessionStorage.setItem(OUTLET_EMAIL_KEY, e)
    }
  } catch {
    /* ignore */
  }
}

export function markOutletPending(email: string) {
  try {
    markOutletPartner(email)
    sessionStorage.setItem(OUTLET_PENDING_KEY, '1')
    localStorage.setItem(OUTLET_PENDING_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function clearOutletPending() {
  try {
    sessionStorage.removeItem(OUTLET_PENDING_KEY)
    localStorage.removeItem(OUTLET_PENDING_KEY)
  } catch {
    /* ignore */
  }
}

export function isOutletPartnerMarked(): boolean {
  try {
    return (
      localStorage.getItem(OUTLET_PARTNER_KEY) === '1' ||
      Boolean(localStorage.getItem(OUTLET_EMAIL_KEY)?.trim()) ||
      Boolean(sessionStorage.getItem(OUTLET_EMAIL_KEY)?.trim())
    )
  } catch {
    return false
  }
}

export function getOutletPrefillEmail(): string | null {
  try {
    const params = new URLSearchParams(window.location.search)
    const fromQuery = params.get('email')?.trim()
    if (fromQuery) return fromQuery
    return (
      sessionStorage.getItem(OUTLET_EMAIL_KEY)?.trim() ||
      localStorage.getItem(OUTLET_EMAIL_KEY)?.trim() ||
      null
    )
  } catch {
    return null
  }
}

export function isOutletPendingMarked(): boolean {
  try {
    return (
      sessionStorage.getItem(OUTLET_PENDING_KEY) === '1' ||
      localStorage.getItem(OUTLET_PENDING_KEY) === '1'
    )
  } catch {
    return false
  }
}

/** Soft check — does not throw. Used only for UX redirects. */
export async function hasOutletSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/v1/outlet/auth/me', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return false
    const body = (await res.json().catch(() => null)) as {
      data?: unknown
    } | null
    return Boolean(body?.data)
  } catch {
    return false
  }
}
