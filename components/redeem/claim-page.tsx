'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  CalendarDays,
  Check,
  ChevronRight,
  Copy,
  Crown,
  Home,
  Info,
  Loader2,
  MapPin,
  QrCode,
  Ticket,
  Users,
} from 'lucide-react'
import { AuthModal } from '@/components/redeem/auth-modal'
import { AlreadyClaimedModal } from '@/components/redeem/already-claimed-modal'
import { CustomerNav, SiteFooter } from '@/components/redeem/chrome'
import { CouponPassModal } from '@/components/redeem/coupon-pass'
import { api } from '@/lib/redeem'
import { buildRedeemQrPayload } from '@/lib/offer-rules'

type ClaimView = {
  code: string
  qr: string
  title: string
  status: string
  outletName?: string
  outletCity?: string
  benefit?: string
  discountValue?: number | string
  couponType?: string
  image?: string | null
  validUntil?: string
}

type WelcomePreview = {
  id: string
  title: string
  shortDescription?: string | null
  benefit?: string
  discountValue?: number | string
  couponType?: string
  image?: string | null
  validUntil?: string
  ruleSummary?: string[]
  outlet?: {
    id?: string
    businessName?: string
    city?: string | null
    address?: string | null
    logo?: string | null
    coverImage?: string | null
  } | null
}

const FALLBACK_FOOD =
  'https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?auto=format&fit=crop&w=640&q=80'

function fmtDate(iso?: string | null) {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function CopyCodeButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code)
          setCopied(true)
          setTimeout(() => setCopied(false), 1600)
        } catch {
          /* ignore */
        }
      }}
      className="grid size-10 shrink-0 place-items-center rounded-xl bg-[var(--redeem-red)] text-white shadow-[0_8px_20px_rgba(255,48,56,.35)]"
      aria-label="Copy code"
    >
      {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
    </button>
  )
}

function GiftHeroArt() {
  return (
    <div className="relative mx-auto h-36 w-40 sm:h-40 sm:w-44" aria-hidden>
      <span className="absolute left-2 top-4 size-2.5 rotate-12 rounded-sm bg-[#ff2d6f]" />
      <span className="absolute right-4 top-8 size-2 rotate-45 rounded-sm bg-[#ffb020]" />
      <span className="absolute bottom-10 left-0 size-2 rounded-full bg-[#ff5a8a]" />
      <span className="absolute right-1 top-16 size-3 rotate-12 rounded-sm bg-[#ff6b4a]/90" />
      <span className="absolute bottom-6 right-2 size-2.5 -rotate-12 rounded-sm bg-[#ff2d6f]/80" />
      {/* gift box */}
      <div className="absolute bottom-2 left-1/2 w-28 -translate-x-1/2 sm:w-32">
        <div className="relative h-16 overflow-hidden rounded-xl bg-gradient-to-br from-[#1a1f28] to-[#0c1016] shadow-[0_16px_32px_rgba(0,0,0,.5)] ring-1 ring-white/10">
          <div className="absolute inset-y-0 left-1/2 w-4 -translate-x-1/2 bg-[var(--redeem-red)]" />
          <div className="absolute inset-x-0 top-0 h-3 bg-[var(--redeem-red)]" />
          <div className="absolute -top-3 left-1/2 size-6 -translate-x-1/2 rounded-full bg-[var(--redeem-red)] shadow-[0_0_16px_rgba(255,48,56,.5)]" />
          <div className="absolute -top-1 left-[calc(50%-14px)] h-3 w-3 rotate-45 bg-[var(--redeem-red)]" />
          <div className="absolute -top-1 left-[calc(50%+2px)] h-3 w-3 -rotate-45 bg-[var(--redeem-red)]" />
        </div>
      </div>
      {/* ticket */}
      <div className="absolute left-1 top-10 -rotate-12 rounded-lg bg-[#ffb020] px-2.5 py-1.5 shadow-lg">
        <p className="flex items-center gap-1 text-[9px] font-black uppercase tracking-wide text-[#1a1200]">
          <Crown className="size-2.5" /> Free coupon
        </p>
      </div>
    </div>
  )
}

