'use client'

import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  BadgePercent,
  Clock3,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Store,
  Ticket,
} from 'lucide-react'
import { api, BRAND } from '@/lib/redeem'
import { GsapReveal, revealOnScroll } from '@/components/redeem/motion'
import { AnimatePresence, motion } from 'motion/react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(useGSAP, ScrollTrigger)

type Outlet = {
  id: string
  businessName: string
  address?: string | null
  city?: string | null
  state?: string | null
  logo?: string | null
  coverImage?: string | null
  openingInfo?: {
    days?: string
    open?: string
    close?: string
  } | null
  category?: { name: string; slug?: string } | null
}

type Category = { id: string; name: string; slug: string }

const FALLBACK_CATEGORIES: Category[] = [
  { id: '1', name: 'Food & Dining', slug: 'food-dining' },
  { id: '2', name: 'Fashion', slug: 'fashion' },
  { id: '3', name: 'Beauty', slug: 'beauty' },
  { id: '4', name: 'Shopping', slug: 'shopping' },
  { id: '5', name: 'Travel', slug: 'travel' },
  { id: '6', name: 'Electronics', slug: 'electronics' },
]

/** Category → lifestyle cover when outlet has no coverImage yet */
const COVER_BY_CATEGORY: Record<string, string> = {
  'food-dining':
    'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
  food: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80',
  fashion:
    'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=900&q=80',
  beauty:
    'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=900&q=80',
  shopping:
    'https://images.unsplash.com/photo-1441984904996-e0b2414b4ee7?auto=format&fit=crop&w=900&q=80',
  travel:
    'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=900&q=80',
  electronics:
    'https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=900&q=80',
}

const DEFAULT_COVER =
  'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=80'

const FALLBACK_OUTLETS: Outlet[] = [
  {
    id: '1',
    businessName: 'Zest Kitchen',
    address: '12 MG Road',
    city: 'Bengaluru',
    state: 'Karnataka',
    coverImage: COVER_BY_CATEGORY['food-dining'],
    category: { name: 'Food & Dining', slug: 'food-dining' },
    openingInfo: { days: 'Mon–Sun', open: '10:00 AM', close: '11:00 PM' },
  },
  {
    id: '2',
    businessName: 'Urban Thread Boutique',
    address: '45 Linking Road',
    city: 'Mumbai',
    state: 'Maharashtra',
    coverImage: COVER_BY_CATEGORY.fashion,
    category: { name: 'Fashion', slug: 'fashion' },
    openingInfo: { days: 'Tue–Sun', open: '11:00 AM', close: '9:00 PM' },
  },
  {
    id: '3',
    businessName: 'Glow Studio Salon',
    address: '8 Sector 18 Market',
    city: 'Noida',
    state: 'Uttar Pradesh',
    coverImage: COVER_BY_CATEGORY.beauty,
    category: { name: 'Beauty', slug: 'beauty' },
    openingInfo: { days: 'Mon–Sat', open: '10:30 AM', close: '8:30 PM' },
  },
]

function hours(o: Outlet) {
  const i = o.openingInfo
  if (!i?.open || !i?.close) return 'Timings at outlet'
  return `${i.days ? `${i.days} · ` : ''}${i.open} – ${i.close}`
}

