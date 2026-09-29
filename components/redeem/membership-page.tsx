'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowRight,
  Check,
  Clock3,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Ticket,
  X,
} from 'lucide-react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { AuthModal } from '@/components/redeem/auth-modal'
import { CustomerNav, SiteFooter } from '@/components/redeem/chrome'
import { CouponPassModal } from '@/components/redeem/coupon-pass'
import { buildRedeemQrPayload } from '@/lib/offer-rules'
import {
  api,
  MEMBERSHIP_PLANS,
  PLAN_OUTLET_META,
  type MembershipPlanKey,
} from '@/lib/redeem'

gsap.registerPlugin(useGSAP)

type Plan = {
  id: string
  name: string
  price: string | number
  currency?: string
  durationValue?: number
  durationUnit?: string
  slug?: string
  tag?: string
  period?: string
  points?: string[]
  benefitItems?: { title: string }[]
  description?: string | null
  discountPercentage?: string | number | null
  planKey?: MembershipPlanKey
  outlets?: PartnerOutlet[]
  benefits?: unknown
  basePrice?: number | null
  gstPercent?: number | null
  gstAmount?: number | null
  totalPayable?: number | null
}

type OpeningInfo = {
  days?: string
  open?: string
  close?: string
  note?: string
}

type OutletCoupon = {
  id: string
  title: string
  discountValue?: string | number
  couponType?: string
  validFrom?: string
  validUntil?: string
  membershipRequired?: boolean
  shortDescription?: string | null
  description?: string | null
  brochurePack?: string
  brochureCount?: number | null
  perUserLimit?: number
  usageLimit?: number | null
  termsConditions?: string | null
  redemptionRules?: string | null
  notes?: string | null
  offerRules?: unknown
  ruleSummary?: string[]
}

type PartnerOutlet = {
  id: string
  matchKey?: string
  businessName: string
  address?: string | null
  city?: string | null
  state?: string | null
  pincode?: string | null
  openingInfo?: OpeningInfo | null
  category?: { name: string } | null
  brand?: { name: string } | null
  coupons?: OutletCoupon[]
}

type OrderPayload = {
  paymentId: string
  membershipId: string
  razorpayOrderId: string
  amount: string | number
  currency: string
  keyId: string
  plan: { id: string; name: string; price: string | number }
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void }
  }
}

function loadRazorpay(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true)
      return
    }
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve(true)
    script.onerror = () => resolve(false)
    document.body.appendChild(script)
  })
}

function formatPrice(price: string | number) {
  if (typeof price === 'string' && price.includes('₹')) return price
  const n = Number(price)
  if (!Number.isFinite(n)) return String(price)
  return `₹${n % 1 === 0 ? n.toFixed(0) : n.toFixed(2)}`
}

