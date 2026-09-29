'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Clock3,
  CreditCard,
  Loader2,
  LogOut,
  MapPin,
  Search,
  ShieldCheck,
  Store,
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
import { CouponPassModal } from '@/components/redeem/coupon-pass'
import { api } from '@/lib/redeem'
import { buildRedeemQrPayload } from '@/lib/offer-rules'
import { formatInr } from '@/lib/membership-pricing'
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
  remaining?: number | null
  totalQuota?: number | null
  used?: number
  activeHeld?: number
  brochureLabel?: string
  ruleSummary?: string[]
  offerRules?: unknown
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
  codePrefix?: string | null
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
  hasMembership?: boolean
  outlets?: MemberOutlet[]
  membership: {
    status: string
    plan: string
    planId?: string
    startDate?: string | null
    expiryDate: string | null
    price?: number | string
    currency?: string
    gst?: {
      basePrice: number
      gstPercent: number
      gstAmount: number
      totalPayable: number
      validityLabel: string
    } | null
    outlets?: MemberOutlet[]
  } | null
}

type CouponItem = {
  id: string
  status: string
  uniqueCustomerCouponCode: string
  qrToken?: string
  claimedAt?: string
  expiresAt?: string
  coupon?: {
    title?: string
    discountValue?: number | string
    outlet?: { businessName?: string } | null
  }
}

