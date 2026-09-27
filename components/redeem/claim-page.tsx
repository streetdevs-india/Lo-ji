'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, Sparkles, Ticket } from 'lucide-react'
import { AuthModal } from '@/components/redeem/auth-modal'
import { AlreadyClaimedModal } from '@/components/redeem/already-claimed-modal'
import {
  CustomerPageShell,
  SurfaceCard,
} from '@/components/redeem/customer-shell'
import { CouponPass } from '@/components/redeem/coupon-pass'
import { api } from '@/lib/redeem'

type ClaimView = {
  code: string
  qr: string
  title: string
  status: string
}

export function ClaimCouponPage() {
  const router = useRouter()
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup')
  const [authed, setAuthed] = useState(false)
  const [loading, setLoading] = useState(true)
  const [apiClaim, setApiClaim] = useState<ClaimView | null>(null)
  const [alreadyOpen, setAlreadyOpen] = useState(false)

  async function loadWelcomeStatus() {
    const history = await api<{
      items: Array<{
        status?: string
        uniqueCustomerCouponCode: string
        qrToken: string
        coupon?: { title?: string; isWelcomeCoupon?: boolean }
      }>
    }>('/users/me/coupons?limit=50')

    const items = history.data?.items ?? []
    const welcome = items.find((c) => c.coupon?.isWelcomeCoupon) ?? null

    if (welcome) {
      if (welcome.status === 'ACTIVE') {
        setApiClaim({
          code: welcome.uniqueCustomerCouponCode,
          qr: welcome.qrToken,
          title: welcome.coupon?.title || 'Free welcome 20% OFF',
          status: welcome.status || 'ACTIVE',
        })
        setAlreadyOpen(false)
      } else {
        // Redeemed / expired — popup only, no ugly page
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
    try {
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

  useEffect(() => {
    void refresh()
  }, [])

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
              : 'One free welcome coupon per account on first signup.'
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
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
              <div className="grid size-14 shrink-0 place-items-center rounded-2xl bg-red-50 text-[var(--redeem-red)]">
                <Ticket className="size-7" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-2xl font-extrabold tracking-tight text-slate-950">
                  Sign up to claim free
                </p>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  First-time users get one free welcome coupon after OTP verify
                  and WhatsApp.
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
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              <Sparkles className="mt-0.5 size-4 shrink-0 text-emerald-600" />
              <span>
                Free coupon is on your account. Redeem below — it will not be
                issued again.
              </span>
            </div>
            <CouponPass
              title={apiClaim.title}
              code={apiClaim.code}
              qrValue={apiClaim.qr}
            />
          </div>
        ) : (
          <SurfaceCard className="text-center text-slate-500">
            Checking your free offer…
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
                coupon?: { title?: string }
                status?: string
              }
            | undefined
          if (wc?.uniqueCustomerCouponCode && wc.qrToken) {
            setApiClaim({
              code: wc.uniqueCustomerCouponCode,
              qr: wc.qrToken,
              title: wc.coupon?.title || 'Free welcome 20% OFF',
              status: wc.status || 'ACTIVE',
            })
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
