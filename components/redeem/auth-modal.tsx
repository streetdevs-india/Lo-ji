'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Loader2, MessageCircle, X } from 'lucide-react'
import { notifyAuthChanged } from '@/components/redeem/chrome'
import { api, buildWhatsAppVerifyUrl } from '@/lib/redeem'
import {
  FieldHint,
  firstError,
  indianMobile,
  otpCode,
  requiredName,
} from '@/lib/form-validation'

type Step = 'details' | 'otp' | 'whatsapp'

export function AuthModal({
  open,
  mode = 'signup',
  onClose,
  onAuthed,
  onContinue,
}: {
  open: boolean
  mode?: 'signup' | 'login'
  onClose: () => void
  onAuthed?: (payload: {
    name: string
    mobile: string
    whatsappUrl: string
    welcomeCoupon?: unknown
    isNewUser?: boolean
  }) => void
  /** Signup only — after WhatsApp step */
  onContinue?: () => void
}) {
  const [mounted, setMounted] = useState(false)
  const [step, setStep] = useState<Step>('details')
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [otp, setOtp] = useState('')
  const [debugOtp, setDebugOtp] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [whatsappUrl, setWhatsappUrl] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string
    mobile?: string
    otp?: string
  }>({})

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    setError('')
    setFieldErrors({})
    if (!open) return
    setStep('details')
    setOtp('')
    setDebugOtp(null)
    setLoading(false)
    setWhatsappUrl('')
    const html = document.documentElement
    const prevBody = document.body.style.overflow
    const prevHtml = html.style.overflow
    document.body.style.overflow = 'hidden'
    html.style.overflow = 'hidden'
    html.classList.add('modal-scroll-lock')
    return () => {
      document.body.style.overflow = prevBody
      html.style.overflow = prevHtml
      html.classList.remove('modal-scroll-lock')
    }
  }, [open, mode])

  if (!mounted || !open) return null

  async function requestOtp() {
    setError('')
    const next = {
      name:
        mode === 'signup'
          ? requiredName(name, 'Full name') ?? undefined
          : undefined,
      mobile: indianMobile(mobile) ?? undefined,
    }
    setFieldErrors(next)
    const top = firstError(next.name, next.mobile)
    if (top) {
      setError(top)
      return
    }
    const digits = mobile.replace(/\D/g, '').slice(-10)
    setLoading(true)
    try {
      const res = await api<{ debugOtp?: string; mobile: string }>(
        '/auth/request-otp',
        {
          method: 'POST',
          body: JSON.stringify({
            mobile: digits,
            purpose: mode === 'signup' ? 'SIGNUP' : 'LOGIN',
            fullName: name.trim() || undefined,
          }),
        },
      )
      setDebugOtp(res.data?.debugOtp ?? null)
      setStep('otp')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send OTP')
    } finally {
      setLoading(false)
    }
  }

  async function verify() {
    setError('')
    const otpErr = otpCode(otp) ?? undefined
    setFieldErrors({ otp: otpErr })
    if (otpErr) {
      setError(otpErr)
      return
    }
    setLoading(true)
    try {
      const digits = mobile.replace(/\D/g, '').slice(-10)
      const res = await api<{
        user: { fullName: string | null; mobile: string }
        isNewUser?: boolean
        welcomeCoupon?: unknown
        whatsapp?: { clickToChatUrl?: string } | null
      }>('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          mobile: digits,
          otp: otp.replace(/\D/g, '').slice(0, 6),
          purpose: mode === 'signup' ? 'SIGNUP' : 'LOGIN',
          fullName: name.trim() || undefined,
        }),
      })
      const displayName = res.data?.user.fullName || name || 'Customer'
      const isNewUser = Boolean(res.data?.isNewUser)
      const url =
        res.data?.whatsapp?.clickToChatUrl ||
        (isNewUser || mode === 'signup'
          ? buildWhatsAppVerifyUrl({
              name: displayName,
              mobile: res.data?.user.mobile || digits,
            })
          : '')

      notifyAuthChanged()
      onAuthed?.({
        name: displayName,
        mobile: res.data?.user.mobile || digits,
        whatsappUrl: url,
        welcomeCoupon: res.data?.welcomeCoupon,
        isNewUser,
      })

      if (mode === 'login' && !isNewUser) {
        onClose()
        return
      }

      setWhatsappUrl(url)
      setStep('whatsapp')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OTP verification failed')
    } finally {
      setLoading(false)
    }
  }

  const modal = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto overflow-x-hidden overscroll-none bg-black/80 px-4 py-6 backdrop-blur-md [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="relative my-auto w-full max-w-md overflow-hidden rounded-[28px] border border-white/10 bg-[#0c1014] text-white shadow-2xl">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-full bg-white/10 p-2 text-slate-300 hover:bg-white/20"
        >
          <X className="size-4" />
        </button>

        <div className="bg-gradient-to-br from-[#1a0c0e] to-[#0c1014] px-6 pb-4 pt-6 sm:px-7 sm:pt-7">
          <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--redeem-red)]">
            {mode === 'signup' ? 'Create account' : 'Welcome back'}
          </p>
          <h2 className="mt-2 font-display text-[1.65rem] font-black tracking-tight sm:text-3xl">
            {step === 'whatsapp'
              ? 'You are verified'
              : step === 'otp'
                ? 'Enter OTP'
                : mode === 'login'
                  ? 'Log in with mobile'
                  : 'Sign up with mobile'}
          </h2>
          <p className="mt-1.5 text-sm leading-snug text-slate-400">
            {step === 'whatsapp'
              ? 'Send your details on WhatsApp to finish first-time onboarding.'
              : mode === 'login'
                ? 'Enter OTP to open your account. Free coupon is only for first signup.'
                : 'OTP keeps your coupons and rewards secure.'}
          </p>
        </div>

        <div className="space-y-3.5 px-6 pb-6 pt-1 sm:px-7">
          {step === 'details' && (
            <>
              {mode === 'signup' && (
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Full name
                  </span>
                  <input
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      setFieldErrors((f) => ({ ...f, name: undefined }))
                    }}
                    className={`mt-2 h-12 w-full rounded-xl border bg-white/5 px-4 text-sm outline-none placeholder:text-slate-600 focus:border-[var(--redeem-red)] ${
                      fieldErrors.name ? 'border-red-400/60' : 'border-white/10'
                    }`}
                    placeholder="Rahul Sharma"
                    autoFocus
                  />
                  <FieldHint message={fieldErrors.name} />
                </label>
              )}
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Mobile number
                </span>
                <div
                  className={`mt-2 flex overflow-hidden rounded-xl border bg-white/5 focus-within:border-[var(--redeem-red)] ${
                    fieldErrors.mobile ? 'border-red-400/60' : 'border-white/10'
                  }`}
                >
                  <span className="grid place-items-center px-3 text-sm text-slate-400">
                    +91
                  </span>
                  <input
                    value={mobile}
                    onChange={(e) => {
                      setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))
                      setFieldErrors((f) => ({ ...f, mobile: undefined }))
                    }}
                    inputMode="numeric"
                    className="h-12 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-slate-600"
                    placeholder="9876543210"
                  />
                </div>
                <FieldHint message={fieldErrors.mobile} />
              </label>
              <button
                type="button"
                disabled={loading}
                onClick={requestOtp}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold disabled:opacity-60"
              >
                {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                Send OTP <ArrowRight className="size-4" />
              </button>
            </>
          )}

          {step === 'otp' && (
            <>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  6-digit OTP
                </span>
                <input
                  value={otp}
                  onChange={(e) => {
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                    setFieldErrors((f) => ({ ...f, otp: undefined }))
                  }}
                  inputMode="numeric"
                  autoFocus
                  className={`mt-2 h-14 w-full rounded-xl border bg-white/5 px-4 text-center font-mono text-2xl tracking-[0.4em] outline-none focus:border-[var(--redeem-red)] ${
                    fieldErrors.otp ? 'border-red-400/60' : 'border-white/10'
                  }`}
                  placeholder="••••••"
                />
                <FieldHint message={fieldErrors.otp} />
              </label>
              {debugOtp && (
                <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  Test OTP (SMS off):{' '}
                  <span className="font-mono font-bold tracking-widest">{debugOtp}</span>
                </p>
              )}
              <button
                type="button"
                disabled={loading}
                onClick={verify}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold disabled:opacity-60"
              >
                {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                Verify OTP
              </button>
              <button
                type="button"
                onClick={() => setStep('details')}
                className="w-full text-center text-xs text-slate-500"
              >
                Change number
              </button>
            </>
          )}

          {step === 'whatsapp' && (
            <>
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-100">
                First-time signup verified. Send a WhatsApp message to finish — you
                get one free welcome coupon.
              </div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] text-sm font-bold text-[#053b1f]"
              >
                <MessageCircle className="size-4" />
                Verify &amp; send message
              </a>
              <p className="text-center text-[11px] text-slate-500">
                Opens WhatsApp (+91 95997 41960). Press Send on WhatsApp.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose()
                  onContinue?.()
                }}
                className="w-full rounded-xl border border-white/10 py-3 text-sm font-bold text-white hover:bg-white/5"
              >
                Continue to my free coupon
              </button>
            </>
          )}

          {error && (
            <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}
        </div>
      </div>
    </div>
  )

  return createPortal(modal, document.body)
}
