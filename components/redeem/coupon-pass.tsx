'use client'

import { useMemo, useState } from 'react'
import QRCode from 'react-qr-code'
import { Check, Copy, Ticket } from 'lucide-react'
import { BRAND } from '@/lib/redeem'

export function CouponPass({
  title = 'Flat 20% OFF',
  code,
  qrValue,
  subtitle = 'Valid at participating outlets',
}: {
  title?: string
  code: string
  qrValue: string
  subtitle?: string
}) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="overflow-hidden rounded-[24px] border border-slate-200/80 bg-white shadow-[0_20px_60px_rgba(15,23,42,.08)]">
      <div className="relative overflow-hidden bg-[#090c0f] px-6 py-8 text-white sm:px-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-8 -top-8 size-36 rounded-full bg-[var(--redeem-red)]/30 blur-3xl"
        />
        <p className="relative text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
          Your Lo-ji coupon
        </p>
        <h2 className="relative mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          {title}
        </h2>
        <p className="relative mt-2 text-sm text-slate-400">{subtitle}</p>
      </div>

      <div className="grid gap-8 p-6 sm:p-8 md:grid-cols-[1fr_auto] md:items-center">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Coupon code
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <p className="font-mono text-2xl font-black tracking-wide text-slate-950 sm:text-3xl">
              {code}
            </p>
            <button
              type="button"
              onClick={copy}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:border-[var(--redeem-red)] hover:text-[var(--redeem-red)]"
            >
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-5 flex items-center gap-2 text-sm text-slate-500">
            <Ticket className="size-4 text-[var(--redeem-red)]" />
            Show this QR or code at the outlet billing counter.
          </p>
        </div>
        <div className="mx-auto shrink-0 rounded-2xl border border-slate-100 bg-[#fafafb] p-4">
          <QRCode
            value={qrValue}
            size={136}
            bgColor="#fafafb"
            fgColor={BRAND.ink}
            style={{ width: 136, height: 136, display: 'block' }}
          />
        </div>
      </div>
    </div>
  )
}

export function useWelcomeCouponPass(seed?: string) {
  return useMemo(() => {
    const suffix = (seed || Date.now().toString(36)).slice(-6).toUpperCase()
    const code = `WELCOME-${suffix}`
    const qrToken = `RD-${suffix}-${Math.random().toString(36).slice(2, 10)}`
    return {
      title: 'Flat 20% OFF',
      code,
      qrValue: qrToken,
      subtitle: 'Welcome offer · participating outlets',
    }
  }, [seed])
}
