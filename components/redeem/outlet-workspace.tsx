'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import {
  Check,
  Loader2,
  QrCode,
  Ticket,
  X,
} from 'lucide-react'
import { api } from '@/lib/redeem'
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

type ValidateResult = {
  validationStatus: string
  message: string
  data?: {
    couponClaimId: string
    coupon?: {
      title?: string
      discountValue?: number
      couponType?: string
      termsConditions?: string | null
      validUntil?: string
      status?: string
    }
    customer?: { fullName?: string | null; mobile?: string }
    uniqueCustomerCouponCode?: string
    discount?: number
    expiry?: string
    status?: string
    outlet?: { businessName?: string | null }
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

/** Inline redeem panel — Scan QR token OR enter customer code → validate → redeem (DB) */
function RedeemPanel({
  mode,
  onModeChange,
  onRedeemed,
}: {
  mode: 'scan' | 'code'
  onModeChange: (m: 'scan' | 'code') => void
  onRedeemed?: () => void
}) {
  const [code, setCode] = useState('')
  const [qrToken, setQrToken] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [validation, setValidation] = useState<ValidateResult | null>(null)
  const [redeemed, setRedeemed] = useState(false)

  const resetFlow = () => {
    setValidation(null)
    setError(null)
    setRedeemed(false)
  }

  const validate = async () => {
    setBusy(true)
    setError(null)
    setValidation(null)
    setRedeemed(false)
    try {
      if (mode === 'code') {
        const codeErr = couponCode(code)
        if (codeErr) {
          setError(codeErr)
          return
        }
      } else if (!qrToken.trim() && !code.trim()) {
        setError('Paste QR token or coupon code')
        return
      } else if (code.trim() && !qrToken.trim()) {
        const codeErr = couponCode(code)
        if (codeErr) {
          setError(codeErr)
          return
        }
      }

      const body =
        mode === 'code'
          ? { couponCode: code.trim() }
          : qrToken.trim()
            ? { qrToken: qrToken.trim() }
            : { couponCode: code.trim() }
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

  const redeem = async () => {
    const claimId = validation?.data?.couponClaimId
    if (!claimId) return
    setBusy(true)
    setError(null)
    try {
      await api('/outlet/coupons/redeem', {
        method: 'POST',
        body: JSON.stringify({ couponClaimId: claimId }),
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

  return (
    <div className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <div className="flex gap-2 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => {
            onModeChange('scan')
            resetFlow()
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

      <h2 className="mt-6 font-display text-2xl font-black text-slate-950">
        {redeemed
          ? 'Redeemed successfully'
          : mode === 'scan'
            ? 'Scan customer QR'
            : 'Enter coupon code'}
      </h2>
      <p className="mt-1 text-sm text-slate-500">
        Validate first, then confirm redeem — updates the database instantly.
      </p>

      {redeemed && validation?.data ? (
        <div className="mt-6 rounded-2xl bg-emerald-50 p-5 text-emerald-800">
          <Check className="size-8" />
          <p className="mt-3 font-black">
            {validation.data.coupon?.title ?? 'Coupon'}
          </p>
          <p className="mt-1 text-sm">
            Redeemed for {validation.data.customer?.fullName ?? 'customer'}.
          </p>
          <button
            type="button"
            onClick={() => {
              setCode('')
              setQrToken('')
              resetFlow()
            }}
            className="mt-4 inline-flex h-11 items-center rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white"
          >
            Redeem another
          </button>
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
          {mode === 'scan' && (
            <>
              <div className="mt-6 grid place-items-center rounded-2xl bg-[#090c0f] p-8 text-white">
                <QrCode className="size-16 opacity-80" />
                <p className="mt-3 text-sm text-slate-400">
                  Paste QR token from customer phone
                </p>
              </div>
              <input
                value={qrToken}
                onChange={(e) => {
                  setQrToken(e.target.value.trim())
                  resetFlow()
                }}
                placeholder="QR token"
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

          {validation && (
            <div
              className={`mt-4 rounded-2xl p-4 text-sm ${
                valid
                  ? 'border border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'bg-red-50 text-red-700'
              }`}
            >
              <p className="text-[11px] font-bold uppercase tracking-wider opacity-70">
                {validation.validationStatus}
              </p>
              <p className="mt-1 font-medium">{validation.message}</p>
              {valid && validation.data && (
                <div className="mt-4 space-y-2.5 rounded-xl border border-emerald-200/70 bg-white/70 p-4 text-slate-800">
                  <p className="font-display text-lg font-black text-slate-950">
                    {validation.data.coupon?.title ?? 'Coupon'}
                  </p>
                  <dl className="grid gap-2 text-sm sm:grid-cols-2">
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Discount
                      </dt>
                      <dd className="mt-0.5 font-bold text-[var(--redeem-red)]">
                        {validation.data.coupon?.discountValue != null
                          ? `₹${validation.data.coupon.discountValue}`
                          : validation.data.discount != null
                            ? `₹${validation.data.discount}`
                            : '—'}
                        {validation.data.coupon?.couponType
                          ? ` · ${validation.data.coupon.couponType}`
                          : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Customer
                      </dt>
                      <dd className="mt-0.5 font-semibold">
                        {validation.data.customer?.fullName ?? '—'}
                        {validation.data.customer?.mobile
                          ? ` · ${validation.data.customer.mobile}`
                          : ''}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Code
                      </dt>
                      <dd className="mt-0.5 font-mono text-xs font-bold">
                        {validation.data.uniqueCustomerCouponCode ?? '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Valid until
                      </dt>
                      <dd className="mt-0.5 font-semibold">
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
                  {validation.data.coupon?.termsConditions ? (
                    <p className="border-t border-slate-100 pt-2 text-xs leading-5 text-slate-500">
                      {validation.data.coupon.termsConditions}
                    </p>
                  ) : null}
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

export function OutletWorkspace({
  active,
  onNavigate,
}: {
  active: string
  onNavigate?: (tab: string) => void
}) {
  const [redeemMode, setRedeemMode] = useState<'scan' | 'code'>('scan')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [dashboard, setDashboard] = useState<{
    outlet?: { businessName?: string }
    todayRedemptions?: number
    totalRedemptions?: number
    successfulRedemptions?: number
    successRate?: number
  } | null>(null)
  const [redemptions, setRedemptions] = useState<OutletRedemption[]>([])

  const goRedeem = (mode: 'scan' | 'code') => {
    setRedeemMode(mode)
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
        if (active === 'Dashboard' || active === "Today's Redemptions" || active === 'History') {
          if (active === 'Dashboard') await loadDashboard()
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

  if (active === 'Redeem') {
    return (
      <RedeemPanel
        mode={redeemMode}
        onModeChange={setRedeemMode}
        onRedeemed={() => loadRedemptions().catch(() => {})}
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

      <section className="mt-8 grid gap-4 sm:grid-cols-2">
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
