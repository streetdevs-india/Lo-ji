'use client'

import { useEffect, useState, Suspense } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import {
  BarChart3, Bell, CircleDollarSign, Clock3,
  LayoutDashboard, Menu, MoreHorizontal, QrCode, Search, Settings,
  ShieldCheck, ShoppingBag, Ticket, Users, WalletCards, X,
} from 'lucide-react'
import { AdminWorkspace } from '@/components/redeem/admin-workspace'
import { OutletWorkspace } from '@/components/redeem/outlet-workspace'
import { OutletRequestsPanel } from '@/components/redeem/outlet-requests-panel'
import { AuthModal } from '@/components/redeem/auth-modal'
import { AlreadyClaimedModal } from '@/components/redeem/already-claimed-modal'
import { ClaimCouponPage } from '@/components/redeem/claim-page'
import { CustomerNav, Logo, SiteFooter } from '@/components/redeem/chrome'
import { HeroClassic } from '@/components/redeem/hero'
import { HowItWorksSteps } from '@/components/redeem/how-it-works'
import { MembershipPage } from '@/components/redeem/membership-page'
import { JoinOutletFormPage } from '@/components/redeem/join-outlet'
import { StaffLogin } from '@/components/redeem/staff-login'
import { ProfilePage } from '@/components/redeem/profile-page'
import {
  CustomerPageShell,
  SurfaceCard,
} from '@/components/redeem/customer-shell'
import { SurprisePage } from '@/components/redeem/surprise-page'
import { JoinOutletSection, MembershipSection, OutletJoiningWorksSection } from '@/components/redeem/sections'
import {
  CategoriesSection,
  HomeOutletsSection,
  OffersNearYouSection,
  BoringDaySection,
  TrendingOffersSection,
  VoicesSection,
} from '@/components/redeem/home-extras'
import { api } from '@/lib/redeem'

function CustomerHome() {
  const router = useRouter()
  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup')
  const [alreadyOpen, setAlreadyOpen] = useState(false)
  const [claimBusy, setClaimBusy] = useState(false)
  const [outletGate, setOutletGate] = useState<'checking' | 'ok'>('checking')

  // Outlet partners: session → /outlet dashboard; marked partner → /outlet login
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const {
          hasOutletSession,
          isOutletPartnerMarked,
        } = await import('@/lib/outlet-partner')
        if (await hasOutletSession()) {
          if (!cancelled) router.replace('/outlet/dashboard')
          return
        }
        if (isOutletPartnerMarked()) {
          if (!cancelled) router.replace('/outlet/login')
          return
        }
      } catch {
        /* stay on customer home */
      }
      if (!cancelled) setOutletGate('ok')
    })()
    return () => {
      cancelled = true
    }
  }, [router])

  const openAuth = (mode: 'signup' | 'login') => {
    setAuthMode(mode)
    setAuthOpen(true)
  }

  /** Free claim once — if already used, popup; else /claim or signup */
  const goClaim = async () => {
    if (claimBusy) return
    setClaimBusy(true)
    try {
      const me = await api('/auth/me')
      if (!me.data) {
        openAuth('signup')
        return
      }
      const history = await api<{
        items: Array<{
          status?: string
          coupon?: { isWelcomeCoupon?: boolean }
        }>
      }>('/users/me/coupons?limit=50')
      const welcome =
        history.data?.items?.find((c) => c.coupon?.isWelcomeCoupon) ?? null

      if (welcome) {
        if (welcome.status === 'ACTIVE') {
          router.push('/claim')
        } else {
          setAlreadyOpen(true)
        }
        return
      }
      router.push('/claim')
    } catch {
      openAuth('signup')
    } finally {
      setClaimBusy(false)
    }
  }

  if (outletGate === 'checking') {
    return (
      <div className="grid min-h-screen place-items-center bg-[#f5f6f8] text-sm text-slate-400">
        Loading…
      </div>
    )
  }

  return (
    <>
      <CustomerNav
        onLogin={() => openAuth('login')}
        onSignup={() => openAuth('signup')}
      />
      <main className="pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <HeroClassic
          onClaim={() => {
            void goClaim()
          }}
          onSignup={() => openAuth('signup')}
        />

        <HowItWorksSteps />
        <CategoriesSection />
        <OffersNearYouSection />
        <TrendingOffersSection />
        <MembershipSection />
        <JoinOutletSection />
        <OutletJoiningWorksSection />
        <HomeOutletsSection />
        <VoicesSection />
        <BoringDaySection />
      </main>
      <SiteFooter />

      <AuthModal
        open={authOpen}
        mode={authMode}
        onClose={() => setAuthOpen(false)}
        onContinue={() => router.push('/claim')}
      />
      <AlreadyClaimedModal
        open={alreadyOpen}
        onClose={() => setAlreadyOpen(false)}
      />
    </>
  )
}

