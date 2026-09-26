'use client'

import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { ArrowRight, BarChart3, Check, Clock3, MapPin, Percent, Store, Tag, Ticket } from 'lucide-react'
import { api, MEMBERSHIP_PLANS, PLAN_OUTLET_META } from '@/lib/redeem'
import { motion } from 'motion/react'
import { revealOnScroll } from '@/components/redeem/motion'

gsap.registerPlugin(useGSAP, ScrollTrigger)

type DbPlan = {
  id: string
  name: string
  slug: string
  price: number | string
  durationValue: number
  durationUnit: string
  discountPercentage?: number | string | null
  description?: string | null
  benefitItems?: { title: string }[]
  benefits?: { highlights?: string[] } | null
  outlets?: { businessName: string }[]
}

type CardPlan = {
  id: string
  name: string
  priceLabel: string
  period: string
  tag: string
  points: string[]
  href: string
  unlockLine?: string
}

function periodFromDb(p: DbPlan) {
  const u = String(p.durationUnit).toLowerCase()
  if (p.durationValue === 1) return `/ ${u}`
  return `/ ${p.durationValue} ${u}s`
}

function pointsFromDb(p: DbPlan): string[] {
  const fromItems = p.benefitItems?.map((b) => b.title).filter(Boolean) ?? []
  if (fromItems.length) return fromItems
  const highlights = p.benefits?.highlights
  if (Array.isArray(highlights) && highlights.length) return highlights
  const disc = p.discountPercentage != null ? Number(p.discountPercentage) : null
  if (disc != null && !Number.isNaN(disc)) {
    return [
      `Extra ${disc}% member discount at listed outlets`,
      p.description || 'Exclusive member coupons and OTP + QR redemption',
    ]
  }
  return [p.description || 'Member benefits at partner outlets'].filter(Boolean)
}

function dbToCard(p: DbPlan): CardPlan {
  const meta = MEMBERSHIP_PLANS.find((m) => m.slug === p.slug)
  const priceNum = Number(p.price)
  const fromApiOutlets = (p.outlets ?? [])
    .map((o) => o.businessName)
    .filter(Boolean)
    .join(' · ')
  return {
    id: p.id,
    name: p.name,
    priceLabel: `₹${priceNum.toLocaleString('en-IN')}`,
    period: periodFromDb(p),
    tag: meta?.tag ?? (p.durationUnit === 'YEAR' || p.durationValue >= 12 ? 'Best value' : 'Popular'),
    points: pointsFromDb(p),
    href: meta ? `/membership?plan=${meta.key}` : `/membership?plan=${p.slug}`,
    unlockLine: fromApiOutlets
      ? fromApiOutlets
      : meta
        ? meta.outletKeys.map((k) => PLAN_OUTLET_META[k]?.name ?? k).join(' · ')
        : undefined,
  }
}

const FALLBACK_CARDS: CardPlan[] = MEMBERSHIP_PLANS.map((plan) => ({
  id: plan.slug,
  name: plan.name,
  priceLabel: plan.price,
  period: plan.period,
  tag: plan.tag,
  points: [...plan.points],
  href: `/membership?plan=${plan.key}`,
  unlockLine: plan.outletKeys
    .map((k) => PLAN_OUTLET_META[k]?.name ?? k)
    .join(' · '),
}))

