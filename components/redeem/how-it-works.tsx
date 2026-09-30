'use client'

import { useRef } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { PartyPopper, QrCode, Search } from 'lucide-react'
import { revealOnScroll } from '@/components/redeem/motion'

gsap.registerPlugin(useGSAP, ScrollTrigger)

const STEPS = [
  {
    n: 1,
    title: 'Discover',
    desc: 'Find the best offers in your city',
    icon: Search,
    glow: 'bg-[#7c3aed] shadow-[0_0_28px_rgba(124,58,237,.75)]',
  },
  {
    n: 2,
    title: 'Scan',
    desc: 'Scan QR and redeem your offer',
    icon: QrCode,
    glow: 'bg-[#2563eb] shadow-[0_0_28px_rgba(37,99,235,.75)]',
  },
  {
    n: 3,
    title: 'Enjoy',
    desc: 'Enjoy the deal and share with friends',
    icon: PartyPopper,
    glow: 'bg-[#4f46e5] shadow-[0_0_28px_rgba(79,70,229,.75)]',
  },
] as const

/** How it works — 3 step cards, number inside each card */
export function HowItWorksSteps() {
  const root = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, '.hiw-head > *', {
          y: 20,
          stagger: 0.06,
          duration: 0.45,
          start: 'top 82%',
        })
        revealOnScroll(root.current, '.hiw-step', {
          y: 28,
          stagger: 0.1,
          duration: 0.5,
          start: 'top 80%',
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set('.hiw-head > *, .hiw-step', {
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
      id="how-it-works"
      ref={root}
      className="relative overflow-hidden bg-[#0b0e14] px-3 pb-14 pt-10 text-white sm:px-5 sm:pb-16 sm:pt-12"
    >
      <div className="relative mx-auto w-full max-w-xl md:max-w-5xl lg:max-w-6xl">
        <div className="hiw-head text-left">
          <h2 className="font-display text-[1.45rem] font-bold tracking-tight sm:text-[1.65rem]">
            How It Works?
          </h2>
          <p className="mt-1 text-[13px] font-medium text-white/70 sm:text-sm">
            Bas 3 simple steps
          </p>
        </div>

        <ol className="mt-7 grid grid-cols-3 gap-2 sm:mt-9 sm:gap-3 md:gap-4">
          {STEPS.map((step) => {
            const Icon = step.icon
            return (
              <li
                key={step.n}
                className="hiw-step flex flex-col items-center rounded-[1rem] bg-[#151a24] px-1.5 py-4 text-center sm:rounded-[1.25rem] sm:px-3 sm:py-6"
              >
                <span
                  className={`grid size-10 place-items-center rounded-full sm:size-12 ${step.glow}`}
                >
                  <Icon
                    className="size-4 text-white sm:size-5"
                    strokeWidth={2.15}
                  />
                </span>

                <span className="mt-2.5 grid size-5 place-items-center rounded-full bg-[#3b82f6] text-[10px] font-extrabold text-white sm:mt-3 sm:size-6 sm:text-[11px]">
                  {step.n}
                </span>

                <h3 className="mt-2 font-display text-[12px] font-bold tracking-tight text-white sm:mt-2.5 sm:text-[15px]">
                  {step.title}
                </h3>
                <p className="mt-1 max-w-[7rem] text-[9px] leading-snug text-white/65 sm:max-w-[9rem] sm:text-[12px] sm:leading-4">
                  {step.desc}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </section>
  )
}
