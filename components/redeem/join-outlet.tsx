'use client'

import { FormEvent, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Camera,
  Check,
  ChevronLeft,
  ImagePlus,
  Loader2,
  MapPin,
  Store,
  X,
} from 'lucide-react'
import { CustomerNav, SiteFooter } from '@/components/redeem/chrome'
import { api } from '@/lib/redeem'
import {
  FieldHint,
  firstError,
  indianMobile,
  pincode,
  requiredEmail,
  requiredName,
  requiredText,
} from '@/lib/form-validation'

const CATEGORIES = [
  'Restaurant',
  'Cafe',
  'Salon',
  'Spa',
  'Gym',
  'Retail',
  'Other',
] as const

const OFFER_OPTIONS = [
  'Food & dining',
  'Beverages / chai / coffee',
  'Desserts',
  'Mocktails',
  'Salon services',
  'Haircut / styling',
  'Spa / massage',
  'Fashion / retail',
  'Fitness / gym',
  'Packages / events',
  'Other',
] as const

const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const

type DaySchedule = {
  day: (typeof DAYS)[number]
  open: string
  close: string
  closed: boolean
}

type FormState = {
  businessName: string
  category: string
  ownerName: string
  mobile: string
  email: string
  address: string
  city: string
  pincode: string
  googleMapsUrl: string
  description: string
  capacity: string
  offerOn: string[]
  schedule: DaySchedule[]
  logo: string | null
  coverImage: string | null
  gallery: string[]
}

const INITIAL_SCHEDULE: DaySchedule[] = DAYS.map((day) => ({
  day,
  open: '11:00',
  close: '23:00',
  closed: false,
}))

const INITIAL: FormState = {
  businessName: '',
  category: '',
  ownerName: '',
  mobile: '',
  email: '',
  address: '',
  city: '',
  pincode: '',
  googleMapsUrl: '',
  description: '',
  capacity: '',
  offerOn: [],
  schedule: INITIAL_SCHEDULE,
  logo: null,
  coverImage: null,
  gallery: [],
}

function capacityLabel(category: string) {
  if (category === 'Salon' || category === 'Spa') {
    return 'Service seats / chairs capacity'
  }
  if (category === 'Gym') return 'Member capacity (approx.)'
  if (category === 'Retail') return 'Store footfall capacity (approx.)'
  if (category === 'Restaurant' || category === 'Cafe') {
    return 'Seating capacity (people)'
  }
  return 'Outlet capacity'
}

function capacityHint(category: string) {
  if (category === 'Salon' || category === 'Spa') {
    return 'How many customers can you serve at once?'
  }
  if (category === 'Restaurant' || category === 'Cafe') {
    return 'Total seats / covers at your outlet'
  }
  return 'Approximate number your outlet can handle'
}