function outletCover(o: Outlet) {
  if (o.coverImage) return o.coverImage
  const raw = (o.category?.slug ?? o.category?.name ?? '').toLowerCase()
  const slug = raw
    .replace(/&/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
  if (COVER_BY_CATEGORY[slug]) return COVER_BY_CATEGORY[slug]
  if (raw.includes('food')) return COVER_BY_CATEGORY.food
  if (raw.includes('fashion')) return COVER_BY_CATEGORY.fashion
  if (raw.includes('beauty')) return COVER_BY_CATEGORY.beauty
  if (raw.includes('shop')) return COVER_BY_CATEGORY.shopping
  if (raw.includes('travel')) return COVER_BY_CATEGORY.travel
  if (raw.includes('electron')) return COVER_BY_CATEGORY.electronics
  return DEFAULT_COVER
}

/** Categories — photo tiles with one-by-one reveal */
export function CategoriesSection() {
  const root = useRef<HTMLElement>(null)
  const [cats, setCats] = useState<Category[]>(FALLBACK_CATEGORIES)

  useEffect(() => {
    let cancelled = false
    api<Category[]>('/categories')
      .then((res) => {
        if (!cancelled && res.data?.length) setCats(res.data)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.cat-head-item', {
          y: 28,
          stagger: 0.08,
          duration: 0.55,
        })
        revealOnScroll(root.current, '.cat-card', {
          y: 44,
          stagger: 0.1,
          duration: 0.7,
          scale: 0.92,
          delay: 0.12,
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.cat-head-item, .cat-card', {
          clearProps: 'all',
          opacity: 1,
          y: 0,
          scale: 1,
        })
      })
      return () => mm.revert()
    },
    { scope: root, dependencies: [cats.length], revertOnUpdate: true },
  )

  return (
    <section
      ref={root}
      className="relative overflow-hidden bg-[#f3f4f6] px-5 py-16 sm:py-20"
    >
      <div className="relative mx-auto max-w-7xl">
        <div className="cat-head flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-3">
            <p className="cat-head-item text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--redeem-red)]">
              Categories
            </p>
            <h2 className="cat-head-item font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
              What will you save on today?
            </h2>
            <p className="cat-head-item max-w-lg text-sm leading-7 text-slate-500 sm:text-base">
              Food, fashion, beauty, shopping and more — curated verified offers
              from partner outlets near you. Pick a category and start saving.
            </p>
          </div>
          <a
            href="/#outlets"
            className="cat-head-item hidden text-sm font-bold text-[var(--redeem-red)] hover:underline sm:block"
          >
            Browse outlets →
          </a>
        </div>

        <div className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-4">
          {cats.slice(0, 6).map((c) => {
            const img =
              COVER_BY_CATEGORY[c.slug] ||
              COVER_BY_CATEGORY[
                c.slug.includes('food')
                  ? 'food'
                  : c.slug.includes('fashion')
                    ? 'fashion'
                    : c.slug.includes('beauty')
                      ? 'beauty'
                      : c.slug.includes('shop')
                        ? 'shopping'
                        : c.slug.includes('travel')
                          ? 'travel'
                          : c.slug.includes('electron')
                            ? 'electronics'
                            : 'food'
              ] ||
              DEFAULT_COVER
            return (
              <a
                key={c.id}
                href="/membership"
                className="cat-card group relative aspect-[4/5] overflow-hidden rounded-2xl bg-slate-200 shadow-[0_8px_24px_rgba(15,23,42,.06)] transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_18px_40px_rgba(15,23,42,.12)]"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img}
                  alt=""
                  className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3.5">
                  <span className="font-display text-sm font-bold leading-tight text-white sm:text-[15px]">
                    {c.name}
                  </span>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-slate-950 transition duration-300 group-hover:bg-[var(--redeem-red)] group-hover:text-white">
                    <ArrowRight className="size-3.5" />
                  </span>
                </div>
              </a>
            )
          })}
        </div>
      </div>
    </section>
  )
}

