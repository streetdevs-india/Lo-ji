/** Lo-ji yearly membership pricing
 *  - Intro ₹999 + GST: within 48h of first free-welcome claim
 *  - Regular ₹1500 incl. GST: after that window (or if no free claim yet)
 */

export const LOJI_MEMBERSHIP_INTRO_BASE = 999
/** Regular total charged (GST included in this amount) */
export const LOJI_MEMBERSHIP_REGULAR_BASE = 1500
/** @deprecated use LOJI_MEMBERSHIP_INTRO_BASE — kept for older imports */
export const LOJI_MEMBERSHIP_BASE = LOJI_MEMBERSHIP_INTRO_BASE
export const LOJI_MEMBERSHIP_GST_PERCENT = 18
export const LOJI_MEMBERSHIP_SLUG = 'lo-ji-yearly'
export const LOJI_MEMBERSHIP_INTRO_WINDOW_MS = 48 * 60 * 60 * 1000

export type MembershipGstBreakdown = {
  basePrice: number
  gstPercent: number
  gstAmount: number
  totalPayable: number
  validityLabel: string
  currency: string
  /** Main UI price (999 intro / 1500 regular) */
  displayPrice: number
  /** Regular is GST-inclusive; intro is exclusive (+GST at pay) */
  gstInclusive: boolean
}

export type MembershipPriceOffer = MembershipGstBreakdown & {
  tier: 'intro' | 'regular'
  introBase: number
  regularBase: number
  introExpiresAt: string | null
  hoursRemaining: number | null
  welcomeClaimedAt: string | null
}

export function computeMembershipGst(
  basePrice = LOJI_MEMBERSHIP_REGULAR_BASE,
  gstPercent = LOJI_MEMBERSHIP_GST_PERCENT,
  mode: 'exclusive' | 'inclusive' = 'exclusive',
): MembershipGstBreakdown {
  if (mode === 'inclusive') {
    const totalPayable = Math.round(basePrice * 100) / 100
    const exclusiveBase =
      Math.round((totalPayable / (1 + gstPercent / 100)) * 100) / 100
    const gstAmount =
      Math.round((totalPayable - exclusiveBase) * 100) / 100
    return {
      basePrice: exclusiveBase,
      gstPercent,
      gstAmount,
      totalPayable,
      displayPrice: totalPayable,
      gstInclusive: true,
      validityLabel: '1 year',
      currency: 'INR',
    }
  }
  const gstAmount = Math.round(basePrice * gstPercent) / 100
  const totalPayable = Math.round((basePrice + gstAmount) * 100) / 100
  return {
    basePrice,
    gstPercent,
    gstAmount,
    totalPayable,
    displayPrice: basePrice,
    gstInclusive: false,
    validityLabel: '1 year',
    currency: 'INR',
  }
}

export function resolveMembershipBasePrice(input: {
  welcomeClaimedAt: Date | string | null | undefined
  now?: Date
}): {
  tier: 'intro' | 'regular'
  introExpiresAt: Date | null
  hoursRemaining: number | null
} {
  const now = input.now ?? new Date()
  const claimedRaw = input.welcomeClaimedAt
  if (!claimedRaw) {
    return {
      tier: 'regular',
      introExpiresAt: null,
      hoursRemaining: null,
    }
  }
  const claimedAt =
    claimedRaw instanceof Date ? claimedRaw : new Date(claimedRaw)
  if (Number.isNaN(claimedAt.getTime())) {
    return {
      tier: 'regular',
      introExpiresAt: null,
      hoursRemaining: null,
    }
  }
  const introExpiresAt = new Date(
    claimedAt.getTime() + LOJI_MEMBERSHIP_INTRO_WINDOW_MS,
  )
  if (now.getTime() < introExpiresAt.getTime()) {
    const hoursRemaining = Math.max(
      0,
      (introExpiresAt.getTime() - now.getTime()) / 3_600_000,
    )
    return {
      tier: 'intro',
      introExpiresAt,
      hoursRemaining,
    }
  }
  return {
    tier: 'regular',
    introExpiresAt,
    hoursRemaining: 0,
  }
}

export function buildMembershipPriceOffer(input: {
  welcomeClaimedAt: Date | string | null | undefined
  now?: Date
}): MembershipPriceOffer {
  const resolved = resolveMembershipBasePrice(input)
  const gst =
    resolved.tier === 'intro'
      ? computeMembershipGst(LOJI_MEMBERSHIP_INTRO_BASE, LOJI_MEMBERSHIP_GST_PERCENT, 'exclusive')
      : computeMembershipGst(
          LOJI_MEMBERSHIP_REGULAR_BASE,
          LOJI_MEMBERSHIP_GST_PERCENT,
          'inclusive',
        )
  const claimedRaw = input.welcomeClaimedAt
  let welcomeClaimedAt: string | null = null
  if (claimedRaw) {
    const d = claimedRaw instanceof Date ? claimedRaw : new Date(claimedRaw)
    if (!Number.isNaN(d.getTime())) welcomeClaimedAt = d.toISOString()
  }
  return {
    ...gst,
    tier: resolved.tier,
    introBase: LOJI_MEMBERSHIP_INTRO_BASE,
    regularBase: LOJI_MEMBERSHIP_REGULAR_BASE,
    introExpiresAt: resolved.introExpiresAt
      ? resolved.introExpiresAt.toISOString()
      : null,
    hoursRemaining: resolved.hoursRemaining,
    welcomeClaimedAt,
  }
}

export function parsePlanGst(benefits: unknown): MembershipGstBreakdown | null {
  if (!benefits || typeof benefits !== 'object') return null
  const b = benefits as Record<string, unknown>
  const basePrice = Number(b.basePrice)
  const gstPercent = Number(b.gstPercent ?? LOJI_MEMBERSHIP_GST_PERCENT)
  const gstAmount = Number(b.gstAmount)
  const totalPayable = Number(b.totalPayable)
  if (!Number.isFinite(basePrice) || !Number.isFinite(totalPayable)) return null
  const gstInclusive = Boolean(b.gstInclusive) || totalPayable === LOJI_MEMBERSHIP_REGULAR_BASE
  const displayPrice = Number(b.displayPrice)
  return {
    basePrice,
    gstPercent: Number.isFinite(gstPercent)
      ? gstPercent
      : LOJI_MEMBERSHIP_GST_PERCENT,
    gstAmount: Number.isFinite(gstAmount)
      ? gstAmount
      : Math.round(basePrice * gstPercent) / 100,
    totalPayable,
    displayPrice: Number.isFinite(displayPrice)
      ? displayPrice
      : gstInclusive
        ? totalPayable
        : basePrice,
    gstInclusive,
    validityLabel:
      typeof b.validityLabel === 'string' ? b.validityLabel : '1 year',
    currency: typeof b.currency === 'string' ? b.currency : 'INR',
  }
}

export function formatInr(amount: number) {
  if (!Number.isFinite(amount)) return '—'
  return `₹${amount % 1 === 0 ? amount.toFixed(0) : amount.toFixed(2)}`
}
