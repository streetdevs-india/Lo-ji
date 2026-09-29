export const BRAND = {
  red: '#ff2d6f',
  redSoft: '#ff4d8a',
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

export type MembershipPlanKey = 'yearly'

export const MEMBERSHIP_PLANS = [
  {
    key: 'yearly' as const,
    slug: 'lo-ji-yearly',
    name: 'Lo-ji Membership',
    price: '₹999',
    period: '/ year',
    tag: '1 year access',
    discount: '+18% GST',
    points: [
      '₹999 + 18% GST — pay once for the full year',
      'Access all linked partner outlets',
      'Outlet-wise coupons & vouchers included',
      'OTP + QR redemption at partner counters',
    ],
    outletKeys: [
      'chai-nagri',
      'mohalla-restaurant',
      'velora-lux',
      'punjab-da-dhaba',
    ] as const,
    detailBlurb:
      'One yearly membership unlocks partner outlets — each with its own offers.',
  },
] as const

/** Demo outlet keys used to map plans → which stores unlock */
export const PLAN_OUTLET_META: Record<
  string,
  { key: string; name: string; city: string }
> = {
  'chai-nagri': { key: 'chai-nagri', name: 'Chai Nagri', city: 'Rohtak' },
  'mohalla-restaurant': {
    key: 'mohalla-restaurant',
    name: 'Mohalla Restaurant',
    city: 'Rohtak',
  },
  'velora-lux': {
    key: 'velora-lux',
    name: 'Velora Lux Unisex Aesthetic Salon',
    city: 'Rohtak',
  },
  'punjab-da-dhaba': {
    key: 'punjab-da-dhaba',
    name: 'Punjab Da Dhaba',
    city: 'Noida',
  },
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
