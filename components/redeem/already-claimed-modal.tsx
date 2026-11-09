'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Check, X } from 'lucide-react'
import { MEMBERSHIP_PLANS } from '@/lib/redeem'

export function AlreadyClaimedModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [open])

  if (!mounted || !open) return null

  const [plan] = MEMBERSHIP_PLANS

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
          <p className="mt-2 font-display text-4xl font-extrabold tracking-tight">
            {plan.price}
            <span className="ml-2 text-base font-semibold text-white/50">
              {plan.period}
            </span>
            <span className="ml-2 text-sm font-semibold text-white/40">
              {plan.discount}
            </span>
          </p>
        </div>

        <div className="mt-7 flex flex-col gap-3">
          <a
            href="/membership"
            className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.28)] transition hover:bg-[#e3212a]"
          >
            Get membership · {plan.price} {plan.discount}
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
