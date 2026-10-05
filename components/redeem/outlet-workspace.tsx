'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import {
  Check,
  Clock3,
  Loader2,
  QrCode,
  Ticket,
  X,
} from 'lucide-react'
import { api } from '@/lib/redeem'
import {
  billStackStep,
  maxStackAllowed,
  parseOfferRules,
  summarizeOfferRules,
  type OfferRules,
} from '@/lib/offer-rules'
import { CouponScanner } from '@/components/redeem/coupon-scanner'
import {
  firstError,
  couponCode,
  indianMobile,
  optionalEmail,
  pincode,
  requiredName,
  requiredText,
} from '@/lib/form-validation'

type Paginated<T> = { items?: T[]; page?: number; total?: number }

type OutletRedemption = {
  id: string
  status: string
  redeemedAt: string
  discountAmount?: number | null
  discountValue?: number | null
  coupon?: { title?: string; discountValue?: number }
  user?: { fullName?: string | null }
}

type OutletOffer = {
  id: string
  title: string
  shortDescription?: string | null
  couponType: string
  discountValue?: number | null
  couponCode: string
  status: string
  validUntil?: string
  membershipRequired?: boolean
  claimsTotal?: number
  redemptionsTotal?: number
  readyToRedeem?: number
  offerRules?: unknown
}

type ValidateResult = {
  validationStatus: string
  message: string
  data?: {
    couponClaimId: string
    coupon?: {
      title?: string
      shortDescription?: string | null
      discountValue?: number | string
      couponType?: string
      termsConditions?: string | null
      validUntil?: string
      status?: string
      isWelcomeCoupon?: boolean
      membershipRequired?: boolean
      benefit?: string
      ruleSummary?: string[]
      offerRules?: unknown
      redemptionRules?: string | null
      notes?: string | null
    }
    customer?: { fullName?: string | null; mobile?: string }
    uniqueCustomerCouponCode?: string
    discount?: number | string
    availableVouchers?: number
    billStackStep?: number | null
    unitDiscount?: number | string
    expiry?: string
    claimedAt?: string
    status?: string
    outlet?: {
      businessName?: string | null
      expectedOutletId?: string | null
      codePrefix?: string | null
      id?: string | null
    }
    scanningOutletId?: string
  }
}

