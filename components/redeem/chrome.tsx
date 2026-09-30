'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  Check,
  ChevronDown,
  Crown,
  Home,
  LogOut,
  MapPin,
  Menu,
  Tag,
  UserRound,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { api, BRAND } from '@/lib/redeem'
import {
  CITY_CHANGED_EVENT,
  DEFAULT_CITIES,
  getStoredCity,
  setStoredCity,
} from '@/lib/city'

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

export const BRAND_LOGO = '/brand/loji-logo.png'
export const BRAND_LOGO_NAV = '/brand/loji-logo-nav.png'

export function LogoMark({ className = 'size-9' }: { className?: string }) {
  return (
    <span
      className={`relative grid shrink-0 place-items-center overflow-hidden rounded-full ${className}`}
    >
      <img
        src="/icon.png"
        alt=""
        className="size-full object-contain"
        draggable={false}
      />
    </span>
  )
}

export function Logo({
  admin = false,
  compact = false,
  light = false,
  size = 'md',
}: {
  admin?: boolean
  compact?: boolean
  light?: boolean
  size?: 'sm' | 'md' | 'lg'
}) {
  const heights = {
    sm: 'h-9 sm:h-10',
    md: 'h-11 sm:h-12',
    lg: 'h-14 sm:h-16',
  } as const

  return (
    <Link
      href={admin ? '/admin' : '/'}
      className={`group inline-flex items-center gap-2 ${compact ? 'gap-1.5' : ''}`}
    >
      <img
        src={`${BRAND_LOGO_NAV}?v=2`}
        alt={admin ? 'Lo-ji Admin' : 'Lo-ji — Har Din Weekend'}
        className={`${heights[size]} w-auto max-w-[min(12rem,44vw)] object-contain object-left drop-shadow-[0_4px_14px_rgba(0,0,0,.35)] transition group-hover:brightness-110`}
        draggable={false}
      />
      {admin ? (
        <span
          className={`font-display text-[11px] font-bold uppercase tracking-[0.14em] ${
            light ? 'text-slate-600' : 'text-white/70'
          }`}
        >
          Admin
        </span>
      ) : null}
    </Link>
  )
}

/** Centered brand mark for mobile weekend nav */
export function WeekendBrand() {
  return (
    <Link href="/" className="inline-flex items-center justify-center">
      <img
        src={`${BRAND_LOGO_NAV}?v=2`}
        alt="Lo-ji — Har Din Weekend"
        className="h-12 w-auto max-w-[10.5rem] object-contain drop-shadow-[0_4px_12px_rgba(0,0,0,.45)]"
        draggable={false}
      />
    </Link>
  )
}

