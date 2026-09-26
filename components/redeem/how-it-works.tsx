'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { QrCode, Store, UserPlus } from 'lucide-react'
import { revealOnScroll } from '@/components/redeem/motion'

gsap.registerPlugin(useGSAP, ScrollTrigger)

const STEPS = [
  {
    n: 'STEP 1',
    title: 'Sign up',
    desc: 'Create your free account with mobile OTP.',
    icon: UserPlus,
  },
  {
    n: 'STEP 2',
    title: 'Explore',
    desc: 'Browse verified brand & local outlet offers.',
    icon: Store,
  },
  {
    n: 'STEP 3',
    title: 'Save',
    desc: 'Show QR at the outlet counter and enjoy.',
    icon: QrCode,
  },
] as const

/** How it works — glow icons, dashed arcs, one-by-one scroll reveal */
export function HowItWorksSteps() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.hiw-head > *', {
          y: 28,
          stagger: 0.08,
          duration: 0.55,
          start: 'top 78%',
        })

        gsap.set('.hiw-arc', { strokeDashoffset: 140 })

        const tl = gsap.timeline({
          scrollTrigger: {
            trigger: root.current,
            start: 'top 70%',
            once: true,
          },
          defaults: { ease: 'power3.out' },
          onComplete: () => {
            gsap.set('.hiw-icon, .hiw-card', {
              clearProps: 'transform,opacity,scale',
              opacity: 1,
            })
          },
        })

        STEPS.forEach((_, i) => {
          const at = i === 0 ? 0.1 : '+=0.2'
          tl.fromTo(
            `.hiw-icon-${i}`,
            { scale: 0.35, opacity: 0 },
            {
              scale: 1,
              opacity: 1,
              duration: 0.55,
              ease: 'back.out(1.85)',
            },
            at,
          )
          tl.fromTo(
            `.hiw-card-${i}`,
            { y: 44, opacity: 0 },
            { y: 0, opacity: 1, duration: 0.6 },
            '-=0.32',
          )
          if (i < STEPS.length - 1) {
            tl.to(
              `.hiw-arc-${i}`,
              {
                strokeDashoffset: 0,
                duration: 0.5,
                ease: 'power2.inOut',
              },
              '-=0.2',
            )
          }
        })
      })

      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.hiw-head > *, .hiw-icon, .hiw-card', {
          clearProps: 'all',
          opacity: 1,
          y: 0,
          scale: 1,
        })
        gsap.set('.hiw-arc', { strokeDashoffset: 0 })
      })

      return () => mm.revert()
    },
    { scope: root },
  )

  return (
    <section
      id="how-it-works"
      ref={root}
      className="relative overflow-hidden bg-[#0b0e14] px-5 pb-16 pt-12 text-white sm:pb-20 sm:pt-14"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-0 size-72 rounded-full bg-[var(--redeem-red)]/20 blur-[100px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-24 size-[420px] -translate-x-1/2 rounded-full bg-[var(--redeem-red)]/10 blur-[120px]"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-20 bottom-10 size-80 rounded-full bg-[var(--redeem-red)]/15 blur-[100px]"
      />

      <div
        aria-hidden
        className="pointer-events-none absolute bottom-10 left-8 hidden h-28 w-32 opacity-25 sm:block"
        style={{
          backgroundImage:
            'radial-gradient(circle, rgba(148,163,184,.7) 1.2px, transparent 1.5px)',
          backgroundSize: '11px 11px',
        }}
      />

      <div className="relative mx-auto max-w-5xl">
        <div className="hiw-head text-center">
          <p className="flex items-center justify-center gap-3 text-[11px] font-bold uppercase tracking-[0.28em] text-[var(--redeem-red)]">
            <span className="h-px w-9 bg-[var(--redeem-red)]" />
            How it works
            <span className="h-px w-9 bg-[var(--redeem-red)]" />
          </p>
          <h2 className="mt-3 font-display text-[1.85rem] font-extrabold leading-[1.15] tracking-tight sm:text-4xl">
            Get deals in{' '}
            <span className="text-[var(--redeem-red)]">3 simple steps</span>
          </h2>
          <p className="mx-auto mt-2.5 max-w-md text-sm leading-6 text-slate-400">
            From signup to savings — under a minute.
          </p>
        </div>

        <div className="relative mt-16">
          <svg
            aria-hidden
            className="pointer-events-none absolute left-[8%] right-[8%] top-0 z-0 hidden h-[72px] md:block"
            viewBox="0 0 900 72"
            fill="none"
            preserveAspectRatio="none"
          >
            <path
              className="hiw-arc hiw-arc-0"
              d="M 150 36 C 220 36, 250 8, 300 8 C 350 8, 380 36, 450 36"
              stroke="var(--redeem-red)"
              strokeWidth="2"
              strokeDasharray="140"
              strokeDashoffset="140"
              strokeLinecap="round"
              opacity="0.9"
            />
            <path
              d="M 438 28 L 450 36 L 438 44"
              stroke="var(--redeem-red)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              opacity="0.9"
            />
            <path
              className="hiw-arc hiw-arc-1"
              d="M 450 36 C 520 36, 550 8, 600 8 C 650 8, 680 36, 750 36"
              stroke="var(--redeem-red)"
              strokeWidth="2"
              strokeDasharray="140"
              strokeDashoffset="140"
              strokeLinecap="round"
              opacity="0.9"
            />
            <path
              d="M 738 28 L 750 36 L 738 44"
              stroke="var(--redeem-red)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              opacity="0.9"
            />
          </svg>

          <ol className="relative z-10 grid gap-12 md:grid-cols-3 md:gap-5">
            {STEPS.map((step, i) => {
              const Icon = step.icon
              return (
                <li key={step.n} className={`hiw-card hiw-card-${i} relative pt-7`}>
                  <div className={`hiw-icon hiw-icon-${i} absolute left-1/2 top-0 z-20 -translate-x-1/2`}>
                    <span
                      aria-hidden
                      className="absolute inset-[-10px] rounded-full bg-[var(--redeem-red)]/45 blur-xl"
                    />
                    <span className="relative grid size-[58px] place-items-center rounded-full bg-[var(--redeem-red)] text-white shadow-[0_0_32px_rgba(255,48,56,.65)]">
                      <Icon className="size-6" strokeWidth={2.25} />
                    </span>
                  </div>

                  <div
                    className="relative overflow-hidden rounded-[22px] px-5 pb-7 pt-12 text-center"
                    style={{
                      background:
                        'linear-gradient(160deg, rgba(255,48,56,.14) 0%, rgba(20,24,32,.95) 28%, rgba(15,18,26,.98) 100%)',
                      boxShadow:
                        '0 0 0 1px rgba(255,48,56,.22), 0 18px 40px rgba(0,0,0,.4)',
                    }}
                  >
                    <div
                      aria-hidden
                      className="pointer-events-none absolute inset-0 rounded-[22px]"
                      style={{
                        background:
                          'linear-gradient(135deg, rgba(255,48,56,.55) 0%, transparent 28%)',
                        mask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
                        WebkitMask:
                          'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
                        WebkitMaskComposite: 'xor',
                        maskComposite: 'exclude',
                        padding: '1.5px',
                      }}
                    />

                    <span className="inline-flex rounded-full bg-[var(--redeem-red)] px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-white">
                      {step.n}
                    </span>
                    <h3 className="mt-3.5 font-display text-[1.35rem] font-extrabold tracking-tight text-white">
                      {step.title}
                    </h3>
                    <p className="mx-auto mt-2 max-w-[220px] text-sm leading-6 text-slate-400">
                      {step.desc}
                    </p>
                  </div>

                  {i < STEPS.length - 1 ? (
                    <div
                      aria-hidden
                      className="mx-auto mt-4 h-10 w-px border-l-2 border-dashed border-[var(--redeem-red)]/80 md:hidden"
                    />
                  ) : null}
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent to-white"
      />
    </section>
  )
}