function Badge({
  children,
  tone = 'red',
}: {
  children: React.ReactNode
  tone?: 'red' | 'green' | 'gray'
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
        tone === 'green'
          ? 'bg-emerald-50 text-emerald-600'
          : tone === 'gray'
            ? 'bg-slate-100 text-slate-500'
            : 'bg-red-50 text-[#e3212a]'
      }`}
    >
      {tone === 'green' && <Check className="size-3" />}
      {children}
    </span>
  )
}

async function fetchItems<T>(path: string): Promise<T[]> {
  const res = await api<Paginated<T> | T[]>(path)
  const d = res.data
  if (!d) return []
  if (Array.isArray(d)) return d
  if (typeof d === 'object' && 'items' in d && Array.isArray(d.items)) return d.items
  return []
}

function formatTime(iso: string) {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      day: 'numeric',
      month: 'short',
    })
  } catch {
    return iso
  }
}

function isToday(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  )
}

function redemptionDiscount(row: OutletRedemption) {
  if (row.discountValue != null) return `₹${row.discountValue}`
  if (row.discountAmount != null) return `₹${row.discountAmount}`
  if (row.coupon?.discountValue != null) return `₹${row.coupon.discountValue}`
  return '—'
}

function RedemptionsTable({
  title,
  items,
  empty,
}: {
  title: string
  items: OutletRedemption[]
  empty: string
}) {
  return (
    <section className="mt-5 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:mt-8">
      <div className="flex items-center justify-between border-b px-3.5 py-3.5 sm:p-5">
        <h3 className="text-sm font-black sm:text-base">{title}</h3>
        {items.length > 0 ? (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-500">
            {items.length}
          </span>
        ) : null}
      </div>
      {items.length === 0 ? (
        <p className="px-4 py-8 text-center text-[13px] text-slate-500 sm:p-8 sm:text-sm">
          {empty}
        </p>
      ) : (
        <>
          {/* Mobile cards */}
          <ul className="divide-y sm:hidden">
            {items.map((row) => (
              <li key={row.id} className="px-3.5 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-slate-950">
                      {row.user?.fullName ?? '—'}
                    </p>
                    <p className="mt-0.5 truncate text-[12px] text-slate-500">
                      {row.coupon?.title ?? '—'}
                    </p>
                  </div>
                  <Badge tone={row.status === 'SUCCESSFUL' ? 'green' : 'gray'}>
                    {row.status === 'SUCCESSFUL' ? 'OK' : row.status}
                  </Badge>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="font-semibold text-slate-700">
                    {redemptionDiscount(row)}
                  </span>
                  <span>{formatTime(row.redeemedAt)}</span>
                </div>
              </li>
            ))}
          </ul>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-400">
                <tr>
                  <th className="px-5 py-4">Customer</th>
                  <th>Coupon</th>
                  <th>Discount</th>
                  <th>Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr className="border-t" key={row.id}>
                    <td className="px-5 py-4 font-bold">
                      {row.user?.fullName ?? '—'}
                    </td>
                    <td className="text-slate-500">
                      {row.coupon?.title ?? '—'}
                    </td>
                    <td className="text-slate-500">
                      {redemptionDiscount(row)}
                    </td>
                    <td className="text-slate-500">
                      {formatTime(row.redeemedAt)}
                    </td>
                    <td>
                      <Badge
                        tone={row.status === 'SUCCESSFUL' ? 'green' : 'gray'}
                      >
                        {row.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

/** Inline redeem panel — camera scan OR paste QR OR enter customer code */
function RedeemPanel({
  mode,
  onModeChange,
  onRedeemed,
  prefillCode = '',
  sessionOutlet,
}: {
  mode: 'scan' | 'code'
  onModeChange: (m: 'scan' | 'code') => void
  onRedeemed?: () => void
  prefillCode?: string
  sessionOutlet?: {
    businessName?: string | null
    codePrefix?: string | null
  } | null
}) {
  const [code, setCode] = useState(prefillCode)
  const [qrToken, setQrToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [scannerKey, setScannerKey] = useState(0)
  const [validation, setValidation] = useState<ValidateResult | null>(null)
  const [redeemed, setRedeemed] = useState(false)
  const [billAmount, setBillAmount] = useState('')
  const [vouchersToUse, setVouchersToUse] = useState('1')

  useEffect(() => {
    if (prefillCode) {
      setCode(prefillCode)
      onModeChange('code')
    }
  }, [prefillCode, onModeChange])

  const resetFlow = () => {
    setValidation(null)
    setError(null)
    setRedeemed(false)
    setBillAmount('')
    setVouchersToUse('1')
  }

  const offerRules: OfferRules = parseOfferRules(
    validation?.data?.coupon?.offerRules,
  )
  const availableFromApi = Math.max(
    0,
    Math.floor(Number(validation?.data?.availableVouchers) || 0),
  )
  const stackStep =
    validation?.data?.billStackStep != null
      ? Number(validation.data.billStackStep)
      : billStackStep(offerRules)
  const canStackMember =
    validation?.data?.coupon?.membershipRequired === true &&
    !validation?.data?.coupon?.isWelcomeCoupon &&
    availableFromApi > 1 &&
    stackStep != null &&
    stackStep > 0
  const needsBill =
    offerRules.minBill != null ||
    offerRules.billStepAmount != null ||
    (offerRules.maxStackPerBill != null && offerRules.maxStackPerBill > 1) ||
    canStackMember
  const billNum = Number(billAmount)
  const billOk =
    billAmount.trim() !== '' && Number.isFinite(billNum) && billNum >= 0
  const maxVouchers = Math.max(
    1,
    maxStackAllowed(offerRules, {
      available: Math.max(1, availableFromApi),
      billAmount: billOk ? billNum : null,
    }),
  )
  const vouchersNum = Math.min(
    maxVouchers,
    Math.max(1, Math.floor(Number(vouchersToUse) || 1)),
  )
  const unitDiscountNum = Number(
    validation?.data?.unitDiscount ??
      validation?.data?.discount ??
      validation?.data?.coupon?.discountValue ??
      0,
  )
  const totalDiscountPreview =
    Number.isFinite(unitDiscountNum) && vouchersNum > 1
      ? unitDiscountNum * vouchersNum
      : unitDiscountNum
  const showMultiVoucher = canStackMember

  const runValidate = async (body: {
    qrToken?: string
    couponCode?: string
  }) => {
    setBusy(true)
    setError(null)
    setValidation(null)
    setRedeemed(false)
    setBillAmount('')
    setVouchersToUse('1')
    try {
      const res = await api<ValidateResult>('/outlet/coupons/validate', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      setValidation(res.data ?? null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Validation failed')
    } finally {
      setBusy(false)
    }
  }

  const validate = async () => {
    if (mode === 'code') {
      const codeErr = couponCode(code)
      if (codeErr) {
        setError(codeErr)
        return
      }
      await runValidate({ couponCode: code.trim() })
      return
    }
    if (qrToken.trim()) {
      await runValidate({ qrToken: qrToken.trim() })
      return
    }
    if (code.trim()) {
      const codeErr = couponCode(code)
      if (codeErr) {
        setError(codeErr)
        return
      }
      await runValidate({ couponCode: code.trim() })
      return
    }
    setError('Scan QR, paste token, or enter coupon code')
  }

  const onCameraScan = (text: string) => {
    setQrToken(text)
    setCameraError(null)
    void runValidate({ qrToken: text })
  }

  const redeem = async () => {
    const claimId = validation?.data?.couponClaimId
    if (!claimId) return
    if (needsBill) {
      if (!billOk) {
        setError(
          offerRules.minBill != null
            ? `Enter bill amount (min ₹${offerRules.minBill})`
            : 'Enter bill amount to redeem',
        )
        return
      }
      if (offerRules.minBill != null && billNum < offerRules.minBill) {
        setError(`Minimum bill ₹${offerRules.minBill} required`)
        return
      }
      if (vouchersNum > maxVouchers) {
        setError(`This bill allows max ${maxVouchers} voucher(s)`)
        return
      }
    }
    if (showMultiVoucher && vouchersNum > maxVouchers) {
      setError(`Max ${maxVouchers} voucher(s) for this customer / offer`)
      return
    }
    setBusy(true)
    setError(null)
    try {
      const body: {
        couponClaimId: string
        billAmount?: number
        vouchersToUse?: number
      } = { couponClaimId: claimId }
      if (needsBill && billOk) {
        body.billAmount = billNum
      } else if (billOk && billAmount.trim()) {
        body.billAmount = billNum
      }
      if (vouchersNum > 1 || showMultiVoucher) {
        body.vouchersToUse = vouchersNum
      }
      await api('/outlet/coupons/redeem', {
        method: 'POST',
        body: JSON.stringify(body),
      })
      setRedeemed(true)
      onRedeemed?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Redemption failed')
    } finally {
      setBusy(false)
    }
  }

  const valid = validation?.validationStatus === 'VALID'
  const rules = validation?.data?.coupon?.ruleSummary ?? []

  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:rounded-3xl sm:p-8">
      <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1 sm:gap-2">
        <button
          type="button"
          onClick={() => {
            onModeChange('scan')
            resetFlow()
            setScannerKey((k) => k + 1)
          }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-bold transition sm:gap-2 sm:py-2.5 sm:text-sm ${
            mode === 'scan'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-500'
          }`}
        >
          <QrCode className="size-3.5 sm:size-4" />
          Scan QR
        </button>
        <button
          type="button"
          onClick={() => {
            onModeChange('code')
            resetFlow()
          }}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-bold transition sm:gap-2 sm:py-2.5 sm:text-sm ${
            mode === 'code'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-500'
          }`}
        >
          <Ticket className="size-3.5 sm:size-4" />
          Enter code
        </button>
      </div>

      <h2 className="mt-5 font-display text-[1.35rem] font-black tracking-tight text-slate-950 sm:mt-6 sm:text-2xl">
        {redeemed
          ? 'Redeemed'
          : validation && valid
            ? 'Confirm redeem'
            : mode === 'scan'
              ? 'Scan customer QR'
              : 'Enter coupon code'}
      </h2>
      {sessionOutlet?.businessName && !(validation && valid) ? (
        <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-100 sm:text-xs">
          <span className="text-slate-950">{sessionOutlet.businessName}</span>
          {sessionOutlet.codePrefix ? (
            <span className="ml-1 font-mono text-[var(--redeem-red)]">
              · {sessionOutlet.codePrefix}
            </span>
          ) : null}
        </p>
      ) : null}
      {!validation && !redeemed ? (
        <p className="mt-1 text-[12px] text-slate-500 sm:text-sm">
          Validate first, then confirm redeem.
        </p>
      ) : null}

      {redeemed && validation?.data ? (
        <div className="mt-6 overflow-hidden rounded-2xl bg-[#0a0d10] text-white shadow-[0_20px_50px_rgba(9,12,15,.35)]">
          <div className="relative px-5 pb-5 pt-6">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-[var(--redeem-red)]/25 blur-3xl"
            />
            <div className="relative flex items-start gap-4">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-[var(--redeem-red)] text-white shadow-[0_10px_28px_rgba(255,45,111,.45)]">
                <Check className="size-7" strokeWidth={2.5} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--redeem-red)]">
                  Redeemed
                </p>
                <p className="mt-1 font-display text-xl font-extrabold tracking-tight">
                  {validation.data.coupon?.title ?? 'Coupon'}
                </p>
                <p className="mt-1.5 text-sm text-white/60">
                  Applied for{' '}
                  <span className="font-semibold text-white">
                    {validation.data.customer?.fullName ?? 'customer'}
                  </span>
                  {validation.data.customer?.mobile
                    ? ` · ${validation.data.customer.mobile}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="relative mt-5 grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl bg-white/5 px-3.5 py-3 ring-1 ring-white/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                  Code
                </p>
                <p className="mt-1 break-all font-mono text-sm font-bold tracking-wide text-white">
                  {validation.data.uniqueCustomerCouponCode ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 px-3.5 py-3 ring-1 ring-white/10">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                  Benefit
                </p>
                <p className="mt-1 text-sm font-bold text-[var(--redeem-red)]">
                  {validation.data.coupon?.benefit ??
                    (validation.data.coupon?.discountValue != null
                      ? validation.data.coupon.couponType === 'PERCENTAGE'
                        ? `${validation.data.coupon.discountValue}% off`
                        : `₹${validation.data.coupon.discountValue}`
                      : validation.data.coupon?.couponType ?? '—')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setCode('')
                setQrToken('')
                resetFlow()
                setScannerKey((k) => k + 1)
              }}
              className="relative mt-5 flex h-12 w-full items-center justify-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white shadow-[0_12px_28px_rgba(255,45,111,.35)] transition hover:brightness-110"
            >
              Redeem another
            </button>
          </div>
        </div>
      ) : (
        <>
          {mode === 'code' && (
            <input
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase())
                resetFlow()
              }}
              placeholder="Customer code e.g. RD-XXXX"
              className="mt-6 h-14 w-full rounded-xl border border-slate-200 bg-white px-4 font-mono text-lg font-bold text-slate-950 outline-none focus:border-[var(--redeem-red)] [-webkit-text-fill-color:#0f172a]"
            />
          )}
          {mode === 'scan' && !validation && (
            <>
              <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-[#090c0f]">
                <CouponScanner
                  key={scannerKey}
                  onScan={onCameraScan}
                  onError={(msg) => setCameraError(msg)}
                />
              </div>
              {cameraError ? (
                <p className="mt-2 text-xs text-amber-700">
                  Camera: {cameraError}. Paste token below as fallback.
                </p>
              ) : (
                <p className="mt-2 text-xs text-slate-500">
                  Point camera at customer&apos;s Show QR. HTTPS required on
                  phone.
                </p>
              )}
              <input
                value={qrToken}
                onChange={(e) => {
                  setQrToken(e.target.value.trim())
                  resetFlow()
                }}
                placeholder="Or paste QR token / JSON"
                className="mt-4 h-12 w-full rounded-xl border border-slate-200 bg-white px-4 font-mono text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)] [-webkit-text-fill-color:#0f172a]"
              />
              <input
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase())
                  resetFlow()
                }}
                placeholder="Or enter coupon code"
                className="mt-3 h-12 w-full rounded-xl border border-slate-200 bg-white px-4 font-mono text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)] [-webkit-text-fill-color:#0f172a]"
              />
            </>
          )}
          {mode === 'scan' && validation ? (
            <button
              type="button"
              className="mt-4 text-xs font-bold text-slate-500 underline"
              onClick={() => {
                resetFlow()
                setScannerKey((k) => k + 1)
              }}
            >
              Scan again
            </button>
          ) : null}

          {validation && (
            <div
              className={`mt-4 overflow-hidden rounded-2xl ${
                valid
                  ? 'border border-slate-200 bg-white shadow-[0_10px_28px_rgba(15,23,42,.06)]'
                  : 'border border-red-200 bg-red-50'
              }`}
            >
              {!valid ? (
                <div className="space-y-2 p-3.5 sm:p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-red-500">
                        {validation.validationStatus.replace(/_/g, ' ')}
                      </p>
                      <p className="mt-1 text-[13px] font-semibold leading-snug text-red-800 sm:text-sm">
                        {validation.message}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={resetFlow}
                      className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/80 text-red-600 ring-1 ring-red-100"
                      aria-label="Clear"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  {validation.validationStatus ===
                    'NOT_AVAILABLE_AT_THIS_OUTLET' &&
                  validation.data?.outlet ? (
                    <p className="rounded-xl bg-white/70 px-3 py-2 text-[11px] leading-snug text-red-700/90 ring-1 ring-red-100">
                      This coupon belongs to{' '}
                      <span className="font-bold">
                        {validation.data.outlet.businessName ?? 'another outlet'}
                      </span>
                      {validation.data.outlet.codePrefix
                        ? ` (${validation.data.outlet.codePrefix})`
                        : ''}
                      . Login with that Outlet ID to redeem.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {valid && validation.data ? (
                <>
                  <div className="relative bg-[#0a0d10] px-3.5 py-4 text-white sm:px-5 sm:py-5">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-[radial-gradient(circle,rgba(255,45,111,.35),transparent_68%)]"
                    />
                    <div className="relative flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--redeem-red)]/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#ff8a95] ring-1 ring-[var(--redeem-red)]/30">
                        <Check className="size-3" strokeWidth={3} />
                        Ready to redeem
                      </span>
                      {validation.data.coupon?.isWelcomeCoupon ? (
                        <span className="rounded-full bg-white/10 px-2 py-1 text-[10px] font-bold text-white/70 ring-1 ring-white/15">
                          Free welcome
                        </span>
                      ) : null}
                    </div>
                    <p className="relative mt-3 font-display text-[1.65rem] font-black leading-none tracking-tight text-[var(--redeem-red)] sm:text-3xl">
                      {validation.data.coupon?.benefit ??
                        (validation.data.coupon?.discountValue != null
                          ? validation.data.coupon.couponType === 'PERCENTAGE'
                            ? `${validation.data.coupon.discountValue}% off`
                            : validation.data.coupon.couponType === 'CUSTOM' ||
                                validation.data.coupon.couponType === 'PACKAGE'
                              ? `₹${validation.data.coupon.discountValue}`
                              : `₹${validation.data.coupon.discountValue}`
                          : validation.data.coupon?.couponType?.replace(
                              /_/g,
                              ' ',
                            ) ?? 'Offer')}
                    </p>
                    <h3 className="relative mt-1.5 font-display text-[15px] font-extrabold leading-snug text-white sm:text-lg">
                      {validation.data.coupon?.title ?? 'Coupon'}
                    </h3>
                    <p className="relative mt-2 text-[12px] text-white/55 sm:text-[13px]">
                      {validation.data.customer?.fullName ?? 'Customer'}
                      {validation.data.customer?.mobile
                        ? ` · ${validation.data.customer.mobile}`
                        : ''}
                    </p>
                  </div>

                  <div className="space-y-3 p-3.5 sm:p-4">
                    <div className="flex items-center justify-between gap-2 rounded-xl bg-[#f6f7f9] px-3 py-2.5 ring-1 ring-slate-100">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Customer code
                        </p>
                        <p className="mt-0.5 break-all font-mono text-[13px] font-black tracking-wide text-slate-950 sm:text-sm">
                          {validation.data.uniqueCustomerCouponCode ?? '—'}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg bg-emerald-50 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700 ring-1 ring-emerald-100">
                        {validation.data.status ?? 'ACTIVE'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-[#fafafb] px-3 py-2.5 ring-1 ring-slate-100">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Valid until
                        </p>
                        <p className="mt-0.5 text-[13px] font-bold text-slate-900">
                          {validation.data.coupon?.validUntil
                            ? new Date(
                                validation.data.coupon.validUntil,
                              ).toLocaleDateString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric',
                              })
                            : validation.data.expiry
                              ? new Date(
                                  validation.data.expiry,
                                ).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : '—'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-[#fafafb] px-3 py-2.5 ring-1 ring-slate-100">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Outlet
                        </p>
                        <p className="mt-0.5 truncate text-[13px] font-bold text-slate-900">
                          {validation.data.outlet?.businessName ??
                            sessionOutlet?.businessName ??
                            'This outlet'}
                        </p>
                      </div>
                    </div>

                    {rules.length > 0 ? (
                      <div className="rounded-xl bg-white ring-1 ring-slate-100">
                        <p className="border-b border-slate-100 px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          Rules
                        </p>
                        <ul className="space-y-1.5 px-3 py-2.5">
                          {rules.slice(0, 5).map((r) => (
                            <li
                              key={r}
                              className="flex items-start gap-2 text-[12px] leading-snug text-slate-600"
                            >
                              <span className="mt-0.5 grid size-3.5 shrink-0 place-items-center rounded-full bg-[var(--redeem-red)]/12">
                                <Check
                                  className="size-2 text-[var(--redeem-red)]"
                                  strokeWidth={3}
                                />
                              </span>
                              {r}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {validation.data.coupon?.redemptionRules ? (
                      <p className="rounded-xl bg-amber-50 px-3 py-2 text-[11px] leading-snug text-amber-900 ring-1 ring-amber-100">
                        <span className="font-bold">Redeem tip: </span>
                        {validation.data.coupon.redemptionRules}
                      </p>
                    ) : null}

                    {validation.data.coupon?.termsConditions ? (
                      <details className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-100">
                        <summary className="cursor-pointer list-none text-[11px] font-bold text-slate-500 [&::-webkit-details-marker]:hidden">
                          Terms &amp; conditions
                        </summary>
                        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
                          {validation.data.coupon.termsConditions}
                        </p>
                      </details>
                    ) : null}

                    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-[#fafafb] p-3">
                      <label className="block">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Bill amount (₹)
                          {needsBill ? (
                            <span className="text-[var(--redeem-red)]"> *</span>
                          ) : (
                            <span className="ml-1 font-medium normal-case text-slate-400">
                              optional
                            </span>
                          )}
                        </span>
                        <input
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="1"
                          value={billAmount}
                          onChange={(e) => setBillAmount(e.target.value)}
                          placeholder={
                            offerRules.minBill != null
                              ? `Min ₹${offerRules.minBill}`
                              : 'e.g. 999'
                          }
                          className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold text-slate-950 outline-none focus:border-[var(--redeem-red)] [-webkit-text-fill-color:#0f172a]"
                        />
                        {offerRules.minBill != null ? (
                          <p className="mt-1 text-[11px] text-slate-500">
                            Min bill ₹{offerRules.minBill}
                            {billOk && billNum < offerRules.minBill
                              ? ' — below minimum'
                              : ''}
                          </p>
                        ) : null}
                      </label>

                      {showMultiVoucher ? (
                        <label className="block">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                            Vouchers to use
                          </span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={Math.max(1, maxVouchers)}
                            value={vouchersToUse}
                            onChange={(e) => setVouchersToUse(e.target.value)}
                            className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base font-bold text-slate-950 outline-none focus:border-[var(--redeem-red)] [-webkit-text-fill-color:#0f172a]"
                          />
                          <p className="mt-1 text-[11px] leading-snug text-slate-500">
                            ₹{stackStep} bill = 1 voucher
                            {billOk
                              ? ` · this bill allows ${maxVouchers}`
                              : ' · enter bill first'}
                            {' · '}
                            customer has {availableFromApi} left
                            {stackStep
                              ? ` · e.g. ₹${stackStep * 2} → 2 vouchers`
                              : ''}
                          </p>
                          {Number.isFinite(unitDiscountNum) &&
                          unitDiscountNum > 0 &&
                          validation?.data?.coupon?.couponType !==
                            'PERCENTAGE' &&
                          validation?.data?.coupon?.couponType !== 'BOGO' ? (
                            <p className="mt-1 text-[12px] font-bold text-slate-800">
                              Discount on bill:{' '}
                              <span className="text-[var(--redeem-red)]">
                                ₹{totalDiscountPreview}
                              </span>
                              {vouchersNum > 1
                                ? ` (₹${unitDiscountNum} × ${vouchersNum})`
                                : ''}
                            </p>
                          ) : vouchersNum > 1 ? (
                            <p className="mt-1 text-[12px] font-bold text-slate-800">
                              Applying {vouchersNum} vouchers on this bill
                            </p>
                          ) : null}
                        </label>
                      ) : null}
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          )}

          {error ? (
            <p className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-[13px] text-red-600 ring-1 ring-red-100">
              {error}
            </p>
          ) : null}

          <div className="mt-4 flex gap-2.5 sm:mt-6 sm:gap-3">
            {!valid ? (
              <button
                type="button"
                disabled={busy}
                onClick={validate}
                className="flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-[13px] font-bold text-white disabled:opacity-60 sm:h-12 sm:text-sm"
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                Validate
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={redeem}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-[14px] font-bold text-white shadow-[0_12px_28px_rgba(255,48,56,.28)] disabled:opacity-60 sm:h-14 sm:text-base"
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                Confirm redeem
              </button>
            )}
            {validation && valid ? (
              <button
                type="button"
                onClick={() => {
                  resetFlow()
                  setScannerKey((k) => k + 1)
                }}
                className="h-12 rounded-xl border border-slate-200 px-3.5 text-[12px] font-bold text-slate-600 sm:h-14 sm:px-4 sm:text-sm"
              >
                Clear
              </button>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
}

function LoadingBlock() {
  return (
    <div className="flex items-center gap-2 py-16 text-slate-500">
      <Loader2 className="size-5 animate-spin text-[var(--redeem-red)]" />
      Loading…
    </div>
  )
}

function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
      {message}
    </div>
  )
}

type OpeningInfo = {
  days?: string | null
  open?: string | null
  close?: string | null
  note?: string | null
}

type OutletProfile = {
  id?: string
  businessName?: string
  ownerName?: string
  mobile?: string
  email?: string | null
  description?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  pincode?: string | null
  status?: string
  openingInfo?: OpeningInfo | null
}

const INPUT =
  'mt-2 h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-950 outline-none focus:border-[var(--redeem-red)] [-webkit-text-fill-color:#0f172a]'

function ProfilePanel() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState('')
  const [form, setForm] = useState({
    businessName: '',
    ownerName: '',
    mobile: '',
    email: '',
    description: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    openDays: '',
    openTime: '',
    closeTime: '',
    timeNote: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await api<OutletProfile>('/outlet/profile')
      const p = res.data
      const oi = (p?.openingInfo ?? {}) as OpeningInfo
      setForm({
        businessName: p?.businessName ?? '',
        ownerName: p?.ownerName ?? '',
        mobile: (p?.mobile ?? '').replace(/\D/g, '').slice(-10),
        email: p?.email ?? '',
        description: p?.description ?? '',
        address: p?.address ?? '',
        city: p?.city ?? '',
        state: p?.state ?? '',
        pincode: p?.pincode ?? '',
        openDays: oi.days ?? '',
        openTime: oi.open ?? '',
        closeTime: oi.close ?? '',
        timeNote: oi.note ?? '',
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load profile')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const errs = [
      requiredName(form.businessName, 'Business name'),
      requiredName(form.ownerName, 'Owner name'),
      indianMobile(form.mobile),
      optionalEmail(form.email),
      form.pincode.trim() ? pincode(form.pincode) : null,
      form.address.trim()
        ? requiredText(form.address, 'Address', 5)
        : null,
    ]
    const top = firstError(...errs)
    if (top) {
      setError(top)
      return
    }
    setSaving(true)
    try {
      await api('/outlet/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          businessName: form.businessName.trim(),
          ownerName: form.ownerName.trim(),
          mobile: form.mobile.replace(/\D/g, '').slice(-10),
          email: form.email.trim() || undefined,
          description: form.description.trim() || null,
          address: form.address.trim() || null,
          city: form.city.trim() || null,
          state: form.state.trim() || null,
          pincode: form.pincode.trim() || null,
          openingInfo: {
            days: form.openDays.trim() || null,
            open: form.openTime.trim() || null,
            close: form.closeTime.trim() || null,
            note: form.timeNote.trim() || null,
          },
        }),
      })
      setFlash('Profile saved to database.')
      window.setTimeout(() => setFlash(''), 3500)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingBlock />

  return (
    <form onSubmit={onSave} className="mx-auto max-w-2xl space-y-5">
      {flash ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {flash}
        </p>
      ) : null}
      {error ? <ErrorBlock message={error} /> : null}

      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-7">
        <h2 className="font-display text-2xl font-black text-slate-950">
          Outlet profile
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Update store details and timings — saved live to the database.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Business name
            </span>
            <input
              required
              className={INPUT}
              value={form.businessName}
              onChange={(e) =>
                setForm((f) => ({ ...f, businessName: e.target.value }))
              }
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Owner name
            </span>
            <input
              required
              className={INPUT}
              value={form.ownerName}
              onChange={(e) =>
                setForm((f) => ({ ...f, ownerName: e.target.value }))
              }
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Mobile
            </span>
            <input
              required
              className={INPUT}
              value={form.mobile}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  mobile: e.target.value.replace(/\D/g, '').slice(0, 10),
                }))
              }
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Email
            </span>
            <input
              type="email"
              className={INPUT}
              value={form.email}
              onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              About
            </span>
            <textarea
              rows={3}
              className={`${INPUT} h-auto py-3`}
              value={form.description}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
            />
          </label>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-7">
        <h3 className="font-black text-slate-950">Location</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Address
            </span>
            <input
              className={INPUT}
              value={form.address}
              onChange={(e) =>
                setForm((f) => ({ ...f, address: e.target.value }))
              }
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              City
            </span>
            <input
              className={INPUT}
              value={form.city}
              onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              State
            </span>
            <input
              className={INPUT}
              value={form.state}
              onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Pincode
            </span>
            <input
              className={INPUT}
              value={form.pincode}
              onChange={(e) =>
                setForm((f) => ({ ...f, pincode: e.target.value }))
              }
            />
          </label>
        </div>
      </div>

      <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-7">
        <h3 className="font-black text-slate-950">Timings</h3>
        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Open days
            </span>
            <input
              className={INPUT}
              placeholder="Mon–Sun"
              value={form.openDays}
              onChange={(e) =>
                setForm((f) => ({ ...f, openDays: e.target.value }))
              }
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Opens at
            </span>
            <input
              className={INPUT}
              placeholder="10:00 AM"
              value={form.openTime}
              onChange={(e) =>
                setForm((f) => ({ ...f, openTime: e.target.value }))
              }
            />
          </label>
          <label className="block">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Closes at
            </span>
            <input
              className={INPUT}
              placeholder="10:00 PM"
              value={form.closeTime}
              onChange={(e) =>
                setForm((f) => ({ ...f, closeTime: e.target.value }))
              }
            />
          </label>
          <label className="block sm:col-span-3">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Note
            </span>
            <input
              className={INPUT}
              placeholder="Last redemption 30 mins before close"
              value={form.timeNote}
              onChange={(e) =>
                setForm((f) => ({ ...f, timeNote: e.target.value }))
              }
            />
          </label>
        </div>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] px-6 text-sm font-bold text-white disabled:opacity-60"
      >
        {saving ? <Loader2 className="size-4 animate-spin" /> : null}
        Save profile
      </button>
    </form>
  )
}

function offerDiscountLabel(o: OutletOffer) {
  const rules = parseOfferRules(o.offerRules)
  const type = (o.couponType || '').toUpperCase()

  if (
    type === 'PERCENTAGE' ||
    type === 'PERCENT' ||
    rules.discountPercent != null ||
    rules.uiOfferType === 'percentage'
  ) {
    const pct = rules.discountPercent ?? o.discountValue
    if (pct != null && Number.isFinite(Number(pct))) return `${pct}% off`
  }

  if (type === 'BOGO') return 'Buy 1 Get 1'

  if (
    type === 'FREE_ITEM' ||
    type === 'PICK_ONE_FREE' ||
    type === 'SPECIAL_OFFER'
  ) {
    return rules.complimentaryLabel || 'Free offer'
  }

  if (type === 'COMPLIMENTARY_VALUE') {
    const v = rules.complimentaryValue ?? o.discountValue
    return v != null && Number(v) > 0 ? `₹${v} free` : 'Complimentary'
  }

  if (type === 'GIFT_CERTIFICATE' || type === 'FIXED_AMOUNT') {
    const v = rules.discountAmount ?? o.discountValue
    return v != null && Number(v) > 0 ? `₹${v} off` : 'Gift certificate'
  }

  if (type === 'CUSTOM' || type === 'PACKAGE') {
    if (
      /party|birthday|anniversary|kitty|percent|%/i.test(
        `${rules.customOfferLabel || ''} ${o.title || ''}`,
      )
    ) {
      const pct = Number(o.discountValue)
      if (Number.isFinite(pct) && pct > 0 && pct <= 100) return `${pct}% off`
    }
    if (o.discountValue != null && Number(o.discountValue) > 0) {
      return `₹${o.discountValue}`
    }
    return rules.customOfferLabel || o.couponType.replace(/_/g, ' ')
  }

  if (o.discountValue != null && Number.isFinite(o.discountValue)) {
    return `₹${o.discountValue} off`
  }
  if (rules.discountPercent != null) return `${rules.discountPercent}% off`
  if (rules.discountAmount != null) return `₹${rules.discountAmount} off`
  if (rules.complimentaryLabel) return rules.complimentaryLabel
  if (rules.customOfferLabel) return rules.customOfferLabel
  return o.couponType.replace(/_/g, ' ')
}

function OffersPanel() {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [offers, setOffers] = useState<OutletOffer[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const offersRes = await api<{
          outlet?: { id?: string; businessName?: string }
          items?: OutletOffer[]
        }>('/outlet/coupons')
        if (cancelled) return
        const list = offersRes.data?.items ?? []
        setOffers(list)
        setSelectedId(
          (cur) =>
            cur ??
            list.find((o) => o.status === 'ACTIVE')?.id ??
            list[0]?.id ??
            null,
        )
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Could not load offers')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (loading) return <LoadingBlock />
  if (error) return <ErrorBlock message={error} />

  const selected = offers.find((o) => o.id === selectedId) ?? null
  const selectedRules = selected
    ? summarizeOfferRules(parseOfferRules(selected.offerRules))
    : []

  return (
    <div className="space-y-5 sm:space-y-8">
      <div>
        <p className="text-[12px] text-slate-500 sm:text-sm">Your offers</p>
        <h2 className="mt-0.5 font-display text-[1.35rem] font-black tracking-tight sm:mt-1 sm:text-3xl">
          Offers
        </h2>
        <p className="mt-1.5 max-w-2xl text-[12px] leading-snug text-slate-500 sm:mt-2 sm:text-sm">
          Offers linked to your outlet. Open one for full details.
        </p>
      </div>

      {offers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-8 text-center sm:rounded-3xl sm:p-10">
          <Ticket className="mx-auto size-7 text-slate-300 sm:size-8" />
          <p className="mt-3 text-sm font-bold text-slate-800 sm:text-base">
            No offers yet
          </p>
          <p className="mt-1 text-[12px] text-slate-500 sm:text-sm">
            When admin links coupons to your outlet, they will appear here.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar sm:block sm:space-y-3 sm:overflow-visible sm:pb-0">
            {offers.map((o) => {
              const active = o.id === selectedId
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelectedId(o.id)}
                  className={`min-w-[14.5rem] shrink-0 rounded-2xl border p-3 text-left transition sm:min-w-0 sm:w-full sm:p-4 ${
                    active
                      ? 'border-[var(--redeem-red)] bg-red-50/60 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 sm:gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-slate-950 sm:text-sm">
                        {o.title}
                      </p>
                      <p className="mt-1 text-[12px] font-bold text-[var(--redeem-red)] sm:text-sm">
                        {offerDiscountLabel(o)}
                      </p>
                    </div>
                    <Badge tone={o.status === 'ACTIVE' ? 'green' : 'gray'}>
                      {o.status}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-500 sm:mt-2 sm:text-xs">
                    {o.couponType.replace(/_/g, ' ')}
                    {o.redemptionsTotal != null
                      ? ` · ${o.redemptionsTotal} redeemed`
                      : ''}
                  </p>
                </button>
              )
            })}
          </div>

          {selected ? (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white sm:rounded-3xl">
              <div className="bg-[#0a0d10] px-3.5 py-4 text-white sm:px-6 sm:py-5">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    tone={selected.status === 'ACTIVE' ? 'green' : 'gray'}
                  >
                    {selected.status}
                  </Badge>
                  {selected.membershipRequired ? (
                    <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/70 ring-1 ring-white/15">
                      Members only
                    </span>
                  ) : null}
                </div>
                <p className="mt-3 font-display text-2xl font-black tracking-tight text-[var(--redeem-red)] sm:text-3xl">
                  {offerDiscountLabel(selected)}
                </p>
                <h3 className="mt-1 font-display text-lg font-black text-white sm:text-xl">
                  {selected.title}
                </h3>
                {selected.shortDescription ? (
                  <p className="mt-1.5 text-[13px] leading-snug text-white/65 sm:text-sm">
                    {selected.shortDescription}
                  </p>
                ) : null}
              </div>

              <div className="space-y-4 p-3.5 sm:p-6">
                <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  <div className="rounded-xl bg-[#f6f7f9] px-3 py-2.5 ring-1 ring-slate-100">
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Type
                    </dt>
                    <dd className="mt-0.5 text-[13px] font-bold text-slate-900">
                      {selected.couponType.replace(/_/g, ' ')}
                    </dd>
                  </div>
                  <div className="rounded-xl bg-[#f6f7f9] px-3 py-2.5 ring-1 ring-slate-100">
                    <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Redeemed
                    </dt>
                    <dd className="mt-0.5 text-[13px] font-bold text-slate-900">
                      {selected.redemptionsTotal ?? 0}
                    </dd>
                  </div>
                  <div className="col-span-2 rounded-xl bg-[#f6f7f9] px-3 py-2.5 ring-1 ring-slate-100 sm:col-span-1">
                    <dt className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      <Clock3 className="size-3" />
                      Valid until
                    </dt>
                    <dd className="mt-0.5 text-[13px] font-bold text-slate-900">
                      {selected.validUntil
                        ? formatTime(selected.validUntil)
                        : '—'}
                    </dd>
                  </div>
                </dl>

                {selectedRules.length > 0 ? (
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Offer rules
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {selectedRules.map((line) => (
                        <li
                          key={line}
                          className="flex items-start gap-2 text-[13px] leading-snug text-slate-700"
                        >
                          <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-[var(--redeem-red)]/10">
                            <Check
                              className="size-2.5 text-[var(--redeem-red)]"
                              strokeWidth={3}
                            />
                          </span>
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12px] leading-snug text-slate-500 ring-1 ring-slate-100">
                  To redeem a member offer, open <strong>Redeem</strong> and
                  scan their QR or enter their personal code.
                </p>
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  )
}

export function OutletWorkspace({
  active,
  onNavigate,
}: {
  active: string
  onNavigate?: (tab: string) => void
}) {
  const [redeemMode, setRedeemMode] = useState<'scan' | 'code'>('scan')
  const [redeemPrefill, setRedeemPrefill] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dashboard, setDashboard] = useState<{
    outlet?: {
      businessName?: string
      codePrefix?: string | null
      id?: string
    }
    todayRedemptions?: number
    totalRedemptions?: number
    successfulRedemptions?: number
    successRate?: number
  } | null>(null)
  const [redemptions, setRedemptions] = useState<OutletRedemption[]>([])

  const goRedeem = (mode: 'scan' | 'code', prefillCode = '') => {
    setRedeemMode(mode)
    setRedeemPrefill(prefillCode)
    onNavigate?.('Redeem')
  }

  const loadRedemptions = useCallback(async () => {
    const items = await fetchItems<OutletRedemption>(
      '/outlet/redemptions?limit=30',
    )
    setRedemptions(items)
  }, [])

  const loadDashboard = useCallback(async () => {
    const res = await api<typeof dashboard>('/outlet/dashboard')
    setDashboard(res.data ?? null)
    await loadRedemptions()
  }, [loadRedemptions])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        if (
          active === 'Dashboard' ||
          active === "Today's Redemptions" ||
          active === 'History' ||
          active === 'Redeem'
        ) {
          if (active === 'Dashboard' || active === 'Redeem') await loadDashboard()
          else await loadRedemptions()
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [active, loadDashboard, loadRedemptions])

  const todayItems = redemptions.filter((r) => isToday(r.redeemedAt))

  if (active === 'Offers') {
    return <OffersPanel />
  }

  if (active === 'Redeem') {
    return (
      <RedeemPanel
        mode={redeemMode}
        onModeChange={setRedeemMode}
        prefillCode={redeemPrefill}
        sessionOutlet={dashboard?.outlet}
        onRedeemed={() => {
          setRedeemPrefill('')
          loadRedemptions().catch(() => {})
        }}
      />
    )
  }

  if (active === 'Profile') {
    return <ProfilePanel />
  }

  if (active === "Today's Redemptions") {
    if (loading) return <LoadingBlock />
    if (error) return <ErrorBlock message={error} />
    return (
      <RedemptionsTable
        title="Today's redemptions"
        items={todayItems}
        empty="No redemptions yet today."
      />
    )
  }

  if (active === 'History') {
    if (loading) return <LoadingBlock />
    if (error) return <ErrorBlock message={error} />
    return (
      <RedemptionsTable
        title="Redemption history"
        items={redemptions}
        empty="No redemption history yet."
      />
    )
  }

  // Dashboard
  if (loading && !dashboard) return <LoadingBlock />
  if (error) return <ErrorBlock message={error} />

  const outletName = dashboard?.outlet?.businessName

  return (
    <div>
      <div className="flex flex-col justify-between gap-2.5 sm:flex-row sm:items-end sm:gap-4">
        <div className="min-w-0">
          <p className="text-[12px] text-slate-500 sm:text-sm">Outlet dashboard</p>
          <h2 className="mt-0.5 truncate font-display text-[1.35rem] font-black tracking-tight sm:mt-1 sm:text-3xl">
            {outletName ?? 'Partner outlet'}
          </h2>
        </div>
        <p className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-[12px] font-bold text-slate-700 sm:px-4 sm:py-2 sm:text-sm">
          Today: {dashboard?.todayRedemptions ?? 0}
          <span className="text-slate-300">·</span>
          Total: {dashboard?.totalRedemptions ?? 0}
        </p>
      </div>

      <section className="mt-4 grid grid-cols-1 gap-2.5 sm:mt-8 sm:grid-cols-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate?.('Offers')}
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition hover:border-[var(--redeem-red)]/40 sm:flex-col sm:items-start sm:gap-4 sm:rounded-3xl sm:p-7"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)] sm:size-12 sm:rounded-2xl">
            <Ticket className="size-5 sm:size-6" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-base font-black text-slate-950 sm:text-2xl">
              Your offers
            </p>
            <p className="mt-0.5 text-[12px] leading-snug text-slate-500 sm:mt-1 sm:text-sm">
              See offers linked to your outlet with full details.
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => goRedeem('scan')}
          className="flex items-center gap-3 rounded-2xl bg-[var(--redeem-red)] p-3.5 text-left text-white shadow-[0_12px_28px_rgba(255,48,56,.28)] transition hover:bg-[#e3212a] sm:flex-col sm:items-start sm:gap-4 sm:rounded-3xl sm:p-7"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/15 sm:size-12 sm:rounded-2xl">
            <QrCode className="size-5 sm:size-6" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-base font-black sm:text-2xl">
              Scan QR
            </p>
            <p className="mt-0.5 text-[12px] leading-snug text-white/80 sm:mt-1 sm:text-sm">
              Scan / paste customer QR token, validate, then redeem.
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => goRedeem('code')}
          className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left shadow-sm transition hover:border-[var(--redeem-red)]/40 sm:flex-col sm:items-start sm:gap-4 sm:rounded-3xl sm:p-7"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)] sm:size-12 sm:rounded-2xl">
            <Ticket className="size-5 sm:size-6" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-base font-black text-slate-950 sm:text-2xl">
              Enter code
            </p>
            <p className="mt-0.5 text-[12px] leading-snug text-slate-500 sm:mt-1 sm:text-sm">
              Enter the customer coupon code, validate, then redeem.
            </p>
          </div>
        </button>
      </section>

      <RedemptionsTable
        title="Recent redemptions"
        items={redemptions.slice(0, 8)}
        empty="No redemptions yet — use Scan QR or Enter code."
      />
    </div>
  )
}
