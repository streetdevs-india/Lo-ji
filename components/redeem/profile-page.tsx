'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Clock3,
  Loader2,
  LogOut,
  MapPin,
  Ticket,
  UserRound,
} from 'lucide-react'
import {
  AUTH_CHANGED_EVENT,
  notifyAuthChanged,
} from '@/components/redeem/chrome'
import { AuthModal } from '@/components/redeem/auth-modal'
import {
  CustomerPageShell,
  SurfaceCard,
} from '@/components/redeem/customer-shell'
import { CouponPass } from '@/components/redeem/coupon-pass'
import { api } from '@/lib/redeem'
import {
  FieldHint,
  firstError,
  optionalEmail,
  requiredName,
} from '@/lib/form-validation'

type Profile = {
  id: string
  fullName: string | null
  mobile: string
  email: string | null
  createdAt?: string
}

type MemberCoupon = {
  id: string
  title: string
  shortDescription?: string | null
  discountValue?: number | string
  couponType?: string
  validUntil?: string
  membershipRequired?: boolean
  isWelcomeCoupon?: boolean
  claim?: {
    id: string
    status: string
    uniqueCustomerCouponCode: string
    qrToken: string
    expiresAt?: string
  } | null
}

type MemberOutlet = {
  id: string
  businessName: string
  city?: string | null
  state?: string | null
  address?: string | null
  pincode?: string | null
  logo?: string | null
  openingInfo?: {
    days?: string
    open?: string
    close?: string
    note?: string
  } | null
  category?: { name?: string } | null
  coupons?: MemberCoupon[]
}

type Activity = {
  totalClaims: number
  totalRedemptions: number
  membership: {
    status: string
    plan: string
    expiryDate: string | null
    outlets?: MemberOutlet[]
  } | null
}

type CouponItem = {
  id: string
  status: string
  uniqueCustomerCouponCode: string
  qrToken?: string
  claimedAt?: string
  coupon?: { title?: string; discountValue?: number | string }
}

type ActivePass = {
  title: string
  code: string
  qr: string
  subtitle?: string
}

function initials(name: string | null, mobile: string) {
  const n = name?.trim()
  if (n) {
    const parts = n.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
    return n.slice(0, 2).toUpperCase()
  }
  return mobile.slice(-2)
}