function DashboardShell({ type = 'outlet' }: { type?: 'outlet' | 'admin' }) {
  const isAdmin = type === 'admin'
  const path = usePathname() || '/'
  const router = useRouter()
  const [authed, setAuthed] = useState<boolean | null>(null)
  const adminItems = [
    'Dashboard',
    'Users',
    'Outlets',
    'Coupons',
    'Memberships',
    'Redemptions',
    'Payments',
    'Settings',
  ]
  const outletItems = [
    'Dashboard',
    'Offers',
    'Redeem',
    "Today's Redemptions",
    'History',
    'Profile',
  ]
  const items = isAdmin ? adminItems : outletItems
  const initialAdmin =
    path === '/admin/outlet-requests' || path === '/admin/outlets'
      ? 'Outlets'
      : items[0]
  const [active, setActive] = useState(initialAdmin)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  useEffect(() => {
    if (
      isAdmin &&
      (path === '/admin/outlet-requests' || path === '/admin/outlets')
    ) {
      setActive('Outlets')
    }
  }, [isAdmin, path])

  function goTo(item: string) {
    setActive(item)
    setMobileNavOpen(false)
    if (isAdmin && item === 'Outlets') {
      router.replace('/admin/outlet-requests')
    } else if (
      isAdmin &&
      (path === '/admin/outlet-requests' || path === '/admin/outlets')
    ) {
      router.replace('/admin')
    }
  }

  async function logout() {
    const logoutPath = isAdmin ? '/admin/auth/logout' : '/outlet/auth/logout'
    await fetch(`/api/v1${logoutPath}`, {
      method: 'POST',
      credentials: 'include',
    })
    setAuthed(false)
    setMobileNavOpen(false)
  }

  useEffect(() => {
    let cancelled = false
    const mePath = isAdmin ? '/admin/auth/me' : '/outlet/auth/me'
    fetch(`/api/v1${mePath}`, { credentials: 'include' })
      .then(async (res) => {
        if (cancelled) return
        setAuthed(res.ok)
      })
      .catch(() => {
        if (!cancelled) setAuthed(false)
      })
    return () => {
      cancelled = true
    }
  }, [isAdmin])

  useEffect(() => {
    if (!authed) return
    const onUnauthorized = (event: Event) => {
      const detail = (event as CustomEvent<{ status?: number }>).detail
      if (detail?.status === 401) setAuthed(false)
    }
    window.addEventListener('loji:unauthorized', onUnauthorized)
    return () => window.removeEventListener('loji:unauthorized', onUnauthorized)
  }, [authed])

  // Outlet login route: never show dashboard chrome until authed success redirect
  if (!isAdmin && path === '/outlet/login') {
    if (authed === null) {
      return (
        <div className="grid min-h-screen place-items-center bg-[#07090c] text-slate-400">
          Checking session…
        </div>
      )
    }
    if (authed) {
      router.replace('/outlet/dashboard')
      return (
        <div className="grid min-h-screen place-items-center bg-[#07090c] text-slate-400">
          Opening dashboard…
        </div>
      )
    }
    return (
      <StaffLogin
        kind="outlet"
        onSuccess={() => {
          setAuthed(true)
          router.replace('/outlet/dashboard')
        }}
      />
    )
  }

  if (authed === null) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#07090c] text-slate-400">
        Checking session…
      </div>
    )
  }

  if (!authed) {
    if (!isAdmin) {
      router.replace('/outlet/login')
      return (
        <div className="grid min-h-screen place-items-center bg-[#07090c] text-slate-400">
          Redirecting to login…
        </div>
      )
    }
    return (
      <StaffLogin
        kind="admin"
        onSuccess={() => setAuthed(true)}
      />
    )
  }

  return (
    <div className="min-h-screen bg-[#f5f6f8] font-sans text-slate-900">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-56 flex-col overflow-y-auto bg-[#090c0f] p-4 text-white no-scrollbar lg:flex xl:w-64 xl:p-6">
        <Logo admin={isAdmin} />
        <div className="mt-8 flex flex-1 flex-col gap-0.5 xl:mt-12 xl:gap-1">
          {items.map((item, i) => (
            <button
              key={item}
              type="button"
              onClick={() => goTo(item)}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[13px] xl:gap-3 xl:rounded-xl xl:px-4 xl:py-3 xl:text-sm ${
                active === item
                  ? 'bg-[var(--redeem-red)] font-bold'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <NavIcon index={i} />
              {item}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-left text-[11px] font-bold text-slate-400 hover:text-white xl:mt-4 xl:rounded-xl xl:px-4 xl:py-2.5 xl:text-xs"
          onClick={() => void logout()}
        >
          Log out
        </button>
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 flex w-[min(16.5rem,86vw)] flex-col bg-[#090c0f] p-4 text-white shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <Logo admin={isAdmin} size="sm" />
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="grid size-9 place-items-center rounded-lg bg-white/10"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>
            <p className="mt-4 text-[9px] font-bold uppercase tracking-widest text-[var(--redeem-red)]">
              {isAdmin ? 'Master admin' : 'Outlet workspace'}
            </p>
            <nav className="mt-2 flex flex-1 flex-col gap-0.5 overflow-y-auto no-scrollbar">
              {items.map((item, i) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => goTo(item)}
                  className={`flex min-h-10 items-center gap-2.5 rounded-lg px-3 text-left text-[13px] ${
                    active === item
                      ? 'bg-[var(--redeem-red)] font-bold'
                      : 'text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <NavIcon index={i} />
                  {item}
                </button>
              ))}
            </nav>
            <button
              type="button"
              className="mt-2 min-h-10 rounded-lg border border-white/10 px-3 text-left text-[13px] font-bold text-slate-300"
              onClick={() => void logout()}
            >
              Log out
            </button>
          </div>
        </div>
      ) : null}

      <div className="lg:pl-56 xl:pl-64">
        <header className="sticky top-0 z-30 flex h-12 items-center justify-between border-b bg-white px-3 sm:h-14 sm:px-5 lg:px-8">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              className="grid size-9 shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[9px] font-bold uppercase tracking-widest text-[var(--redeem-red)] sm:text-[10px]">
                {isAdmin ? 'Master admin' : 'Outlet workspace'}
              </p>
              <h1 className="truncate font-display text-base font-black sm:text-lg">
                {active}
              </h1>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <Search className="hidden size-4 text-slate-400 sm:block" />
            <Bell className="hidden size-4 text-slate-400 sm:block" />
            <div className="grid size-8 place-items-center rounded-full bg-[var(--redeem-red)] text-[10px] font-bold text-white">
              {isAdmin ? 'SA' : 'OA'}
            </div>
          </div>
        </header>

        <main className="p-2.5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-4 lg:p-8">
          {isAdmin ? (
            <AdminWorkspace active={active} />
          ) : (
            <OutletWorkspace
              active={active}
              onNavigate={(tab) => goTo(tab)}
            />
          )}
        </main>
      </div>
    </div>
  )
}

function NavIcon({ index }: { index: number }) {
  const icons = [
    LayoutDashboard, Users, QrCode, Ticket, Clock3, ShoppingBag, Settings,
    BarChart3, WalletCards, Bell, ShieldCheck, CircleDollarSign, MoreHorizontal,
  ]
  const Icon = icons[index % icons.length]
  return <Icon className="size-4" />
}

function CustomerSubpage({ path }: { path: string }) {
  const router = useRouter()
  const [authOpen, setAuthOpen] = useState(false)
  const pages: Record<string, { title: string; description: string }> = {
    '/categories': { title: 'Explore categories', description: 'Offers curated around what you love.' },
    '/outlets': { title: 'Partner outlets', description: 'Verified outlets where you can redeem Lo-ji offers.' },
    '/how-it-works': { title: 'How Lo-ji works', description: 'Sign up, claim, show QR at the outlet.' },
    '/my-coupons': { title: 'My coupons', description: 'Active, redeemed and expired coupons.' },
    '/help': { title: 'Help & support', description: 'Accounts, coupons, redemption and membership.' },
  }
  const content = pages[path] || {
    title: 'Lo-ji',
    description: 'Verified offers from brands and local outlets.',
  }

  return (
    <>
      <CustomerPageShell
        eyebrow="Lo-ji"
        title={content.title}
        subtitle={content.description}
        onLogin={() => setAuthOpen(true)}
        onSignup={() => setAuthOpen(true)}
        wide
        actions={
          <>
            <button
              type="button"
              onClick={() => router.push('/claim')}
              className="rounded-xl bg-[var(--redeem-red)] px-5 py-3 text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.25)]"
            >
              Claim free coupon
            </button>
            <button
              type="button"
              onClick={() => router.push('/membership')}
              className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-800"
            >
              View membership
            </button>
          </>
        }
      >
        <SurfaceCard className="text-slate-500">
          More content for this section is coming soon. Explore outlets on the home
          page or claim your free coupon to get started.
        </SurfaceCard>
      </CustomerPageShell>
      <AuthModal
        open={authOpen}
        mode="signup"
        onClose={() => setAuthOpen(false)}
        onContinue={() => router.push('/claim')}
      />
    </>
  )
}

export default function HomeClient() {
  const path = usePathname() || '/'
  if (path.startsWith('/outlet')) return <DashboardShell />
  if (path.startsWith('/admin')) return <DashboardShell type="admin" />
  if (path === '/claim') return <ClaimCouponPage />
  if (path === '/join-outlet') return <JoinOutletFormPage />
  if (path === '/profile') return <ProfilePage />
  if (path === '/my-coupons') return <ProfilePage focus="coupons" />
  if (path === '/membership' || path === '/coupons') {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#f6f7f9]" />}>
        <MembershipPage />
      </Suspense>
    )
  }
  if (path === '/surprise') return <SurprisePage />
  if (path === '/') return <CustomerHome />
  return <CustomerSubpage path={path} />
}
