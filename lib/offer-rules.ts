/** Flexible outlet offer rules stored on Coupon.offerRules */

export type OfferChannel = 'dine_in' | 'takeaway' | 'both'

export type BogoOption = {
  id: string
  buy: string
  get: string
}

export type TimeRange = {
  id: string
  start: string
  end: string
  label?: string
}

export type OfferRules = {
  offerKind?: string
  uiOfferType?: string
  applicableItems?: string[]
  applicableCategories?: string[]
  applicableServices?: string[]
  appliesTo?: 'outlet' | 'categories' | 'items' | 'services'
  minBill?: number
  maxDiscount?: number
  minGuests?: number
  discountPercent?: number
  discountAmount?: number
  complimentaryValue?: number
  complimentaryLabel?: string
  customOfferLabel?: string
  bogoOptions?: BogoOption[]
  /** null / omit = unlimited within membership year */
  perUserQuota?: number | null
  perDayLimit?: number
  perVisitLimit?: number
  perTransactionLimit?: number
  perTableLimit?: number
  maxRedemptions?: number
  /** e.g. 1500 — each voucher needs this much bill */
  billStepAmount?: number
  maxStackPerBill?: number
  stackable?: boolean
  exclusivePerVisit?: boolean
  onePerDay?: boolean
  onePerVisit?: boolean
  onePerTransaction?: boolean
  onePerTable?: boolean
  dineInOnly?: boolean
  takeawayAllowed?: boolean
  reservationRequired?: boolean
  channel?: OfferChannel
  availability?: 'all_day' | 'lunch' | 'dinner' | 'custom'
  timeSlots?: string[]
  timeRanges?: TimeRange[]
  advanceBookingHours?: number
  /** YYYY-MM-DD or MM-DD strings */
  blackoutDates?: string[]
  cooldownHours?: number
  pickOneOptions?: { label: string; value?: number }[]
  packagePrice?: number
  redemptionRules?: string
  notes?: string
  validityMode?: 'fixed' | 'duration'
  durationPreset?: string
  durationValue?: number
  durationUnit?: 'days' | 'months'
}

export function parseOfferRules(raw: unknown): OfferRules {
  if (!raw || typeof raw !== 'object') return {}
  return raw as OfferRules
}

export function summarizeOfferRules(rules: OfferRules): string[] {
  const lines: string[] = []
  if (rules.minBill != null) lines.push(`Min bill ₹${rules.minBill}`)
  if (rules.maxDiscount != null) lines.push(`Max discount ₹${rules.maxDiscount}`)
  if (rules.minGuests != null) lines.push(`Min ${rules.minGuests} guests`)
  if (rules.discountPercent != null) lines.push(`${rules.discountPercent}% off`)
  if (rules.discountAmount != null) lines.push(`₹${rules.discountAmount} off`)
  if (rules.complimentaryValue != null)
    lines.push(`₹${rules.complimentaryValue} complimentary`)
  if (rules.complimentaryLabel) lines.push(rules.complimentaryLabel)
  if (rules.bogoOptions?.length) {
    for (const b of rules.bogoOptions) {
      if (b.buy || b.get) lines.push(`Buy ${b.buy || '…'} get ${b.get || '…'}`)
    }
  }
  if (rules.perUserQuota == null && rules.offerKind)
    lines.push('Unlimited in membership year')
  else if (rules.perUserQuota != null)
    lines.push(`${rules.perUserQuota} use(s) per member`)
  if (rules.onePerDay || rules.perDayLimit === 1) lines.push('One per day')
  else if (rules.perDayLimit != null) lines.push(`Max ${rules.perDayLimit}/day`)
  if (rules.billStepAmount != null && rules.billStepAmount > 0) {
    lines.push(
      `Stack: 1 voucher per ₹${rules.billStepAmount} bill` +
        (rules.maxStackPerBill != null
          ? ` (max ${rules.maxStackPerBill}/bill)`
          : ''),
    )
  }
  if (rules.onePerVisit || rules.perVisitLimit === 1) lines.push('One per visit')
  if (rules.dineInOnly || rules.channel === 'dine_in') lines.push('Dine-in only')
  if (rules.takeawayAllowed && !rules.dineInOnly) lines.push('Takeaway allowed')
  if (rules.channel === 'takeaway') lines.push('Takeaway only')
  if (rules.channel === 'both') lines.push('Dine-in + takeaway')
  if (rules.stackable === false) lines.push('Cannot combine with other offers')
  if (rules.reservationRequired) lines.push('Reservation required')
  if (rules.exclusivePerVisit) lines.push('One offer type per visit')
  if (rules.applicableItems?.length)
    lines.push(`Items: ${rules.applicableItems.join(', ')}`)
  if (rules.applicableCategories?.length)
    lines.push(`Categories: ${rules.applicableCategories.join(', ')}`)
  if (rules.applicableServices?.length)
    lines.push(`Services: ${rules.applicableServices.join(', ')}`)
  if (rules.blackoutDates?.length)
    lines.push(`Blackouts: ${rules.blackoutDates.join(', ')}`)
  return lines
}

export function isBlackoutToday(rules: OfferRules, now = new Date()): boolean {
  if (!rules.blackoutDates?.length) return false
  const mm = String(now.getMonth() + 1).padStart(2, '0')
  const dd = String(now.getDate()).padStart(2, '0')
  const key = `${mm}-${dd}`
  const ymd = `${now.getFullYear()}-${key}`
  return rules.blackoutDates.some(
    (d) => d === key || d === ymd || d.endsWith(`-${key}`),
  )
}

export function maxVouchersForBill(rules: OfferRules, billAmount: number): number {
  // Only explicit billStepAmount enables multi-voucher stacking.
  // Do NOT fall back to minBill — that would wrongly stack % / single-use offers.
  const step = rules.billStepAmount
  if (!step || step <= 0) return 1
  if (!Number.isFinite(billAmount) || billAmount <= 0) return 0
  const byBill = Math.floor(billAmount / step)
  const capped =
    rules.maxStackPerBill != null
      ? Math.min(byBill, rules.maxStackPerBill)
      : byBill
  return Math.max(0, capped)
}

/** Human-readable outlet code prefix from business name */
export function outletCodePrefix(businessName: string, fallback = 'OUT'): string {
  const raw = businessName
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '')
    .slice(0, 6)
  return raw || fallback
}

/** Client + server: QR embeds outlet + coupon identity; validate extracts `t` */
export function buildRedeemQrPayload(input: {
  qrToken: string
  code: string
  couponTitle: string
  couponType?: string
  outletId?: string | null
  outletName?: string | null
  expiresAt?: string | Date | null
}) {
  return JSON.stringify({
    v: 1,
    t: input.qrToken,
    code: input.code,
    coupon: input.couponTitle,
    type: input.couponType ?? null,
    outletId: input.outletId ?? null,
    outlet: input.outletName ?? null,
    exp: input.expiresAt ? new Date(input.expiresAt).toISOString() : null,
  })
}

/** Poster / counter QR for an outlet offer (not a customer claim — redeem still needs member QR) */
export function buildOutletOfferQrPayload(input: {
  couponCode: string
  title: string
  outletId: string
  outletName?: string | null
  couponType?: string | null
}) {
  return JSON.stringify({
    v: 1,
    kind: 'outlet_offer',
    code: input.couponCode,
    coupon: input.title,
    type: input.couponType ?? null,
    outletId: input.outletId,
    outlet: input.outletName ?? null,
  })
}
