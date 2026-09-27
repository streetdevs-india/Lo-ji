'use client'

import { useRef } from 'react'
import Link from 'next/link'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { CustomerNav, SiteFooter } from '@/components/redeem/chrome'

gsap.registerPlugin(useGSAP)

export const SURPRISE_CATEGORIES = [
  {
    name: 'Coffee',
    slug: 'coffee',
    img: '/media/categories/coffee.png',
    blurb: 'Cafe deals, latte evenings aur city ke best brew spots.',
    tone: 'from-[#3d2314]/90 via-[#1a100c]/40 to-transparent',
  },
  {
    name: 'Mocktail',
    slug: 'mocktail',
    img: '/media/categories/mocktail.png',
    blurb: 'Fresh sips, neon nights — mocktail offers near you.',
    tone: 'from-[#4a1020]/90 via-[#1a0810]/40 to-transparent',
  },
  {
    name: 'Food',
    slug: 'food',
    img: '/media/categories/food.png',
    blurb: 'Burgers se biryani tak — hunger-proof savings.',
    tone: 'from-[#3a220f]/90 via-[#140e08]/40 to-transparent',
  },
  {
    name: 'Entertainment',
    slug: 'entertainment',
    img: '/media/categories/entertainment.png',
    blurb: 'Clubs, shows aur weekend energy — enjoy more, pay less.',
    tone: 'from-[#2a1450]/90 via-[#0e0818]/40 to-transparent',
  },
  {
    name: 'Salon',
    slug: 'salon',
    img: '/media/categories/salon.png',
    blurb: 'Glow-up deals at trusted salons in your city.',
    tone: 'from-[#2a1810]/90 via-[#120c08]/40 to-transparent',
  },
  {
    name: 'Hotels & Getaways',
    slug: 'hotels',
    img: '/media/categories/hotels.png',
    blurb: 'Staycations aur getaways — soft beds, sharper offers.',
    tone: 'from-[#2a2014]/90 via-[#100c08]/40 to-transparent',
  },
] as const

export function SurprisePage() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.from('.sp-head > *', {
          opacity: 0,
          y: 18,
          duration: 0.55,
          stagger: 0.08,
          ease: 'power3.out',
        })
        gsap.from('.sp-card', {
          opacity: 0,
          y: 40,
          scale: 0.96,
          duration: 0.65,
          stagger: 0.1,
          delay: 0.15,
          ease: 'power3.out',
        })
      })
      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <>
      <CustomerNav />
      <main
        ref={root}
        className="min-h-screen bg-[#07090c] pt-16 text-white"
      >
        <section className="relative overflow-hidden px-5 pb-16 pt-10 sm:px-8 sm:pt-14">
          <div
            aria-hidden
            className="pointer-events-none absolute -left-20 top-10 size-72 rounded-full bg-[#ff2d6f]/15 blur-[100px]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -right-16 top-40 size-64 rounded-full bg-[#7c3aed]/20 blur-[90px]"
          />

          <div className="relative mx-auto max-w-5xl">
            <div className="sp-head">
              <Link
                href="/#categories"
                className="inline-flex items-center gap-2 text-[13px] font-semibold text-white/60 transition hover:text-white"
              >
                <ArrowLeft className="size-4" />
                Back
              </Link>
              <h1 className="mt-5 font-display text-[1.85rem] font-extrabold tracking-tight sm:text-4xl">
                What&apos;s Your Surprise Today?{' '}
                <span aria-hidden>🎁</span>
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/65 sm:text-[15px]">
                Coffee, food, nightlife, salon aur getaways — pick a vibe and
                explore offers near you.
              </p>
            </div>

            <div className="mt-10 grid gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3">
              {SURPRISE_CATEGORIES.map((c) => (
                <a
                  key={c.slug}
                  id={c.slug}
                  href="/#outlets"
                  className="sp-card group relative aspect-[4/5] overflow-hidden rounded-[1.35rem] border border-white/10 bg-[#12151c] shadow-[0_16px_40px_rgba(0,0,0,.35)] sm:aspect-[3/4]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={`${c.img}?v=2`}
                    alt={c.name}
                    className="absolute inset-0 size-full object-cover transition duration-700 ease-out group-hover:scale-110"
                  />
                  <div
                    aria-hidden
                    className={`absolute inset-0 bg-gradient-to-t ${c.tone}`}
                  />
                  <div className="absolute inset-x-0 bottom-0 p-5">
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <h2 className="font-display text-xl font-extrabold tracking-tight text-white drop-shadow">
                          {c.name}
                        </h2>
                        <p className="mt-1.5 max-w-[14rem] text-[12px] leading-5 text-white/80">
                          {c.blurb}
                        </p>
                      </div>
                      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-slate-950 shadow-lg transition duration-300 group-hover:scale-110 group-hover:bg-[#ff2d6f] group-hover:text-white">
                        <ArrowRight className="size-4" strokeWidth={2.5} />
                      </span>
                    </div>
                  </div>
                </a>
              ))}
            </div>

            <div className="mt-12 text-center">
              <a
                href="/#outlets"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-[#ff2d6f] px-7 text-[12px] font-extrabold uppercase tracking-[0.1em] text-white shadow-[0_14px_32px_rgba(255,45,111,.4)] transition hover:brightness-110"
              >
                Explore outlets
                <ArrowRight className="size-4" />
              </a>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
