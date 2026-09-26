'use client'

import { useRef, type ReactNode, type RefObject } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'
import { motion } from 'motion/react'

gsap.registerPlugin(useGSAP, ScrollTrigger)

type RevealOpts = {
  y?: number
  stagger?: number
  duration?: number
  start?: string
  delay?: number
  scale?: number
  x?: number
}

/** Safe scroll fade+slide — starts hidden, always ends fully visible */
export function revealOnScroll(
  root: HTMLElement | null,
  selector: string,
  opts: RevealOpts = {},
) {
  if (!root) return
  const {
    y = 40,
    x = 0,
    stagger = 0.1,
    duration = 0.75,
    start = 'top 84%',
    delay = 0,
    scale,
  } = opts

  const items = gsap.utils.toArray<HTMLElement>(selector, root)
  if (!items.length) return

  const from: gsap.TweenVars = { opacity: 0, y, x }
  const to: gsap.TweenVars = {
    opacity: 1,
    y: 0,
    x: 0,
    duration,
    stagger,
    delay,
    ease: 'power3.out',
    overwrite: 'auto',
    immediateRender: true,
    onComplete: () => {
      // Ensure nothing stays stuck invisible after tween / Strict Mode
      gsap.set(items, { clearProps: 'transform,opacity,scale' })
      gsap.set(items, { opacity: 1 })
    },
    scrollTrigger: {
      trigger: root,
      start,
      toggleActions: 'play none none none',
      once: true,
    },
  }
  if (scale != null) {
    from.scale = scale
    to.scale = 1
  }

  gsap.fromTo(items, from, to)
}

/** Hook: reveal scoped selectors when section enters viewport */
export function useScrollReveal(
  root: RefObject<HTMLElement | null>,
  selectors: string | string[],
  opts: RevealOpts & { deps?: unknown[] } = {},
) {
  const { deps = [], ...revealOpts } = opts
  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const list = Array.isArray(selectors) ? selectors : [selectors]
        list.forEach((sel, i) => {
          revealOnScroll(root.current, sel, {
            ...revealOpts,
            delay: (revealOpts.delay ?? 0) + i * 0.06,
          })
        })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        if (!root.current) return
        const list = Array.isArray(selectors) ? selectors : [selectors]
        list.forEach((sel) => {
          gsap.set(gsap.utils.toArray(sel, root.current!), {
            clearProps: 'all',
            opacity: 1,
            y: 0,
            x: 0,
            scale: 1,
          })
        })
      })
      return () => mm.revert()
    },
    { scope: root, dependencies: deps, revertOnUpdate: deps.length > 0 },
  )
}

/** GSAP scroll reveal — fades/slides children in when section enters view */
export function GsapReveal({
  children,
  className = '',
  y = 40,
  stagger = 0.1,
  childSelector = '.reveal-item',
}: {
  children: ReactNode
  className?: string
  y?: number
  stagger?: number
  childSelector?: string
}) {
  const root = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        revealOnScroll(root.current, childSelector, { y, stagger })
      })
      mm.add('(prefers-reduced-motion: reduce)', () => {
        gsap.set(gsap.utils.toArray(childSelector, root.current!), {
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
    <div ref={root} className={className}>
      {children}
    </div>
  )
}

/** Framer Motion fade-up wrapper for headers / single blocks */
export function MotionFadeUp({
  children,
  className = '',
  delay = 0,
}: {
  children: ReactNode
  className?: string
  delay?: number
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 22 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.55, delay, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  )
}

/** Framer Motion hover lift for cards */
export function MotionCard({
  children,
  className = '',
  href,
}: {
  children: ReactNode
  className?: string
  href?: string
}) {
  const Comp = href ? motion.a : motion.div
  return (
    <Comp
      href={href}
      className={className}
      whileHover={{ y: -6, scale: 1.01 }}
      whileTap={{ scale: 0.985 }}
      transition={{ type: 'spring', stiffness: 380, damping: 26 }}
    >
      {children}
    </Comp>
  )
}
