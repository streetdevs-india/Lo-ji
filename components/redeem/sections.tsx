'use client'

import { useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { ArrowRight, Building2, Check, CreditCard, Crown, FileText, QrCode, Smartphone, Tag, Users, Wallet } from 'lucide-react'
import { api, MEMBERSHIP_PLANS } from '@/lib/redeem'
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
  taxLabel?: string
  period: string
  tag: string
  validity: string
  points: string[]
  href: string
}

const MOCKUP_MEM_POINTS = [
  'Special offers at partner outlets',
  'Exclusive member deals',
  'Selected complimentary experiences',
  'New offers every month',
  'Food, Fun, Lifestyle & more',
]

function periodFromDb(p: DbPlan) {
  const u = String(p.durationUnit).toLowerCase()
  if (p.durationValue === 1) return `/ ${u}`
  return `/ ${p.durationValue} ${u}s`
}

function validityFromDb(p: DbPlan) {
  const unit = String(p.durationUnit).toUpperCase()
  const n = p.durationValue
  if (unit === 'YEAR' || (unit === 'MONTH' && n >= 12)) {
    const years = unit === 'YEAR' ? n : Math.round(n / 12)
    return `${years} Year${years === 1 ? '' : 's'} Validity`
  }
  if (unit === 'MONTH') return `${n} Month${n === 1 ? '' : 's'} Validity`
  return `${n} ${unit} Validity`
}

function dbToCard(p: DbPlan): CardPlan {
  const meta = MEMBERSHIP_PLANS.find((m) => m.slug === p.slug)
  const priceNum = Number(p.price)
  return {
    id: p.id,
    name: p.name,
    priceLabel: meta?.price ?? `₹${priceNum.toLocaleString('en-IN')}`,
    taxLabel: meta?.discount,
    period: periodFromDb(p),
    tag:
      meta?.tag ??
      (p.durationUnit === 'YEAR' || p.durationValue >= 12
        ? 'Best value'
        : 'Popular'),
    validity: validityFromDb(p),
    points: [...MOCKUP_MEM_POINTS],
    href: meta
      ? `/membership?plan=${meta.key}`
      : `/membership?plan=${p.slug}`,
  }
}

function pickFeaturedPlan(list: CardPlan[]): CardPlan {
  return (
    list.find((c) =>
      /year|best/i.test(c.tag + c.name + c.period + c.validity),
    ) ??
    list[list.length - 1] ??
    list[0]
  )
}

const FALLBACK_CARD: CardPlan = (() => {
  const yearly =
    MEMBERSHIP_PLANS.find((p) => p.key === 'yearly') ?? MEMBERSHIP_PLANS[0]
  return {
    id: yearly.slug,
    name: yearly.name,
    priceLabel: yearly.price,
    taxLabel: yearly.discount,
    period: yearly.period,
    tag: yearly.tag,
    validity: yearly.key === 'yearly' ? '1 Year Validity' : '1 Month Validity',
    points: [...MOCKUP_MEM_POINTS],
    href: `/membership?plan=${yearly.key}`,
  }
})()

