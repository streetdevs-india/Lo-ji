'use client'

import { FormEvent, useEffect, useState } from 'react'
import { ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react'
import { Logo } from '@/components/redeem/chrome'
import { api } from '@/lib/redeem'
import { FieldHint, firstError } from '@/lib/form-validation'
import {
  clearOutletPending,
  getOutletPrefillEmail,
  isOutletPendingMarked,
  markOutletPartner,
} from '@/lib/outlet-partner'

export function StaffLogin({
  kind,
  onSuccess,
}: {
  kind: 'admin' | 'outlet'
  onSuccess: () => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [pendingNote, setPendingNote] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string
    password?: string
  }>({})

  useEffect(() => {
    if (kind !== 'outlet') return
    const prefill = getOutletPrefillEmail()
    if (prefill) setEmail(prefill)
    setPendingNote(isOutletPendingMarked())
  }, [kind])

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    const id = email.trim()
    const next = {
      email: !id
        ? kind === 'outlet'
          ? 'Enter Outlet ID or email'
          : 'Email is required'
        : kind === 'admin' && !id.includes('@')
          ? 'Enter a valid email address'
          : undefined,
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
      const body =
        kind === 'outlet'
          ? id.includes('@')
            ? { email: id.toLowerCase(), password }
            : { outletId: id, password }
          : { email: id.trim(), password }
      await api(path, {
        method: 'POST',
        body: JSON.stringify(body),
      })
      const mePath = kind === 'admin' ? '/admin/auth/me' : '/outlet/auth/me'
      await api(mePath)
      if (kind === 'outlet') {
        markOutletPartner(id.includes('@') ? id : undefined)
        clearOutletPending()
      }
      onSuccess()
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Login failed — check ID/email/password'
      if (
        kind === 'outlet' &&
        pendingNote &&
        /invalid|credential|password|not found|unauthorized|pending/i.test(msg)
      ) {
        setError(
          'Login not ready yet — your outlet application is still pending admin approval.',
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
              : 'Use your Outlet ID or email and the password from admin approval.'}
          </p>

          {kind === 'outlet' && pendingNote ? (
            <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-5 text-amber-100">
              Application received. After admin approval you will get Outlet ID
              and temporary password by email.
            </p>
          ) : null}

          <form onSubmit={onSubmit} className="mt-7 space-y-4" noValidate>
            <label className="block">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                {kind === 'outlet' ? 'Outlet ID / Email' : 'Email'}
              </span>
              <div
                className={`mt-2 flex items-center gap-2 rounded-xl border bg-white/5 px-3 focus-within:border-[var(--redeem-red)] ${
                  fieldErrors.email ? 'border-red-400/60' : 'border-white/10'
                }`}
              >
                <Mail className="size-4 text-slate-500" />
                <input
                  type="text"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    setFieldErrors((f) => ({ ...f, email: undefined }))
                  }}
                  className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-600"
                  placeholder={
                    kind === 'outlet' ? 'LJ-PDD001 or you@store.com' : 'Email address'
                  }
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
                <Lock className="size-4 shrink-0 text-slate-500" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value)
                    setFieldErrors((f) => ({ ...f, password: undefined }))
                  }}
                  className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-slate-600"
                  placeholder="••••••••"
                  autoComplete="current-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-white/5 hover:text-slate-200"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? (
                    <EyeOff className="size-4" />
                  ) : (
                    <Eye className="size-4" />
                  )}
                </button>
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
              Login <ArrowRight className="size-4" />
            </button>
          </form>

          {kind === 'outlet' && (
            <p className="mt-5 text-center text-xs text-slate-500">
              New partner?{' '}
              <a
                href="/join-outlet"
                className="font-bold text-[var(--redeem-red)]"
              >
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
        <p className="mt-6 text-center text-xs">
          <a
            href="/"
            className="inline-flex items-center gap-1 font-bold text-[var(--redeem-red)] transition hover:text-[#ff4580]"
          >
            ← Back to Lo-ji
          </a>
        </p>
      </div>
    </div>
  )
}
