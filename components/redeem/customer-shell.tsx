'use client'

import type { ReactNode } from 'react'
import { useRef } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'
import { CustomerNav, SiteFooter } from '@/components/redeem/chrome'

gsap.registerPlugin(useGSAP)

/** Light customer layout — polished, not dark. Matches home content sections. */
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

  return (
    <>
      <CustomerNav onLogin={onLogin} onSignup={onSignup} />
      <main className="min-h-screen bg-[#f7f8fa]">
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

          <div
            className={`relative mx-auto px-5 pb-10 pt-10 sm:pb-12 sm:pt-12 ${
              wide ? 'max-w-7xl' : 'max-w-3xl'
            }`}
          >
            <p className="cps-line flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--redeem-red)]">
              <span className="h-px w-7 bg-[var(--redeem-red)]" />
              {eyebrow}
            </p>
            <h1 className="cps-title mt-3 font-display text-4xl font-extrabold leading-[1.1] tracking-tight text-slate-950 sm:text-5xl">
              {title}
            </h1>
            {subtitle ? (
              <p className="cps-sub mt-3 max-w-xl text-base leading-7 text-slate-500">
                {subtitle}
              </p>
            ) : null}
            {actions ? (
              <div className="mt-6 flex flex-wrap gap-3">{actions}</div>
            ) : null}
          </div>
        </section>

        <div
          className={`relative mx-auto px-5 py-8 sm:py-10 ${
            wide ? 'max-w-7xl' : 'max-w-3xl'
          }`}
        >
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
      className={`rounded-3xl border border-slate-200 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,.04)] sm:p-8 ${className}`}
    >
      {children}
    </div>
  )
}
