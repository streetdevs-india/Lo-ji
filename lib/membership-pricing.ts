export const LOJI_MEMBERSHIP_BASE = 1199
export const LOJI_MEMBERSHIP_GST_PERCENT = 18
export const LOJI_MEMBERSHIP_SLUG = 'lo-ji-yearly'

export type MembershipGstBreakdown = {
  basePrice: number
  gstPercent: number
  gstAmount: number
  totalPayable: number
  validityLabel: string
  currency: string
  displayPrice: number
  gstInclusive: boolean
}

export function computeMembershipGst(
  basePrice = LOJI_MEMBERSHIP_BASE,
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

export function parsePlanGst(benefits: unknown): MembershipGstBreakdown | null {
  if (!benefits || typeof benefits !== 'object') return null
  const b = benefits as Record<string, unknown>
  const basePrice = Number(b.basePrice)
  const gstPercent = Number(b.gstPercent ?? LOJI_MEMBERSHIP_GST_PERCENT)
  const gstAmount = Number(b.gstAmount)
  const totalPayable = Number(b.totalPayable)
  if (!Number.isFinite(basePrice) || !Number.isFinite(totalPayable)) return null
  // Older plans used ₹1500 as the GST-inclusive total.
  const gstInclusive = Boolean(b.gstInclusive) || totalPayable === 1500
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
