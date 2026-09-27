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
import {
  CITY_CHANGED_EVENT,
  getStoredCity,
  setStoredCity,
} from '@/lib/city'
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

import { SURPRISE_CATEGORIES } from '@/components/redeem/surprise-page'

/** Categories — "What's Your Surprise Today?" photo grid */
export function CategoriesSection() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.cat-head-item', {
          y: 22,
          stagger: 0.06,
          duration: 0.5,
        })
        revealOnScroll(root.current, '.cat-card', {
          y: 36,
          stagger: 0.08,
          duration: 0.55,
          delay: 0.08,
        })
        gsap.to('.cat-view-all .cat-arrow', {
          x: 4,
          duration: 0.7,
          ease: 'power1.inOut',
          yoyo: true,
          repeat: -1,
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.cat-head-item, .cat-card', {
          clearProps: 'all',
          opacity: 1,
          y: 0,
        })
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section
      ref={root}
      id="categories"
      className="relative overflow-hidden bg-[#0b0e14] px-3 py-12 text-white sm:px-5 sm:py-16"
    >
      <div className="relative mx-auto w-full max-w-xl md:max-w-5xl lg:max-w-6xl">
        <div className="cat-head flex items-end justify-between gap-3">
          <h2 className="cat-head-item font-display text-[1.35rem] font-bold leading-tight tracking-tight sm:text-[1.6rem]">
            What&apos;s Your Surprise Today?{' '}
            <span aria-hidden>🎁</span>
          </h2>
          <a
            href="/surprise"
            className="cat-view-all cat-head-item group inline-flex shrink-0 items-center gap-1.5 pb-0.5 text-[12px] font-semibold text-white/80 transition hover:text-white sm:text-sm"
          >
            View All
            <span className="cat-arrow inline-flex transition group-hover:translate-x-0.5">
              →
            </span>
          </a>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-1.5 sm:mt-6 sm:gap-2 lg:grid-cols-3 lg:gap-3">
          {SURPRISE_CATEGORIES.map((c) => (
            <a
              key={c.slug}
              href={`/surprise#${c.slug}`}
              className="cat-card group relative aspect-[5/4] overflow-hidden rounded-[0.95rem] border border-white/10 bg-[#151820] shadow-[0_10px_24px_rgba(0,0,0,.35)] sm:aspect-[16/11] sm:rounded-[1.15rem]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`${c.img}?v=2`}
                alt=""
                className="absolute inset-0 size-full object-cover transition duration-700 ease-out group-hover:scale-110"
                loading="lazy"
              />
              <div
                aria-hidden
                className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent"
              />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3 sm:p-3.5">
                <span className="min-w-0 font-display text-[13px] font-bold leading-tight text-white drop-shadow sm:text-[15px]">
                  {c.name}
                </span>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-slate-950 shadow-md transition duration-300 group-hover:scale-110 group-hover:bg-[#ff2d6f] group-hover:text-white sm:size-9">
                  <ArrowRight className="size-3.5 sm:size-4" strokeWidth={2.5} />
                </span>
              </div>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Offers Near You — sharp HTML banner, palace fully visible */
export function OffersNearYouSection() {
  return (
    <section className="bg-[#0b0e14] px-3 pb-8 pt-1 sm:px-5 sm:pb-10">
      <a
        href="/#outlets"
        className="group relative mx-auto flex min-h-[9.5rem] w-full max-w-xl overflow-hidden rounded-[1.15rem] border border-white/12 shadow-[0_16px_40px_rgba(0,0,0,.4)] transition hover:brightness-[1.04] active:scale-[0.995] sm:min-h-[11.5rem] sm:rounded-[1.35rem] md:max-w-5xl lg:max-w-6xl"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/media/offers-near-you.jpg"
          alt=""
          className="absolute inset-0 size-full object-cover object-[72%_40%] transition duration-700 group-hover:scale-[1.03]"
        />
        {/* Light left wash — more palace width visible */}
        <div
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(100deg,rgba(10,8,16,.72)_0%,rgba(14,8,18,.32)_32%,rgba(14,8,18,.08)_52%,transparent_72%)]"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_12%_55%,rgba(255,45,111,.18),transparent_48%)]"
        />

        <div className="relative z-10 flex w-[46%] flex-col justify-center gap-2 px-4 py-5 sm:w-[42%] sm:gap-2.5 sm:px-6 sm:py-6">
          <div className="flex items-center gap-2 sm:gap-2.5">
            <span className="relative shrink-0">
              <MapPin
                className="size-6 text-[#ff2d6f] drop-shadow-[0_2px_10px_rgba(255,45,111,.65)] sm:size-7"
                fill="currentColor"
                strokeWidth={0}
              />
              <span
                aria-hidden
                className="absolute left-1/2 top-[34%] size-1.5 -translate-x-1/2 rounded-full bg-white sm:size-[7px]"
              />
            </span>
            <h2 className="font-display text-[1.05rem] font-bold leading-none tracking-tight text-white sm:text-[1.35rem]">
              Offers Near You
            </h2>
          </div>
          <p className="max-w-[13.5rem] text-[11px] leading-snug text-white/85 sm:max-w-[16rem] sm:text-[13px]">
            Find amazing offers at top places in your city.
          </p>
          <span className="mt-1 inline-flex h-9 w-fit min-w-[8.75rem] items-center justify-center gap-2 rounded-lg bg-[#ff2d6f] px-4 text-[11px] font-extrabold uppercase tracking-wide text-white shadow-[0_6px_18px_rgba(255,45,111,.45)] transition group-hover:bg-[#ff4580] sm:h-10 sm:min-w-[10rem] sm:rounded-xl sm:px-5 sm:text-[12px]">
            Explore Now
            <ArrowRight className="size-3.5 shrink-0 text-white" strokeWidth={2.75} />
          </span>
        </div>
      </a>
    </section>
  )
}

/** Trending Offers — 3 horizontal cards */
const TRENDING_OFFERS = [
  {
    title: 'Free Coffee\nwith Cookies',
    img: '/media/trending/coffee.png',
    href: '/#outlets',
  },
  {
    title: '5 Mocktails\non the House',
    img: '/media/trending/mocktail.png',
    href: '/#outlets',
  },
  {
    title: 'Flat 25%\nFood Discount',
    img: '/media/trending/food.png',
    href: '/#outlets',
  },
] as const

export function TrendingOffersSection() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.tr-head', {
          y: 18,
          duration: 0.45,
        })
        revealOnScroll(root.current, '.tr-card', {
          y: 28,
          stagger: 0.08,
          duration: 0.5,
          delay: 0.06,
        })
        gsap.to('.tr-view .tr-arrow', {
          x: 4,
          duration: 0.7,
          ease: 'power1.inOut',
          yoyo: true,
          repeat: -1,
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.tr-head, .tr-card', { clearProps: 'all', opacity: 1, y: 0 })
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section
      ref={root}
      id="trending-offers"
      className="bg-[#0b0e14] px-3 pb-12 pt-2 text-white sm:px-5 sm:pb-16"
    >
      <div className="mx-auto w-full max-w-xl md:max-w-5xl lg:max-w-6xl">
        <div className="tr-head flex items-end justify-between gap-3">
          <h2 className="font-display text-[1.2rem] font-bold tracking-tight sm:text-[1.35rem]">
            Trending Offers
          </h2>
          <a
            href="/surprise"
            className="tr-view group inline-flex items-center gap-1 text-[12px] font-semibold text-white/80 transition hover:text-white sm:text-sm"
          >
            View All
            <span className="tr-arrow inline-block">→</span>
          </a>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1.5 sm:mt-5 sm:gap-2">
          {TRENDING_OFFERS.map((o) => (
            <a
              key={o.title}
              href={o.href}
              className="tr-card group relative aspect-[4/5] overflow-hidden rounded-[0.85rem] border border-white/10 bg-[#151820] sm:rounded-[1rem]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={o.img}
                alt=""
                className="absolute inset-0 size-full object-cover transition duration-500 group-hover:scale-105"
                loading="lazy"
              />
              <div
                aria-hidden
                className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"
              />
              <p className="absolute inset-x-0 bottom-0 whitespace-pre-line p-2 font-display text-[10px] font-bold leading-snug text-white drop-shadow sm:p-2.5 sm:text-[12px]">
                {o.title}
              </p>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}

/** Home outlets — filter by detected / selected city */
export function HomeOutletsSection() {
  const root = useRef<HTMLElement>(null)
  const [allOutlets, setAllOutlets] = useState<Outlet[]>(FALLBACK_OUTLETS)
  const [city, setCity] = useState<string>('All')
  const [locStatus, setLocStatus] = useState<'idle' | 'detecting' | 'ok' | 'denied'>(
    'idle',
  )
  const [detectedLabel, setDetectedLabel] = useState('')

  useEffect(() => {
    const stored = getStoredCity()
    if (stored) setCity(stored)
    const onCity = (e: Event) => {
      const next = (e as CustomEvent<{ city: string }>).detail?.city
      if (next) setCity(next)
    }
    window.addEventListener(CITY_CHANGED_EVENT, onCity)
    return () => window.removeEventListener(CITY_CHANGED_EVENT, onCity)
  }, [])

  useEffect(() => {
    let cancelled = false
    api<{ items: Outlet[] }>('/outlets?limit=50')
      .then((res) => {
        if (cancelled) return
        if (res.data?.items?.length) {
          setAllOutlets(res.data.items)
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
    // Skip auto-detect if user already picked a city in nav
    if (getStoredCity() && getStoredCity() !== 'Jaipur') {
      setLocStatus('ok')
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
            if (match) {
              setCity(match)
              setStoredCity(match)
            }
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
    if (match) {
      setCity(match)
      setStoredCity(match)
    }
  }, [cities, detectedLabel])

  function selectCity(next: string) {
    setCity(next)
    if (next !== 'All') setStoredCity(next)
  }

  const filtered =
    city === 'All'
      ? allOutlets
      : allOutlets.filter(
          (o) => o.city?.toLowerCase() === city.toLowerCase(),
        )

  // If nav city has no partners yet, show all so the section isn't empty
  const displayList =
    filtered.length > 0 || city === 'All' ? filtered : allOutlets

  const visible = displayList.slice(0, 6)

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
      className="relative overflow-hidden bg-[#0b0e14] px-3 py-10 text-white sm:px-5 sm:py-14"
    >
      <div className="relative mx-auto w-full max-w-xl md:max-w-5xl lg:max-w-6xl">
        <div className="out-head flex items-end justify-between gap-3">
          <div>
            <h2 className="out-head-item font-display text-[1.25rem] font-bold tracking-tight sm:text-[1.5rem]">
              Partner Outlets
            </h2>
            <p className="out-head-item mt-1 text-[13px] text-white/60 sm:text-sm">
              {locStatus === 'detecting'
                ? 'Detecting your city…'
                : locStatus === 'ok' && detectedLabel
                  ? `Near ${detectedLabel} — pick a city to filter`
                  : 'Redeem offers at places near you'}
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
                    if (match) {
                      setCity(match)
                      setStoredCity(match)
                    }
                    setLocStatus('ok')
                  } catch {
                    setLocStatus('denied')
                  }
                },
                () => setLocStatus('denied'),
              )
            }}
            className="out-head-item inline-flex shrink-0 items-center gap-1.5 pb-0.5 text-[12px] font-semibold text-white/80 transition hover:text-white sm:text-sm"
          >
            <MapPin className="size-3.5 text-[#ff2d6f]" />
            Near me
          </button>
        </div>

        <div className="mt-4 flex gap-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={() => selectCity('All')}
            className={`out-chip shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold transition sm:text-xs ${
              city === 'All'
                ? 'bg-[#ff2d6f] text-white shadow-[0_6px_16px_rgba(255,45,111,.35)]'
                : 'border border-white/12 bg-white/5 text-white/75 hover:border-white/25 hover:bg-white/10'
            }`}
          >
            All cities
          </button>
          {cities.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => selectCity(c)}
              className={`out-chip shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-bold transition sm:text-xs ${
                city === c
                  ? 'bg-[#ff2d6f] text-white shadow-[0_6px_16px_rgba(255,45,111,.35)]'
                  : 'border border-white/12 bg-white/5 text-white/75 hover:border-white/25 hover:bg-white/10'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <p className="mt-8 rounded-[1.15rem] border border-dashed border-white/15 bg-[#151a24] px-6 py-10 text-center text-sm text-white/55">
            No outlets in {city} yet. Try another city or{' '}
            <a href="/join-outlet" className="font-semibold text-[#ff2d6f]">
              join as an outlet
            </a>
            .
          </p>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-2.5 sm:mt-6 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 md:gap-3">
            {visible.map((o) => (
              <motion.article
                key={o.id}
                className="out-card group overflow-hidden rounded-[1rem] border border-white/8 bg-[#151a24] sm:rounded-[1.15rem]"
                whileHover={{ y: -3 }}
                transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              >
                <div className="relative aspect-[16/9] overflow-hidden bg-[#0f131a]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={outletCover(o)}
                    alt={o.businessName}
                    className="size-full object-cover transition duration-500 group-hover:scale-[1.05]"
                    loading="lazy"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#151a24] via-black/20 to-transparent" />
                  <span className="absolute left-2 top-2 rounded-full bg-[#ff2d6f] px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white sm:left-2.5 sm:top-2.5 sm:text-[9px]">
                    {o.category?.name || 'Outlet'}
                  </span>
                  {o.city ? (
                    <span className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white backdrop-blur-sm sm:right-2.5 sm:top-2.5 sm:text-[9px]">
                      {o.city}
                    </span>
                  ) : null}
                  {o.logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={o.logo}
                      alt=""
                      className="absolute bottom-2 left-2 size-7 rounded-md border-2 border-white/80 object-cover shadow-md sm:bottom-2.5 sm:left-2.5 sm:size-8 sm:rounded-lg"
                    />
                  ) : null}
                </div>
                <div className="p-2.5 sm:p-3">
                  <h3 className="font-display text-[13px] font-bold tracking-tight text-white sm:text-[14px]">
                    {o.businessName}
                  </h3>
                  <p className="mt-1.5 flex items-start gap-1 text-[11px] leading-4 text-white/60 sm:text-[12px]">
                    <MapPin className="mt-0.5 size-3 shrink-0 text-[#ff2d6f]" />
                    <span className="line-clamp-2">
                      {[o.address, o.city, o.state].filter(Boolean).join(', ')}
                    </span>
                  </p>
                  <p className="mt-1 flex items-start gap-1 text-[11px] leading-4 text-white/60 sm:text-[12px]">
                    <Clock3 className="mt-0.5 size-3 shrink-0 text-[#ff2d6f]" />
                    <span className="line-clamp-1">{hours(o)}</span>
                  </p>
                </div>
              </motion.article>
            ))}
          </div>
        )}

        <div className="mt-6 flex justify-center sm:mt-7">
          <a
            href="/membership"
            className="inline-flex h-10 items-center gap-2 rounded-full bg-[#ff2d6f] px-5 text-[12px] font-bold text-white shadow-[0_8px_22px_rgba(255,45,111,.4)] transition hover:bg-[#ff4580] sm:h-11 sm:px-6 sm:text-sm"
          >
            See membership outlets <ArrowRight className="size-3.5 sm:size-4" />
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
    <section className="border-y border-slate-200 bg-white px-3 py-12 sm:px-5 sm:py-14">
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
              <span className="grid size-10 place-items-center rounded-xl bg-[#fff0f5] text-[var(--redeem-red)]">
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
      accent: 'from-[rgba(255,45,111,0.08)] to-white',
    },
    {
      tag: 'Membership',
      title: 'Lo-ji Plus extras',
      desc: 'Extra member discounts and exclusive coupons at listed outlets.',
      href: '/membership',
      cta: 'View plans',
      icon: Sparkles,
      accent: 'from-[rgba(255,45,111,0.06)] to-white',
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
      className="relative overflow-hidden border-y border-slate-200 bg-[#f3f4f6] px-3 py-12 sm:px-5 sm:py-14"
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
                <span className="grid size-10 place-items-center rounded-xl bg-[var(--redeem-red)] text-white shadow-[0_8px_20px_rgba(255,45,111,.28)] transition group-hover:scale-110">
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
    <section className="border-y border-slate-200 bg-[#fafafb] px-3 py-8 sm:px-5 sm:py-9">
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
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#fff0f5] text-[var(--redeem-red)]">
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

const TESTIMONIALS = [
  {
    name: 'Riya S.',
    place: 'Jaipur',
    text: 'Free coffee offer use kiya. Process bahut simple tha. Loved it!',
    avatar:
      'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Karan M.',
    place: 'Delhi',
    text: 'Great offers and easy redemption. Ab har weekend plan ready!',
    avatar:
      'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Ananya P.',
    place: 'Mumbai',
    text: 'Salon pe member discount mila. Staff ne QR scan kiya — super smooth.',
    avatar:
      'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Rohit K.',
    place: 'Bengaluru',
    text: 'Mocktail offer claim kiya friends ke saath. Lo-ji weekend vibe on point.',
    avatar:
      'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Neha T.',
    place: 'Noida',
    text: 'Pehli baar free coupon try kiya — signup OTP se ho gaya, redeem easy.',
    avatar:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Aman S.',
    place: 'Pune',
    text: 'Hotel stay pe extra member discount. Worth every rupee of membership.',
    avatar:
      'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Priya V.',
    place: 'Jaipur',
    text: 'Har din weekend feel — cafe, food, salon sab offers ek app mein.',
    avatar:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Dev R.',
    place: 'Hyderabad',
    text: 'Outlet list clear hai, timings dikhte hain. Trust build ho gaya.',
    avatar:
      'https://images.unsplash.com/photo-1519345182560-3f2917c472ef?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Sneha M.',
    place: 'Chennai',
    text: 'Friends ko recommend kiya. Sabko Lo-ji pe offers mil rahe hain.',
    avatar:
      'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Vikram J.',
    place: 'Ahmedabad',
    text: 'QR redeem 10 second mein. Counter pe wait nahi karna pada.',
    avatar:
      'https://images.unsplash.com/photo-1463453091185-61582044d556?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Isha N.',
    place: 'Kolkata',
    text: 'Food discount flat 25% — bill dekh ke smile aa gayi honestly.',
    avatar:
      'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?auto=format&fit=crop&w=120&h=120&q=80',
  },
  {
    name: 'Kabir L.',
    place: 'Indore',
    text: 'Membership se exclusive deals unlock hue. Monthly value clear hai.',
    avatar:
      'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?auto=format&fit=crop&w=120&h=120&q=80',
  },
] as const

/** Dark testimonials — Real People. Real Experiences. */
export function VoicesSection() {
  const root = useRef<HTMLElement>(null)
  const [showAll, setShowAll] = useState(false)
  const visible = showAll ? TESTIMONIALS : TESTIMONIALS.slice(0, 2)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.voice-head', {
          y: 20,
          duration: 0.45,
          start: 'top 86%',
        })
        revealOnScroll(root.current, '.voice-card', {
          y: 32,
          stagger: 0.08,
          duration: 0.5,
          delay: 0.05,
          start: 'top 86%',
        })
        gsap.to('.voice-view .voice-arrow', {
          x: 4,
          duration: 0.7,
          ease: 'power1.inOut',
          yoyo: true,
          repeat: -1,
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.voice-head, .voice-card', {
          clearProps: 'all',
          opacity: 1,
          y: 0,
        })
      })
      return () => mm.revert()
    },
    { scope: root, dependencies: [showAll], revertOnUpdate: true },
  )

  return (
    <section
      id="testimonials"
      ref={root}
      className="relative overflow-hidden bg-[#0b0e14] px-3 py-10 text-white sm:px-5 sm:py-14"
    >
      <div className="relative mx-auto w-full max-w-xl md:max-w-5xl lg:max-w-6xl">
        <div className="voice-head flex items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-[1.25rem] font-bold tracking-tight sm:text-[1.5rem]">
              Real People. Real Experiences.
            </h2>
            <p className="mt-1 text-[13px] text-white/60 sm:text-sm">
              Our happy Lo-ji users
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="voice-view group inline-flex shrink-0 items-center gap-1 pb-0.5 text-[12px] font-semibold text-white/80 transition hover:text-white sm:text-sm"
          >
            {showAll ? 'Show Less' : 'View All'}
            <span className="voice-arrow inline-block">→</span>
          </button>
        </div>

        <div
          className={`mt-5 grid gap-2.5 sm:mt-6 sm:gap-3 ${
            showAll ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'
          }`}
        >
          <AnimatePresence initial={false}>
            {visible.map((v) => (
              <motion.blockquote
                key={v.name}
                layout
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.28 }}
                className="voice-card rounded-[1.15rem] border border-white/8 bg-[#151a24] p-4 sm:rounded-[1.25rem] sm:p-5"
              >
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={v.avatar}
                    alt=""
                    className="size-11 rounded-full object-cover ring-2 ring-white/10 sm:size-12"
                    loading="lazy"
                  />
                  <div className="flex gap-0.5 text-[#ffd54a]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className="size-3.5 fill-current sm:size-4"
                      />
                    ))}
                  </div>
                </div>
                <p className="mt-3 text-[13px] leading-relaxed text-white/90 sm:text-[14px]">
                  {v.text}
                </p>
                <footer className="mt-3">
                  <p className="text-[13px] font-semibold text-white">
                    - {v.name}
                  </p>
                  <p className="mt-0.5 text-[12px] text-white/50">{v.place}</p>
                </footer>
              </motion.blockquote>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}

/** Boring Day? — brand vibe banner (same mockup text) */
export function BoringDaySection() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.boring-banner', {
          y: 28,
          duration: 0.6,
          scale: 0.98,
          start: 'top 88%',
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.boring-banner', {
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
      id="boring-day"
      ref={root}
      className="relative bg-[#0b0e14] px-3 pb-10 pt-2 sm:px-5 sm:pb-14"
    >
      <div className="boring-banner relative mx-auto w-full max-w-xl overflow-hidden rounded-[1.25rem] sm:rounded-[1.5rem] md:max-w-5xl lg:max-w-6xl">
        {/* Designed banner already has: Boring Day? / Not Anymore. / LOGI / Har Din Weekend / Same People More Places */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/media/boring-day-banner.png"
          alt="Boring Day? Not Anymore. Lo-ji — Har Din Weekend. Same People More Places"
          className="block h-auto w-full"
        />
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
      className="border-t border-slate-200 bg-[#f7f8fa] px-3 py-12 sm:px-5 sm:py-16"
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
                    ? 'border-[var(--redeem-red)]/35 shadow-[0_12px_32px_rgba(255,45,111,.1)]'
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
                        : 'bg-[#fff0f5] text-[var(--redeem-red)]'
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
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#fff0f5] text-[var(--redeem-red)]">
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
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white shadow-[0_8px_20px_rgba(255,45,111,.22)] transition hover:bg-[#e91e63]"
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