function MembershipCardVisual() {
  return (
    <div className="relative w-[7.5rem] shrink-0 rotate-[10deg] sm:w-[9.5rem]" aria-hidden>
      <div className="absolute -inset-3 rounded-[1.5rem] bg-[radial-gradient(circle_at_40%_15%,rgba(255,45,111,.55),rgba(168,85,247,.3),transparent_65%)] blur-md" />
      <div className="relative aspect-[5/8] overflow-hidden rounded-[1rem] border border-amber-300/60 bg-gradient-to-br from-[#1f1528] via-[#0c0912] to-[#030305] p-2 shadow-[0_18px_36px_rgba(0,0,0,.75),inset_0_1px_0_rgba(255,213,74,.3)] sm:rounded-[1.15rem] sm:p-2.5">
        <div className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[linear-gradient(140deg,rgba(255,213,74,.25)_0%,transparent_32%,transparent_68%,rgba(255,213,74,.12)_100%)]" />
        <div className="relative flex justify-center pt-0.5">
          <Crown className="size-4 text-amber-300 drop-shadow-[0_0_12px_rgba(251,191,36,.8)] sm:size-5" />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/loji-logo.png"
          alt=""
          className="relative mx-auto mt-1 h-7 w-auto object-contain drop-shadow sm:mt-1.5 sm:h-9"
        />
        <p
          className="relative mt-1 text-center text-[9px] leading-none text-amber-300 sm:mt-1.5 sm:text-[11px]"
          style={{ fontFamily: 'var(--font-script)' }}
        >
          Har Din Weekend
        </p>
        <div className="absolute inset-x-0 bottom-0 px-1.5 pb-2 sm:px-2 sm:pb-2.5">
          <p className="text-center text-[6px] font-bold uppercase tracking-[0.1em] text-amber-200/85 sm:text-[7px]">
            Good people better weekends
          </p>
          <div className="mt-1 h-2 w-full rounded-sm bg-[repeating-linear-gradient(90deg,#f5d06a_0_4px,transparent_4px_8px)] opacity-85 sm:mt-1.5 sm:h-2.5" />
        </div>
      </div>
    </div>
  )
}

