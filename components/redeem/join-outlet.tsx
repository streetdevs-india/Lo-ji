'use client'

import { FormEvent, useEffect, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  QrCode,
  Smartphone,
  Store,
  Upload,
  User,
  Users,
} from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { CustomerNav, SiteFooter } from '@/components/redeem/chrome'
import { api } from '@/lib/redeem'
import {
  FieldHint,
  firstError,
  indianMobile,
  otpCode,
  passwordRules,
  passwordsMatch,
  pincode,
  positiveNumber,
  requiredEmail,
  requiredName,
  requiredText,
} from '@/lib/form-validation'

const STEPS = [
  { id: 1, label: 'Account', icon: Smartphone },
  { id: 2, label: 'Business', icon: Store },
  { id: 3, label: 'Location', icon: MapPin },
  { id: 4, label: 'Details', icon: User },
] as const

const BENEFITS = [
  {
    icon: Users,
    tone: 'red' as const,
    stat: '3×',
    title: 'More footfall',
    desc: 'Lo-ji members discover your outlet and visit to redeem deals.',
  },
  {
    icon: QrCode,
    tone: 'dark' as const,
    stat: '<10s',
    title: 'Easy verification',
    desc: 'Scan QR or enter code — OTP-secured redemptions in seconds.',
  },
  {
    icon: BarChart3,
    tone: 'red' as const,
    stat: '24/7',
    title: 'Track performance',
    desc: "See today's redemptions and history from your outlet login.",
  },
] as const

type FormState = {
  ownerName: string
  mobile: string
  email: string
  password: string
  confirmPassword: string
  businessName: string
  city: string
  state: string
  pincode: string
  address: string
  discount: string
  specialDiscount: string
  specialDiscountUntil: string
  openDays: string
  openTime: string
  closeTime: string
  timeNote: string
  description: string
}

const INITIAL: FormState = {
  ownerName: '',
  mobile: '',
  email: '',
  password: '',
  confirmPassword: '',
  businessName: '',
  city: '',
  state: '',
  pincode: '',
  address: '',
  discount: '20',
  specialDiscount: '',
  specialDiscountUntil: '',
  openDays: 'Mon–Sun',
  openTime: '10:00 AM',
  closeTime: '10:00 PM',
  timeNote: '',
  description: '',
}

type PhotoMeta = { name: string; type?: string; size?: number }

