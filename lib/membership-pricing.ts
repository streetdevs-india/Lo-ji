/** Lo-ji yearly membership — base ₹999 + 18% GST */

export const LOJI_MEMBERSHIP_BASE = 999
export const LOJI_MEMBERSHIP_GST_PERCENT = 18
export const LOJI_MEMBERSHIP_SLUG = 'lo-ji-yearly'

export type MembershipGstBreakdown = {
  basePrice: number
  gstPercent: number
  gstAmount: number
  totalPayable: number
  validityLabel: string
  currency: string
}

export function computeMembershipGst(
  basePrice = LOJI_MEMBERSHIP_BASE,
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
    gstPercent: Number.isFinite(gstPercent) ? gstPercent : LOJI_MEMBERSHIP_GST_PERCENT,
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