/** Single premium membership card — matches LOGI mockup 1:1 */
export function MembershipSection() {
  const root = useRef<HTMLElement>(null)
  const [plan, setPlan] = useState<CardPlan>(FALLBACK_CARD)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await api<DbPlan[]>('/membership-plans')
        if (cancelled || !res.data?.length) return
        setPlan(pickFeaturedPlan(res.data.map(dbToCard)))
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
        revealOnScroll(root.current, '.mem-card', {
          y: 36,
          duration: 0.65,
          scale: 0.97,
          start: 'top 86%',
        })
        revealOnScroll(root.current, '.mem-free', {
          y: 20,
          duration: 0.45,
          delay: 0.08,
          start: 'top 92%',
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.mem-card, .mem-free', {
          clearProps: 'all',
          opacity: 1,
          y: 0,
          scale: 1,
        })
      })
      return () => mm.revert()
    },
    { scope: root, dependencies: [plan.id], revertOnUpdate: true },
  )

  return (
    <section
      id="membership"
      ref={root}
      className="relative overflow-hidden bg-[#0b0e14] px-2 pb-8 pt-1 text-white sm:px-3 sm:pb-12"
    >
      <div className="relative mx-auto w-full space-y-2.5 max-w-xl sm:space-y-3 md:max-w-5xl lg:max-w-6xl">
        <div className="mem-card relative overflow-hidden rounded-[1.25rem] bg-[#12081c] p-3 shadow-[0_20px_50px_rgba(0,0,0,.55)] sm:rounded-[1.4rem] sm:p-4">
          {/* Mockup glow — purple/magenta top */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_0%,rgba(192,38,211,.45),transparent_42%),radial-gradient(ellipse_at_0%_20%,rgba(124,58,237,.35),transparent_40%),linear-gradient(180deg,#1a0a28_0%,#0c0614_55%,#0a0812_100%)]"
          />

          <span className="absolute right-2.5 top-2.5 z-20 rounded-md bg-black/45 px-2 py-0.5 text-[8px] font-semibold text-white backdrop-blur-sm sm:right-3 sm:top-3 sm:px-2.5 sm:text-[10px]">
            {plan.validity}
          </span>

          <div className="relative z-10 flex items-center gap-1 sm:gap-2">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-[1rem] font-extrabold uppercase leading-none tracking-[0.05em] text-white sm:text-[1.15rem]">
                Lo-ji Membership
              </h2>
              <p className="mt-1 text-[11px] leading-snug text-white/80 sm:text-[12px]">
                More Experiences. More Happiness.
              </p>

              <p className="mt-3 font-display text-[2rem] font-black leading-none tracking-tight text-[#ffd54a] drop-shadow-[0_0_20px_rgba(255,213,74,.4)] sm:mt-3.5 sm:text-[2.4rem]">
                {plan.priceLabel}
                {plan.taxLabel && (
                  <span className="ml-1.5 text-xs font-semibold sm:text-sm">
                    {plan.taxLabel}
                  </span>
                )}
              </p>

              <ul className="mt-3 space-y-1.5 sm:mt-3.5 sm:space-y-2">
                {plan.points.map((p) => (
                  <li
                    key={p}
                    className="flex items-center gap-1.5 text-[11px] leading-snug text-white/92 sm:gap-2 sm:text-[13px]"
                  >
                    <span className="grid size-3.5 shrink-0 place-items-center rounded-full bg-[#22c55e] text-white shadow-[0_0_10px_rgba(34,197,94,.5)] sm:size-4">
                      <Check className="size-2" strokeWidth={3.5} />
                    </span>
                    {p}
                  </li>
                ))}
              </ul>

              <a
                href={plan.href}
                className="mt-3.5 inline-flex h-10 w-[min(100%,13.5rem)] items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-[#ffe566] via-[#ffc107] to-[#ff9800] px-3.5 text-[11px] font-black uppercase tracking-wide text-slate-950 shadow-[0_10px_28px_rgba(255,193,7,.4)] transition hover:brightness-105 active:scale-[0.985] sm:mt-4 sm:h-11 sm:w-[min(100%,15rem)] sm:text-[12px]"
              >
                Get Membership
                <ArrowRight className="size-3.5" strokeWidth={2.75} />
              </a>
            </div>

            <div className="flex shrink-0 items-center self-center">
              <MembershipCardVisual />
            </div>
          </div>
        </div>

        <a
          href="/claim"
          className="mem-free group flex items-center gap-2 rounded-[1rem] bg-[#f8d0db] px-2.5 py-2.5 text-slate-900 transition hover:bg-[#f4c0cf] sm:gap-2.5 sm:rounded-[1.1rem] sm:px-3 sm:py-3"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#ff2d6f]/15 text-[11px] font-black text-[#ff2d6f] sm:size-10 sm:text-xs">
            FREE
          </span>
          <p className="min-w-0 flex-1 text-[11px] font-semibold leading-snug sm:text-[13px]">
            Not ready for membership? Start with a{' '}
            <span className="font-extrabold text-[#ff2d6f]">FREE OFFER</span>{' '}
            today!
          </p>
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#ff2d6f] text-white shadow-md transition group-hover:scale-105">
            <ArrowRight className="size-3.5" strokeWidth={2.5} />
          </span>
        </a>
      </div>
    </section>
  )
}

