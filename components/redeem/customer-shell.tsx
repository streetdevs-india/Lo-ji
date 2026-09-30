'use client'

import type { ReactNode } from 'react'
import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { CustomerNav, SiteFooter } from '@/components/redeem/chrome'

gsap.registerPlugin(useGSAP)

/** Light customer layout — tight like home (mobile-first). */
export function CustomerPageShell({
  eyebrow,
  title,
  subtitle,
  actions,
  children,
  onLogin,
  onSignup,
  wide = false,
}: {
  eyebrow: string
  title: ReactNode
  subtitle?: string
  actions?: ReactNode
  children: ReactNode
  onLogin?: () => void
  onSignup?: () => void
  wide?: boolean
}) {
  const hero = useRef<HTMLElement>(null)

  useGSAP(
    () => {
      gsap.from('.cps-line', {
        y: 12,
        opacity: 0,
        duration: 0.4,
        ease: 'power3.out',
        clearProps: 'transform',
      })
      gsap.from('.cps-title', {
        y: 16,
        opacity: 0,
        duration: 0.5,
        delay: 0.05,
        ease: 'power3.out',
        clearProps: 'transform',
      })
      gsap.from('.cps-sub', {
        y: 10,
        opacity: 0,
        duration: 0.4,
        delay: 0.1,
        ease: 'power3.out',
        clearProps: 'transform',
      })
    },
    { scope: hero },
  )

  const width = wide
    ? 'max-w-xl md:max-w-5xl lg:max-w-6xl'
    : 'max-w-xl md:max-w-4xl lg:max-w-5xl'

  return (
    <>
      <CustomerNav onLogin={onLogin} onSignup={onSignup} />
      <main className="min-h-screen bg-[#f7f8fa] pb-[calc(8rem+env(safe-area-inset-bottom))] md:pb-0">
        <section
          ref={hero}
          className="relative overflow-hidden border-b border-slate-200/80 bg-white pt-14"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-24 -top-20 size-72 rounded-full bg-[var(--redeem-red)]/[0.06] blur-3xl"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute -left-16 bottom-0 size-56 rounded-full bg-[var(--redeem-red)]/[0.04] blur-3xl"
          />

          <div className={`relative mx-auto w-full px-3.5 pb-5 pt-5 sm:px-5 sm:pb-8 sm:pt-8 ${width}`}>
            <p className="cps-line flex items-center gap-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)] sm:text-[11px] sm:tracking-[0.24em]">
              <span className="h-px w-5 bg-[var(--redeem-red)] sm:w-7" />
              {eyebrow}
            </p>
            <h1 className="cps-title mt-2 font-display text-[1.55rem] font-extrabold leading-[1.15] tracking-tight text-slate-950 sm:mt-3 sm:text-3xl">
              {title}
            </h1>
            {subtitle ? (
              <p className="cps-sub mt-1.5 max-w-xl text-[13px] leading-relaxed text-slate-500 sm:mt-2.5 sm:text-sm sm:leading-6">
                {subtitle}
              </p>
            ) : null}
            {actions ? (
              <div className="mt-4 flex flex-wrap gap-2 sm:mt-5 sm:gap-3">{actions}</div>
            ) : null}
          </div>
        </section>

        <div className={`relative mx-auto w-full px-3.5 py-4 sm:px-5 sm:py-7 ${width}`}>
          {children}
        </div>
      </main>
      <SiteFooter />
    </>
  )
}

export function SurfaceCard({
  children,
  className = '',
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,.04)] sm:rounded-2xl sm:p-5 ${className}`}
    >
      {children}
    </div>
  )
}