/** Working city picker — persists + syncs with outlets section */
export function CityPicker({ compact = false }: { compact?: boolean }) {
  const [city, setCity] = useState('Jaipur')
  const [open, setOpen] = useState(false)
  const [cities, setCities] = useState<string[]>([...DEFAULT_CITIES])
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setCity(getStoredCity())
    const onCity = (e: Event) => {
      const next = (e as CustomEvent<{ city: string }>).detail?.city
      if (next) setCity(next)
    }
    window.addEventListener(CITY_CHANGED_EVENT, onCity)
    return () => window.removeEventListener(CITY_CHANGED_EVENT, onCity)
  }, [])

  useEffect(() => {
    let cancelled = false
    api<{ items: { city?: string | null }[] }>('/outlets?limit=80')
      .then((res) => {
        if (cancelled) return
        const fromApi = (res.data?.items ?? [])
          .map((o) => o.city?.trim())
          .filter((c): c is string => Boolean(c))
        const merged = Array.from(
          new Set([...DEFAULT_CITIES, ...fromApi]),
        ).sort((a, b) => a.localeCompare(b))
        setCities(merged)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    if (!open) return
    function onDoc(e: MouseEvent) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  function pick(next: string) {
    setCity(next)
    setStoredCity(next)
    setOpen(false)
    // Scroll outlets into view when on home
    if (typeof window !== 'undefined' && window.location.pathname === '/') {
      const el = document.getElementById('outlets')
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex min-h-10 items-center gap-1 text-white transition hover:opacity-90 ${
          compact
            ? 'rounded-full px-2.5 py-2'
            : 'rounded-full border border-white/15 bg-white/5 px-2.5 py-1.5'
        }`}
        aria-label="Select city"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <MapPin className="size-3.5 shrink-0 text-[var(--redeem-red)]" fill="currentColor" />
        <span className={`font-semibold ${compact ? 'text-[12px]' : 'text-[13px]'}`}>
          {city}
        </span>
        <ChevronDown
          className={`size-3.5 opacity-80 transition ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open ? (
        <div
          role="listbox"
          className="no-scrollbar absolute right-0 top-[calc(100%+10px)] z-[60] max-h-56 w-[11.5rem] overflow-y-auto rounded-2xl border border-white/12 bg-[#0a0c10]/95 p-1.5 shadow-[0_20px_50px_rgba(0,0,0,.65)] backdrop-blur-xl"
        >
          <p className="px-2.5 pb-1.5 pt-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/35">
            Choose city
          </p>
          {cities.map((c) => {
            const active = c.toLowerCase() === city.toLowerCase()
            return (
              <button
                key={c}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => pick(c)}
                className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[13px] transition ${
                  active
                    ? 'bg-[var(--redeem-red)]/15 font-bold text-white'
                    : 'font-medium text-white/75 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="inline-flex items-center gap-2">
                  <MapPin
                    className={`size-3.5 shrink-0 ${
                      active ? 'text-[var(--redeem-red)]' : 'text-white/30'
                    }`}
                    fill={active ? 'currentColor' : 'none'}
                  />
                  {c}
                </span>
                {active ? (
                  <Check className="size-3.5 shrink-0 text-[#ffd24a]" strokeWidth={2.75} />
                ) : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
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
    { href: '/claim', label: 'Free coupon' },
    { href: '/join-outlet', label: 'Join as outlet' },
    { href: '/#how-it-works', label: 'How it works' },
  ]

  return (
    <>
    <header className="fixed inset-x-0 top-0 z-50 bg-gradient-to-b from-black/55 via-black/20 to-transparent px-4 sm:px-5 md:border-b md:border-white/8 md:bg-[#080b0d]/90 md:backdrop-blur-xl">
      {/* Mobile — menu | brand | city */}
      <div className="relative mx-auto flex h-14 max-w-7xl items-center justify-between md:hidden">
        <button
          type="button"
          className="grid size-10 place-items-center text-white"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? <X className="size-6" strokeWidth={2} /> : <Menu className="size-6" strokeWidth={2} />}
        </button>

        <div className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <WeekendBrand />
        </div>

        <CityPicker compact />
      </div>

      {/* Desktop */}
      <div className="mx-auto hidden h-14 max-w-7xl items-center justify-between gap-3 md:flex">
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
          <CityPicker />
          {authReady && user ? (
            <>
              <a
                href="/profile"
                className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 py-1 pl-1 pr-3 transition hover:bg-white/10"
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
                className="text-[13px] font-medium text-slate-400 transition hover:text-white"
              >
                Log out
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onLogin}
                className="text-[13px] font-medium text-slate-300 transition hover:text-white"
              >
                Log in
              </button>
              <button
                type="button"
                onClick={onSignup}
                className="rounded-full bg-gradient-to-r from-[#ff2d6f] to-[#ff1744] px-4 py-2 text-[12px] font-bold text-white transition hover:brightness-110"
              >
                Sign up free
              </button>
            </>
          )}
        </div>
      </div>
    </header>

    {/* Mobile sidebar drawer */}
    {open ? (
      <div className="fixed inset-0 z-[60] md:hidden">
        <button
          type="button"
          aria-label="Close menu"
          className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
          onClick={() => setOpen(false)}
        />
        <aside className="absolute inset-y-0 left-0 flex w-[min(17.5rem,88vw)] flex-col bg-[#090c0f] text-white shadow-2xl">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3.5">
            <Logo size="sm" />
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="grid size-9 place-items-center rounded-lg bg-white/10"
              aria-label="Close"
            >
              <X className="size-4" />
            </button>
          </div>

          <p className="px-4 pt-4 text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)]">
            Menu
          </p>

          <nav className="mt-2 flex flex-1 flex-col gap-0.5 overflow-y-auto px-2 pb-4 no-scrollbar">
            {links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="flex min-h-11 items-center rounded-xl px-3 text-[15px] font-medium text-slate-200 transition hover:bg-white/5 hover:text-white"
              >
                {l.label}
              </a>
            ))}

            <div className="my-2 border-t border-white/10" />

            {user ? (
              <>
                <a
                  href="/profile"
                  onClick={() => setOpen(false)}
                  className="inline-flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-[15px] font-bold text-white"
                >
                  <UserRound className="size-4 text-[var(--redeem-red)]" />
                  My profile
                </a>
                <a
                  href="/my-coupons"
                  onClick={() => setOpen(false)}
                  className="flex min-h-11 items-center rounded-xl px-3 text-[15px] text-slate-200"
                >
                  My coupons
                </a>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-left text-[15px] text-slate-400"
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
                  className="min-h-11 rounded-xl px-3 text-left text-[15px] text-slate-200"
                >
                  Log in
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    onSignup?.()
                  }}
                  className="min-h-11 rounded-xl px-3 text-left text-[15px] font-bold text-[var(--redeem-red)]"
                >
                  Sign up free
                </button>
              </>
            )}

            <a
              href="/outlet/login"
              onClick={() => setOpen(false)}
              className="mt-1 flex min-h-11 items-center rounded-xl bg-[var(--redeem-red)]/15 px-3 text-[15px] font-bold text-[var(--redeem-red)]"
            >
              Outlet login
            </a>
          </nav>
        </aside>
      </div>
    ) : null}

    <MobileBottomNav />
    </>
  )
}

/** Mobile sticky bottom tabs — always on inner pages; on home after hero scroll */
function MobileBottomNav() {
  const pathname = usePathname() || '/'
  const isHome = pathname === '/'
  const hideOnForm =
    pathname.startsWith('/join-outlet') ||
    pathname.startsWith('/outlet/login') ||
    pathname.startsWith('/outlet/register')
  const [visible, setVisible] = useState(!isHome && !hideOnForm)

  useEffect(() => {
    if (hideOnForm) {
      setVisible(false)
      return
    }
    if (!isHome) {
      setVisible(true)
      return
    }

    function update() {
      const y = window.scrollY
      const pastHero = y > Math.min(window.innerHeight * 0.55, 420)

      const footer = document.getElementById('stay-connected')
      let nearFooter = false
      if (footer) {
        const top = footer.getBoundingClientRect().top
        nearFooter = top < window.innerHeight - 24
      }

      setVisible(pastHero && !nearFooter)
    }

    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [pathname, isHome, hideOnForm])

  const items = [
    {
      href: '/',
      label: 'Home',
      active: pathname === '/',
      Icon: Home,
    },
    {
      href: '/surprise',
      label: 'Offers',
      active: pathname === '/surprise' || pathname.startsWith('/surprise'),
      Icon: Tag,
    },
    {
      href: '/membership',
      label: 'Membership',
      active: pathname === '/membership' || pathname === '/coupons',
      Icon: Crown,
    },
    {
      href: '/profile',
      label: 'Profile',
      active: pathname === '/profile' || pathname === '/my-coupons',
      Icon: UserRound,
    },
  ] as const

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className={`fixed inset-x-0 bottom-0 z-50 md:hidden transition-transform duration-300 ease-out ${
        visible ? 'translate-y-0' : 'pointer-events-none translate-y-full'
      }`}
    >
      <div className="border-t border-white/10 bg-black/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md">
        <div className="mx-auto grid h-[3.6rem] max-w-lg grid-cols-4">
          {items.map(({ href, label, active, Icon }) => (
            <Link
              key={href}
              href={href}
              className={`relative flex flex-col items-center justify-center gap-0.5 ${
                active ? 'text-[#ff2d6f]' : 'text-white'
              }`}
            >
              <Icon
                className="size-[1.35rem]"
                strokeWidth={active ? 2.4 : 1.8}
                fill={active && label === 'Home' ? 'currentColor' : 'none'}
              />
              <span className="text-[10px] font-bold leading-none">{label}</span>
              {active ? (
                <span
                  aria-hidden
                  className="absolute bottom-1 h-[3px] w-8 rounded-full bg-[#ff2d6f]"
                />
              ) : null}
            </Link>
          ))}
        </div>
      </div>
    </nav>
  )
}

export function SiteFooter() {
  const [email, setEmail] = useState('')
  const [subscribed, setSubscribed] = useState(false)

  function onSubscribe(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim()) return
    setSubscribed(true)
  }

  return (
    <footer id="stay-connected" className="bg-black text-white">
      <div className="mx-auto w-full max-w-xl px-6 py-14 md:max-w-4xl md:px-8 md:py-16 lg:max-w-5xl">
        {/* Stay Connected */}
        <div className="text-center">
          <h2 className="text-[1.75rem] font-bold leading-none tracking-tight sm:text-[2rem]">
            Stay Connected
          </h2>
          <p className="mt-2.5 text-[13px] leading-snug text-white/80 sm:text-[15px]">
            Get the latest offers, events and updates.
          </p>

          <form
            onSubmit={onSubscribe}
            className="mx-auto mt-6 flex h-12 w-full overflow-hidden rounded-full bg-white sm:mt-7 sm:h-[3.25rem]"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                setSubscribed(false)
              }}
              placeholder="Your email address"
              className="min-w-0 flex-1 bg-transparent px-5 text-[13px] text-slate-800 outline-none placeholder:text-slate-400 sm:text-sm"
            />
            <button
              type="submit"
              className="shrink-0 rounded-full bg-[#ff2d6f] px-5 text-[13px] font-bold text-white transition hover:bg-[#ff4580] sm:px-7 sm:text-sm"
            >
              {subscribed ? 'Done' : 'Subscribe'}
            </button>
          </form>
        </div>

        {/* Socials */}
        <div className="mt-10 flex items-center justify-center gap-8 sm:mt-12 sm:gap-10">
          <SocialLink
            href="https://instagram.com"
            label="Instagram"
            icon={<InstagramIcon />}
          />
          <SocialLink
            href="https://facebook.com"
            label="Facebook"
            icon={<FacebookIcon />}
          />
          <SocialLink
            href="https://youtube.com"
            label="YouTube"
            icon={<YoutubeIcon />}
          />
          <SocialLink
            href={`https://wa.me/${BRAND.whatsapp}`}
            label="WhatsApp"
            icon={<WhatsAppIcon />}
          />
        </div>

        {/* Nav links */}
        <nav className="mt-7 flex flex-wrap items-center justify-center gap-x-1 gap-y-2 text-[13px] font-medium text-white sm:mt-8 sm:text-[15px]">
          {[
            { href: '/how-it-works', label: 'About' },
            { href: '/join-outlet', label: 'For Outlets' },
            { href: '/help', label: 'FAQ' },
            { href: '/help', label: 'Contact' },
          ].map((l, i, arr) => (
            <span key={l.label} className="inline-flex items-center">
              <a href={l.href} className="px-2 py-1 transition hover:opacity-80 sm:px-3">
                {l.label}
              </a>
              {i < arr.length - 1 ? (
                <span className="hidden select-none text-white/50 sm:inline" aria-hidden>
                  |
                </span>
              ) : null}
            </span>
          ))}
        </nav>

        {/* Brand row — our Lo-ji logo + slogan */}
        <div className="mt-12 flex items-center justify-between gap-4 sm:mt-14">
          <Link href="/" className="relative z-10 shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={`${BRAND_LOGO}?v=4`}
              alt="Lo-ji — Har Din Weekend"
              width={160}
              height={80}
              className="h-[4.5rem] w-auto max-w-[9.5rem] object-contain object-left sm:h-[5.25rem] sm:max-w-[11rem]"
              draggable={false}
            />
          </Link>
          <p
            className="max-w-[9.5rem] text-right text-[13px] leading-[1.35] text-white sm:max-w-[13rem] sm:text-[1.05rem] sm:leading-snug"
            style={{ fontFamily: 'var(--font-script)' }}
          >
            Your Everyday Reason to Step Out. 🎉
          </p>
        </div>
      </div>
    </footer>
  )
}

function SocialLink({
  href,
  label,
  icon,
}: {
  href: string
  label: string
  icon: React.ReactNode
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={label}
      className="text-white transition hover:text-[#ff2d6f]"
    >
      {icon}
    </a>
  )
}

function InstagramIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current" strokeWidth="1.7">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 fill-current">
      <path d="M14 9h3V6h-3c-1.7 0-3 1.3-3 3v2H9v3h2v7h3v-7h2.5l.5-3H14V9c0-.6.4-1 1-1z" />
    </svg>
  )
}

function YoutubeIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 fill-current">
      <path d="M23 12.2s0-3.4-.4-5c-.2-1.1-1.1-2-2.2-2.2C18.6 4.6 12 4.6 12 4.6s-6.6 0-8.4.4C2.5 5.2 1.6 6.1 1.4 7.2.9 9 .9 12.2.9 12.2s0 3.4.4 5c.2 1.1 1.1 2 2.2 2.2 1.8.4 8.4.4 8.4.4s6.6 0 8.4-.4c1.1-.2 2-1.1 2.2-2.2.4-1.6.4-5 .4-5zM9.8 15.5v-6.6l5.7 3.3-5.7 3.3z" />
    </svg>
  )
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-6 fill-current">
      <path d="M12 2a9.9 9.9 0 0 0-8.5 14.9L2 22l5.3-1.4A9.9 9.9 0 1 0 12 2zm0 18a8.1 8.1 0 0 1-4.1-1.1l-.3-.2-3.1.8.8-3-.2-.3A8.1 8.1 0 1 1 12 20zm4.5-6.1c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1-.2.2-.6.8-.7.9-.1.2-.3.2-.5.1-.2-.1-1-.4-1.9-1.2-.7-.6-1.2-1.4-1.3-1.6-.1-.2 0-.4.1-.5l.4-.4c.1-.1.2-.3.2-.4 0-.1 0-.3-.1-.4-.1-.1-.5-1.3-.7-1.7-.2-.5-.4-.4-.5-.4h-.4c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 1.9s.8 2.2.9 2.3c.1.2 1.6 2.5 3.9 3.4.5.2 1 .4 1.3.5.6.2 1.1.2 1.5.1.5-.1 1.4-.6 1.6-1.1.2-.5.2-1 .1-1.1-.1-.1-.3-.2-.5-.3z" />
    </svg>
  )
}