/** Own a Business — mockup banner → /join-outlet */
export function JoinOutletSection() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.join-banner', {
          y: 36,
          duration: 0.65,
          scale: 0.97,
          start: 'top 85%',
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.join-banner', {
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
      id="join-outlet"
      ref={root}
      className="relative scroll-mt-20 bg-[#0b0e14] px-3 pb-8 pt-1 sm:px-5 sm:pb-10 sm:pt-2"
    >
      <a
        href="/join-outlet"
        className="join-banner group relative mx-auto flex min-h-[10.5rem] w-full max-w-xl overflow-hidden rounded-[1.15rem] border border-white/12 shadow-[0_16px_40px_rgba(0,0,0,.4)] transition hover:brightness-[1.04] active:scale-[0.995] sm:min-h-[12.5rem] sm:rounded-[1.35rem] md:max-w-5xl lg:max-w-6xl"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/media/own-business.jpg"
          alt=""
          className="absolute inset-0 size-full object-cover object-[78%_center] transition duration-700 group-hover:scale-[1.03]"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(100deg,rgba(8,12,28,.88)_0%,rgba(10,14,32,.55)_34%,rgba(10,14,32,.15)_56%,transparent_76%)]"
        />
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(ellipse_at_12%_55%,rgba(255,45,111,.16),transparent_48%)]"
        />

        <div className="relative z-10 flex w-[52%] flex-col justify-center gap-1.5 px-3.5 py-4 sm:w-[46%] sm:gap-2 sm:px-6 sm:py-6">
          <h2 className="font-display text-[1.1rem] font-extrabold leading-tight tracking-tight text-white sm:text-[1.45rem]">
            Own a Business?
          </h2>
          <p className="max-w-[12.5rem] text-[11px] font-semibold leading-snug text-white sm:max-w-[16rem] sm:text-[13px]">
            Turn your outlet into a Lo-ji experience.
          </p>
          <p className="max-w-[12.5rem] text-[10px] leading-snug text-white/75 sm:max-w-[16rem] sm:text-[12px]">
            Get discovered by new customers and grow with Lo-ji.
          </p>
          <span className="mt-1.5 inline-flex h-9 w-fit items-center justify-center gap-1.5 rounded-lg bg-[#ff2d6f] px-3.5 text-[10px] font-extrabold uppercase tracking-wide text-white shadow-[0_6px_18px_rgba(255,45,111,.45)] transition group-hover:bg-[#ff4580] sm:mt-2 sm:h-10 sm:rounded-xl sm:px-5 sm:text-[12px]">
            Join as an Outlet
            <ArrowRight className="size-3.5 shrink-0" strokeWidth={2.75} />
          </span>
        </div>
      </a>
    </section>
  )
}

const PAYMENT_METHODS = [
  {
    label: 'UPI',
    sub: 'GPay · PhonePe · Paytm',
    icon: Smartphone,
  },
  {
    label: 'Cards',
    sub: 'Visa · Mastercard · RuPay',
    icon: CreditCard,
  },
  {
    label: 'Net banking',
    sub: 'All major banks',
    icon: Building2,
  },
  {
    label: 'Wallets',
    sub: 'Popular wallets',
    icon: Wallet,
  },
] as const

/** Below Join as outlet — platform accepts all payment types */
export function PaymentsAcceptedSection() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.pay-head > *', {
          y: 16,
          stagger: 0.05,
          duration: 0.45,
          start: 'top 88%',
        })
        revealOnScroll(root.current, '.pay-chip', {
          y: 22,
          stagger: 0.07,
          duration: 0.5,
          scale: 0.96,
          delay: 0.04,
          start: 'top 86%',
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.pay-head > *, .pay-chip', {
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
      id="payments-accepted"
      ref={root}
      className="relative overflow-hidden bg-[#0b0e14] px-3 pb-10 pt-2 text-white sm:px-5 sm:pb-12 sm:pt-3"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(ellipse_at_50%_0%,rgba(255,45,111,.12),transparent_60%)]"
      />
      <div className="relative mx-auto w-full max-w-xl md:max-w-5xl lg:max-w-6xl">
        <div className="pay-head overflow-hidden rounded-[1.2rem] border border-white/10 bg-[#12161e] px-4 py-5 sm:rounded-[1.35rem] sm:px-6 sm:py-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#ff2d6f]">
            Secure checkout
          </p>
          <h2 className="mt-1.5 font-display text-[1.25rem] font-extrabold tracking-tight sm:text-[1.5rem]">
            All payment methods accepted
          </h2>
          <p className="mt-1.5 max-w-xl text-[12px] leading-snug text-white/60 sm:text-[13px]">
            Lo-ji membership payments work with every major option in India —
            pick what suits you at checkout.
          </p>

          <ul className="mt-5 grid grid-cols-2 gap-2 sm:mt-6 sm:grid-cols-4 sm:gap-2.5">
            {PAYMENT_METHODS.map((m) => {
              const Icon = m.icon
              return (
                <li
                  key={m.label}
                  className="pay-chip flex flex-col items-start gap-2 rounded-[1rem] bg-[#0b0e14] px-3 py-3 ring-1 ring-white/8 transition hover:ring-[#ff2d6f]/35 sm:px-3.5 sm:py-3.5"
                >
                  <span className="grid size-9 place-items-center rounded-xl bg-[#ff2d6f]/15 text-[#ff2d6f]">
                    <Icon className="size-4" strokeWidth={1.75} />
                  </span>
                  <div>
                    <p className="text-[13px] font-bold text-white sm:text-sm">
                      {m.label}
                    </p>
                    <p className="mt-0.5 text-[10px] leading-snug text-white/45 sm:text-[11px]">
                      {m.sub}
                    </p>
                  </div>
                </li>
              )
            })}
          </ul>

          <p className="mt-4 flex items-center gap-1.5 text-[11px] font-semibold text-white/50 sm:mt-5 sm:text-[12px]">
            <Check className="size-3.5 shrink-0 text-[#ff2d6f]" strokeWidth={2.5} />
            Powered by secure payment gateway · encrypted & trusted
          </p>
        </div>
      </div>
    </section>
  )
}