async function fileToJpegDataUrl(file: File, maxSide = 960, quality = 0.72) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.max(1, Math.round(bitmap.width * scale))
  const h = Math.max(1, Math.round(bitmap.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process image')
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const dataUrl = canvas.toDataURL('image/jpeg', quality)
  if (dataUrl.length > 750_000) {
    throw new Error('Image too large — try a smaller photo')
  }
  return dataUrl
}

function formatTimeDisplay(value: string) {
  if (!value) return '—'
  const [hStr, mStr] = value.split(':')
  let h = Number(hStr)
  const m = mStr || '00'
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12 || 12
  return `${h}:${m} ${ampm}`
}

export function JoinOutletFormPage() {
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [mapsOpen, setMapsOpen] = useState(false)
  const [form, setForm] = useState<FormState>(INITIAL)
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<keyof FormState | 'category' | 'offerOn', string>>
  >({})

  const logoRef = useRef<HTMLInputElement>(null)
  const coverRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const logoCameraRef = useRef<HTMLInputElement>(null)
  const coverCameraRef = useRef<HTMLInputElement>(null)
  const galleryCameraRef = useRef<HTMLInputElement>(null)
  const [photoPicker, setPhotoPicker] = useState<
    null | 'logo' | 'cover' | 'gallery'
  >(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const { hasOutletSession } = await import('@/lib/outlet-partner')
        if (await hasOutletSession()) {
          if (!cancelled) window.location.replace('/outlet/dashboard')
        }
      } catch {
        /* stay on form */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }))
    setError('')
    setFieldErrors((fe) => ({ ...fe, [key]: undefined }))
  }

  function toggleOffer(opt: string) {
    setForm((f) => {
      const on = f.offerOn.includes(opt)
      return {
        ...f,
        offerOn: on ? f.offerOn.filter((x) => x !== opt) : [...f.offerOn, opt],
      }
    })
    setFieldErrors((fe) => ({ ...fe, offerOn: undefined }))
    setError('')
  }

  function validateStep(s: number): boolean {
    if (s === 1) {
      const next = {
        businessName:
          requiredName(form.businessName, 'Outlet / business name') ??
          undefined,
        category: !form.category ? 'Select a business category' : undefined,
        ownerName:
          requiredName(form.ownerName, 'Owner / contact name') ?? undefined,
        mobile: indianMobile(form.mobile) ?? undefined,
        email: requiredEmail(form.email) ?? undefined,
      }
      setFieldErrors(next)
      const top = firstError(
        next.businessName,
        next.category,
        next.ownerName,
        next.mobile,
        next.email,
      )
      if (top) {
        setError(top)
        return false
      }
      return true
    }
    if (s === 2) {
      const next = {
        address: requiredText(form.address, 'Full address', 5) ?? undefined,
        city: requiredText(form.city, 'City') ?? undefined,
        pincode: pincode(form.pincode) ?? undefined,
      }
      setFieldErrors(next)
      const top = firstError(next.address, next.city, next.pincode)
      if (top) {
        setError(top)
        return false
      }
      return true
    }
    if (s === 3) {
      const next = {
        description:
          requiredText(form.description, 'Short description', 10, 200) ??
          undefined,
        capacity: !form.capacity.trim()
          ? 'Enter capacity'
          : undefined,
        offerOn:
          form.offerOn.length === 0
            ? 'Select at least one offer type'
            : undefined,
      }
      setFieldErrors(next)
      const top = firstError(
        next.description,
        next.capacity,
        next.offerOn,
      )
      if (top) {
        setError(top)
        return false
      }
      return true
    }
    if (s === 4) {
      if (!form.logo && !form.coverImage && form.gallery.length === 0) {
        setError('Add at least one photo (logo, cover, or gallery)')
        return false
      }
      return true
    }
    return true
  }

  function next() {
    setError('')
    if (!validateStep(step)) return
    setStep((s) => Math.min(4, s + 1))
  }

  function back() {
    setError('')
    setStep((s) => Math.max(1, s - 1))
  }

  function applyMondayToAll() {
    const mon = form.schedule[0]
    update(
      'schedule',
      form.schedule.map((row) =>
        row.day === 'Monday'
          ? row
          : {
              ...row,
              open: mon.open,
              close: mon.close,
              closed: mon.closed,
            },
      ),
    )
  }

  async function onPickImage(
    file: File | undefined,
    kind: 'logo' | 'cover' | 'gallery',
  ) {
    if (!file) return
    setError('')
    try {
      const dataUrl = await fileToJpegDataUrl(file)
      if (kind === 'logo') update('logo', dataUrl)
      else if (kind === 'cover') update('coverImage', dataUrl)
      else if (form.gallery.length < 3) {
        update('gallery', [...form.gallery, dataUrl])
      } else {
        setError('You can add up to 3 gallery photos')
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not read image')
    }
  }

  function submitApplication() {
    if (step !== 4 || loading) return
    setError('')
    if (!validateStep(1) || !validateStep(2) || !validateStep(3)) {
      setError('Please complete all required fields')
      return
    }
    if (!validateStep(4)) return
    void doSubmit()
  }

  async function doSubmit() {
    setLoading(true)
    try {
      const openDays = form.schedule
        .filter((d) => !d.closed)
        .map((d) => d.day.slice(0, 3))
        .join(', ')
      const firstOpen = form.schedule.find((d) => !d.closed)

      await api('/outlet-applications', {
        method: 'POST',
        body: JSON.stringify({
          businessName: form.businessName.trim(),
          ownerName: form.ownerName.trim(),
          mobile: form.mobile.replace(/\D/g, '').slice(-10),
          email: form.email.trim(),
          category: form.category,
          city: form.city.trim(),
          address: form.address.trim(),
          pincode: form.pincode.trim(),
          description: form.description.trim(),
          capacity: form.capacity.trim() || null,
          offerOn: form.offerOn,
          logo: form.logo,
          coverImage: form.coverImage,
          googleMapsUrl: form.googleMapsUrl.trim() || null,
          images: form.gallery.map((dataUrl, i) => ({
            name: `gallery-${i + 1}.jpg`,
            type: 'image/jpeg',
            size: dataUrl.length,
            dataUrl,
          })),
          openingInfo: {
            days: openDays || undefined,
            open: firstOpen?.open,
            close: firstOpen?.close,
            category: form.category,
            capacity: form.capacity.trim() || undefined,
            offerOn: form.offerOn,
            googleMapsUrl: form.googleMapsUrl.trim() || undefined,
            coverImage: form.coverImage || undefined,
            schedule: form.schedule,
          },
        }),
      })
      try {
        const { markOutletPending } = await import('@/lib/outlet-partner')
        markOutletPending(form.email.trim())
      } catch {
        /* ignore */
      }
      setSubmitted(true)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not submit application. Please try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  const titles: Record<number, { title: string; sub: string }> = {
    1: {
      title: 'Outlet basics',
      sub: 'Name, type and owner contact',
    },
    2: {
      title: 'Location',
      sub: 'Address customers will see',
    },
    3: {
      title: 'Offers & hours',
      sub: 'What you sell and when you open',
    },
    4: {
      title: 'Photos & review',
      sub: 'Logo, cover, then submit',
    },
  }

  const stepLabels = ['Basics', 'Location', 'Details', 'Photos'] as const

  const hoursSummary = form.schedule
    .map((d) =>
      d.closed
        ? `${d.day.slice(0, 3)} closed`
        : `${d.day.slice(0, 3)} ${formatTimeDisplay(d.open)}–${formatTimeDisplay(d.close)}`,
    )
    .join(' · ')

  return (
    <>
      <CustomerNav />
      <main className="relative min-h-screen overflow-x-hidden bg-[#0a0d10] pt-[4.25rem] text-white sm:pt-16">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[280px] bg-[radial-gradient(ellipse_at_top,rgba(255,48,56,.16),transparent_55%)]"
        />
        <div className="relative mx-auto w-full max-w-md px-3 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-4 sm:max-w-lg sm:px-4 sm:pb-28 sm:pt-6">
          {submitted ? (
            <div className="relative overflow-hidden rounded-[1.25rem] border border-white/10 bg-[#12161e] px-5 py-9 text-center shadow-[0_20px_50px_rgba(0,0,0,.35)]">
              <div
                aria-hidden
                className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.35),transparent_68%)]"
              />
              <div className="relative mx-auto grid size-14 place-items-center rounded-full bg-[var(--redeem-red)]/20 text-[var(--redeem-red)] ring-1 ring-[var(--redeem-red)]/30">
                <Check className="size-7" strokeWidth={2.5} />
              </div>
              <h1 className="relative mt-5 font-display text-[1.35rem] font-extrabold tracking-tight sm:text-2xl">
                Request submitted
              </h1>
              <p className="relative mx-auto mt-2.5 max-w-sm text-[13px] leading-relaxed text-white/60">
                Lo-ji team will review your outlet. Login credentials are sent
                after approval.
              </p>
              <p className="relative mt-4 inline-flex rounded-full border border-[var(--redeem-red)]/35 bg-[var(--redeem-red)]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--redeem-red)]">
                Status: PENDING
              </p>
              <a
                href="/"
                className="relative mt-7 flex h-10 w-full items-center justify-center rounded-xl bg-[var(--redeem-red)] text-[13px] font-bold text-white sm:h-11 sm:text-sm"
              >
                Done
              </a>
            </div>
          ) : (
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
              }}
              onKeyDown={(e) => {
                if (
                  e.key === 'Enter' &&
                  (e.target as HTMLElement).tagName !== 'TEXTAREA'
                ) {
                  e.preventDefault()
                }
              }}
              className="space-y-3.5"
            >
              {step === 1 ? (
                <div className="relative overflow-hidden rounded-[1.25rem] bg-[#12161e] p-3.5 ring-1 ring-white/10 sm:p-4">
                  <div
                    aria-hidden
                    className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-[radial-gradient(circle,rgba(255,48,56,.38),transparent_68%)]"
                  />
                  <div className="relative flex items-start gap-3">
                    <span className="grid size-10 place-items-center rounded-2xl bg-[var(--redeem-red)] text-white shadow-[0_8px_20px_rgba(255,48,56,.35)]">
                      <Store className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--redeem-red)]">
                        Partner with Lo-ji
                      </p>
                      <h1 className="mt-1 font-display text-[1.2rem] font-extrabold leading-tight tracking-tight sm:text-[1.4rem]">
                        Join as an outlet
                      </h1>
                      <p className="mt-1 text-[12px] leading-snug text-white/55">
                        4 quick steps · free to apply · get approved & go live
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="flex items-center gap-2.5">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={back}
                    className="inline-flex items-center gap-0.5 text-[13px] font-bold text-[var(--redeem-red)] transition hover:text-[#ff4580]"
                  >
                    <ChevronLeft className="size-4 shrink-0" strokeWidth={2.75} />
                    Back
                  </button>
                ) : (
                  <a
                    href="/"
                    className="inline-flex items-center gap-0.5 text-[13px] font-bold text-[var(--redeem-red)] transition hover:text-[#ff4580]"
                  >
                    <ChevronLeft className="size-4 shrink-0" strokeWidth={2.75} />
                    Home
                  </a>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex gap-1">
                    {[1, 2, 3, 4].map((n) => (
                      <span
                        key={n}
                        className={`h-1 flex-1 rounded-full transition ${
                          n < step
                            ? 'bg-[var(--redeem-red)]'
                            : n === step
                              ? 'bg-[var(--redeem-red)]/80'
                              : 'bg-white/10'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-1.5 text-[10px] font-semibold text-white/40">
                    Step {step}/4 · {stepLabels[step - 1]}
                  </p>
                </div>
              </div>

              <div>
                <h2 className="font-display text-[1.15rem] font-extrabold leading-tight tracking-tight sm:text-[1.35rem]">
                  {titles[step]?.title}
                </h2>
                <p className="mt-0.5 text-[12px] text-white/50">
                  {titles[step]?.sub}
                </p>
              </div>

              {step === 1 && (
                <div className="space-y-3 rounded-[1.15rem] border border-white/10 bg-[#12161e] p-3.5 sm:p-4">
                  <Field
                    label="Outlet / Business Name"
                    required
                    error={fieldErrors.businessName}
                  >
                    <input
                      value={form.businessName}
                      onChange={(e) => update('businessName', e.target.value)}
                      className={inputClass(fieldErrors.businessName)}
                      placeholder="e.g. Punjab Dhaba"
                      autoComplete="organization"
                    />
                  </Field>

                  <div>
                    <p className="mb-1.5 text-[11px] font-semibold text-white/65">
                      Business type{' '}
                      <span className="text-[var(--redeem-red)]">*</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {CATEGORIES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => update('category', c)}
                          className={`min-h-9 rounded-full border px-3 text-[12px] font-semibold transition ${
                            form.category === c
                              ? 'border-[var(--redeem-red)] bg-[var(--redeem-red)] text-white'
                              : 'border-white/12 bg-white/5 text-white/70 hover:border-white/25'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    <FieldHint message={fieldErrors.category} />
                  </div>

                  <Field
                    label="Owner / Contact Person"
                    required
                    error={fieldErrors.ownerName}
                  >
                    <input
                      value={form.ownerName}
                      onChange={(e) => update('ownerName', e.target.value)}
                      className={inputClass(fieldErrors.ownerName)}
                      placeholder="Full name"
                      autoComplete="name"
                    />
                  </Field>

                  <Field
                    label="Mobile Number"
                    required
                    error={fieldErrors.mobile}
                  >
                    <div
                      className={`flex overflow-hidden rounded-xl border bg-white/5 ${
                        fieldErrors.mobile
                          ? 'border-red-400'
                          : 'border-white/12 focus-within:border-[var(--redeem-red)]'
                      }`}
                    >
                      <span className="grid place-items-center border-r border-white/10 px-3 text-[13px] text-white/45">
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
                        className="h-11 flex-1 bg-transparent px-3 text-[13px] text-white outline-none placeholder:text-white/35 sm:h-12 sm:text-sm"
                        placeholder="9876543210"
                        autoComplete="tel"
                      />
                    </div>
                  </Field>

                  <Field label="Email" required error={fieldErrors.email}>
                    <input
                      type="email"
                      value={form.email}
                      onChange={(e) => update('email', e.target.value)}
                      className={inputClass(fieldErrors.email)}
                      placeholder="you@store.com"
                      autoComplete="email"
                    />
                  </Field>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-3 rounded-[1.15rem] border border-white/10 bg-[#12161e] p-3.5 sm:p-4">
                  <Field
                    label="Full Address"
                    required
                    error={fieldErrors.address}
                  >
                    <textarea
                      value={form.address}
                      onChange={(e) => update('address', e.target.value)}
                      rows={3}
                      className={`${inputClass(fieldErrors.address)} min-h-[84px] resize-none py-2.5`}
                      placeholder="Shop no., street, landmark"
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Field label="City" required error={fieldErrors.city}>
                      <input
                        value={form.city}
                        onChange={(e) => update('city', e.target.value)}
                        className={inputClass(fieldErrors.city)}
                        placeholder="Rohtak"
                      />
                    </Field>
                    <Field
                      label="Pincode"
                      required
                      error={fieldErrors.pincode}
                    >
                      <input
                        value={form.pincode}
                        onChange={(e) =>
                          update(
                            'pincode',
                            e.target.value.replace(/\D/g, '').slice(0, 6),
                          )
                        }
                        inputMode="numeric"
                        className={inputClass(fieldErrors.pincode)}
                        placeholder="124001"
                      />
                    </Field>
                  </div>

                  {!mapsOpen && !form.googleMapsUrl ? (
                    <button
                      type="button"
                      onClick={() => setMapsOpen(true)}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--redeem-red)]/40 bg-[var(--redeem-red)]/10 text-[12px] font-semibold text-[var(--redeem-red)] sm:h-11 sm:text-[13px]"
                    >
                      <MapPin className="size-3.5" />
                      Add Google Maps link
                    </button>
                  ) : (
                    <Field label="Google Maps link (optional)">
                      <input
                        value={form.googleMapsUrl}
                        onChange={(e) =>
                          update('googleMapsUrl', e.target.value)
                        }
                        className={inputClass()}
                        placeholder="Paste Google Maps link"
                        inputMode="url"
                      />
                    </Field>
                  )}
                </div>
              )}

              {step === 3 && (
                <div className="space-y-3">
                  <div className="space-y-3 rounded-[1.15rem] border border-white/10 bg-[#12161e] p-3.5 sm:p-4">
                    <Field
                      label="Short Description"
                      required
                      error={fieldErrors.description}
                    >
                      <textarea
                        value={form.description}
                        onChange={(e) =>
                          update(
                            'description',
                            e.target.value.slice(0, 200),
                          )
                        }
                        rows={3}
                        maxLength={200}
                        className={`${inputClass(fieldErrors.description)} min-h-[88px] resize-none py-2.5`}
                        placeholder="What makes your outlet special?"
                      />
                      <p className="mt-1 text-right text-[10px] text-white/40">
                        {form.description.length}/200
                      </p>
                    </Field>

                    <Field
                      label={capacityLabel(form.category || 'Other')}
                      required
                      error={fieldErrors.capacity}
                    >
                      <p className="mb-1 text-[10px] text-white/40">
                        {capacityHint(form.category || 'Other')}
                      </p>
                      <input
                        value={form.capacity}
                        onChange={(e) =>
                          update(
                            'capacity',
                            e.target.value.replace(/\D/g, '').slice(0, 4),
                          )
                        }
                        inputMode="numeric"
                        className={inputClass(fieldErrors.capacity)}
                        placeholder={
                          form.category === 'Salon' || form.category === 'Spa'
                            ? '8'
                            : '80'
                        }
                      />
                    </Field>
                  </div>

                  <div className="rounded-[1.15rem] border border-white/10 bg-[#12161e] p-3.5 sm:p-4">
                    <p className="text-[11px] font-semibold text-white/65">
                      What do you offer?{' '}
                      <span className="text-[var(--redeem-red)]">*</span>
                    </p>
                    <p className="mt-0.5 text-[10px] text-white/40">
                      Select all that apply
                    </p>
                    <div className="mt-2.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {OFFER_OPTIONS.map((opt) => {
                        const on = form.offerOn.includes(opt)
                        return (
                          <label
                            key={opt}
                            className={`flex min-h-10 items-center gap-2.5 rounded-xl border px-3 py-2 text-[12px] transition ${
                              on
                                ? 'border-[var(--redeem-red)] bg-[var(--redeem-red)]/15 text-white'
                                : 'border-white/12 bg-white/5 text-white/70'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() => toggleOffer(opt)}
                              className="size-3.5 accent-[var(--redeem-red)]"
                            />
                            <span className="font-medium">{opt}</span>
                          </label>
                        )
                      })}
                    </div>
                    <FieldHint message={fieldErrors.offerOn} />
                  </div>

                  <div className="rounded-[1.15rem] border border-white/10 bg-[#12161e] p-3.5 sm:p-4">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-white/65">
                        Opening hours
                      </p>
                      <button
                        type="button"
                        onClick={applyMondayToAll}
                        className="text-[11px] font-bold text-[var(--redeem-red)]"
                      >
                        Apply Mon to all
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {form.schedule.map((row, idx) => (
                        <div
                          key={row.day}
                          className="rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-[12px] font-semibold text-white">
                              {row.day.slice(0, 3)}
                            </p>
                            <label className="flex items-center gap-1.5 text-[10px] font-semibold text-white/55">
                              <input
                                type="checkbox"
                                checked={row.closed}
                                onChange={(e) => {
                                  const next = [...form.schedule]
                                  next[idx] = {
                                    ...row,
                                    closed: e.target.checked,
                                  }
                                  update('schedule', next)
                                }}
                                className="size-3.5 accent-[var(--redeem-red)]"
                              />
                              Closed
                            </label>
                          </div>
                          {!row.closed ? (
                            <div className="mt-1.5 flex items-center gap-1.5">
                              <input
                                type="time"
                                value={row.open}
                                onChange={(e) => {
                                  const next = [...form.schedule]
                                  next[idx] = { ...row, open: e.target.value }
                                  update('schedule', next)
                                }}
                                className="h-9 flex-1 rounded-lg border border-white/12 bg-white/5 px-2 text-[12px] text-white outline-none"
                              />
                              <span className="text-white/35">—</span>
                              <input
                                type="time"
                                value={row.close}
                                onChange={(e) => {
                                  const next = [...form.schedule]
                                  next[idx] = {
                                    ...row,
                                    close: e.target.value,
                                  }
                                  update('schedule', next)
                                }}
                                className="h-9 flex-1 rounded-lg border border-white/12 bg-white/5 px-2 text-[12px] text-white outline-none"
                              />
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-3">
                  <div className="rounded-[1.15rem] border border-white/10 bg-[#12161e] p-3.5 sm:p-4">
                    <p className="text-[11px] font-semibold text-white/65">
                      Outlet photos
                    </p>
                    <p className="mt-0.5 text-[10px] text-white/40">
                      Logo + cover help customers recognize you
                    </p>
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                      <UploadCard
                        label="Logo"
                        preview={form.logo}
                        onClick={() => setPhotoPicker('logo')}
                        onClear={() => update('logo', null)}
                      />
                      <UploadCard
                        label="Cover"
                        preview={form.coverImage}
                        onClick={() => setPhotoPicker('cover')}
                        onClear={() => update('coverImage', null)}
                      />
                    </div>
                    <div className="mt-2.5">
                      <UploadCard
                        label="More photos"
                        preview={form.gallery[0] ?? null}
                        count={form.gallery.length}
                        onClick={() => setPhotoPicker('gallery')}
                        onClear={() => update('gallery', [])}
                        wide
                      />
                    </div>
                    <input
                      ref={logoRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void onPickImage(e.target.files?.[0], 'logo')
                        e.target.value = ''
                      }}
                    />
                    <input
                      ref={coverRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void onPickImage(e.target.files?.[0], 'cover')
                        e.target.value = ''
                      }}
                    />
                    <input
                      ref={galleryRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        void onPickImage(e.target.files?.[0], 'gallery')
                        e.target.value = ''
                      }}
                    />
                    <input
                      ref={logoCameraRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        void onPickImage(e.target.files?.[0], 'logo')
                        e.target.value = ''
                      }}
                    />
                    <input
                      ref={coverCameraRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        void onPickImage(e.target.files?.[0], 'cover')
                        e.target.value = ''
                      }}
                    />
                    <input
                      ref={galleryCameraRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="hidden"
                      onChange={(e) => {
                        void onPickImage(e.target.files?.[0], 'gallery')
                        e.target.value = ''
                      }}
                    />
                  </div>

                  <div className="rounded-[1.15rem] border border-white/10 bg-[#12161e] p-3.5 sm:p-4">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--redeem-red)]">
                      Review before submit
                    </p>
                    <dl className="mt-2.5 space-y-2 text-[12px]">
                      <ReviewRow label="Outlet" value={form.businessName} />
                      <ReviewRow label="Type" value={form.category} />
                      <ReviewRow label="Owner" value={form.ownerName} />
                      <ReviewRow
                        label="Mobile"
                        value={`+91 ${form.mobile}`}
                      />
                      <ReviewRow
                        label="Location"
                        value={`${form.city}${form.pincode ? ` · ${form.pincode}` : ''}`}
                      />
                      <ReviewRow label="Capacity" value={form.capacity} />
                      <ReviewRow
                        label="Offers"
                        value={form.offerOn.join(', ')}
                      />
                      <ReviewRow label="Hours" value={hoursSummary} />
                      <ReviewRow
                        label="Photos"
                        value={[
                          form.logo ? 'Logo' : null,
                          form.coverImage ? 'Cover' : null,
                          form.gallery.length
                            ? `Gallery (${form.gallery.length})`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || 'None'}
                      />
                    </dl>
                  </div>
                </div>
              )}

              {error ? (
                <p className="rounded-xl bg-red-500/15 px-3.5 py-2.5 text-[12px] text-red-300 ring-1 ring-red-400/20">
                  {error}
                </p>
              ) : null}

              <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 border-t border-white/10 bg-[#0a0d10]/95 px-3 py-2.5 backdrop-blur sm:static sm:z-auto sm:mt-2 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
                <div className="mx-auto w-full max-w-md sm:max-w-none">
                  {step < 4 ? (
                    <button
                      type="button"
                      onClick={next}
                      className="flex h-10 w-full items-center justify-center rounded-xl bg-[var(--redeem-red)] text-[13px] font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.3)] sm:h-11 sm:text-sm"
                    >
                      Continue
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={submitApplication}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-[13px] font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.3)] disabled:opacity-60 sm:h-11 sm:text-sm"
                    >
                      {loading ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : null}
                      Submit request
                    </button>
                  )}
                  <p className="mt-2 text-center text-[11px] text-white/40">
                    Already approved?{' '}
                    <a
                      href="/outlet/login"
                      className="font-bold text-[var(--redeem-red)]"
                    >
                      Outlet login
                    </a>
                  </p>
                </div>
              </div>
            </form>
          )}
        </div>
      </main>

      {photoPicker ? (
        <div
          className="fixed inset-0 z-[80] flex items-end justify-center bg-black/60 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:items-center"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPhotoPicker(null)
          }}
        >
          <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#151820] shadow-2xl">
            <p className="border-b border-white/10 px-4 py-3 text-center text-[13px] font-semibold text-white">
              {photoPicker === 'logo'
                ? 'Add logo'
                : photoPicker === 'cover'
                  ? 'Add cover photo'
                  : 'Add outlet photo'}
            </p>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-[13px] font-semibold text-white hover:bg-white/5"
              onClick={() => {
                const kind = photoPicker
                setPhotoPicker(null)
                window.setTimeout(() => {
                  if (kind === 'logo') logoCameraRef.current?.click()
                  else if (kind === 'cover') coverCameraRef.current?.click()
                  else galleryCameraRef.current?.click()
                }, 50)
              }}
            >
              <Camera className="size-5 text-[var(--redeem-red)]" />
              Take photo
            </button>
            <button
              type="button"
              className="flex w-full items-center gap-3 border-t border-white/8 px-4 py-3.5 text-left text-[13px] font-semibold text-white hover:bg-white/5"
              onClick={() => {
                const kind = photoPicker
                setPhotoPicker(null)
                window.setTimeout(() => {
                  if (kind === 'logo') logoRef.current?.click()
                  else if (kind === 'cover') coverRef.current?.click()
                  else galleryRef.current?.click()
                }, 50)
              }}
            >
              <ImagePlus className="size-5 text-[var(--redeem-red)]" />
              Choose from gallery
            </button>
            <button
              type="button"
              className="w-full border-t border-white/10 px-4 py-3.5 text-center text-[13px] font-medium text-white/50 hover:bg-white/5"
              onClick={() => setPhotoPicker(null)}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <SiteFooter />
    </>
  )
}

function inputClass(error?: string) {
  return `mt-1.5 h-11 w-full rounded-xl border bg-white/5 px-3.5 text-[13px] text-white outline-none placeholder:text-white/35 sm:h-12 sm:text-sm ${
    error
      ? 'border-red-400'
      : 'border-white/12 focus:border-[var(--redeem-red)]'
  }`
}

function Field({
  label,
  required,
  error,
  children,
}: {
  label: string
  required?: boolean
  error?: string
  children: ReactNode
}) {
  return (
    <label className="block">
      <span className="text-[11px] font-semibold text-white/65">
        {label}
        {required ? <span className="text-[var(--redeem-red)]"> *</span> : null}
      </span>
      {children}
      <FieldHint message={error} />
    </label>
  )
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2.5 border-b border-white/5 pb-2 last:border-0 last:pb-0">
      <dt className="w-20 shrink-0 text-[11px] text-white/40 sm:w-24">{label}</dt>
      <dd className="min-w-0 flex-1 text-[12px] font-medium leading-snug text-white/90 break-words">
        {value || '—'}
      </dd>
    </div>
  )
}

function UploadCard({
  label,
  preview,
  onClick,
  onClear,
  count,
  wide,
}: {
  label: string
  preview: string | null
  onClick: () => void
  onClear: () => void
  count?: number
  wide?: boolean
}) {
  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-dashed border-white/15 bg-white/[0.03] ${
        wide ? 'min-h-[100px]' : 'min-h-[100px]'
      }`}
    >
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={preview}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
      <button
        type="button"
        onClick={onClick}
        className={`relative flex size-full min-h-[100px] flex-col items-center justify-center gap-1.5 px-3 ${
          preview ? 'bg-black/45 text-white' : 'text-white/70'
        }`}
      >
        {preview ? (
          <Camera className="size-4" />
        ) : (
          <ImagePlus className="size-4 text-[var(--redeem-red)]" />
        )}
        <span className="text-[11px] font-semibold">
          {label}
          {count ? ` (${count}/3)` : ''}
        </span>
      </button>
      {preview ? (
        <button
          type="button"
          onClick={onClear}
          className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-black/60 text-white"
          aria-label="Remove"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}
