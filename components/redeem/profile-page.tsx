'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowRight, LogOut, MapPin, Ticket, UserRound } from 'lucide-react'
import {
  AUTH_CHANGED_EVENT,
  notifyAuthChanged,
} from '@/components/redeem/chrome'
import { AuthModal } from '@/components/redeem/auth-modal'
import {
  CustomerPageShell,
  SurfaceCard,
} from '@/components/redeem/customer-shell'
import { api } from '@/lib/redeem'
import {
  FieldHint,
  firstError,
  optionalEmail,
  requiredName,
} from '@/lib/form-validation'

type Profile = {
  id: string
  fullName: string | null
  mobile: string
  email: string | null
  createdAt?: string
}

type Activity = {
  totalClaims: number
  totalRedemptions: number
  membership: {
    status: string
    plan: string
    expiryDate: string | null
    outlets?: Array<{
      id: string
      businessName: string
      city?: string | null
      state?: string | null
      address?: string | null
      logo?: string | null
      category?: { name?: string } | null
    }>
  } | null
}

type CouponItem = {
  id: string
  status: string
  uniqueCustomerCouponCode: string
  claimedAt?: string
  coupon?: { title?: string; discountValue?: number | string }
}

function initials(name: string | null, mobile: string) {
  const n = name?.trim()
  if (n) {
    const parts = n.split(/\s+/).filter(Boolean)
    if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase()
    return n.slice(0, 2).toUpperCase()
  }
  return mobile.slice(-2)
}

