'use client'

import { useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Check,
  ChevronDown,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import {
  summarizeOfferRules,
  type BogoOption,
  type OfferRules,
  type TimeRange,
} from '@/lib/offer-rules'

export type CouponTypeApi =
  | 'PERCENTAGE'
  | 'FIXED_AMOUNT'
  | 'SPECIAL_OFFER'
  | 'BOGO'
  | 'FREE_ITEM'
  | 'COMPLIMENTARY_VALUE'
  | 'GIFT_CERTIFICATE'
  | 'PACKAGE'
  | 'PICK_ONE_FREE'
  | 'CUSTOM'

export type UiOfferType =
  | 'percentage'
  | 'fixed'
  | 'flat'
  | 'bogo'
  | 'comp_item'
  | 'comp_service'
  | 'free_service'
  | 'min_bill'
  | 'cashback'
  | 'custom'

export type OutletBrief = {
  id: string
  businessName: string
  city?: string | null
  codePrefix?: string | null
  status?: string
}

export type OfferFormState = {
  outletId: string
  title: string
  uiOfferType: UiOfferType
  customTypeLabel: string
  discountValue: string
  maxDiscount: string
  minBill: string
  complimentaryLabel: string
  bogoOptions: BogoOption[]
  couponQuantity: string
  validityMode: 'fixed' | 'duration'
  validFrom: string
  validUntil: string
  durationPreset: '30d' | '90d' | '6m' | '1y' | 'custom'
  durationValue: string
  durationUnit: 'days' | 'months'
  rules: {
    onePerDay: boolean
    onePerVisit: boolean
    onePerTransaction: boolean
    onePerTable: boolean
    cannotCombine: boolean
    dineInOnly: boolean
    takeawayAllowed: boolean
    reservationRequired: boolean
  }
  maxPerUser: string
  unlimitedPerUser: boolean
  /** No global inventory cap — do not mint N coupon units */
  unlimitedInventory: boolean
  maxPerTransaction: string
  /** Membership: stack several vouchers on one bill by ₹ step */
  allowMultiOnBill: boolean
  /** ₹ bill per 1 voucher (e.g. 1500 → ₹3000 = 2 vouchers) */
  billStepAmount: string
  /** Hard cap on vouchers on a single bill */
  maxStackPerBill: string
  maxRedemptions: string
  exclusivePerVisit: boolean
  availability: 'all_day' | 'lunch' | 'dinner' | 'custom'
  lunchStart: string
  lunchEnd: string
  dinnerStart: string
  dinnerEnd: string
  customRanges: TimeRange[]
  appliesTo: 'outlet' | 'categories' | 'items' | 'services'
  categories: string[]
  items: string[]
  services: string[]
  tagDraft: string
  blackoutDates: string[]
  blackoutDraft: string
  termsConditions: string
  redemptionRules: string
  notes: string
  image: string | null
  membershipRequired: boolean
  isWelcomeCoupon: boolean
  shortDescription: string
}

export type OfferSavePayload = {
  title: string
  shortDescription?: string
  couponType: CouponTypeApi
  discountValue: number
  outletId: string | null
  membershipRequired: boolean
  isWelcomeCoupon: boolean
  status: 'DRAFT' | 'ACTIVE'
  validFrom: string
  validUntil: string
  perUserLimit: number
  usageLimit: number | null
  termsConditions?: string
  image?: string | null
  offerRules: OfferRules
}

type Mode = 'create' | 'edit'

const OFFER_TYPES: { id: UiOfferType; label: string; api: CouponTypeApi }[] = [
  { id: 'percentage', label: 'Percentage Discount', api: 'PERCENTAGE' },
  { id: 'fixed', label: 'Fixed Amount Discount', api: 'FIXED_AMOUNT' },
  { id: 'flat', label: 'Flat Discount', api: 'FIXED_AMOUNT' },
  { id: 'bogo', label: 'Buy 1 Get 1', api: 'BOGO' },
  { id: 'comp_item', label: 'Complimentary Item', api: 'FREE_ITEM' },
  { id: 'comp_service', label: 'Complimentary Service', api: 'COMPLIMENTARY_VALUE' },
  { id: 'free_service', label: 'Free Service', api: 'FREE_ITEM' },
  { id: 'min_bill', label: 'Minimum Bill Offer', api: 'SPECIAL_OFFER' },
  { id: 'cashback', label: 'Cashback / Credit', api: 'GIFT_CERTIFICATE' },
  { id: 'custom', label: 'Custom Offer', api: 'CUSTOM' },
]

const OFFER_TYPE_IDS = new Set<string>(OFFER_TYPES.map((t) => t.id))

/** Map stored uiOfferType / offerKind / couponType → known UI id (avoids crash on edit). */
function resolveUiOfferType(
  rulesUi?: string | null,
  offerKind?: string | null,
  couponType?: string | null,
): UiOfferType {
  const raw = (rulesUi || '').trim()
  if (raw && OFFER_TYPE_IDS.has(raw)) return raw as UiOfferType

  const kind = (offerKind || raw || couponType || '').trim().toUpperCase()
  if (kind) {
    const byApi = OFFER_TYPES.find((t) => t.api === kind)
    if (byApi) return byApi.id
  }

  switch ((couponType || '').toUpperCase()) {
    case 'BOGO':
      return 'bogo'
    case 'PERCENTAGE':
      return 'percentage'
    case 'FIXED_AMOUNT':
      return 'fixed'
    case 'FREE_ITEM':
      return 'comp_item'
    case 'COMPLIMENTARY_VALUE':
      return 'comp_service'
    case 'GIFT_CERTIFICATE':
      return 'cashback'
    case 'SPECIAL_OFFER':
    case 'PACKAGE':
    case 'PICK_ONE_FREE':
      return 'min_bill'
    case 'CUSTOM':
      return 'custom'
    default:
      return 'percentage'
  }
}

function offerTypeMeta(uiOfferType: string) {
  return (
    OFFER_TYPES.find((t) => t.id === uiOfferType) ??
    OFFER_TYPES.find((t) => t.id === 'percentage')!
  )
}

const RULE_CHIPS: {
  key: keyof OfferFormState['rules']
  label: string
}[] = [
  { key: 'onePerDay', label: 'One coupon per day' },
  { key: 'onePerVisit', label: 'One coupon per visit' },
  { key: 'onePerTransaction', label: 'One coupon per transaction' },
  { key: 'onePerTable', label: 'One coupon per table' },
  { key: 'cannotCombine', label: 'Cannot combine with other offers' },
  { key: 'dineInOnly', label: 'Dine-in only' },
  { key: 'takeawayAllowed', label: 'Takeaway allowed' },
  { key: 'reservationRequired', label: 'Reservation required' },
]

function uid() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function isoToDateInput(iso?: string | null) {
  if (!iso) return ''
  return String(iso).slice(0, 10)
}

function dateInputToIso(value: string, endOfDay = false) {
  const time = endOfDay ? 'T23:59:59.999' : 'T00:00:00.000'
  return new Date(`${value}${time}`).toISOString()
}

function addDuration(from: Date, preset: OfferFormState['durationPreset'], value: number, unit: 'days' | 'months') {
  const d = new Date(from)
  if (preset === '30d') d.setDate(d.getDate() + 30)
  else if (preset === '90d') d.setDate(d.getDate() + 90)
  else if (preset === '6m') d.setMonth(d.getMonth() + 6)
  else if (preset === '1y') d.setFullYear(d.getFullYear() + 1)
  else if (unit === 'months') d.setMonth(d.getMonth() + Math.max(1, value))
  else d.setDate(d.getDate() + Math.max(1, value))
  return d
}

function fmtDisplayDate(isoDate: string) {
  if (!isoDate) return '—'
  const d = new Date(`${isoDate}T12:00:00`)
  if (Number.isNaN(d.getTime())) return isoDate
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function offerTypeLabel(form: OfferFormState) {
  if (form.uiOfferType === 'custom' && form.customTypeLabel.trim()) {
    return form.customTypeLabel.trim()
  }
  return OFFER_TYPES.find((t) => t.id === form.uiOfferType)?.label ?? 'Offer'
}

function benefitHeadline(form: OfferFormState) {
  const n = Number(form.discountValue)
  switch (form.uiOfferType) {
    case 'percentage':
      return Number.isFinite(n) && n > 0 ? `${n}% OFF` : 'Percentage off'
    case 'fixed':
    case 'flat':
      return Number.isFinite(n) && n > 0 ? `₹${n} OFF` : 'Flat discount'
    case 'bogo':
      return 'Buy 1 Get 1'
    case 'comp_item':
      return form.complimentaryLabel || 'Complimentary item'
    case 'comp_service':
    case 'free_service':
      return form.complimentaryLabel || 'Free service'
    case 'min_bill':
      return form.minBill ? `On bills from ₹${form.minBill}` : 'Minimum bill offer'
    case 'cashback':
      return Number.isFinite(n) && n > 0 ? `₹${n} cashback` : 'Cashback'
    case 'custom':
      return form.customTypeLabel || form.title || 'Custom offer'
    default:
      return form.title || 'Offer'
  }
}

export function emptyOfferForm(partial?: Partial<OfferFormState>): OfferFormState {
  const today = new Date()
  const until = addDuration(today, '1y', 1, 'months')
  return {
    outletId: '',
    title: '',
    uiOfferType: 'percentage',
    customTypeLabel: '',
    discountValue: '20',
    maxDiscount: '',
    minBill: '',
    complimentaryLabel: '',
    bogoOptions: [{ id: uid(), buy: '', get: '' }],
    couponQuantity: '10',
    validityMode: 'duration',
    validFrom: isoToDateInput(today.toISOString()),
    validUntil: isoToDateInput(until.toISOString()),
    durationPreset: '1y',
    durationValue: '1',
    durationUnit: 'months',
    rules: {
      onePerDay: true,
      onePerVisit: false,
      onePerTransaction: true,
      onePerTable: false,
      cannotCombine: true,
      dineInOnly: false,
      takeawayAllowed: true,
      reservationRequired: false,
    },
    maxPerUser: '10',
    unlimitedPerUser: false,
    unlimitedInventory: false,
    maxPerTransaction: '1',
    allowMultiOnBill: false,
    billStepAmount: '',
    maxStackPerBill: '',
    maxRedemptions: '10',
    exclusivePerVisit: false,
    availability: 'all_day',
    lunchStart: '12:00',
    lunchEnd: '16:00',
    dinnerStart: '19:00',
    dinnerEnd: '23:00',
    customRanges: [],
    appliesTo: 'outlet',
    categories: [],
    items: [],
    services: [],
    tagDraft: '',
    blackoutDates: [],
    blackoutDraft: '',
    termsConditions: '',
    redemptionRules: '',
    notes: '',
    image: null,
    membershipRequired: true,
    isWelcomeCoupon: false,
    shortDescription: '',
    ...partial,
  }
}

export function welcomeOfferForm(): OfferFormState {
  return emptyOfferForm({
    title: 'Free welcome 20% OFF',
    shortDescription: 'Free signup welcome coupon',
    uiOfferType: 'percentage',
    discountValue: '20',
    couponQuantity: '1',
    maxPerUser: '1',
    maxRedemptions: '1',
    allowMultiOnBill: false,
    billStepAmount: '',
    maxStackPerBill: '',
    membershipRequired: false,
    isWelcomeCoupon: true,
    rules: {
      onePerDay: true,
      onePerVisit: true,
      onePerTransaction: true,
      onePerTable: false,
      cannotCombine: true,
      dineInOnly: false,
      takeawayAllowed: true,
      reservationRequired: false,
    },
  })
}

export function couponRowToOfferForm(c: {
  title?: string
  shortDescription?: string | null
  couponType?: string
  discountValue?: number | string
  outletId?: string | null
  outlet?: { id?: string } | null
  perUserLimit?: number
  usageLimit?: number | null
  membershipRequired?: boolean
  isWelcomeCoupon?: boolean
  validFrom?: string
  validUntil?: string
  termsConditions?: string | null
  image?: string | null
  offerRules?: OfferRules | null
}): OfferFormState {
  const rules = c.offerRules ?? {}
  const ui = resolveUiOfferType(
    rules.uiOfferType,
    rules.offerKind,
    c.couponType,
  )

  const qtyNum =
    c.usageLimit ??
    rules.maxRedemptions ??
    (rules.perUserQuota != null && Number(rules.perUserQuota) < 900
      ? rules.perUserQuota
      : null) ??
    (c.perUserLimit != null && c.perUserLimit < 900 ? c.perUserLimit : null)
  const unlimitedInventory =
    c.usageLimit == null ||
    (c.usageLimit != null && Number(c.usageLimit) >= 900) ||
    (rules.maxRedemptions != null && Number(rules.maxRedemptions) >= 900)
  const qty = String(qtyNum != null && Number(qtyNum) < 900 ? qtyNum : 10)
  const unlimited =
    rules.perUserQuota == null ||
    Number(rules.perUserQuota) >= 900 ||
    (c.perUserLimit != null && c.perUserLimit >= 900)

  const perTxn = Number(rules.perTransactionLimit ?? 1)
  const maxStack = Number(rules.maxStackPerBill ?? 0)
  const billStep =
    rules.billStepAmount != null && Number(rules.billStepAmount) > 0
      ? Number(rules.billStepAmount)
      : null
  const allowMultiOnBill =
    !c.isWelcomeCoupon &&
    Boolean(c.membershipRequired) &&
    rules.onePerTransaction !== true &&
    (billStep != null ||
      maxStack > 1 ||
      perTxn > 1 ||
      (rules.minBill != null &&
        Number(rules.minBill) > 0 &&
        (perTxn > 1 || maxStack > 1)))

  return emptyOfferForm({
    outletId: c.outletId ?? c.outlet?.id ?? '',
    title: c.title ?? '',
    shortDescription: c.shortDescription ?? '',
    uiOfferType: ui,
    customTypeLabel: rules.customOfferLabel ?? '',
    discountValue: c.discountValue != null ? String(c.discountValue) : '0',
    maxDiscount: rules.maxDiscount != null ? String(rules.maxDiscount) : '',
    minBill: rules.minBill != null ? String(rules.minBill) : '',
    complimentaryLabel: rules.complimentaryLabel ?? '',
    bogoOptions:
      rules.bogoOptions?.length
        ? rules.bogoOptions
        : [
            {
              id: uid(),
              buy: (rules.applicableItems ?? [])[0] ?? '',
              get: (rules.applicableItems ?? [])[1] ?? '',
            },
          ],
    couponQuantity: qty,
    validityMode: rules.validityMode ?? 'fixed',
    validFrom: isoToDateInput(c.validFrom),
    validUntil: isoToDateInput(c.validUntil),
    durationPreset: (rules.durationPreset as OfferFormState['durationPreset']) || '1y',
    durationValue: String(rules.durationValue ?? 1),
    durationUnit: rules.durationUnit ?? 'months',
    rules: {
      onePerDay: Boolean(rules.onePerDay ?? rules.perDayLimit === 1),
      onePerVisit: Boolean(rules.onePerVisit ?? rules.perVisitLimit === 1),
      onePerTransaction: allowMultiOnBill
        ? false
        : Boolean(rules.onePerTransaction ?? perTxn <= 1),
      onePerTable: Boolean(rules.onePerTable),
      cannotCombine: rules.stackable === false,
      dineInOnly: Boolean(rules.dineInOnly || rules.channel === 'dine_in'),
      takeawayAllowed: Boolean(
        rules.takeawayAllowed ||
          rules.channel === 'takeaway' ||
          rules.channel === 'both',
      ),
      reservationRequired: Boolean(rules.reservationRequired),
    },
    maxPerUser: unlimited
      ? '10'
      : String(rules.perUserQuota ?? c.perUserLimit ?? 10),
    unlimitedPerUser: unlimited,
    unlimitedInventory,
    maxPerTransaction: String(
      allowMultiOnBill
        ? maxStack > 1
          ? maxStack
          : perTxn > 1
            ? perTxn
            : 10
        : rules.perTransactionLimit ?? 1,
    ),
    allowMultiOnBill,
    billStepAmount:
      billStep != null
        ? String(billStep)
        : allowMultiOnBill && rules.minBill != null
          ? String(rules.minBill)
          : '',
    maxStackPerBill: allowMultiOnBill
      ? String(
          maxStack > 1
            ? maxStack
            : perTxn > 1
              ? perTxn
              : 10,
        )
      : '',
    maxRedemptions: unlimitedInventory
      ? '10'
      : String(rules.maxRedemptions ?? c.usageLimit ?? qty),
    exclusivePerVisit: Boolean(rules.exclusivePerVisit),
    availability: rules.availability ?? 'all_day',
    lunchStart: '12:00',
    lunchEnd: '16:00',
    dinnerStart: '19:00',
    dinnerEnd: '23:00',
    customRanges: rules.timeRanges ?? [],
    appliesTo: rules.appliesTo ?? 'outlet',
    categories: rules.applicableCategories ?? [],
    items: rules.applicableItems ?? [],
    services: rules.applicableServices ?? [],
    blackoutDates: rules.blackoutDates ?? [],
    termsConditions: c.termsConditions ?? '',
    redemptionRules: rules.redemptionRules ?? '',
    notes: rules.notes ?? '',
    image: c.image ?? null,
    membershipRequired: Boolean(c.membershipRequired),
    isWelcomeCoupon: Boolean(c.isWelcomeCoupon),
  })
}

export function buildOfferSavePayload(
  form: OfferFormState,
  status: 'DRAFT' | 'ACTIVE',
): OfferSavePayload {
  const typeMeta = offerTypeMeta(form.uiOfferType)
  const unlimitedInventory = form.unlimitedInventory
  const qty = unlimitedInventory
    ? 0
    : Math.max(1, Number(form.couponQuantity) || 1)
  const unlimited = form.unlimitedPerUser
  const maxPerUser = unlimited
    ? 999
    : Math.max(1, Number(form.maxPerUser) || (qty > 0 ? qty : 1))
  const discount = Number(form.discountValue)
  const discountValue = Number.isFinite(discount) ? Math.max(0, discount) : 0

  const allowMulti =
    form.allowMultiOnBill &&
    form.membershipRequired &&
    !form.isWelcomeCoupon
  const billStepRaw = form.billStepAmount.trim()
    ? Number(form.billStepAmount)
    : form.minBill.trim()
      ? Number(form.minBill)
      : NaN
  const billStepAmount =
    allowMulti && Number.isFinite(billStepRaw) && billStepRaw > 0
      ? billStepRaw
      : undefined
  const maxStackRaw = Number(form.maxStackPerBill)
  const maxStackPerBill =
    allowMulti && Number.isFinite(maxStackRaw) && maxStackRaw > 1
      ? Math.floor(maxStackRaw)
      : allowMulti
        ? Math.max(
            2,
            Math.floor(Number(form.maxPerTransaction) || maxPerUser || 10),
          )
        : undefined
  const perTxnLimit = allowMulti
    ? maxStackPerBill
    : form.rules.onePerTransaction
      ? 1
      : Number(form.maxPerTransaction) || undefined

  let validFrom = form.validFrom
  let validUntil = form.validUntil
  if (form.validityMode === 'duration') {
    const from = form.validFrom
      ? new Date(`${form.validFrom}T00:00:00`)
      : new Date()
    validFrom = isoToDateInput(from.toISOString())
    const until = addDuration(
      from,
      form.durationPreset,
      Number(form.durationValue) || 1,
      form.durationUnit,
    )
    validUntil = isoToDateInput(until.toISOString())
  }

  const timeRanges: TimeRange[] = []
  if (form.availability === 'lunch') {
    timeRanges.push({
      id: 'lunch',
      start: form.lunchStart,
      end: form.lunchEnd,
      label: 'Lunch',
    })
  } else if (form.availability === 'dinner') {
    timeRanges.push({
      id: 'dinner',
      start: form.dinnerStart,
      end: form.dinnerEnd,
      label: 'Dinner',
    })
  } else if (form.availability === 'custom') {
    timeRanges.push(...form.customRanges)
  }

  let channel: OfferRules['channel'] = 'both'
  if (form.rules.dineInOnly && !form.rules.takeawayAllowed) channel = 'dine_in'
  else if (!form.rules.dineInOnly && form.rules.takeawayAllowed)
    channel = 'takeaway'
  else if (form.rules.dineInOnly && form.rules.takeawayAllowed) channel = 'both'

  const bogoItems = form.bogoOptions
    .flatMap((b) => [b.buy, b.get])
    .map((s) => s.trim())
    .filter(Boolean)

  const offerRules: OfferRules = {
    offerKind: typeMeta.api,
    uiOfferType: form.uiOfferType,
    customOfferLabel: form.customTypeLabel.trim() || undefined,
    minBill: form.minBill.trim() ? Number(form.minBill) : undefined,
    maxDiscount: form.maxDiscount.trim() ? Number(form.maxDiscount) : undefined,
    discountPercent:
      form.uiOfferType === 'percentage' ? discountValue : undefined,
    discountAmount:
      form.uiOfferType === 'fixed' ||
      form.uiOfferType === 'flat' ||
      form.uiOfferType === 'cashback'
        ? discountValue
        : undefined,
    complimentaryValue:
      form.uiOfferType === 'comp_service' ? discountValue : undefined,
    complimentaryLabel: form.complimentaryLabel.trim() || undefined,
    bogoOptions:
      form.uiOfferType === 'bogo' ? form.bogoOptions : undefined,
    applicableItems:
      form.appliesTo === 'items'
        ? form.items
        : form.uiOfferType === 'bogo'
          ? bogoItems
          : form.items.length
            ? form.items
            : undefined,
    applicableCategories:
      form.appliesTo === 'categories' ? form.categories : undefined,
    applicableServices:
      form.appliesTo === 'services' ||
      form.uiOfferType === 'comp_service' ||
      form.uiOfferType === 'free_service'
        ? form.complimentaryLabel
          ? [form.complimentaryLabel, ...form.services]
          : form.services.length
            ? form.services
            : undefined
        : undefined,
    appliesTo: form.appliesTo,
    perUserQuota: unlimited ? null : maxPerUser,
    perDayLimit: form.rules.onePerDay ? 1 : undefined,
    perVisitLimit: form.rules.onePerVisit ? 1 : undefined,
    perTransactionLimit: perTxnLimit,
    perTableLimit: form.rules.onePerTable ? 1 : undefined,
    maxRedemptions: unlimitedInventory
      ? undefined
      : Number(form.maxRedemptions) || qty,
    billStepAmount,
    maxStackPerBill,
    stackable: !form.rules.cannotCombine,
    exclusivePerVisit: form.exclusivePerVisit,
    onePerDay: form.rules.onePerDay,
    onePerVisit: form.rules.onePerVisit,
    onePerTransaction: allowMulti ? false : form.rules.onePerTransaction,
    onePerTable: form.rules.onePerTable,
    dineInOnly: form.rules.dineInOnly,
    takeawayAllowed: form.rules.takeawayAllowed,
    reservationRequired: form.rules.reservationRequired,
    channel,
    availability: form.availability,
    timeRanges: timeRanges.length ? timeRanges : undefined,
    timeSlots:
      form.availability === 'all_day'
        ? ['all_day']
        : timeRanges.map((r) => `${r.start}-${r.end}`),
    blackoutDates: form.blackoutDates.length ? form.blackoutDates : undefined,
    redemptionRules: form.redemptionRules.trim() || undefined,
    notes: form.notes.trim() || undefined,
    validityMode: form.validityMode,
    durationPreset: form.durationPreset,
    durationValue: Number(form.durationValue) || undefined,
    durationUnit: form.durationUnit,
  }

  return {
    title: form.title.trim(),
    shortDescription: form.shortDescription.trim() || benefitHeadline(form),
    couponType: typeMeta.api,
    discountValue,
    outletId: form.outletId || null,
    membershipRequired: form.membershipRequired,
    isWelcomeCoupon: form.isWelcomeCoupon,
    status,
    validFrom: dateInputToIso(validFrom),
    validUntil: dateInputToIso(validUntil, true),
    perUserLimit: maxPerUser,
    usageLimit: unlimitedInventory ? null : qty,
    termsConditions: form.termsConditions.trim() || undefined,
    image: form.image,
    offerRules,
  }
}

export function validateOfferForm(form: OfferFormState): string | null {
  if (!form.isWelcomeCoupon && !form.outletId) return 'Select an outlet.'
  if (!form.title.trim() || form.title.trim().length < 2)
    return 'Offer name is required.'
  if (!form.unlimitedInventory) {
    const qty = Number(form.couponQuantity)
    if (!Number.isFinite(qty) || qty < 1)
      return 'Coupon quantity must be at least 1.'
  }
  if (form.uiOfferType === 'percentage') {
    const d = Number(form.discountValue)
    if (!Number.isFinite(d) || d <= 0 || d > 100)
      return 'Discount must be between 1 and 100%.'
  }
  if (
    form.uiOfferType === 'fixed' ||
    form.uiOfferType === 'flat' ||
    form.uiOfferType === 'cashback'
  ) {
    const d = Number(form.discountValue)
    if (!Number.isFinite(d) || d < 0) return 'Discount amount cannot be negative.'
  }
  if (form.minBill.trim()) {
    const m = Number(form.minBill)
    if (!Number.isFinite(m) || m < 0) return 'Minimum bill cannot be negative.'
  }
  if (
    form.allowMultiOnBill &&
    form.membershipRequired &&
    !form.isWelcomeCoupon
  ) {
    const step = Number(
      form.billStepAmount.trim() || form.minBill.trim() || NaN,
    )
    if (!Number.isFinite(step) || step <= 0) {
      return 'Multi-coupon needs bill step (or minimum bill), e.g. ₹1500 = 1 voucher.'
    }
    const maxStack = Number(form.maxStackPerBill || form.maxPerTransaction)
    if (!Number.isFinite(maxStack) || maxStack < 2) {
      return 'Max coupons per bill must be at least 2 for multi-coupon.'
    }
  }
  if (form.validityMode === 'fixed') {
    if (!form.validFrom || !form.validUntil)
      return 'Valid from and until dates are required.'
    if (form.validUntil < form.validFrom)
      return 'Valid Until cannot be before Valid From.'
  }
  return null
}

function SectionCard({
  step,
  title,
  hint,
  children,
  open = true,
  onToggle,
}: {
  step: string
  title: string
  hint?: string
  children: ReactNode
  open?: boolean
  onToggle?: () => void
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full items-start gap-3 p-4 text-left sm:p-5"
        disabled={!onToggle}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--redeem-red)]/10 text-xs font-black text-[var(--redeem-red)]">
          {step}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-base font-extrabold text-slate-950">
            {title}
          </h3>
          {hint ? <p className="mt-0.5 text-xs text-slate-500">{hint}</p> : null}
        </div>
        {onToggle ? (
          <ChevronDown
            className={`mt-1 size-5 shrink-0 text-slate-400 transition ${
              open ? 'rotate-180' : ''
            }`}
          />
        ) : null}
      </button>
      {open ? <div className="border-t border-slate-100 px-4 pb-5 pt-4 sm:px-5">{children}</div> : null}
    </section>
  )
}

