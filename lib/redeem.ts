export const BRAND = {
  red: '#ff3038',
  redSoft: '#ff4d53',
  ink: '#080b0d',
  inkSoft: '#101417',
  whatsapp: '919599741960',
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
    'NEW USER VERIFIED — REDEEM',
    `Name: ${input.name}`,
    `Mobile: +${input.mobile.replace(/^\+/, '')}`,
    'Status: VERIFIED',
    `Time: ${time}`,
    '',
    'A new customer has successfully verified their mobile number on REDEEM.',
  ].join('\n')
  return `https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(text)}`
}

export type MembershipPlanKey = 'monthly' | 'yearly'

export const MEMBERSHIP_PLANS = [
  {
    key: 'monthly' as const,
    slug: 'redeem-plus-monthly',
    name: 'Lo-ji Plus',
    price: '₹199',
    period: '/ month',
    tag: 'Most popular',
    discount: '10% extra',
    points: [
      'Extra 10% member discount at listed outlets',
      'Access to core partner outlets in major cities',
      'Exclusive monthly member coupons',
      'OTP + QR redemption support',
    ],
    outletKeys: ['zest-kitchen', 'glow-studio'] as const,
    detailBlurb:
      'Best for regular savers who visit cafes and salons a few times a month.',
  },
  {
    key: 'yearly' as const,
    slug: 'redeem-plus-yearly',
    name: 'Lo-ji Plus Yearly',
    price: '₹1,499',
    period: '/ year',
    tag: 'Best value',
    discount: '15% extra',
    points: [
      'Extra 15% member discount at all partner outlets',
      'Full outlet network — food, fashion, beauty & more',
      'All monthly benefits + priority support',
      '2 months free vs paying monthly',
    ],
    outletKeys: ['zest-kitchen', 'urban-thread', 'glow-studio'] as const,
    detailBlurb:
      'Best value if you redeem often — unlock the complete partner outlet list.',
  },
] as const

/** Demo outlet keys used to map plans → which stores unlock */
export const PLAN_OUTLET_META: Record<
  string,
  { key: string; name: string; city: string }
> = {
  'zest-kitchen': { key: 'zest-kitchen', name: 'Zest Kitchen', city: 'Bengaluru' },
  'urban-thread': {
    key: 'urban-thread',
    name: 'Urban Thread Boutique',
    city: 'Mumbai',
  },
  'glow-studio': { key: 'glow-studio', name: 'Glow Studio Salon', city: 'Noida' },
}

export const SAMPLE_COUPONS = [
  {
    brand: 'Myntra',
    title: 'Flat 50% OFF',
    detail: 'On fashion & accessories',
    category: 'Fashion',
    color: 'from-[rgba(255,48,56,0.1)] to-orange-50',
    icon: 'M',
  },
  {
    brand: 'Zomato',
    title: 'Up to 40% OFF',
    detail: 'On your next order',
    category: 'Food & Dining',
    color: 'from-[rgba(255,48,56,0.12)] to-amber-50',
    icon: 'z',
  },
  {
    brand: 'Amazon',
    title: 'Up to 60% OFF',
    detail: 'On selected products',
    category: 'Shopping',
    color: 'from-amber-100 to-yellow-50',
    icon: 'a',
  },
]
