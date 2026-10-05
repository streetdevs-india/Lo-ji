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
import { buildRedeemQrPayload, parseOfferRules } from '@/lib/offer-rules'
import {
  api,
  MEMBERSHIP_PLANS,
  type MembershipPlanKey,
} from '@/lib/redeem'

gsap.registerPlugin(useGSAP)

const OUTLETS_PAGE_SIZE = 4

/** Short paywall-style benefits (homepage / Blinkist-style clarity) */
const MEMBER_CARD_BENEFITS = [
  'Special offers at partner outlets',
  'Exclusive member deals',
  'Selected complimentary experiences',
  'New offers every month',
  'Food, Fun, Lifestyle & more',
] as const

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
  displayPrice?: number
  gstInclusive?: boolean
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
  displayPrice?: number | null
  gstInclusive?: boolean | null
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
  category?: { name: string; slug?: string } | null
  brand?: { name: string } | null
  coupons?: OutletCoupon[]
}

/** Same cover fallbacks as homepage Partner Outlets */
const COVER_BY_CATEGORY: Record<string, string> = {
  'food-dining':
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
  food: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
  fashion:
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=900&q=80',
  beauty:
    'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=80',
  shopping:
    'https://images.unsplash.com/photo-1441984904996-e0b2414b4ee7?auto=format&fit=crop&w=900&q=80',
  travel:
    'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=900&q=80',
  electronics:
    'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=900&q=80',
}

const DEFAULT_COVER =
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80'