function formatMemDate(iso?: string | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function detectPlanKey(p: Plan): MembershipPlanKey {
  return 'yearly'
}

function periodLabel(plan: Plan) {
  if (plan.period) return plan.period
  return '/ year'
}

function enrichPlan(p: Plan): Plan {
  const planKey = detectPlanKey(p)
  const meta = MEMBERSHIP_PLANS.find((m) => m.key === planKey)
  const fromBenefits = p.benefitItems?.map((b) => b.title).filter(Boolean)
  const benefits =
    p.benefits && typeof p.benefits === 'object'
      ? (p.benefits as Record<string, unknown>)
      : null
  const num = (v: unknown) => {
    const n = Number(v)
    return Number.isFinite(n) ? n : null
  }
  const gstPoints =
    benefits?.basePrice != null
      ? [
          `₹${benefits.basePrice} + ${benefits.gstPercent ?? 18}% GST`,
          `Total payable ₹${benefits.totalPayable ?? p.price}`,
          'Valid for 1 full year from activation',
          'Partner outlets + outlet-wise coupons included',
        ]
      : null
  return {
    ...p,
    planKey,
    name: p.name.replace(/REDEEM/gi, 'Lo-ji'),
    tag: meta?.tag ?? '1 year access',
    period: periodLabel(p),
    points:
      fromBenefits && fromBenefits.length > 0
        ? fromBenefits
        : gstPoints ?? (meta ? [...meta.points] : ['Member benefits at partner outlets']),
    outlets: p.outlets,
    benefits: p.benefits,
    basePrice: (p as Plan).basePrice ?? num(benefits?.basePrice),
    gstPercent: (p as Plan).gstPercent ?? num(benefits?.gstPercent),
    gstAmount: (p as Plan).gstAmount ?? num(benefits?.gstAmount),
    totalPayable:
      (p as Plan).totalPayable ??
      num(benefits?.totalPayable) ??
      Number(p.price),
  }
}

const FALLBACK_OUTLETS: PartnerOutlet[] = [
  {
    id: 'demo-1',
    matchKey: 'zest-kitchen',
    businessName: 'Zest Kitchen',
    address: '12 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    pincode: '560001',
    category: { name: 'Food & Dining' },
    openingInfo: {
      days: 'Mon–Sun',
      open: '10:00 AM',
      close: '11:00 PM',
      note: 'Last coupon redemption 30 mins before closing',
    },
    coupons: [
      { id: 'c1', title: 'Flat 20% OFF', membershipRequired: false },
      { id: 'c2', title: 'Member Extra 10% OFF', membershipRequired: true },
    ],
  },
  {
    id: 'demo-2',
    matchKey: 'urban-thread',
    businessName: 'Urban Thread Boutique',
    address: '45 Linking Road, Bandra West',
    city: 'Mumbai',
    state: 'Maharashtra',
    pincode: '400050',
    category: { name: 'Fashion' },
    openingInfo: {
      days: 'Tue–Sun',
      open: '11:00 AM',
      close: '9:00 PM',
      note: 'Closed on Mondays',
    },
    coupons: [{ id: 'c3', title: 'Flat 50% OFF Fashion', membershipRequired: true }],
  },
  {
    id: 'demo-3',
    matchKey: 'glow-studio',
    businessName: 'Glow Studio Salon',
    address: '8 Sector 18 Market',
    city: 'Noida',
    state: 'Uttar Pradesh',
    pincode: '201301',
    category: { name: 'Beauty' },
    openingInfo: {
      days: 'Mon–Sat',
      open: '10:30 AM',
      close: '8:30 PM',
      note: 'Appointments preferred for member offers',
    },
    coupons: [{ id: 'c4', title: 'Member Spa Package', membershipRequired: true }],
  },
]

function outletMatchesKey(o: PartnerOutlet, key: string) {
  if (o.matchKey === key) return true
  const meta = PLAN_OUTLET_META[key]
  if (!meta) return false
  const first = meta.name.toLowerCase().split(' ')[0]!
  return o.businessName.toLowerCase().includes(first)
}

function formatHours(info?: OpeningInfo | null) {
  if (!info) return 'Timings shared at outlet'
  const days = info.days ?? 'Daily'
  if (info.open && info.close) return `${days} · ${info.open} – ${info.close}`
  return days
}

function formatValidUntil(iso?: string) {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

const FALLBACK: Plan[] = MEMBERSHIP_PLANS.map((p) => ({
  id: `fallback-${p.key}`,
  name: p.name,
  price: p.price,
  period: p.period,
  tag: p.tag,
  points: [...p.points],
  planKey: p.key,
  slug: p.slug,
}))

function parsePlanKey(raw: string | null): MembershipPlanKey | null {
  if (!raw) return null
  if (raw === 'yearly' || raw === 'lo-ji-yearly' || raw === 'redeem-plus-yearly')
    return 'yearly'
  if (raw === 'monthly' || raw === 'redeem-plus-monthly') return 'yearly'
  return 'yearly'
}

export function MembershipPage() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const selectedKey = parsePlanKey(
    searchParams.get('plan') ??
      (typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('plan')
        : null),
  )

  const [plans, setPlans] = useState<Plan[]>(FALLBACK)
  const [plansFromApi, setPlansFromApi] = useState(false)
  const [outlets, setOutlets] = useState<PartnerOutlet[]>(FALLBACK_OUTLETS)
  const [outletsFromApi, setOutletsFromApi] = useState(false)
  const [loading, setLoading] = useState(true)
  const [buyingId, setBuyingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [authOpen, setAuthOpen] = useState(false)
  const [pendingPlanId, setPendingPlanId] = useState<string | null>(null)
  const [outletQuery, setOutletQuery] = useState('')
  const [hasMembership, setHasMembership] = useState(false)
  const [myMembership, setMyMembership] = useState<{
    status: string
    plan: string
    planId?: string
    startDate?: string
    expiryDate?: string
  } | null>(null)
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [activePass, setActivePass] = useState<{
    title: string
    code: string
    qr: string
    subtitle?: string
    brochureNote?: string
    status?: string
    validUntil?: string | null
  } | null>(null)
  const detailRoot = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setOutletQuery('')
  }, [selectedKey])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const [plansRes, outletsRes] = await Promise.all([
          api<Plan[]>('/membership-plans'),
          api<{ items: PartnerOutlet[] }>('/outlets?limit=100'),
        ])
        if (cancelled) return
        if (plansRes.data?.length) {
          setPlans(plansRes.data.map(enrichPlan))
          setPlansFromApi(true)
        }
        if (outletsRes.data?.items?.length) {
          setOutlets(outletsRes.data.items)
          setOutletsFromApi(true)
        }
      } catch {
        /* keep fallbacks */
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const act = await api<{
          hasMembership?: boolean
          membership?: {
            status: string
            plan: string
            planId?: string
            startDate?: string
            expiryDate?: string
          } | null
        }>('/users/me/activity')
        if (!cancelled) {
          const mem = act.data?.membership ?? null
          setMyMembership(mem)
          setHasMembership(
            Boolean(act.data?.hasMembership) || Boolean(mem),
          )
        }
      } catch {
        if (!cancelled) {
          setHasMembership(false)
          setMyMembership(null)
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [success, authOpen])

  async function claimOffer(
    couponId: string,
    title: string,
    outletName: string,
    outletId: string,
    brochurePack?: string,
  ) {
    if (claimingId) return
    setError('')
    setClaimingId(couponId)
    try {
      const res = await api<{
        uniqueCustomerCouponCode: string
        qrToken: string
        expiresAt?: string
        status?: string
        coupon?: { title?: string; couponType?: string }
      }>(`/coupons/${couponId}/claim`, { method: 'POST' })
      const code = res.data?.uniqueCustomerCouponCode
      const qr = res.data?.qrToken
      if (!code || !qr) throw new Error('Claim failed')
      setActivePass({
        title: res.data?.coupon?.title || title,
        code,
        qr: buildRedeemQrPayload({
          qrToken: qr,
          code,
          couponTitle: res.data?.coupon?.title || title,
          couponType: res.data?.coupon?.couponType,
          outletId,
          outletName,
          expiresAt: res.data?.expiresAt,
        }),
        subtitle: `${outletName} · show at counter`,
        brochureNote: brochurePack,
        status: res.data?.status || 'ACTIVE',
        validUntil: res.data?.expiresAt ?? null,
      })
      setSuccess('Coupon claimed — show QR / code at the outlet.')
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not claim'
      if (/membership/i.test(msg)) {
        setError('Membership required — buy a plan first.')
      } else {
        setError(msg)
      }
    } finally {
      setClaimingId(null)
    }
  }

  const activeMeta = selectedKey
    ? MEMBERSHIP_PLANS.find((p) => p.key === selectedKey)!
    : null

  const activePlan = useMemo(() => {
    if (!selectedKey) return null
    return (
      plans.find((p) => p.planKey === selectedKey) ??
      FALLBACK.find((p) => p.planKey === selectedKey) ??
      null
    )
  }, [plans, selectedKey])

  const planOutlets = useMemo(() => {
    if (activePlan?.outlets && activePlan.outlets.length > 0) {
      return activePlan.outlets
    }
    if (outletsFromApi && outlets.length > 0) return outlets
    if (!activeMeta) return outlets
    if (!plansFromApi && !outletsFromApi) {
      const keys = [...activeMeta.outletKeys]
      return FALLBACK_OUTLETS.filter((o) =>
        keys.some((k) => outletMatchesKey(o, k)),
      )
    }
    return outlets
  }, [activeMeta, activePlan, outlets, outletsFromApi, plansFromApi])

  const filteredOutlets = useMemo(() => {
    const q = outletQuery.trim().toLowerCase()
    if (!q) return planOutlets
    return planOutlets.filter((o) => {
      const hay = [
        o.businessName,
        o.address,
        o.city,
        o.state,
        o.pincode,
        o.category?.name,
        o.brand?.name,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      return hay.includes(q)
    })
  }, [outletQuery, planOutlets])

  useGSAP(
    () => {
      if (!selectedKey || !activeMeta || !activePlan) return
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const targets = gsap.utils.toArray<HTMLElement>(
          '.mem-detail-head > *, .mem-plan-card, .mem-outlet-head > *, .mem-outlet-card',
          detailRoot.current!,
        )
        gsap.set(targets, { clearProps: 'all', opacity: 1, y: 0 })
        gsap.from('.mem-detail-head > *', {
          y: 14,
          duration: 0.4,
          stagger: 0.06,
          ease: 'power2.out',
          clearProps: 'transform',
        })
        gsap.from('.mem-plan-card', {
          y: 22,
          duration: 0.55,
          delay: 0.08,
          ease: 'power2.out',
          clearProps: 'transform',
        })
        gsap.from('.mem-outlet-head > *', {
          y: 12,
          duration: 0.4,
          stagger: 0.05,
          delay: 0.16,
          ease: 'power2.out',
          clearProps: 'transform',
        })
        gsap.from('.mem-outlet-card', {
          y: 20,
          duration: 0.5,
          stagger: 0.1,
          delay: 0.22,
          ease: 'power2.out',
          clearProps: 'transform',
        })
      })
      return () => mm.revert()
    },
    {
      scope: detailRoot,
      dependencies: [selectedKey, activePlan?.id, planOutlets.length],
      revertOnUpdate: true,
    },
  )

  async function startPurchase(planId: string) {
    setError('')
    setSuccess('')
    if (hasMembership || myMembership) {
      setError(
        `You already purchased ${myMembership?.plan ?? 'a membership'} — it is active until ${
          myMembership?.expiryDate
            ? new Date(myMembership.expiryDate).toLocaleDateString('en-IN', {
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              })
            : 'your plan ends'
        }.`,
      )
      return
    }
    if (planId.startsWith('fallback-')) {
      setError('Membership plans are still syncing. Please refresh and try again.')
      return
    }
    setBuyingId(planId)
    try {
      const orderRes = await api<OrderPayload>('/memberships/subscribe', {
        method: 'POST',
        body: JSON.stringify({ planId }),
      })
      const order = orderRes.data
      if (!order?.razorpayOrderId || !order.keyId) {
        throw new Error('Could not create payment order')
      }

      const ok = await loadRazorpay()
      if (!ok || !window.Razorpay) {
        throw new Error('Razorpay checkout failed to load')
      }

      const amountPaise = Math.round(Number(order.amount) * 100)
      const rzp = new window.Razorpay({
        key: order.keyId,
        amount: amountPaise,
        currency: order.currency || 'INR',
        name: 'Lo-ji',
        description: order.plan.name,
        order_id: order.razorpayOrderId,
        theme: { color: '#ff3038' },
        handler: async (response: {
          razorpay_order_id: string
          razorpay_payment_id: string
          razorpay_signature: string
        }) => {
          try {
            await api('/payments/razorpay/verify', {
              method: 'POST',
              body: JSON.stringify({
                paymentId: order.paymentId,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            })
            setSuccess('Payment successful — your Lo-ji membership is active.')
          } catch (e) {
            setError(
              e instanceof Error
                ? e.message
                : 'Payment received but verification failed. Contact support.',
            )
          } finally {
            setBuyingId(null)
          }
        },
        modal: {
          ondismiss: () => setBuyingId(null),
        },
      })
      rzp.open()
    } catch (e) {
      const err = e as Error & { status?: number; errorCode?: string }
      const msg = err.message || 'Purchase failed'
      if (
        err.status === 401 ||
        err.errorCode === 'UNAUTHORIZED' ||
        /unauthor|auth|login|session|401/i.test(msg)
      ) {
        setPendingPlanId(planId)
        setAuthOpen(true)
        setBuyingId(null)
        return
      }
      setError(msg)
      setBuyingId(null)
    }
  }

  return (
    <>
      <CustomerNav
        onLogin={() => {
          setPendingPlanId(null)
          setAuthOpen(true)
        }}
        onSignup={() => {
          setPendingPlanId(null)
          setAuthOpen(true)
        }}
      />
      <main className="relative min-h-screen overflow-x-hidden bg-[#f6f7f9] pt-16 pb-[calc(9rem+env(safe-area-inset-bottom))] sm:pt-20 lg:pb-28">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_at_top,rgba(255,48,56,.07),transparent_55%)]"
        />
        <div className="relative mx-auto max-w-xl px-4 md:max-w-5xl md:px-5 lg:max-w-6xl">
          {(error || success) && (
            <p
              className={`mb-6 rounded-xl px-4 py-3 text-sm ${
                success
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-red-50 text-red-600'
              }`}
            >
              {success || error}
            </p>
          )}

          {selectedKey && activeMeta && activePlan ? (
            <div ref={detailRoot} className="relative">
              <div
                aria-hidden
                className="pointer-events-none absolute -left-20 -top-16 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.12),transparent_70%)]"
              />
              <div
                aria-hidden
                className="pointer-events-none absolute -right-10 top-40 h-64 w-64 rounded-full bg-[radial-gradient(circle,rgba(15,23,42,.06),transparent_70%)]"
              />

              {/* Header band: eyebrow + segmented switcher */}
              <div className="mem-detail-head relative flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <a
                    href="/membership"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-600 shadow-[0_4px_14px_rgba(15,23,42,.05)] ring-1 ring-slate-200/80 transition hover:text-slate-950"
                  >
                    ← All plans
                  </a>
                  <span className="hidden h-4 w-px bg-slate-200 sm:block" />
                  <p className="hidden items-center gap-2 text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--redeem-red)] sm:flex">
                    Membership
                  </p>
                </div>
                <div className="inline-flex rounded-2xl bg-white p-1 shadow-[0_6px_20px_rgba(15,23,42,.04)] ring-1 ring-slate-200/80">
                  {MEMBERSHIP_PLANS.map((p) => (
                    <a
                      key={p.key}
                      href={`/membership?plan=${p.key}`}
                      className={`rounded-xl px-5 py-2.5 text-sm font-bold transition ${
                        selectedKey === p.key
                          ? 'bg-[#0a0d10] text-white shadow-sm'
                          : 'text-slate-500 hover:text-slate-950'
                      }`}
                    >
                      Yearly
                    </a>
                  ))}
                </div>
              </div>

              {/* Product grid: sticky purchase rail + outlets */}
              <div className="relative mt-6 grid gap-5 lg:mt-8 lg:grid-cols-[minmax(280px,360px)_1fr] lg:items-start lg:gap-8">
                <aside className="lg:sticky lg:top-24">
                  <div className="mem-plan-card relative overflow-hidden rounded-[1.25rem] border border-slate-200/90 bg-white p-4 shadow-[0_14px_36px_rgba(15,23,42,.06)] sm:rounded-[1.5rem] sm:p-6">
                    <div
                      aria-hidden
                      className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.14),transparent_68%)]"
                    />
                    <span className="relative inline-flex rounded-full bg-red-50 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--redeem-red)] sm:px-3 sm:py-1 sm:text-[10px]">
                      {activeMeta.tag}
                    </span>
                    <h1 className="relative mt-3 font-display text-[1.35rem] font-extrabold tracking-tight text-slate-950 sm:mt-4 sm:text-2xl">
                      {activeMeta.name}
                    </h1>
                    <p className="relative mt-2 text-[13px] leading-5 text-slate-500 sm:text-sm sm:leading-6">
                      {activeMeta.detailBlurb}
                    </p>

                    <div className="relative mt-5 flex flex-wrap items-end gap-2 sm:mt-6 sm:gap-3">
                      <p className="flex items-end gap-1.5">
                        <span className="font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
                          {formatPrice(
                            activePlan.basePrice ??
                              activeMeta.price ??
                              activePlan.price,
                          )}
                        </span>
                        <span className="pb-1 text-xs font-medium text-slate-400 sm:pb-1.5 sm:text-sm">
                          {activeMeta.period}
                        </span>
                      </p>
                      <span className="mb-1 rounded-full bg-[var(--redeem-red)] px-2 py-0.5 text-[10px] font-bold text-white sm:mb-1.5 sm:px-2.5 sm:py-1 sm:text-[11px]">
                        +{activePlan.gstPercent ?? 18}% GST
                      </span>
                    </div>
                    <div className="relative mt-3 rounded-xl bg-slate-50 px-3.5 py-3 text-xs text-slate-600 ring-1 ring-slate-100">
                      <p className="flex justify-between gap-3">
                        <span>Base</span>
                        <span className="font-semibold text-slate-900">
                          {formatPrice(activePlan.basePrice ?? 999)}
                        </span>
                      </p>
                      <p className="mt-1 flex justify-between gap-3">
                        <span>GST ({activePlan.gstPercent ?? 18}%)</span>
                        <span className="font-semibold text-slate-900">
                          {formatPrice(activePlan.gstAmount ?? 179.82)}
                        </span>
                      </p>
                      <p className="mt-2 flex justify-between gap-3 border-t border-slate-200/80 pt-2 font-bold text-slate-950">
                        <span>Total payable</span>
                        <span>
                          {formatPrice(
                            activePlan.totalPayable ?? activePlan.price,
                          )}
                        </span>
                      </p>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        Valid 1 year from payment activation
                      </p>
                    </div>

                    <ul className="relative mt-5 space-y-2.5 border-t border-slate-100 pt-4 sm:mt-6 sm:space-y-3 sm:pt-5">
                      {activeMeta.points.map((p) => (
                        <li
                          key={p}
                          className="flex items-start gap-2.5 text-[13px] leading-5 text-slate-600 sm:gap-3 sm:text-sm sm:leading-6"
                        >
                          <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-red-50 sm:size-5">
                            <Check className="size-2.5 text-[var(--redeem-red)] sm:size-3" strokeWidth={3} />
                          </span>
                          {p}
                        </li>
                      ))}
                    </ul>

                    {hasMembership && myMembership ? (
                      <div className="relative mt-6 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 sm:mt-7">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          Purchased · {myMembership.status}
                        </p>
                        <p className="mt-1 font-display text-lg font-black text-slate-950">
                          {myMembership.plan}
                        </p>
                        <p className="mt-1 text-sm">
                          Valid {formatMemDate(myMembership.startDate)} →{' '}
                          {formatMemDate(myMembership.expiryDate)}
                        </p>
                        <a
                          href="/profile"
                          className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 text-sm font-bold text-white"
                        >
                          View in profile
                          <ArrowRight className="size-4" />
                        </a>
                        <p className="mt-2 text-center text-xs text-emerald-800/80">
                          Claim offers below — no need to buy again.
                        </p>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={buyingId === activePlan.id || loading}
                          onClick={() => startPurchase(activePlan.id)}
                          className="relative mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-[13px] font-bold text-white shadow-[0_12px_28px_rgba(255,48,56,.3)] transition hover:bg-[#e3212a] hover:shadow-[0_14px_32px_rgba(255,48,56,.36)] disabled:opacity-60 sm:mt-7 sm:h-12 sm:text-sm"
                        >
                          {buyingId === activePlan.id ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <>
                              Get {activeMeta.name} ·{' '}
                              {formatPrice(activePlan.price)}
                              <ArrowRight className="size-4" />
                            </>
                          )}
                        </button>
                        <p className="relative mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-400">
                          <ShieldCheck className="size-3.5 text-emerald-500" />
                          Secure checkout via Razorpay
                        </p>
                      </>
                    )}
                  </div>
                </aside>

                <section className="min-w-0">
                  <div className="mem-outlet-head flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                      <h2 className="font-display text-2xl font-extrabold tracking-tight text-slate-950 sm:text-[1.75rem]">
                        Outlets included
                        <span className="ml-2 text-[var(--redeem-red)]">
                          · {filteredOutlets.length}
                        </span>
                      </h2>
                      <p className="mt-1.5 text-sm text-slate-500">
                        Search by city, area or outlet — see timings and coupons.
                      </p>
                    </div>
                  </div>

                  <div className="mem-outlet-head relative mt-5">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={outletQuery}
                      onChange={(e) => setOutletQuery(e.target.value)}
                      placeholder="Search by location, outlet or category…"
                      className="h-12 w-full rounded-2xl border border-slate-200 bg-white py-2 pl-10 pr-10 text-sm text-slate-900 shadow-[0_6px_20px_rgba(15,23,42,.04)] outline-none transition placeholder:text-slate-400 focus:border-[var(--redeem-red)]/40 focus:ring-2 focus:ring-[var(--redeem-red)]/15"
                    />
                    {outletQuery ? (
                      <button
                        type="button"
                        onClick={() => setOutletQuery('')}
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                        aria-label="Clear search"
                      >
                        <X className="size-4" />
                      </button>
                    ) : null}
                  </div>

                  {filteredOutlets.length === 0 ? (
                    <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-12 text-center">
                      <MapPin className="mx-auto size-8 text-slate-300" />
                      <p className="mt-3 font-display text-lg font-bold text-slate-800">
                        No outlets match “{outletQuery.trim()}”
                      </p>
                      <p className="mt-1 text-sm text-slate-500">
                        Try another city or clear the search.
                      </p>
                      <button
                        type="button"
                        onClick={() => setOutletQuery('')}
                        className="mt-4 text-sm font-bold text-[var(--redeem-red)] hover:underline"
                      >
                        Clear search
                      </button>
                    </div>
                  ) : (
                    <OutletList
                      outlets={filteredOutlets}
                      compact
                      hasMembership={hasMembership}
                      claimingId={claimingId}
                      onClaim={(c, outlet) =>
                        void claimOffer(
                          c.id,
                          c.title,
                          outlet.businessName,
                          outlet.id,
                          c.brochurePack,
                        )
                      }
                      onNeedMembership={() => setAuthOpen(true)}
                    />
                  )}
                </section>
              </div>

              {/* Mobile sticky buy / owned bar — sits above bottom tabs */}
              <div className="fixed inset-x-0 bottom-[calc(3.6rem+env(safe-area-inset-bottom))] z-40 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden">
                <div className="mx-auto flex max-w-xl items-center gap-3 md:max-w-5xl lg:max-w-6xl">
                  {hasMembership && myMembership ? (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-emerald-800">
                          Purchased · {myMembership.plan}
                        </p>
                        <p className="text-xs text-slate-500">
                          Active till {formatMemDate(myMembership.expiryDate)}
                        </p>
                      </div>
                      <a
                        href="/profile"
                        className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-emerald-700 px-5 text-sm font-bold text-white"
                      >
                        Profile
                      </a>
                    </>
                  ) : (
                    <>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-950">
                          {activeMeta.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatPrice(activePlan.price)}
                          {activeMeta.period}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={buyingId === activePlan.id || loading}
                        onClick={() => startPurchase(activePlan.id)}
                        className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(255,48,56,.25)] disabled:opacity-60"
                      >
                        {buyingId === activePlan.id ? (
                          <Loader2 className="size-4 animate-spin" />
                        ) : (
                          'Buy now'
                        )}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {hasMembership && myMembership ? (
                <div className="mb-6 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4 text-emerald-900 sm:mb-8">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    Already purchased
                  </p>
                  <p className="mt-1 font-display text-xl font-black text-slate-950">
                    {myMembership.plan}
                  </p>
                  <p className="mt-1 text-sm">
                    Status: {myMembership.status.toLowerCase()} · Valid{' '}
                    {formatMemDate(myMembership.startDate)} →{' '}
                    {formatMemDate(myMembership.expiryDate)}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a
                      href="/profile"
                      className="inline-flex h-10 items-center rounded-xl bg-emerald-700 px-4 text-sm font-bold text-white"
                    >
                      Open profile
                    </a>
                    <a
                      href="/membership?plan=yearly"
                      className="inline-flex h-10 items-center rounded-xl border border-emerald-300 bg-white px-4 text-sm font-bold text-emerald-800"
                    >
                      See included outlets
                    </a>
                  </div>
                </div>
              ) : null}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between sm:gap-5">
                <div>
                  <p className="flex items-center gap-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)] sm:text-[11px] sm:tracking-[0.24em]">
                    <span className="h-px w-5 bg-[var(--redeem-red)] sm:w-7" />
                    Membership
                  </p>
                  <h1 className="mt-2 max-w-2xl font-display text-[1.5rem] font-extrabold tracking-tight text-slate-950 sm:mt-3 sm:text-3xl lg:text-4xl">
                    {hasMembership ? (
                      <>
                        Your{' '}
                        <span className="text-[var(--redeem-red)]">
                          Lo-ji Membership
                        </span>{' '}
                        is active
                      </>
                    ) : (
                      <>
                        Unlock partners with{' '}
                        <span className="text-[var(--redeem-red)]">
                          Lo-ji Membership
                        </span>
                      </>
                    )}
                  </h1>
                  <p className="mt-2 max-w-md text-[13px] leading-relaxed text-slate-500 sm:mt-2.5 sm:text-sm sm:leading-6">
                    {hasMembership
                      ? 'Claim outlet offers from your profile or plan details — no second purchase needed.'
                      : '₹999 + 18% GST · valid 1 year · outlet-wise coupons included.'}
                  </p>
                </div>
                <div className="inline-flex self-start rounded-xl bg-white p-1 ring-1 ring-slate-200 sm:self-auto">
                  {MEMBERSHIP_PLANS.map((p) => (
                    <a
                      key={p.key}
                      href={`/membership?plan=${p.key}`}
                      className="rounded-lg px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:text-slate-950 sm:px-4 sm:py-2 sm:text-sm"
                    >
                      Yearly plan
                    </a>
                  ))}
                </div>
              </div>

              <div className="mt-6 grid gap-3 sm:mt-8 sm:gap-4 sm:grid-cols-2">
                {loading
                  ? [0, 1].map((i) => (
                      <div
                        key={i}
                        className="h-56 animate-pulse rounded-[1.25rem] border border-slate-200 bg-white sm:h-64"
                      />
                    ))
                  : MEMBERSHIP_PLANS.map((meta) => {
                      const plan =
                        plans.find((p) => p.planKey === meta.key) ??
                        FALLBACK.find((p) => p.planKey === meta.key)!
                      return (
                        <article
                          key={meta.key}
                          className="group flex flex-col rounded-[1.25rem] border border-slate-200/90 bg-white p-4 shadow-[0_10px_28px_rgba(15,23,42,.05)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(15,23,42,.08)] sm:rounded-[1.5rem] sm:p-5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <span className="rounded-full bg-red-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--redeem-red)] sm:px-2.5 sm:py-1 sm:text-[10px]">
                              {meta.tag}
                            </span>
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-slate-500 sm:px-2.5 sm:py-1 sm:text-[10px]">
                              {(plan.outlets?.length ?? meta.outletKeys.length)}{' '}
                              outlets
                            </span>
                          </div>
                          <h2 className="mt-3 font-display text-lg font-extrabold tracking-tight text-slate-950 sm:mt-4 sm:text-xl">
                            {meta.name}
                          </h2>
                          <p className="mt-1.5 text-[13px] leading-5 text-slate-500 sm:mt-2 sm:text-sm sm:leading-6">
                            {meta.detailBlurb}
                          </p>
                          <p className="mt-4 flex items-end gap-1 sm:mt-5">
                            <span className="font-display text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                              {formatPrice(plan.price)}
                            </span>
                            <span className="pb-0.5 text-xs text-slate-400 sm:pb-1 sm:text-sm">
                              {meta.period}
                            </span>
                          </p>
                          <ul className="mt-4 flex-1 space-y-1.5 sm:mt-5 sm:space-y-2">
                            {meta.points.slice(0, 3).map((p) => (
                              <li
                                key={p}
                                className="flex items-start gap-2 text-[13px] text-slate-600 sm:gap-2.5 sm:text-sm"
                              >
                                <Check className="mt-0.5 size-3.5 shrink-0 text-[var(--redeem-red)] sm:size-4" />
                                {p}
                              </li>
                            ))}
                          </ul>
                          <p className="mt-3 text-[11px] leading-4 text-slate-400 sm:mt-4 sm:text-xs sm:leading-5">
                            Unlocks{' '}
                            {plan.outlets && plan.outlets.length > 0
                              ? plan.outlets.map((o) => o.businessName).join(' · ')
                              : meta.outletKeys
                                  .map((k) => PLAN_OUTLET_META[k]?.name ?? k)
                                  .join(' · ')}
                          </p>
                          <a
                            href={`/membership?plan=${meta.key}`}
                            className={`mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl text-[13px] font-bold transition sm:mt-5 sm:h-11 sm:text-sm ${
                              hasMembership
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'bg-[var(--redeem-red)] text-white hover:bg-[#e3212a]'
                            }`}
                          >
                            {hasMembership
                              ? 'View your plan · claim offers'
                              : `View ${meta.key} details`}
                            <ArrowRight className="size-3.5 sm:size-4" />
                          </a>
                        </article>
                      )
                    })}
              </div>

              <div className="mt-10 grid gap-3 sm:grid-cols-3">
                {[
                  {
                    icon: Store,
                    title: 'Plan-specific outlets',
                    desc: 'Different stores per plan',
                  },
                  {
                    icon: Sparkles,
                    title: 'Member-only deals',
                    desc: 'Extra discounts daily',
                  },
                  {
                    icon: ShieldCheck,
                    title: 'Secure payments',
                    desc: 'Powered by Razorpay',
                  },
                ].map(({ icon: Icon, title, desc }) => (
                  <div
                    key={title}
                    className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5"
                  >
                    <span className="grid size-9 place-items-center rounded-lg bg-red-50 text-[var(--redeem-red)]">
                      <Icon className="size-4" />
                    </span>
                    <div>
                      <p className="text-sm font-bold text-slate-950">{title}</p>
                      <p className="text-xs text-slate-500">{desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </main>
      <SiteFooter />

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

      <AuthModal
        open={authOpen}
        mode="signup"
        onClose={() => setAuthOpen(false)}
        onContinue={() => {
          setAuthOpen(false)
          if (pendingPlanId) {
            const id = pendingPlanId
            setPendingPlanId(null)
            void startPurchase(id)
          } else {
            router.refresh()
          }
        }}
      />
    </>
  )
}

function OutletList({
  outlets,
  compact = false,
  hasMembership = false,
  claimingId = null,
  onClaim,
  onNeedMembership,
}: {
  outlets: PartnerOutlet[]
  compact?: boolean
  hasMembership?: boolean
  claimingId?: string | null
  onClaim?: (
    coupon: NonNullable<PartnerOutlet['coupons']>[number],
    outlet: PartnerOutlet,
  ) => void
  onNeedMembership?: () => void
}) {
  return (
    <div className={`space-y-3.5 ${compact ? 'mt-5' : 'mt-8'}`}>
      {outlets.map((o) => (
        <article
          key={o.id}
          className="mem-outlet-card group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_8px_24px_rgba(15,23,42,.04)] transition duration-300 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_16px_40px_rgba(15,23,42,.08)] sm:p-6"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-lg font-bold tracking-tight text-slate-950 sm:text-xl">
                  {o.businessName}
                </h3>
                {o.category?.name && (
                  <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--redeem-red)]">
                    {o.category.name}
                  </span>
                )}
              </div>
              <p className="mt-3 flex items-start gap-2.5 text-sm leading-6 text-slate-600">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-[var(--redeem-red)] ring-1 ring-slate-100 transition group-hover:bg-red-50">
                  <MapPin className="size-3.5" />
                </span>
                <span>
                  {[o.address, o.city, o.state, o.pincode]
                    .filter(Boolean)
                    .join(', ')}
                </span>
              </p>
              <p className="mt-2.5 flex items-start gap-2.5 text-sm leading-6 text-slate-600">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-[var(--redeem-red)] ring-1 ring-slate-100 transition group-hover:bg-red-50">
                  <Clock3 className="size-3.5" />
                </span>
                <span>
                  {formatHours(o.openingInfo)}
                  {o.openingInfo?.note ? (
                    <span className="mt-0.5 block text-xs text-slate-400">
                      {o.openingInfo.note}
                    </span>
                  ) : null}
                </span>
              </p>
            </div>

            <div className="min-w-0 rounded-xl bg-[#f8f9fb] p-4 ring-1 ring-slate-100 sm:max-w-[320px] sm:flex-1">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                <Ticket className="size-3.5 text-[var(--redeem-red)]" />
                Offer types
              </p>
              {(o.coupons?.length ?? 0) > 0 ? (
                <ul className="mt-2.5 space-y-3">
                  {o.coupons!.map((c) => {
                    const discount =
                      c.couponType === 'PERCENTAGE'
                        ? `${c.discountValue}% off`
                        : c.couponType === 'BOGO'
                          ? 'Buy 1 Get 1'
                          : c.discountValue != null && Number(c.discountValue) > 0
                            ? `₹${c.discountValue}`
                            : null
                    const until = c.validUntil
                      ? new Date(c.validUntil).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : null
                    return (
                      <li
                        key={c.id}
                        className="rounded-xl border border-slate-200/80 bg-white p-3 text-sm"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <span className="font-semibold text-slate-800">
                              {c.title}
                              {c.membershipRequired ? (
                                <span className="ml-1.5 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-[var(--redeem-red)]">
                                  Members
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-1 block text-[11px] font-bold text-[var(--redeem-red)]">
                              {[c.couponType, discount].filter(Boolean).join(' · ')}
                            </span>
                            <span className="mt-1 block text-[11px] font-semibold text-slate-700">
                              {c.brochurePack ||
                                (c.brochureCount != null
                                  ? `${c.brochureCount} brochures milenge`
                                  : c.perUserLimit
                                    ? `${c.perUserLimit} brochures milenge`
                                    : 'Brochure pack from membership')}
                            </span>
                            {until ? (
                              <span className="mt-0.5 block text-[10px] text-slate-400">
                                Valid until {until}
                              </span>
                            ) : null}
                            {c.shortDescription ? (
                              <span className="mt-1 block text-[11px] text-slate-500">
                                {c.shortDescription}
                              </span>
                            ) : null}
                            {(c.ruleSummary?.length ?? 0) > 0 ? (
                              <ul className="mt-1.5 space-y-0.5 text-[10px] leading-4 text-slate-500">
                                {c.ruleSummary!.map((r) => (
                                  <li key={r}>• {r}</li>
                                ))}
                              </ul>
                            ) : null}
                            {c.redemptionRules ? (
                              <p className="mt-1.5 text-[10px] leading-4 text-slate-500">
                                <span className="font-bold">Redemption: </span>
                                {c.redemptionRules}
                              </p>
                            ) : null}
                            {c.termsConditions ? (
                              <p className="mt-1.5 text-[10px] leading-4 text-slate-400">
                                <span className="font-bold text-slate-500">
                                  Terms:{' '}
                                </span>
                                {c.termsConditions}
                              </p>
                            ) : null}
                            {c.notes ? (
                              <p className="mt-1 text-[10px] text-slate-400">
                                Note: {c.notes}
                              </p>
                            ) : null}
                          </div>
                          {hasMembership ? (
                            <button
                              type="button"
                              disabled={claimingId === c.id}
                              onClick={() => onClaim?.(c, o)}
                              className="inline-flex h-11 shrink-0 items-center gap-1 rounded-lg bg-[var(--redeem-red)] px-3 text-xs font-bold uppercase tracking-wide text-white disabled:opacity-60"
                            >
                              {claimingId === c.id ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : null}
                              Claim
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onNeedMembership?.()}
                              className="inline-flex h-11 shrink-0 items-center rounded-lg border border-[var(--redeem-red)]/30 bg-red-50 px-3 text-xs font-bold uppercase tracking-wide text-[var(--redeem-red)]"
                            >
                              Members
                            </button>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <p className="mt-2.5 text-sm leading-6 text-slate-500">
                  Offers appear once admin creates coupons for this outlet.
                </p>
              )}
              <p className="mt-3 text-[10px] font-medium text-slate-400">
                {hasMembership
                  ? 'Claim issues one unique coupon + QR from this offer type.'
                  : 'Buy membership to claim brochures. All offer types & terms listed above.'}
              </p>
            </div>
          </div>
        </article>
      ))}
    </div>
  )
}