const OUTLET_JOIN_STEPS = [
  { n: 1, label: 'Submit\nDetails', icon: FileText },
  { n: 2, label: 'Choose Your\nOffer', icon: Tag },
  { n: 3, label: 'We Create\nYour Offer', icon: QrCode },
  { n: 4, label: 'Get New\nCustomers', icon: Users },
] as const

/** How Outlet Joining Works — 4 step cards + stagger animation */
export function OutletJoiningWorksSection() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.ojw-head > *', {
          y: 18,
          stagger: 0.06,
          duration: 0.45,
          start: 'top 85%',
        })
        revealOnScroll(root.current, '.ojw-card', {
          y: 36,
          stagger: 0.1,
          duration: 0.55,
          scale: 0.94,
          delay: 0.06,
          start: 'top 84%',
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.ojw-head > *, .ojw-card', {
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
      id="outlet-joining-works"
      ref={root}
      className="relative overflow-hidden bg-[#0b0e14] px-3 pb-12 pt-4 text-white sm:px-5 sm:pb-16 sm:pt-6"
    >
      <div className="relative mx-auto w-full max-w-xl md:max-w-5xl lg:max-w-6xl">
        <div className="ojw-head">
          <h2 className="font-display text-[1.35rem] font-bold tracking-tight sm:text-[1.55rem]">
            How Outlet Joining Works?
          </h2>
          <p className="mt-1 text-[13px] font-medium text-white/65 sm:text-sm">
            Get listed in just a few steps
          </p>
        </div>

        <ol className="mt-6 grid grid-cols-2 gap-2 sm:mt-8 sm:grid-cols-4 sm:gap-2.5">
          {OUTLET_JOIN_STEPS.map((step) => {
            const Icon = step.icon
            return (
              <li
                key={step.n}
                className="ojw-card group flex min-h-[8.5rem] flex-col items-center justify-center rounded-[1.1rem] bg-[#151a24] px-2.5 py-4 text-center transition duration-300 hover:-translate-y-1 hover:bg-[#1a2030] hover:shadow-[0_12px_28px_rgba(0,0,0,.35)] sm:min-h-[10rem] sm:rounded-[1.25rem] sm:px-2 sm:py-5"
              >
                <Icon
                  className="size-7 text-white transition duration-300 group-hover:scale-110 sm:size-8"
                  strokeWidth={1.6}
                />
                <span className="mt-3 font-display text-[1.5rem] font-extrabold leading-none text-white sm:mt-4 sm:text-[1.75rem]">
                  {step.n}
                </span>
                <p className="mt-2 whitespace-pre-line text-[11px] font-semibold leading-snug text-white sm:mt-2.5 sm:text-[12px]">
                  {step.label}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