export function MembershipSection() {
  const root = useRef<HTMLElement>(null)
  const [cards, setCards] = useState<CardPlan[]>(FALLBACK_CARDS)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await api<DbPlan[]>('/membership-plans')
        if (cancelled || !res.data?.length) return
        setCards(res.data.map(dbToCard))
      } catch {
        /* keep fallback */
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.mem-head > *', {
          y: 32,
          stagger: 0.09,
          duration: 0.6,
          start: 'top 80%',
        })
        revealOnScroll(root.current, '.mem-card', {
          y: 48,
          stagger: 0.14,
          duration: 0.75,
          scale: 0.94,
          delay: 0.12,
          start: 'top 80%',
        })
        revealOnScroll(root.current, '.mem-stat', {
          y: 24,
          stagger: 0.1,
          duration: 0.5,
          delay: 0.28,
          start: 'top 80%',
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.mem-head > *, .mem-card, .mem-stat', {
          clearProps: 'all',
          opacity: 1,
          y: 0,
          scale: 1,
        })
      })
      return () => mm.revert()
    },
    { scope: root, dependencies: [cards.length], revertOnUpdate: true },
  )

  return (
    <section
      id="membership"
      ref={root}
      className="relative overflow-hidden border-y border-white/10 bg-[#0a0d10] px-5 py-12 text-white sm:py-14"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(255,48,56,.16),transparent_40%)]" />
      <div className="relative mx-auto max-w-7xl">
        <div className="mem-head">
          <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--redeem-red)]">
            Membership
          </p>
          <h2 className="mt-2 max-w-2xl font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
            Unlock more savings at every outlet
          </h2>
          <p className="mt-3 max-w-xl text-sm leading-6 text-slate-400">
            Members get exclusive coupons, higher discounts, and early access —
            valid across participating Lo-ji outlets.
          </p>
        </div>

        <div className="mt-7 grid gap-4 lg:grid-cols-2">
          {cards.map((plan) => (
            <div
              key={plan.id}
              className="mem-card redeem-card group relative min-w-0 overflow-hidden rounded-2xl border border-white/12 bg-gradient-to-br from-white/[0.07] to-transparent p-6 transition duration-300 hover:-translate-y-1 hover:border-white/20 hover:shadow-[0_20px_48px_rgba(255,48,56,.12)]"
            >
              <span className="rounded-full bg-[var(--redeem-red)]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--redeem-red)]">
                {plan.tag}
              </span>
              <h3 className="mt-4 font-display text-2xl font-extrabold">
                {plan.name}
              </h3>
              <p className="mt-2 flex items-end gap-1">
                <span className="text-4xl font-extrabold tracking-tight">{plan.priceLabel}</span>
                <span className="pb-1.5 text-sm text-slate-400">{plan.period}</span>
              </p>
              <ul className="mt-5 space-y-2.5">
                {plan.points.map((p) => (
                  <li key={p} className="flex items-start gap-3 text-sm text-slate-300">
                    <Check className="mt-0.5 size-4 shrink-0 text-[var(--redeem-red)]" />
                    {p}
                  </li>
                ))}
              </ul>
              {plan.unlockLine ? (
                <p className="mt-4 text-xs leading-5 text-slate-400">
                  Unlocks: {plan.unlockLine}
                </p>
              ) : null}
              <a
                href={plan.href}
                className="mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-white px-5 text-sm font-bold text-slate-950 transition group-hover:bg-[var(--redeem-red)] group-hover:text-white"
              >
                View plan details <ArrowRight className="size-4" />
              </a>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            { icon: Store, label: '1000+ outlets', sub: 'Pan India partners' },
            { icon: Percent, label: 'Extra discounts', sub: 'On top of coupons' },
            { icon: MapPin, label: 'Local + brands', sub: 'Near you and online' },
          ].map(({ icon: Icon, label, sub }) => (
            <div
              key={label}
              className="mem-stat flex min-w-0 items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 transition hover:bg-white/[0.06]"
            >
              <span className="grid size-10 place-items-center rounded-xl bg-[var(--redeem-red)]/15 text-[var(--redeem-red)]">
                <Icon className="size-4.5" />
              </span>
              <div>
                <p className="text-sm font-bold">{label}</p>
                <p className="text-xs text-slate-500">{sub}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

const PARTNER_FEATURES = [
  {
    icon: Clock3,
    title: 'List your outlet in minutes',
    desc: 'Simple signup — go live after quick approval.',
  },
  {
    icon: Tag,
    title: 'Set your own discount offers',
    desc: 'You control the % members can claim.',
  },
  {
    icon: Ticket,
    title: 'Verify coupons instantly',
    desc: 'Scan QR or enter code at your counter.',
  },
  {
    icon: BarChart3,
    title: 'Track redemptions',
    desc: 'See today’s redemptions from outlet login.',
  },
] as const

const JOIN_IMAGE =
  'https://images.unsplash.com/photo-1556745757-8d76bdb6984b?auto=format&fit=crop&w=1200&q=80'

export function JoinOutletSection() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.join-intro > *', {
          y: 32,
          stagger: 0.09,
          duration: 0.6,
          start: 'top 84%',
        })
        revealOnScroll(root.current, '.join-feat', {
          y: 36,
          stagger: 0.1,
          duration: 0.6,
          delay: 0.12,
          start: 'top 84%',
        })
        revealOnScroll(root.current, '.join-cta > *', {
          y: 20,
          stagger: 0.08,
          duration: 0.5,
          delay: 0.22,
          start: 'top 84%',
        })
        revealOnScroll(root.current, '.join-media', {
          y: 48,
          x: 28,
          duration: 0.85,
          scale: 0.96,
          delay: 0.08,
          start: 'top 84%',
        })
        revealOnScroll(root.current, '.join-float', {
          y: 28,
          stagger: 0.12,
          duration: 0.55,
          scale: 0.9,
          delay: 0.35,
          start: 'top 84%',
        })

        // Soft float after scroll reveal settles
        gsap.delayedCall(1.4, () => {
          const floats = gsap.utils.toArray<HTMLElement>('.join-float', root.current!)
          if (!floats.length) return
          gsap.to(floats, {
            y: '+=6',
            duration: 2.5,
            ease: 'sine.inOut',
            yoyo: true,
            repeat: -1,
            stagger: 0.4,
          })
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set(
          '.join-intro > *, .join-feat, .join-cta > *, .join-media, .join-float',
          { clearProps: 'all', opacity: 1, y: 0, x: 0, scale: 1 },
        )
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section
      id="join-outlet"
      ref={root}
      className="relative overflow-hidden border-b border-slate-200 bg-white px-5 py-12 sm:py-16"
    >
      {/* Soft red washes */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-20 top-10 size-72 rounded-full bg-[var(--redeem-red)]/[0.06] blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 bottom-0 size-80 rounded-full bg-[var(--redeem-red)]/[0.07] blur-3xl"
      />
      {/* Dot grids */}
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-8 left-6 hidden h-16 w-16 opacity-40 sm:block"
        style={{
          backgroundImage:
            'radial-gradient(circle, #ff3038 1.5px, transparent 1.6px)',
          backgroundSize: '10px 10px',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-10 right-8 hidden h-20 w-24 opacity-35 lg:block"
        style={{
          backgroundImage:
            'radial-gradient(circle, #ff3038 1.5px, transparent 1.6px)',
          backgroundSize: '10px 10px',
        }}
      />

      <div className="relative mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2 lg:gap-12">
        <div className="min-w-0 max-w-xl">
          <div className="join-intro">
            <span className="inline-flex items-center gap-2 rounded-full bg-[rgba(255,48,56,0.1)] px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--redeem-red)]">
              <Store className="size-3.5" />
              Join as outlet
            </span>
            <h2 className="mt-4 font-display text-3xl font-extrabold leading-[1.12] tracking-tight text-slate-950 sm:text-[2.5rem]">
              Turn your outlet into a{' '}
              <span className="text-[var(--redeem-red)]">customer magnet</span>
            </h2>
            <p className="mt-3 max-w-md text-sm leading-7 text-slate-500 sm:text-base">
              List your store, set discounts, and let Lo-ji members redeem verified
              coupons at your counter.
            </p>
          </div>

          <ul className="mt-7 grid gap-3 sm:grid-cols-2">
            {PARTNER_FEATURES.map((f) => (
              <li
                key={f.title}
                className="join-feat rounded-2xl border border-slate-100 bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,.05)] transition duration-300 hover:-translate-y-1 hover:border-red-100 hover:shadow-[0_14px_32px_rgba(15,23,42,.08)]"
              >
                <span className="grid size-9 place-items-center rounded-full bg-red-50 text-[var(--redeem-red)]">
                  <f.icon className="size-4" />
                </span>
                <p className="mt-2.5 text-sm font-bold text-slate-950">{f.title}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{f.desc}</p>
              </li>
            ))}
          </ul>

          <div className="join-cta mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
            <motion.a
              href="/join-outlet"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[var(--redeem-red)] px-6 text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.28)]"
            >
              Join as outlet
              <ArrowRight className="size-4" />
            </motion.a>
            <a
              href="/outlet"
              className="inline-flex h-12 items-center justify-center rounded-full border border-[var(--redeem-red)]/40 bg-white px-6 text-sm font-bold text-slate-900 transition hover:bg-red-50"
            >
              Partner login
            </a>
          </div>
        </div>

        <div className="join-media relative min-w-0">
          <div className="relative overflow-hidden rounded-[24px] border-2 border-[var(--redeem-red)]/35 shadow-[0_0_40px_rgba(255,48,56,.15),0_20px_50px_rgba(15,23,42,.12)]">
            <img
              src={JOIN_IMAGE}
              alt="Customer redeeming a Lo-ji coupon at an outlet"
              className="aspect-[4/3] w-full object-cover object-center"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />

            {/* Floating outlet chip */}
            <div className="join-float absolute right-3 top-3 max-w-[200px] rounded-2xl border border-white/80 bg-white px-3.5 py-2.5 shadow-lg sm:right-4 sm:top-4">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-red-50 text-[var(--redeem-red)]">
                  <Store className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-950">Zest Kitchen</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[10px] text-slate-500">
                    <MapPin className="size-2.5 shrink-0 text-[var(--redeem-red)]" />
                    12 MG Road, Bengaluru
                  </p>
                </div>
              </div>
            </div>

            <div className="join-float absolute bottom-4 left-4">
              <span className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-md">
                <span className="grid size-5 place-items-center rounded-full bg-[var(--redeem-red)] text-[10px] text-white">
                  ✓
                </span>
                Coupon verified
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
