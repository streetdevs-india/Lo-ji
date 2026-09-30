'use client'

import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import QRCode from 'react-qr-code'
import { Check, Copy, Download, X } from 'lucide-react'
import { BRAND } from '@/lib/redeem'

export function CouponPass({
  title = 'Flat 20% OFF',
  code,
  qrValue,
  subtitle = 'Valid at participating outlets',
  brochureNote,
  status,
  validUntil,
  cardRef,
  actions,
}: {
  title?: string
  code: string
  qrValue: string
  subtitle?: string
  brochureNote?: string
  status?: string
  validUntil?: string | null
  cardRef?: React.RefObject<HTMLDivElement | null>
  actions?: ReactNode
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

  const untilLabel = validUntil
    ? (() => {
        const d = new Date(validUntil)
        if (Number.isNaN(d.getTime())) return null
        return d.toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      })()
    : null

  return (
    <div
      ref={cardRef}
      className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_16px_40px_rgba(15,23,42,.12)]"
    >
      <div className="relative overflow-hidden bg-[#090c0f] px-4 py-4 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full bg-[var(--redeem-red)]/25 blur-2xl"
        />
        <div className="relative flex flex-wrap items-center gap-2">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--redeem-red)]">
            Your Lo-ji coupon
          </p>
          {status ? (
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-white/80">
              {status}
            </span>
          ) : null}
        </div>
        <h2 className="relative mt-1.5 font-display text-xl font-extrabold tracking-tight sm:text-2xl">
          {title}
        </h2>
        <p className="relative mt-1 text-xs text-slate-400 line-clamp-1">
          {subtitle}
          {untilLabel ? ` · till ${untilLabel}` : ''}
        </p>
        {brochureNote ? (
          <p className="relative mt-2 inline-flex rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold text-white">
            {brochureNote}
          </p>
        ) : null}
      </div>

      {/* Code + QR side by side — keeps height short */}
      <div className="flex items-center gap-3 p-3.5 sm:gap-4 sm:p-4">
        <div className="min-w-0 flex-1">
          <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400">
            Coupon code
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <p className="font-mono text-lg font-black tracking-wide text-slate-950 sm:text-xl">
              {code}
            </p>
            <button
              type="button"
              onClick={copy}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-2.5 py-1 text-[10px] font-bold text-slate-600"
            >
              {copied ? (
                <Check className="size-3" />
              ) : (
                <Copy className="size-3" />
              )}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-4 text-slate-500">
            Show QR or code at the counter.
          </p>
          {actions}
        </div>
        <div className="shrink-0 rounded-xl border border-slate-100 bg-[#fafafb] p-2">
          <QRCode
            value={qrValue}
            size={108}
            bgColor="#fafafb"
            fgColor={BRAND.ink}
            style={{ width: 108, height: 108, display: 'block' }}
          />
        </div>
      </div>
    </div>
  )
}

/** Popup pass after claim / Show QR — with download */
export function CouponPassModal({
  open,
  onClose,
  title,
  code,
  qrValue,
  subtitle,
  brochureNote,
  status,
  validUntil,
}: {
  open: boolean
  onClose: () => void
  title: string
  code: string
  qrValue: string
  subtitle?: string
  brochureNote?: string
  status?: string
  validUntil?: string | null
}) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  if (!open || typeof document === 'undefined') return null

  async function downloadPass() {
    const root = cardRef.current
    if (!root) return
    setSaving(true)
    setMsg('')
    try {
      const svg = root.querySelector('svg')
      if (!svg) throw new Error('QR missing')
      const serializer = new XMLSerializer()
      const svgStr = serializer.serializeToString(svg)
      const svgBlob = new Blob([svgStr], {
        type: 'image/svg+xml;charset=utf-8',
      })
      const url = URL.createObjectURL(svgBlob)
      const img = new Image()
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('QR load failed'))
        img.src = url
      })

      const canvas = document.createElement('canvas')
      canvas.width = 720
      canvas.height = 720
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unavailable')

      ctx.fillStyle = '#090c0f'
      ctx.fillRect(0, 0, canvas.width, 220)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 220, canvas.width, canvas.height - 220)

      ctx.fillStyle = '#ff2d6f'
      ctx.font = 'bold 16px sans-serif'
      ctx.fillText('YOUR LO-JI COUPON', 40, 48)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 34px sans-serif'
      wrapText(ctx, title, 40, 100, 640, 40)
      ctx.fillStyle = '#94a3b8'
      ctx.font = '16px sans-serif'
      ctx.fillText(subtitle || '', 40, 170)
      if (brochureNote) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.font = 'bold 14px sans-serif'
        ctx.fillText(brochureNote, 40, 198)
      }

      ctx.fillStyle = '#94a3b8'
      ctx.font = 'bold 12px sans-serif'
      ctx.fillText('COUPON CODE', 40, 280)
      ctx.fillStyle = '#0f172a'
      ctx.font = 'bold 32px monospace'
      ctx.fillText(code, 40, 330)

      const qrSize = 200
      ctx.drawImage(img, canvas.width - qrSize - 40, 250, qrSize, qrSize)

      ctx.fillStyle = '#64748b'
      ctx.font = '15px sans-serif'
      ctx.fillText('Show QR or code at the outlet counter.', 40, 420)

      URL.revokeObjectURL(url)

      const png = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = png
      a.download = `loji-${code.replace(/[^a-zA-Z0-9-]/g, '')}.png`
      a.click()
      setMsg('Saved')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="relative w-full max-w-md px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-2 sm:px-0 sm:pb-0 sm:pt-0">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-5 top-4 z-10 rounded-full bg-white p-2 text-slate-600 shadow ring-1 ring-slate-200 sm:right-1 sm:top-1"
        >
          <X className="size-4" />
        </button>
        <CouponPass
          cardRef={cardRef}
          title={title}
          code={code}
          qrValue={qrValue}
          subtitle={subtitle}
          brochureNote={brochureNote}
          status={status}
          validUntil={validUntil}
          actions={
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void downloadPass()}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--redeem-red)] px-3 text-[11px] font-bold text-white disabled:opacity-60"
              >
                <Download className="size-3.5" />
                {saving ? 'Saving…' : 'Save'}
              </button>
              {msg ? (
                <span className="text-[11px] text-slate-500">{msg}</span>
              ) : null}
            </div>
          }
        />
      </div>
    </div>,
    document.body,
  )
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
) {
  const words = text.split(' ')
  let line = ''
  let yy = y
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, yy)
      line = w
      yy += lineHeight
    } else {
      line = test
    }
  }
  if (line) ctx.fillText(line, x, yy)
}