function formatHours(info: MemberOutlet['openingInfo']) {
  if (!info) return null
  const parts = [
    info.days,
    info.open && info.close ? `${info.open} – ${info.close}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return parts || null
}

function formatValidUntil(iso?: string) {
  if (!iso) return null
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return null
  }
}

export function ProfilePage({
  focus = 'profile',
}: {
  focus?: 'profile' | 'coupons'
}) {
  const router = useRouter()
  const [authOpen, setAuthOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [activity, setActivity] = useState<Activity | null>(null)
  const [coupons, setCoupons] = useState<CouponItem[]>([])
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [flash, setFlash] = useState('')
  const [error, setError] = useState('')
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [activePass, setActivePass] = useState<ActivePass | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string
    email?: string
  }>({})

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [me, act, mine] = await Promise.all([
        api<Profile>('/users/me'),
        api<Activity>('/users/me/activity').catch(() => ({ data: null })),
        api<{ items: CouponItem[] }>('/users/me/coupons?limit=30'),
      ])
      const p = me.data ?? null
      setProfile(p)
      setFullName(p?.fullName || '')
      setEmail(p?.email || '')
      setActivity(act.data ?? null)
      setCoupons(mine.data?.items ?? [])
    } catch {
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    const onAuth = () => {
      void load()
    }
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuth)
  }, [])

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setFlash('')
    setError('')
    const next = {
      fullName: requiredName(fullName, 'Full name') ?? undefined,
      email: optionalEmail(email) ?? undefined,
    }
    setFieldErrors(next)
    const top = firstError(next.fullName, next.email)
    if (top) {
      setError(top)
      return
    }
    setSaving(true)
    try {
      const res = await api<Profile>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim() || null,
        }),
      })
      setProfile(res.data ?? profile)
      setFlash('Profile saved.')
      notifyAuthChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile')
    } finally {
      setSaving(false)
    }
  }

  async function claimCoupon(coupon: MemberCoupon, outletName: string) {
    if (claimingId) return
    setError('')
    setClaimingId(coupon.id)
    try {
      const res = await api<{
        uniqueCustomerCouponCode: string
        qrToken: string
        coupon?: { title?: string }
      }>(`/coupons/${coupon.id}/claim`, { method: 'POST' })
      const code = res.data?.uniqueCustomerCouponCode
      const qr = res.data?.qrToken
      if (code && qr) {
        setActivePass({
          title: res.data?.coupon?.title || coupon.title,
          code,
          qr,
          subtitle: `Valid at ${outletName}`,
        })
        setFlash('Coupon claimed — show QR at the outlet.')
        window.setTimeout(() => setFlash(''), 4000)
      }
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim coupon')
    } finally {
      setClaimingId(null)
    }
  }

  function showExistingPass(coupon: MemberCoupon, outletName: string) {
    if (!coupon.claim?.uniqueCustomerCouponCode || !coupon.claim.qrToken) return
    setActivePass({
      title: coupon.title,
      code: coupon.claim.uniqueCustomerCouponCode,
      qr: coupon.claim.qrToken,
      subtitle: `Valid at ${outletName}`,
    })
  }

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' })
    } catch {
      /* ignore */
    }
    notifyAuthChanged()
    router.push('/')
  }

  const memberOutlets = activity?.membership?.outlets ?? []

  return (
    <>
      <CustomerPageShell
        eyebrow={focus === 'coupons' ? 'My coupons' : 'Account'}
        title={
          profile?.fullName
            ? focus === 'coupons'
              ? 'Your coupons'
              : profile.fullName.split(' ')[0]
            : focus === 'coupons'
              ? 'Your coupons'
              : 'My profile'
        }
        subtitle={
          profile
            ? 'Manage your details, coupons, and membership — all in one place.'
            : 'Sign in with OTP to open your Lo-ji profile.'
        }
        onLogin={() => setAuthOpen(true)}
        onSignup={() => setAuthOpen(true)}
        actions={
          profile ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="size-4" />
              Log out
            </button>
          ) : undefined
        }
      >
        {loading ? (
          <SurfaceCard className="text-center text-slate-500">Loading…</SurfaceCard>
        ) : !profile ? (
          <SurfaceCard>
            <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-red-50 text-[var(--redeem-red)]">
                <UserRound className="size-7" />
              </span>
              <div className="flex-1">
                <p className="font-display text-xl font-extrabold text-slate-950">
                  Sign in to continue
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  OTP login unlocks your coupons and profile.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white"
              >
                Log in <ArrowRight className="size-4" />
              </button>
            </div>
          </SurfaceCard>
        ) : (
          <div className="space-y-3 sm:space-y-4">
            {flash ? (
              <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
                {flash}
              </p>
            ) : null}
            {error ? (
              <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            ) : null}

            {activePass ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-bold text-slate-700">Your coupon pass</p>
                  <button
                    type="button"
                    onClick={() => setActivePass(null)}
                    className="text-xs font-bold text-slate-500 hover:text-slate-800"
                  >
                    Hide
                  </button>
                </div>
                <CouponPass
                  title={activePass.title}
                  code={activePass.code}
                  qrValue={activePass.qr}
                  subtitle={activePass.subtitle}
                />
              </div>
            ) : null}

            <SurfaceCard>
              <div className="flex items-center gap-3 sm:gap-4">
                <span className="grid size-11 place-items-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white shadow-[0_8px_20px_rgba(255,48,56,.3)] sm:size-12 sm:rounded-2xl sm:text-base">
                  {initials(profile.fullName, profile.mobile)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-400 sm:text-[11px] sm:tracking-[0.2em]">
                    Signed in as
                  </p>
                  <p className="mt-0.5 font-display text-lg font-extrabold tracking-tight text-slate-950 sm:mt-1 sm:text-xl">
                    {profile.fullName || 'Customer'}
                  </p>
                  <p className="mt-0.5 text-[13px] text-slate-500 sm:text-sm">+91 {profile.mobile}</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 sm:mt-5 sm:gap-3">
                <Stat
                  label="Claims"
                  value={String(activity?.totalClaims ?? coupons.length)}
                />
                <Stat
                  label="Redemptions"
                  value={String(activity?.totalRedemptions ?? 0)}
                />
                <Stat
                  label="Membership"
                  value={activity?.membership?.plan || 'None'}
                />
              </div>
            </SurfaceCard>

            {focus !== 'coupons' && (
              <SurfaceCard>
                <h2 className="font-display text-base font-extrabold text-slate-950 sm:text-lg">
                  Edit details
                </h2>
                <form onSubmit={saveProfile} className="mt-4 space-y-3 sm:mt-5 sm:space-y-4" noValidate>
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Full name
                    </span>
                    <input
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value)
                        setFieldErrors((f) => ({ ...f, fullName: undefined }))
                      }}
                      className={`mt-1.5 w-full rounded-xl border bg-[#fafafb] px-4 py-3 text-sm text-slate-950 outline-none transition focus:border-[var(--redeem-red)] focus:bg-white ${
                        fieldErrors.fullName
                          ? 'border-red-400'
                          : 'border-slate-200'
                      }`}
                    />
                    <FieldHint message={fieldErrors.fullName} />
                  </label>
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Email
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        setFieldErrors((f) => ({ ...f, email: undefined }))
                      }}
                      placeholder="optional"
                      className={`mt-1.5 w-full rounded-xl border bg-[#fafafb] px-4 py-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[var(--redeem-red)] focus:bg-white ${
                        fieldErrors.email
                          ? 'border-red-400'
                          : 'border-slate-200'
                      }`}
                    />
                    <FieldHint message={fieldErrors.email} />
                  </label>
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Mobile
                    </span>
                    <input
                      value={`+91 ${profile.mobile}`}
                      disabled
                      className="mt-1.5 w-full rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm text-slate-500"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-11 items-center rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.25)] disabled:opacity-60"
                  >
                    {saving ? 'Saving…' : 'Save profile'}
                  </button>
                </form>
              </SurfaceCard>
            )}

            {focus !== 'coupons' &&
              activity?.membership &&
              memberOutlets.length > 0 && (
                <SurfaceCard>
                  <h2 className="font-display text-base font-extrabold text-slate-950 sm:text-lg">
                    Outlets you can claim at
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Included with your {activity.membership.plan} membership —
                    claim a coupon, then show QR at the counter.
                  </p>
                  <ul className="mt-5 space-y-4">
                    {memberOutlets.map((o) => {
                      const hours = formatHours(o.openingInfo)
                      const location = [o.address, o.city, o.state, o.pincode]
                        .filter(Boolean)
                        .join(', ')
                      return (
                        <li
                          key={o.id}
                          className="rounded-2xl border border-slate-100 bg-[#fafafb] p-4 sm:p-5"
                        >
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)]">
                              <MapPin className="size-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-sm font-bold text-slate-900">
                                  {o.businessName}
                                </p>
                                {o.category?.name ? (
                                  <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--redeem-red)] ring-1 ring-red-100">
                                    {o.category.name}
                                  </span>
                                ) : null}
                              </div>
                              {location ? (
                                <p className="mt-1.5 text-xs leading-5 text-slate-500">
                                  {location}
                                </p>
                              ) : null}
                              {hours ? (
                                <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                                  <Clock3 className="size-3.5 text-[var(--redeem-red)]" />
                                  {hours}
                                </p>
                              ) : null}

                              {(o.coupons?.length ?? 0) > 0 ? (
                                <ul className="mt-4 space-y-2">
                                  {o.coupons!.map((c) => {
                                    const claimed = Boolean(c.claim)
                                    const activeClaim = c.claim?.status === 'ACTIVE'
                                    const until = formatValidUntil(c.validUntil)
                                    return (
                                      <li
                                        key={c.id}
                                        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3.5 py-3"
                                      >
                                        <div className="min-w-0">
                                          <p className="text-sm font-semibold text-slate-900">
                                            {c.title}
                                            {c.membershipRequired ? (
                                              <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-[var(--redeem-red)]">
                                                Members
                                              </span>
                                            ) : null}
                                          </p>
                                          <p className="mt-0.5 text-xs text-slate-500">
                                            {c.discountValue != null
                                              ? `₹${c.discountValue}`
                                              : ''}
                                            {until ? ` · till ${until}` : ''}
                                          </p>
                                        </div>
                                        {activeClaim ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              showExistingPass(c, o.businessName)
                                            }
                                            className="inline-flex h-9 items-center rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-800 hover:bg-slate-50"
                                          >
                                            Show QR
                                          </button>
                                        ) : claimed ? (
                                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600">
                                            {c.claim?.status || 'Claimed'}
                                          </span>
                                        ) : (
                                          <button
                                            type="button"
                                            disabled={claimingId === c.id}
                                            onClick={() =>
                                              void claimCoupon(c, o.businessName)
                                            }
                                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--redeem-red)] px-3 text-xs font-bold text-white disabled:opacity-60"
                                          >
                                            {claimingId === c.id ? (
                                              <Loader2 className="size-3.5 animate-spin" />
                                            ) : null}
                                            Claim
                                          </button>
                                        )}
                                      </li>
                                    )
                                  })}
                                </ul>
                              ) : (
                                <p className="mt-3 text-xs text-slate-400">
                                  No active coupons listed for this outlet yet.
                                </p>
                              )}
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </SurfaceCard>
              )}

            {focus !== 'coupons' &&
              activity?.membership &&
              memberOutlets.length === 0 && (
                <SurfaceCard>
                  <h2 className="font-display text-base font-extrabold text-slate-950 sm:text-lg">
                    Your membership
                  </h2>
                  <p className="mt-2 text-sm text-slate-500">
                    You have {activity.membership.plan}. Outlets will appear here
                    once your plan is linked to partner stores.
                  </p>
                  <a
                    href="/membership"
                    className="mt-4 inline-flex h-10 items-center text-sm font-bold text-[var(--redeem-red)]"
                  >
                    View membership plans <ArrowRight className="ml-1 size-4" />
                  </a>
                </SurfaceCard>
              )}

            <SurfaceCard>
              <div className="flex items-center justify-between gap-3">
                <h2 className="inline-flex items-center gap-2 font-display text-base font-extrabold text-slate-950 sm:text-lg">
                  <Ticket className="size-4 text-[var(--redeem-red)] sm:size-5" />
                  My coupons
                </h2>
                <a
                  href="/claim"
                  className="text-sm font-bold text-[var(--redeem-red)] hover:underline"
                >
                  Claim free
                </a>
              </div>
              {coupons.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No coupons yet. Claim your free welcome coupon or a membership
                  offer above.
                </p>
              ) : (
                <ul className="mt-5 space-y-3">
                  {coupons.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-[#fafafb] px-4 py-3.5"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {c.coupon?.title || 'Coupon'}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">
                          {c.uniqueCustomerCouponCode}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {c.status === 'ACTIVE' && c.qrToken ? (
                          <button
                            type="button"
                            onClick={() =>
                              setActivePass({
                                title: c.coupon?.title || 'Coupon',
                                code: c.uniqueCustomerCouponCode,
                                qr: c.qrToken!,
                                subtitle: 'Show at partner outlet',
                              })
                            }
                            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wide text-slate-700 hover:bg-white"
                          >
                            Show QR
                          </button>
                        ) : null}
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                            c.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700'
                              : c.status === 'REDEEMED'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </SurfaceCard>
          </div>
        )}
      </CustomerPageShell>

      <AuthModal
        open={authOpen}
        mode="login"
        onClose={() => setAuthOpen(false)}
        onAuthed={() => {
          notifyAuthChanged()
          void load()
        }}
        onContinue={() => {
          setAuthOpen(false)
          void load()
        }}
      />
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-slate-100 bg-[#fafafb] px-2.5 py-2.5 sm:rounded-2xl sm:px-3.5 sm:py-3">
      <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400 sm:text-[10px]">
        {label}
      </p>
      <p className="mt-0.5 truncate font-display text-sm font-extrabold text-slate-950 sm:mt-1 sm:text-base">
        {value}
      </p>
    </div>
  )
}