export function JoinOutletFormPage() {
  const [step, setStep] = useState(1)
  const [authed, setAuthed] = useState(false)
  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [debugOtp, setDebugOtp] = useState<string | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState<FormState>(INITIAL)
  const [photos, setPhotos] = useState<PhotoMeta[]>([])
  const [showPass, setShowPass] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof FormState | 'otp', string>>
  >({})

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await api<{
          fullName?: string | null
          mobile?: string
          email?: string | null
        }>('/auth/me')
        if (cancelled || !res.data) return
        setAuthed(true)
        setForm((f) => ({
          ...f,
          ownerName: res.data?.fullName?.trim() || f.ownerName,
          mobile: (res.data?.mobile || f.mobile).replace(/\D/g, '').slice(-10),
          email: res.data?.email || f.email,
        }))
        setStep(2)
      } catch {
        /* need signup */
      } finally {
        if (!cancelled) setCheckingSession(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    const html = document.documentElement
    html.classList.add('no-scrollbar')
    document.body.classList.add('no-scrollbar')
    return () => {
      html.classList.remove('no-scrollbar')
      document.body.classList.remove('no-scrollbar')
    }
  }, [])

  // Already logged-in outlet admin → skip form, open workspace
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const { hasOutletSession } = await import('@/lib/outlet-partner')
        if (await hasOutletSession()) {
          if (!cancelled) window.location.replace('/outlet')
        }
      } catch {
        /* stay on join form */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  function update(key: keyof FormState, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
    setError('')
    setFieldErrors((fe) => ({ ...fe, [key]: undefined }))
  }

  function digitsMobile() {
    return form.mobile.replace(/\D/g, '').slice(-10)
  }

  async function sendOtp() {
    setError('')
    const next = {
      ownerName: requiredName(form.ownerName, 'Full name') ?? undefined,
      mobile: indianMobile(form.mobile) ?? undefined,
    }
    setFieldErrors(next)
    const top = firstError(next.ownerName, next.mobile)
    if (top) {
      setError(top)
      return
    }
    setLoading(true)
    try {
      const res = await api<{ debugOtp?: string }>('/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({
          mobile: digitsMobile(),
          purpose: 'SIGNUP',
          fullName: form.ownerName.trim(),
        }),
      })
      setDebugOtp(res.data?.debugOtp ?? null)
      setOtpSent(true)
      setOtp('')
    } catch (err) {
      try {
        const res = await api<{ debugOtp?: string }>('/auth/request-otp', {
          method: 'POST',
          body: JSON.stringify({
            mobile: digitsMobile(),
            purpose: 'LOGIN',
          }),
        })
        setDebugOtp(res.data?.debugOtp ?? null)
        setOtpSent(true)
        setOtp('')
      } catch {
        setError(err instanceof Error ? err.message : 'Could not send OTP')
      }
    } finally {
      setLoading(false)
    }
  }

  async function verifyOtp() {
    setError('')
    const otpErr = otpCode(otp) ?? undefined
    setFieldErrors({ otp: otpErr })
    if (otpErr) {
      setError(otpErr)
      return
    }
    setLoading(true)
    try {
      const payload = {
        mobile: digitsMobile(),
        otp: otp.replace(/\D/g, '').slice(0, 6),
        fullName: form.ownerName.trim(),
      }
      try {
        await api('/auth/verify-otp', {
          method: 'POST',
          body: JSON.stringify({ ...payload, purpose: 'SIGNUP' }),
        })
      } catch {
        await api('/auth/verify-otp', {
          method: 'POST',
          body: JSON.stringify({ ...payload, purpose: 'LOGIN' }),
        })
      }
      setAuthed(true)
      setStep(2)
      setOtpSent(false)
      setOtp('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed')
    } finally {
      setLoading(false)
    }
  }

  function next() {
    setError('')
    if (step === 2) {
      const nextErrs = {
        businessName:
          requiredName(form.businessName, 'Business name') ?? undefined,
        ownerName: requiredName(form.ownerName, 'Owner name') ?? undefined,
        email: requiredEmail(form.email) ?? undefined,
        password: passwordRules(form.password) ?? undefined,
        confirmPassword:
          passwordsMatch(form.password, form.confirmPassword) ?? undefined,
      }
      setFieldErrors(nextErrs)
      const top = firstError(
        nextErrs.businessName,
        nextErrs.ownerName,
        nextErrs.email,
        nextErrs.password,
        nextErrs.confirmPassword,
      )
      if (top) {
        setError(top)
        return
      }
    }
    if (step === 3) {
      const nextErrs = {
        city: requiredText(form.city, 'City') ?? undefined,
        address: requiredText(form.address, 'Address', 5) ?? undefined,
        pincode: pincode(form.pincode) ?? undefined,
        discount:
          positiveNumber(form.discount, 'Discount %', {
            min: 1,
            max: 100,
          }) ?? undefined,
        openDays: requiredText(form.openDays, 'Opening days') ?? undefined,
        openTime: requiredText(form.openTime, 'Open time') ?? undefined,
        closeTime: requiredText(form.closeTime, 'Close time') ?? undefined,
      }
      setFieldErrors(nextErrs)
      const top = firstError(
        nextErrs.city,
        nextErrs.address,
        nextErrs.pincode,
        nextErrs.discount,
        nextErrs.openDays,
        nextErrs.openTime,
        nextErrs.closeTime,
      )
      if (top) {
        setError(top)
        return
      }
    }
    setStep((s) => Math.min(4, s + 1))
  }

  function back() {
    setError('')
    if (step === 2 && authed) {
      return
    }
    setStep((s) => Math.max(authed ? 2 : 1, s - 1))
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (step !== 4) return
    setError('')
    if (!authed) {
      setError('Please verify your mobile first.')
      setStep(1)
      return
    }
    const finalErrs = {
      businessName:
        requiredName(form.businessName, 'Business name') ?? undefined,
      ownerName: requiredName(form.ownerName, 'Owner name') ?? undefined,
      email: requiredEmail(form.email) ?? undefined,
      password: passwordRules(form.password) ?? undefined,
      confirmPassword:
        passwordsMatch(form.password, form.confirmPassword) ?? undefined,
      city: requiredText(form.city, 'City') ?? undefined,
      address: requiredText(form.address, 'Address', 5) ?? undefined,
      pincode: pincode(form.pincode) ?? undefined,
      discount:
        positiveNumber(form.discount, 'Discount %', {
          min: 1,
          max: 100,
        }) ?? undefined,
      openDays: requiredText(form.openDays, 'Opening days') ?? undefined,
      openTime: requiredText(form.openTime, 'Open time') ?? undefined,
      closeTime: requiredText(form.closeTime, 'Close time') ?? undefined,
    }
    setFieldErrors(finalErrs)
    const top = firstError(...Object.values(finalErrs))
    if (top) {
      setError(top)
      return
    }
    setLoading(true)
    try {
      await api('/outlet-applications', {
        method: 'POST',
        body: JSON.stringify({
          businessName: form.businessName.trim(),
          ownerName: form.ownerName.trim(),
          mobile: digitsMobile(),
          email: form.email.trim(),
          password: form.password,
          city: form.city.trim(),
          state: form.state.trim() || null,
          pincode: form.pincode.trim() || null,
          address: form.address.trim(),
          description: form.description.trim() || null,
          discount: form.discount.trim(),
          specialDiscount: form.specialDiscount.trim() || null,
          specialDiscountUntil: form.specialDiscountUntil.trim() || null,
          images: photos.length ? photos : null,
          openingInfo: {
            days: form.openDays.trim(),
            open: form.openTime.trim(),
            close: form.closeTime.trim(),
            note: form.timeNote.trim() || undefined,
            discountPercent: form.discount.trim(),
            specialDiscount: form.specialDiscount.trim() || undefined,
            specialDiscountUntil:
              form.specialDiscountUntil.trim() || undefined,
          },
        }),
      })
      try {
        const { markOutletPending } = await import('@/lib/outlet-partner')
        markOutletPending(form.email.trim())
      } catch {
        /* ignore */
      }
      // Take partner straight to outlet login with email pre-filled
      window.location.href = `/outlet?email=${encodeURIComponent(form.email.trim())}`
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not submit application. Please try again.',
      )
      setLoading(false)
    }
  }

  const stepTitles: Record<number, { title: string; sub: string }> = {
    1: {
      title: 'Create account',
      sub: 'Sign up and verify mobile with OTP before business details.',
    },
    2: {
      title: 'Business basics',
      sub: 'Account verified — now add your store details.',
    },
    3: {
      title: 'Location & timings',
      sub: 'Address, open hours, and your member discount.',
    },
    4: {
      title: 'About & photos',
      sub: 'Help us review your outlet faster.',
    },
  }

  return (
    <>
      <CustomerNav />
      <main className="relative min-h-screen overflow-hidden bg-[#0b0e14] pt-14 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_20%_0%,rgba(255,45,111,.18),transparent_45%),radial-gradient(ellipse_at_90%_20%,rgba(168,85,247,.14),transparent_40%)]"
        />
        <div className="relative mx-auto grid max-w-xl gap-6 px-3 py-6 md:max-w-5xl md:gap-8 md:px-5 md:py-10 lg:max-w-6xl lg:grid-cols-[0.85fr_1.15fr] lg:items-start lg:gap-10 lg:py-12">
          {/* LEFT — value prop */}
          <aside className="lg:sticky lg:top-24">
            <div className="overflow-hidden rounded-2xl border border-white/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/media/own-business.jpg"
                alt=""
                className="aspect-[16/10] w-full object-cover object-[70%_center]"
              />
            </div>
            <p className="mt-4 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#ff2d6f] sm:mt-6 sm:text-[11px] sm:tracking-[0.18em]">
              Partner onboarding
            </p>
            <h1 className="mt-2 font-display text-[1.45rem] font-bold leading-[1.2] tracking-tight text-white sm:mt-3 sm:text-[1.85rem]">
              Own a Business?
            </h1>
            <p className="mt-1.5 text-[14px] font-semibold text-white/90 sm:mt-2 sm:text-base">
              Turn your outlet into a Lo-ji experience.
            </p>
            <p className="mt-1.5 max-w-md text-[13px] leading-relaxed text-white/60 sm:mt-2 sm:text-sm sm:leading-6">
              Get discovered by new customers and grow your business with Lo-ji.
              Verify mobile, add store details, and go live after a quick review.
            </p>

            <ul className="mt-5 space-y-0 divide-y divide-white/10 border-y border-white/10 sm:mt-7">
              {BENEFITS.map((b) => (
                <li key={b.title} className="flex gap-3 py-3 sm:gap-3.5 sm:py-4">
                  <span
                    className={`grid size-9 shrink-0 place-items-center rounded-lg sm:size-10 ${
                      b.tone === 'dark'
                        ? 'bg-white/10 text-white'
                        : 'bg-[rgba(255,45,111,0.15)] text-[#ff2d6f]'
                    }`}
                  >
                    <b.icon className="size-3.5 sm:size-4" strokeWidth={2} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-white sm:text-sm">
                      <span className="text-[#ff2d6f]">{b.stat}</span>{' '}
                      {b.title}
                    </p>
                    <p className="mt-0.5 text-[12px] leading-5 text-white/55 sm:text-sm sm:leading-6">
                      {b.desc}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <p className="mt-6 text-xs text-white/45">
              Already approved?{' '}
              <a
                href="/outlet"
                className="font-semibold text-[#ff2d6f] hover:underline"
              >
                Outlet login →
              </a>
            </p>
          </aside>

          {/* RIGHT — form */}
          <div className="min-w-0 self-start">
            {checkingSession ? (
              <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.04] px-5 py-8 text-sm text-white/60">
                <Loader2 className="size-4 animate-spin text-[#ff2d6f]" />
                Checking account…
              </div>
            ) : (
              <>
                {/* Stepper */}
                <div className="mb-6">
                  <div className="flex items-center justify-between gap-2">
                    {STEPS.map((s) => {
                      const active = step === s.id
                      const doneStep = step > s.id || (s.id === 1 && authed)
                      return (
                        <div key={s.id} className="flex min-w-0 flex-1 flex-col items-center gap-2">
                          <span
                            className={`grid size-8 place-items-center rounded-md text-xs font-semibold ${
                              active
                                ? 'bg-[#ff2d6f] text-white'
                                : doneStep
                                  ? 'bg-emerald-500 text-white'
                                  : 'border border-white/15 bg-white/5 text-white/40'
                            }`}
                          >
                            {doneStep && !active ? (
                              <Check className="size-3.5" strokeWidth={2.5} />
                            ) : (
                              s.id
                            )}
                          </span>
                          <p
                            className={`truncate text-[11px] font-medium ${
                              active
                                ? 'text-white'
                                : doneStep
                                  ? 'text-emerald-400'
                                  : 'text-white/40'
                            }`}
                          >
                            {s.label}
                          </p>
                        </div>
                      )
                    })}
                  </div>
                  <div className="mt-3 h-1 overflow-hidden rounded-sm bg-white/10">
                    <div
                      className="h-full rounded-sm bg-[#ff2d6f] transition-all duration-300"
                      style={{ width: `${((step - 1) / (STEPS.length - 1)) * 100}%` }}
                    />
                  </div>
                </div>

                <form
                  onSubmit={onSubmit}
                  className="no-scrollbar overflow-visible rounded-xl border border-white/12 bg-[#141820] p-5 shadow-[0_16px_40px_rgba(0,0,0,.35)] sm:p-7"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={step}
                      initial={false}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -8 }}
                      transition={{ duration: 0.18 }}
                      className="space-y-5"
                    >
                      <div className="border-b border-white/10 pb-4">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--redeem-red)]">
                          Step {step} of {STEPS.length}
                        </p>
                        <h2 className="mt-1 font-display text-xl font-bold tracking-tight text-white">
                          {stepTitles[step]?.title}
                        </h2>
                        <p className="mt-1 text-sm text-white/55">
                          {stepTitles[step]?.sub}
                        </p>
                      </div>

                      {step === 1 && (
                        <>
                          {!otpSent ? (
                            <div className="grid gap-4">
                              <IconField
                                label="Full name"
                                icon={<User className="size-4" />}
                                value={form.ownerName}
                                onChange={(v) => update('ownerName', v)}
                                required
                                placeholder="Owner full name"
                                error={fieldErrors.ownerName}
                              />
                              <label className="block">
                                <span className="text-[12px] font-medium text-white/65">
                                  Mobile number
                                </span>
                                <div
                                  className={`mt-1.5 flex overflow-hidden rounded-lg border bg-white/5 focus-within:border-[#ff2d6f] focus-within:ring-2 focus-within:ring-[#ff2d6f]/20 ${
                                    fieldErrors.mobile
                                      ? 'border-red-400'
                                      : 'border-white/15'
                                  }`}
                                >
                                  <span className="grid place-items-center px-3 text-white/40">
                                    <Phone className="size-4" />
                                  </span>
                                  <span className="grid place-items-center border-r border-white/10 pr-2 text-sm font-medium text-white/50">
                                    +91
                                  </span>
                                  <input
                                    value={form.mobile}
                                    onChange={(e) =>
                                      update(
                                        'mobile',
                                        e.target.value.replace(/\D/g, '').slice(0, 10),
                                      )
                                    }
                                    inputMode="numeric"
                                    placeholder="9876543210"
                                    className="h-11 flex-1 bg-transparent px-2.5 text-sm text-white outline-none placeholder:text-white/35"
                                  />
                                </div>
                                <FieldHint message={fieldErrors.mobile} />
                              </label>
                              <PrimaryBtn
                                loading={loading}
                                onClick={sendOtp}
                                label="Send OTP"
                              />
                            </div>
                          ) : (
                            <div className="space-y-4">
                              <p className="rounded-xl bg-white/5 px-4 py-3 text-sm text-white/65">
                                OTP sent to{' '}
                                <span className="font-bold text-white">
                                  +91 {digitsMobile()}
                                </span>
                              </p>
                              <IconField
                                label="6-digit OTP"
                                icon={<Lock className="size-4" />}
                                value={otp}
                                onChange={(v) => {
                                  setOtp(v.replace(/\D/g, '').slice(0, 6))
                                  setFieldErrors((f) => ({ ...f, otp: undefined }))
                                }}
                                placeholder="••••••"
                                error={fieldErrors.otp}
                              />
                              {debugOtp ? (
                                <p className="rounded-lg bg-amber-500/15 px-3 py-2 text-xs text-amber-200">
                                  Test OTP (SMS not configured):{' '}
                                  <span className="font-mono font-bold tracking-widest">
                                    {debugOtp}
                                  </span>
                                </p>
                              ) : null}
                              <PrimaryBtn
                                loading={loading}
                                onClick={verifyOtp}
                                label="Verify OTP & continue"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setOtpSent(false)
                                  setOtp('')
                                  setDebugOtp(null)
                                  setError('')
                                }}
                                className="w-full text-center text-xs font-bold text-white/50"
                              >
                                Change number
                              </button>
                            </div>
                          )}
                        </>
                      )}

                      {step === 2 && (
                        <>
                          <div className="flex items-center gap-2.5 rounded-lg border border-emerald-400/30 bg-emerald-500/15 px-3.5 py-2.5 text-sm text-emerald-300">
                            <Check className="size-4 shrink-0 text-emerald-600" strokeWidth={2.5} />
                            <span>
                              Verified · {form.ownerName || 'Owner'} · +91{' '}
                              {digitsMobile()}
                            </span>
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <IconField
                              label="Business name"
                              icon={<Store className="size-4" />}
                              value={form.businessName}
                              onChange={(v) => update('businessName', v)}
                              required
                              placeholder="e.g. Zest Kitchen"
                              error={fieldErrors.businessName}
                            />
                            <IconField
                              label="Owner name"
                              icon={<User className="size-4" />}
                              value={form.ownerName}
                              onChange={(v) => update('ownerName', v)}
                              required
                              placeholder="Full name"
                              error={fieldErrors.ownerName}
                            />
                            <IconField
                              label="Mobile"
                              icon={<Phone className="size-4" />}
                              value={digitsMobile()}
                              onChange={() => {}}
                              required
                              readOnly
                              placeholder="Verified"
                            />
                            <IconField
                              label="Login email"
                              icon={<Mail className="size-4" />}
                              value={form.email}
                              onChange={(v) => update('email', v)}
                              type="email"
                              required
                              placeholder="you@store.com"
                              error={fieldErrors.email}
                            />
                            <IconField
                              label="Login password"
                              icon={<Lock className="size-4" />}
                              value={form.password}
                              onChange={(v) => update('password', v)}
                              type={showPass ? 'text' : 'password'}
                              required
                              placeholder="Min 8 chars · letters + numbers"
                              error={fieldErrors.password}
                              suffix={
                                <button
                                  type="button"
                                  onClick={() => setShowPass((v) => !v)}
                                  className="text-white/40 hover:text-white/70"
                                  aria-label="Toggle password"
                                >
                                  {showPass ? (
                                    <EyeOff className="size-4" />
                                  ) : (
                                    <Eye className="size-4" />
                                  )}
                                </button>
                              }
                            />
                            <IconField
                              label="Confirm password"
                              icon={<Lock className="size-4" />}
                              value={form.confirmPassword}
                              onChange={(v) => update('confirmPassword', v)}
                              type={showConfirm ? 'text' : 'password'}
                              required
                              placeholder="Re-enter password"
                              error={fieldErrors.confirmPassword}
                              suffix={
                                <button
                                  type="button"
                                  onClick={() => setShowConfirm((v) => !v)}
                                  className="text-white/40 hover:text-white/70"
                                  aria-label="Toggle confirm password"
                                >
                                  {showConfirm ? (
                                    <EyeOff className="size-4" />
                                  ) : (
                                    <Eye className="size-4" />
                                  )}
                                </button>
                              }
                            />
                          </div>
                        </>
                      )}

                      {step === 3 && (
                        <>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <IconField
                              label="City"
                              icon={<MapPin className="size-4" />}
                              value={form.city}
                              onChange={(v) => update('city', v)}
                              required
                              placeholder="e.g. Bengaluru"
                              error={fieldErrors.city}
                            />
                            <IconField
                              label="State"
                              icon={<MapPin className="size-4" />}
                              value={form.state}
                              onChange={(v) => update('state', v)}
                              placeholder="e.g. Karnataka"
                            />
                            <IconField
                              label="Pincode"
                              icon={<MapPin className="size-4" />}
                              value={form.pincode}
                              onChange={(v) =>
                                update(
                                  'pincode',
                                  v.replace(/\D/g, '').slice(0, 6),
                                )
                              }
                              placeholder="560001"
                              error={fieldErrors.pincode}
                            />
                            <IconField
                              label="Regular discount you will offer (%)"
                              icon={<Store className="size-4" />}
                              value={form.discount}
                              onChange={(v) => update('discount', v)}
                              required
                              placeholder="20"
                              error={fieldErrors.discount}
                            />
                            <IconField
                              label="Special discount % (optional)"
                              icon={<Store className="size-4" />}
                              value={form.specialDiscount}
                              onChange={(v) => update('specialDiscount', v)}
                              placeholder="e.g. 30"
                            />
                            <label className="block sm:col-span-2">
                              <span className="text-[12px] font-medium text-white/65">
                                Special discount valid until
                              </span>
                              <input
                                type="date"
                                value={form.specialDiscountUntil}
                                onChange={(e) =>
                                  update('specialDiscountUntil', e.target.value)
                                }
                                className="mt-1.5 h-11 w-full rounded-lg border border-white/15 bg-white/5 px-3.5 text-sm text-white outline-none focus:border-[#ff2d6f] focus:ring-2 focus:ring-[#ff2d6f]/20"
                              />
                              <p className="mt-1 text-[11px] text-white/40">
                                Leave empty if you only offer the regular discount.
                              </p>
                            </label>
                          </div>
                          <IconField
                            label="Full address"
                            icon={<MapPin className="size-4" />}
                            value={form.address}
                            onChange={(v) => update('address', v)}
                            required
                            placeholder="Street, area, landmark"
                            error={fieldErrors.address}
                          />
                          <div className="grid gap-4 sm:grid-cols-3">
                            <IconField
                              label="Open days"
                              icon={<Store className="size-4" />}
                              value={form.openDays}
                              onChange={(v) => update('openDays', v)}
                              required
                              placeholder="Mon–Sun"
                              error={fieldErrors.openDays}
                            />
                            <IconField
                              label="Opens at"
                              icon={<Store className="size-4" />}
                              value={form.openTime}
                              onChange={(v) => update('openTime', v)}
                              required
                              placeholder="10:00 AM"
                              error={fieldErrors.openTime}
                            />
                            <IconField
                              label="Closes at"
                              icon={<Store className="size-4" />}
                              value={form.closeTime}
                              onChange={(v) => update('closeTime', v)}
                              required
                              placeholder="10:00 PM"
                              error={fieldErrors.closeTime}
                            />
                          </div>
                          <IconField
                            label="Timing note (optional)"
                            icon={<Store className="size-4" />}
                            value={form.timeNote}
                            onChange={(v) => update('timeNote', v)}
                            placeholder="e.g. Last redemption 30 mins before close"
                          />
                        </>
                      )}

                      {step === 4 && (
                        <>
                          <label className="block">
                            <span className="text-[12px] font-medium text-white/65">
                              About your outlet
                            </span>
                            <textarea
                              value={form.description}
                              onChange={(e) =>
                                update('description', e.target.value)
                              }
                              rows={4}
                              className="mt-1.5 w-full rounded-lg border border-white/15 bg-white/5 px-3.5 py-2.5 text-sm text-white outline-none transition placeholder:text-white/35 focus:border-[#ff2d6f] focus:ring-2 focus:ring-[#ff2d6f]/20"
                              placeholder="Cuisine, categories, specialty…"
                            />
                          </label>
                          <div className="rounded-lg border border-dashed border-white/20 bg-white/[0.03] px-4 py-5">
                            <div className="text-center">
                              <Upload className="mx-auto size-5 text-white/40" />
                              <p className="mt-2 text-sm font-semibold text-white">
                                Outlet photos / logo
                              </p>
                              <p className="mt-1 text-xs text-white/50">
                                Optional — select images (they stay listed until
                                you submit).
                              </p>
                              <label className="mt-3 inline-flex cursor-pointer items-center justify-center rounded-lg border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white/80 hover:bg-white/10">
                                Choose photos
                                <input
                                  type="file"
                                  accept="image/*"
                                  multiple
                                  className="sr-only"
                                  onChange={(e) => {
                                    const files = Array.from(e.target.files ?? [])
                                    setPhotos(
                                      files.slice(0, 8).map((f) => ({
                                        name: f.name,
                                        type: f.type,
                                        size: f.size,
                                      })),
                                    )
                                  }}
                                />
                              </label>
                            </div>
                            {photos.length > 0 ? (
                              <ul className="mt-4 space-y-1.5 border-t border-white/10 pt-3 text-left">
                                {photos.map((p) => (
                                  <li
                                    key={p.name + String(p.size)}
                                    className="flex items-center justify-between gap-2 text-xs text-white/55"
                                  >
                                    <span className="truncate font-medium text-white/85">
                                      {p.name}
                                    </span>
                                    <button
                                      type="button"
                                      className="shrink-0 font-semibold text-red-600"
                                      onClick={() =>
                                        setPhotos((list) =>
                                          list.filter(
                                            (x) =>
                                              !(
                                                x.name === p.name &&
                                                x.size === p.size
                                              ),
                                          ),
                                        )
                                      }
                                    >
                                      Remove
                                    </button>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </div>
                          <div className="rounded-lg border border-white/12 bg-white/[0.04] px-4 py-3.5 text-sm text-white/60">
                            <p className="text-[12px] font-semibold uppercase tracking-wide text-white/45">
                              Application summary
                            </p>
                            <p className="mt-1.5 font-medium text-white">
                              {form.businessName || '—'} · {form.city || '—'} ·{' '}
                              {form.discount || '—'}% off
                              {form.specialDiscount
                                ? ` · special ${form.specialDiscount}%`
                                : ''}
                            </p>
                            {form.specialDiscountUntil ? (
                              <p className="mt-1 text-xs text-white/50">
                                Special valid until {form.specialDiscountUntil}
                              </p>
                            ) : null}
                            <p className="mt-1 text-xs text-white/50">
                              {form.ownerName} · +91 {digitsMobile()}
                            </p>
                            {photos.length > 0 ? (
                              <p className="mt-1 text-xs text-white/50">
                                {photos.length} photo
                                {photos.length > 1 ? 's' : ''} attached
                              </p>
                            ) : null}
                          </div>
                        </>
                      )}
                    </motion.div>
                  </AnimatePresence>

                  {error ? (
                    <p className="mt-4 rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">
                      {error}
                    </p>
                  ) : null}

                  {step > 1 ? (
                    <div className="mt-7 flex items-center gap-3">
                      {step > 2 ? (
                        <button
                          type="button"
                          onClick={back}
                          className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/15 px-4 text-sm font-semibold text-white/80 transition hover:bg-white/5"
                        >
                          <ArrowLeft className="size-4" />
                          Back
                        </button>
                      ) : null}
                      {step < 4 ? (
                        <button
                          type="button"
                          onClick={next}
                          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--redeem-red)] text-sm font-semibold text-white transition hover:bg-[#e02660]"
                        >
                          Next step
                          <ArrowRight className="size-4" />
                        </button>
                      ) : (
                        <button
                          type="submit"
                          disabled={loading}
                          className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--redeem-red)] text-sm font-semibold text-white transition hover:bg-[#e02660] disabled:opacity-60"
                        >
                          {loading ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : null}
                          Submit application
                          {!loading && <ArrowRight className="size-4" />}
                        </button>
                      )}
                    </div>
                  ) : null}
                </form>
              </>
            )}
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}

