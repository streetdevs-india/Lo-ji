'use client'

import { FormEvent, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  MapPin,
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

  const titles: Record<number, { title: string; sub?: string }> = {
    1: { title: 'Tell us about your outlet' },
    2: { title: 'Where is your outlet?' },
    3: { title: 'Tell us a little more' },
    4: { title: 'Add your outlet photos' },
  }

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
      <main className="min-h-screen bg-[#0c0e12] pt-14 text-[#f4f0e8]">
        <div className="mx-auto w-full max-w-md px-4 pb-[calc(7.5rem+env(safe-area-inset-bottom,0px))] pt-5 sm:max-w-lg sm:px-5 sm:pb-28">
          {submitted ? (
            <div className="rounded-2xl border border-white/10 bg-[#151820] px-5 py-10 text-center shadow-[0_20px_50px_rgba(0,0,0,.35)]">
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-[var(--redeem-red)]/20 text-[var(--redeem-red)]">
                <Check className="size-7" strokeWidth={2.5} />
              </div>
              <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-white">
                Request Submitted
              </h1>
              <p className="mt-3 text-sm leading-6 text-white/60">
                Your outlet details have been sent to the Lo-Ji team. We&apos;ll
                review your request and provide your login credentials once your
                outlet is approved.
              </p>
              <p className="mt-5 inline-flex rounded-full border border-[var(--redeem-red)]/35 bg-[var(--redeem-red)]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--redeem-red)]">
                Status: PENDING
              </p>
              <a
                href="/"
                className="mt-8 flex h-12 w-full items-center justify-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white"
              >
                Done
              </a>
            </div>
          ) : (
            <form
              onSubmit={(e: FormEvent) => {
                // Never auto-submit on Enter — only the Submit button.
                e.preventDefault()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'TEXTAREA') {
                  e.preventDefault()
                }
              }}
              className="space-y-5"
            >
              <div className="flex items-center gap-3">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={back}
                    className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/80"
                    aria-label="Back"
                  >
                    <ArrowLeft className="size-5" />
                  </button>
                ) : (
                  <a
                    href="/"
                    className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/5 text-white/80"
                    aria-label="Home"
                  >
                    <ArrowLeft className="size-5" />
                  </a>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--redeem-red)]">
                    Step {step} of 4
                  </p>
                  <div className="mt-2 flex gap-1.5">
                    {[1, 2, 3, 4].map((n) => (
                      <span
                        key={n}
                        className={`h-1 flex-1 rounded-full ${
                          n <= step ? 'bg-[var(--redeem-red)]' : 'bg-white/10'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <h1 className="font-display text-[1.55rem] font-bold leading-tight tracking-tight text-white">
                  {titles[step]?.title}
                </h1>
              </div>

              {step === 1 && (
                <div className="space-y-4">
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
                    <p className="mb-2 text-[12px] font-medium text-white/65">
                      Business type <span className="text-[var(--redeem-red)]">*</span>
                    </p>
                    <p className="mb-2 text-[11px] text-white/40">
                      What kind of outlet are you joining as?
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {CATEGORIES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => update('category', c)}
                          className={`min-h-11 rounded-full border px-3.5 text-sm font-semibold ${
                            form.category === c
                              ? 'border-[var(--redeem-red)] bg-[var(--redeem-red)] text-white'
                              : 'border-white/12 bg-white/5 text-white/70'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    <FieldHint message={fieldErrors.category} />
                  </div>

                  <Field
                    label="Owner / Contact Person Name"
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
                      <span className="grid place-items-center border-r border-white/10 px-3 text-sm text-white/45">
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
                        className="h-12 flex-1 bg-transparent px-3 text-base text-white outline-none placeholder:text-white/35"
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
                <div className="space-y-4">
                  <Field
                    label="Full Address"
                    required
                    error={fieldErrors.address}
                  >
                    <textarea
                      value={form.address}
                      onChange={(e) => update('address', e.target.value)}
                      rows={3}
                      className={`${inputClass(fieldErrors.address)} min-h-[88px] resize-none py-3`}
                      placeholder="Shop no., street, landmark"
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="City" required error={fieldErrors.city}>
                      <input
                        value={form.city}
                        onChange={(e) => update('city', e.target.value)}
                        className={inputClass(fieldErrors.city)}
                        placeholder="Noida"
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
                        placeholder="201301"
                      />
                    </Field>
                  </div>

                  {!mapsOpen && !form.googleMapsUrl ? (
                    <button
                      type="button"
                      onClick={() => setMapsOpen(true)}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[var(--redeem-red)]/40 bg-[var(--redeem-red)]/8 text-sm font-semibold text-[var(--redeem-red)]"
                    >
                      <MapPin className="size-4" />
                      Add Google Maps Location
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
                <div className="space-y-4">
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
                      className={`${inputClass(fieldErrors.description)} min-h-[96px] resize-none py-3`}
                      placeholder="What makes your outlet special?"
                    />
                    <p className="mt-1 text-right text-[11px] text-white/40">
                      {form.description.length}/200
                    </p>
                  </Field>

                  <Field
                    label={capacityLabel(form.category || 'Other')}
                    required
                    error={fieldErrors.capacity}
                  >
                    <p className="mb-1.5 text-[11px] text-white/40">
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

                  <div>
                    <p className="mb-2 text-[12px] font-medium text-white/65">
                      What do you offer?{' '}
                      <span className="text-[var(--redeem-red)]">*</span>
                    </p>
                    <p className="mb-2 text-[11px] text-white/40">
                      Select all that apply — admin will see this on review.
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {OFFER_OPTIONS.map((opt) => {
                        const on = form.offerOn.includes(opt)
                        return (
                          <label
                            key={opt}
                            className={`flex min-h-11 items-center gap-3 rounded-xl border px-3 py-2.5 text-sm ${
                              on
                                ? 'border-[var(--redeem-red)] bg-[var(--redeem-red)]/15 text-white'
                                : 'border-white/12 bg-white/5 text-white/70'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={on}
                              onChange={() => toggleOffer(opt)}
                              className="size-4 accent-[var(--redeem-red)]"
                            />
                            <span className="font-medium">{opt}</span>
                          </label>
                        )
                      })}
                    </div>
                    <FieldHint message={fieldErrors.offerOn} />
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="text-[12px] font-medium text-white/65">
                        Opening Hours
                      </p>
                      <button
                        type="button"
                        onClick={applyMondayToAll}
                        className="text-[11px] font-semibold text-[var(--redeem-red)]"
                      >
                        Apply Monday to all
                      </button>
                    </div>
                    <div className="space-y-2">
                      {form.schedule.map((row, idx) => (
                        <div
                          key={row.day}
                          className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-white">
                              {row.day}
                            </p>
                            <label className="flex items-center gap-2 text-[11px] font-semibold text-white/55">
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
                                className="size-4 accent-[var(--redeem-red)]"
                              />
                              Closed
                            </label>
                          </div>
                          {!row.closed ? (
                            <div className="mt-2 flex items-center gap-2">
                              <input
                                type="time"
                                value={row.open}
                                onChange={(e) => {
                                  const next = [...form.schedule]
                                  next[idx] = { ...row, open: e.target.value }
                                  update('schedule', next)
                                }}
                                className="h-11 flex-1 rounded-lg border border-white/12 bg-white/5 px-2 text-sm text-white outline-none"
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
                                className="h-11 flex-1 rounded-lg border border-white/12 bg-white/5 px-2 text-sm text-white outline-none"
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
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <UploadCard
                      label="Add Logo"
                      preview={form.logo}
                      onClick={() => setPhotoPicker('logo')}
                      onClear={() => update('logo', null)}
                    />
                    <UploadCard
                      label="Add Cover"
                      preview={form.coverImage}
                      onClick={() => setPhotoPicker('cover')}
                      onClear={() => update('coverImage', null)}
                    />
                  </div>
                  <UploadCard
                    label="Add Photos"
                    preview={form.gallery[0] ?? null}
                    count={form.gallery.length}
                    onClick={() => setPhotoPicker('gallery')}
                    onClear={() => update('gallery', [])}
                    wide
                  />
                  {/* Gallery pickers (no capture → phone shows gallery / files) */}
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
                  {/* Camera pickers */}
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

                  <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--redeem-red)]">
                      Review your details
                    </p>
                    <dl className="mt-3 space-y-2 text-sm">
                      <ReviewRow label="Outlet Name" value={form.businessName} />
                      <ReviewRow label="Business type" value={form.category} />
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
                        label="Offers on"
                        value={form.offerOn.join(', ')}
                      />
                      <ReviewRow label="Opening Hours" value={hoursSummary} />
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
                <p className="rounded-xl bg-red-500/15 px-4 py-3 text-sm text-red-300">
                  {error}
                </p>
              ) : null}

              <div className="fixed inset-x-0 bottom-0 z-[60] border-t border-white/10 bg-[#0c0e12]/95 px-4 pt-3 backdrop-blur-md pb-[max(1.25rem,calc(env(safe-area-inset-bottom,0px)+1rem))] sm:static sm:z-auto sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none sm:pb-0">
                <div className="mx-auto w-full max-w-md sm:max-w-none">
                  {step < 4 ? (
                    <button
                      type="button"
                      onClick={next}
                      className="flex h-12 w-full items-center justify-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white"
                    >
                      Continue
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={submitApplication}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white disabled:opacity-60"
                    >
                      {loading ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : null}
                      Submit Request
                    </button>
                  )}
                  <p className="mt-2 mb-1 text-center text-[11px] text-white/40">
                    Already approved?{' '}
                    <a
                      href="/outlet/login"
                      className="font-semibold text-[var(--redeem-red)]"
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
            <p className="border-b border-white/10 px-4 py-3 text-center text-sm font-semibold text-white">
              {photoPicker === 'logo'
                ? 'Add logo'
                : photoPicker === 'cover'
                  ? 'Add cover photo'
                  : 'Add outlet photo'}
            </p>
            <button
              type="button"
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left text-sm font-semibold text-white hover:bg-white/5"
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
              className="flex w-full items-center gap-3 border-t border-white/8 px-4 py-3.5 text-left text-sm font-semibold text-white hover:bg-white/5"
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
              className="w-full border-t border-white/10 px-4 py-3.5 text-center text-sm font-medium text-white/50 hover:bg-white/5"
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
  return `mt-1.5 h-12 w-full rounded-xl border bg-white/5 px-3.5 text-base text-white outline-none placeholder:text-white/35 ${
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
      <span className="text-[12px] font-medium text-white/65">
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
    <div className="flex gap-3">
      <dt className="w-28 shrink-0 text-white/40">{label}</dt>
      <dd className="min-w-0 flex-1 font-medium text-white/90 break-words">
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
        wide ? 'col-span-2 min-h-[120px]' : 'min-h-[120px]'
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
        className={`relative flex size-full min-h-[120px] flex-col items-center justify-center gap-2 px-3 ${
          preview ? 'bg-black/45 text-white' : 'text-white/70'
        }`}
      >
        {preview ? (
          <Camera className="size-5" />
        ) : (
          <ImagePlus className="size-5 text-[var(--redeem-red)]" />
        )}
        <span className="text-xs font-semibold">
          {label}
          {count ? ` (${count}/3)` : ''}
        </span>
      </button>
      {preview ? (
        <button
          type="button"
          onClick={onClear}
          className="absolute right-2 top-2 grid size-8 place-items-center rounded-full bg-black/60 text-white"
          aria-label="Remove"
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}
