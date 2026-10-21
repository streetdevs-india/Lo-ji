'use client'

import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ArrowRight, Eye, EyeOff, Loader2, MessageCircle, X } from 'lucide-react'
import { notifyAuthChanged } from '@/components/redeem/chrome'
import { api, buildWhatsAppVerifyUrl, BRAND } from '@/lib/redeem'
import {
  ensureMsg91Widget,
  msg91RetryOtp,
  msg91SendOtp,
  msg91VerifyOtp,
} from '@/lib/redeem/msg91-widget'
import {
  FieldHint,
  firstError,
  indianMobile,
  otpCode,
  otpCodeWidget,
  passwordRules,
  requiredEmail,
  requiredName,
} from '@/lib/form-validation'

type Step = 'details' | 'otp' | 'whatsapp'
type AuthMode = 'signup' | 'login'
type Channel = 'phone' | 'email'

export function AuthModal({
  open,
  mode = 'signup',
  onClose,
  onAuthed,
  onContinue,
}: {
  open: boolean
  mode?: AuthMode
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
  const [authMode, setAuthMode] = useState<AuthMode>(mode)
  const [channel, setChannel] = useState<Channel>('phone')
  const [step, setStep] = useState<Step>('details')
  const [name, setName] = useState('')
  const [mobile, setMobile] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [otp, setOtp] = useState('')
  const [debugOtp, setDebugOtp] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [whatsappUrl, setWhatsappUrl] = useState('')
  const [whatsappOpened, setWhatsappOpened] = useState(false)
  const pendingAfterWhatsApp = useRef<{
    displayName: string
    mobileOrEmail: string
    isNewUser: boolean
    welcomeCoupon?: unknown
    whatsappUrl?: string
  } | null>(null)
  const [fieldErrors, setFieldErrors] = useState<{
    name?: string
    mobile?: string
    email?: string
    password?: string
    otp?: string
  }>({})
  const [msg91Config, setMsg91Config] = useState<{
    widgetId: string
    tokenAuth: string
  } | null>(null)
  /** Phone OTP sent via MSG91 widget (not legacy server OTP). */
  const [phoneOtpViaMsg91, setPhoneOtpViaMsg91] = useState(false)

  useEffect(() => setMounted(true), [])

  async function loadMsg91Config(): Promise<{
    widgetId: string
    tokenAuth: string
  } | null> {
    try {
      const res = await api<{
        enabled?: boolean
        serverVerifyReady?: boolean
        widgetId?: string
        tokenAuth?: string
      }>('/auth/msg91-widget-config')
      if (
        res.data?.enabled &&
        res.data.serverVerifyReady &&
        res.data.widgetId &&
        res.data.tokenAuth
      ) {
        const cfg = {
          widgetId: res.data.widgetId,
          tokenAuth: res.data.tokenAuth,
        }
        setMsg91Config(cfg)
        return cfg
      }
      setMsg91Config(null)
      return null
    } catch {
      setMsg91Config(null)
      return null
    }
  }

  useEffect(() => {
    if (!open) return
    void loadMsg91Config()
  }, [open])

  useEffect(() => {
    if (!open || channel !== 'phone' || !msg91Config) return
    void ensureMsg91Widget(msg91Config).catch((e) => {
      console.warn('[msg91] widget init', e)
    })
  }, [open, channel, msg91Config])

  // Reset form only when modal opens — never mid-flow (OTP → WhatsApp).
  useEffect(() => {
    if (!open) return
    setError('')
    setFieldErrors({})
    setAuthMode(mode)
    setChannel('phone')
    setStep('details')
    setOtp('')
    setDebugOtp(null)
    setPhoneOtpViaMsg91(false)
    setLoading(false)
    setWhatsappUrl('')
    setWhatsappOpened(false)
    pendingAfterWhatsApp.current = null
    setPassword('')
    setShowPassword(false)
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally only on open
  }, [open])

  if (!mounted || !open) return null

  function fireAuthed(payload: {
    displayName: string
    mobileOrEmail: string
    isNewUser: boolean
    welcomeCoupon?: unknown
    whatsappUrl?: string
  }) {
    onAuthed?.({
      name: payload.displayName,
      mobile: payload.mobileOrEmail,
      whatsappUrl: payload.whatsappUrl || '',
      welcomeCoupon: payload.welcomeCoupon,
      isNewUser: payload.isNewUser,
    })
  }

  function finishAuth(payload: {
    displayName: string
    mobileOrEmail: string
    isNewUser: boolean
    welcomeCoupon?: unknown
    whatsappUrl?: string
  }) {
    // Returning users on Sign In skip WhatsApp; signup / first-time always show it.
    const needsWhatsApp = authMode === 'signup' || payload.isNewUser

    if (!needsWhatsApp) {
      notifyAuthChanged()
      fireAuthed(payload)
      onClose()
      return
    }

    // Signup / new user — WhatsApp first; auth UI refresh after they continue
    pendingAfterWhatsApp.current = payload
    const wa =
      payload.whatsappUrl ||
      buildWhatsAppVerifyUrl({
        name: payload.displayName,
        mobile: payload.mobileOrEmail,
      })
    setError('')
    setWhatsappUrl(wa)
    setWhatsappOpened(false)
    setLoading(false)
    setStep('whatsapp')
  }

  function completeAfterWhatsApp() {
    const payload = pendingAfterWhatsApp.current
    pendingAfterWhatsApp.current = null
    notifyAuthChanged()
    if (payload) fireAuthed(payload)
    onClose()
    onContinue?.()
  }

  function msg91Err(e: unknown, fallback: string) {
    const raw =
      e instanceof Error && e.message
        ? e.message
        : typeof e === 'string' && e
          ? e
          : e && typeof e === 'object'
            ? (() => {
                const o = e as { message?: unknown; msg?: unknown }
                if (typeof o.message === 'string' && o.message) return o.message
                if (typeof o.msg === 'string' && o.msg) return o.msg
                return ''
              })()
            : ''
    if (/already verified/i.test(raw)) {
      return 'This OTP was already used. Tap Resend OTP for a new code.'
    }
    return raw || fallback
  }

  async function requestOtp() {
    setError('')
    const next = {
      name:
        authMode === 'signup'
          ? requiredName(name, 'Full name') ?? undefined
          : undefined,
      mobile: indianMobile(mobile) ?? undefined,
      // Phone OTP is SMS via MSG91 — email optional for profile only
      email:
        authMode === 'signup' && email.trim()
          ? requiredEmail(email) ?? undefined
          : undefined,
    }
    setFieldErrors(next)
    const top = firstError(next.name, next.mobile, next.email)
    if (top) {
      setError(top)
      return
    }
    const digits = mobile.replace(/\D/g, '').slice(-10)
    setLoading(true)
    try {
      const cfg = msg91Config ?? (await loadMsg91Config())
      if (!cfg) {
        setError(
          'We couldn’t send a verification code right now. Please try again in a few minutes.',
        )
        return
      }

      await ensureMsg91Widget(cfg)
      await msg91SendOtp(`91${digits}`)
      setPhoneOtpViaMsg91(true)
      setDebugOtp(null)
      setStep('otp')
    } catch (e) {
      setError(msg91Err(e, 'Failed to send OTP to phone'))
    } finally {
      setLoading(false)
    }
  }

  async function resendPhoneOtp() {
    setError('')
    setLoading(true)
    try {
      const cfg = msg91Config ?? (await loadMsg91Config())
      if (!cfg) {
        setError(
          'We couldn’t send a verification code right now. Please try again in a few minutes.',
        )
        return
      }
      await ensureMsg91Widget(cfg)
      if (phoneOtpViaMsg91) {
        await msg91RetryOtp()
      } else {
        const digits = mobile.replace(/\D/g, '').slice(-10)
        await msg91SendOtp(`91${digits}`)
        setPhoneOtpViaMsg91(true)
      }
    } catch (e) {
      setError(msg91Err(e, 'Could not resend OTP'))
    } finally {
      setLoading(false)
    }
  }

  async function verify() {
    setError('')
    const otpErr = (phoneOtpViaMsg91 ? otpCodeWidget(otp) : otpCode(otp)) ?? undefined
    setFieldErrors({ otp: otpErr })
    if (otpErr) {
      setError(otpErr)
      return
    }
    setLoading(true)
    try {
      const digits = mobile.replace(/\D/g, '').slice(-10)
      const purpose = authMode === 'signup' ? 'SIGNUP' : 'LOGIN'
      // Login: mobile OTP only — do not send email (avoids 409 if form has another account's email)
      const profile: { fullName?: string; email?: string } = {}
      if (authMode === 'signup') {
        const emailTrim = email.trim()
        profile.fullName = name.trim() || undefined
        // Never send empty string — Zod email() rejects ""
        if (emailTrim) profile.email = emailTrim.toLowerCase()
      }

      let res: Awaited<
        ReturnType<
          typeof api<{
            user: { fullName: string | null; mobile: string }
            isNewUser?: boolean
            welcomeCoupon?: unknown
            whatsapp?: { clickToChatUrl?: string } | null
          }>
        >
      >

      if (phoneOtpViaMsg91) {
        const cfg = msg91Config ?? (await loadMsg91Config())
        if (!cfg) {
          throw new Error(
            'We couldn’t send a verification code right now. Please try again in a few minutes.',
          )
        }
        await ensureMsg91Widget(cfg)
        const accessToken = await msg91VerifyOtp(otp)
        res = await api('/auth/verify-otp', {
          method: 'POST',
          body: JSON.stringify({
            mobile: digits,
            msg91AccessToken: accessToken,
            purpose,
            ...profile,
          }),
        })
      } else {
        res = await api('/auth/verify-otp', {
          method: 'POST',
          body: JSON.stringify({
            mobile: digits,
            otp: otp.replace(/\D/g, '').slice(0, 6),
            purpose,
            ...profile,
          }),
        })
      }
      const displayName = res.data?.user.fullName || name || 'Customer'
      const isNewUser = Boolean(res.data?.isNewUser)
      const mobileForWa = res.data?.user.mobile || digits
      // Signup always gets WhatsApp deep-link (even if account already existed)
      const url =
        res.data?.whatsapp?.clickToChatUrl ||
        (authMode === 'signup' || isNewUser
          ? buildWhatsAppVerifyUrl({
              name: displayName,
              mobile: mobileForWa,
            })
          : '')

      finishAuth({
        displayName,
        mobileOrEmail: mobileForWa,
        isNewUser: isNewUser || authMode === 'signup',
        welcomeCoupon: res.data?.welcomeCoupon,
        whatsappUrl: url || undefined,
      })
    } catch (e) {
      setError(msg91Err(e, 'OTP verification failed'))
    } finally {
      setLoading(false)
    }
  }

  async function submitEmail() {
    setError('')
    const next = {
      name:
        authMode === 'signup'
          ? requiredName(name, 'Full name') ?? undefined
          : undefined,
      email: requiredEmail(email) ?? undefined,
      mobile:
        authMode === 'signup'
          ? indianMobile(mobile) ?? undefined
          : undefined,
      password: passwordRules(password) ?? undefined,
    }
    setFieldErrors(next)
    const top = firstError(next.name, next.email, next.mobile, next.password)
    if (top) {
      setError(top)
      return
    }
    setLoading(true)
    try {
      if (authMode === 'signup') {
        const digits = mobile.replace(/\D/g, '').slice(-10)
        const res = await api<{ debugOtp?: string; email?: string }>(
          '/auth/register-email/request-otp',
          {
            method: 'POST',
            body: JSON.stringify({
              fullName: name.trim(),
              email: email.trim(),
              mobile: digits,
              password,
            }),
          },
        )
        setDebugOtp(res.data?.debugOtp ?? null)
        setStep('otp')
      } else {
        const res = await api<{
          user: { fullName: string | null; email?: string | null; mobile: string }
          isNewUser?: boolean
        }>('/auth/login-email', {
          method: 'POST',
          body: JSON.stringify({
            email: email.trim(),
            password,
          }),
        })
        finishAuth({
          displayName: res.data?.user.fullName || 'Customer',
          mobileOrEmail: res.data?.user.email || email.trim(),
          isNewUser: false,
        })
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Authentication failed')
    } finally {
      setLoading(false)
    }
  }

  async function verifyEmailSignup() {
    setError('')
    const otpErr = otpCode(otp) ?? undefined
    setFieldErrors({ otp: otpErr })
    if (otpErr) {
      setError(otpErr)
      return
    }
    const mobileErr = indianMobile(mobile) ?? undefined
    if (mobileErr) {
      setFieldErrors((f) => ({ ...f, mobile: mobileErr }))
      setError(mobileErr)
      return
    }
    setLoading(true)
    try {
      const digits = mobile.replace(/\D/g, '').slice(-10)
      const res = await api<{
        user: { fullName: string | null; email?: string | null; mobile: string }
        isNewUser?: boolean
        welcomeCoupon?: unknown
        whatsapp?: { clickToChatUrl?: string } | null
      }>('/auth/register-email', {
        method: 'POST',
        body: JSON.stringify({
          fullName: name.trim(),
          email: email.trim(),
          mobile: digits,
          password,
          otp: otp.replace(/\D/g, '').slice(0, 6),
        }),
      })
      const displayName = res.data?.user.fullName || name || 'Customer'
      const userMobile = res.data?.user.mobile || digits
      const url =
        res.data?.whatsapp?.clickToChatUrl ||
        buildWhatsAppVerifyUrl({
          name: displayName,
          mobile: userMobile,
        })
      finishAuth({
        displayName,
        mobileOrEmail: userMobile,
        isNewUser: true,
        welcomeCoupon: res.data?.welcomeCoupon,
        whatsappUrl: url,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'OTP verification failed')
    } finally {
      setLoading(false)
    }
  }

  function switchMode(next: AuthMode) {
    setAuthMode(next)
    setStep('details')
    setError('')
    setFieldErrors({})
    setOtp('')
    setDebugOtp(null)
  }

  function switchChannel(next: Channel) {
    setChannel(next)
    setStep('details')
    setError('')
    setFieldErrors({})
    setOtp('')
    setDebugOtp(null)
  }

  const modal = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto overflow-x-hidden overscroll-none bg-black/80 px-4 py-6 backdrop-blur-md [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          // WhatsApp step is mandatory — do not dismiss by backdrop
          if (step === 'whatsapp' && !whatsappOpened) return
          onClose()
        }
      }}
    >
      <div className="relative my-auto w-full max-w-md overflow-hidden rounded-[28px] border border-white/10 bg-[#0c1014] text-white shadow-2xl">
        <button
          type="button"
          aria-label="Close"
          onClick={() => {
            if (step === 'whatsapp' && !whatsappOpened) {
              setError('Send the WhatsApp message first to continue.')
              return
            }
            onClose()
          }}
          className="absolute right-4 top-4 z-10 rounded-full bg-white/10 p-2 text-slate-300 hover:bg-white/20"
        >
          <X className="size-4" />
        </button>

        <div className="bg-gradient-to-br from-[#1a0c0e] to-[#0c1014] px-6 pb-4 pt-6 sm:px-7 sm:pt-7">
          <p className="font-display text-2xl font-black tracking-tight text-white">
            Lo-ji
          </p>
          <p className="mt-1.5 text-sm leading-snug text-slate-400">
            Join the community and start saving with member offers.
          </p>

          {step !== 'whatsapp' ? (
            <div className="mt-5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/5 p-1">
                {(
                  [
                    ['login', 'Sign In'],
                    ['signup', 'Sign Up'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => switchMode(id)}
                    className={`h-10 rounded-xl text-sm font-bold transition ${
                      authMode === id
                        ? 'bg-white text-slate-950 shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white/5 p-1">
                {(
                  [
                    ['phone', 'Phone'],
                    ['email', 'Email'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => switchChannel(id)}
                    className={`h-10 rounded-xl text-sm font-bold transition ${
                      channel === id
                        ? 'bg-white text-slate-950 shadow'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          <h2 className="mt-5 font-display text-[1.45rem] font-black tracking-tight sm:text-2xl">
            {step === 'whatsapp'
              ? 'Send WhatsApp to finish'
              : step === 'otp'
                ? 'Enter OTP'
                : channel === 'email'
                  ? authMode === 'login'
                    ? 'Log in with email'
                    : 'Sign up with email'
                  : authMode === 'login'
                    ? 'Log in with mobile'
                    : 'Sign up with mobile'}
          </h2>
        </div>

        <div className="space-y-3.5 px-6 pb-6 pt-1 sm:px-7">
          {/* Always mounted while modal open — MSG91 captcha appendChild needs this node */}
          <div
            id="msg91-captcha"
            className="[&:empty]:hidden [&:not(:empty)]:mb-2"
          />
          {step === 'details' && channel === 'phone' && (
            <>
              {authMode === 'signup' && (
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
              {authMode === 'signup' && (
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Email (optional)
                  </span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value)
                      setFieldErrors((f) => ({ ...f, email: undefined }))
                    }}
                    className={`mt-2 h-12 w-full rounded-xl border bg-white/5 px-4 text-sm outline-none placeholder:text-slate-600 focus:border-[var(--redeem-red)] ${
                      fieldErrors.email ? 'border-red-400/60' : 'border-white/10'
                    }`}
                    placeholder="you@email.com"
                  />
                  <FieldHint message={fieldErrors.email} />
                  <p className="mt-1 text-[11px] text-slate-500">
                    OTP goes to your phone via SMS — not email.
                  </p>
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

          {step === 'details' && channel === 'email' && (
            <>
              {authMode === 'signup' && (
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
                  Email
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    setFieldErrors((f) => ({ ...f, email: undefined }))
                  }}
                  className={`mt-2 h-12 w-full rounded-xl border bg-white/5 px-4 text-sm outline-none placeholder:text-slate-600 focus:border-[var(--redeem-red)] ${
                    fieldErrors.email ? 'border-red-400/60' : 'border-white/10'
                  }`}
                  placeholder="you@email.com"
                  autoFocus={authMode === 'login'}
                />
                <FieldHint message={fieldErrors.email} />
              </label>
              {authMode === 'signup' ? (
                <label className="block">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Mobile number
                  </span>
                  <div
                    className={`mt-2 flex overflow-hidden rounded-xl border bg-white/5 focus-within:border-[var(--redeem-red)] ${
                      fieldErrors.mobile
                        ? 'border-red-400/60'
                        : 'border-white/10'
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
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    Needed for WhatsApp verification after signup.
                  </p>
                  <FieldHint message={fieldErrors.mobile} />
                </label>
              ) : null}
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Password
                </span>
                <div
                  className={`mt-2 flex items-center rounded-xl border bg-white/5 focus-within:border-[var(--redeem-red)] ${
                    fieldErrors.password
                      ? 'border-red-400/60'
                      : 'border-white/10'
                  }`}
                >
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value)
                      setFieldErrors((f) => ({ ...f, password: undefined }))
                    }}
                    className="h-12 min-w-0 flex-1 bg-transparent px-4 text-sm outline-none placeholder:text-slate-600"
                    placeholder={
                      authMode === 'signup'
                        ? 'Min 8 chars, letters + numbers'
                        : '••••••••'
                    }
                    autoComplete={
                      authMode === 'signup' ? 'new-password' : 'current-password'
                    }
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="mr-2 grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" />
                    ) : (
                      <Eye className="size-4" />
                    )}
                  </button>
                </div>
                <FieldHint message={fieldErrors.password} />
              </label>
              <button
                type="button"
                disabled={loading}
                onClick={submitEmail}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold disabled:opacity-60"
              >
                {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                {authMode === 'signup' ? 'Send OTP' : 'Log in'}
                <ArrowRight className="size-4" />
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
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  className={`mt-2 h-14 w-full rounded-xl border bg-white/5 px-4 text-center font-mono text-2xl tracking-[0.35em] outline-none focus:border-[var(--redeem-red)] ${
                    fieldErrors.otp ? 'border-red-400/60' : 'border-white/10'
                  }`}
                  placeholder="••••••"
                />
                <FieldHint message={fieldErrors.otp} />
              </label>
              {phoneOtpViaMsg91 ? (
                <p className="text-center text-xs text-slate-500">
                  OTP sent to{' '}
                  <span className="text-slate-300">
                    +91 {mobile.replace(/\D/g, '').slice(-10)}
                  </span>
                </p>
              ) : null}
              {debugOtp && process.env.NODE_ENV === 'development' ? (
                <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                  Dev OTP:{' '}
                  <span className="font-mono font-bold tracking-widest">
                    {debugOtp}
                  </span>
                </p>
              ) : null}
              {email.trim() && !debugOtp && !phoneOtpViaMsg91 ? (
                <p className="text-center text-xs text-slate-500">
                  OTP sent to <span className="text-slate-300">{email.trim()}</span>
                </p>
              ) : null}
              <button
                type="button"
                disabled={loading}
                onClick={() => {
                  if (channel === 'email' && authMode === 'signup') {
                    void verifyEmailSignup()
                  } else {
                    void verify()
                  }
                }}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold disabled:opacity-60"
              >
                {loading ? <Loader2 className="size-4 animate-spin" /> : null}
                {channel === 'email' && authMode === 'signup'
                  ? 'Verify & create account'
                  : 'Verify OTP'}
              </button>
              {phoneOtpViaMsg91 && channel === 'phone' ? (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void resendPhoneOtp()}
                  className="w-full text-center text-xs font-semibold text-[var(--redeem-red)] disabled:opacity-50"
                >
                  Resend OTP
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setStep('details')}
                className="w-full text-center text-xs text-slate-500"
              >
                {channel === 'email' ? 'Change email' : 'Change number / email'}
              </button>
            </>
          )}

          {step === 'whatsapp' && (
            <>
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-100">
                OTP verified. Next step is required: open WhatsApp and send the
                verification message. You cannot continue without this.
              </div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => setWhatsappOpened(true)}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] text-sm font-bold text-[#053b1f]"
              >
                <MessageCircle className="size-4" />
                Send WhatsApp message
              </a>
              <p className="text-center text-[11px] text-slate-500">
                Opens WhatsApp ({BRAND.whatsappDisplay}). Press Send in WhatsApp.
              </p>
              {whatsappOpened ? (
                <button
                  type="button"
                  onClick={completeAfterWhatsApp}
                  className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white"
                >
                  I sent it — continue
                </button>
              ) : (
                <p className="text-center text-[11px] font-semibold text-amber-200/90">
                  Tap “Send WhatsApp message” first to unlock continue.
                </p>
              )}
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
