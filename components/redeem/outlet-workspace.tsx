'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import {
  Check,
  Copy,
  Loader2,
  QrCode,
  Ticket,
  X,
} from 'lucide-react'
import QRCode from 'react-qr-code'
import { api, BRAND } from '@/lib/redeem'
import {
  buildOutletOfferQrPayload,
  buildRedeemQrPayload,
  maxVouchersForBill,
  parseOfferRules,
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

type ReadyClaim = {
  id: string
  uniqueCustomerCouponCode: string
  qrToken: string
  claimedAt: string
  expiresAt: string
  coupon?: {
    title?: string
    couponCode?: string
    couponType?: string
    discountValue?: number | null
  }
  customer?: { fullName?: string | null; mobile?: string }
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
      benefit?: string
      ruleSummary?: string[]
      offerRules?: unknown
      redemptionRules?: string | null
      notes?: string | null
    }
    customer?: { fullName?: string | null; mobile?: string }
    uniqueCustomerCouponCode?: string
    discount?: number | string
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
    <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b p-5">
        <h3 className="font-black">{title}</h3>
      </div>
      <div className="overflow-x-auto">
        {items.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{empty}</p>
        ) : (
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
                  <td className="text-slate-500">{row.coupon?.title ?? '—'}</td>
                  <td className="text-slate-500">
                    {row.discountValue != null
                      ? `₹${row.discountValue}`
                      : row.discountAmount != null
                        ? `₹${row.discountAmount}`
                        : row.coupon?.discountValue != null
                          ? `₹${row.coupon.discountValue}`
                          : '—'}
                  </td>
                  <td className="text-slate-500">{formatTime(row.redeemedAt)}</td>
                  <td>
                    <Badge tone={row.status === 'SUCCESSFUL' ? 'green' : 'gray'}>
                      {row.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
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
  const needsBill =
    offerRules.minBill != null ||
    offerRules.billStepAmount != null ||
    (offerRules.maxStackPerBill != null && offerRules.maxStackPerBill > 1)
  const billNum = Number(billAmount)
  const billOk =
    billAmount.trim() !== '' && Number.isFinite(billNum) && billNum >= 0
  const maxVouchers =
    offerRules.billStepAmount != null &&
    offerRules.billStepAmount > 0 &&
    billOk &&
    billNum > 0
      ? maxVouchersForBill(offerRules, billNum)
      : 1
  const vouchersNum = Math.max(1, Math.floor(Number(vouchersToUse) || 1))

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
        body.vouchersToUse = vouchersNum
      } else if (billOk && billAmount.trim()) {
        body.billAmount = billNum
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
    <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex gap-2 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => {
            onModeChange('scan')
            resetFlow()
            setScannerKey((k) => k + 1)
          }}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
            mode === 'scan'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-500'
          }`}
        >
          <QrCode className="size-4" />
          Scan QR
        </button>
        <button
          type="button"
          onClick={() => {
            onModeChange('code')
            resetFlow()
          }}
          className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-bold transition ${
            mode === 'code'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-500'
          }`}
        >
          <Ticket className="size-4" />
          Enter code
        </button>
      </div>

      <h2 className="mt-6 font-display text-2xl font-black tracking-tight text-slate-950">
        {redeemed
          ? 'Done — coupon redeemed'
          : mode === 'scan'
            ? 'Scan customer QR'
            : 'Enter coupon code'}
      </h2>
      {sessionOutlet?.businessName ? (
        <p className="mt-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600 ring-1 ring-slate-100">
          Logged in as{' '}
          <span className="text-slate-950">{sessionOutlet.businessName}</span>
          {sessionOutlet.codePrefix ? (
            <span className="ml-1 font-mono text-[var(--redeem-red)]">
              · {sessionOutlet.codePrefix}
            </span>
          ) : null}
          . Only this outlet&apos;s coupons can be redeemed here.
        </p>
      ) : null}
      <p className="mt-1 text-sm text-slate-500">
        Validate first, then confirm redeem — updates the database instantly.
      </p>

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
              className={`mt-4 overflow-hidden rounded-2xl text-sm ${
                valid
                  ? 'border border-slate-200 bg-white shadow-[0_12px_32px_rgba(15,23,42,.06)]'
                  : 'border border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {valid ? (
                <div className="flex items-center justify-between gap-3 bg-[#0a0d10] px-4 py-3 text-white">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--redeem-red)]">
                      <Check className="size-4" strokeWidth={2.5} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--redeem-red)]">
                        Ready to redeem
                      </p>
                      <p className="truncate text-sm font-semibold text-white/85">
                        {validation.message}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/70 ring-1 ring-white/15">
                    Valid
                  </span>
                </div>
              ) : (
                <div className="px-4 pt-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-red-500/80">
                    {validation.validationStatus}
                  </p>
                  <p className="mt-1 font-semibold">{validation.message}</p>
                </div>
              )}

              {!valid &&
              validation.validationStatus === 'NOT_AVAILABLE_AT_THIS_OUTLET' &&
              validation.data?.outlet ? (
                <p className="mt-2 px-4 pb-4 text-xs leading-5 text-red-700/90">
                  Log out of this outlet workspace, then login again using Outlet
                  ID{' '}
                  <span className="font-mono font-bold">
                    {validation.data.outlet.codePrefix || 'LJ-VAO01'}
                  </span>{' '}
                  ({validation.data.outlet.businessName ?? 'va'}) — email login
                  can open a different outlet if you manage more than one.
                </p>
              ) : null}

              {valid && validation.data && (
                <div className="space-y-3 p-4 text-slate-800">
                  <div>
                    <p className="font-display text-lg font-extrabold tracking-tight text-slate-950">
                      {validation.data.coupon?.title ?? 'Coupon'}
                      {validation.data.coupon?.isWelcomeCoupon ? (
                        <span className="ml-2 inline-flex rounded-md bg-red-50 px-1.5 py-0.5 align-middle text-[10px] font-bold text-[var(--redeem-red)] ring-1 ring-red-100">
                          Free welcome
                        </span>
                      ) : null}
                    </p>
                    {validation.data.coupon?.benefit ? (
                      <p className="mt-1 text-base font-bold text-[var(--redeem-red)]">
                        {validation.data.coupon.benefit}
                      </p>
                    ) : null}
                  </div>

                  <div className="rounded-xl bg-[#f6f7f9] px-3.5 py-3 ring-1 ring-slate-100">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Customer coupon code
                    </p>
                    <p className="mt-1 break-all font-mono text-xl font-black tracking-wide text-slate-950 sm:text-2xl">
                      {validation.data.uniqueCustomerCouponCode ?? '—'}
                    </p>
                  </div>

                  <dl className="grid gap-2 sm:grid-cols-2">
                    <div className="rounded-xl bg-[#fafafb] px-3 py-2.5 ring-1 ring-slate-100">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Type / benefit
                      </dt>
                      <dd className="mt-0.5 text-sm font-bold text-[var(--redeem-red)]">
                        {validation.data.coupon?.couponType ?? '—'}
                        {validation.data.coupon?.benefit
                          ? ` · ${validation.data.coupon.benefit}`
                          : validation.data.coupon?.discountValue != null
                            ? validation.data.coupon.couponType === 'PERCENTAGE'
                              ? ` · ${validation.data.coupon.discountValue}%`
                              : ` · ₹${validation.data.coupon.discountValue}`
                            : ''}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#fafafb] px-3 py-2.5 ring-1 ring-slate-100">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Offer outlet
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                        {validation.data.outlet?.businessName ?? 'Any / welcome'}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#fafafb] px-3 py-2.5 ring-1 ring-slate-100">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Customer
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                        {validation.data.customer?.fullName ?? '—'}
                        {validation.data.customer?.mobile
                          ? ` · ${validation.data.customer.mobile}`
                          : ''}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#fafafb] px-3 py-2.5 ring-1 ring-slate-100">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Claim status
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                        {validation.data.status ?? '—'}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#fafafb] px-3 py-2.5 ring-1 ring-slate-100 sm:col-span-2">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Valid until
                      </dt>
                      <dd className="mt-0.5 text-sm font-semibold text-slate-900">
                        {validation.data.coupon?.validUntil
                          ? new Date(
                              validation.data.coupon.validUntil,
                            ).toLocaleDateString('en-IN')
                          : validation.data.expiry
                            ? new Date(
                                validation.data.expiry,
                              ).toLocaleDateString('en-IN')
                            : '—'}
                      </dd>
                    </div>
                  </dl>

                  {rules.length > 0 ? (
                    <ul className="space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      {rules.map((r) => (
                        <li key={r}>• {r}</li>
                      ))}
                    </ul>
                  ) : null}
                  {validation.data.coupon?.redemptionRules ? (
                    <p className="border-t border-slate-100 pt-3 text-xs leading-5 text-slate-600">
                      <span className="font-bold">Redemption: </span>
                      {validation.data.coupon.redemptionRules}
                    </p>
                  ) : null}
                  {validation.data.coupon?.termsConditions ? (
                    <p className="border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">
                      {validation.data.coupon.termsConditions}
                    </p>
                  ) : null}

                  <div className="space-y-3 border-t border-slate-100 pt-3">
                    <label className="block">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Bill amount (₹)
                        {needsBill ? (
                          <span className="text-[var(--redeem-red)]"> *</span>
                        ) : (
                          <span className="font-medium normal-case text-slate-400">
                            {' '}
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
                        className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-base font-bold text-slate-950 outline-none focus:border-[var(--redeem-red)] [-webkit-text-fill-color:#0f172a]"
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

                    {offerRules.billStepAmount != null &&
                    offerRules.billStepAmount > 0 ? (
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
                          className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-base font-bold text-slate-950 outline-none focus:border-[var(--redeem-red)] [-webkit-text-fill-color:#0f172a]"
                        />
                        <p className="mt-1 text-[11px] text-slate-500">
                          1 voucher per ₹{offerRules.billStepAmount} bill
                          {billOk
                            ? ` · this bill allows ${Math.max(0, maxVouchers)}`
                            : ''}
                          {offerRules.maxStackPerBill != null
                            ? ` · max ${offerRules.maxStackPerBill}/bill`
                            : ''}
                          {offerRules.perDayLimit != null
                            ? ` · max ${offerRules.perDayLimit}/day`
                            : ''}
                        </p>
                      </label>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          )}

          {error ? (
            <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-600">
              {error}
            </p>
          ) : null}

          <div className="mt-6 flex gap-3">
            {!valid ? (
              <button
                type="button"
                disabled={busy}
                onClick={validate}
                className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white disabled:opacity-60"
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                Validate
              </button>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={redeem}
                className="flex h-14 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-base font-bold text-white shadow-[0_12px_28px_rgba(255,48,56,.28)] disabled:opacity-60"
              >
                {busy && <Loader2 className="size-4 animate-spin" />}
                Redeem coupon
              </button>
            )}
            {validation && !valid ? (
              <button
                type="button"
                onClick={resetFlow}
                className="h-12 rounded-xl border px-4 text-sm font-bold"
              >
                <X className="size-4" />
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

function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1400)
        } catch {
          /* ignore */
        }
      }}
      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:border-[var(--redeem-red)] hover:text-[var(--redeem-red)]"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  )
}

function OffersPanel({
  onRedeemCode,
}: {
  onRedeemCode?: (code: string) => void
}) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [outletName, setOutletName] = useState('')
  const [outletId, setOutletId] = useState('')
  const [offers, setOffers] = useState<OutletOffer[]>([])
  const [ready, setReady] = useState<ReadyClaim[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const [offersRes, claimsRes] = await Promise.all([
          api<{
            outlet?: { id?: string; businessName?: string }
            items?: OutletOffer[]
          }>('/outlet/coupons'),
          api<{ items?: ReadyClaim[] }>('/outlet/claims/ready?limit=30'),
        ])
        if (cancelled) return
        const list = offersRes.data?.items ?? []
        setOffers(list)
        setOutletName(offersRes.data?.outlet?.businessName ?? '')
        setOutletId(offersRes.data?.outlet?.id ?? '')
        setReady(claimsRes.data?.items ?? [])
        setSelectedId((cur) => cur ?? list.find((o) => o.status === 'ACTIVE')?.id ?? list[0]?.id ?? null)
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
  const offerQr =
    selected && outletId
      ? buildOutletOfferQrPayload({
          couponCode: selected.couponCode,
          title: selected.title,
          outletId,
          outletName,
          couponType: selected.couponType,
        })
      : ''

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-slate-500">Your offers</p>
        <h2 className="mt-1 font-display text-3xl font-black tracking-tight">
          Coupons &amp; QR codes
        </h2>
        <p className="mt-2 max-w-2xl text-sm text-slate-500">
          Members claim coupons. Scan or enter their code here to redeem.
        </p>
      </div>

      {offers.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-10 text-center">
          <Ticket className="mx-auto size-8 text-slate-300" />
          <p className="mt-3 font-bold text-slate-800">No offers yet</p>
          <p className="mt-1 text-sm text-slate-500">
            When admin links coupons to your outlet, codes and QR will appear
            here.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="space-y-3">
            {offers.map((o) => {
              const active = o.id === selectedId
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setSelectedId(o.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    active
                      ? 'border-[var(--redeem-red)] bg-red-50/60 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-slate-950">{o.title}</p>
                      <p className="mt-1 font-mono text-sm font-black tracking-wide text-[var(--redeem-red)]">
                        {o.couponCode}
                      </p>
                    </div>
                    <Badge tone={o.status === 'ACTIVE' ? 'green' : 'gray'}>
                      {o.status}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    {o.couponType}
                    {o.readyToRedeem
                      ? ` · ${o.readyToRedeem} ready`
                      : ''}
                    {o.redemptionsTotal != null
                      ? ` · ${o.redemptionsTotal} redeemed`
                      : ''}
                  </p>
                </button>
              )
            })}
          </div>

          {selected ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-5 sm:p-7">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--redeem-red)]">
                Offer pass
              </p>
              <h3 className="mt-2 font-display text-2xl font-black text-slate-950">
                {selected.title}
              </h3>
              {selected.shortDescription ? (
                <p className="mt-1 text-sm text-slate-500">
                  {selected.shortDescription}
                </p>
              ) : null}

              <div className="mt-6 grid gap-6 sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Coupon code
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-3">
                    <p className="font-mono text-2xl font-black tracking-wide text-slate-950 sm:text-3xl">
                      {selected.couponCode}
                    </p>
                    <CopyCode code={selected.couponCode} />
                  </div>
                  <p className="mt-4 text-xs leading-5 text-slate-500">
                    Poster QR identifies this offer at your counter. For
                    redemption, ask the member for their personal QR / code
                    (from membership claim).
                  </p>
                </div>
                <div className="mx-auto rounded-2xl border border-slate-100 bg-[#fafafb] p-4">
                  <QRCode
                    value={offerQr}
                    size={148}
                    bgColor="#fafafb"
                    fgColor={BRAND.ink}
                    style={{ width: 148, height: 148, display: 'block' }}
                  />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2 text-xs text-slate-500">
                <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold">
                  {selected.couponType}
                </span>
                {selected.membershipRequired ? (
                  <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold">
                    Members only
                  </span>
                ) : null}
                {selected.validUntil ? (
                  <span className="rounded-full bg-slate-100 px-3 py-1 font-semibold">
                    Until {formatTime(selected.validUntil)}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      )}

      <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
        <div className="border-b px-5 py-4">
          <h3 className="font-black">Ready member codes</h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Active claims for your outlet — tap to open Redeem with this code.
          </p>
        </div>
        {ready.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">
            No active member claims waiting yet.
          </p>
        ) : (
          <ul className="divide-y">
            {ready.map((c) => {
              const qrValue = buildRedeemQrPayload({
                qrToken: c.qrToken,
                code: c.uniqueCustomerCouponCode,
                couponTitle: c.coupon?.title ?? 'Offer',
                couponType: c.coupon?.couponType,
                outletId,
                outletName,
                expiresAt: c.expiresAt,
              })
              return (
                <li
                  key={c.id}
                  className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-950">
                      {c.coupon?.title ?? 'Offer'}
                    </p>
                    <p className="mt-1 font-mono text-sm font-black text-[var(--redeem-red)]">
                      {c.uniqueCustomerCouponCode}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {c.customer?.fullName ?? 'Member'} ·{' '}
                      {c.customer?.mobile ?? '—'} · claimed{' '}
                      {formatTime(c.claimedAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="rounded-xl border border-slate-100 bg-[#fafafb] p-2">
                      <QRCode
                        value={qrValue}
                        size={72}
                        bgColor="#fafafb"
                        fgColor={BRAND.ink}
                        style={{ width: 72, height: 72, display: 'block' }}
                      />
                    </div>
                    <div className="flex flex-col gap-2">
                      <CopyCode code={c.uniqueCustomerCouponCode} />
                      <button
                        type="button"
                        onClick={() =>
                          onRedeemCode?.(c.uniqueCustomerCouponCode)
                        }
                        className="inline-flex h-9 items-center justify-center rounded-lg bg-[var(--redeem-red)] px-3 text-xs font-bold text-white"
                      >
                        Redeem
                      </button>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </section>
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
    return (
      <OffersPanel
        onRedeemCode={(code) => goRedeem('code', code)}
      />
    )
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
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm text-slate-500">Outlet dashboard</p>
          <h2 className="mt-1 font-display text-3xl font-black tracking-tight">
            {outletName ?? 'Partner outlet'}
          </h2>
        </div>
        <p className="rounded-xl bg-slate-100 px-4 py-2 text-sm font-bold text-slate-700">
          Today: {dashboard?.todayRedemptions ?? 0} · Total:{' '}
          {dashboard?.totalRedemptions ?? 0}
        </p>
      </div>

      <section className="mt-8 grid gap-4 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate?.('Offers')}
          className="flex flex-col items-start gap-4 rounded-3xl border border-slate-200 bg-white p-7 text-left shadow-sm transition hover:border-[var(--redeem-red)]/40 sm:col-span-1"
        >
          <span className="grid size-12 place-items-center rounded-2xl bg-red-50 text-[var(--redeem-red)]">
            <Ticket className="size-6" />
          </span>
          <div>
            <p className="font-display text-2xl font-black text-slate-950">
              Offers &amp; QR
            </p>
            <p className="mt-1 text-sm text-slate-500">
              View coupon codes and offer QR for your outlet.
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => goRedeem('scan')}
          className="flex flex-col items-start gap-4 rounded-3xl bg-[var(--redeem-red)] p-7 text-left text-white shadow-[0_12px_28px_rgba(255,48,56,.28)] transition hover:bg-[#e3212a]"
        >
          <span className="grid size-12 place-items-center rounded-2xl bg-white/15">
            <QrCode className="size-6" />
          </span>
          <div>
            <p className="font-display text-2xl font-black">Scan QR</p>
            <p className="mt-1 text-sm text-white/80">
              Scan / paste customer QR token, validate, then redeem.
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={() => goRedeem('code')}
          className="flex flex-col items-start gap-4 rounded-3xl border border-slate-200 bg-white p-7 text-left shadow-sm transition hover:border-[var(--redeem-red)]/40"
        >
          <span className="grid size-12 place-items-center rounded-2xl bg-red-50 text-[var(--redeem-red)]">
            <Ticket className="size-6" />
          </span>
          <div>
            <p className="font-display text-2xl font-black text-slate-950">
              Enter code
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Type customer coupon code, validate, then redeem in DB.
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
