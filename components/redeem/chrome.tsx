'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, LogOut, Menu, UserRound, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { api, BRAND } from '@/lib/redeem'

export type NavUser = {
  id: string
  fullName: string | null
  mobile: string
  email?: string | null
}

export const AUTH_CHANGED_EVENT = 'loji:auth-changed'

export function notifyAuthChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_CHANGED_EVENT))
  }
}

function initials(user: NavUser) {
  const name = user.fullName?.trim()
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) {
      return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
    }
    return name.slice(0, 2).toUpperCase()
  }
  return user.mobile.slice(-2)
}

export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-xl bg-[var(--redeem-red)] shadow-[0_0_20px_rgba(255,48,56,.4)] ${className}`}
    >
      {/* Ticket-style L mark */}
      <svg viewBox="0 0 40 40" className="size-full" aria-hidden>
        <circle cx="0" cy="20" r="4.5" fill="currentColor" className="text-[#080b0d]" />
        <path
          d="M11 8.5h7.5v16.5H28.5V32H11V8.5z"
          fill="#fff"
        />
        <circle cx="33.5" cy="11" r="1.35" fill="#fff" opacity="0.92" />
        <circle cx="33.5" cy="17" r="1.35" fill="#fff" opacity="0.92" />
        <circle cx="33.5" cy="23" r="1.35" fill="#fff" opacity="0.92" />
        <circle cx="33.5" cy="29" r="1.35" fill="#fff" opacity="0.92" />
      </svg>
    </span>
  )
}

export function Logo({
  admin = false,
  compact = false,
  light = false,
}: {
  admin?: boolean
  compact?: boolean
  light?: boolean
}) {
  return (
    <Link
      href={admin ? '/admin' : '/'}
      className={`group flex items-center gap-2 font-display font-extrabold tracking-[-0.03em] ${
        light ? 'text-slate-950' : 'text-white'
      } ${compact ? 'gap-1.5' : ''}`}
    >
      <LogoMark className={compact ? 'size-6 rounded-lg' : 'size-8 rounded-lg'} />
      <span className={compact ? 'text-sm tracking-tight' : 'text-lg tracking-tight'}>
        {admin ? (
          'Lo-ji Admin'
        ) : (
          <>
            Lo
            <span className="text-[var(--redeem-red)]">-</span>
            ji
          </>
        )}
      </span>
    </Link>
  )
}

export function CustomerNav({
  onLogin,
  onSignup,
}: {
  onLogin?: () => void
  onSignup?: () => void
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [user, setUser] = useState<NavUser | null>(null)
  const [authReady, setAuthReady] = useState(false)

  async function loadUser() {
    try {
      const res = await api<NavUser>('/auth/me')
      setUser(res.data ?? null)
    } catch {
      setUser(null)
    } finally {
      setAuthReady(true)
    }
  }

  useEffect(() => {
    void loadUser()
    const onAuth = () => {
      void loadUser()
    }
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuth)
  }, [])

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' })
    } catch {
      /* ignore */
    }
    setUser(null)
    notifyAuthChanged()
    setOpen(false)
    router.push('/')
  }

  const links = [
    { href: '/', label: 'Home' },
    { href: '/membership', label: 'Membership' },
    { href: '/#outlets', label: 'Outlets' },
    { href: '/join-outlet', label: 'Join as outlet' },
    { href: '/#how-it-works', label: 'How it works' },
  ]

  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/8 bg-[#080b0d]/90 px-4 backdrop-blur-xl sm:px-5">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3">
        <Logo />
        <nav className="hidden items-center gap-6 md:flex">
          {links.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="text-[13px] font-medium text-slate-400 transition hover:text-white"
            >
              {l.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2.5 sm:gap-3">
          {authReady && user ? (
            <>
              <a
                href="/profile"
                className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-3 transition hover:bg-white/10 sm:inline-flex"
              >
                <span className="grid size-7 place-items-center rounded-full bg-[var(--redeem-red)] text-[11px] font-bold text-white">
                  {initials(user)}
                </span>
                <span className="max-w-[120px] truncate text-[13px] font-medium text-white">
                  {user.fullName?.split(' ')[0] || 'Profile'}
                </span>
              </a>
              <button
                type="button"
                onClick={() => void logout()}
                className="hidden text-[13px] font-medium text-slate-400 transition hover:text-white sm:block"
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onLogin}
                className="hidden text-[13px] font-medium text-slate-300 transition hover:text-white sm:block"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={onSignup}
                className="rounded-full bg-[var(--redeem-red)] px-4 py-2 text-[12px] font-bold text-white transition hover:bg-[#e3212a]"
              >
                Sign up free
              </button>
            </>
          )}
          <button
            type="button"
            className="text-white md:hidden"
            aria-label="Menu"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {open && (
        <div className="border-t border-white/10 bg-[#080b0d] px-4 py-3 md:hidden">
          <div className="flex flex-col gap-2.5">
            {links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="text-sm text-slate-200"
              >
                {l.label}
              </a>
            ))}
            {user ? (
              <>
                <a
                  href="/profile"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-2 text-sm font-bold text-white"
                >
                  <UserRound className="size-4 text-[var(--redeem-red)]" />
                  My profile
                </a>
                <a
                  href="/my-coupons"
                  onClick={() => setOpen(false)}
                  className="text-sm text-slate-200"
                >
                  My coupons
                </a>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-2 text-left text-sm text-slate-400"
                >
                  <LogOut className="size-4" />
                  Log out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    onLogin?.()
                  }}
                  className="text-left text-sm text-slate-200"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    onSignup?.()
                  }}
                  className="text-left text-sm font-bold text-[var(--redeem-red)]"
                >
                  Sign up free
                </button>
              </>
            )}
            <a
              href="/outlet"
              onClick={() => setOpen(false)}
              className="text-sm font-bold text-[var(--redeem-red)]"
            >
              Outlet login
            </a>
          </div>
        </div>
      )}
    </header>
  )
}

export function SiteFooter() {
  const year = new Date().getFullYear()
  return (
    <footer className="relative overflow-hidden bg-[#07090c] text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--redeem-red)]/50 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-20 size-72 rounded-full bg-[var(--redeem-red)]/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-5 pt-16 pb-10 sm:pt-20 sm:pb-12">
        {/* Top band */}
        <div className="flex flex-col gap-6 border-b border-white/10 pb-12 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-xl">
            <Logo />
            <p className="mt-5 text-base leading-7 text-slate-400 sm:text-lg sm:leading-8">
              Verified coupons and rewards from brands and local outlets —
              claim, show your QR, and save more every day.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <a
              href="/membership"
              className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] px-6 text-sm font-bold text-white transition hover:bg-[#e3212a]"
            >
              Get Lo-ji Plus
              <ArrowUpRight className="size-4" />
            </a>
            <a
              href="/join-outlet"
              className="inline-flex h-12 items-center justify-center rounded-xl border border-white/15 px-6 text-sm font-bold text-white transition hover:border-white/30 hover:bg-white/5"
            >
              Join as outlet
            </a>
          </div>
        </div>

        {/* Link columns */}
        <div className="grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-4">
          <FooterCol
            title="Product"
            links={[
              { href: '/membership', label: 'Membership plans' },
              { href: '/#how-it-works', label: 'How it works' },
              { href: '/claim', label: 'Claim free coupon' },
            ]}
          />
          <FooterCol
            title="Partners"
            links={[
              { href: '/join-outlet', label: 'Join as outlet' },
              { href: '/join-outlet', label: 'Register outlet' },
              { href: '/outlet', label: 'Outlet login' },
              { href: '/help', label: 'Partner help' },
            ]}
          />
          <FooterCol
            title="Company"
            links={[
              { href: '/help', label: 'Help centre' },
              { href: '/how-it-works', label: 'About Lo-ji' },
              { href: '/admin', label: 'Super admin' },
            ]}
          />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-500">
              Support
            </p>
            <p className="mt-5 text-sm leading-6 text-slate-400">
              WhatsApp us for onboarding, redemption help, or partner queries.
            </p>
            <a
              href={`https://wa.me/${BRAND.whatsapp}`}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex items-center gap-2 text-sm font-bold text-white transition hover:text-[var(--redeem-red)]"
            >
              +91 95997 41960
              <ArrowUpRight className="size-3.5" />
            </a>
            <p className="mt-6 text-xs leading-5 text-slate-500">
              Mon–Sat · 10:00 AM – 7:00 PM IST
            </p>
          </div>
        </div>

        {/* Bottom bar */}
        <div className="flex flex-col gap-4 border-t border-white/10 pt-8 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-500">
            © {year} Lo-ji. All rights reserved.
          </p>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-slate-500">
            <a href="/help" className="transition hover:text-slate-300">
              Privacy
            </a>
            <a href="/help" className="transition hover:text-slate-300">
              Terms
            </a>
            <span className="text-slate-600">Made for Indian outlets & shoppers</span>
          </div>
        </div>
      </div>
    </footer>
  )
}

function FooterCol({
  title,
  links,
}: {
  title: string
  links: { href: string; label: string }[]
}) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-slate-500">
        {title}
      </p>
      <ul className="mt-5 space-y-3">
        {links.map((l) => (
          <li key={l.href + l.label}>
            <a
              href={l.href}
              className="text-sm text-slate-300 transition hover:text-white"
            >
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  )
}
