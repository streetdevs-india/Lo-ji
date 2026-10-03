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
  Gift,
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

type WelcomeOffer = {
  id: string
  title: string
  shortDescription?: string | null
  benefit?: string
  whatYouGet?: string | null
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
        Get <span className="text-[#ffb020]">{discountValue}% OFF</span>
      </p>
    )
  }
  const text = benefit || 'Your free offer'
  return (
    <p className="font-display text-[1.65rem] font-extrabold leading-tight tracking-tight text-white sm:text-3xl">
      {text}
    </p>
  )
}

export function ClaimCouponPage() {
  const router = useRouter()
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup')
  const [authed, setAuthed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [claimingId, setClaimingId] = useState<string | null>(null)
  const [pendingClaimId, setPendingClaimId] = useState<string | null>(null)
  const [pendingOffer, setPendingOffer] = useState<WelcomeOffer | null>(null)
  const [apiClaim, setApiClaim] = useState<ClaimView | null>(null)
  const [offers, setOffers] = useState<WelcomeOffer[]>([])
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

  async function loadOffers() {
    try {
      const res = await api<{ items: WelcomeOffer[] }>('/coupons/welcome')
      setOffers(res.data?.items ?? [])
    } catch {
      setOffers([])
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
            benefit: welcome.coupon?.shortDescription || undefined,
            discountValue: welcome.coupon?.discountValue,
            couponType: welcome.coupon?.couponType,
            image:
              welcome.coupon?.image ||
              welcome.coupon?.bannerImage ||
              welcome.coupon?.outlet?.coverImage ||
              welcome.coupon?.outlet?.logo ||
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
      await loadOffers()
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

  async function claimWelcome(
    couponId: string,
    offer?: WelcomeOffer,
    opts?: { skipAuthCheck?: boolean },
  ) {
    if (claimingId) return
    if (!authed && !opts?.skipAuthCheck) {
      setPendingClaimId(couponId)
      setPendingOffer(offer ?? null)
      setAuthMode('signup')
      setAuthOpen(true)
      return
    }
    setClaimingId(couponId)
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
      }>('/coupons/welcome/claim', {
        method: 'POST',
        body: JSON.stringify({ couponId }),
      })
      const code = res.data?.uniqueCustomerCouponCode
      const qr = res.data?.qrToken
      if (!code || !qr) throw new Error('Claim failed — try again')
      const title =
        res.data?.coupon?.title || offer?.title || 'Free welcome offer'
      setApiClaim(
        buildClaimView({
          code,
          qrToken: qr,
          title,
          status: res.data?.status || 'ACTIVE',
          outletName:
            res.data?.coupon?.outlet?.businessName ||
            offer?.outlet?.businessName,
          outletCity:
            res.data?.coupon?.outlet?.city ||
            offer?.outlet?.city ||
            undefined,
          benefit:
            res.data?.coupon?.shortDescription ||
            offer?.whatYouGet ||
            offer?.benefit ||
            offer?.shortDescription ||
            undefined,
          discountValue:
            res.data?.coupon?.discountValue ?? offer?.discountValue,
          couponType: res.data?.coupon?.couponType || offer?.couponType,
          image:
            res.data?.coupon?.image ||
            res.data?.coupon?.bannerImage ||
            res.data?.coupon?.outlet?.coverImage ||
            offer?.image ||
            null,
          validUntil: res.data?.expiresAt,
        }),
      )
      setPassOpen(true)
      setPendingClaimId(null)
      setPendingOffer(null)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not claim offer'
      if (/already used/i.test(msg)) setAlreadyOpen(true)
      setError(msg)
    } finally {
      setClaimingId(null)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const placeLabel = [apiClaim?.outletName, apiClaim?.outletCity]
    .filter(Boolean)
    .join(' · ')
  const cardImage = apiClaim?.image || FALLBACK_FOOD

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

        <div className="relative mx-auto w-full max-w-lg px-3 pt-[4.5rem] pb-8 sm:max-w-xl sm:px-5 sm:pt-20 md:max-w-5xl lg:max-w-6xl">
          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-white/5 px-4 py-16 text-center text-sm text-white/50">
              Loading free offers…
            </div>
          ) : apiClaim ? (
            <div className="mx-auto max-w-lg">
              <div className="grid grid-cols-[1.15fr_0.85fr] items-end gap-2">
                <div>
                  <p className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
                    <span className="h-px w-5 bg-[var(--redeem-red)]" />
                    Free welcome coupon
                  </p>
                  <h1 className="mt-2 font-display text-[1.85rem] font-extrabold leading-[1.1] tracking-tight sm:text-[2.15rem]">
                    Your <span className="text-[#ffb020]">Coupon</span> is
                    Ready!
                  </h1>
                  <p className="mt-2.5 text-[13px] leading-5 text-white/55">
                    Show QR or code at{' '}
                    {apiClaim.outletName || 'the partner outlet'}. One free
                    claim per account.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setPassOpen(true)}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[var(--redeem-red)] px-3.5 text-xs font-bold text-white"
                    >
                      <QrCode className="size-3.5" />
                      Show QR
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push('/')}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-white/25 px-3.5 text-xs font-bold text-white/90"
                    >
                      <Home className="size-3.5" />
                      Home
                    </button>
                  </div>
                </div>
                <div className="grid place-items-center opacity-90" aria-hidden>
                  <Gift className="size-16 text-[#ffb020]" />
                </div>
              </div>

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
                        {apiClaim.outletName || 'Partner outlet'}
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
                      benefit={apiClaim.benefit || apiClaim.title}
                      discountValue={apiClaim.discountValue}
                      couponType={apiClaim.couponType}
                    />
                    <p className="mt-1.5 text-sm text-white/50">
                      {placeLabel || 'Partner outlet'}
                    </p>
                  </div>
                  <div className="relative h-20 w-24 overflow-hidden rounded-2xl ring-1 ring-white/10 sm:h-24 sm:w-28">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={cardImage}
                      alt=""
                      className="size-full object-cover"
                    />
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
                      Only at{' '}
                      <span className="font-semibold text-white/85">
                        {apiClaim.outletName || 'this outlet'}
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

              <div className="mt-4 overflow-hidden rounded-[1.35rem] border border-white/10 bg-[#0d1118] p-4">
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
                    `Visit ${apiClaim.outletName || 'the outlet'}`,
                    'Show this code or QR at billing counter',
                    'Enjoy your free welcome offer!',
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
            </div>
          ) : (
            <>
              <div className="mx-auto max-w-2xl text-center md:text-left">
                <p className="flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)] md:justify-start">
                  <span className="h-px w-5 bg-[var(--redeem-red)]" />
                  Free welcome offers
                </p>
                <h1 className="mt-2 font-display text-[1.45rem] font-extrabold leading-tight text-white sm:text-[1.85rem]">
                  Pick <span className="text-[#ffb020]">one free</span> outlet
                  offer
                </h1>
                <p className="mt-2 text-[13px] leading-snug text-white/50 sm:text-sm">
                  Choose any partner below. One free welcome coupon per account
                  — then show QR at that outlet.
                </p>
              </div>

              {!authed ? (
                <div className="mx-auto mt-4 max-w-md rounded-[1.15rem] border border-white/10 bg-white/[0.04] p-3.5 md:mx-0 md:max-w-lg sm:p-4">
                  <p className="text-[13px] text-white/55">
                    Sign up once with OTP, then claim your free offer.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup')
                      setAuthOpen(true)
                    }}
                    className="mt-3 inline-flex h-10 w-full items-center justify-center gap-2 rounded-full bg-[var(--redeem-red)] text-[13px] font-bold text-white sm:h-11 sm:text-sm"
                  >
                    Sign up to claim <ArrowRight className="size-4" />
                  </button>
                  <p className="mt-2.5 text-center text-[12px] text-white/45">
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('login')
                        setAuthOpen(true)
                      }}
                      className="font-bold text-[var(--redeem-red)] transition hover:text-[#ff4580]"
                    >
                      Log in
                    </button>
                  </p>
                </div>
              ) : null}

              {error ? (
                <p className="mx-auto mt-3 max-w-lg rounded-xl bg-red-500/15 px-3 py-2 text-[13px] text-red-300 md:mx-0">
                  {error}
                </p>
              ) : null}

              {!offers.length ? (
                <p className="mt-6 text-[13px] text-white/45">
                  No free welcome offers are live right now.
                </p>
              ) : (
                <ul className="mt-5 grid grid-cols-1 gap-3 sm:mt-6 sm:grid-cols-2 sm:gap-3.5 lg:grid-cols-3">
                  {offers.map((offer) => {
                    const name =
                      offer.outlet?.businessName || 'Partner outlet'
                    const city = offer.outlet?.city
                    const address = offer.outlet?.address
                    const place =
                      address && city && address.toLowerCase().includes(city.toLowerCase())
                        ? address
                        : [address, city].filter(Boolean).join(', ') ||
                          city ||
                          'Rohtak'
                    const img =
                      offer.image ||
                      offer.outlet?.coverImage ||
                      offer.outlet?.logo ||
                      FALLBACK_FOOD
                    const what =
                      offer.whatYouGet ||
                      offer.benefit ||
                      offer.shortDescription ||
                      offer.title
                    const busy = claimingId === offer.id
                    return (
                      <li
                        key={offer.id}
                        className="flex flex-col overflow-hidden rounded-[1.15rem] border border-white/10 bg-[#0d1118] shadow-[0_10px_28px_rgba(0,0,0,.25)] transition hover:border-white/20"
                      >
                        <div className="relative h-[6.5rem] overflow-hidden bg-black/40 sm:h-[7.25rem]">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={img}
                            alt={name}
                            className="size-full object-cover"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#0d1118] via-black/10 to-transparent" />
                          <span className="absolute left-2 top-2 rounded-full bg-[var(--redeem-red)] px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white">
                            Free welcome
                          </span>
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-1 p-3 sm:gap-1.5 sm:p-3.5">
                          <h2 className="line-clamp-2 font-display text-[14px] font-extrabold leading-snug text-white sm:text-[15px]">
                            {name}
                          </h2>
                          <p className="flex items-start gap-1 text-[11px] leading-snug text-white/45">
                            <MapPin className="mt-0.5 size-3 shrink-0 text-[var(--redeem-red)]" />
                            <span className="line-clamp-2">{place}</span>
                          </p>
                          <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-[#ffb020]">
                            {what}
                          </p>
                          {offer.ruleSummary?.length ? (
                            <p className="line-clamp-2 text-[10px] leading-snug text-white/40">
                              {offer.ruleSummary.slice(0, 2).join(' · ')}
                            </p>
                          ) : null}
                          {fmtDate(offer.validUntil) ? (
                            <p className="text-[10px] text-white/35">
                              Valid till {fmtDate(offer.validUntil)}
                            </p>
                          ) : null}
                          <button
                            type="button"
                            disabled={Boolean(claimingId)}
                            onClick={() => void claimWelcome(offer.id, offer)}
                            className="mt-2 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-[var(--redeem-red)] text-[11px] font-bold text-white disabled:opacity-60 sm:mt-2.5 sm:h-10 sm:text-xs"
                          >
                            {busy ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Ticket className="size-3.5" />
                            )}
                            {authed
                              ? 'Claim free'
                              : 'Sign up & claim'}
                          </button>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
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
          brochureNote="Free welcome offer"
          status={apiClaim.status}
          validUntil={apiClaim.validUntil}
        />
      ) : null}

      <AuthModal
        open={authOpen}
        mode={authMode}
        onClose={() => setAuthOpen(false)}
        onAuthed={() => {
          setAuthed(true)
        }}
        onContinue={async () => {
          setAuthOpen(false)
          setAuthed(true)
          const pendingId = pendingClaimId
          const pending = pendingOffer
          setPendingClaimId(null)
          setPendingOffer(null)
          if (pendingId) {
            await claimWelcome(pendingId, pending ?? undefined, {
              skipAuthCheck: true,
            })
            return
          }
          await refresh()
        }}
      />
    </>
  )
}
