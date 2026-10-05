'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  Clock3,
  CreditCard,
  Loader2,
  LogOut,
  MapPin,
  PenLine,
  Search,
  ShieldCheck,
  Store,
  Ticket,
  UserRound,
} from 'lucide-react'
import {
  AUTH_CHANGED_EVENT,
  CustomerNav,
  SiteFooter,
  notifyAuthChanged,
} from '@/components/redeem/chrome'
import { AuthModal } from '@/components/redeem/auth-modal'
import { CouponPassModal } from '@/components/redeem/coupon-pass'
import { api } from '@/lib/redeem'
import { buildRedeemQrPayload, parseOfferRules } from '@/lib/offer-rules'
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
              ? `${coupon.totalQuota} uses`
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
    if (
      coupon.claim?.status !== 'ACTIVE' ||
      !coupon.claim.uniqueCustomerCouponCode ||
      !coupon.claim.qrToken
    ) {
      return
    }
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
      status: 'ACTIVE',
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
  const memberOutlets = (
    activity?.outlets ?? activity?.membership?.outlets ?? []
  ).map((o) => ({
    ...o,
    coupons: (o.coupons ?? []).filter(
      (c) => !c.isWelcomeCoupon && c.membershipRequired !== false,
    ),
  }))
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
      <CustomerNav
        onLogin={() => setAuthOpen(true)}
        onSignup={() => setAuthOpen(true)}
      />
      <main className="min-h-screen overflow-x-hidden bg-[#f6f7f9] pt-[4.25rem] pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:pt-16 sm:pb-[calc(8rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto w-full max-w-lg px-3 sm:px-3.5">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
              Loading…
            </div>
          ) : !profile ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <p className="font-display text-xl font-extrabold text-slate-950">
                Sign in
              </p>
              <p className="mt-1 text-sm text-slate-500">
                OTP login to see your account.
              </p>
              <button
                type="button"
                onClick={() => setAuthOpen(true)}
                className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white"
              >
                Continue with OTP
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {(flash || error) && (
                <p
                  className={`rounded-xl px-4 py-3 text-sm ${
                    flash
                      ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border border-red-200 bg-red-50 text-red-700'
                  }`}
                >
                  {flash || error}
                </p>
              )}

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

          {panel !== 'overview' ? (
            <button
              type="button"
              onClick={() => setPanel('overview')}
              className="inline-flex items-center gap-1 text-[13px] font-bold text-[var(--redeem-red)] transition hover:text-[#ff4580]"
            >
              <ChevronLeft className="size-4 shrink-0" strokeWidth={2.75} />
              Back to home
            </button>
          ) : null}

          <div className="relative overflow-hidden rounded-[1.25rem] bg-[#0a0d10] p-3.5 text-white shadow-[0_14px_36px_rgba(15,23,42,.18)] sm:rounded-[1.4rem] sm:p-4">
            <div
              aria-hidden
              className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.38),transparent_68%)]"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute -bottom-12 -left-8 h-32 w-32 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.08),transparent_70%)]"
            />
            <div className="relative flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-2xl bg-[var(--redeem-red)] text-[13px] font-bold shadow-[0_8px_20px_rgba(255,48,56,.35)] sm:size-12 sm:text-sm">
                {initials(profile.fullName, profile.mobile)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-[1.05rem] font-extrabold tracking-tight sm:text-lg">
                  {profile.fullName || 'Customer'}
                </p>
                <p className="mt-0.5 text-[12px] text-white/55 sm:text-sm">
                  +91 {profile.mobile}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-1 text-[9px] font-bold uppercase tracking-wider ring-1 sm:text-[10px] ${
                  hasMembership
                    ? 'bg-emerald-400/15 text-emerald-300 ring-emerald-400/30'
                    : 'bg-white/10 text-white/70 ring-white/15'
                }`}
              >
                {hasMembership ? 'Member' : 'Guest'}
              </span>
            </div>
            <div className="relative mt-3 grid grid-cols-3 gap-1.5 border-t border-white/10 pt-3 sm:gap-2">
              {[
                {
                  label: 'Claims',
                  value: String(activity?.totalClaims ?? coupons.length),
                },
                {
                  label: 'Used',
                  value: String(activity?.totalRedemptions ?? 0),
                },
                {
                  label: 'Plan',
                  value: activity?.membership?.plan || 'None',
                },
              ].map((s) => (
                <div
                  key={s.label}
                  className="rounded-xl bg-white/5 px-2 py-2 ring-1 ring-white/10 sm:px-2.5"
                >
                  <p className="text-[8px] font-bold uppercase tracking-wider text-white/40 sm:text-[9px]">
                    {s.label}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] font-bold sm:text-sm">
                    {s.value}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="sticky top-16 z-20 -mx-0.5 rounded-2xl border border-slate-200/80 bg-white/95 p-1 shadow-[0_6px_18px_rgba(15,23,42,.06)] backdrop-blur">
            <div className="flex gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(
                [
                  ['overview', 'Home', UserRound],
                  ['outlets', 'Offers', Store],
                  ['coupons', 'Coupons', Ticket],
                  ['membership', 'Plan', ShieldCheck],
                  ['details', 'Edit', PenLine],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setPanel(id)}
                  className={`flex min-h-9 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-1.5 text-[10px] font-bold transition sm:min-h-10 sm:flex-row sm:gap-1.5 sm:px-2.5 sm:text-[12px] ${
                    panel === id
                      ? 'bg-[var(--redeem-red)] text-white shadow-[0_6px_14px_rgba(255,48,56,.28)]'
                      : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
                  }`}
                >
                  <Icon className="size-3.5 shrink-0 sm:size-3.5" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          </div>

            <div className="space-y-3">
              {panel === 'overview' && (
                <div className="space-y-3">
                  <div className="overflow-hidden rounded-[1.15rem] border border-slate-200/90 bg-white shadow-[0_6px_18px_rgba(15,23,42,.04)]">
                    <div className="border-b border-slate-100 px-3.5 py-2.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                        Quick actions
                      </p>
                    </div>
                    <div className="divide-y divide-slate-100">
                      {(
                        [
                          {
                            id: 'outlets' as const,
                            label: 'Partner offers',
                            sub: `${memberOutlets.length} outlets · browse & claim`,
                            icon: Store,
                          },
                          {
                            id: 'coupons' as const,
                            label: 'My coupons',
                            sub:
                              coupons.length > 0
                                ? `${coupons.length} QR code${coupons.length === 1 ? '' : 's'}`
                                : 'Claimed codes live here',
                            icon: Ticket,
                          },
                          {
                            id: 'membership' as const,
                            label: 'Membership',
                            sub: hasMembership
                              ? `${activity?.membership?.plan || 'Active'} · till ${formatMemDate(activity?.membership?.expiryDate)}`
                              : 'Unlock all partner deals',
                            icon: ShieldCheck,
                          },
                          {
                            id: 'details' as const,
                            label: 'Edit profile',
                            sub: 'Name & email',
                            icon: UserRound,
                          },
                        ] as const
                      ).map(({ id, label, sub, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPanel(id)}
                          className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-slate-50 active:bg-slate-50"
                        >
                          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--redeem-red)]/10 text-[var(--redeem-red)]">
                            <Icon className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[13px] font-bold text-slate-950">
                              {label}
                            </span>
                            <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                              {sub}
                            </span>
                          </span>
                          <ArrowRight className="size-3.5 shrink-0 text-[var(--redeem-red)]" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {activity?.membership ? (
                    <button
                      type="button"
                      onClick={() => setPanel('membership')}
                      className="w-full overflow-hidden rounded-[1.15rem] border border-emerald-200/80 bg-gradient-to-br from-[#0a0d10] to-[#141a22] p-3.5 text-left text-white"
                    >
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                        Active membership
                      </p>
                      <p className="mt-1 font-display text-[15px] font-extrabold">
                        {activity.membership.plan}
                      </p>
                      <p className="mt-0.5 text-[11px] text-white/55">
                        Valid till {formatMemDate(activity.membership.expiryDate)}
                      </p>
                    </button>
                  ) : (
                    <a
                      href="/membership"
                      className="relative flex items-center justify-between overflow-hidden rounded-[1.15rem] bg-[#0a0d10] px-3.5 py-3.5 text-white"
                    >
                      <div
                        aria-hidden
                        className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.35),transparent_68%)]"
                      />
                      <div className="relative">
                        <p className="text-[13px] font-bold">Get membership</p>
                        <p className="mt-0.5 text-[11px] text-white/55">
                          Unlock partner offers
                        </p>
                      </div>
                      <span className="relative inline-flex items-center gap-0.5 text-[12px] font-bold text-[var(--redeem-red)]">
                        View plans
                        <ArrowRight className="size-3.5" />
                      </span>
                    </a>
                  )}

                  {coupons.filter((c) => c.status === 'ACTIVE').length > 0 ? (
                    <div className="rounded-[1.15rem] border border-slate-200/90 bg-white p-3.5 shadow-[0_6px_18px_rgba(15,23,42,.04)]">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                          Ready to redeem
                        </p>
                        <button
                          type="button"
                          onClick={() => setPanel('coupons')}
                          className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--redeem-red)]"
                        >
                          See all
                          <ArrowRight className="size-3" />
                        </button>
                      </div>
                      <ul className="mt-2.5 space-y-2">
                        {coupons
                          .filter((c) => c.status === 'ACTIVE')
                          .slice(0, 2)
                          .map((c) => (
                            <li
                              key={c.id}
                              className="flex items-center justify-between gap-2 rounded-xl bg-[#fafafb] px-3 py-2.5 ring-1 ring-slate-100"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-[12px] font-bold text-slate-900">
                                  {c.coupon?.title || 'Coupon'}
                                </p>
                                <p className="mt-0.5 truncate font-mono text-[11px] font-semibold text-slate-500">
                                  {c.uniqueCustomerCouponCode}
                                </p>
                              </div>
                              {c.qrToken ? (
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
                                        outletName:
                                          c.coupon?.outlet?.businessName,
                                        expiresAt: c.expiresAt,
                                      }),
                                      subtitle: c.coupon?.outlet?.businessName
                                        ? `${c.coupon.outlet.businessName} · show at counter`
                                        : 'Show at partner outlet',
                                      status: c.status,
                                      validUntil: c.expiresAt ?? null,
                                    })
                                  }
                                  className="shrink-0 rounded-lg bg-[#0a0d10] px-2.5 py-1.5 text-[10px] font-bold text-white"
                                >
                                  Show QR
                                </button>
                              ) : null}
                            </li>
                          ))}
                      </ul>
                    </div>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => void logout()}
                    className="inline-flex w-full items-center justify-center gap-1.5 py-2 text-[12px] font-bold text-slate-400 transition hover:text-[var(--redeem-red)]"
                  >
                    <LogOut className="size-3.5" />
                    Log out
                  </button>
                </div>
              )}

              {(panel === 'details') && (
                <div className="rounded-[1.15rem] border border-slate-200/90 bg-white p-3.5 shadow-[0_6px_18px_rgba(15,23,42,.04)] sm:p-4">
                  <h2 className="font-display text-[1.05rem] font-extrabold text-slate-950">
                    Edit profile
                  </h2>

                  <form
                    onSubmit={saveProfile}
                    className="mt-4 space-y-3"
                    noValidate
                  >
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Full name
                      </span>
                      <input
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value)
                          setFieldErrors((f) => ({ ...f, fullName: undefined }))
                        }}
                        className={`mt-1.5 h-11 w-full rounded-xl border bg-[#fafafb] px-3.5 text-[13px] text-slate-950 outline-none transition focus:border-[var(--redeem-red)] focus:bg-white sm:h-12 sm:text-sm ${
                          fieldErrors.fullName ? 'border-red-400' : 'border-slate-200'
                        }`}
                      />
                      <FieldHint message={fieldErrors.fullName} />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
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
                        className={`mt-1.5 h-11 w-full rounded-xl border bg-[#fafafb] px-3.5 text-[13px] text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[var(--redeem-red)] focus:bg-white sm:h-12 sm:text-sm ${
                          fieldErrors.email ? 'border-red-400' : 'border-slate-200'
                        }`}
                      />
                      <FieldHint message={fieldErrors.email} />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Mobile
                      </span>
                      <input
                        value={`+91 ${profile.mobile}`}
                        disabled
                        className="mt-1.5 h-11 w-full rounded-xl border border-slate-100 bg-slate-50 px-3.5 text-[13px] text-slate-500 sm:h-12 sm:text-sm"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={saving}
                      className="flex h-10 w-full items-center justify-center rounded-xl bg-[var(--redeem-red)] text-[12px] font-bold text-white disabled:opacity-60 sm:h-11 sm:text-sm"
                    >
                      {saving ? 'Saving…' : 'Save changes'}
                    </button>
                  </form>
                </div>
              )}

              {(panel === 'membership') && (
                <div className="rounded-[1.15rem] border border-slate-200/90 bg-white p-3.5 shadow-[0_6px_18px_rgba(15,23,42,.04)] sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <span className="grid size-9 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)]">
                        <CreditCard className="size-4" />
                      </span>
                      <div>
                        <h2 className="font-display text-[1.05rem] font-extrabold text-slate-950">
                          Membership
                        </h2>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Your Lo-ji annual access
                        </p>
                      </div>
                    </div>
                    {activity?.membership ? (
                      <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                        {activity.membership.status}
                      </span>
                    ) : (
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                        Not purchased
                      </span>
                    )}
                  </div>

                  {activity?.membership ? (
                    <div className="relative mt-4 overflow-hidden rounded-[1.15rem] bg-[#0a0d10] p-3.5 text-white">
                      <div
                        aria-hidden
                        className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.3),transparent_68%)]"
                      />
                      <p className="relative text-[10px] font-bold uppercase tracking-wider text-[#ff8a95]">
                        Active member
                      </p>
                      <p className="relative mt-1 font-display text-[1.05rem] font-extrabold">
                        {activity.membership.plan}
                      </p>
                      <div className="relative mt-3 grid grid-cols-2 gap-1.5 text-[11px]">
                        <div className="rounded-xl bg-white/8 px-2.5 py-2 ring-1 ring-white/10">
                          <p className="text-white/45">From</p>
                          <p className="mt-0.5 font-bold">
                            {formatMemDate(activity.membership.startDate)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-white/8 px-2.5 py-2 ring-1 ring-white/10">
                          <p className="text-white/45">Till</p>
                          <p className="mt-0.5 font-bold">
                            {formatMemDate(activity.membership.expiryDate)}
                          </p>
                        </div>
                      </div>
                      {activity.membership.gst ? (
                        <p className="relative mt-2.5 text-[11px] text-white/55">
                          Paid{' '}
                          <span className="font-bold text-white">
                            {formatInr(activity.membership.gst.totalPayable)}
                          </span>{' '}
                          (incl. GST)
                        </p>
                      ) : null}
                      <div className="relative mt-3.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setPanel('outlets')}
                          className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-3 text-[11px] font-bold text-white sm:flex-none sm:h-10 sm:text-xs"
                        >
                          Browse offers <ArrowRight className="size-3.5" />
                        </button>
                        <a
                          href="/membership?plan=yearly"
                          className="inline-flex h-9 items-center rounded-xl border border-white/15 bg-white/5 px-3 text-[11px] font-bold text-white sm:h-10 sm:text-xs"
                        >
                          Membership page
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-[1.15rem] border border-dashed border-slate-200 bg-[#fafafb] px-4 py-6 text-center">
                      <p className="text-[13px] font-semibold text-slate-800">
                        No membership yet
                      </p>
                      <p className="mt-1 text-[11px] text-slate-500">
                        Buy once to claim offers at partner outlets.
                      </p>
                      <a
                        href="/membership"
                        className="mt-3.5 inline-flex items-center gap-1 text-[12px] font-bold text-[var(--redeem-red)]"
                      >
                        View plans
                        <ArrowRight className="size-3.5" />
                      </a>
                    </div>
                  )}
                </div>
              )}

              {(panel === 'outlets') && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="font-display text-[1.05rem] font-extrabold text-slate-950">
                        Partner offers
                      </h2>
                      <p className="mt-0.5 text-[12px] text-slate-500">
                        {hasMembership
                          ? 'Claim → show QR at the outlet'
                          : 'Browse deals · membership to claim'}
                      </p>
                    </div>
                    {!hasMembership ? (
                      <a
                        href="/membership"
                        className="inline-flex items-center gap-0.5 text-[12px] font-bold text-[var(--redeem-red)]"
                      >
                        Get membership
                        <ArrowRight className="size-3.5" />
                      </a>
                    ) : null}
                  </div>

                  {memberOutlets.length === 0 ? (
                    <p className="rounded-[1.15rem] border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-[13px] text-slate-500">
                      {hasMembership
                        ? 'Partner outlets will appear once admin links ACTIVE stores to your plan.'
                        : 'No partner outlets listed yet.'}
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                        <label className="relative flex-1">
                          <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                          <input
                            value={outletSearch}
                            onChange={(e) => setOutletSearch(e.target.value)}
                            placeholder="Search outlets or offers"
                            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-3 text-[13px] outline-none focus:border-[var(--redeem-red)] sm:h-11 sm:text-sm"
                          />
                        </label>
                        <select
                          value={outletCity}
                          onChange={(e) => setOutletCity(e.target.value)}
                          className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-[13px] font-medium text-slate-700 outline-none focus:border-[var(--redeem-red)] sm:h-11 sm:text-sm"
                        >
                          <option value="">All locations</option>
                          {outletCities.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <ul className="space-y-3">
                        {filteredMemberOutlets.map((o) => {
                          const hours = formatHours(o.openingInfo)
                          const location = [o.address, o.city, o.state, o.pincode]
                            .filter(Boolean)
                            .join(', ')
                          const offerCount = o.coupons?.length ?? 0
                          return (
                            <li
                              key={o.id}
                              className="overflow-hidden rounded-[1.15rem] border border-slate-200/90 bg-white shadow-[0_6px_18px_rgba(15,23,42,.04)]"
                            >
                              <div className="relative bg-[#0a0d10] px-3.5 py-3 text-white">
                                <div
                                  aria-hidden
                                  className="pointer-events-none absolute -right-8 -top-10 h-28 w-28 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.32),transparent_68%)]"
                                />
                                <div className="relative flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      {o.category?.name ? (
                                        <span className="rounded-full bg-[var(--redeem-red)] px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white">
                                          {o.category.name}
                                        </span>
                                      ) : null}
                                      {o.codePrefix ? (
                                        <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono text-[8px] font-bold text-white/70">
                                          {o.codePrefix}
                                        </span>
                                      ) : null}
                                    </div>
                                    <p className="mt-1.5 font-display text-[14px] font-extrabold leading-snug tracking-tight">
                                      {o.businessName}
                                    </p>
                                  </div>
                                  <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold text-white/80 ring-1 ring-white/15">
                                    {offerCount} offer{offerCount === 1 ? '' : 's'}
                                  </span>
                                </div>
                                {location ? (
                                  <p className="relative mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-white/60">
                                    <MapPin className="mt-0.5 size-3 shrink-0 text-[var(--redeem-red)]" />
                                    <span className="line-clamp-2">{location}</span>
                                  </p>
                                ) : null}
                                {hours ? (
                                  <p className="relative mt-1 flex items-center gap-1.5 text-[11px] text-white/60">
                                    <Clock3 className="size-3 shrink-0 text-[var(--redeem-red)]" />
                                    <span className="truncate">{hours}</span>
                                  </p>
                                ) : null}
                              </div>

                              <div className="space-y-2 p-2.5 sm:p-3">
                                {(o.coupons?.length ?? 0) > 0 ? (
                                  o.coupons!.map((c) => (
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
                                  ))
                                ) : (
                                  <p className="px-1 py-3 text-center text-[12px] text-slate-400">
                                    No active coupons for this outlet yet.
                                  </p>
                                )}
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    </>
                  )}
                </div>
              )}

              {(panel === 'coupons') && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-[1.05rem] font-extrabold text-slate-950">
                        My coupons
                      </h2>
                      <p className="mt-0.5 text-[12px] text-slate-500">
                        Show QR at the billing counter
                      </p>
                    </div>
                    <a
                      href="/claim"
                      className="inline-flex items-center gap-0.5 text-[12px] font-bold text-[var(--redeem-red)]"
                    >
                      Claim free
                      <ArrowRight className="size-3.5" />
                    </a>
                  </div>
                  {coupons.length === 0 ? (
                    <p className="rounded-[1.15rem] border border-dashed border-slate-200 bg-white px-4 py-8 text-center text-[13px] text-slate-500">
                      No coupons yet. Claim a free welcome coupon or a membership offer.
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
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
                            className="overflow-hidden rounded-[1.15rem] border border-slate-200/90 bg-white shadow-[0_6px_18px_rgba(15,23,42,.04)]"
                          >
                            <div className="flex">
                              <div className="w-1.5 shrink-0 bg-[var(--redeem-red)]" />
                              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2.5 px-3 py-3 sm:px-3.5">
                                <div className="min-w-0">
                                  <p className="truncate text-[13px] font-bold text-slate-900">
                                    {c.coupon?.title || 'Coupon'}
                                  </p>
                                  {c.coupon?.outlet?.businessName ? (
                                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                      {c.coupon.outlet.businessName}
                                    </p>
                                  ) : null}
                                  <p className="mt-1.5 font-mono text-[13px] font-black tracking-wide text-slate-950">
                                    {c.uniqueCustomerCouponCode}
                                  </p>
                                  {until ? (
                                    <p className="mt-0.5 text-[10px] text-slate-400">
                                      Valid until {until}
                                    </p>
                                  ) : null}
                                </div>
                                <div className="flex shrink-0 flex-col items-end gap-1.5">
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide ${
                                      c.status === 'ACTIVE'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : c.status === 'REDEEMED'
                                          ? 'bg-slate-100 text-slate-600'
                                          : 'bg-amber-50 text-amber-800'
                                    }`}
                                  >
                                    {c.status === 'REDEEMED' ? 'Used' : c.status}
                                  </span>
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
                                            couponTitle:
                                              c.coupon?.title || 'Coupon',
                                            outletName:
                                              c.coupon?.outlet?.businessName,
                                            expiresAt: c.expiresAt,
                                          }),
                                          subtitle: c.coupon?.outlet
                                            ?.businessName
                                            ? `${c.coupon.outlet.businessName} · show at counter`
                                            : 'Show at partner outlet',
                                          status: c.status,
                                          validUntil: c.expiresAt ?? null,
                                        })
                                      }
                                      className="inline-flex h-9 items-center rounded-lg bg-[#0a0d10] px-3 text-[11px] font-bold text-white"
                                    >
                                      Show QR
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </div>
              )}
            </div>
            </div>
          )}
        </div>
      </main>
      <SiteFooter />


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
  // One unused QR at a time: Show QR while ACTIVE; after redeem, Claim Again.
  const canClaimMore =
    !activeClaim && (remaining == null || remaining > 0)
  const allUsed = !activeClaim && !canClaimMore && used > 0
  const until = formatValidUntil(c.validUntil)
  const rules = parseOfferRules(c.offerRules)
  const discount =
    c.couponType === 'PERCENTAGE' ||
    rules.discountPercent != null ||
    rules.uiOfferType === 'percentage' ||
    (/party|birthday|anniversary|kitty/i.test(c.title || '') &&
      Number(c.discountValue) > 0 &&
      Number(c.discountValue) <= 100)
      ? `${rules.discountPercent ?? c.discountValue}% OFF`
      : c.couponType === 'BOGO'
        ? 'Buy 1 Get 1'
        : c.couponType === 'COMPLIMENTARY_VALUE'
          ? `₹${c.discountValue} free`
          : c.couponType === 'CUSTOM' || c.couponType === 'PACKAGE'
            ? c.discountValue != null
              ? `₹${c.discountValue}`
              : null
            : c.discountValue != null
              ? `₹${c.discountValue}`
              : null
  const usageLine =
    c.brochureLabel ||
    (totalQuota != null
      ? activeClaim
        ? `${used}/${totalQuota} used · ready to show`
        : remaining != null && remaining > 0
          ? `${used}/${totalQuota} used · ${remaining} left`
          : used > 0
            ? `${used}/${totalQuota} used · all used`
            : `${totalQuota} uses`
      : used > 0
        ? `${used} redeemed`
        : 'Member offer')

  return (
    <div className="rounded-xl border border-slate-200 bg-[#fafafb] p-2.5 ring-1 ring-slate-100 sm:p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {discount ? (
              <p className="font-display text-[15px] font-black tracking-tight text-[var(--redeem-red)]">
                {discount}
              </p>
            ) : null}
            {c.membershipRequired ? (
              <span className="rounded bg-red-50 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--redeem-red)]">
                Members
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 text-[12px] font-semibold leading-snug text-slate-900">
            {c.title}
          </p>
          <p className="mt-1 text-[10px] font-semibold text-slate-500">
            {usageLine}
            {until ? ` · till ${until}` : ''}
          </p>
          {(c.ruleSummary?.length ?? 0) > 0 ? (
            <ul className="mt-1.5 space-y-0.5">
              {c.ruleSummary!.slice(0, 3).map((r) => (
                <li
                  key={r}
                  className="flex items-start gap-1.5 text-[10px] leading-snug text-slate-500"
                >
                  <Check
                    className="mt-0.5 size-2.5 shrink-0 text-[var(--redeem-red)]"
                    strokeWidth={3}
                  />
                  {r}
                </li>
              ))}
            </ul>
          ) : c.shortDescription ? (
            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-slate-500">
              {c.shortDescription}
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-stretch gap-1.5">
          {activeClaim ? (
            <button
              type="button"
              onClick={onShowQr}
              className="inline-flex h-9 items-center justify-center rounded-lg bg-[#0a0d10] px-2.5 text-[10px] font-bold text-white"
            >
              Show QR
            </button>
          ) : null}
          {canClaimMore ? (
            !hasMembership && c.membershipRequired !== false ? (
              <a
                href="/membership"
                className="inline-flex h-9 items-center justify-center gap-0.5 px-1 text-[11px] font-bold text-[var(--redeem-red)]"
              >
                Get plan
                <ArrowRight className="size-3" />
              </a>
            ) : (
              <button
                type="button"
                disabled={claimingId === c.id}
                onClick={onClaim}
                className="inline-flex h-9 items-center justify-center gap-1 rounded-lg bg-[var(--redeem-red)] px-2.5 text-[10px] font-bold text-white disabled:opacity-60"
              >
                {claimingId === c.id ? (
                  <Loader2 className="size-3 animate-spin" />
                ) : null}
                {used > 0 ? 'Claim Again' : 'Claim'}
              </button>
            )
          ) : null}
          {allUsed ? (
            <span className="rounded-full bg-slate-100 px-2 py-1 text-center text-[9px] font-bold uppercase tracking-wide text-slate-600">
              Used
            </span>
          ) : null}
        </div>
      </div>
    </div>
  )
}
