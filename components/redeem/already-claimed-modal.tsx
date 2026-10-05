'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, Loader2, X } from 'lucide-react'
import { api } from '@/lib/redeem'
import { formatInr } from '@/lib/membership-pricing'

type Pricing = {
  tier?: 'intro' | 'regular'
  basePrice?: number
  totalPayable?: number
  displayPrice?: number
  gstInclusive?: boolean
  gstPercent?: number
  regularBase?: number
  introBase?: number
  hoursRemaining?: number | null
}

export function AlreadyClaimedModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [mounted, setMounted] = useState(false)
  const [pricing, setPricing] = useState<Pricing | null>(null)
  const [loadingPrice, setLoadingPrice] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoadingPrice(true)
    void api<
      Array<{
        pricing?: Pricing
        basePrice?: number
        totalPayable?: number
        gstPercent?: number
      }>
    >('/membership-plans')
      .then((res) => {
        if (cancelled) return
        const plan = Array.isArray(res.data) ? res.data[0] : null
        setPricing(
          plan?.pricing ??
            (plan
              ? {
                  basePrice: plan.basePrice,
                  totalPayable: plan.totalPayable,
                  displayPrice: plan.displayPrice,
                  gstInclusive: plan.gstInclusive,
                  gstPercent: plan.gstPercent,
                  tier: plan.pricing?.tier,
                }
              : null),
        )
      })
      .catch(() => {
        if (!cancelled) setPricing(null)
      })
      .finally(() => {
        if (!cancelled) setLoadingPrice(false)
      })
    return () => {
      cancelled = true
    }
  }, [open])

  if (!mounted || !open) return null

  const isIntro = pricing?.tier === 'intro'
  const display =
    pricing?.displayPrice ??
    (isIntro
      ? (pricing?.introBase ?? pricing?.basePrice ?? 999)
      : (pricing?.totalPayable ?? pricing?.regularBase ?? 1500))
  const base = display
  const hoursLeft =
    pricing?.hoursRemaining != null
      ? Math.max(1, Math.ceil(pricing.hoursRemaining))
      : null

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto overflow-x-hidden overscroll-none bg-black/60 px-4 py-6 backdrop-blur-sm [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-[24px] border border-slate-200 bg-white p-7 shadow-2xl sm:p-8">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full bg-slate-100 p-2 text-slate-500 transition hover:bg-slate-200 hover:text-slate-800"
        >
          <X className="size-4" />
        </button>

        <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-700">
          <Check className="size-6" />
        </span>

        <h2 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-slate-950">
          You have already claimed your free coupon
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-500">
          Free welcome offer is one-time only on this account. Unlock more
          savings with Lo-ji membership.
        </p>

        <div className="mt-5 overflow-hidden rounded-2xl bg-[#0a0d10] p-5 text-white">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">
            Membership poster
          </p>
          {loadingPrice ? (
            <div className="mt-4 flex items-center gap-2 text-sm text-white/60">
              <Loader2 className="size-4 animate-spin" />
              Loading price…
            </div>
          ) : (
            <>
              <p className="mt-2 font-display text-4xl font-extrabold tracking-tight">
                {formatInr(base)}
                <span className="ml-2 text-base font-semibold text-white/50">
                  / year
                </span>
                {isIntro ? (
                  <span className="ml-2 text-sm font-semibold text-white/40">
                    + GST
                  </span>
                ) : (
                  <span className="ml-2 text-sm font-semibold text-white/40">
                    incl. GST
                  </span>
                )}
              </p>
              {isIntro ? (
                <p className="mt-1 text-[11px] text-white/45">
                  +{pricing?.gstPercent ?? 18}% GST at checkout
                </p>
              ) : null}
              {isIntro ? (
                <p className="mt-3 rounded-lg bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/25">
                  Intro price ·{' '}
                  {hoursLeft != null ? `${hoursLeft}h left` : '48h window'} after
                  free claim · then {formatInr(pricing?.regularBase ?? 1500)}{' '}
                  incl. GST
                </p>
              ) : (
                <p className="mt-3 text-xs text-white/45">
                  Regular price ₹1500 incl. GST
                  {pricing?.introBase != null
                    ? ` · intro was ${formatInr(pricing.introBase)} for 48h`
                    : ''}
                </p>
              )}
            </>
          )}
        </div>

        <div className="mt-7 flex flex-col gap-3">
          <a
            href="/membership"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.28)] transition hover:bg-[#e3212a]"
          >
            Get membership · {formatInr(base)}
            {isIntro ? ' + GST' : ''}{' '}
            <ArrowRight className="size-4" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center justify-center rounded-xl border border-slate-200 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