type ActivePass = {
  title: string
  code: string
  qr: string
  subtitle?: string
  brochureNote?: string
  status?: string
  validUntil?: string | null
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
  const [outletSearch, setOutletSearch] = useState('')
  const [outletCity, setOutletCity] = useState('')
  const [panel, setPanel] = useState<
    'overview' | 'details' | 'membership' | 'outlets' | 'coupons'
  >(focus === 'coupons' ? 'coupons' : 'overview')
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

  async function claimCoupon(coupon: MemberCoupon, outletName: string, outletId?: string) {
    if (claimingId) return
    setError('')
    setClaimingId(coupon.id)
    try {
      const res = await api<{
        uniqueCustomerCouponCode: string
        qrToken: string
        expiresAt?: string
        coupon?: { title?: string; couponType?: string }
      }>(`/coupons/${coupon.id}/claim`, { method: 'POST' })
      const code = res.data?.uniqueCustomerCouponCode
      const qr = res.data?.qrToken
      if (code && qr) {
        setActivePass({
          title: res.data?.coupon?.title || coupon.title,
          code,
          qr: buildRedeemQrPayload({
            qrToken: qr,
            code,
            couponTitle: res.data?.coupon?.title || coupon.title,
            couponType: res.data?.coupon?.couponType || coupon.couponType,
            outletId: outletId ?? null,
            outletName,
            expiresAt: res.data?.expiresAt ?? coupon.claim?.expiresAt,
          }),
          subtitle: `${outletName} · show at counter`,
          brochureNote:
            coupon.brochureLabel ||
            (coupon.totalQuota != null
              ? `${coupon.totalQuota} brochures`
              : undefined),
          status: 'ACTIVE',
          validUntil: res.data?.expiresAt ?? null,
        })
        setFlash('Coupon claimed — QR + code ready. Show at the outlet.')
        window.setTimeout(() => setFlash(''), 4000)
      }
      await load()
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Could not claim coupon'
      if (/membership/i.test(msg)) {
        setError('Membership required to claim — buy Lo-ji membership first.')
      } else {
        setError(msg)
      }
    } finally {
      setClaimingId(null)
    }
  }

  function showExistingPass(
    coupon: MemberCoupon,
    outletName: string,
    outletId?: string,
  ) {
    if (!coupon.claim?.uniqueCustomerCouponCode || !coupon.claim.qrToken) return
    const code = coupon.claim.uniqueCustomerCouponCode
    setActivePass({
      title: coupon.title,
      code,
      qr: buildRedeemQrPayload({
        qrToken: coupon.claim.qrToken,
        code,
        couponTitle: coupon.title,
        couponType: coupon.couponType,
        outletId: outletId ?? null,
        outletName,
        expiresAt: coupon.claim.expiresAt,
      }),
      subtitle: `${outletName} · show at counter`,
      brochureNote: coupon.brochureLabel,
      status: coupon.claim.status,
      validUntil: coupon.claim.expiresAt ?? null,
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

  const hasMembership =
    Boolean(activity?.hasMembership) || Boolean(activity?.membership)
  const memberOutlets =
    activity?.outlets ?? activity?.membership?.outlets ?? []
  const outletCities = useMemo(() => {
    const set = new Set<string>()
    for (const o of memberOutlets) {
      if (o.city?.trim()) set.add(o.city.trim())
    }
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [memberOutlets])

  const filteredMemberOutlets = useMemo(() => {
    const q = outletSearch.trim().toLowerCase()
    return memberOutlets.filter((o) => {
      if (outletCity && (o.city || '').trim() !== outletCity) return false
      if (!q) return true
      const hay = [
        o.businessName,
        o.city,
        o.address,
        o.category?.name,
        ...(o.coupons ?? []).map((c) => c.title),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [memberOutlets, outletSearch, outletCity])

  function formatMemDate(iso?: string | null) {
    if (!iso) return '—'
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return '—'
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  }

  return (
    <>
      <CustomerPageShell
        wide
        eyebrow={focus === 'coupons' ? 'My coupons' : 'Account'}
        title={
          profile?.fullName
            ? focus === 'coupons'
              ? 'Your coupons'
              : `${profile.fullName.split(' ')[0]}'s account`
            : focus === 'coupons'
              ? 'Your coupons'
              : 'My account'
        }
        subtitle={
          profile
            ? 'Personal details, membership, partner offers and coupons — organised in one place.'
            : 'Sign in with OTP to open your Lo-ji account.'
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
          <div className="space-y-4">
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
              <CouponPassModal
                open
                onClose={() => setActivePass(null)}
                title={activePass.title}
                code={activePass.code}
                qrValue={activePass.qr}
                subtitle={activePass.subtitle}
                brochureNote={activePass.brochureNote}
                status={activePass.status}
                validUntil={activePass.validUntil}
              />
            ) : null}

            {/* Mobile identity — replaces desktop sidebar */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-[#0a0d10] p-4 text-white lg:hidden">
              <div className="flex items-center gap-3">
                <span className="grid size-12 place-items-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold">
                  {initials(profile.fullName, profile.mobile)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-display text-lg font-extrabold tracking-tight">
                    {profile.fullName || 'Customer'}
                  </p>
                  <p className="mt-0.5 text-sm text-white/60">+91 {profile.mobile}</p>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/10 pt-3">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                    Claims
                  </p>
                  <p className="mt-0.5 text-sm font-bold">
                    {activity?.totalClaims ?? coupons.length}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                    Used
                  </p>
                  <p className="mt-0.5 text-sm font-bold">
                    {activity?.totalRedemptions ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                    Plan
                  </p>
                  <p className="mt-0.5 truncate text-sm font-bold">
                    {activity?.membership?.plan || 'None'}
                  </p>
                </div>
              </div>
              {activity?.membership ? (
                <button
                  type="button"
                  onClick={() => setPanel('membership')}
                  className="mt-3 w-full rounded-xl bg-emerald-500/15 px-3 py-2.5 text-left text-xs font-bold text-emerald-300 ring-1 ring-emerald-400/30"
                >
                  Purchased · {activity.membership.plan} · till{' '}
                  {formatMemDate(activity.membership.expiryDate)}
                </button>
              ) : (
                <a
                  href="/membership"
                  className="mt-3 flex h-11 w-full items-center justify-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white"
                >
                  Get membership
                </a>
              )}
            </div>

            <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] lg:hidden [&::-webkit-scrollbar]:hidden">
              {(
                [
                  ['overview', 'Overview'],
                  ['details', 'Personal'],
                  ['membership', 'Membership'],
                  ['outlets', 'Offers'],
                  ['coupons', 'Coupons'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPanel(id)}
                  className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-bold transition ${
                    panel === id
                      ? 'bg-[var(--redeem-red)] text-white'
                      : 'bg-white text-slate-600 ring-1 ring-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="grid gap-5 lg:grid-cols-[280px_minmax(0,1fr)] lg:items-start xl:grid-cols-[300px_minmax(0,1fr)]">
              <aside className="hidden space-y-4 lg:block">
                <div className="sticky top-24 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,.04)]">
                  <div className="relative bg-[#0a0d10] px-5 pb-5 pt-6 text-white">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute -right-10 -top-10 size-36 rounded-full bg-[var(--redeem-red)]/25 blur-2xl"
                    />
                    <div className="relative flex items-center gap-3">
                      <span className="grid size-14 place-items-center rounded-2xl bg-[var(--redeem-red)] text-base font-bold shadow-[0_10px_24px_rgba(255,48,56,.35)]">
                        {initials(profile.fullName, profile.mobile)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-display text-lg font-extrabold tracking-tight">
                          {profile.fullName || 'Customer'}
                        </p>
                        <p className="mt-0.5 text-sm text-white/60">
                          +91 {profile.mobile}
                        </p>
                      </div>
                    </div>
                    <div className="relative mt-4 grid grid-cols-3 gap-2 border-t border-white/10 pt-4">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                          Claims
                        </p>
                        <p className="mt-0.5 text-sm font-bold">
                          {activity?.totalClaims ?? coupons.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                          Used
                        </p>
                        <p className="mt-0.5 text-sm font-bold">
                          {activity?.totalRedemptions ?? 0}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                          Plan
                        </p>
                        <p className="mt-0.5 truncate text-sm font-bold">
                          {activity?.membership?.plan || 'None'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <nav className="p-2">
                    {(
                      [
                        { id: 'overview' as const, label: 'Overview', icon: UserRound },
                        { id: 'details' as const, label: 'Personal details', icon: UserRound },
                        {
                          id: 'membership' as const,
                          label: 'Membership',
                          icon: ShieldCheck,
                        },
                        { id: 'outlets' as const, label: 'Partner offers', icon: Store },
                        { id: 'coupons' as const, label: 'My coupons', icon: Ticket },
                      ] as const
                    ).map(({ id, label, icon: Icon }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPanel(id)}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition ${
                          panel === id
                            ? 'bg-red-50 text-[var(--redeem-red)]'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'
                        }`}
                      >
                        <Icon className="size-4 shrink-0" />
                        {label}
                      </button>
                    ))}
                  </nav>
                </div>

                {activity?.membership ? (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Purchased membership
                    </p>
                    <p className="mt-1 font-display text-base font-extrabold text-slate-950">
                      {activity.membership.plan}
                    </p>
                    <p className="mt-1 text-xs text-emerald-900/80">
                      Active till {formatMemDate(activity.membership.expiryDate)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPanel('membership')}
                      className="mt-3 text-xs font-bold text-emerald-800 underline"
                    >
                      View full details
                    </button>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-slate-200 bg-white p-4">
                    <p className="text-sm font-bold text-slate-900">No membership yet</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Buy once to unlock partner brochure offers.
                    </p>
                    <a
                      href="/membership"
                      className="mt-3 inline-flex h-9 items-center rounded-lg bg-[var(--redeem-red)] px-3 text-xs font-bold text-white"
                    >
                      Get membership
                    </a>
                  </div>
                )}
              </aside>

              <div className="min-w-0 space-y-4">
                {(panel === 'overview' || panel === 'details') && (
                  <SurfaceCard>
                    <h2 className="font-display text-lg font-extrabold text-slate-950 sm:text-xl">
                      Personal details
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Name and email saved to your account. Mobile is fixed after OTP.
                    </p>

                    {panel === 'overview' ? (
                      <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl bg-[#fafafb] px-4 py-3 ring-1 ring-slate-100">
                          <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Full name
                          </dt>
                          <dd className="mt-1 text-sm font-bold text-slate-900">
                            {profile.fullName || '—'}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-[#fafafb] px-4 py-3 ring-1 ring-slate-100">
                          <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Mobile
                          </dt>
                          <dd className="mt-1 text-sm font-bold text-slate-900">
                            +91 {profile.mobile}
                          </dd>
                        </div>
                        <div className="rounded-xl bg-[#fafafb] px-4 py-3 ring-1 ring-slate-100 sm:col-span-2">
                          <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Email
                          </dt>
                          <dd className="mt-1 text-sm font-bold text-slate-900">
                            {profile.email || 'Not added'}
                          </dd>
                        </div>
                      </dl>
                    ) : null}

                    <form
                      onSubmit={saveProfile}
                      className={`space-y-3 sm:space-y-4 ${
                        panel === 'overview' ? 'mt-5 border-t border-slate-100 pt-5' : 'mt-5'
                      }`}
                      noValidate
                    >
                      {panel === 'overview' ? (
                        <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                          Edit details
                        </p>
                      ) : null}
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
                          className={`mt-1.5 h-12 w-full rounded-xl border bg-[#fafafb] px-4 text-base text-slate-950 outline-none transition focus:border-[var(--redeem-red)] focus:bg-white sm:text-sm ${
                            fieldErrors.fullName ? 'border-red-400' : 'border-slate-200'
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
                          className={`mt-1.5 h-12 w-full rounded-xl border bg-[#fafafb] px-4 text-base text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[var(--redeem-red)] focus:bg-white sm:text-sm ${
                            fieldErrors.email ? 'border-red-400' : 'border-slate-200'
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
                          className="mt-1.5 h-12 w-full rounded-xl border border-slate-100 bg-slate-50 px-4 text-base text-slate-500 sm:text-sm"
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

                {(panel === 'overview' || panel === 'membership') && (
                  <SurfaceCard>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <span className="grid size-10 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)]">
                          <CreditCard className="size-5" />
                        </span>
                        <div>
                          <h2 className="font-display text-lg font-extrabold text-slate-950 sm:text-xl">
                            Membership
                          </h2>
                          <p className="mt-1 text-sm text-slate-500">
                            Purchase status, validity and pricing.
                          </p>
                        </div>
                      </div>
                      {activity?.membership ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                          Purchased · {activity.membership.status}
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                          Not purchased
                        </span>
                      )}
                    </div>

                    {activity?.membership ? (
                      <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        <div className="rounded-xl bg-[#fafafb] px-4 py-3.5 ring-1 ring-slate-100">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Plan
                          </p>
                          <p className="mt-1 text-base font-bold text-slate-900">
                            {activity.membership.plan}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">Lo-ji yearly access</p>
                        </div>
                        <div className="rounded-xl bg-[#fafafb] px-4 py-3.5 ring-1 ring-slate-100">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            Validity
                          </p>
                          <p className="mt-1 text-sm font-bold text-slate-900">
                            {formatMemDate(activity.membership.startDate)}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            → {formatMemDate(activity.membership.expiryDate)}
                          </p>
                        </div>
                        {activity.membership.gst ? (
                          <div className="rounded-xl bg-[#fafafb] px-4 py-3.5 ring-1 ring-slate-100 sm:col-span-2">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              What you paid
                            </p>
                            <p className="mt-1 text-sm text-slate-700">
                              Base {formatInr(activity.membership.gst.basePrice)} + GST{' '}
                              {activity.membership.gst.gstPercent}% (
                              {formatInr(activity.membership.gst.gstAmount)}) ={' '}
                              <span className="font-bold text-slate-950">
                                {formatInr(activity.membership.gst.totalPayable)}
                              </span>
                            </p>
                          </div>
                        ) : null}
                        <div className="flex flex-wrap gap-2 sm:col-span-2">
                          <button
                            type="button"
                            onClick={() => setPanel('outlets')}
                            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-4 text-xs font-bold text-white"
                          >
                            Browse partner offers <ArrowRight className="size-3.5" />
                          </button>
                          <a
                            href="/membership?plan=yearly"
                            className="inline-flex h-10 items-center rounded-xl border border-slate-200 px-4 text-xs font-bold text-slate-700 hover:bg-slate-50"
                          >
                            Plan page
                          </a>
                        </div>
                      </div>
                    ) : (
                      <div className="mt-5 rounded-xl border border-dashed border-slate-200 bg-[#fafafb] px-4 py-6 text-center">
                        <p className="text-sm font-semibold text-slate-800">
                          You haven&apos;t purchased membership yet
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Buy once to claim brochure coupons at partner outlets.
                        </p>
                        <a
                          href="/membership"
                          className="mt-4 inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-4 text-xs font-bold text-white"
                        >
                          View plans <ArrowRight className="size-3.5" />
                        </a>
                      </div>
                    )}
                  </SurfaceCard>
                )}

                {(panel === 'overview' || panel === 'outlets') && (
                  <SurfaceCard>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-lg font-extrabold text-slate-950 sm:text-xl">
                          Partner outlets &amp; offers
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                          {hasMembership
                            ? `Included with ${activity?.membership?.plan ?? 'membership'} — claim, then show QR at the counter.`
                            : 'Browse offers. Membership required to claim QR & coupon code.'}
                        </p>
                      </div>
                      {!hasMembership ? (
                        <a
                          href="/membership"
                          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-4 text-xs font-bold text-white"
                        >
                          Get membership <ArrowRight className="size-3.5" />
                        </a>
                      ) : null}
                    </div>

                    {memberOutlets.length === 0 ? (
                      <p className="mt-5 rounded-xl border border-dashed border-slate-200 bg-[#fafafb] px-4 py-8 text-center text-sm text-slate-500">
                        {hasMembership
                          ? 'Partner outlets will appear once admin links ACTIVE stores to your plan.'
                          : 'No partner outlets listed yet.'}
                      </p>
                    ) : (
                      <>
                        <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                          <label className="relative flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                            <input
                              value={outletSearch}
                              onChange={(e) => setOutletSearch(e.target.value)}
                              placeholder="Search outlets or offers"
                              className="h-12 w-full rounded-xl border border-slate-200 bg-[#fafafb] pl-10 pr-3 text-base outline-none focus:border-[var(--redeem-red)] focus:bg-white sm:text-sm"
                            />
                          </label>
                          <select
                            value={outletCity}
                            onChange={(e) => setOutletCity(e.target.value)}
                            className="h-12 rounded-xl border border-slate-200 bg-white px-3 text-base font-medium text-slate-700 outline-none focus:border-[var(--redeem-red)] sm:text-sm"
                          >
                            <option value="">All locations</option>
                            {outletCities.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>
                        <ul className="mt-5 space-y-4">
                          {filteredMemberOutlets.map((o) => {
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
                                  <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)]">
                                    <MapPin className="size-4" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <p className="font-display text-base font-extrabold text-slate-950">
                                        {o.businessName}
                                      </p>
                                      {o.category?.name ? (
                                        <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--redeem-red)] ring-1 ring-red-100">
                                          {o.category.name}
                                        </span>
                                      ) : null}
                                      {o.codePrefix ? (
                                        <span className="rounded-full bg-slate-900/5 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-500">
                                          {o.codePrefix}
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
                                      <ul className="mt-4 space-y-2.5">
                                        {o.coupons!.map((c) => (
                                          <OfferRow
                                            key={c.id}
                                            coupon={c}
                                            hasMembership={hasMembership}
                                            claimingId={claimingId}
                                            onClaim={() =>
                                              void claimCoupon(c, o.businessName, o.id)
                                            }
                                            onShowQr={() =>
                                              showExistingPass(c, o.businessName, o.id)
                                            }
                                          />
                                        ))}
                                      </ul>
                                    ) : (
                                      <p className="mt-3 text-xs text-slate-400">
                                        No active coupons for this outlet yet.
                                      </p>
                                    )}
                                  </div>
                                </div>
                              </li>
                            )
                          })}
                        </ul>
                      </>
                    )}
                  </SurfaceCard>
                )}

                {(panel === 'overview' || panel === 'coupons') && (
                  <SurfaceCard>
                    <div className="flex items-center justify-between gap-3">
                      <h2 className="inline-flex items-center gap-2 font-display text-lg font-extrabold text-slate-950 sm:text-xl">
                        <Ticket className="size-5 text-[var(--redeem-red)]" />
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
                        No coupons yet. Claim a free welcome coupon or a membership offer.
                      </p>
                    ) : (
                      <ul className="mt-5 space-y-3">
                        {coupons.map((c) => {
                          const until = c.expiresAt
                            ? new Date(c.expiresAt).toLocaleDateString('en-IN', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })
                            : null
                          return (
                            <li
                              key={c.id}
                              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#fafafb] px-4 py-3.5"
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-slate-900">
                                  {c.coupon?.title || 'Coupon'}
                                </p>
                                {c.coupon?.outlet?.businessName ? (
                                  <p className="mt-0.5 text-xs text-slate-500">
                                    {c.coupon.outlet.businessName}
                                  </p>
                                ) : null}
                                <p className="mt-1 font-mono text-base font-black tracking-wide text-slate-950 sm:text-lg">
                                  {c.uniqueCustomerCouponCode}
                                </p>
                                {until ? (
                                  <p className="mt-0.5 text-[11px] text-slate-400">
                                    Valid until {until}
                                  </p>
                                ) : null}
                                {c.status === 'REDEEMED' ? (
                                  <p className="mt-1 text-[11px] text-slate-500">
                                    This use is done — claim another from Partner offers if uses remain.
                                  </p>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-2">
                                {c.status === 'ACTIVE' && c.qrToken ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActivePass({
                                        title: c.coupon?.title || 'Coupon',
                                        code: c.uniqueCustomerCouponCode,
                                        qr: buildRedeemQrPayload({
                                          qrToken: c.qrToken!,
                                          code: c.uniqueCustomerCouponCode,
                                          couponTitle: c.coupon?.title || 'Coupon',
                                          outletName: c.coupon?.outlet?.businessName,
                                          expiresAt: c.expiresAt,
                                        }),
                                        subtitle: c.coupon?.outlet?.businessName
                                          ? `${c.coupon.outlet.businessName} · show at counter`
                                          : 'Show at partner outlet',
                                        status: c.status,
                                        validUntil: c.expiresAt ?? null,
                                      })
                                    }
                                    className="inline-flex h-11 items-center rounded-lg border border-slate-200 px-4 text-xs font-bold uppercase tracking-wide text-slate-700 hover:bg-white"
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
                                  {c.status === 'REDEEMED' ? 'Used' : c.status}
                                </span>
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </SurfaceCard>
                )}
              </div>
            </div>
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

function OfferRow({
  coupon: c,
  hasMembership,
  claimingId,
  onClaim,
  onShowQr,
}: {
  coupon: MemberCoupon
  hasMembership: boolean
  claimingId: string | null
  onClaim: () => void
  onShowQr: () => void
}) {
  const activeClaim = c.claim?.status === 'ACTIVE'
  const used = c.used ?? 0
  const remaining = c.remaining
  const totalQuota = c.totalQuota
  const canClaimMore =
    remaining == null ? !activeClaim : remaining > 0 && !activeClaim
  const allUsed =
    typeof remaining === 'number' && remaining <= 0 && !activeClaim && used > 0
  const until = formatValidUntil(c.validUntil)
  const discount =
    c.couponType === 'PERCENTAGE'
      ? `${c.discountValue}% OFF`
      : c.couponType === 'BOGO'
        ? 'Buy 1 Get 1'
        : c.discountValue != null
          ? `₹${c.discountValue}`
          : null
  const usageLine =
    totalQuota != null
      ? `${used} of ${totalQuota} used${
          remaining != null && remaining > 0
            ? ` · ${remaining} left`
            : remaining === 0
              ? ' · all used'
              : ''
        }`
      : used > 0
        ? `${used} redeemed · unlimited left`
        : null

  return (
    <li className="rounded-xl border border-slate-200/80 bg-white px-3.5 py-3.5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">
            {c.title}
            {c.membershipRequired ? (
              <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-[var(--redeem-red)]">
                Members
              </span>
            ) : null}
          </p>
          {discount ? (
            <p className="mt-0.5 text-sm font-bold text-[var(--redeem-red)]">{discount}</p>
          ) : null}
          {usageLine ? (
            <p className="mt-1 text-xs font-semibold text-slate-700">{usageLine}</p>
          ) : c.brochureLabel ? (
            <p className="mt-1 text-xs font-semibold text-slate-700">{c.brochureLabel}</p>
          ) : null}
          {until ? (
            <p className="mt-0.5 text-[11px] text-slate-400">Valid till {until}</p>
          ) : null}
          {c.shortDescription ? (
            <p className="mt-1 text-xs text-slate-500">{c.shortDescription}</p>
          ) : null}
          {(c.ruleSummary?.length ?? 0) > 0 ? (
            <ul className="mt-1.5 space-y-0.5 text-[11px] leading-4 text-slate-400">
              {c.ruleSummary!.slice(0, 4).map((r) => (
                <li key={r}>• {r}</li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          {activeClaim ? (
            <button
              type="button"
              onClick={onShowQr}
              className="inline-flex h-11 items-center rounded-lg border border-slate-200 px-4 text-xs font-bold text-slate-800 hover:bg-slate-50"
            >
              Show QR
            </button>
          ) : null}
          {canClaimMore ? (
            !hasMembership && c.membershipRequired !== false ? (
              <a
                href="/membership"
                className="inline-flex h-11 items-center rounded-lg border border-[var(--redeem-red)]/30 bg-red-50 px-3 text-xs font-bold text-[var(--redeem-red)]"
              >
                Get membership
              </a>
            ) : (
              <button
                type="button"
                disabled={claimingId === c.id}
                onClick={onClaim}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg bg-[var(--redeem-red)] px-4 text-xs font-bold text-white disabled:opacity-60"
              >
                {claimingId === c.id ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : null}
                {used > 0 ? 'Claim again' : 'Claim'}
              </button>
            )
          ) : null}
          {allUsed ? (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-600">
              {used} redeemed
            </span>
          ) : null}
        </div>
      </div>
    </li>
  )
}
