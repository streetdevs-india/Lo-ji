'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Loader2, MessageCircle, X } from 'lucide-react'
import { notifyAuthChanged } from '@/components/redeem/chrome'
import { api, buildWhatsAppVerifyUrl } from '@/lib/redeem'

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

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
    setStep('details')
    setOtp('')
    setDebugOtp(null)
    setError('')
    setLoading(false)
    setWhatsappUrl('')
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [open, mode])

  if (!mounted || !open) return null

  async function requestOtp() {
    setError('')
    if (mode === 'signup' && name.trim().length < 2) {
      setError('Please enter your full name')
      return
    }
    const digits = mobile.replace(/\D/g, '')
    if (digits.length < 10) {
      setError('Enter a valid 10-digit mobile number')
      return
    }
    setLoading(true)
    try {
      const res = await api<{ debugOtp?: string; mobile: string }>(
        '/auth/request-otp',
        {
          method: 'POST',
          body: JSON.stringify({
            mobile: digits.slice(-10),
            purpose: mode === 'signup' ? 'SIGNUP' : 'LOGIN',
            fullName: name || undefined,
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
    if (otp.length !== 6) {
      setError('Enter the 6-digit OTP')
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
          otp,
          purpose: mode === 'signup' ? 'SIGNUP' : 'LOGIN',
          fullName: name || undefined,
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

      // Login (returning user): no WhatsApp — close and show profile in nav
      if (mode === 'login' && !isNewUser) {
        onClose()
        return
      }

      // First signup: WhatsApp message step, then continue to free coupon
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
      className="fixed inset-0 z-[9999] grid place-items-center bg-black/80 px-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-[28px] border border-white/10 bg-[#0c1014] text-white shadow-2xl">
        <button
          type="button"
          aria-label="Close"
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-full bg-white/10 p-2 text-slate-300 hover:bg-white/20"
        >
          <X className="size-4" />
        </button>

        <div className="bg-gradient-to-br from-[#1a0c0e] to-[#0c1014] p-7 pb-5">
          <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--redeem-red)]">
            {mode === 'signup' ? 'Create account' : 'Welcome back'}
          </p>
          <h2 className="mt-3 font-display text-3xl font-black tracking-tight">
            {step === 'whatsapp'
              ? 'You are verified'
              : step === 'otp'
                ? 'Enter OTP'
                : mode === 'login'
                  ? 'Log in with mobile'
                  : 'Sign up with mobile'}
          </h2>
          <p className="mt-2 text-sm text-slate-400">
            {step === 'whatsapp'
              ? 'Send your details on WhatsApp to finish first-time onboarding.'
              : mode === 'login'
                ? 'Enter OTP to open your account. Free coupon is only for first signup.'
                : 'OTP keeps your coupons and rewards secure.'}
          </p>
        </div>

        <div className="space-y-4 p-6 pt-2">
          {step === 'details' && (
            <>
              {mode === 'signup' && (
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Full name
                  </span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-2 h-12 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-sm outline-none placeholder:text-slate-600 focus:border-[var(--redeem-red)]"
                    placeholder="Rahul Sharma"
                    autoFocus
                  />
                </label>
              )}
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Mobile number
                </span>
                <div className="mt-2 flex overflow-hidden rounded-xl border border-white/10 bg-white/5 focus-within:border-[var(--redeem-red)]">
                  <span className="grid place-items-center px-3 text-sm text-slate-400">
                    +91
                  </span>
                  <input
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    inputMode="numeric"
                    className="h-12 flex-1 bg-transparent px-2 text-sm outline-none placeholder:text-slate-600"
                    placeholder="9876543210"
                  />
                </div>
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
                  onChange={(e) =>
                    setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  inputMode="numeric"
                  autoFocus
                  className="mt-2 h-14 w-full rounded-xl border border-white/10 bg-white/5 px-4 text-center font-mono text-2xl tracking-[0.4em] outline-none focus:border-[var(--redeem-red)]"
                  placeholder="••••••"
                />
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
