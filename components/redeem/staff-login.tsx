'use client'

import { FormEvent, useEffect, useState } from 'react'
import { ArrowRight, Loader2, Lock, Mail } from 'lucide-react'
import { Logo } from '@/components/redeem/chrome'
import { api } from '@/lib/redeem'
import {
  FieldHint,
  firstError,
  requiredEmail,
} from '@/lib/form-validation'

const OUTLET_EMAIL_KEY = 'loji_outlet_email'
const OUTLET_PENDING_KEY = 'loji_outlet_pending'

export function StaffLogin({
  kind,
  onSuccess,
}: {
  kind: 'admin' | 'outlet'
  onSuccess: () => void
}) {
  const [email, setEmail] = useState(
    kind === 'admin' ? 'admin@redeem.app' : '',
  )
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [pendingNote, setPendingNote] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string
    password?: string
  }>({})

  useEffect(() => {
    if (kind !== 'outlet') return
    try {
      const params = new URLSearchParams(window.location.search)
      const fromQuery = params.get('email')?.trim()
      const fromStore = sessionStorage.getItem(OUTLET_EMAIL_KEY)?.trim()
      const prefill = fromQuery || fromStore
      if (prefill) setEmail(prefill)
      else setEmail('outlet@redeem.app')
      setPendingNote(sessionStorage.getItem(OUTLET_PENDING_KEY) === '1')
    } catch {
      setEmail('outlet@redeem.app')
    }
  }, [kind])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const next = {
      email: requiredEmail(email) ?? undefined,
      password: !password.trim()
        ? 'Password is required'
        : password.length < 8
          ? 'Password must be at least 8 characters'
          : undefined,
    }
    setFieldErrors(next)
    const top = firstError(next.email, next.password)
    if (top) {
      setError(top)
      return
    }

    setLoading(true)
    try {
      const path =
        kind === 'admin' ? '/admin/auth/login' : '/outlet/auth/login'
      await api(path, {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), password }),
      })
      const mePath = kind === 'admin' ? '/admin/auth/me' : '/outlet/auth/me'
      await api(mePath)
      try {
        sessionStorage.removeItem(OUTLET_PENDING_KEY)
      } catch {
        /* ignore */
      }
      onSuccess()
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Login failed — check email/password or cookie settings'
      if (
        kind === 'outlet' &&
        pendingNote &&
        /invalid|credential|password|not found|unauthorized/i.test(msg)
      ) {
        setError(
          'Login not ready yet — your outlet application is still pending admin approval. You can sign in here with this email once approved.',
        )
      } else {
        setError(msg)
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-screen place-items-center bg-[#07090c] px-5 text-white">
      <div className="w-full max-w-md">
        <div className="mb-8 flex justify-center">
          <Logo admin={kind === 'admin'} />
        </div>
        <div className="rounded-3xl border border-white/10 bg-[#0c1014] p-7 shadow-2xl">
          <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-[var(--redeem-red)]">
            {kind === 'admin' ? 'Super admin' : 'Outlet partner'}
          </p>
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight">
            {kind === 'admin' ? 'Admin login' : 'Outlet login'}
          </h1>
          <p className="mt-2 text-sm text-slate-400">
            {kind === 'admin'
              ? 'Sign in with your admin email and password.'
              : 'Sign in to scan coupons and manage your outlet.'}
          </p>

          {kind === 'outlet' && pendingNote ? (
            <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-5 text-amber-100">
              Application received. Email is pre-filled — after admin approval,
              use the same password you set on join to open your outlet dashboard.
            </p>
          ) : null}

          <form onSubmit={onSubmit} className="mt-7 space-y-4" noValidate>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Email
              </span>
              <div
                className={`mt-2 flex items-center gap-2 rounded-xl border bg-white/5 px-3 focus-within:border-[var(--redeem-red)] ${
                  fieldErrors.email ? 'border-red-400/60' : 'border-white/10'
                }`}
              >
                <Mail className="size-4 text-slate-500" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    setFieldErrors((f) => ({ ...f, email: undefined }))
                  }}
                  className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-600"
                  placeholder="you@store.com"
                  autoComplete="username"
                />
              </div>
              <FieldHint message={fieldErrors.email} />
            </label>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Password
              </span>
              <div
                className={`mt-2 flex items-center gap-2 rounded-xl border bg-white/5 px-3 focus-within:border-[var(--redeem-red)] ${
                  fieldErrors.password ? 'border-red-400/60' : 'border-white/10'
                }`}
              >
                <Lock className="size-4 text-slate-500" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setFieldErrors((f) => ({ ...f, password: undefined }))
                  }}
                  className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-600"
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
              </div>
              <FieldHint message={fieldErrors.password} />
            </label>

            {error && (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[var(--redeem-red)] text-sm font-bold disabled:opacity-60"
            >
              {loading ? <Loader2 className="size-4 animate-spin" /> : null}
              Sign in <ArrowRight className="size-4" />
            </button>
          </form>

          {kind === 'outlet' && (
            <p className="mt-5 text-center text-xs text-slate-500">
              New partner?{' '}
              <a href="/join-outlet" className="font-bold text-[var(--redeem-red)]">
                Join as outlet
              </a>
            </p>
          )}
          {kind === 'admin' && (
            <p className="mt-5 text-center text-xs text-slate-600">
              Use credentials from your server env.
            </p>
          )}
        </div>
        <p className="mt-6 text-center text-xs text-slate-600">
          <a href="/" className="hover:text-slate-400">
            ← Back to Lo-ji
          </a>
        </p>
      </div>
    </div>
  )
}
