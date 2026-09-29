'use client'

import { useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import QRCode from 'react-qr-code'
import { Check, Copy, Download, Ticket, X } from 'lucide-react'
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
      className="overflow-hidden rounded-[24px] border border-slate-200/80 bg-white shadow-[0_20px_60px_rgba(15,23,42,.08)]"
    >
      <div className="relative overflow-hidden bg-[#090c0f] px-6 py-8 text-white sm:px-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-8 -top-8 size-36 rounded-full bg-[var(--redeem-red)]/30 blur-3xl"
        />
        <div className="relative flex flex-wrap items-center gap-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
            Your Lo-ji coupon
          </p>
          {status ? (
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/80">
              {status}
            </span>
          ) : null}
        </div>
        <h2 className="relative mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
          {title}
        </h2>
        <p className="relative mt-2 text-sm text-slate-400">{subtitle}</p>
        {untilLabel ? (
          <p className="relative mt-2 text-xs font-medium text-white/55">
            Valid until {untilLabel}
          </p>
        ) : null}
        {brochureNote ? (
          <p className="relative mt-3 inline-flex rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-white">
            {brochureNote}
          </p>
        ) : null}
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
          {actions}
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
      canvas.height = 960
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas unavailable')

      ctx.fillStyle = '#090c0f'
      ctx.fillRect(0, 0, canvas.width, 320)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 320, canvas.width, canvas.height - 320)

      ctx.fillStyle = '#ff2d6f'
      ctx.font = 'bold 18px sans-serif'
      ctx.fillText('YOUR LO-JI COUPON', 48, 64)
      ctx.fillStyle = '#ffffff'
      ctx.font = 'bold 42px sans-serif'
      wrapText(ctx, title, 48, 130, 620, 48)
      ctx.fillStyle = '#94a3b8'
      ctx.font = '20px sans-serif'
      ctx.fillText(subtitle || '', 48, 260)
      if (brochureNote) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)'
        ctx.font = 'bold 16px sans-serif'
        ctx.fillText(brochureNote, 48, 292)
      }

      ctx.fillStyle = '#94a3b8'
      ctx.font = 'bold 14px sans-serif'
      ctx.fillText('COUPON CODE', 48, 380)
      ctx.fillStyle = '#0f172a'
      ctx.font = 'bold 40px monospace'
      ctx.fillText(code, 48, 440)

      const qrSize = 220
      ctx.drawImage(img, canvas.width - qrSize - 48, 360, qrSize, qrSize)

      ctx.fillStyle = '#64748b'
      ctx.font = '18px sans-serif'
      ctx.fillText('Show this QR or code at the outlet counter.', 48, 540)

      URL.revokeObjectURL(url)

      const png = canvas.toDataURL('image/png')
      const a = document.createElement('a')
      a.href = png
      a.download = `loji-${code.replace(/[^a-zA-Z0-9-]/g, '')}.png`
      a.click()
      setMsg('Saved to downloads')
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto bg-black/70 px-4 py-8 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="relative my-auto w-full max-w-lg">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute -right-1 -top-1 z-10 rounded-full bg-white p-2 text-slate-600 shadow ring-1 ring-slate-200"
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
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void downloadPass()}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-4 text-xs font-bold text-white disabled:opacity-60"
              >
                <Download className="size-3.5" />
                {saving ? 'Saving…' : 'Save / Download'}
              </button>
              {msg ? (
                <span className="self-center text-xs text-slate-500">{msg}</span>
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
