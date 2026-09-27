'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { ArrowRight, ChevronDown, Gift } from 'lucide-react'

gsap.registerPlugin(useGSAP)

const HERO_WEEKEND = '/media/hero-weekend.jpg'
const HERO_HEADLINE = '/media/hero-headline.png'

/** Hero — headline graphic left-leaning like reference; compact CTAs */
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
        gsap.set('.h-line', { opacity: 0, y: 16 })
        gsap.to('.h-line', {
          opacity: 1,
          y: 0,
          duration: 0.55,
          stagger: 0.1,
          ease: 'power3.out',
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.h-line', { clearProps: 'all', opacity: 1 })
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section
      ref={root}
      className="relative flex min-h-[100svh] flex-col overflow-hidden bg-black text-white"
    >
      {/* Photo */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={HERO_WEEKEND}
        alt=""
        data-cover
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_20%] md:object-[50%_42%]"
      />

      {/* Mobile gradient — keep as-is (mockup style) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 md:hidden"
        style={{
          background:
            'linear-gradient(to top, #000000 0%, #000000 16%, rgba(0,0,0,0.95) 28%, rgba(0,0,0,0.72) 42%, rgba(0,0,0,0.35) 55%, rgba(0,0,0,0.12) 68%, transparent 82%)',
        }}
      />

      {/* Desktop only — soft bottom blur + light fade (photo stays visible, no hard cut) */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 hidden h-[38%] overflow-hidden md:block"
        style={{
          maskImage:
            'linear-gradient(to top, #000 0%, #000 40%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to top, #000 0%, #000 40%, transparent 100%)',
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={HERO_WEEKEND}
          alt=""
          className="absolute inset-x-0 bottom-0 h-[230%] w-full scale-125 object-cover object-[50%_42%]"
          style={{ filter: 'blur(24px) brightness(0.75)' }}
        />
      </div>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 hidden md:block"
        style={{
          background:
            'linear-gradient(to top, #0b0e14 0%, rgba(11,14,20,0.7) 12%, rgba(0,0,0,0.35) 28%, rgba(0,0,0,0.12) 45%, transparent 62%)',
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-[42%] md:block"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.4) 0%, rgba(0,0,0,0.15) 50%, transparent 100%)',
        }}
      />

      {/* Text block slightly left — same as reference mockup */}
      <div className="relative z-10 flex min-h-[100svh] w-full flex-col justify-end px-3 pb-8 pt-20 sm:px-5 sm:pb-12">
        <div className="mb-[min(4vh,1.5rem)] w-[min(100%,19.5rem)] max-w-[82%] self-start text-left sm:mb-6 sm:ml-[4%] sm:w-[22rem] sm:max-w-none">
          <h1 className="h-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${HERO_HEADLINE}?v=3`}
              alt="Har Din Weekend — Discover. Scan. Enjoy. Aapke city ke best food, coffee, mocktail, entertainment aur lifestyle offers — sab ek jagah."
              className="h-auto w-full select-none drop-shadow-[0_8px_20px_rgba(0,0,0,.4)]"
              draggable={false}
            />
          </h1>

          {/* Compact buttons — not oversized */}
          <div className="h-line mt-5 flex w-[92%] flex-col gap-2.5 sm:mt-6 sm:w-[88%]">
            <button
              type="button"
              onClick={onClaim}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#ff2d6f] px-4 text-[11px] font-extrabold uppercase tracking-[0.07em] text-white shadow-[0_10px_24px_rgba(255,45,111,.38)] transition hover:brightness-110 active:scale-[0.98]"
            >
              <Gift className="size-4 shrink-0" strokeWidth={2.25} />
              Get free offer
              <ArrowRight className="size-3.5 shrink-0" />
            </button>
            <button
              type="button"
              onClick={onSignup}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/80 bg-black/20 px-4 text-[11px] font-extrabold uppercase tracking-[0.07em] text-white transition hover:bg-white/10"
            >
              Explore Lo-ji
              <ArrowRight className="size-3.5 shrink-0" />
            </button>
          </div>

          <a
            href="#how-it-works"
            className="h-line mt-5 inline-flex text-white/65"
            aria-label="Scroll for more"
          >
            <ChevronDown className="size-5 animate-bounce" strokeWidth={1.75} />
          </a>
        </div>
      </div>
    </section>
  )
}
