import { LOJI_MEMBERSHIP_BASE, LOJI_MEMBERSHIP_SLUG } from './membership-pricing'

function whatsappDigits() {
  const raw =
    process.env.NEXT_PUBLIC_WHATSAPP_BUSINESS_NUMBER?.trim() || '917082171035'
  const digits = raw.replace(/\D/g, '')
  return digits || '917082171035'
}

function formatWhatsappDisplay(digits: string) {
  // 91XXXXXXXXXX → +91 XXXXX XXXXX
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`
  }
  return `+${digits}`
}

const WA = whatsappDigits()

export const BRAND = {
  red: '#ff2d6f',
  redSoft: '#ff4d8a',
  ink: '#080b0d',
  inkSoft: '#101417',
  /** Support WhatsApp / contact (digits only, country code included) — from env */
  whatsapp: WA,
  /** Display form for UI */
  whatsappDisplay: formatWhatsappDisplay(WA),
} as const

/** Clean Unsplash restaurant interior — no people / no UI artifacts */
export const HERO_POSTER = '/media/hero-bg.jpg?v=3'

export type ApiResult<T> = {
  success: boolean
  message: string
  data?: T
  errorCode?: string
}

export async function api<T>(
  path: string,
  init?: RequestInit,
): Promise<ApiResult<T>> {
  const res = await fetch(`/api/v1${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    credentials: 'include',
  })
  const json = (await res.json()) as ApiResult<T>
  if (!res.ok || !json.success) {
    const err = new Error(json.message || 'Request failed') as Error & {
      status?: number
      errorCode?: string
    }
    err.status = res.status
    err.errorCode = json.errorCode
    if (typeof window !== 'undefined' && res.status === 401) {
      window.dispatchEvent(
        new CustomEvent('loji:unauthorized', { detail: { status: 401 } }),
      )
    }
    throw err
  }
  return json
}

export function buildWhatsAppVerifyUrl(input: {
  name: string
  mobile: string
  time?: string
}) {
  const time =
    input.time ??
    new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })
  const text = [
    'NEW USER VERIFIED — Lo-ji',
    `Name: ${input.name}`,
    `Mobile: +${input.mobile.replace(/^\+/, '')}`,
    'Status: VERIFIED',
    `Time: ${time}`,
    '',
    'A new customer has successfully verified on Lo-ji.',
  ].join('\n')
  return `https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(text)}`
}

export type MembershipPlanKey = 'yearly'

export const MEMBERSHIP_PLANS = [
  {
    key: 'yearly' as const,
    slug: LOJI_MEMBERSHIP_SLUG,
    name: 'Lo-ji Membership',
    price: `₹${LOJI_MEMBERSHIP_BASE.toLocaleString('en-IN')}`,
    period: '/ year',
    tag: '1 year access',
    discount: '+ GST',
    points: [
      'Access all linked partner outlets',
      'Outlet-wise coupons & vouchers included',
      'OTP + QR redemption at partner counters',
    ],
    outletKeys: [] as const,
    detailBlurb:
      'One yearly membership unlocks partner outlets — each with its own offers.',
  },
] as const

/** Optional map for plan → outlet keys (real outlets come from API / plan links) */
export const PLAN_OUTLET_META: Record<
  string,
  { key: string; name: string; city: string }
> = {}

export const SAMPLE_COUPONS: Array<{
  brand: string
  title: string
  detail: string
  category: string
  color: string
  icon: string
}> = []
