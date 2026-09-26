'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import {
  ArrowRight,
  Bell,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react'
import { HERO_POSTER, SAMPLE_COUPONS } from '@/lib/redeem'
import { Logo } from '@/components/redeem/chrome'

gsap.registerPlugin(useGSAP)

/** Original-style Lo-ji hero — search CTA + phone mockup + floating brand cards. */
export function HeroClassic({
  onClaim,
  onSignup,
}: {
  onClaim: () => void
  onSignup: () => void
}) {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const selectors =
          '.h-line, .h-title, .h-sub, .h-search, .h-trust, .h-phone, .h-float'
        gsap.set(selectors, { opacity: 0, y: 0, x: 0, scale: 1, rotate: 0 })

        const tl = gsap.timeline({
          defaults: { ease: 'power3.out' },
          onComplete: () => {
            gsap.set(selectors, { clearProps: 'transform,opacity,scale,rotate' })
            gsap.set(selectors, { opacity: 1 })
            // Soft floating presence after entrance
            gsap.to('.h-float', {
              y: '+=8',
              duration: 2.6,
              ease: 'sine.inOut',
              yoyo: true,
              repeat: -1,
              stagger: 0.35,
            })
            gsap.to('.h-phone > div:first-child', {
              y: '+=6',
              duration: 3.2,
              ease: 'sine.inOut',
              yoyo: true,
              repeat: -1,
            })
          },
        })

        tl.fromTo(
          '.h-line',
          { y: 28, opacity: 0 },
          { y: 0, opacity: 1, duration: 0.6 },
        )
          .fromTo(
            '.h-title',
            { y: 48, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.85 },
            '-=0.3',
          )
          .fromTo(
            '.h-sub',
            { y: 24, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.55 },
            '-=0.45',
          )
          .fromTo(
            '.h-search',
            { y: 22, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.55 },
            '-=0.3',
          )
          .fromTo(
            '.h-trust',
            { y: 18, opacity: 0 },
            { y: 0, opacity: 1, stagger: 0.09, duration: 0.5 },
            '-=0.25',
          )
          .fromTo(
            '.h-phone',
            { x: 56, opacity: 0, rotate: 3 },
            { x: 0, opacity: 1, rotate: 0, duration: 0.95, ease: 'power3.out' },
            '-=0.6',
          )
          .fromTo(
            '.h-float',
            { y: 32, opacity: 0, scale: 0.88 },
            {
              y: 0,
              opacity: 1,
              scale: 1,
              stagger: 0.12,
              duration: 0.65,
              ease: 'back.out(1.5)',
            },
            '-=0.5',
          )
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set(
          '.h-line, .h-title, .h-sub, .h-search, .h-trust, .h-phone, .h-float',
          { clearProps: 'all', opacity: 1 },
        )
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section
      ref={root}
      className="relative min-h-[760px] overflow-hidden bg-[#080b0d] pt-14 text-white"
    >
      <img
        src={HERO_POSTER}
        alt=""
        data-cover
        className="pointer-events-none absolute inset-0 h-full w-full scale-105 object-cover object-center opacity-45"
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_40%,rgba(180,40,40,.22),transparent_42%),linear-gradient(100deg,#050708_0%,rgba(5,7,8,.88)_38%,rgba(5,7,8,.28)_70%,rgba(5,7,8,.62)_100%)]" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_80%,rgba(255,48,56,.08),transparent_40%)]" />

      <div className="relative mx-auto grid min-h-[680px] max-w-7xl items-center gap-8 px-5 py-12 lg:grid-cols-[1.05fr_.95fr] lg:gap-6 lg:px-10">
        {/* Left copy */}
        <div className="max-w-xl min-w-0">
          <p className="h-line mb-5 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
            <span className="h-px w-7 shrink-0 bg-[var(--redeem-red)]" />
            Exclusive deals · verified offers
          </p>

          <h1 className="h-title font-display text-[2.75rem] font-extrabold leading-[1.05] tracking-[-0.03em] sm:text-5xl lg:text-[3.4rem]">
            Discover better deals.
            <br />
            <span className="text-[var(--redeem-red)]">Save more</span> every day.
          </h1>

          <p className="h-sub mt-5 max-w-lg text-[15px] font-medium leading-7 text-zinc-300 sm:text-base sm:leading-8">
            Unlock exclusive coupons, special offers and rewards from your
            favourite brands and local outlets — all in one place.
          </p>

          <div className="h-search mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onClaim}
              className="inline-flex h-12 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-6 text-sm font-bold text-white shadow-[0_12px_32px_rgba(255,48,56,.35)] transition hover:bg-[#df2028]"
            >
              Claim free coupon
              <ArrowRight className="size-4" />
            </button>
            <a
              href="#outlets"
              className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 text-sm font-bold text-white backdrop-blur-sm transition hover:bg-white/10"
            >
              Outlets near you
            </a>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-x-4 gap-y-5 border-t border-white/10 pt-7 sm:grid-cols-4">
            <Trust icon={Sparkles} label="1000+ Trusted Brands" />
            <Trust icon={ShieldCheck} label="Verified Coupons" />
            <Trust icon={Zap} label="Instant Access" />
            <Trust icon={Lock} label="Safe & Secure Transactions" />
          </div>
        </div>

        {/* Right phone + floats */}
        <div className="h-phone relative mx-auto hidden h-[580px] w-full max-w-[440px] lg:block">
          <div className="absolute right-6 top-1/2 w-[280px] -translate-y-1/2 rotate-[6deg] overflow-hidden rounded-[36px] border-[7px] border-[#1a1f26] bg-white shadow-[0_30px_80px_rgba(0,0,0,.55)]">
            <div className="bg-[#0f141a] p-3.5 text-white">
              <div className="flex items-center justify-between">
                <Logo compact />
                <Bell className="size-3.5 text-slate-300" />
              </div>
              <div className="mt-3 flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-[9px] text-slate-300">
                <Search className="size-3" /> Search for brands, deals...
              </div>
              <div className="mt-3 rounded-xl bg-gradient-to-r from-[#2a1113] to-[#7a1f28] p-3.5">
                <p className="text-[8px] font-bold uppercase tracking-wider text-[var(--redeem-red-soft)]">
                  Featured deal
                </p>
                <p className="mt-1 text-base font-black leading-tight">Flat 50% OFF</p>
                <p className="text-[9px] text-slate-300">On Food & Dining</p>
                <button
                  type="button"
                  onClick={onClaim}
                  className="mt-2.5 rounded-md bg-[var(--redeem-red)] px-2.5 py-1 text-[8px] font-bold"
                >
                  Get Coupon
                </button>
              </div>
              <div className="mt-3 flex justify-between px-1 text-center text-[8px] text-slate-300">
                {['Food', 'Fashion', 'Beauty', 'Travel', 'More'].map((c) => (
                  <div key={c} className="flex flex-col items-center gap-1">
                    <span className="grid size-7 place-items-center rounded-full bg-white/10 text-[10px]">
                      ·
                    </span>
                    {c}
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-white p-3.5 text-slate-900">
              <p className="text-[11px] font-bold">
                Top Deals
                <span className="float-right text-[9px] text-[var(--redeem-red)]">
                  View all
                </span>
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {SAMPLE_COUPONS.slice(0, 2).map((c) => (
                  <div key={c.brand} className="rounded-xl border border-slate-100 p-2.5">
                    <div className="text-sm font-black">{c.icon}</div>
                    <p className="mt-2 text-[9px] font-bold leading-tight">{c.title}</p>
                    <p className="mt-0.5 text-[8px] text-slate-400">{c.brand}</p>
                    <button
                      type="button"
                      onClick={onClaim}
                      className="mt-2 w-full rounded-md bg-[#991c23] py-1 text-[8px] font-bold text-white"
                    >
                      Get Coupon
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <FloatCard
            className="h-float absolute left-0 top-24"
            brand="Amazon"
            offer="Up to 60% OFF"
            tone="a"
          />
          <FloatCard
            className="h-float absolute bottom-28 left-2"
            brand="Myntra"
            offer="Flat 50% OFF"
            tone="m"
          />
          <FloatCard
            className="h-float absolute right-0 top-16"
            brand="Domino's"
            offer="Flat 70% OFF"
            tone="d"
          />
          <FloatCard
            className="h-float absolute bottom-20 right-2"
            brand="lifestyle"
            offer="Up to 60% OFF"
            tone="l"
          />
        </div>
      </div>
    </section>
  )
}

function Trust({
  icon: Icon,
  label,
}: {
  icon: typeof ShieldCheck
  label: string
}) {
  return (
    <div className="h-trust flex min-w-0 items-start gap-2.5">
      <span className="grid size-9 shrink-0 place-items-center rounded-full border border-[var(--redeem-red)]/80 text-[var(--redeem-red)]">
        <Icon className="size-3.5" />
      </span>
      <p className="pt-1 text-[11px] font-semibold leading-snug text-slate-200 sm:text-xs">
        {label}
      </p>
    </div>
  )
}

function FloatCard({
  brand,
  offer,
  tone,
  className = '',
}: {
  brand: string
  offer: string
  tone: 'a' | 'm' | 'd' | 'l'
  className?: string
}) {
  const mark =
    tone === 'a'
      ? 'a'
      : tone === 'm'
        ? 'M'
        : tone === 'd'
          ? "D'"
          : 'L'
  return (
    <div
      className={`flex items-center gap-2.5 rounded-2xl border border-white/15 bg-[#101417]/92 px-3 py-2.5 shadow-xl backdrop-blur-md ${className}`}
    >
      <span className="grid size-8 place-items-center rounded-lg bg-white text-xs font-black text-slate-900">
        {mark}
      </span>
      <div className="min-w-0">
        <p className="truncate text-xs font-bold text-white">{brand}</p>
        <p className="text-[10px] font-semibold text-[var(--redeem-red)]">{offer}</p>
      </div>
    </div>
  )
}

export function HeroVideo(props: {
  onClaim: () => void
  onSignup: () => void
}) {
  return <HeroClassic {...props} />
}