function outletCover(o: PartnerOutlet) {
  if (o.coverImage) return o.coverImage
  const raw = (o.category?.slug ?? o.category?.name ?? '').toLowerCase()
  const slug = raw
    .replace(/&/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
  if (COVER_BY_CATEGORY[slug]) return COVER_BY_CATEGORY[slug]
  if (raw.includes('food')) return COVER_BY_CATEGORY.food
  if (raw.includes('fashion')) return COVER_BY_CATEGORY.fashion
  if (raw.includes('beauty')) return COVER_BY_CATEGORY.beauty
  if (raw.includes('shop')) return COVER_BY_CATEGORY.shopping
  if (raw.includes('travel')) return COVER_BY_CATEGORY.travel
  if (raw.includes('electron')) return COVER_BY_CATEGORY.electronics
  return DEFAULT_COVER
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
  const display =
    (p as Plan).displayPrice ??
    num(p.pricing?.displayPrice) ??
    num(benefits?.displayPrice)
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
  const gstInclusive = Boolean(
    (p as Plan).gstInclusive ??
      p.pricing?.gstInclusive ??
      benefits?.gstInclusive ??
      tier === 'regular',
  )
  const showPrice =
    display ??
    (tier === 'intro' ? base : total) ??
    base ??
    total
  const gstPoints =
    showPrice != null
      ? tier === 'intro'
        ? [
            `Intro ₹${showPrice} + GST — 48h after free claim`,
            `GST added at payment`,
            'Valid for 1 full year from activation',
            'Partner outlets + outlet-wise coupons included',
          ]
        : [
            `₹${showPrice} incl. GST`,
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
        ? '48h intro price'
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
    displayPrice: showPrice,
    gstInclusive,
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
      <main className="relative min-h-screen overflow-x-hidden bg-[#f6f7f9] pt-[4.25rem] pb-[calc(7.5rem+env(safe-area-inset-bottom))] sm:pt-20 sm:pb-[calc(8.5rem+env(safe-area-inset-bottom))] lg:pb-28">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[280px] bg-[radial-gradient(ellipse_at_top,rgba(255,48,56,.07),transparent_55%)] sm:h-[320px]"
        />
        <div className="relative mx-auto w-full max-w-lg px-3 sm:max-w-xl sm:px-4 md:max-w-5xl md:px-5 lg:max-w-6xl">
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
                {/* Membership poster — black + brand pink (original look) */}
                <div className="mem-plan-card relative mt-0.5 overflow-hidden rounded-[1.25rem] bg-[#0a0d10] p-3.5 text-white shadow-[0_16px_40px_rgba(15,23,42,.2)] sm:mt-2 sm:rounded-[1.6rem] sm:p-6 sm:shadow-[0_20px_48px_rgba(15,23,42,.22)]">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -right-14 -top-16 h-44 w-44 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.35),transparent_68%)] sm:-right-16 sm:-top-20 sm:h-52 sm:w-52"
                  />
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -bottom-14 -left-8 h-36 w-36 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,.08),transparent_70%)] sm:-bottom-16 sm:-left-10 sm:h-40 sm:w-40"
                  />

                  <div className="relative flex items-start justify-between gap-2.5 sm:gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-white/45 sm:text-[10px]">
                        Annual pass
                      </p>
                      <h1 className="mt-1 font-display text-[1.2rem] font-extrabold leading-tight tracking-tight sm:mt-1.5 sm:text-3xl">
                        {activeMeta.name}
                      </h1>
                      <p className="mt-1 text-[12px] leading-snug text-white/65 sm:mt-1.5 sm:text-[13px]">
                        More Experiences. More Happiness.
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/80 ring-1 ring-white/15 sm:px-2.5 sm:py-1 sm:text-[10px]">
                      {activeMeta.tag}
                    </span>
                  </div>

                  <div className="relative mt-4 flex flex-wrap items-end gap-x-2 gap-y-0.5 sm:mt-5">
                    <p className="font-display text-[1.75rem] font-extrabold leading-none tracking-tight sm:text-5xl">
                      {formatPrice(
                        activePlan.displayPrice ??
                          (activePlan.pricing?.tier === 'intro'
                            ? activePlan.basePrice
                            : activePlan.totalPayable) ??
                          activeMeta.price ??
                          activePlan.price,
                      )}
                    </p>
                    <span className="pb-0.5 text-[13px] text-white/50 sm:pb-1.5 sm:text-sm">
                      {activeMeta.period}
                    </span>
                    {activePlan.pricing?.tier === 'intro' ||
                    activePlan.gstInclusive === false ? (
                      <span className="pb-1 text-[10px] font-semibold uppercase tracking-wide text-white/40 sm:pb-2 sm:text-[11px]">
                        + GST
                      </span>
                    ) : (
                      <span className="pb-1 text-[10px] font-semibold uppercase tracking-wide text-white/40 sm:pb-2 sm:text-[11px]">
                        incl. GST
                      </span>
                    )}
                  </div>

                  {activePlan.pricing?.tier === 'intro' ? (
                    <p className="relative mt-2 rounded-lg bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-semibold leading-snug text-emerald-200 ring-1 ring-emerald-400/25 sm:px-3 sm:py-2 sm:text-xs">
                      Intro price for{' '}
                      {activePlan.pricing.hoursRemaining != null
                        ? `${Math.max(1, Math.ceil(activePlan.pricing.hoursRemaining))}h`
                        : '48h'}{' '}
                      after free claim · then{' '}
                      {formatPrice(activePlan.pricing.regularBase ?? 1500)}{' '}
                      incl. GST
                    </p>
                  ) : activePlan.pricing?.welcomeClaimedAt ? (
                    <p className="relative mt-2 text-[11px] leading-snug text-white/45 sm:text-xs">
                      Intro window ended · ₹1500 incl. GST
                    </p>
                  ) : (
                    <p className="relative mt-2 text-[11px] leading-snug text-white/45 sm:text-xs">
                      Claim free welcome first to unlock ₹999 intro (48h)
                    </p>
                  )}

                  {activePlan.pricing?.tier === 'intro' ? (
                    <p className="relative mt-1.5 text-[10px] text-white/40 sm:text-[11px]">
                      +{activePlan.gstPercent ?? 18}% GST at checkout
                    </p>
                  ) : null}

                  <ul className="relative mt-4 space-y-2 border-t border-white/10 pt-3.5 sm:mt-5 sm:space-y-2.5 sm:pt-4">
                    {(activeMeta.points?.length
                      ? activeMeta.points
                      : MEMBER_CARD_BENEFITS
                    ).map((pt) => (
                      <li
                        key={pt}
                        className="flex items-start gap-2 text-[12px] leading-snug text-white/75 sm:gap-2.5 sm:text-[13px] sm:leading-5"
                      >
                        <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--redeem-red)]/20 sm:size-5">
                          <Check
                            className="size-2.5 text-[var(--redeem-red)] sm:size-3"
                            strokeWidth={3}
                          />
                        </span>
                        {pt}
                      </li>
                    ))}
                  </ul>

                  <div className="relative mt-4 sm:mt-5">
                    <button
                      ref={buyCtaRef}
                      type="button"
                      disabled={buyingId === activePlan.id || loading}
                      onClick={() => startPurchase(activePlan.id)}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-3 text-[12px] font-bold text-white shadow-[0_12px_28px_rgba(255,48,56,.35)] transition hover:bg-[#e3212a] disabled:opacity-60 sm:h-12 sm:gap-2 sm:text-sm"
                    >
                      {buyingId === activePlan.id ? (
                        <Loader2 className="size-3.5 animate-spin sm:size-4" />
                      ) : (
                        <>
                          <span className="truncate">
                            Get membership ·{' '}
                            {formatPrice(
                              activePlan.displayPrice ??
                                (activePlan.pricing?.tier === 'intro'
                                  ? activePlan.basePrice
                                  : activePlan.totalPayable) ??
                                activePlan.price,
                            )}
                            {activePlan.pricing?.tier === 'intro' ||
                            activePlan.gstInclusive === false
                              ? ' + GST'
                              : ''}
                          </span>
                          <ArrowRight className="size-3.5 shrink-0 sm:size-4" />
                        </>
                      )}
                    </button>
                    <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[11px] text-white/45 sm:mt-3 sm:text-xs">
                      <ShieldCheck className="size-3.5 text-emerald-400" />
                      Secure checkout via Razorpay
                    </p>
                  </div>
                </div>
              </>
            )}

            <section id="member-outlets" className="relative mt-6 scroll-mt-24 sm:mt-10">
              <div className="mem-outlet-head flex items-end justify-between gap-2.5 sm:gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-[1.15rem] font-extrabold tracking-tight text-slate-950 sm:text-2xl">
                    {hasMembership ? 'Claim at outlets' : 'Partner outlets'}
                  </h2>
                  <p className="mt-0.5 text-[13px] text-slate-500 sm:mt-1 sm:text-sm">
                    {hasMembership
                      ? 'Pick an outlet → open offer → claim QR'
                      : planOutlets.length > 0
                        ? `${planOutlets.length} places included with membership`
                        : 'Partners go live with your city soon'}
                  </p>
                </div>
                {filteredOutlets.length > 0 ? (
                  <span className="mb-0.5 shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                    {filteredOutlets.length}
                  </span>
                ) : null}
              </div>

              {planOutlets.length > 0 ? (
                <div className="mem-outlet-head relative mt-3 sm:mt-4">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400 sm:left-3.5" />
                  <input
                    type="search"
                    value={outletQuery}
                    onChange={(e) => setOutletQuery(e.target.value)}
                    placeholder="Search city, outlet or category"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-10 text-[13px] text-slate-900 shadow-[0_6px_20px_rgba(15,23,42,.04)] outline-none transition placeholder:text-slate-400 focus:border-[var(--redeem-red)]/40 focus:ring-2 focus:ring-[var(--redeem-red)]/15 sm:h-11 sm:rounded-2xl sm:pl-10 sm:text-sm"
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
                <div className="mt-3.5 grid grid-cols-1 gap-2.5 sm:mt-4 sm:grid-cols-2 sm:gap-3 md:grid-cols-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
                    >
                      <div className="aspect-[16/10] animate-pulse bg-slate-100 sm:aspect-[16/9]" />
                      <div className="space-y-2 p-3">
                        <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                        <div className="h-3 w-1/2 animate-pulse rounded bg-slate-100" />
                        <div className="h-9 animate-pulse rounded-xl bg-slate-100" />
                      </div>
                    </div>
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
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:grid-cols-2 sm:gap-3.5 md:grid-cols-3">
                    {pagedOutlets.map((o) => {
                      const offerCount = o.coupons?.length ?? 0
                      const hours = formatHours(o.openingInfo)
                      return (
                        <article
                          key={o.id}
                          className="mem-outlet-card group overflow-hidden rounded-[0.95rem] border border-slate-200/90 bg-white shadow-[0_6px_18px_rgba(15,23,42,.04)] transition duration-300 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_12px_28px_rgba(15,23,42,.08)] sm:rounded-2xl"
                        >
                          <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 sm:aspect-[16/9]">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={outletCover(o)}
                              alt={o.businessName}
                              className="size-full object-cover transition duration-500 group-hover:scale-[1.04]"
                              loading="lazy"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
                            <span className="absolute left-1.5 top-1.5 max-w-[60%] truncate rounded-md bg-white/95 px-1 py-0.5 text-[7px] font-bold uppercase tracking-wide text-[var(--redeem-red)] shadow-sm sm:left-2.5 sm:top-2.5 sm:max-w-none sm:px-2 sm:text-[10px]">
                              {o.category?.name || 'Outlet'}
                            </span>
                            {o.city ? (
                              <span className="absolute right-1.5 top-1.5 rounded-md bg-black/55 px-1 py-0.5 text-[7px] font-bold uppercase tracking-wide text-white backdrop-blur-sm sm:right-2.5 sm:top-2.5 sm:px-2 sm:text-[10px]">
                                {o.city}
                              </span>
                            ) : null}
                            {o.logo ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={o.logo}
                                alt=""
                                className="absolute bottom-1.5 left-1.5 size-6 rounded-md border-2 border-white object-cover shadow-md sm:bottom-2.5 sm:left-2.5 sm:size-8 sm:rounded-lg"
                              />
                            ) : null}
                            <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/55 px-1 py-0.5 text-[7px] font-bold text-white backdrop-blur-sm sm:bottom-2.5 sm:right-2.5 sm:px-2 sm:text-[10px]">
                              {offerCount > 0
                                ? `${offerCount} offer${offerCount === 1 ? '' : 's'}`
                                : 'Soon'}
                            </span>
                          </div>
                          <div className="p-2 sm:p-3.5">
                            <h3 className="line-clamp-1 font-display text-[11px] font-extrabold tracking-tight text-slate-950 sm:text-[15px]">
                              {o.businessName}
                            </h3>
                            {o.brand?.name ? (
                              <p className="mt-0.5 truncate text-[10px] font-medium text-slate-400 sm:text-[11px]">
                                {o.brand.name}
                              </p>
                            ) : null}
                            <p className="mt-1 flex items-start gap-1 text-[10px] leading-snug text-slate-600 sm:mt-2 sm:gap-1.5 sm:text-[12px]">
                              <MapPin className="mt-0.5 size-3 shrink-0 text-[var(--redeem-red)] sm:size-3.5" />
                              <span className="line-clamp-2">
                                {[o.address, o.city, o.state]
                                  .filter(Boolean)
                                  .join(', ') || 'Location not listed'}
                              </span>
                            </p>
                            <p className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500 sm:mt-1.5 sm:gap-1.5 sm:text-[11px]">
                              <Clock3 className="size-3 shrink-0 text-[var(--redeem-red)] sm:size-3.5" />
                              <span className="truncate">{hours}</span>
                            </p>
                            <button
                              type="button"
                              onClick={() => {
                                setDetailOffer(null)
                                setDetailOutlet(o)
                              }}
                              className="mt-2 inline-flex h-8 w-full items-center justify-center gap-0.5 rounded-lg bg-[var(--redeem-red)] text-[10px] font-bold text-white transition hover:bg-[#e3212a] sm:mt-3 sm:h-10 sm:gap-1 sm:rounded-xl sm:text-xs"
                            >
                              {hasMembership ? 'Claim' : 'Details'}
                              <ChevronRight className="size-3 sm:size-3.5" />
                            </button>
                          </div>
                        </article>
                      )
                    })}
                  </div>

                  {outletPageCount > 1 ? (
                    <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 sm:mt-4 sm:gap-3">
                      <p className="text-[10px] font-semibold text-slate-500 sm:text-[11px]">
                        {(safeOutletPage - 1) * OUTLETS_PAGE_SIZE + 1}–
                        {Math.min(
                          safeOutletPage * OUTLETS_PAGE_SIZE,
                          filteredOutlets.length,
                        )}{' '}
                        of {filteredOutlets.length}
                      </p>
                      <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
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
              className={`fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 px-3 transition duration-300 sm:px-3.5 lg:hidden ${
                showStickyBuy
                  ? 'translate-y-0 opacity-100'
                  : 'pointer-events-none translate-y-3 opacity-0'
              }`}
            >
              <button
                type="button"
                disabled={buyingId === activePlan.id || loading || !showStickyBuy}
                onClick={() => startPurchase(activePlan.id)}
                className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-3 text-[12px] font-bold text-white shadow-[0_12px_32px_rgba(255,48,56,.4)] disabled:opacity-60 sm:h-12 sm:rounded-2xl sm:gap-2 sm:text-sm"
              >
                {buyingId === activePlan.id ? (
                  <Loader2 className="size-3.5 animate-spin sm:size-4" />
                ) : (
                  <>
                    <span className="truncate">
                      Get membership ·{' '}
                      {formatPrice(
                        activePlan.displayPrice ??
                          (activePlan.pricing?.tier === 'intro'
                            ? activePlan.basePrice
                            : activePlan.totalPayable) ??
                          activePlan.price,
                      )}
                      {activePlan.pricing?.tier === 'intro' ||
                      activePlan.gstInclusive === false
                        ? ' + GST'
                        : ''}
                    </span>
                    <ArrowRight className="size-3.5 shrink-0 sm:size-4" />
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
  const rules = parseOfferRules(c.offerRules)
  const type = (c.couponType || '').toUpperCase()

  if (
    type === 'PERCENTAGE' ||
    type === 'PERCENT' ||
    rules.discountPercent != null ||
    rules.uiOfferType === 'percentage'
  ) {
    const pct = rules.discountPercent ?? Number(c.discountValue)
    if (Number.isFinite(pct)) return `${pct}% off`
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
    const v = rules.complimentaryValue ?? Number(c.discountValue)
    return Number.isFinite(v) && v > 0 ? `₹${v} free` : 'Complimentary'
  }

  if (type === 'GIFT_CERTIFICATE' || type === 'FIXED_AMOUNT') {
    const v = rules.discountAmount ?? Number(c.discountValue)
    return Number.isFinite(v) && v > 0 ? `₹${v} off` : 'Gift certificate'
  }

  // Package / custom (e.g. romantic dinner at ₹1199 — not "off")
  if (type === 'CUSTOM' || type === 'PACKAGE') {
    const label = rules.customOfferLabel || ''
    if (/party|birthday|anniversary|kitty|percent|%/i.test(label + (c.title || '') + (c.shortDescription || ''))) {
      const pct = Number(c.discountValue)
      if (Number.isFinite(pct) && pct > 0 && pct <= 100) return `${pct}% off`
    }
    if (c.discountValue != null && Number(c.discountValue) > 0) {
      return `₹${c.discountValue}`
    }
    return label || 'Special offer'
  }

  if (c.discountValue != null && Number(c.discountValue) > 0) {
    return `₹${c.discountValue} off`
  }
  return c.couponType?.replace(/_/g, ' ') || 'Special offer'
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
  const thumb = outletCover(outlet)
  const location = [outlet.address, outlet.city, outlet.state, outlet.pincode]
    .filter(Boolean)
    .join(', ')

  return (
    <div className="relative pb-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-[13px] font-bold text-[var(--redeem-red)] transition hover:text-[#ff4580] sm:text-sm"
      >
        <ChevronLeft className="size-4 shrink-0" strokeWidth={2.75} />
        {offer ? 'Back to offers' : 'Back to membership'}
      </button>

      {!offer ? (
        <>
          <div className="relative mt-4 overflow-hidden rounded-[1.2rem] border border-white/8 bg-[#0b0e14] text-white shadow-[0_14px_36px_rgba(15,23,42,.18)] sm:mt-5 sm:rounded-[1.5rem]">
            <div className="relative aspect-[16/10] max-h-48 overflow-hidden sm:aspect-[21/9] sm:max-h-72">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={thumb}
                alt=""
                className="size-full object-cover opacity-85"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0b0e14] via-[#0b0e14]/35 to-transparent" />
            </div>
            <div className="relative -mt-12 px-3.5 pb-4 sm:-mt-16 sm:px-6 sm:pb-6">
              {outlet.category?.name ? (
                <span className="inline-flex rounded-full bg-[var(--redeem-red)]/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#ff8a95]">
                  {outlet.category.name}
                </span>
              ) : null}
              <h1 className="mt-2 font-display text-[1.15rem] font-extrabold leading-tight tracking-tight sm:text-3xl">
                {outlet.businessName}
              </h1>
              <p className="mt-2.5 flex items-start gap-2 text-[13px] leading-snug text-white/70 sm:mt-3 sm:text-sm">
                <MapPin className="mt-0.5 size-4 shrink-0 text-[var(--redeem-red)]" />
                <span>{location || 'Address not available yet'}</span>
              </p>
              <p className="mt-1.5 flex items-start gap-2 text-[13px] leading-snug text-white/70 sm:mt-2 sm:text-sm">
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
              <h2 className="font-display text-[1.05rem] font-extrabold text-slate-950 sm:text-2xl">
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
                      className="group flex h-full w-full flex-col rounded-[1.1rem] border border-slate-200 bg-white p-3 text-left shadow-[0_8px_24px_rgba(15,23,42,.04)] transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_14px_32px_rgba(15,23,42,.08)] sm:rounded-2xl sm:p-4"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-display text-[13px] font-extrabold text-slate-950 sm:text-base">
                          {c.title}
                        </p>
                        <ChevronRight className="mt-0.5 size-3.5 shrink-0 text-slate-300 transition group-hover:text-[var(--redeem-red)] sm:size-4" />
                      </div>
                      <p className="mt-1 text-[13px] font-bold text-[var(--redeem-red)] sm:mt-1.5 sm:text-sm">
                        {offerDiscountLabel(c)}
                      </p>
                      {c.shortDescription ? (
                        <p className="mt-1.5 line-clamp-2 flex-1 text-[11px] leading-4 text-slate-500 sm:mt-2 sm:text-xs sm:leading-5">
                          {c.shortDescription}
                        </p>
                      ) : (
                        <span className="flex-1" />
                      )}
                      <p className="mt-2.5 text-[11px] font-semibold text-slate-600 sm:mt-3">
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
                      <span className="mt-2.5 inline-flex h-9 items-center justify-center rounded-xl bg-[#0a0d10] text-[11px] font-bold text-white sm:mt-3 sm:h-10 sm:text-xs">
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
        <div className="mt-4 sm:mt-5">
          <OfferDetailBody
            offer={offer}
            outletName={outlet.businessName}
            outletCoverSrc={outletCover(outlet)}
            hasMembership={hasMembership}
            claimingId={claimingId}
            claimState={claimStateByCouponId[offer.id]}
            onClaim={() => onClaim(offer)}
            onShowQr={() => onShowQr(offer)}
            onNeedMembership={onNeedMembership}
          />
        </div>
      )}
    </div>
  )
}

function OfferDetailBody({
  offer,
  outletName,
  outletCoverSrc,
  hasMembership,
  claimingId,
  claimState,
  onClaim,
  onShowQr,
  onNeedMembership,
}: {
  offer: OutletCoupon
  outletName: string
  outletCoverSrc: string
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
  // Claim → Show QR (ACTIVE) → after redeem Claim Again (new code/QR)
  const canClaimMore =
    !activeClaim && (remaining == null || remaining > 0)
  const allUsed = !activeClaim && !canClaimMore && used > 0

  const usesShort =
    claimState?.totalQuota != null
      ? `${claimState.totalQuota} uses`
      : offer.brochureCount != null
        ? `${offer.brochureCount} uses`
        : offer.perUserLimit
          ? `${offer.perUserLimit} uses`
          : offer.brochurePack || 'Member'

  const usesDetail =
    claimState?.totalQuota != null
      ? activeClaim
        ? `${used} of ${claimState.totalQuota} used · ready to show`
        : used > 0
          ? `${used} of ${claimState.totalQuota} used${
              remaining != null && remaining > 0 ? ` · ${remaining} left` : ''
            }`
          : `${claimState.totalQuota} uses per member`
      : offer.brochurePack ||
        (offer.brochureCount != null
          ? `${offer.brochureCount} uses per member`
          : offer.perUserLimit
            ? `${offer.perUserLimit} uses per member`
            : 'Included with membership')

  const statusChip = activeClaim
    ? 'Ready · Show QR'
    : allUsed
      ? 'Fully used'
      : used > 0 && canClaimMore
        ? 'Claim again'
        : hasMembership
          ? 'Member offer'
          : 'Members only'

  return (
    <div className="space-y-3 pb-24 sm:space-y-4 sm:pb-4">
      {/* Hero — black + pink, same family as membership poster */}
      <div className="relative overflow-hidden rounded-[1.25rem] bg-[#0a0d10] text-white shadow-[0_16px_40px_rgba(15,23,42,.2)] sm:rounded-[1.45rem]">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={outletCoverSrc}
            alt=""
            className="size-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0a0d10] via-[#0a0d10]/88 to-[#0a0d10]/55" />
        </div>
        <div
          aria-hidden
          className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.4),transparent_68%)]"
        />

        <div className="relative z-10 p-3 sm:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--redeem-red)]/20 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#ff8a95] ring-1 ring-[var(--redeem-red)]/30">
              <Ticket className="size-3" />
              {statusChip}
            </span>
            <span className="inline-flex max-w-full items-center gap-1 truncate rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold text-white/80 ring-1 ring-white/15">
              <Store className="size-3 shrink-0" />
              <span className="truncate">{outletName}</span>
            </span>
          </div>

          <p className="mt-3 font-display text-[1.5rem] font-black leading-none tracking-tight text-white sm:mt-4 sm:text-[2.5rem]">
            <span className="bg-gradient-to-r from-white via-white to-[#ff8a95] bg-clip-text text-transparent">
              {offerDiscountLabel(offer)}
            </span>
          </p>
          <h1 className="mt-1.5 font-display text-[0.95rem] font-extrabold leading-snug text-white sm:mt-2 sm:text-xl">
            {offer.title}
          </h1>
          {offer.shortDescription || offer.description ? (
            <p className="mt-1.5 max-w-xl text-[12px] leading-snug text-white/70 sm:mt-2 sm:text-sm sm:leading-6">
              {offer.shortDescription || offer.description}
            </p>
          ) : null}

          <dl className="mt-3 grid grid-cols-3 gap-1.5 sm:mt-5 sm:gap-2">
            <div className="rounded-lg bg-white/8 px-1.5 py-2 ring-1 ring-white/10 sm:rounded-xl sm:px-3 sm:py-2.5">
              <dt className="text-[8px] font-bold uppercase tracking-wider text-white/45 sm:text-[9px]">
                Per member
              </dt>
              <dd className="mt-0.5 text-[10px] font-bold leading-snug text-white sm:mt-1 sm:text-[13px]">
                {usesShort}
              </dd>
            </div>
            <div className="rounded-lg bg-white/8 px-1.5 py-2 ring-1 ring-white/10 sm:rounded-xl sm:px-3 sm:py-2.5">
              <dt className="text-[8px] font-bold uppercase tracking-wider text-white/45 sm:text-[9px]">
                Valid till
              </dt>
              <dd className="mt-0.5 text-[10px] font-bold leading-snug text-white sm:mt-1 sm:text-[13px]">
                {until || '—'}
              </dd>
            </div>
            <div className="rounded-lg bg-white/8 px-1.5 py-2 ring-1 ring-white/10 sm:rounded-xl sm:px-3 sm:py-2.5">
              <dt className="text-[8px] font-bold uppercase tracking-wider text-white/45 sm:text-[9px]">
                Starts
              </dt>
              <dd className="mt-0.5 text-[10px] font-bold leading-snug text-white sm:mt-1 sm:text-[13px]">
                {from || 'Now'}
              </dd>
            </div>
          </dl>

          {claimState?.totalQuota != null || used > 0 ? (
            <p className="mt-2.5 text-[11px] text-white/50 sm:text-xs">
              {usesDetail}
            </p>
          ) : null}
        </div>
      </div>

      {(offer.ruleSummary?.length ?? 0) > 0 ? (
        <div className="rounded-[1rem] border border-slate-200/90 bg-white p-3 shadow-[0_6px_18px_rgba(15,23,42,.04)] sm:rounded-2xl sm:p-4">
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-md bg-[var(--redeem-red)]/10 text-[var(--redeem-red)] sm:size-7 sm:rounded-lg">
              <Check className="size-3 sm:size-3.5" strokeWidth={3} />
            </span>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Offer rules
            </p>
          </div>
          <ul className="mt-2.5 space-y-1.5 sm:mt-3 sm:space-y-2">
            {offer.ruleSummary!.map((r) => (
              <li
                key={r}
                className="flex items-start gap-2 text-[12px] leading-snug text-slate-700 sm:gap-2.5 sm:text-sm"
              >
                <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-[var(--redeem-red)]/15">
                  <Check
                    className="size-2.5 text-[var(--redeem-red)]"
                    strokeWidth={3}
                  />
                </span>
                {r}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {offer.redemptionRules ? (
        <div className="rounded-[1rem] border border-slate-200/90 bg-white p-3 shadow-[0_6px_18px_rgba(15,23,42,.04)] sm:rounded-2xl sm:p-4">
          <div className="flex items-center gap-2">
            <span className="grid size-6 place-items-center rounded-md bg-slate-100 text-slate-600 sm:size-7 sm:rounded-lg">
              <Ticket className="size-3 sm:size-3.5" />
            </span>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              How to redeem
            </p>
          </div>
          <p className="mt-2 text-[12px] leading-snug text-slate-600 sm:mt-2.5 sm:text-sm sm:leading-6">
            {offer.redemptionRules}
          </p>
        </div>
      ) : null}

      {offer.termsConditions ? (
        <details className="group rounded-[1rem] border border-slate-200/90 bg-white p-3 open:pb-3 sm:rounded-2xl sm:p-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500 [&::-webkit-details-marker]:hidden">
            <span className="flex items-center gap-2">
              <span className="grid size-6 place-items-center rounded-md bg-slate-100 text-slate-600 sm:size-7 sm:rounded-lg">
                <ShieldCheck className="size-3 sm:size-3.5" />
              </span>
              Terms &amp; conditions
            </span>
            <ChevronRight className="size-3.5 text-slate-400 transition group-open:rotate-90 sm:size-4" />
          </summary>
          <p className="mt-2.5 text-[11px] leading-snug text-slate-500 sm:mt-3 sm:text-sm sm:leading-6">
            {offer.termsConditions}
          </p>
        </details>
      ) : null}

      {offer.notes ? (
        <p className="rounded-xl bg-amber-50 px-3 py-2 text-[12px] leading-snug text-amber-800 ring-1 ring-amber-100">
          Note: {offer.notes}
        </p>
      ) : null}

      {/* Sticky CTA on mobile */}
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 border-t border-slate-200/80 bg-white/95 px-3 py-2 backdrop-blur sm:static sm:z-auto sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
        {!hasMembership ? (
          <button
            type="button"
            onClick={onNeedMembership}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--redeem-red)] text-[12px] font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.3)] sm:h-12 sm:gap-2 sm:text-sm"
          >
            Get membership to claim
            <ArrowRight className="size-3.5 sm:size-4" />
          </button>
        ) : activeClaim ? (
          <button
            type="button"
            onClick={onShowQr}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#0a0d10] text-[12px] font-bold text-white sm:h-12 sm:gap-2 sm:text-sm"
          >
            Show QR at counter
            <Ticket className="size-3.5 sm:size-4" />
          </button>
        ) : canClaimMore ? (
          <button
            type="button"
            disabled={claimingId === offer.id}
            onClick={onClaim}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--redeem-red)] text-[12px] font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.3)] disabled:opacity-60 sm:h-12 sm:gap-2 sm:text-sm"
          >
            {claimingId === offer.id ? (
              <Loader2 className="size-3.5 animate-spin sm:size-4" />
            ) : (
              <>
                {used > 0 ? 'Claim again' : 'Claim this offer'}
                <Ticket className="size-3.5 sm:size-4" />
              </>
            )}
          </button>
        ) : allUsed ? (
          <div className="flex h-10 w-full items-center justify-center rounded-xl bg-slate-100 text-[12px] font-bold text-slate-600 sm:h-12 sm:text-sm">
            All uses redeemed
          </div>
        ) : (
          <button
            type="button"
            disabled={claimingId === offer.id}
            onClick={onClaim}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--redeem-red)] text-[12px] font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.3)] disabled:opacity-60 sm:h-12 sm:gap-2 sm:text-sm"
          >
            {claimingId === offer.id ? (
              <Loader2 className="size-3.5 animate-spin sm:size-4" />
            ) : (
              <>
                Claim this offer
                <Ticket className="size-3.5 sm:size-4" />
              </>
            )}
          </button>
        )}
      </div>
    </div>
  )
}
