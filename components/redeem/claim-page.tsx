'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Loader2, MapPin, Sparkles, Ticket } from 'lucide-react'
import { AuthModal } from '@/components/redeem/auth-modal'
import { AlreadyClaimedModal } from '@/components/redeem/already-claimed-modal'
import {
  CustomerPageShell,
  SurfaceCard,
} from '@/components/redeem/customer-shell'
import { CouponPassModal } from '@/components/redeem/coupon-pass'
import { api } from '@/lib/redeem'
import { buildRedeemQrPayload } from '@/lib/offer-rules'

type ClaimView = {
  code: string
  qr: string
  title: string
  status: string
  outletName?: string
  validUntil?: string
}

type WelcomePreview = {
  id: string
  title: string
  shortDescription?: string | null
  benefit?: string
  validUntil?: string
  ruleSummary?: string[]
  outlet?: {
    id?: string
    businessName?: string
    city?: string | null
    address?: string | null
  } | null
}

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
          isWelcomeCoupon?: boolean
          outlet?: { businessName?: string } | null
        }
      }>
    }>('/users/me/coupons?limit=50')

    const items = history.data?.items ?? []
    const welcome = items.find((c) => c.coupon?.isWelcomeCoupon) ?? null

    if (welcome) {
      if (welcome.status === 'ACTIVE') {
        setApiClaim({
          code: welcome.uniqueCustomerCouponCode,
          qr: buildRedeemQrPayload({
            qrToken: welcome.qrToken,
            code: welcome.uniqueCustomerCouponCode,
            couponTitle: welcome.coupon?.title || 'Free welcome offer',
            outletName: welcome.coupon?.outlet?.businessName,
            expiresAt: welcome.expiresAt,
          }),
          title: welcome.coupon?.title || 'Free welcome offer',
          status: welcome.status || 'ACTIVE',
          outletName: welcome.coupon?.outlet?.businessName,
          validUntil: welcome.expiresAt,
        })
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
          outlet?: { businessName?: string } | null
        }
      }>('/coupons/welcome/claim', { method: 'POST' })
      const code = res.data?.uniqueCustomerCouponCode
      const qr = res.data?.qrToken
      if (!code || !qr) throw new Error('Claim failed — try again')
      const title = res.data?.coupon?.title || preview?.title || 'Free welcome offer'
      const outletName =
        res.data?.coupon?.outlet?.businessName ||
        preview?.outlet?.businessName
      setApiClaim({
        code,
        qr: buildRedeemQrPayload({
          qrToken: qr,
          code,
          couponTitle: title,
          outletName,
          expiresAt: res.data?.expiresAt,
        }),
        title,
        status: res.data?.status || 'ACTIVE',
        outletName,
        validUntil: res.data?.expiresAt,
      })
      setPassOpen(true)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not claim offer')
    } finally {
      setClaiming(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [])

  const outletLabel =
    preview?.outlet?.businessName ||
    apiClaim?.outletName ||
    'Partner outlets'
  const benefitLabel =
    preview?.benefit || preview?.shortDescription || preview?.title || 'Free welcome offer'

  return (
    <>
      <CustomerPageShell
        eyebrow="Free welcome coupon"
        title={apiClaim ? 'Your coupon is ready' : 'Claim free coupon'}
        subtitle={
          !authed
            ? 'Sign up once for one free welcome offer.'
            : apiClaim
              ? 'Show QR or code at a partner outlet. This free offer is one-time only.'
              : 'Review the offer, then claim to get your unique code + QR.'
        }
        onLogin={() => {
          setAuthMode('login')
          setAuthOpen(true)
        }}
        onSignup={() => {
          setAuthMode('signup')
          setAuthOpen(true)
        }}
        actions={
          <>
            <a
              href="/#outlets"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-bold text-slate-800 transition hover:border-slate-300 hover:bg-slate-50"
            >
              Find outlets
            </a>
            <button
              type="button"
              onClick={() => router.push('/')}
              className="inline-flex h-11 items-center rounded-xl px-4 text-sm font-bold text-slate-500 transition hover:text-slate-800"
            >
              Back to home
            </button>
          </>
        }
      >
        {loading ? (
          <SurfaceCard className="text-center text-slate-500">
            Loading your offer…
          </SurfaceCard>
        ) : !authed ? (
          <SurfaceCard>
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-red-50 text-[var(--redeem-red)]">
                <Ticket className="size-7" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-2xl font-extrabold tracking-tight text-slate-950">
                  {preview?.title || 'Free welcome offer'}
                </p>
                <p className="mt-2 text-sm font-semibold text-[var(--redeem-red)]">
                  {benefitLabel}
                </p>
                <p className="mt-2 flex items-start gap-2 text-sm text-slate-500">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-[var(--redeem-red)]" />
                  <span>
                    {[
                      preview?.outlet?.businessName,
                      preview?.outlet?.city,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'At participating Lo-ji partner outlets'}
                  </span>
                </p>
                {(preview?.ruleSummary?.length ?? 0) > 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    {preview!.ruleSummary!.slice(0, 3).join(' · ')}
                  </p>
                ) : null}
                <p className="mt-3 text-sm leading-6 text-slate-500">
                  Sign up once — after OTP verify you can claim this free offer
                  (one per account).
                </p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup')
                      setAuthOpen(true)
                    }}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.28)]"
                  >
                    Sign up &amp; claim <ArrowRight className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login')
                      setAuthOpen(true)
                    }}
                    className="inline-flex h-11 items-center rounded-xl border border-slate-200 px-5 text-sm font-bold text-slate-800"
                  >
                    Log in
                  </button>
                </div>
              </div>
            </div>
          </SurfaceCard>
        ) : apiClaim ? (
          <SurfaceCard>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-emerald-50 text-emerald-600">
                <Sparkles className="size-7" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-2xl font-extrabold tracking-tight text-slate-950">
                  Your coupon is ready
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  {apiClaim.title}
                  {apiClaim.outletName ? ` · ${apiClaim.outletName}` : ''}
                  {fmtDate(apiClaim.validUntil)
                    ? ` · valid till ${fmtDate(apiClaim.validUntil)}`
                    : ''}
                </p>
                <p className="mt-2 font-mono text-xl font-black tracking-wide text-slate-950">
                  {apiClaim.code}
                </p>
                <button
                  type="button"
                  onClick={() => setPassOpen(true)}
                  className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white"
                >
                  <Ticket className="size-4" />
                  Show coupon pass
                </button>
              </div>
            </div>
          </SurfaceCard>
        ) : (
          <SurfaceCard>
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-red-50 text-[var(--redeem-red)]">
                <Ticket className="size-7" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-2xl font-extrabold tracking-tight text-slate-950">
                  {preview?.title || 'Free welcome offer'}
                </p>
                <p className="mt-2 text-sm font-semibold text-[var(--redeem-red)]">
                  {benefitLabel}
                </p>
                <p className="mt-2 flex items-start gap-2 text-sm text-slate-500">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-[var(--redeem-red)]" />
                  <span>{outletLabel}</span>
                </p>
                {fmtDate(preview?.validUntil) ? (
                  <p className="mt-1 text-xs text-slate-400">
                    Valid until {fmtDate(preview?.validUntil)}
                  </p>
                ) : null}
                {(preview?.ruleSummary?.length ?? 0) > 0 ? (
                  <p className="mt-2 text-xs text-slate-400">
                    {preview!.ruleSummary!.slice(0, 4).join(' · ')}
                  </p>
                ) : null}
                {error ? (
                  <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">
                    {error}
                  </p>
                ) : null}
                {!preview ? (
                  <p className="mt-3 text-sm text-slate-500">
                    No free welcome offer is configured right now. Check back
                    later or open Membership for partner offers.
                  </p>
                ) : (
                  <button
                    type="button"
                    disabled={claiming}
                    onClick={() => void claimWelcome()}
                    className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white disabled:opacity-60"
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
            </div>
          </SurfaceCard>
        )}
      </CustomerPageShell>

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
                  outlet?: { businessName?: string } | null
                }
                status?: string
              }
            | undefined
          if (wc?.uniqueCustomerCouponCode && wc.qrToken) {
            const title = wc.coupon?.title || preview?.title || 'Free welcome offer'
            setApiClaim({
              code: wc.uniqueCustomerCouponCode,
              qr: buildRedeemQrPayload({
                qrToken: wc.qrToken,
                code: wc.uniqueCustomerCouponCode,
                couponTitle: title,
                outletName: wc.coupon?.outlet?.businessName,
                expiresAt: wc.expiresAt,
              }),
              title,
              status: wc.status || 'ACTIVE',
              outletName: wc.coupon?.outlet?.businessName,
              validUntil: wc.expiresAt,
            })
            setPassOpen(true)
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