/** Home outlets — filter by detected / selected city */
export function HomeOutletsSection() {
  const root = useRef<HTMLElement>(null)
  const [allOutlets, setAllOutlets] = useState<Outlet[]>(FALLBACK_OUTLETS)
  const [fromApi, setFromApi] = useState(false)
  const [city, setCity] = useState<string>('All')
  const [locStatus, setLocStatus] = useState<'idle' | 'detecting' | 'ok' | 'denied'>(
    'idle',
  )
  const [detectedLabel, setDetectedLabel] = useState('')

  useEffect(() => {
    let cancelled = false
    api<{ items: Outlet[] }>('/outlets?limit=50')
      .then((res) => {
        if (cancelled) return
        if (res.data?.items?.length) {
          setAllOutlets(res.data.items)
          setFromApi(true)
        }
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const cities = Array.from(
    new Set(
      allOutlets
        .map((o) => o.city?.trim())
        .filter((c): c is string => Boolean(c)),
    ),
  ).sort((a, b) => a.localeCompare(b))

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocStatus('denied')
      return
    }
    setLocStatus('detecting')
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10`,
            { headers: { Accept: 'application/json' } },
          )
          const data = (await res.json()) as {
            address?: {
              city?: string
              town?: string
              state_district?: string
              suburb?: string
            }
          }
          const guessed =
            data.address?.city ||
            data.address?.town ||
            data.address?.state_district ||
            data.address?.suburb ||
            ''
          setDetectedLabel(guessed)
          if (guessed) {
            const match = cities.find(
              (c) =>
                c.toLowerCase() === guessed.toLowerCase() ||
                guessed.toLowerCase().includes(c.toLowerCase()) ||
                c.toLowerCase().includes(guessed.toLowerCase()),
            )
            if (match) setCity(match)
          }
          setLocStatus('ok')
        } catch {
          setLocStatus('denied')
        }
      },
      () => setLocStatus('denied'),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
    )
    // Only run once on mount for geolocation; cities may update later
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // When API cities load, try rematch detected label
  useEffect(() => {
    if (!detectedLabel || cities.length === 0) return
    const match = cities.find(
      (c) =>
        c.toLowerCase() === detectedLabel.toLowerCase() ||
        detectedLabel.toLowerCase().includes(c.toLowerCase()) ||
        c.toLowerCase().includes(detectedLabel.toLowerCase()),
    )
    if (match) setCity(match)
  }, [cities, detectedLabel])

  const filtered =
    city === 'All'
      ? allOutlets
      : allOutlets.filter(
          (o) => o.city?.toLowerCase() === city.toLowerCase(),
        )

  const visible = filtered.slice(0, 6)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.out-head-item', {
          y: 24,
          stagger: 0.07,
          duration: 0.5,
        })
        revealOnScroll(root.current, '.out-chip', {
          y: 14,
          stagger: 0.05,
          duration: 0.4,
          delay: 0.1,
        })
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.out-card', {
          y: 40,
          stagger: 0.1,
          duration: 0.65,
          scale: 0.96,
          start: 'top 90%',
        })
        gsap.fromTo(
          gsap.utils.toArray<HTMLElement>('.out-card img', root.current!),
          { scale: 1.1 },
          {
            scale: 1,
            duration: 0.9,
            stagger: 0.1,
            ease: 'power2.out',
            clearProps: 'transform',
            overwrite: 'auto',
            scrollTrigger: {
              trigger: root.current,
              start: 'top 90%',
              once: true,
            },
          },
        )
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.out-card', { clearProps: 'all', opacity: 1, y: 0, scale: 1 })
      })
      return () => mm.revert()
    },
    {
      scope: root,
      dependencies: [city],
      revertOnUpdate: true,
    },
  )

  return (
    <section
      id="outlets"
      ref={root}
      className="border-b border-slate-200 bg-[#f6f7f9] px-5 py-12 sm:py-14"
    >
      <div className="mx-auto max-w-7xl">
        <div className="out-head flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-3">
            <p className="out-head-item text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--redeem-red)]">
              Near you
            </p>
            <h2 className="out-head-item font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl lg:text-[2.75rem]">
              Outlets by location
            </h2>
            <p className="out-head-item max-w-xl text-sm leading-7 text-slate-500 sm:text-base">
              {locStatus === 'detecting'
                ? 'Detecting your city…'
                : locStatus === 'ok' && detectedLabel
                  ? `Location detected: ${detectedLabel}. Pick a city to filter partner outlets.`
                  : 'Choose your city to see partner outlets nearby.'}
              {fromApi ? (
                <span className="mt-1 block text-xs font-medium text-emerald-600">
                  Live from database
                </span>
              ) : null}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setLocStatus('detecting')
              navigator.geolocation?.getCurrentPosition(
                async (pos) => {
                  try {
                    const { latitude, longitude } = pos.coords
                    const res = await fetch(
                      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10`,
                      { headers: { Accept: 'application/json' } },
                    )
                    const data = (await res.json()) as {
                      address?: { city?: string; town?: string }
                    }
                    const guessed = data.address?.city || data.address?.town || ''
                    setDetectedLabel(guessed)
                    const match = cities.find(
                      (c) =>
                        guessed &&
                        (c.toLowerCase() === guessed.toLowerCase() ||
                          guessed.toLowerCase().includes(c.toLowerCase())),
                    )
                    if (match) setCity(match)
                    setLocStatus('ok')
                  } catch {
                    setLocStatus('denied')
                  }
                },
                () => setLocStatus('denied'),
              )
            }}
            className="out-head-item inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
          >
            <MapPin className="size-3.5 text-[var(--redeem-red)]" />
            Use my location
          </button>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCity('All')}
            className={`out-chip rounded-full px-4 py-2 text-xs font-bold transition ${
              city === 'All'
                ? 'bg-[var(--redeem-red)] text-white'
                : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
            }`}
          >
            All cities
          </button>
          {cities.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCity(c)}
              className={`out-chip rounded-full px-4 py-2 text-xs font-bold transition ${
                city === c
                  ? 'bg-[var(--redeem-red)] text-white'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <p className="mt-12 rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            No outlets in {city} yet. Try another city or join as an outlet.
          </p>
        ) : (
          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3 lg:gap-7">
            {visible.map((o) => (
              <motion.article
                key={o.id}
                className="out-card group overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-[0_10px_32px_rgba(15,23,42,.05)]"
                whileHover={{ y: -6 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              >
                <div className="relative aspect-[16/10] overflow-hidden bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={outletCover(o)}
                    alt={o.businessName}
                    className="size-full object-cover transition duration-500 group-hover:scale-[1.06]"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/5 to-transparent" />
                  <span className="absolute left-3 top-3 rounded-full bg-[var(--redeem-red)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
                    {o.category?.name || 'Outlet'}
                  </span>
                  {o.city ? (
                    <span className="absolute right-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white backdrop-blur-sm">
                      {o.city}
                    </span>
                  ) : null}
                  {o.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={o.logo}
                      alt=""
                      className="absolute bottom-3 left-3 size-10 rounded-xl border-2 border-white object-cover shadow-md"
                    />
                  ) : null}
                </div>
                <div className="p-5 sm:p-6">
                  <h3 className="font-display text-xl font-bold tracking-tight text-slate-950">
                    {o.businessName}
                  </h3>
                  <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-slate-600">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-[var(--redeem-red)]" />
                    <span>
                      {[o.address, o.city, o.state].filter(Boolean).join(', ')}
                    </span>
                  </p>
                  <p className="mt-2 flex items-start gap-2 text-sm leading-6 text-slate-600">
                    <Clock3 className="mt-0.5 size-4 shrink-0 text-[var(--redeem-red)]" />
                    <span>{hours(o)}</span>
                  </p>
                </div>
              </motion.article>
            ))}
          </div>
        )}

        <div className="mt-8 flex justify-center">
          <a
            href="/membership"
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.25)] transition hover:bg-[#e3212a]"
          >
            See membership outlets <ArrowRight className="size-4" />
          </a>
        </div>
      </div>
    </section>
  )
}

/** Why Lo-ji — content strip for home */
export function WhyLojiSection() {
  const items = [
    {
      icon: Smartphone,
      title: 'Free signup with OTP',
      desc: 'Create your account in under a minute. No long forms — just your name and mobile.',
    },
    {
      icon: BadgePercent,
      title: 'Verified offers only',
      desc: 'Every coupon is checked with partner outlets so you redeem real discounts, not fake codes.',
    },
    {
      icon: QrCode,
      title: 'Show QR & save',
      desc: 'Open your coupon, show the QR or code at the billing counter, and get the discount instantly.',
    },
    {
      icon: ShieldCheck,
      title: 'Secure redemptions',
      desc: 'OTP + QR keeps misuse low. One free welcome coupon per account — membership unlocks more.',
    },
  ]

  return (
    <section className="border-y border-slate-200 bg-white px-5 py-12 sm:py-14">
      <div className="mx-auto max-w-7xl">
        <GsapReveal className="mx-auto max-w-2xl text-center" stagger={0.08} y={32}>
          <p className="reveal-item text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
            Why Lo-ji
          </p>
          <h2 className="reveal-item mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Built for everyday savings in India
          </h2>
          <p className="reveal-item mt-3 text-sm leading-7 text-slate-500 sm:text-base">
            Lo-ji connects shoppers with local outlets and brands — claim a
            coupon online, redeem in-store, and track everything in one place.
          </p>
        </GsapReveal>

        <GsapReveal
          className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          stagger={0.1}
          y={44}
        >
          {items.map((item) => (
            <motion.div
              key={item.title}
              className="reveal-item rounded-2xl border border-slate-200 bg-[#fafafb] p-5"
              whileHover={{ y: -6, backgroundColor: '#ffffff' }}
              transition={{ type: 'spring', stiffness: 380, damping: 26 }}
            >
              <span className="grid size-10 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)]">
                <item.icon className="size-5" />
              </span>
              <h3 className="mt-4 font-display text-base font-bold text-slate-950">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-500">{item.desc}</p>
            </motion.div>
          ))}
        </GsapReveal>
      </div>
    </section>
  )
}

/** Featured deal highlights — animated cards */
export function FeaturedDealsSection() {
  const root = useRef<HTMLElement>(null)
  const deals = [
    {
      tag: 'Welcome',
      title: 'Free 20% OFF coupon',
      desc: 'One-time welcome offer for new users. Claim after OTP signup.',
      href: '/claim',
      cta: 'Claim free',
      icon: Ticket,
      accent: 'from-[rgba(255,48,56,0.08)] to-white',
    },
    {
      tag: 'Membership',
      title: 'Lo-ji Plus extras',
      desc: 'Extra member discounts and exclusive coupons at listed outlets.',
      href: '/membership',
      cta: 'View plans',
      icon: Sparkles,
      accent: 'from-[rgba(255,48,56,0.06)] to-white',
    },
    {
      tag: 'Outlets',
      title: 'Redeem near you',
      desc: 'Partner cafes, salons, boutiques and more across major cities.',
      href: '/#outlets',
      cta: 'Find outlets',
      icon: Store,
      accent: 'from-[#fafafa] to-white',
    },
  ]

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.feat-head-item', {
          y: 28,
          stagger: 0.08,
          duration: 0.55,
        })
        revealOnScroll(root.current, '.feat-card', {
          y: 44,
          stagger: 0.12,
          duration: 0.7,
          scale: 0.94,
          delay: 0.1,
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.feat-head-item, .feat-card', {
          clearProps: 'all',
          opacity: 1,
          y: 0,
          scale: 1,
        })
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section
      ref={root}
      className="relative overflow-hidden border-y border-slate-200 bg-[#f3f4f6] px-5 py-12 sm:py-14"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 top-0 size-64 rounded-full bg-[var(--redeem-red)]/[0.06] blur-3xl"
      />
      <div className="relative mx-auto max-w-7xl">
        <div className="feat-head max-w-2xl space-y-3">
          <p className="feat-head-item text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
            Featured
          </p>
          <h2 className="feat-head-item font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Start saving in three ways
          </h2>
          <p className="feat-head-item text-sm leading-7 text-slate-500 sm:text-base">
            New here? Claim your free coupon. Want more? Get Lo-ji Plus. Or
            browse partner outlets near you right now.
          </p>
        </div>

        <div className="mt-9 grid gap-4 md:grid-cols-3 md:gap-5">
          {deals.map((d, i) => (
            <motion.a
              key={d.title}
              href={d.href}
              className={`feat-card group relative flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-b ${d.accent} p-6 shadow-[0_8px_28px_rgba(15,23,42,.05)]`}
              whileHover={{ y: -8, scale: 1.015 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
            >
              <div
                aria-hidden
                className="pointer-events-none absolute -right-6 -top-6 size-24 rounded-full bg-[var(--redeem-red)]/10 blur-2xl transition group-hover:bg-[var(--redeem-red)]/20"
              />
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex rounded-full bg-[var(--redeem-red)]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--redeem-red)]">
                  {d.tag}
                </span>
                <span className="grid size-10 place-items-center rounded-xl bg-[var(--redeem-red)] text-white shadow-[0_8px_20px_rgba(255,48,56,.28)] transition group-hover:scale-110">
                  <d.icon className="size-5" />
                </span>
              </div>
              <h3 className="mt-5 font-display text-xl font-extrabold tracking-tight text-slate-950">
                {d.title}
              </h3>
              <p className="mt-2 flex-1 text-sm leading-6 text-slate-500">
                {d.desc}
              </p>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-bold text-[var(--redeem-red)]">
                {d.cta}
                <ArrowRight className="size-3.5 transition group-hover:translate-x-1" />
              </span>
              <span className="mt-4 h-1 w-10 rounded-full bg-[var(--redeem-red)]/25 transition-all group-hover:w-16 group-hover:bg-[var(--redeem-red)]" />
              <span className="sr-only">option {i + 1}</span>
            </motion.a>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Compact trust strip — cards with approximate stats */
export function TrustSection() {
  const items = [
    {
      icon: Store,
      stat: '120+',
      title: 'Partner outlets',
      label: 'Live across Noida, Mumbai, Bengaluru & more cities',
    },
    {
      icon: ShieldCheck,
      stat: '500+',
      title: 'Verified offers',
      label: 'OTP + QR secured redemptions every week',
    },
    {
      icon: Sparkles,
      stat: '₹2L+',
      title: 'Member savings',
      label: 'Extra discounts claimed by Lo-ji members monthly',
    },
  ]
  return (
    <section className="border-y border-slate-200 bg-[#fafafb] px-5 py-8 sm:py-9">
      <GsapReveal
        className="mx-auto grid max-w-7xl gap-4 sm:grid-cols-3 sm:gap-5"
        stagger={0.1}
      >
        {items.map(({ icon: Icon, stat, title, label }) => (
          <motion.div
            key={title}
            className="reveal-item flex gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_6px_24px_rgba(15,23,42,.04)] sm:p-6"
            whileHover={{ y: -5, scale: 1.01 }}
            transition={{ type: 'spring', stiffness: 380, damping: 26 }}
          >
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)]">
              <Icon className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-2xl font-extrabold tracking-tight text-slate-950 sm:text-[1.65rem]">
                {stat}
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-800">{title}</p>
              <p className="mt-1 text-sm leading-5 text-slate-500">{label}</p>
            </div>
          </motion.div>
        ))}
      </GsapReveal>
    </section>
  )
}

const VOICES = [
  {
    name: 'Priya S.',
    place: 'Bengaluru',
    text: 'Cafe deal claimed in under a minute — QR at the counter, done.',
  },
  {
    name: 'Arjun M.',
    place: 'Mumbai',
    text: 'Lo-ji Plus paid for itself on one boutique visit.',
  },
  {
    name: 'Neha K.',
    place: 'Noida',
    text: 'Timings and address right there before I leave home.',
  },
]

/** Compact light testimonials */
export function VoicesSection() {
  return (
    <section className="border-b border-slate-200 bg-white px-5 py-8 sm:py-10">
      <div className="mx-auto max-w-7xl">
        <GsapReveal className="max-w-xl" stagger={0.08} y={28}>
          <p className="reveal-item text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
            Members
          </p>
          <h2 className="reveal-item mt-2 font-display text-xl font-extrabold tracking-tight text-slate-950 sm:text-2xl">
            Real savings from real visits
          </h2>
          <p className="reveal-item mt-2 text-sm text-slate-500">
            Members use Lo-ji at cafes, salons and stores — claim online, redeem
            at the counter, and keep coming back for more deals.
          </p>
        </GsapReveal>
        <GsapReveal className="mt-5 grid gap-3 md:grid-cols-3" stagger={0.1} y={36}>
          {VOICES.map((v) => (
            <motion.blockquote
              key={v.name}
              className="reveal-item rounded-xl border border-slate-200 bg-[#fafafb] px-4 py-4"
              whileHover={{ y: -2, backgroundColor: '#ffffff' }}
              transition={{ type: 'spring', stiffness: 400, damping: 28 }}
            >
              <div className="flex gap-0.5 text-[var(--redeem-red)]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="size-3 fill-current" />
                ))}
              </div>
              <p className="mt-2.5 text-sm leading-5 text-slate-600">{v.text}</p>
              <footer className="mt-3 flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-full bg-[var(--redeem-red)]/10 text-[11px] font-bold text-[var(--redeem-red)]">
                  {v.name.charAt(0)}
                </span>
                <span className="text-xs font-bold text-slate-950">
                  {v.name}
                  <span className="font-normal text-slate-400"> · {v.place}</span>
                </span>
              </footer>
            </motion.blockquote>
          ))}
        </GsapReveal>
      </div>
    </section>
  )
}

const FAQS = [
  {
    q: 'How do I claim a coupon?',
    a: 'Create your free Lo-ji account, browse available offers, open the coupon you want, and tap Claim Coupon. Your coupon will be available in your account for redemption.',
  },
  {
    q: 'Where can I redeem?',
    a: 'Redeem only at participating Lo-ji partner outlets. Check city, address and timings on the outlets list or membership page before you visit.',
  },
  {
    q: 'What is Lo-ji Plus?',
    a: 'Lo-ji Plus is a paid membership for extra discounts and member-only offers at listed outlets. Pay securely with Razorpay — monthly or yearly.',
  },
  {
    q: 'How do outlets join?',
    a: 'Use Join as outlet, submit your business details, and after approval you get an outlet login to verify redemptions.',
  },
  {
    q: 'Does a coupon expire?',
    a: 'Yes. Each coupon has a validity window shown on the offer. Claim early and redeem before the expiry date at a partner outlet.',
  },
  {
    q: 'Can I use more than one coupon?',
    a: 'You can claim multiple coupons over time, but each visit usually allows one active coupon per redemption unless the outlet says otherwise.',
  },
]

/** FAQ — clean professional accordion */
export function FaqSection() {
  const [open, setOpen] = useState(0)
  const waHref = `https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(
    'Hi Lo-ji, I have a question about deals / redemption.',
  )}`

  return (
    <section
      id="faq"
      className="border-t border-slate-200 bg-[#f7f8fa] px-5 py-12 sm:py-16"
    >
      <div className="mx-auto max-w-3xl">
        <GsapReveal className="text-center" stagger={0.08} y={30}>
          <p className="reveal-item flex items-center justify-center gap-3 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
            <span className="h-px w-7 bg-[var(--redeem-red)]" />
            FAQ
            <span className="h-px w-7 bg-[var(--redeem-red)]" />
          </p>
          <h2 className="reveal-item mt-3 font-display text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">
            Questions,{' '}
            <span className="text-[var(--redeem-red)]">answered</span>
          </h2>
          <p className="reveal-item mx-auto mt-3 max-w-lg text-sm leading-6 text-slate-500 sm:text-[15px]">
            Claiming, redeeming and Lo-ji Plus — everything in one place.
          </p>
        </GsapReveal>

        <GsapReveal className="mt-8 space-y-3" stagger={0.08} y={32}>
          {FAQS.map((item, i) => {
            const isOpen = open === i
            return (
              <motion.div
                key={item.q}
                className={`reveal-item overflow-hidden rounded-2xl border bg-white transition-shadow ${
                  isOpen
                    ? 'border-[var(--redeem-red)]/35 shadow-[0_12px_32px_rgba(255,48,56,.1)]'
                    : 'border-slate-200 shadow-[0_2px_10px_rgba(15,23,42,.03)] hover:border-slate-300'
                }`}
                layout
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpen(isOpen ? -1 : i)}
                  className="flex w-full items-center gap-3 px-4 py-4 text-left sm:gap-4 sm:px-5 sm:py-[18px]"
                >
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-lg text-xs font-bold tabular-nums ${
                      isOpen
                        ? 'bg-[var(--redeem-red)] text-white'
                        : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1 font-display text-[15px] font-bold leading-snug text-slate-950 sm:text-base">
                    {item.q}
                  </span>
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-full transition ${
                      isOpen
                        ? 'bg-[var(--redeem-red)] text-white'
                        : 'bg-red-50 text-[var(--redeem-red)]'
                    }`}
                  >
                    {isOpen ? (
                      <Minus className="size-3.5" strokeWidth={2.5} />
                    ) : (
                      <Plus className="size-3.5" strokeWidth={2.5} />
                    )}
                  </span>
                </button>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key="answer"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <p className="border-t border-slate-100 px-4 pb-5 pl-[3.75rem] pr-5 pt-3 text-sm leading-7 text-slate-500 sm:pl-[4.25rem]">
                        {item.a}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )
          })}
        </GsapReveal>

        <GsapReveal className="mt-8" y={28}>
          <div className="reveal-item flex flex-col items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-5 shadow-[0_4px_16px_rgba(15,23,42,.04)] sm:flex-row sm:px-6">
            <div className="flex items-center gap-3 text-center sm:text-left">
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)]">
                <MessageCircle className="size-5" />
              </span>
              <div>
                <p className="font-display text-sm font-bold text-slate-950">
                  Still have questions?
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  WhatsApp support · +91 95997 41960
                </p>
              </div>
            </div>
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(255,48,56,.22)] transition hover:bg-[#e3212a]"
            >
              Chat now
              <ArrowRight className="size-3.5" />
            </a>
          </div>
        </GsapReveal>
      </div>
    </section>
  )
}