function PhoneQrArt() {
  return (
    <div
      className="relative mx-auto grid h-28 w-16 place-items-center rounded-[1.1rem] border-2 border-white/20 bg-[#12161e] shadow-inner"
      aria-hidden
    >
      <div className="absolute top-1.5 h-1 w-6 rounded-full bg-white/15" />
      <div className="relative grid size-10 place-items-center rounded-md bg-white">
        <QrCode className="size-7 text-[#0a0d10]" strokeWidth={1.75} />
        <span className="absolute -left-1 -top-1 size-2.5 border-l-2 border-t-2 border-[var(--redeem-red)]" />
        <span className="absolute -right-1 -top-1 size-2.5 border-r-2 border-t-2 border-[var(--redeem-red)]" />
        <span className="absolute -bottom-1 -left-1 size-2.5 border-b-2 border-l-2 border-[var(--redeem-red)]" />
        <span className="absolute -bottom-1 -right-1 size-2.5 border-b-2 border-r-2 border-[var(--redeem-red)]" />
      </div>
    </div>
  )
}

function BenefitHeadline({
  benefit,
  discountValue,
  couponType,
}: {
  benefit?: string
  discountValue?: number | string
  couponType?: string
}) {
  if (couponType === 'PERCENTAGE' && discountValue != null) {
    return (
      <p className="font-display text-[1.65rem] font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
        Get{' '}
        <span className="text-[#ffb020]">
          {discountValue}% OFF
        </span>
      </p>
    )
  }
  const text = benefit || 'Your free offer'
  const m = text.match(/^(\d+%?\s*OFF)$/i)
  if (m) {
    return (
      <p className="font-display text-[1.65rem] font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
        Get <span className="text-[#ffb020]">{m[1]}</span>
      </p>
    )
  }
  return (
    <p className="font-display text-[1.65rem] font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
      {text.includes('%') ? (
        <>
          Get{' '}
          <span className="text-[#ffb020]">
            {text.replace(/^get\s+/i, '')}
          </span>
        </>
      ) : (
        text
      )}
    </p>
  )
}