function PrimaryBtn({
  loading,
  onClick,
  label,
}: {
  loading: boolean
  onClick: () => void
  label: string
}) {
  return (
    <button
      type="button"
      disabled={loading}
      onClick={onClick}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[var(--redeem-red)] text-sm font-semibold text-white transition hover:bg-[#e02660] disabled:opacity-60"
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : null}
      {label}
      {!loading && <ArrowRight className="size-4" />}
    </button>
  )
}

function IconField({
  label,
  icon,
  value,
  onChange,
  required,
  type = 'text',
  placeholder,
  readOnly,
  suffix,
  error,
}: {
  label: string
  icon: ReactNode
  value: string
  onChange: (v: string) => void
  required?: boolean
  type?: string
  placeholder?: string
  readOnly?: boolean
  suffix?: ReactNode
  error?: string
}) {
  return (
    <label className="block">
      <span className="text-[12px] font-medium text-white/65">{label}</span>
      <div
        className={`mt-1.5 flex items-center overflow-hidden rounded-lg border bg-white/5 transition focus-within:border-[#ff2d6f] focus-within:ring-2 focus-within:ring-[#ff2d6f]/20 ${
          error ? 'border-red-400' : 'border-white/15'
        } ${readOnly ? 'bg-white/[0.03]' : ''}`}
      >
        <span className="grid place-items-center pl-3 text-white/40">{icon}</span>
        <input
          type={type}
          value={value}
          placeholder={placeholder}
          readOnly={readOnly}
          onChange={(e) => onChange(e.target.value)}
          className="h-11 flex-1 bg-transparent px-2.5 text-sm text-white outline-none placeholder:text-white/35 disabled:text-white/40"
        />
        {suffix ? <span className="pr-3">{suffix}</span> : null}
      </div>
      <FieldHint message={error} />
    </label>
  )
}