export function ProfilePage({ focus = 'profile' }: { focus?: 'profile' | 'coupons' }) {
  const router = useRouter()
  const [authOpen, setAuthOpen] = useState(false)
  const [loading, setLoading] = useState(true)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [activity, setActivity] = useState<Activity | null>(null)
  const [coupons, setCoupons] = useState<CouponItem[]>([])
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [saving, setSaving] = useState(false)
  const [flash, setFlash] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string
    email?: string
  }>({})

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [me, act, mine] = await Promise.all([
        api<Profile>('/users/me'),
        api<Activity>('/users/me/activity').catch(() => ({ data: null })),
        api<{ items: CouponItem[] }>('/users/me/coupons?limit=20'),
      ])
      const p = me.data ?? null
      setProfile(p)
      setFullName(p?.fullName || '')
      setEmail(p?.email || '')
      setActivity(act.data ?? null)
      setCoupons(mine.data?.items ?? [])
    } catch {
      setProfile(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
    const onAuth = () => {
      void load()
    }
    window.addEventListener(AUTH_CHANGED_EVENT, onAuth)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, onAuth)
  }, [])

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setFlash('')
    setError('')
    const next = {
      fullName: requiredName(fullName, 'Full name') ?? undefined,
      email: optionalEmail(email) ?? undefined,
    }
    setFieldErrors(next)
    const top = firstError(next.fullName, next.email)
    if (top) {
      setError(top)
      return
    }
    setSaving(true)
    try {
      const res = await api<Profile>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim() || null,
        }),
      })
      setProfile(res.data ?? profile)
      setFlash('Profile saved.')
      notifyAuthChanged()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile')
    } finally {
      setSaving(false)
    }
  }

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' })
    } catch {
      /* ignore */
    }
    notifyAuthChanged()
    router.push('/')
  }

  return (
    <>
      <CustomerPageShell
        eyebrow={focus === 'coupons' ? 'My coupons' : 'Account'}
        title={
          profile?.fullName
            ? focus === 'coupons'
              ? 'Your coupons'
              : profile.fullName.split(' ')[0]
            : focus === 'coupons'
              ? 'Your coupons'
              : 'My profile'
        }
        subtitle={
          profile
            ? 'Manage your details, coupons, and membership — all in one place.'
            : 'Sign in with OTP to open your Lo-ji profile.'
        }
        onLogin={() => setAuthOpen(true)}
        onSignup={() => setAuthOpen(true)}
        actions={
          profile ? (
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <LogOut className="size-4" />
              Log out
            </button>
          ) : undefined
        }
      >
        {loading ? (
          <SurfaceCard className="text-center text-slate-500">Loading…</SurfaceCard>
        ) : !profile ? (
          <SurfaceCard>
            <div className="flex flex-col items-start gap-5 sm:flex-row sm:items-center">
              <span className="grid size-14 place-items-center rounded-2xl bg-red-50 text-[var(--redeem-red)]">
                <UserRound className="size-7" />
              </span>
              <div>
                <p className="font-display text-2xl font-extrabold text-slate-950">
                  Login required
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  Use your mobile OTP to open your Lo-ji profile.
                </p>
                <button
                  type="button"
                  onClick={() => setAuthOpen(true)}
                  className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.28)]"
                >
                  Log in <ArrowRight className="size-4" />
                </button>
              </div>
            </div>
          </SurfaceCard>
        ) : (
          <div className="space-y-5">
            {(flash || error) && (
              <p
                className={`rounded-2xl px-4 py-3 text-sm ${
                  flash
                    ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border border-red-200 bg-red-50 text-red-700'
                }`}
              >
                {flash || error}
              </p>
            )}

            <SurfaceCard>
              <div className="flex flex-wrap items-center gap-4">
                <span className="grid size-14 place-items-center rounded-2xl bg-[var(--redeem-red)] text-lg font-bold text-white shadow-[0_10px_28px_rgba(255,48,56,.35)]">
                  {initials(profile.fullName, profile.mobile)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400">
                    Signed in as
                  </p>
                  <p className="mt-1 font-display text-2xl font-extrabold tracking-tight text-slate-950">
                    {profile.fullName || 'Customer'}
                  </p>
                  <p className="mt-0.5 text-sm text-slate-500">+91 {profile.mobile}</p>
                </div>
              </div>

              <div className="mt-7 grid gap-3 sm:grid-cols-3">
                <Stat label="Claims" value={String(activity?.totalClaims ?? coupons.length)} />
                <Stat
                  label="Redemptions"
                  value={String(activity?.totalRedemptions ?? 0)}
                />
                <Stat
                  label="Membership"
                  value={activity?.membership?.plan || 'None'}
                />
              </div>
            </SurfaceCard>

            {focus !== 'coupons' && (
              <SurfaceCard>
                <h2 className="font-display text-xl font-extrabold text-slate-950">
                  Edit details
                </h2>
                <form onSubmit={saveProfile} className="mt-5 space-y-4" noValidate>
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Full name
                    </span>
                    <input
                      value={fullName}
                      onChange={(e) => {
                        setFullName(e.target.value)
                        setFieldErrors((f) => ({ ...f, fullName: undefined }))
                      }}
                      className={`mt-1.5 w-full rounded-xl border bg-[#fafafb] px-4 py-3 text-sm text-slate-950 outline-none transition focus:border-[var(--redeem-red)] focus:bg-white ${
                        fieldErrors.fullName
                          ? 'border-red-400'
                          : 'border-slate-200'
                      }`}
                    />
                    <FieldHint message={fieldErrors.fullName} />
                  </label>
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Email
                    </span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        setFieldErrors((f) => ({ ...f, email: undefined }))
                      }}
                      placeholder="optional"
                      className={`mt-1.5 w-full rounded-xl border bg-[#fafafb] px-4 py-3 text-sm text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-[var(--redeem-red)] focus:bg-white ${
                        fieldErrors.email
                          ? 'border-red-400'
                          : 'border-slate-200'
                      }`}
                    />
                    <FieldHint message={fieldErrors.email} />
                  </label>
                  <label className="block">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      Mobile
                    </span>
                    <input
                      value={`+91 ${profile.mobile}`}
                      disabled
                      className="mt-1.5 w-full rounded-xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm text-slate-500"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-11 items-center rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white shadow-[0_10px_24px_rgba(255,48,56,.25)] disabled:opacity-60"
                  >
                    {saving ? 'Saving…' : 'Save profile'}
                  </button>
                </form>
              </SurfaceCard>
            )}

            {focus !== 'coupons' &&
              activity?.membership?.outlets &&
              activity.membership.outlets.length > 0 && (
                <SurfaceCard>
                  <h2 className="font-display text-xl font-extrabold text-slate-950">
                    Outlets you can claim at
                  </h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Included with your {activity.membership.plan} membership.
                  </p>
                  <ul className="mt-5 space-y-2.5">
                    {activity.membership.outlets.map((o) => (
                      <li
                        key={o.id}
                        className="flex items-start gap-3 rounded-2xl border border-slate-100 bg-[#fafafb] px-4 py-3.5"
                      >
                        <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)]">
                          <MapPin className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">
                            {o.businessName}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {[o.category?.name, o.city, o.state]
                              .filter(Boolean)
                              .join(' · ') || 'Partner outlet'}
                          </p>
                          {o.address ? (
                            <p className="mt-1 text-xs leading-5 text-slate-400">
                              {o.address}
                            </p>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                </SurfaceCard>
              )}

            <SurfaceCard>
              <div className="flex items-center justify-between gap-3">
                <h2 className="inline-flex items-center gap-2 font-display text-xl font-extrabold text-slate-950">
                  <Ticket className="size-5 text-[var(--redeem-red)]" />
                  My coupons
                </h2>
                <a
                  href="/claim"
                  className="text-sm font-bold text-[var(--redeem-red)] hover:underline"
                >
                  Claim free
                </a>
              </div>
              {coupons.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">
                  No coupons yet. Claim your free welcome coupon to get started.
                </p>
              ) : (
                <ul className="mt-5 space-y-3">
                  {coupons.map((c) => (
                    <li
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-[#fafafb] px-4 py-3.5"
                    >
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {c.coupon?.title || 'Coupon'}
                        </p>
                        <p className="mt-0.5 font-mono text-xs text-slate-500">
                          {c.uniqueCustomerCouponCode}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ${
                          c.status === 'ACTIVE'
                            ? 'bg-emerald-50 text-emerald-700'
                            : c.status === 'REDEEMED'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {c.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SurfaceCard>
          </div>
        )}
      </CustomerPageShell>

      <AuthModal
        open={authOpen}
        mode="login"
        onClose={() => setAuthOpen(false)}
        onAuthed={() => {
          notifyAuthChanged()
          void load()
        }}
        onContinue={() => {
          setAuthOpen(false)
          void load()
        }}
      />
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-slate-100 bg-[#fafafb] px-4 py-3.5">
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </p>
      <p className="mt-1 font-display text-lg font-extrabold text-slate-950">
        {value}
      </p>
    </div>
  )
}
