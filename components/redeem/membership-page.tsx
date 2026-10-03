'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Crown,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  Store,
  Ticket,
  UserRound,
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
  type MembershipPlanKey,
} from '@/lib/redeem'

gsap.registerPlugin(useGSAP)

const OUTLETS_PAGE_SIZE = 4

type PlanPricing = {
  tier?: 'intro' | 'regular'
  introBase?: number
  regularBase?: number
  introExpiresAt?: string | null
  hoursRemaining?: number | null
  welcomeClaimedAt?: string | null
  basePrice?: number
  gstPercent?: number
  gstAmount?: number
  totalPayable?: number
}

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
  pricing?: PlanPricing | null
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

type OfferClaimState = {
  remaining?: number | null
  totalQuota?: number | null
  used?: number
  claim?: {
    id: string
    status: string
    uniqueCustomerCouponCode: string
    qrToken: string
    expiresAt?: string
  } | null
}

type OutletCoupon = {
  id: string
  title: string
  discountValue?: string | number
  couponType?: string
  validFrom?: string
  validUntil?: string
  membershipRequired?: boolean
  isWelcomeCoupon?: boolean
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
  coverImage?: string | null
  logo?: string | null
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

function daysUntil(iso?: string | null) {
  if (!iso) return null
  const end = new Date(iso).getTime()
  if (Number.isNaN(end)) return null
  return Math.max(0, Math.ceil((end - Date.now()) / 86_400_000))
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
  const base =
    (p as Plan).basePrice ??
    num(p.pricing?.basePrice) ??
    num(benefits?.basePrice)
  const total =
    (p as Plan).totalPayable ??
    num(p.pricing?.totalPayable) ??
    num(benefits?.totalPayable) ??
    Number(p.price)
  const gstPct =
    (p as Plan).gstPercent ??
    num(p.pricing?.gstPercent) ??
    num(benefits?.gstPercent) ??
    18
  const tier = p.pricing?.tier
  const gstPoints =
    base != null
      ? [
          tier === 'intro'
            ? `Intro ₹${base} + ${gstPct}% GST — 24h after your free claim`
            : `₹${base} + ${gstPct}% GST`,
          `Total payable ₹${total}`,
          'Valid for 1 full year from activation',
          'Partner outlets + outlet-wise coupons included',
        ]
      : null
  return {
    ...p,
    planKey,
    name: p.name.replace(/REDEEM/gi, 'Lo-ji'),
    tag:
      tier === 'intro'
        ? '24h intro price'
        : (meta?.tag ?? '1 year access'),
    period: periodLabel(p),
    points:
      fromBenefits && fromBenefits.length > 0
        ? fromBenefits
        : gstPoints ?? (meta ? [...meta.points] : ['Member benefits at partner outlets']),
    outlets: p.outlets,
    benefits: p.benefits,
    pricing: p.pricing ?? null,
    basePrice: base,
    gstPercent: gstPct,
    gstAmount:
      (p as Plan).gstAmount ??
      num(p.pricing?.gstAmount) ??
      num(benefits?.gstAmount),
    totalPayable: total,
  }
}

const FALLBACK_OUTLETS: PartnerOutlet[] = []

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

function parsePlanKey(raw: string | null): MembershipPlanKey {
  if (!raw) return 'yearly'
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
  const [outletPage, setOutletPage] = useState(1)
  const [hasMembership, setHasMembership] = useState(false)
  const [myMembership, setMyMembership] = useState<{
    status: string
    plan: string
    planId?: string
    startDate?: string
    expiryDate?: string
  } | null>(null)
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [claimStateByCouponId, setClaimStateByCouponId] = useState<
    Record<string, OfferClaimState>
  >({})
  const [claimRefreshKey, setClaimRefreshKey] = useState(0)
  const [activePass, setActivePass] = useState<{
    title: string
    code: string
    qr: string
    subtitle?: string
    brochureNote?: string
    status?: string
    validUntil?: string | null
  } | null>(null)
  const [detailOutlet, setDetailOutlet] = useState<PartnerOutlet | null>(null)
  const [detailOffer, setDetailOffer] = useState<OutletCoupon | null>(null)
  const [showStickyBuy, setShowStickyBuy] = useState(false)
  const buyCtaRef = useRef<HTMLButtonElement | null>(null)
  const detailRoot = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setOutletQuery('')
    setOutletPage(1)
  }, [selectedKey])

  useEffect(() => {
    if (detailOutlet) {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }, [detailOutlet, detailOffer])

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
          outlets?: Array<{
            coupons?: Array<{
              id: string
              remaining?: number | null
              totalQuota?: number | null
              used?: number
              claim?: OfferClaimState['claim']
            }>
          }>
          membership?: {
            status: string
            plan: string
            planId?: string
            startDate?: string
            expiryDate?: string
            outlets?: Array<{
              coupons?: Array<{
                id: string
                remaining?: number | null
                totalQuota?: number | null
                used?: number
                claim?: OfferClaimState['claim']
              }>
            }>
          } | null
        }>('/users/me/activity')
        if (!cancelled) {
          const mem = act.data?.membership ?? null
          setMyMembership(
            mem
              ? {
                  status: mem.status,
                  plan: mem.plan,
                  planId: mem.planId,
                  startDate: mem.startDate,
                  expiryDate: mem.expiryDate,
                }
              : null,
          )
          setHasMembership(
            Boolean(act.data?.hasMembership) || Boolean(mem),
          )
          const map: Record<string, OfferClaimState> = {}
          const outletLists = [
            ...(act.data?.outlets ?? []),
            ...(mem?.outlets ?? []),
          ]
          for (const o of outletLists) {
            for (const c of o.coupons ?? []) {
              map[c.id] = {
                remaining: c.remaining,
                totalQuota: c.totalQuota,
                used: c.used,
                claim: c.claim ?? null,
              }
            }
          }
          setClaimStateByCouponId(map)
        }
      } catch {
        if (!cancelled) {
          setHasMembership(false)
          setMyMembership(null)
          setClaimStateByCouponId({})
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [success, authOpen, claimRefreshKey])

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
      setDetailOutlet(null)
      setDetailOffer(null)
      setSuccess('Coupon claimed — show QR / code at the outlet.')
      setClaimRefreshKey((k) => k + 1)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not claim'
      if (/membership/i.test(msg)) {
        setError('Membership required — buy a plan first.')
      } else if (/already|unused|show QR/i.test(msg)) {
        const existing = claimStateByCouponId[couponId]?.claim
        if (
          existing?.status === 'ACTIVE' &&
          existing.uniqueCustomerCouponCode &&
          existing.qrToken
        ) {
          setActivePass({
            title,
            code: existing.uniqueCustomerCouponCode,
            qr: buildRedeemQrPayload({
              qrToken: existing.qrToken,
              code: existing.uniqueCustomerCouponCode,
              couponTitle: title,
              outletId,
              outletName,
              expiresAt: existing.expiresAt,
            }),
            subtitle: `${outletName} · show at counter`,
            brochureNote: brochurePack,
            status: existing.status,
            validUntil: existing.expiresAt ?? null,
          })
          setDetailOutlet(null)
          setDetailOffer(null)
          setSuccess('You already have this coupon — show QR at the outlet.')
        } else {
          setError('You already have this coupon — open Profile → Coupons for QR.')
        }
      } else {
        setError(msg)
      }
    } finally {
      setClaimingId(null)
    }
  }

  function showExistingPass(
    offer: OutletCoupon,
    outletName: string,
    outletId: string,
  ) {
    const existing = claimStateByCouponId[offer.id]?.claim
    if (
      !existing ||
      existing.status !== 'ACTIVE' ||
      !existing.uniqueCustomerCouponCode ||
      !existing.qrToken
    ) {
      return
    }
    setActivePass({
      title: offer.title,
      code: existing.uniqueCustomerCouponCode,
      qr: buildRedeemQrPayload({
        qrToken: existing.qrToken,
        code: existing.uniqueCustomerCouponCode,
        couponTitle: offer.title,
        couponType: offer.couponType,
        outletId,
        outletName,
        expiresAt: existing.expiresAt,
      }),
      subtitle: `${outletName} · show at counter`,
      brochureNote: offer.brochurePack,
      status: existing.status,
      validUntil: existing.expiresAt ?? null,
    })
  }

  const activeMeta =
    MEMBERSHIP_PLANS.find((p) => p.key === selectedKey) ?? MEMBERSHIP_PLANS[0]

  const activePlan = useMemo(() => {
    return (
      plans.find((p) => p.planKey === selectedKey) ??
      FALLBACK.find((p) => p.planKey === selectedKey) ??
      plans[0] ??
      FALLBACK[0]
    )
  }, [plans, selectedKey])

  useEffect(() => {
    if (hasMembership || detailOutlet) {
      setShowStickyBuy(false)
      return
    }
    const el = buyCtaRef.current
    if (!el) return
    const io = new IntersectionObserver(
      ([entry]) => setShowStickyBuy(!entry.isIntersecting),
      { root: null, rootMargin: '-64px 0px 0px 0px', threshold: 0.15 },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [hasMembership, detailOutlet, loading, activePlan?.id])

  const planOutlets = useMemo(() => {
    if (activePlan?.outlets && activePlan.outlets.length > 0) {
      return activePlan.outlets
    }
    if (outletsFromApi && outlets.length > 0) return outlets
    return []
  }, [activePlan, outlets, outletsFromApi])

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

  const outletPageCount = Math.max(
    1,
    Math.ceil(filteredOutlets.length / OUTLETS_PAGE_SIZE),
  )
  const safeOutletPage = Math.min(outletPage, outletPageCount)
  const pagedOutlets = useMemo(() => {
    const start = (safeOutletPage - 1) * OUTLETS_PAGE_SIZE
    return filteredOutlets.slice(start, start + OUTLETS_PAGE_SIZE)
  }, [filteredOutlets, safeOutletPage])

  useEffect(() => {
    setOutletPage(1)
  }, [outletQuery])

  useEffect(() => {
    if (outletPage > outletPageCount) setOutletPage(outletPageCount)
  }, [outletPage, outletPageCount])

  useGSAP(
    () => {
      if (!activePlan) return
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
          stagger: 0.08,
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
      <main className="relative min-h-screen overflow-x-hidden bg-[#f6f7f9] pt-16 pb-[calc(8.5rem+env(safe-area-inset-bottom))] sm:pt-20 lg:pb-28">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[320px] bg-[radial-gradient(ellipse_at_top,rgba(255,48,56,.07),transparent_55%)]"
        />
        <div className="relative mx-auto w-full max-w-lg px-3.5 sm:max-w-xl sm:px-4 md:max-w-5xl md:px-5 lg:max-w-6xl">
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

          {detailOutlet ? (
            <OutletDetailsPage
              outlet={detailOutlet}
              offer={detailOffer}
              hasMembership={hasMembership}
              claimingId={claimingId}
              claimStateByCouponId={claimStateByCouponId}
              onBack={() => {
                if (detailOffer) {
                  setDetailOffer(null)
                  return
                }
                setDetailOutlet(null)
              }}
              onSelectOffer={(c) => {
                setDetailOffer(c)
                window.scrollTo({ top: 0, behavior: 'smooth' })
              }}
              onClaim={(c) =>
                void claimOffer(
                  c.id,
                  c.title,
                  detailOutlet.businessName,
                  detailOutlet.id,
                  c.brochurePack,
                )
              }
              onShowQr={(c) =>
                showExistingPass(c, detailOutlet.businessName, detailOutlet.id)
              }
              onNeedMembership={() => setAuthOpen(true)}
            />
          ) : (
          <div ref={detailRoot} className="relative">
            <div
              aria-hidden
              className="pointer-events-none absolute -left-20 -top-16 h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.12),transparent_70%)]"
            />

            {hasMembership && myMembership ? (
              <>
                {/* Active member hub */}
                <div className="mem-detail-head relative">
                  <p className="flex items-center gap-2.5 text-[10px] font-bold uppercase tracking-[0.22em] text-emerald-600">
                    <span className="h-px w-6 bg-emerald-500" />
                    Your membership
                  </p>
                  <h1 className="mt-2 font-display text-[1.65rem] font-extrabold tracking-tight text-slate-950 sm:text-3xl">
                    You&apos;re in
                  </h1>
                  <p className="mt-2 max-w-xl text-sm leading-6 text-slate-500">
                    Claim offers at partner outlets below. Show QR at the counter.
                  </p>
                </div>

                <div className="mem-plan-card relative mt-5 overflow-hidden rounded-[1.35rem] border border-emerald-200/80 bg-gradient-to-br from-[#0a0d10] via-[#12161c] to-[#1a222c] p-4 text-white shadow-[0_16px_40px_rgba(15,23,42,.18)] sm:mt-6 sm:rounded-[1.5rem] sm:p-6">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-emerald-400/20 blur-2xl"
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -bottom-12 -left-8 h-36 w-36 rounded-full bg-[var(--redeem-red)]/20 blur-2xl"
                  />

                  <div className="relative flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="grid size-11 place-items-center rounded-2xl bg-emerald-400/15 text-emerald-300 ring-1 ring-emerald-400/30">
                        <Crown className="size-5" />
                      </span>
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300/90">
                          Active member
                        </p>
                        <p className="mt-0.5 font-display text-lg font-extrabold tracking-tight sm:text-xl">
                          {myMembership.plan || activeMeta.name}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/25">
                      {myMembership.status || 'ACTIVE'}
                    </span>
                  </div>

                  <div className="relative mt-5 grid grid-cols-2 gap-2">
                    <div className="rounded-xl bg-white/5 px-3 py-3 ring-1 ring-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                        Valid from
                      </p>
                      <p className="mt-1 text-sm font-bold">
                        {formatMemDate(myMembership.startDate)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-white/5 px-3 py-3 ring-1 ring-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/45">
                        Valid till
                      </p>
                      <p className="mt-1 text-sm font-bold">
                        {formatMemDate(myMembership.expiryDate)}
                      </p>
                    </div>
                  </div>

                  {(() => {
                    const left = daysUntil(myMembership.expiryDate)
                    if (left == null) return null
                    const total = (() => {
                      if (!myMembership.startDate || !myMembership.expiryDate)
                        return null
                      const a = new Date(myMembership.startDate).getTime()
                      const b = new Date(myMembership.expiryDate).getTime()
                      if (Number.isNaN(a) || Number.isNaN(b) || b <= a) return null
                      return Math.ceil((b - a) / 86_400_000)
                    })()
                    const pct =
                      total && total > 0
                        ? Math.min(100, Math.max(4, Math.round(((total - left) / total) * 100)))
                        : null
                    return (
                      <div className="relative mt-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-white/55">Membership progress</span>
                          <span className="font-bold text-emerald-300">
                            {left} day{left === 1 ? '' : 's'} left
                          </span>
                        </div>
                        {pct != null ? (
                          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        ) : null}
                      </div>
                    )
                  })()}

                  <div className="relative mt-5 grid grid-cols-3 gap-2">
                    <a
                      href="#member-outlets"
                      className="flex flex-col items-center gap-1.5 rounded-xl bg-white/8 px-2 py-3 text-center ring-1 ring-white/10 transition hover:bg-white/12"
                    >
                      <Store className="size-4 text-[var(--redeem-red)]" />
                      <span className="text-[11px] font-bold">Outlets</span>
                    </a>
                    <a
                      href="/my-coupons"
                      className="flex flex-col items-center gap-1.5 rounded-xl bg-white/8 px-2 py-3 text-center ring-1 ring-white/10 transition hover:bg-white/12"
                    >
                      <Ticket className="size-4 text-[var(--redeem-red)]" />
                      <span className="text-[11px] font-bold">Coupons</span>
                    </a>
                    <a
                      href="/profile"
                      className="flex flex-col items-center gap-1.5 rounded-xl bg-white/8 px-2 py-3 text-center ring-1 ring-white/10 transition hover:bg-white/12"
                    >
                      <UserRound className="size-4 text-[var(--redeem-red)]" />
                      <span className="text-[11px] font-bold">Profile</span>
                    </a>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2">
                  {[
                    { label: 'Outlets', value: String(planOutlets.length) },
                    {
                      label: 'Offers',
                      value: String(
                        planOutlets.reduce(
                          (n, o) => n + (o.coupons?.length ?? 0),
                          0,
                        ),
                      ),
                    },
                    { label: 'Access', value: '1 year' },
                  ].map((s) => (
                    <div
                      key={s.label}
                      className="rounded-2xl border border-slate-200 bg-white px-3 py-3 text-center shadow-sm"
                    >
                      <p className="font-display text-lg font-extrabold text-slate-950">
                        {s.value}
                      </p>
                      <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {s.label}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="mem-plan-card relative mt-1 overflow-hidden rounded-[1.4rem] bg-[#0a0d10] p-4 text-white shadow-[0_20px_48px_rgba(15,23,42,.22)] sm:mt-2 sm:rounded-[1.6rem] sm:p-6">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.35),transparent_68%)]"
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -bottom-16 -left-10 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.08),transparent_70%)]"
                  />

                  <div className="relative flex items-start justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">
                        Annual pass
                      </p>
                      <h1 className="mt-1.5 font-display text-[1.55rem] font-extrabold tracking-tight sm:text-3xl">
                        {activeMeta.name}
                      </h1>
                    </div>
                    <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white/80 ring-1 ring-white/15">
                      {activeMeta.tag}
                    </span>
                  </div>

                  <div className="relative mt-5 flex items-end gap-2">
                    <p className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl">
                      {formatPrice(
                        activePlan.basePrice ??
                          activeMeta.price ??
                          activePlan.price,
                      )}
                    </p>
                    <span className="pb-1.5 text-sm text-white/50">
                      {activeMeta.period}
                    </span>
                  </div>
                  {activePlan.pricing?.tier === 'intro' ? (
                    <p className="relative mt-2 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/25">
                      Intro price for{' '}
                      {activePlan.pricing.hoursRemaining != null
                        ? `${Math.max(1, Math.ceil(activePlan.pricing.hoursRemaining))}h`
                        : '24h'}{' '}
                      after your free claim · then{' '}
                      {formatPrice(activePlan.pricing.regularBase ?? 3999)}
                    </p>
                  ) : activePlan.pricing?.welcomeClaimedAt ? (
                    <p className="relative mt-2 text-xs text-white/45">
                      Intro window ended · regular membership price
                    </p>
                  ) : (
                    <p className="relative mt-2 text-xs text-white/45">
                      Claim a free welcome offer first to unlock ₹999 intro for
                      24 hours
                    </p>
                  )}
                  <p className="relative mt-1.5 text-xs text-white/45">
                    +{activePlan.gstPercent ?? 18}% GST · total{' '}
                    <span className="font-semibold text-white/80">
                      {formatPrice(
                        activePlan.totalPayable ?? activePlan.price,
                      )}
                    </span>
                  </p>

                  <ul className="relative mt-5 space-y-2.5 border-t border-white/10 pt-4">
                    {activeMeta.points.map((pt) => (
                      <li
                        key={pt}
                        className="flex items-start gap-2.5 text-[13px] leading-5 text-white/75"
                      >
                        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-[var(--redeem-red)]/20">
                          <Check
                            className="size-3 text-[var(--redeem-red)]"
                            strokeWidth={3}
                          />
                        </span>
                        {pt}
                      </li>
                    ))}
                  </ul>

                  <div className="relative mt-5">
                    <button
                      ref={buyCtaRef}
                      type="button"
                      disabled={buyingId === activePlan.id || loading}
                      onClick={() => startPurchase(activePlan.id)}
                      className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white shadow-[0_12px_28px_rgba(255,48,56,.35)] transition hover:bg-[#e3212a] disabled:opacity-60"
                    >
                      {buyingId === activePlan.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <>
                          Get membership · {formatPrice(activePlan.price)}
                          <ArrowRight className="size-4" />
                        </>
                      )}
                    </button>
                    <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-white/45">
                      <ShieldCheck className="size-3.5 text-emerald-400" />
                      Secure checkout via Razorpay
                    </p>
                  </div>
                </div>
              </>
            )}

            <section id="member-outlets" className="relative mt-8 scroll-mt-24 sm:mt-10">
              <div className="mem-outlet-head flex items-end justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
                    {hasMembership ? 'Claim at outlets' : 'Partner outlets'}
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    {hasMembership
                      ? 'Pick an outlet → open offer → claim QR'
                      : planOutlets.length > 0
                        ? `${planOutlets.length} places included with membership`
                        : 'Partners go live with your city soon'}
                  </p>
                </div>
                {filteredOutlets.length > 0 ? (
                  <span className="mb-0.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                    {filteredOutlets.length}
                  </span>
                ) : null}
              </div>

              {planOutlets.length > 0 ? (
                <div className="mem-outlet-head relative mt-4">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="search"
                    value={outletQuery}
                    onChange={(e) => setOutletQuery(e.target.value)}
                    placeholder="Search city, outlet or category"
                    className="h-11 w-full rounded-2xl border border-slate-200 bg-white py-2 pl-10 pr-10 text-sm text-slate-900 shadow-[0_6px_20px_rgba(15,23,42,.04)] outline-none transition placeholder:text-slate-400 focus:border-[var(--redeem-red)]/40 focus:ring-2 focus:ring-[var(--redeem-red)]/15"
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
              ) : null}

              {loading ? (
                <div className="mt-4 space-y-2.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-[88px] animate-pulse rounded-2xl border border-slate-200 bg-white"
                    />
                  ))}
                </div>
              ) : planOutlets.length === 0 ? (
                <div className="mt-5 rounded-2xl border border-slate-200 bg-white px-5 py-10 text-center shadow-sm">
                  <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-slate-50 text-slate-400">
                    <Store className="size-6" />
                  </span>
                  <p className="mt-3 font-display text-lg font-extrabold text-slate-900">
                    Outlets coming soon
                  </p>
                  <p className="mx-auto mt-1.5 max-w-xs text-sm text-slate-500">
                    Membership still unlocks every partner as they join your city.
                  </p>
                </div>
              ) : filteredOutlets.length === 0 ? (
                <div className="mt-6 rounded-2xl border border-dashed border-slate-200 bg-white/70 px-6 py-12 text-center">
                  <MapPin className="mx-auto size-8 text-slate-300" />
                  <p className="mt-3 font-display text-lg font-bold text-slate-800">
                    No outlets match “{outletQuery.trim()}”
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
                <>
                  <div className="mt-4 space-y-2.5 sm:grid sm:grid-cols-2 sm:gap-3 sm:space-y-0">
                    {pagedOutlets.map((o) => {
                      const offerCount = o.coupons?.length ?? 0
                      const location = [o.city, o.state].filter(Boolean).join(', ')
                      const thumb = o.coverImage || o.logo || null
                      return (
                        <article
                          key={o.id}
                          className="mem-outlet-card group flex overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_6px_18px_rgba(15,23,42,.04)] transition duration-300 hover:border-slate-300 hover:shadow-[0_12px_28px_rgba(15,23,42,.08)]"
                        >
                          <div className="relative w-[88px] shrink-0 self-stretch bg-slate-100 sm:w-[108px]">
                            {thumb ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={thumb}
                                alt=""
                                className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-[1.03]"
                              />
                            ) : (
                              <div className="flex size-full min-h-[88px] items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200">
                                <Store className="size-6 text-slate-300" />
                              </div>
                            )}
                            {o.category?.name ? (
                              <span className="absolute left-1.5 top-1.5 max-w-[76px] truncate rounded-md bg-white/95 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-[var(--redeem-red)] shadow-sm">
                                {o.category.name}
                              </span>
                            ) : null}
                          </div>
                          <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 p-3">
                            <div className="min-w-0">
                              <p className="truncate font-display text-[15px] font-extrabold leading-tight text-slate-950">
                                {o.businessName}
                              </p>
                              <p className="mt-1 flex items-center gap-1 text-[11px] text-slate-500">
                                <MapPin className="size-3 shrink-0 text-[var(--redeem-red)]" />
                                <span className="truncate">
                                  {location || o.address || 'Location TBA'}
                                </span>
                              </p>
                              <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500">
                                <Ticket className="size-3 shrink-0 text-[var(--redeem-red)]" />
                                {offerCount > 0
                                  ? `${offerCount} offer${offerCount === 1 ? '' : 's'}`
                                  : 'No offers yet'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setDetailOffer(null)
                                setDetailOutlet(o)
                              }}
                              className="inline-flex h-9 w-full items-center justify-center gap-1 rounded-xl bg-[var(--redeem-red)] text-xs font-bold text-white transition hover:bg-[#e3212a]"
                            >
                              {hasMembership ? 'Claim offers' : 'View details'}
                              <ChevronRight className="size-3.5" />
                            </button>
                          </div>
                        </article>
                      )
                    })}
                  </div>

                  {outletPageCount > 1 ? (
                    <div className="mt-4 flex items-center justify-between gap-3">
                      <p className="text-[11px] font-semibold text-slate-500">
                        {(safeOutletPage - 1) * OUTLETS_PAGE_SIZE + 1}–
                        {Math.min(
                          safeOutletPage * OUTLETS_PAGE_SIZE,
                          filteredOutlets.length,
                        )}{' '}
                        of {filteredOutlets.length}
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={safeOutletPage <= 1}
                          onClick={() => {
                            setOutletPage((p) => Math.max(1, p - 1))
                            document
                              .getElementById('member-outlets')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                          }}
                          className="grid size-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label="Previous outlets"
                        >
                          <ChevronLeft className="size-4" />
                        </button>
                        {Array.from({ length: outletPageCount }, (_, i) => i + 1)
                          .filter((page) => {
                            if (outletPageCount <= 5) return true
                            return (
                              page === 1 ||
                              page === outletPageCount ||
                              Math.abs(page - safeOutletPage) <= 1
                            )
                          })
                          .map((page, idx, arr) => {
                            const prev = arr[idx - 1]
                            const showGap = prev != null && page - prev > 1
                            return (
                              <span key={page} className="contents">
                                {showGap ? (
                                  <span className="px-0.5 text-xs text-slate-400">
                                    …
                                  </span>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOutletPage(page)
                                    document
                                      .getElementById('member-outlets')
                                      ?.scrollIntoView({
                                        behavior: 'smooth',
                                        block: 'start',
                                      })
                                  }}
                                  className={`grid size-9 place-items-center rounded-xl text-xs font-bold transition ${
                                    page === safeOutletPage
                                      ? 'bg-[var(--redeem-red)] text-white'
                                      : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                                  }`}
                                  aria-label={`Page ${page}`}
                                  aria-current={
                                    page === safeOutletPage ? 'page' : undefined
                                  }
                                >
                                  {page}
                                </button>
                              </span>
                            )
                          })}
                        <button
                          type="button"
                          disabled={safeOutletPage >= outletPageCount}
                          onClick={() => {
                            setOutletPage((p) =>
                              Math.min(outletPageCount, p + 1),
                            )
                            document
                              .getElementById('member-outlets')
                              ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
                          }}
                          className="grid size-9 place-items-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-40"
                          aria-label="Next outlets"
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </section>

            <div
              className={`fixed inset-x-0 bottom-[calc(3.6rem+env(safe-area-inset-bottom))] z-40 px-3.5 transition duration-300 lg:hidden ${
                showStickyBuy
                  ? 'translate-y-0 opacity-100'
                  : 'pointer-events-none translate-y-3 opacity-0'
              }`}
            >
              <button
                type="button"
                disabled={buyingId === activePlan.id || loading || !showStickyBuy}
                onClick={() => startPurchase(activePlan.id)}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--redeem-red)] text-sm font-bold text-white shadow-[0_12px_32px_rgba(255,48,56,.4)] disabled:opacity-60"
              >
                {buyingId === activePlan.id ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <>
                    Get membership · {formatPrice(activePlan.price)}
                    <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </div>
          </div>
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

function offerDiscountLabel(c: OutletCoupon) {
  if (c.couponType === 'PERCENTAGE') return `${c.discountValue}% off`
  if (c.couponType === 'BOGO') return 'Buy 1 Get 1'
  if (c.discountValue != null && Number(c.discountValue) > 0) {
    return `₹${c.discountValue} off`
  }
  return c.couponType || 'Special offer'
}

function OutletDetailsPage({
  outlet,
  offer,
  hasMembership,
  claimingId,
  claimStateByCouponId,
  onBack,
  onSelectOffer,
  onClaim,
  onShowQr,
  onNeedMembership,
}: {
  outlet: PartnerOutlet
  offer: OutletCoupon | null
  hasMembership: boolean
  claimingId: string | null
  claimStateByCouponId: Record<string, OfferClaimState>
  onBack: () => void
  onSelectOffer: (c: OutletCoupon) => void
  onClaim: (c: OutletCoupon) => void
  onShowQr: (c: OutletCoupon) => void
  onNeedMembership: () => void
}) {
  const coupons = (outlet.coupons ?? []).filter(
    (c) => !c.isWelcomeCoupon && c.membershipRequired !== false,
  )
  const thumb = outlet.coverImage || outlet.logo || null
  const location = [outlet.address, outlet.city, outlet.state, outlet.pincode]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="relative pb-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-600 shadow-[0_4px_14px_rgba(15,23,42,.05)] ring-1 ring-slate-200/80 transition hover:text-slate-950"
      >
        ← {offer ? 'Back to offers' : 'Back to membership'}
      </button>

      {!offer ? (
        <>
          <div className="relative mt-5 overflow-hidden rounded-[1.35rem] border border-slate-200/90 bg-[#0a0d10] text-white shadow-[0_14px_36px_rgba(15,23,42,.08)] sm:rounded-[1.5rem]">
            <div className="relative aspect-[16/9] max-h-56 overflow-hidden sm:max-h-72 sm:aspect-[21/9]">
              {thumb ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={thumb}
                  alt=""
                  className="size-full object-cover opacity-80"
                />
              ) : (
                <div className="flex size-full items-center justify-center bg-gradient-to-br from-slate-800 to-slate-950">
                  <Store className="size-12 text-white/25" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0a0d10] via-[#0a0d10]/35 to-transparent" />
            </div>
            <div className="relative -mt-16 px-4 pb-5 sm:px-6 sm:pb-6">
              {outlet.category?.name ? (
                <span className="inline-flex rounded-full bg-[var(--redeem-red)]/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#ff8a95]">
                  {outlet.category.name}
                </span>
              ) : null}
              <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
                {outlet.businessName}
              </h1>
              <p className="mt-3 flex items-start gap-2 text-sm text-white/70">
                <MapPin className="mt-0.5 size-4 shrink-0 text-[var(--redeem-red)]" />
                {location || 'Address coming soon'}
              </p>
              <p className="mt-2 flex items-start gap-2 text-sm text-white/70">
                <Clock3 className="mt-0.5 size-4 shrink-0 text-[var(--redeem-red)]" />
                <span>
                  {formatHours(outlet.openingInfo)}
                  {outlet.openingInfo?.note ? (
                    <span className="mt-0.5 block text-xs text-white/45">
                      {outlet.openingInfo.note}
                    </span>
                  ) : null}
                </span>
              </p>
            </div>
          </div>

          <div className="mt-6 flex items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-extrabold text-slate-950 sm:text-2xl">
                Offers
              </h2>
            </div>
            <span className="rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--redeem-red)]">
              {coupons.length} offers
            </span>
          </div>

          {coupons.length === 0 ? (
            <div className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-500">
              No offers published for this outlet yet.
            </div>
          ) : (
            <ul className="mt-4 grid gap-3 sm:grid-cols-2">
              {coupons.map((c) => {
                const until = c.validUntil
                  ? new Date(c.validUntil).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })
                  : null
                const st = claimStateByCouponId[c.id]
                const ready = st?.claim?.status === 'ACTIVE'
                const used = st?.used ?? 0
                const rem = st?.remaining
                const statusLine = ready
                  ? 'Ready · Show QR'
                  : rem != null && rem <= 0 && used > 0
                    ? 'All uses redeemed'
                    : used > 0 && (rem == null || rem > 0)
                      ? 'Claim again available'
                      : null
                return (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => onSelectOffer(c)}
                      className="group flex h-full w-full flex-col rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-[0_8px_24px_rgba(15,23,42,.04)] transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_14px_32px_rgba(15,23,42,.08)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display text-base font-extrabold text-slate-950">
                          {c.title}
                        </p>
                        <ChevronRight className="mt-0.5 size-4 shrink-0 text-slate-300 transition group-hover:text-[var(--redeem-red)]" />
                      </div>
                      <p className="mt-1.5 text-sm font-bold text-[var(--redeem-red)]">
                        {offerDiscountLabel(c)}
                      </p>
                      {c.shortDescription ? (
                        <p className="mt-2 line-clamp-2 flex-1 text-xs leading-5 text-slate-500">
                          {c.shortDescription}
                        </p>
                      ) : (
                        <span className="flex-1" />
                      )}
                      <p className="mt-3 text-[11px] font-semibold text-slate-600">
                        {c.brochurePack ||
                          (c.brochureCount != null
                            ? `${c.brochureCount} uses / member`
                            : 'Included with membership')}
                        {until ? ` · till ${until}` : ''}
                      </p>
                      {statusLine ? (
                        <p className="mt-1 text-[11px] font-bold text-emerald-700">
                          {statusLine}
                        </p>
                      ) : null}
                      <span className="mt-3 inline-flex h-10 items-center justify-center rounded-xl bg-[#0a0d10] text-xs font-bold text-white">
                        View details
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      ) : (
        <div className="mt-5">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)]">
            Offer details
          </p>
          <h1 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            {offer.title}
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            at{' '}
            <span className="font-semibold text-slate-800">
              {outlet.businessName}
            </span>
          </p>

          <div className="mt-5">
            <OfferDetailBody
              offer={offer}
              hasMembership={hasMembership}
              claimingId={claimingId}
              claimState={claimStateByCouponId[offer.id]}
              onClaim={() => onClaim(offer)}
              onShowQr={() => onShowQr(offer)}
              onNeedMembership={onNeedMembership}
            />
          </div>
        </div>
      )}
    </div>
  )
}

function OfferDetailBody({
  offer,
  hasMembership,
  claimingId,
  claimState,
  onClaim,
  onShowQr,
  onNeedMembership,
}: {
  offer: OutletCoupon
  hasMembership: boolean
  claimingId: string | null
  claimState?: OfferClaimState
  onClaim: () => void
  onShowQr: () => void
  onNeedMembership: () => void
}) {
  const until = offer.validUntil
    ? new Date(offer.validUntil).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : null
  const from = offer.validFrom
    ? new Date(offer.validFrom).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : null

  const used = claimState?.used ?? 0
  const remaining = claimState?.remaining
  const activeClaim = claimState?.claim?.status === 'ACTIVE'
  const canClaimMore =
    remaining == null ? !activeClaim : remaining > 0 && !activeClaim
  const allUsed =
    typeof remaining === 'number' &&
    remaining <= 0 &&
    !activeClaim &&
    used > 0

  const usesLabel =
    claimState?.totalQuota != null
      ? activeClaim
        ? `${used} of ${claimState.totalQuota} used · ready to show`
        : used > 0
          ? `${used} of ${claimState.totalQuota} used${
              remaining != null && remaining > 0 ? ` · ${remaining} left` : ''
            }`
          : `${claimState.totalQuota} uses`
      : offer.brochurePack ||
        (offer.brochureCount != null
          ? `${offer.brochureCount} uses`
          : offer.perUserLimit
            ? `${offer.perUserLimit} uses`
            : '—')

  return (
    <div className="space-y-3 pb-24 sm:space-y-4 sm:pb-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="font-display text-2xl font-extrabold text-[var(--redeem-red)]">
          {offerDiscountLabel(offer)}
        </p>
        {offer.shortDescription || offer.description ? (
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {offer.shortDescription || offer.description}
          </p>
        ) : null}
      </div>

      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-100">
          <dt className="font-bold uppercase tracking-wider text-slate-400">
            Per member
          </dt>
          <dd className="mt-1 font-semibold text-slate-900">{usesLabel}</dd>
        </div>
        <div className="rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-100">
          <dt className="font-bold uppercase tracking-wider text-slate-400">
            Valid till
          </dt>
          <dd className="mt-1 font-semibold text-slate-900">{until || '—'}</dd>
        </div>
        {from ? (
          <div className="col-span-2 rounded-xl bg-white px-3 py-2.5 ring-1 ring-slate-100">
            <dt className="font-bold uppercase tracking-wider text-slate-400">
              Starts
            </dt>
            <dd className="mt-1 font-semibold text-slate-900">{from}</dd>
          </div>
        ) : null}
      </dl>

      {(offer.ruleSummary?.length ?? 0) > 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Rules
          </p>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
            {offer.ruleSummary!.map((r) => (
              <li key={r} className="flex gap-2">
                <span className="mt-2 size-1 shrink-0 rounded-full bg-[var(--redeem-red)]" />
                {r}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {offer.redemptionRules ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            How to redeem
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            {offer.redemptionRules}
          </p>
        </div>
      ) : null}

      {offer.termsConditions ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Terms
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {offer.termsConditions}
          </p>
        </div>
      ) : null}

      {offer.notes ? (
        <p className="text-xs text-slate-400">Note: {offer.notes}</p>
      ) : null}

      {/* Sticky CTA on mobile */}
      <div className="fixed inset-x-0 bottom-[calc(3.6rem+env(safe-area-inset-bottom))] z-40 border-t border-slate-200 bg-white/95 px-3.5 py-3 backdrop-blur sm:static sm:z-auto sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        {!hasMembership ? (
          <button
            type="button"
            onClick={onNeedMembership}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white"
          >
            Get membership to claim
            <ArrowRight className="size-4" />
          </button>
        ) : activeClaim ? (
          <button
            type="button"
            onClick={onShowQr}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white text-sm font-bold text-slate-900"
          >
            Show QR
            <Ticket className="size-4" />
          </button>
        ) : canClaimMore ? (
          <button
            type="button"
            disabled={claimingId === offer.id}
            onClick={onClaim}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white disabled:opacity-60"
          >
            {claimingId === offer.id ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <>
                {used > 0 ? 'Claim again' : 'Claim'}
                <Ticket className="size-4" />
              </>
            )}
          </button>
        ) : allUsed ? (
          <div className="flex h-12 w-full items-center justify-center rounded-xl bg-slate-100 text-sm font-bold text-slate-600">
            All uses redeemed
          </div>
        ) : (
          <button
            type="button"
            disabled={claimingId === offer.id}
            onClick={onClaim}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white disabled:opacity-60"
          >
            {claimingId === offer.id ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <>
                Claim
                <Ticket className="size-4" />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  )
}