export function ClaimCouponPage() {
  const router = useRouter()
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup')
  const [authed, setAuthed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [claiming, setClaiming] = useState(false)
  const [apiClaim, setApiClaim] = useState<ClaimView | null>(null)
  const [preview, setPreview] = useState<WelcomePreview | null>(null)
  const [passOpen, setPassOpen] = useState(false)
  const [alreadyOpen, setAlreadyOpen] = useState(false)
  const [error, setError] = useState('')

  function buildClaimView(input: {
    code: string
    qrToken: string
    title: string
    status?: string
    outletName?: string
    outletCity?: string
    benefit?: string
    discountValue?: number | string
    couponType?: string
    image?: string | null
    validUntil?: string
  }): ClaimView {
    return {
      code: input.code,
      qr: buildRedeemQrPayload({
        qrToken: input.qrToken,
        code: input.code,
        couponTitle: input.title,
        outletName: input.outletName,
        expiresAt: input.validUntil,
      }),
      title: input.title,
      status: input.status || 'ACTIVE',
      outletName: input.outletName,
      outletCity: input.outletCity,
      benefit: input.benefit,
      discountValue: input.discountValue,
      couponType: input.couponType,
      image: input.image,
      validUntil: input.validUntil,
    }
  }

  async function loadPreview() {
    try {
      const res = await api<WelcomePreview | null>('/coupons/welcome')
      setPreview(res.data ?? null)
    } catch {
      setPreview(null)
    }
  }

  async function loadWelcomeStatus() {
    const history = await api<{
      items: Array<{
        status?: string
        uniqueCustomerCouponCode: string
        qrToken: string
        expiresAt?: string
        coupon?: {
          title?: string
          shortDescription?: string | null
          discountValue?: number | string
          couponType?: string
          image?: string | null
          bannerImage?: string | null
          isWelcomeCoupon?: boolean
          outlet?: {
            businessName?: string
            city?: string | null
            logo?: string | null
            coverImage?: string | null
          } | null
        }
      }>
    }>('/users/me/coupons?limit=50')

    const items = history.data?.items ?? []
    const welcome = items.find((c) => c.coupon?.isWelcomeCoupon) ?? null

    if (welcome) {
      if (welcome.status === 'ACTIVE') {
        const title = welcome.coupon?.title || 'Free welcome offer'
        setApiClaim(
          buildClaimView({
            code: welcome.uniqueCustomerCouponCode,
            qrToken: welcome.qrToken,
            title,
            status: welcome.status || 'ACTIVE',
            outletName: welcome.coupon?.outlet?.businessName,
            outletCity: welcome.coupon?.outlet?.city ?? undefined,
            benefit:
              welcome.coupon?.shortDescription ||
              (welcome.coupon?.couponType === 'PERCENTAGE' &&
              welcome.coupon.discountValue != null
                ? `${welcome.coupon.discountValue}% OFF`
                : undefined),
            discountValue: welcome.coupon?.discountValue,
            couponType: welcome.coupon?.couponType,
            image:
              welcome.coupon?.image ||
              welcome.coupon?.bannerImage ||
              welcome.coupon?.outlet?.coverImage ||
              welcome.coupon?.outlet?.logo ||
              preview?.image ||
              null,
            validUntil: welcome.expiresAt,
          }),
        )
        setAlreadyOpen(false)
      } else {
        setApiClaim(null)
        setAlreadyOpen(true)
      }
      return
    }

    setApiClaim(null)
    setAlreadyOpen(false)
  }

  async function refresh() {
    setLoading(true)
    setError('')
    try {
      await loadPreview()
      const me = await api('/auth/me')
      if (!me.data) {
        setAuthed(false)
        setApiClaim(null)
        return
      }
      setAuthed(true)
      try {
        await loadWelcomeStatus()
      } catch {
        setApiClaim(null)
      }
    } catch {
      setAuthed(false)
      setApiClaim(null)
    } finally {
      setLoading(false)
    }
  }

  async function claimWelcome() {
    if (claiming) return
    setClaiming(true)
    setError('')
    try {
      const res = await api<{
        uniqueCustomerCouponCode: string
        qrToken: string
        expiresAt?: string
        status?: string
        coupon?: {
          title?: string
          shortDescription?: string | null
          discountValue?: number | string
          couponType?: string
          image?: string | null
          bannerImage?: string | null
          outlet?: {
            businessName?: string
            city?: string | null
            logo?: string | null
            coverImage?: string | null
          } | null
        }
      }>('/coupons/welcome/claim', { method: 'POST' })
      const code = res.data?.uniqueCustomerCouponCode
      const qr = res.data?.qrToken
      if (!code || !qr) throw new Error('Claim failed — try again')
      const title =
        res.data?.coupon?.title || preview?.title || 'Free welcome offer'
      setApiClaim(
        buildClaimView({
          code,
          qrToken: qr,
          title,
          status: res.data?.status || 'ACTIVE',
          outletName:
            res.data?.coupon?.outlet?.businessName ||
            preview?.outlet?.businessName,
          outletCity:
            res.data?.coupon?.outlet?.city ||
            preview?.outlet?.city ||
            undefined,
          benefit:
            res.data?.coupon?.shortDescription ||
            preview?.benefit ||
            preview?.shortDescription ||
            undefined,
          discountValue:
            res.data?.coupon?.discountValue ?? preview?.discountValue,
          couponType: res.data?.coupon?.couponType || preview?.couponType,
          image:
            res.data?.coupon?.image ||
            res.data?.coupon?.bannerImage ||
            res.data?.coupon?.outlet?.coverImage ||
            preview?.image ||
            null,
          validUntil: res.data?.expiresAt,
        }),
      )
      setPassOpen(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim offer')
    } finally {
      setClaiming(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const placeLabel = [apiClaim?.outletName, apiClaim?.outletCity]
    .filter(Boolean)
    .join(' · ')
  const cardImage = apiClaim?.image || preview?.image || FALLBACK_FOOD
  const benefitLabel =
    preview?.benefit ||
    preview?.shortDescription ||
    preview?.title ||
    'Free welcome offer'

  return (
    <>
      <CustomerNav
        onLogin={() => {
          setAuthMode('login')
          setAuthOpen(true)
        }}
        onSignup={() => {
          setAuthMode('signup')
          setAuthOpen(true)
        }}
      />

      <main className="relative min-h-screen overflow-x-hidden bg-[#07090c] pb-[calc(8rem+env(safe-area-inset-bottom))] text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[28rem] bg-[radial-gradient(ellipse_at_70%_0%,rgba(255,48,56,.28),transparent_55%),radial-gradient(ellipse_at_10%_20%,rgba(255,176,32,.12),transparent_45%)]"
        />

        <div className="relative mx-auto w-full max-w-lg px-4 pt-20 sm:px-5">
          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-16 text-center text-sm text-white/50">
              Loading your offer…
            </div>
          ) : apiClaim ? (
            <>
              {/* Hero — matches mock */}
              <div className="grid grid-cols-[1.15fr_0.85fr] items-end gap-2">
                <div>
                  <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
                    <span className="h-px w-5 bg-[var(--redeem-red)]" />
                    Free welcome coupon
                  </p>
                  <h1 className="mt-2 font-display text-[1.85rem] font-extrabold leading-[1.1] tracking-tight sm:text-[2.15rem]">
                    Your{' '}
                    <span className="text-[#ffb020]">Coupon</span> is Ready!
                  </h1>
                  <p className="mt-2.5 text-[13px] leading-5 text-white/55">
                    Show QR or code at a partner outlet. This free offer is
                    one-time only.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <a
                      href="/#outlets"
                      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--redeem-red)] px-3.5 text-xs font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.35)]"
                    >
                      <MapPin className="size-3.5" />
                      Find outlets
                    </a>
                    <button
                      type="button"
                      onClick={() => router.push('/')}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 px-3.5 text-xs font-bold text-white/90"
                    >
                      <Home className="size-3.5" />
                      Back to home
                    </button>
                  </div>
                </div>
                <GiftHeroArt />
              </div>

              {/* Coupon card */}
              <div className="mt-6 overflow-hidden rounded-[1.35rem] border border-white/10 bg-[#0d1118] shadow-[0_24px_60px_rgba(0,0,0,.45)]">
                <div className="flex items-center justify-between gap-2 border-b border-white/8 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[var(--redeem-red)] text-white">
                      <Crown className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--redeem-red)]">
                        Free welcome offer
                      </p>
                      <p className="truncate text-xs text-white/45">
                        Special for new users
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-400/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300 ring-1 ring-emerald-400/30">
                    <span className="size-1.5 rounded-full bg-emerald-400" />
                    Active
                  </span>
                </div>

                <div className="grid grid-cols-[1fr_auto] items-start gap-3 px-4 pt-4">
                  <div className="min-w-0">
                    <BenefitHeadline
                      benefit={
                        apiClaim.benefit || preview?.benefit || apiClaim.title
                      }
                      discountValue={
                        apiClaim.discountValue ?? preview?.discountValue
                      }
                      couponType={apiClaim.couponType || preview?.couponType}
                    />
                    <p className="mt-1.5 text-sm text-white/50">
                      {apiClaim.outletName || 'Partner outlet'}
                      {apiClaim.outletCity
                        ? ` · ${apiClaim.outletCity}`
                        : ''}
                    </p>
                  </div>
                  <div className="relative h-20 w-24 overflow-hidden rounded-2xl ring-1 ring-white/10 sm:h-24 sm:w-28">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={cardImage}
                      alt=""
                      className="size-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
                  </div>
                </div>

                <div className="px-4 pt-4">
                  <div className="flex items-center gap-3 rounded-2xl border border-dashed border-white/25 bg-white/[0.04] px-3.5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                        Your coupon code
                      </p>
                      <p className="mt-1 font-mono text-xl font-black tracking-wide text-white sm:text-2xl">
                        {apiClaim.code}
                      </p>
                    </div>
                    <CopyCodeButton code={apiClaim.code} />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 px-4 py-4 text-[11px] text-white/55">
                  <div className="flex items-start gap-2">
                    <CalendarDays className="mt-0.5 size-3.5 shrink-0 text-[var(--redeem-red)]" />
                    <span>
                      Valid till{' '}
                      <span className="font-semibold text-white/85">
                        {fmtDate(apiClaim.validUntil) || '—'}
                      </span>
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <Users className="mt-0.5 size-3.5 shrink-0 text-[var(--redeem-red)]" />
                    <span>
                      Applicable at{' '}
                      <span className="font-semibold text-white/85">
                        {placeLabel || 'partner outlets'}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPassOpen(true)}
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--redeem-red)] text-sm font-bold text-white shadow-[0_14px_32px_rgba(255,48,56,.4)]"
              >
                <QrCode className="size-4" />
                Show coupon pass
                <ChevronRight className="size-4" />
              </button>

              {/* How to use */}
              <div className="mt-4 overflow-hidden rounded-[1.35rem] border border-white/10 bg-[#0d1118] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="grid size-8 place-items-center rounded-lg bg-[var(--redeem-red)]/15 text-[var(--redeem-red)]">
                        <Info className="size-4" />
                      </span>
                      <p className="font-display text-base font-extrabold text-white">
                        How to use?
                      </p>
                    </div>
                    <ol className="relative mt-4 space-y-3.5 border-l border-dashed border-white/15 pl-4">
                      {[
                        'Find a nearby outlet',
                        'Show this code or QR at billing counter',
                        'Enjoy your free offer!',
                      ].map((step, i) => (
                        <li key={step} className="relative text-sm text-white/65">
                          <span className="absolute -left-[1.4rem] top-0.5 grid size-5 place-items-center rounded-full bg-[var(--redeem-red)] text-[10px] font-bold text-white">
                            {i + 1}
                          </span>
                          {step}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <PhoneQrArt />
                </div>
              </div>
            </>
          ) : !authed ? (
            <div className="rounded-[1.35rem] border border-white/10 bg-[#0d1118] p-5">
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)]">
                <span className="h-px w-5 bg-[var(--redeem-red)]" />
                Free welcome coupon
              </p>
              <h1 className="mt-2 font-display text-2xl font-extrabold text-white">
                Claim your free offer
              </h1>
              <p className="mt-2 text-sm text-[var(--redeem-red)]">
                {benefitLabel}
              </p>
              <p className="mt-2 text-sm text-white/50">
                {[
                  preview?.outlet?.businessName,
                  preview?.outlet?.city,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'At participating Lo-ji outlets'}
              </p>
              <p className="mt-3 text-sm text-white/45">
                Sign up once — after OTP you can claim this free offer (one per
                account).
              </p>
              <div className="mt-5 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup')
                    setAuthOpen(true)
                  }}
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--redeem-red)] text-sm font-bold text-white"
                >
                  Sign up &amp; claim <ArrowRight className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login')
                    setAuthOpen(true)
                  }}
                  className="inline-flex h-11 items-center justify-center rounded-full border border-white/20 text-sm font-bold text-white/85"
                >
                  Log in
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-[1.35rem] border border-white/10 bg-[#0d1118] p-5">
              <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)]">
                <span className="h-px w-5 bg-[var(--redeem-red)]" />
                Free welcome coupon
              </p>
              <h1 className="mt-2 font-display text-2xl font-extrabold text-white">
                {preview?.title || 'Free welcome offer'}
              </h1>
              <p className="mt-2 text-sm font-semibold text-[#ffb020]">
                {benefitLabel}
              </p>
              <p className="mt-2 flex items-start gap-2 text-sm text-white/50">
                <MapPin className="mt-0.5 size-4 shrink-0 text-[var(--redeem-red)]" />
                {[preview?.outlet?.businessName, preview?.outlet?.city]
                  .filter(Boolean)
                  .join(' · ') || 'Partner outlets'}
              </p>
              {fmtDate(preview?.validUntil) ? (
                <p className="mt-1 text-xs text-white/35">
                  Valid until {fmtDate(preview?.validUntil)}
                </p>
              ) : null}
              {error ? (
                <p className="mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-sm text-red-300">
                  {error}
                </p>
              ) : null}
              {!preview ? (
                <p className="mt-3 text-sm text-white/45">
                  No free welcome offer is configured right now.
                </p>
              ) : (
                <button
                  type="button"
                  disabled={claiming}
                  onClick={() => void claimWelcome()}
                  className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--redeem-red)] text-sm font-bold text-white disabled:opacity-60"
                >
                  {claiming ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Ticket className="size-4" />
                  )}
                  Claim free offer
                </button>
              )}
            </div>
          )}
        </div>
      </main>
      <SiteFooter />

      <AlreadyClaimedModal
        open={alreadyOpen}
        onClose={() => {
          setAlreadyOpen(false)
          router.push('/')
        }}
      />

      {apiClaim ? (
        <CouponPassModal
          open={passOpen}
          onClose={() => setPassOpen(false)}
          title={apiClaim.title}
          code={apiClaim.code}
          qrValue={apiClaim.qr}
          subtitle={
            apiClaim.outletName
              ? `${apiClaim.outletName} · show at counter`
              : 'Show at partner outlet'
          }
          brochureNote="1 free welcome coupon"
          status={apiClaim.status}
          validUntil={apiClaim.validUntil}
        />
      ) : null}

      <AuthModal
        open={authOpen}
        mode={authMode}
        onClose={() => setAuthOpen(false)}
        onAuthed={async (payload) => {
          setAuthed(true)
          if (payload.isNewUser === false) {
            setAuthOpen(false)
            await refresh()
            return
          }
          const wc = payload.welcomeCoupon as
            | {
                uniqueCustomerCouponCode?: string
                qrToken?: string
                expiresAt?: string
                coupon?: {
                  title?: string
                  shortDescription?: string | null
                  discountValue?: number | string
                  couponType?: string
                  image?: string | null
                  outlet?: {
                    businessName?: string
                    city?: string | null
                    logo?: string | null
                    coverImage?: string | null
                  } | null
                }
                status?: string
              }
            | undefined
          if (wc?.uniqueCustomerCouponCode && wc.qrToken) {
            const title =
              wc.coupon?.title || preview?.title || 'Free welcome offer'
            setApiClaim(
              buildClaimView({
                code: wc.uniqueCustomerCouponCode,
                qrToken: wc.qrToken,
                title,
                status: wc.status || 'ACTIVE',
                outletName: wc.coupon?.outlet?.businessName,
                outletCity: wc.coupon?.outlet?.city ?? undefined,
                benefit:
                  wc.coupon?.shortDescription ||
                  preview?.benefit ||
                  undefined,
                discountValue:
                  wc.coupon?.discountValue ?? preview?.discountValue,
                couponType: wc.coupon?.couponType || preview?.couponType,
                image:
                  wc.coupon?.image ||
                  wc.coupon?.outlet?.coverImage ||
                  preview?.image ||
                  null,
                validUntil: wc.expiresAt,
              }),
            )
            setPassOpen(false)
          } else {
            await refresh()
          }
        }}
        onContinue={() => {
          setAuthOpen(false)
          void refresh()
        }}
      />
    </>
  )
}
