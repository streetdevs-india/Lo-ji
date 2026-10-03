/** Lo-ji yearly membership pricing
 *  - Intro ₹999: within 24h of first free-welcome claim (same user id)
 *  - Regular ₹1500: after that window (or if no free claim yet)
 */

export const LOJI_MEMBERSHIP_INTRO_BASE = 999
export const LOJI_MEMBERSHIP_REGULAR_BASE = 1500
/** @deprecated use LOJI_MEMBERSHIP_INTRO_BASE — kept for older imports */
export const LOJI_MEMBERSHIP_BASE = LOJI_MEMBERSHIP_INTRO_BASE
export const LOJI_MEMBERSHIP_GST_PERCENT = 18
export const LOJI_MEMBERSHIP_SLUG = 'lo-ji-yearly'
export const LOJI_MEMBERSHIP_INTRO_WINDOW_MS = 24 * 60 * 60 * 1000

export type MembershipGstBreakdown = {
  basePrice: number
  gstPercent: number
  gstAmount: number
  totalPayable: number
  validityLabel: string
  currency: string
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
): MembershipGstBreakdown {
  const gstAmount = Math.round(basePrice * gstPercent) / 100
  const totalPayable = Math.round((basePrice + gstAmount) * 100) / 100
  return {
    basePrice,
    gstPercent,
    gstAmount,
    totalPayable,
    validityLabel: '1 year',
    currency: 'INR',
  }
}

export function resolveMembershipBasePrice(input: {
  welcomeClaimedAt: Date | string | null | undefined
  now?: Date
}): {
  basePrice: number
  tier: 'intro' | 'regular'
  introExpiresAt: Date | null
  hoursRemaining: number | null
} {
  const now = input.now ?? new Date()
  const claimedRaw = input.welcomeClaimedAt
  if (!claimedRaw) {
    return {
      basePrice: LOJI_MEMBERSHIP_REGULAR_BASE,
      tier: 'regular',
      introExpiresAt: null,
      hoursRemaining: null,
    }
  }
  const claimedAt =
    claimedRaw instanceof Date ? claimedRaw : new Date(claimedRaw)
  if (Number.isNaN(claimedAt.getTime())) {
    return {
      basePrice: LOJI_MEMBERSHIP_REGULAR_BASE,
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
      basePrice: LOJI_MEMBERSHIP_INTRO_BASE,
      tier: 'intro',
      introExpiresAt,
      hoursRemaining,
    }
  }
  return {
    basePrice: LOJI_MEMBERSHIP_REGULAR_BASE,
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
  const gst = computeMembershipGst(resolved.basePrice)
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
  return {
    basePrice,
    gstPercent: Number.isFinite(gstPercent)
      ? gstPercent
      : LOJI_MEMBERSHIP_GST_PERCENT,
    gstAmount: Number.isFinite(gstAmount)
      ? gstAmount
      : Math.round(basePrice * gstPercent) / 100,
    totalPayable,
    validityLabel:
      typeof b.validityLabel === 'string' ? b.validityLabel : '1 year',
    currency: typeof b.currency === 'string' ? b.currency : 'INR',
  }
}

export function formatInr(amount: number) {
  if (!Number.isFinite(amount)) return '—'
  return `₹${amount % 1 === 0 ? amount.toFixed(0) : amount.toFixed(2)}`
}