function FieldLabel({
  children,
  required,
}: {
  children: ReactNode
  required?: boolean
}) {
  return (
    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
      {children}
      {required ? <span className="text-[var(--redeem-red)]"> *</span> : null}
    </span>
  )
}

const inputCls =
  'mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-900 outline-none transition focus:border-[var(--redeem-red)] focus:ring-2 focus:ring-[var(--redeem-red)]/15'

export function AdminOfferForm({
  mode,
  outlets,
  initial,
  saving,
  formError,
  createdPreview,
  onClose,
  onSaveDraft,
  onPublish,
  onDone,
}: {
  mode: Mode
  outlets: OutletBrief[]
  initial: OfferFormState
  saving: boolean
  formError: string
  createdPreview: {
    code: string
    title: string
    outlet?: string
    qty: number | null
  } | null
  onClose: () => void
  onSaveDraft: (form: OfferFormState) => void
  onPublish: (form: OfferFormState) => void
  onDone: () => void
}) {
  const [form, setForm] = useState<OfferFormState>(initial)
  const [confirmPublish, setConfirmPublish] = useState(false)
  const [localError, setLocalError] = useState('')
  const [showPreviewMobile, setShowPreviewMobile] = useState(false)
  const [openStep, setOpenStep] = useState<string>('01')
  const [showAdvancedRules, setShowAdvancedRules] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  function toggleStep(step: string) {
    setOpenStep((s) => (s === step ? '' : step))
  }

  const outletName =
    outlets.find((o) => o.id === form.outletId)?.businessName || 'Select outlet'

  const resolvedDates = useMemo(() => {
    if (form.validityMode === 'fixed') {
      return { from: form.validFrom, until: form.validUntil }
    }
    const from = form.validFrom || isoToDateInput(new Date().toISOString())
    const until = isoToDateInput(
      addDuration(
        new Date(`${from}T00:00:00`),
        form.durationPreset,
        Number(form.durationValue) || 1,
        form.durationUnit,
      ).toISOString(),
    )
    return { from, until }
  }, [form])

  const qty = Math.max(1, Number(form.couponQuantity) || 1)
  const previewRules = useMemo(
    () => summarizeOfferRules(buildOfferSavePayload(form, 'DRAFT').offerRules),
    [form],
  )

  function update<K extends keyof OfferFormState>(key: K, value: OfferFormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setLocalError('')
  }

  function toggleRule(key: keyof OfferFormState['rules']) {
    setForm((f) => ({
      ...f,
      rules: { ...f.rules, [key]: !f.rules[key] },
    }))
  }

  function addTag(kind: 'categories' | 'items' | 'services') {
    const v = form.tagDraft.trim()
    if (!v) return
    setForm((f) => ({
      ...f,
      [kind]: f[kind].includes(v) ? f[kind] : [...f[kind], v],
      tagDraft: '',
    }))
  }

  async function onPickImage(file?: File) {
    if (!file) return
    if (file.size > 600_000) {
      setLocalError('Image too large — keep under ~600KB')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      update('image', String(reader.result))
    }
    reader.readAsDataURL(file)
  }

  function tryPublish() {
    const err = validateOfferForm(form)
    if (err) {
      setLocalError(err)
      return
    }
    setConfirmPublish(true)
  }

  function tryDraft() {
    const err = validateOfferForm(form)
    if (err) {
      setLocalError(err)
      return
    }
    onSaveDraft(form)
  }

  const err = localError || formError

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="mx-auto flex h-full max-w-6xl flex-col px-3 py-3 sm:px-5 sm:py-5">
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-[#f4f5f7] shadow-2xl">
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--redeem-red)]">
                Offer studio
              </p>
              <h2 className="mt-1 font-display text-xl font-black tracking-tight text-slate-950 sm:text-2xl">
                {mode === 'create' ? 'Create New Offer' : 'Edit Offer'}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Simple steps — open one section at a time. Required fields marked *.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-full bg-slate-100 p-2 text-slate-600"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </header>

          {createdPreview ? (
            <div className="m-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950">
              <div className="flex items-center gap-2">
                <span className="grid size-9 place-items-center rounded-full bg-emerald-500/20 text-emerald-700">
                  <Check className="size-5" />
                </span>
                <div>
                  <p className="font-display text-lg font-black">
                    Offer published
                  </p>
                  <p className="text-sm text-emerald-800/80">
                    One offer ·{' '}
                    {createdPreview.qty == null
                      ? 'Unlimited'
                      : `${createdPreview.qty} coupons`}{' '}
                    ready
                  </p>
                </div>
              </div>
              <p className="mt-3 font-semibold">{createdPreview.title}</p>
              <p className="mt-1 font-mono text-lg font-black tracking-wide">
                {createdPreview.code}
              </p>
              {createdPreview.outlet ? (
                <p className="mt-1 text-sm">{createdPreview.outlet}</p>
              ) : null}
              <button
                type="button"
                onClick={onDone}
                className="mt-4 h-11 rounded-xl bg-slate-900 px-5 text-sm font-bold text-white"
              >
                Done
              </button>
            </div>
          ) : (
            <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_340px]">
              <div className="no-scrollbar min-h-0 space-y-4 overflow-y-auto p-4 sm:p-5">
                {/* 1 Basic */}
                <SectionCard
                  step="01"
                  title="1 · Basics"
                  hint="Outlet, offer name, and type"
                  open={openStep === '01'}
                  onToggle={() => toggleStep('01')}
                >
                  <div className="space-y-3">
                    <label className="block">
                      <FieldLabel required>Select Outlet</FieldLabel>
                      <select
                        value={form.outletId}
                        onChange={(e) => update('outletId', e.target.value)}
                        className={inputCls}
                      >
                        <option value="">Select outlet…</option>
                        {outlets
                          .filter((o) => o.status !== 'SUSPENDED')
                          .map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.businessName}
                              {o.city ? ` · ${o.city}` : ''}
                            </option>
                          ))}
                      </select>
                    </label>
                    <label className="block">
                      <FieldLabel required>Offer Name</FieldLabel>
                      <input
                        value={form.title}
                        onChange={(e) => update('title', e.target.value)}
                        placeholder="e.g. Weekend 20% Off"
                        className={inputCls}
                      />
                    </label>
                    <label className="block">
                      <FieldLabel required>Offer Type</FieldLabel>
                      <select
                        value={form.uiOfferType}
                        onChange={(e) =>
                          update('uiOfferType', e.target.value as UiOfferType)
                        }
                        className={inputCls}
                      >
                        {OFFER_TYPES.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {form.uiOfferType === 'custom' ? (
                      <label className="block">
                        <FieldLabel>Custom Offer Label</FieldLabel>
                        <input
                          value={form.customTypeLabel}
                          onChange={(e) =>
                            update('customTypeLabel', e.target.value)
                          }
                          placeholder="Name your custom offer"
                          className={inputCls}
                        />
                      </label>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => update('uiOfferType', 'custom')}
                      className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 text-xs font-bold text-slate-600 hover:border-[var(--redeem-red)] hover:text-[var(--redeem-red)]"
                    >
                      <Plus className="size-3.5" />
                      Create Custom Offer
                    </button>
                  </div>
                </SectionCard>

                {/* 2 Benefit */}
                <SectionCard
                  step="02"
                  title="2 · Customer benefit"
                  hint="Fields adapt to the selected offer type"
                  open={openStep === '02'}
                  onToggle={() => toggleStep('02')}
                >
                  <div className="space-y-3">
                    {(form.uiOfferType === 'percentage' ||
                      form.uiOfferType === 'fixed' ||
                      form.uiOfferType === 'flat' ||
                      form.uiOfferType === 'cashback' ||
                      form.uiOfferType === 'min_bill') && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {form.uiOfferType !== 'min_bill' ? (
                          <label className="block">
                            <FieldLabel required>
                              {form.uiOfferType === 'percentage'
                                ? 'Discount'
                                : form.uiOfferType === 'cashback'
                                  ? 'Cashback Amount'
                                  : 'Discount Amount'}
                            </FieldLabel>
                            <div className="mt-1.5 flex gap-2">
                              <input
                                type="number"
                                min={0}
                                value={form.discountValue}
                                onChange={(e) =>
                                  update('discountValue', e.target.value)
                                }
                                className={`${inputCls} mt-0`}
                              />
                              <span className="grid h-11 w-14 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-600">
                                {form.uiOfferType === 'percentage' ? '%' : '₹'}
                              </span>
                            </div>
                          </label>
                        ) : null}
                        <label className="block">
                          <FieldLabel>Minimum Bill</FieldLabel>
                          <div className="mt-1.5 flex gap-2">
                            <span className="grid h-11 w-10 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-500">
                              ₹
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={form.minBill}
                              onChange={(e) => update('minBill', e.target.value)}
                              className={`${inputCls} mt-0`}
                              placeholder="999"
                            />
                          </div>
                        </label>
                        {form.uiOfferType === 'percentage' ? (
                          <label className="block">
                            <FieldLabel>Maximum Discount</FieldLabel>
                            <div className="mt-1.5 flex gap-2">
                              <span className="grid h-11 w-10 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-500">
                                ₹
                              </span>
                              <input
                                type="number"
                                min={0}
                                value={form.maxDiscount}
                                onChange={(e) =>
                                  update('maxDiscount', e.target.value)
                                }
                                className={`${inputCls} mt-0`}
                                placeholder="500"
                              />
                            </div>
                          </label>
                        ) : null}
                      </div>
                    )}

                    {(form.uiOfferType === 'comp_item' ||
                      form.uiOfferType === 'comp_service' ||
                      form.uiOfferType === 'free_service') && (
                      <label className="block">
                        <FieldLabel required>
                          {form.uiOfferType === 'comp_item'
                            ? 'Free Item'
                            : 'Free Service'}
                        </FieldLabel>
                        <input
                          value={form.complimentaryLabel}
                          onChange={(e) =>
                            update('complimentaryLabel', e.target.value)
                          }
                          placeholder={
                            form.uiOfferType === 'comp_item'
                              ? 'e.g. Dessert / Mocktail'
                              : 'e.g. Hair spa / Steam'
                          }
                          className={inputCls}
                        />
                      </label>
                    )}

                    {form.uiOfferType === 'bogo' ? (
                      <div className="space-y-3">
                        {form.bogoOptions.map((opt, idx) => (
                          <div
                            key={opt.id}
                            className="rounded-xl border border-slate-200 bg-slate-50/80 p-3"
                          >
                            <div className="mb-2 flex items-center justify-between">
                              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                                BOGO option {idx + 1}
                              </p>
                              {form.bogoOptions.length > 1 ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    update(
                                      'bogoOptions',
                                      form.bogoOptions.filter(
                                        (b) => b.id !== opt.id,
                                      ),
                                    )
                                  }
                                  className="text-xs font-bold text-red-500"
                                >
                                  Remove
                                </button>
                              ) : null}
                            </div>
                            <div className="grid gap-2 sm:grid-cols-2">
                              <label className="block">
                                <FieldLabel>Buy</FieldLabel>
                                <input
                                  value={opt.buy}
                                  onChange={(e) =>
                                    update(
                                      'bogoOptions',
                                      form.bogoOptions.map((b) =>
                                        b.id === opt.id
                                          ? { ...b, buy: e.target.value }
                                          : b,
                                      ),
                                    )
                                  }
                                  placeholder="Item / category"
                                  className={inputCls}
                                />
                              </label>
                              <label className="block">
                                <FieldLabel>Get</FieldLabel>
                                <input
                                  value={opt.get}
                                  onChange={(e) =>
                                    update(
                                      'bogoOptions',
                                      form.bogoOptions.map((b) =>
                                        b.id === opt.id
                                          ? { ...b, get: e.target.value }
                                          : b,
                                      ),
                                    )
                                  }
                                  placeholder="Free item / category"
                                  className={inputCls}
                                />
                              </label>
                            </div>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            update('bogoOptions', [
                              ...form.bogoOptions,
                              { id: uid(), buy: '', get: '' },
                            ])
                          }
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 text-xs font-bold text-slate-600"
                        >
                          <Plus className="size-3.5" />
                          Add Another BOGO Option
                        </button>
                      </div>
                    ) : null}

                    {form.uiOfferType === 'custom' ? (
                      <label className="block">
                        <FieldLabel>Benefit value (optional)</FieldLabel>
                        <input
                          type="number"
                          min={0}
                          value={form.discountValue}
                          onChange={(e) =>
                            update('discountValue', e.target.value)
                          }
                          className={inputCls}
                        />
                      </label>
                    ) : null}
                  </div>
                </SectionCard>

                {/* 3 Inventory */}
                <SectionCard
                  step="03"
                  title="3 · How many coupons"
                  hint="One offer type · multiple individual coupons"
                  open={openStep === '03'}
                  onToggle={() => toggleStep('03')}
                >
                  <div className="rounded-2xl border border-[var(--redeem-red)]/20 bg-[var(--redeem-red)]/[0.04] p-4">
                    <label className="mb-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
                      <input
                        type="checkbox"
                        checked={form.unlimitedInventory}
                        onChange={(e) =>
                          update('unlimitedInventory', e.target.checked)
                        }
                        className="mt-0.5 size-4 accent-[var(--redeem-red)]"
                      />
                      <span>
                        <span className="block text-sm font-bold text-slate-900">
                          Unlimited inventory
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          No fixed coupon stock — members claim as needed (still
                          limited by per-member rules below).
                        </span>
                      </span>
                    </label>

                    <FieldLabel required={!form.unlimitedInventory}>
                      Total Coupons / Vouchers
                    </FieldLabel>
                    <div className="mt-2 flex items-center gap-3">
                      <button
                        type="button"
                        disabled={form.unlimitedInventory}
                        onClick={() =>
                          update(
                            'couponQuantity',
                            String(Math.max(1, qty - 1)),
                          )
                        }
                        className="grid size-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 disabled:opacity-40"
                      >
                        <Minus className="size-4" />
                      </button>
                      <input
                        type="number"
                        min={1}
                        disabled={form.unlimitedInventory}
                        value={
                          form.unlimitedInventory ? '' : form.couponQuantity
                        }
                        placeholder={
                          form.unlimitedInventory ? 'Unlimited' : undefined
                        }
                        onChange={(e) =>
                          update('couponQuantity', e.target.value)
                        }
                        className="h-11 w-28 rounded-xl border border-slate-200 bg-white text-center text-lg font-black outline-none focus:border-[var(--redeem-red)] disabled:opacity-50"
                      />
                      <button
                        type="button"
                        disabled={form.unlimitedInventory}
                        onClick={() =>
                          update('couponQuantity', String(qty + 1))
                        }
                        className="grid size-11 place-items-center rounded-xl border border-slate-200 bg-white text-slate-700 disabled:opacity-40"
                      >
                        <Plus className="size-4" />
                      </button>
                      <span className="text-sm font-semibold text-slate-600">
                        {form.unlimitedInventory ? 'Unlimited' : 'Coupons'}
                      </span>
                    </div>
                    <p className="mt-3 text-sm font-medium text-slate-700">
                      {form.unlimitedInventory
                        ? 'No fixed stock will be minted — inventory shows as Unlimited.'
                        : `${qty} individual coupons will be created for this offer.`}
                    </p>
                    {!form.unlimitedInventory ? (
                      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {[
                          ['Total', qty],
                          ['Available', qty],
                          ['Claimed', 0],
                          ['Redeemed', 0],
                        ].map(([label, val]) => (
                          <div
                            key={String(label)}
                            className="rounded-xl border border-white/80 bg-white px-3 py-2 text-center"
                          >
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {label}
                            </p>
                            <p className="mt-0.5 text-lg font-black text-slate-900">
                              {val}
                            </p>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </SectionCard>

                {/* 4 Validity */}
                <SectionCard
                  step="04"
                  title="4 · Validity period"
                  open={openStep === '04'}
                  onToggle={() => toggleStep('04')}
                >
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['fixed', 'Fixed Dates'],
                        ['duration', 'Duration'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => update('validityMode', id)}
                        className={`h-10 rounded-xl px-4 text-xs font-bold transition ${
                          form.validityMode === id
                            ? 'bg-[var(--redeem-red)] text-white'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {form.validityMode === 'fixed' ? (
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <label className="block">
                        <FieldLabel required>Valid From</FieldLabel>
                        <input
                          type="date"
                          value={form.validFrom}
                          onChange={(e) => update('validFrom', e.target.value)}
                          className={inputCls}
                        />
                      </label>
                      <label className="block">
                        <FieldLabel required>Valid Until</FieldLabel>
                        <input
                          type="date"
                          value={form.validUntil}
                          onChange={(e) => update('validUntil', e.target.value)}
                          className={inputCls}
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            ['30d', '30 Days'],
                            ['90d', '90 Days'],
                            ['6m', '6 Months'],
                            ['1y', '1 Year'],
                            ['custom', 'Custom'],
                          ] as const
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => update('durationPreset', id)}
                            className={`h-9 rounded-lg px-3 text-xs font-bold ${
                              form.durationPreset === id
                                ? 'bg-slate-900 text-white'
                                : 'border border-slate-200 bg-white text-slate-600'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      {form.durationPreset === 'custom' ? (
                        <div className="flex gap-2">
                          <input
                            type="number"
                            min={1}
                            value={form.durationValue}
                            onChange={(e) =>
                              update('durationValue', e.target.value)
                            }
                            className={`${inputCls} mt-0 w-24`}
                          />
                          <select
                            value={form.durationUnit}
                            onChange={(e) =>
                              update(
                                'durationUnit',
                                e.target.value as 'days' | 'months',
                              )
                            }
                            className={`${inputCls} mt-0`}
                          >
                            <option value="days">Days</option>
                            <option value="months">Months</option>
                          </select>
                        </div>
                      ) : null}
                      <label className="block">
                        <FieldLabel>Starts from</FieldLabel>
                        <input
                          type="date"
                          value={form.validFrom}
                          onChange={(e) => update('validFrom', e.target.value)}
                          className={inputCls}
                        />
                      </label>
                    </div>
                  )}
                  <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs font-medium text-slate-600">
                    Valid from {fmtDisplayDate(resolvedDates.from)} to{' '}
                    {fmtDisplayDate(resolvedDates.until)}
                  </p>
                </SectionCard>

                {/* 5 Usage rules */}
                <SectionCard
                  step="05"
                  title="5 · Usage limits"
                  hint="Tap chips to toggle — no manual typing needed"
                  open={openStep === '05'}
                  onToggle={() => toggleStep('05')}
                >
                  <button
                    type="button"
                    onClick={() => setShowAdvancedRules((v) => !v)}
                    className="mb-3 text-xs font-bold text-[var(--redeem-red)]"
                  >
                    {showAdvancedRules
                      ? 'Hide advanced rule chips'
                      : 'Show advanced rule chips (optional)'}
                  </button>
                  {showAdvancedRules ? (
                  <div className="flex flex-wrap gap-2">
                    {RULE_CHIPS.filter((chip) =>
                      form.allowMultiOnBill
                        ? chip.key !== 'onePerTransaction'
                        : true,
                    ).map((chip) => {
                      const on = form.rules[chip.key]
                      return (
                        <button
                          key={chip.key}
                          type="button"
                          onClick={() => toggleRule(chip.key)}
                          className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-bold transition ${
                            on
                              ? 'bg-[var(--redeem-red)] text-white'
                              : 'border border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {on ? <Check className="size-3" /> : null}
                          {chip.label}
                        </button>
                      )
                    })}
                  </div>
                  ) : (
                    <p className="mb-3 text-xs text-slate-500">
                      {form.allowMultiOnBill
                        ? 'Multi-coupon on — bill step controls how many vouchers per redeem.'
                        : 'Defaults already apply (one per day / visit / transaction). Open advanced only if you need extra rules.'}
                    </p>
                  )}
                  <div className="mt-4 space-y-3">
                    {!form.isWelcomeCoupon && form.membershipRequired ? (
                      <div className="rounded-xl border border-slate-200 bg-[#fafafb] p-3.5">
                        <label className="flex cursor-pointer items-start gap-3">
                          <input
                            type="checkbox"
                            checked={form.allowMultiOnBill}
                            onChange={(e) => {
                              const on = e.target.checked
                              setForm((f) => {
                                const stepFallback =
                                  f.billStepAmount.trim() ||
                                  f.minBill.trim() ||
                                  '1500'
                                const stackFallback =
                                  f.maxStackPerBill.trim() ||
                                  (Number(f.maxPerUser) > 1
                                    ? f.maxPerUser
                                    : '10')
                                return {
                                  ...f,
                                  allowMultiOnBill: on,
                                  billStepAmount: on
                                    ? stepFallback
                                    : '',
                                  maxStackPerBill: on ? stackFallback : '',
                                  maxPerTransaction: on
                                    ? stackFallback
                                    : '1',
                                  rules: {
                                    ...f.rules,
                                    onePerTransaction: !on,
                                  },
                                  minBill:
                                    on && !f.minBill.trim()
                                      ? stepFallback
                                      : f.minBill,
                                }
                              })
                              setLocalError('')
                            }}
                            className="mt-0.5 size-4 accent-[var(--redeem-red)]"
                          />
                          <span>
                            <span className="block text-sm font-bold text-slate-900">
                              Multiple coupons on one bill
                            </span>
                            <span className="mt-0.5 block text-xs text-slate-500">
                              Member can use several vouchers together — bill
                              decides how many (e.g. ₹1500 = 1, ₹3000 = 2).
                              Free welcome stays 1 only.
                            </span>
                          </span>
                        </label>
                        {form.allowMultiOnBill ? (
                          <div className="mt-3 grid gap-3 sm:grid-cols-2">
                            <label className="block">
                              <FieldLabel>₹ bill per 1 voucher</FieldLabel>
                              <div className="mt-1.5 flex gap-2">
                                <span className="grid h-11 w-10 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-500">
                                  ₹
                                </span>
                                <input
                                  type="number"
                                  min={1}
                                  value={form.billStepAmount}
                                  onChange={(e) =>
                                    update('billStepAmount', e.target.value)
                                  }
                                  className={`${inputCls} mt-0`}
                                  placeholder="1500"
                                />
                              </div>
                              <p className="mt-1 text-[11px] text-slate-500">
                                Same as min bill if left empty
                              </p>
                            </label>
                            <label className="block">
                              <FieldLabel>Max coupons / bill</FieldLabel>
                              <input
                                type="number"
                                min={2}
                                value={form.maxStackPerBill}
                                onChange={(e) => {
                                  const v = e.target.value
                                  setForm((f) => ({
                                    ...f,
                                    maxStackPerBill: v,
                                    maxPerTransaction: v || f.maxPerTransaction,
                                  }))
                                }}
                                className={inputCls}
                                placeholder="10"
                              />
                              <p className="mt-1 text-[11px] text-slate-500">
                                Hard cap for one redeem / transaction
                              </p>
                            </label>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-[#fafafb] p-3.5">
                      <input
                        type="checkbox"
                        checked={form.unlimitedPerUser}
                        onChange={(e) =>
                          update('unlimitedPerUser', e.target.checked)
                        }
                        className="mt-0.5 size-4 accent-[var(--redeem-red)]"
                      />
                      <span>
                        <span className="block text-sm font-bold text-slate-900">
                          Unlimited uses per member
                        </span>
                        <span className="mt-0.5 block text-xs text-slate-500">
                          Member can claim again after each redeem — no per-user
                          cap for this membership year.
                        </span>
                      </span>
                    </label>
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="block">
                        <FieldLabel>Max coupons per user</FieldLabel>
                        <input
                          type="number"
                          min={1}
                          disabled={form.unlimitedPerUser}
                          value={form.maxPerUser}
                          onChange={(e) => update('maxPerUser', e.target.value)}
                          className={`${inputCls} disabled:opacity-50`}
                        />
                      </label>
                      <label className="block">
                        <FieldLabel>
                          {form.allowMultiOnBill
                            ? 'Max per bill (sync)'
                            : 'Max per transaction'}
                        </FieldLabel>
                        <input
                          type="number"
                          min={1}
                          disabled={form.allowMultiOnBill}
                          value={
                            form.allowMultiOnBill
                              ? form.maxStackPerBill || form.maxPerTransaction
                              : form.maxPerTransaction
                          }
                          onChange={(e) =>
                            update('maxPerTransaction', e.target.value)
                          }
                          className={`${inputCls} disabled:opacity-50`}
                        />
                      </label>
                      <label className="block">
                        <FieldLabel>Maximum redemptions</FieldLabel>
                        <input
                          type="number"
                          min={1}
                          disabled={form.unlimitedInventory}
                          value={
                            form.unlimitedInventory ? '' : form.maxRedemptions
                          }
                          placeholder={
                            form.unlimitedInventory ? 'Unlimited' : undefined
                          }
                          onChange={(e) =>
                            update('maxRedemptions', e.target.value)
                          }
                          className={`${inputCls} disabled:opacity-50`}
                        />
                      </label>
                    </div>
                  </div>
                </SectionCard>

                {/* 6 Visit rule */}
                <SectionCard
                  step="06"
                  title="6 · Per visit rule"
                  open={openStep === '06'}
                  onToggle={() => toggleStep('06')}
                >
                  <button
                    type="button"
                    onClick={() =>
                      update('exclusivePerVisit', !form.exclusivePerVisit)
                    }
                    className={`flex w-full items-start gap-3 rounded-xl border p-4 text-left transition ${
                      form.exclusivePerVisit
                        ? 'border-[var(--redeem-red)]/40 bg-[var(--redeem-red)]/[0.06]'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <span
                      className={`mt-0.5 grid size-5 place-items-center rounded-md ${
                        form.exclusivePerVisit
                          ? 'bg-[var(--redeem-red)] text-white'
                          : 'border border-slate-300 bg-white'
                      }`}
                    >
                      {form.exclusivePerVisit ? (
                        <Check className="size-3" />
                      ) : null}
                    </span>
                    <span>
                      <span className="block text-sm font-bold text-slate-900">
                        One Offer Type per Visit
                      </span>
                      <span className="mt-1 block text-xs leading-5 text-slate-500">
                        A customer can redeem only one Offer Type during a
                        single visit/session.
                      </span>
                    </span>
                  </button>
                </SectionCard>

                {/* 7 Time */}
                <SectionCard
                  step="07"
                  title="7 · Time (optional)"
                  open={openStep === '07'}
                  onToggle={() => toggleStep('07')}
                >
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(
                      [
                        ['all_day', 'All Day'],
                        ['lunch', 'Lunch'],
                        ['dinner', 'Dinner'],
                        ['custom', 'Custom'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => update('availability', id)}
                        className={`rounded-xl border px-3 py-3 text-xs font-bold transition ${
                          form.availability === id
                            ? 'border-[var(--redeem-red)] bg-[var(--redeem-red)] text-white'
                            : 'border-slate-200 bg-white text-slate-700'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {form.availability === 'lunch' ? (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block">
                        <FieldLabel>Start</FieldLabel>
                        <input
                          type="time"
                          value={form.lunchStart}
                          onChange={(e) => update('lunchStart', e.target.value)}
                          className={inputCls}
                        />
                      </label>
                      <label className="block">
                        <FieldLabel>End</FieldLabel>
                        <input
                          type="time"
                          value={form.lunchEnd}
                          onChange={(e) => update('lunchEnd', e.target.value)}
                          className={inputCls}
                        />
                      </label>
                    </div>
                  ) : null}
                  {form.availability === 'dinner' ? (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <label className="block">
                        <FieldLabel>Start</FieldLabel>
                        <input
                          type="time"
                          value={form.dinnerStart}
                          onChange={(e) =>
                            update('dinnerStart', e.target.value)
                          }
                          className={inputCls}
                        />
                      </label>
                      <label className="block">
                        <FieldLabel>End</FieldLabel>
                        <input
                          type="time"
                          value={form.dinnerEnd}
                          onChange={(e) => update('dinnerEnd', e.target.value)}
                          className={inputCls}
                        />
                      </label>
                    </div>
                  ) : null}
                  {form.availability === 'custom' ? (
                    <div className="mt-3 space-y-2">
                      {form.customRanges.map((r) => (
                        <div
                          key={r.id}
                          className="flex flex-wrap items-end gap-2"
                        >
                          <input
                            type="time"
                            value={r.start}
                            onChange={(e) =>
                              update(
                                'customRanges',
                                form.customRanges.map((x) =>
                                  x.id === r.id
                                    ? { ...x, start: e.target.value }
                                    : x,
                                ),
                              )
                            }
                            className={`${inputCls} mt-0 w-auto`}
                          />
                          <input
                            type="time"
                            value={r.end}
                            onChange={(e) =>
                              update(
                                'customRanges',
                                form.customRanges.map((x) =>
                                  x.id === r.id
                                    ? { ...x, end: e.target.value }
                                    : x,
                                ),
                              )
                            }
                            className={`${inputCls} mt-0 w-auto`}
                          />
                          <button
                            type="button"
                            onClick={() =>
                              update(
                                'customRanges',
                                form.customRanges.filter((x) => x.id !== r.id),
                              )
                            }
                            className="h-11 rounded-xl border border-red-200 px-3 text-xs font-bold text-red-600"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() =>
                          update('customRanges', [
                            ...form.customRanges,
                            { id: uid(), start: '10:00', end: '18:00' },
                          ])
                        }
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-dashed border-slate-300 px-3 text-xs font-bold text-slate-600"
                      >
                        <Plus className="size-3.5" />
                        Add time range
                      </button>
                    </div>
                  ) : null}
                </SectionCard>

                {/* 8 Applicability */}
                <SectionCard
                  step="08"
                  title="Applicability"
                  hint="Works for restaurants, salons, gyms, retail, and more"
                  open={openStep === '08'}
                  onToggle={() => toggleStep('08')}
                >
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        ['outlet', 'Entire Outlet'],
                        ['categories', 'Specific Categories'],
                        ['items', 'Specific Items'],
                        ['services', 'Specific Services'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => update('appliesTo', id)}
                        className={`h-9 rounded-full px-3 text-xs font-bold ${
                          form.appliesTo === id
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {form.appliesTo !== 'outlet' ? (
                    <div className="mt-3 space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(form.appliesTo === 'categories'
                          ? form.categories
                          : form.appliesTo === 'items'
                            ? form.items
                            : form.services
                        ).map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700"
                          >
                            {tag}
                            <button
                              type="button"
                              onClick={() => {
                                const key =
                                  form.appliesTo === 'categories'
                                    ? 'categories'
                                    : form.appliesTo === 'items'
                                      ? 'items'
                                      : 'services'
                                update(
                                  key,
                                  form[key].filter((t) => t !== tag),
                                )
                              }}
                              className="text-slate-400 hover:text-red-500"
                            >
                              <X className="size-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          value={form.tagDraft}
                          onChange={(e) => update('tagDraft', e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              addTag(
                                form.appliesTo === 'categories'
                                  ? 'categories'
                                  : form.appliesTo === 'items'
                                    ? 'items'
                                    : 'services',
                              )
                            }
                          }}
                          placeholder={`Add ${form.appliesTo.slice(0, -1)}…`}
                          className={`${inputCls} mt-0`}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            addTag(
                              form.appliesTo === 'categories'
                                ? 'categories'
                                : form.appliesTo === 'items'
                                  ? 'items'
                                  : 'services',
                            )
                          }
                          className="h-11 shrink-0 rounded-xl bg-slate-900 px-3 text-xs font-bold text-white"
                        >
                          + Add
                        </button>
                      </div>
                    </div>
                  ) : null}
                </SectionCard>

                {/* 9 Blackout */}
                <SectionCard
                  step="09"
                  title="Blackout Dates"
                  hint="Optional — dates when the offer cannot be used"
                  open={openStep === '09'}
                  onToggle={() => toggleStep('09')}
                >
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="date"
                      value={form.blackoutDraft}
                      onChange={(e) => update('blackoutDraft', e.target.value)}
                      className={`${inputCls} mt-0 w-auto`}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          form.blackoutDraft &&
                          !form.blackoutDates.includes(form.blackoutDraft)
                        ) {
                          update('blackoutDates', [
                            ...form.blackoutDates,
                            form.blackoutDraft,
                          ])
                          update('blackoutDraft', '')
                        }
                      }}
                      className="inline-flex h-11 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700"
                    >
                      <Plus className="size-3.5" />
                      Add Blackout Date
                    </button>
                  </div>
                  <ul className="mt-3 space-y-2">
                    {form.blackoutDates.map((d) => (
                      <li
                        key={d}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      >
                        <span className="font-medium text-slate-800">
                          {fmtDisplayDate(d)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            update(
                              'blackoutDates',
                              form.blackoutDates.filter((x) => x !== d),
                            )
                          }
                          className="inline-flex items-center gap-1 text-xs font-bold text-red-600"
                        >
                          <Trash2 className="size-3" />
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                </SectionCard>

                {/* 10 Terms */}
                <SectionCard
                  step="10"
                  title="10 · Terms (optional)"
                  open={openStep === '10'}
                  onToggle={() => toggleStep('10')}
                >
                  <label className="block">
                    <FieldLabel>Terms & Conditions</FieldLabel>
                    <textarea
                      value={form.termsConditions}
                      onChange={(e) =>
                        update('termsConditions', e.target.value)
                      }
                      rows={3}
                      placeholder="Write the conditions for this offer…"
                      className={`${inputCls} h-auto py-2`}
                    />
                  </label>
                  <label className="mt-3 block">
                    <FieldLabel>Redemption Rules</FieldLabel>
                    <textarea
                      value={form.redemptionRules}
                      onChange={(e) =>
                        update('redemptionRules', e.target.value)
                      }
                      rows={2}
                      placeholder="Special redemption instructions…"
                      className={`${inputCls} h-auto py-2`}
                    />
                  </label>
                  <label className="mt-3 block">
                    <FieldLabel>Important Notes</FieldLabel>
                    <textarea
                      value={form.notes}
                      onChange={(e) => update('notes', e.target.value)}
                      rows={2}
                      placeholder="Optional notes…"
                      className={`${inputCls} h-auto py-2`}
                    />
                  </label>
                </SectionCard>

                {/* 11 Image */}
                <SectionCard
                  step="11"
                  title="Offer Image"
                  hint="Recommended ~16:9 or square, under 600KB"
                  open={openStep === '11'}
                  onToggle={() => toggleStep('11')}
                >
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => void onPickImage(e.target.files?.[0])}
                  />
                  {form.image ? (
                    <div className="overflow-hidden rounded-2xl border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={form.image}
                        alt="Offer preview"
                        className="h-40 w-full object-cover"
                      />
                      <div className="flex gap-2 border-t border-slate-100 bg-white p-3">
                        <button
                          type="button"
                          onClick={() => fileRef.current?.click()}
                          className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700"
                        >
                          Replace
                        </button>
                        <button
                          type="button"
                          onClick={() => update('image', null)}
                          className="h-9 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="flex h-32 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white text-slate-500 transition hover:border-[var(--redeem-red)] hover:text-[var(--redeem-red)]"
                    >
                      <ImagePlus className="size-6" />
                      <span className="text-sm font-bold">
                        Upload Offer Image
                      </span>
                    </button>
                  )}
                </SectionCard>

                {err ? (
                  <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {err}
                  </p>
                ) : null}

                <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap gap-2 border-t border-slate-200 bg-[#f4f5f7]/95 px-4 py-3 backdrop-blur sm:-mx-5 sm:px-5 lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={tryDraft}
                    className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 disabled:opacity-60"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPreviewMobile(true)}
                    className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-bold text-slate-700 lg:hidden"
                  >
                    Preview Offer
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={tryPublish}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white disabled:opacity-60 sm:flex-none"
                  >
                    {saving ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : null}
                    Publish Offer
                  </button>
                </div>
              </div>

              {/* Live preview — desktop sticky */}
              <aside className="hidden border-l border-slate-200 bg-white p-5 lg:block">
                <div className="sticky top-5">
                  <OfferPreviewCard
                    form={form}
                    outletName={outletName}
                    qty={qty}
                    unlimitedInventory={form.unlimitedInventory}
                    dates={resolvedDates}
                    rules={previewRules}
                  />
                </div>
              </aside>
            </div>
          )}
        </div>
      </div>

      {showPreviewMobile && !createdPreview ? (
        <div className="fixed inset-0 z-[110] grid place-items-end bg-black/50 p-4 lg:hidden">
          <div className="w-full max-w-md rounded-3xl bg-white p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900">Offer Preview</p>
              <button
                type="button"
                onClick={() => setShowPreviewMobile(false)}
                className="rounded-full bg-slate-100 p-2"
              >
                <X className="size-4" />
              </button>
            </div>
            <OfferPreviewCard
              form={form}
              outletName={outletName}
              qty={qty}
              unlimitedInventory={form.unlimitedInventory}
              dates={resolvedDates}
              rules={previewRules}
            />
          </div>
        </div>
      ) : null}

      {confirmPublish ? (
        <div className="fixed inset-0 z-[120] grid place-items-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl">
            <h3 className="font-display text-xl font-black text-slate-950">
              Publish Offer?
            </h3>
            <dl className="mt-4 space-y-2 text-sm">
              <ConfirmRow label="Outlet" value={outletName} />
              <ConfirmRow label="Offer Name" value={form.title || '—'} />
              <ConfirmRow label="Offer Type" value={offerTypeLabel(form)} />
              <ConfirmRow
                label="Coupon Quantity"
                value={
                  form.unlimitedInventory ? 'Unlimited' : String(qty)
                }
              />
              <ConfirmRow
                label="Validity"
                value={`${fmtDisplayDate(resolvedDates.from)} → ${fmtDisplayDate(resolvedDates.until)}`}
              />
              <ConfirmRow label="Main Benefit" value={benefitHeadline(form)} />
              <ConfirmRow
                label="Important Rules"
                value={previewRules.slice(0, 4).join(' · ') || '—'}
              />
            </dl>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmPublish(false)}
                className="h-11 flex-1 rounded-xl border border-slate-200 text-sm font-bold text-slate-700"
              >
                Back
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setConfirmPublish(false)
                  onPublish(form)
                }}
                className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white"
              >
                {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                Publish Offer
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function ConfirmRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3 border-b border-slate-100 pb-2">
      <dt className="w-32 shrink-0 text-[11px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </dt>
      <dd className="min-w-0 flex-1 font-medium text-slate-800">{value}</dd>
    </div>
  )
}

function OfferPreviewCard({
  form,
  outletName,
  qty,
  unlimitedInventory,
  dates,
  rules,
}: {
  form: OfferFormState
  outletName: string
  qty: number
  unlimitedInventory?: boolean
  dates: { from: string; until: string }
  rules: string[]
}) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#0c0e12] text-[#f4f0e8] shadow-lg">
      <p className="px-4 pt-4 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)]">
        Offer Preview
      </p>
      <div className="mx-4 mt-3 overflow-hidden rounded-xl bg-white/5">
        {form.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={form.image}
            alt=""
            className="h-36 w-full object-cover"
          />
        ) : (
          <div className="grid h-36 place-items-center text-xs text-white/35">
            Offer image
          </div>
        )}
      </div>
      <div className="space-y-2 px-4 py-4 text-center">
        <p className="text-[11px] font-bold uppercase tracking-wider text-white/45">
          {offerTypeLabel(form)}
        </p>
        <h4 className="font-display text-2xl font-black tracking-tight text-white">
          {benefitHeadline(form)}
        </h4>
        <p className="text-sm font-semibold text-white/80">
          {form.title || 'Untitled offer'}
        </p>
        <p className="text-xs text-white/50">{outletName}</p>
        <p className="pt-1 text-sm font-bold text-[var(--redeem-red)]">
          {unlimitedInventory ? 'Unlimited' : `${qty} Coupons`}
        </p>
        <p className="text-xs text-white/45">
          Valid {fmtDisplayDate(dates.from)} – {fmtDisplayDate(dates.until)}
        </p>
        <ul className="space-y-1 pt-2 text-left text-xs text-white/55">
          {rules.slice(0, 5).map((r) => (
            <li key={r}>• {r}</li>
          ))}
        </ul>
        <button
          type="button"
          tabIndex={-1}
          className="mt-3 flex h-11 w-full cursor-default items-center justify-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white"
        >
          Claim Offer
        </button>
      </div>
    </div>
  )
}
