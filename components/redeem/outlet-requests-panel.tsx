'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Copy, Loader2, X } from 'lucide-react'
import { api } from '@/lib/redeem'

type OpeningInfo = {
  category?: string
  capacity?: string
  googleMapsUrl?: string
  coverImage?: string
  offerOn?: string[]
  schedule?: Array<{
    day: string
    open?: string
    close?: string
    closed?: boolean
  }>
  days?: string
  open?: string
  close?: string
}

type ApplicationItem = {
  id: string
  businessName?: string
  ownerName?: string
  mobile?: string
  email?: string | null
  address?: string | null
  city?: string
  state?: string | null
  pincode?: string | null
  description?: string | null
  logo?: string | null
  images?: unknown
  openingInfo?: OpeningInfo | null
  status?: string
  createdAt?: string
  category?: { name?: string; slug?: string } | null
}

type Creds = {
  outletId?: string
  email?: string
  temporaryPassword?: string | null
  note?: string
  emailed?: boolean
  emailError?: string
  businessName?: string
  ownerName?: string
  mobile?: string
  city?: string
  address?: string
  category?: string
  capacity?: string
  offerOn?: string[]
  status?: string
}

function asOpening(v: unknown): OpeningInfo {
  if (v && typeof v === 'object') return v as OpeningInfo
  return {}
}

function galleryUrls(images: unknown, cover?: string | null): string[] {
  const out: string[] = []
  if (cover) out.push(cover)
  if (Array.isArray(images)) {
    for (const item of images) {
      if (typeof item === 'string' && item.startsWith('data:')) out.push(item)
      else if (
        item &&
        typeof item === 'object' &&
        typeof (item as { dataUrl?: string }).dataUrl === 'string'
      ) {
        out.push((item as { dataUrl: string }).dataUrl)
      }
    }
  }
  return out.slice(0, 6)
}

export function OutletRequestsPanel({ onAction }: { onAction?: () => void }) {
  const [items, setItems] = useState<ApplicationItem[]>([])
  const [statusFilter, setStatusFilter] = useState('PENDING')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [detail, setDetail] = useState<ApplicationItem | null>(null)
  const [creds, setCreds] = useState<Creds | null>(null)
  const [rejectReason, setRejectReason] = useState(
    'Not a fit for Lo-ji partners',
  )
  const [copied, setCopied] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const q =
        statusFilter === 'ALL'
          ? '/admin/outlet-applications?limit=50'
          : `/admin/outlet-applications?status=${statusFilter}&limit=50`
      const res = await api<{ items?: ApplicationItem[] } | ApplicationItem[]>(
        q,
      )
      const d = res.data
      const list = Array.isArray(d)
        ? d
        : Array.isArray(d?.items)
          ? d.items
          : []
      setItems(list)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load requests')
    } finally {
      setLoading(false)
    }
  }, [statusFilter])

  useEffect(() => {
    void load()
  }, [load])

  async function approve(id: string) {
    setBusyId(id)
    setError(null)
    const app = items.find((a) => a.id === id) || detail
    try {
      const res = await api<{
        outletId?: string
        outlet?: {
          businessName?: string
          ownerName?: string
          mobile?: string
          email?: string | null
          city?: string | null
          address?: string | null
          status?: string
          codePrefix?: string | null
        }
        login?: Creds
      }>(`/admin/outlet-applications/${id}/approve`, { method: 'POST' })
      const login = res.data?.login
      const outlet = res.data?.outlet
      const oi = asOpening(app?.openingInfo)
      setCreds({
        outletId: login?.outletId || res.data?.outletId || outlet?.codePrefix || undefined,
        email: login?.email || outlet?.email || app?.email || undefined,
        temporaryPassword: login?.temporaryPassword,
        note: login?.note,
        emailed: login?.emailed,
        emailError: login?.emailError,
        businessName:
          outlet?.businessName || app?.businessName || undefined,
        ownerName: outlet?.ownerName || app?.ownerName || undefined,
        mobile: outlet?.mobile || app?.mobile || undefined,
        city: outlet?.city || app?.city || undefined,
        address: outlet?.address || app?.address || undefined,
        category: app?.category?.name || oi.category || undefined,
        capacity: oi.capacity || undefined,
        offerOn: Array.isArray(oi.offerOn) ? oi.offerOn : undefined,
        status: outlet?.status || 'ACTIVE',
      })
      setDetail(null)
      setStatusFilter('APPROVED')
      setFlash('Outlet approved — details & login credentials below.')
      window.setTimeout(() => setFlash(''), 8000)
      await load()
      onAction?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed')
    } finally {
      setBusyId(null)
    }
  }

  async function reject(id: string) {
    setBusyId(id)
    setError(null)
    try {
      await api(`/admin/outlet-applications/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({
          rejectionReason: rejectReason.trim() || 'Not a fit for Lo-ji partners',
        }),
      })
      setFlash('Application rejected.')
      window.setTimeout(() => setFlash(''), 3500)
      setDetail(null)
      await load()
      onAction?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reject failed')
    } finally {
      setBusyId(null)
    }
  }

  async function copyText(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(label)
      window.setTimeout(() => setCopied(''), 1500)
    } catch {
      /* ignore */
    }
  }

  const oi = detail ? asOpening(detail.openingInfo) : {}
  const categoryName =
    detail?.category?.name || oi.category || '—'
  const photos = detail
    ? galleryUrls(detail.images, oi.coverImage || detail.logo)
    : []

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--redeem-red)]">
            Partner onboarding
          </p>
          <h2 className="mt-1 font-display text-2xl font-black text-slate-950">
            Outlets
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Review join requests, approve partners, then manage live outlets
            below.
          </p>
        </div>
        <div className="flex gap-2">
          {['PENDING', 'APPROVED', 'REJECTED', 'ALL'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`h-9 rounded-lg px-3 text-xs font-bold ${
                statusFilter === s
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 text-slate-600'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {flash ? (
        <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {flash}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
          <Loader2 className="size-4 animate-spin" /> Loading…
        </div>
      ) : items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-500">
          No outlet requests in this filter.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <ul className="divide-y divide-slate-100">
            {items.map((app) => {
              const info = asOpening(app.openingInfo)
              return (
                <li
                  key={app.id}
                  className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-slate-950">
                      {app.businessName ?? '—'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {app.category?.name || info.category || '—'} ·{' '}
                      {app.ownerName ?? '—'} · {app.mobile || '—'}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {app.city || '—'}
                      {app.createdAt
                        ? ` · ${new Date(app.createdAt).toLocaleDateString('en-IN')}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                      app.status === 'PENDING'
                        ? 'bg-amber-50 text-amber-700'
                        : app.status === 'APPROVED'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {app.status || 'PENDING'}
                  </span>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setDetail(app)}
                      className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700"
                    >
                      View Details
                    </button>
                    {app.status === 'PENDING' ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === app.id}
                          onClick={() => void approve(app.id)}
                          className="h-9 rounded-lg bg-[var(--redeem-red)] px-3 text-xs font-bold text-white disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={busyId === app.id}
                          onClick={() => {
                            setDetail(app)
                          }}
                          className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {detail ? (
        <div
          className="fixed inset-0 z-[80] grid place-items-end bg-black/70 p-0 backdrop-blur-sm sm:place-items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setDetail(null)
          }}
        >
          <div className="max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#0c1014] text-white shadow-2xl sm:rounded-3xl">
            <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-white/10 bg-[#0c1014]/95 px-5 py-4 backdrop-blur">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--redeem-red)]">
                  Application details
                </p>
                <h3 className="mt-1 font-display text-2xl font-black tracking-tight">
                  {detail.businessName}
                </h3>
                <span
                  className={`mt-2 inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                    detail.status === 'PENDING'
                      ? 'bg-amber-500/15 text-amber-200'
                      : detail.status === 'APPROVED'
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-white/10 text-white/60'
                  }`}
                >
                  {detail.status || 'PENDING'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                className="rounded-full bg-white/10 p-2 text-white/70 hover:bg-white/15"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <section className="grid gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-2">
                <DetailCell label="Business type" value={categoryName} />
                <DetailCell label="Owner" value={detail.ownerName || '—'} />
                <DetailCell label="Mobile" value={detail.mobile || '—'} />
                <DetailCell label="Email" value={detail.email || '—'} />
                <DetailCell
                  label="Address"
                  value={detail.address || '—'}
                  wide
                />
                <DetailCell
                  label="City / Pincode"
                  value={`${detail.city || '—'}${detail.pincode ? ` · ${detail.pincode}` : ''}`}
                />
                <DetailCell
                  label="Capacity"
                  value={oi.capacity || '—'}
                />
                <DetailCell
                  label="Offers on"
                  value={
                    Array.isArray(oi.offerOn) && oi.offerOn.length
                      ? oi.offerOn.join(', ')
                      : '—'
                  }
                  wide
                />
                <DetailCell
                  label="Google Maps"
                  value={oi.googleMapsUrl || '—'}
                  link={oi.googleMapsUrl}
                  wide
                />
              </section>

              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                  Description
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-white/80">
                  {detail.description?.trim() || '—'}
                </p>
              </section>

              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                  Opening hours
                </p>
                <div className="mt-3 space-y-1.5">
                  {oi.schedule?.length ? (
                    oi.schedule.map((d) => (
                      <div
                        key={d.day}
                        className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.04] px-3 py-2 text-sm"
                      >
                        <span className="font-semibold text-white/90">
                          {d.day}
                        </span>
                        <span className="text-white/55">
                          {d.closed
                            ? 'Closed'
                            : `${d.open || '—'} – ${d.close || '—'}`}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-white/70">
                      {oi.days || '—'}
                      {oi.open ? ` · ${oi.open}–${oi.close}` : ''}
                    </p>
                  )}
                </div>
              </section>

              {(detail.logo || photos.length > 0) && (
                <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
                    Photos
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {detail.logo ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={detail.logo}
                        alt="Logo"
                        className="size-24 rounded-2xl object-cover ring-1 ring-white/10"
                      />
                    ) : null}
                    {photos.map((src, i) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={i}
                        src={src}
                        alt=""
                        className="size-24 rounded-2xl object-cover ring-1 ring-white/10"
                      />
                    ))}
                  </div>
                </section>
              )}

              {detail.status === 'PENDING' ? (
                <section className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-white/40">
                    Rejection reason
                  </label>
                  <textarea
                    rows={2}
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-white/5 px-3 py-2 text-sm text-white outline-none focus:border-[var(--redeem-red)]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === detail.id}
                      onClick={() => void approve(detail.id)}
                      className="flex h-12 flex-1 items-center justify-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white disabled:opacity-50"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      disabled={busyId === detail.id}
                      onClick={() => void reject(detail.id)}
                      className="flex h-12 flex-1 items-center justify-center rounded-xl border border-white/15 text-sm font-bold text-white/80 disabled:opacity-50"
                    >
                      Reject
                    </button>
                  </div>
                  <p className="text-[11px] text-white/40">
                    On approve, Outlet ID + password go to the outlet email from
                    this application (sent from nidhikalpana555@gmail.com).
                  </p>
                </section>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {creds ? (
        <div
          className="fixed inset-0 z-[90] grid place-items-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-[#0c1014] p-6 text-white shadow-2xl">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-emerald-500/20 text-emerald-300">
              <Check className="size-6" />
            </div>
            <h3 className="mt-4 text-center font-display text-xl font-black tracking-tight">
              Outlet approved
            </h3>
            <p className="mt-2 text-center text-sm text-white/55">
              {creds.emailed
                ? 'Login credentials were emailed to the partner. Full outlet details and ID/password are below.'
                : 'Credentials were created, but the email did not send. Copy the details below and share them with the partner.'}
            </p>

            {creds.emailed === false ? (
              <div className="mt-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-left text-xs leading-5 text-amber-100">
                <p className="font-bold text-amber-200">Email not sent</p>
                <p className="mt-1 text-amber-100/85">
                  {creds.emailError || 'BREVO_API_KEY missing or invalid in .env'}
                </p>
                <p className="mt-2 text-amber-100/70">
                  Set <code className="text-amber-50">BREVO_API_KEY</code> and{' '}
                  <code className="text-amber-50">BREVO_SENDER_EMAIL</code> in{' '}
                  <code className="text-amber-50">.env</code>, then restart the
                  server. Meanwhile copy credentials below and share manually.
                </p>
              </div>
            ) : null}

            <div className="mt-5 space-y-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 text-sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--redeem-red)]">
                Outlet details
              </p>
              <AdminInfo label="Outlet name" value={creds.businessName || '—'} />
              <AdminInfo label="Business type" value={creds.category || '—'} />
              <AdminInfo label="Owner" value={creds.ownerName || '—'} />
              <AdminInfo label="Mobile" value={creds.mobile || '—'} />
              <AdminInfo
                label="Location"
                value={[creds.address, creds.city].filter(Boolean).join(', ') || '—'}
              />
              <AdminInfo label="Capacity" value={creds.capacity || '—'} />
              <AdminInfo
                label="Offers on"
                value={
                  creds.offerOn?.length ? creds.offerOn.join(', ') : '—'
                }
              />
              <AdminInfo label="Status" value={creds.status || 'ACTIVE'} />
            </div>

            <div className="mt-4 space-y-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm">
              <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                Login credentials (shown once)
              </p>
              <CredRow
                label="Outlet ID"
                value={creds.outletId || '—'}
                onCopy={() => void copyText('id', creds.outletId || '')}
                copied={copied === 'id'}
              />
              <CredRow
                label="Login Email / ID"
                value={creds.email || '—'}
                onCopy={() => void copyText('email', creds.email || '')}
                copied={copied === 'email'}
              />
              <CredRow
                label="Password"
                value={creds.temporaryPassword || '—'}
                onCopy={() =>
                  void copyText('pass', creds.temporaryPassword || '')
                }
                copied={copied === 'pass'}
              />
            </div>

            {creds.note ? (
              <p className="mt-3 text-xs text-white/45">{creds.note}</p>
            ) : null}
            <p className="mt-2 text-xs text-white/35">
              Outlet login: <span className="font-semibold text-white/70">/outlet/login</span>
            </p>
            <button
              type="button"
              onClick={() => setCreds(null)}
              className="mt-5 flex h-11 w-full items-center justify-center rounded-xl bg-[var(--redeem-red)] text-sm font-bold text-white"
            >
              Done
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}

function AdminInfo({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3 border-b border-white/5 pb-2 last:border-0 last:pb-0">
      <p className="w-28 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-white/40">
        {label}
      </p>
      <p className="min-w-0 flex-1 break-words font-medium text-white/90">
        {value}
      </p>
    </div>
  )
}

function DetailCell({
  label,
  value,
  link,
  wide,
}: {
  label: string
  value: string
  link?: string
  wide?: boolean
}) {
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
        {label}
      </p>
      {link ? (
        <a
          href={link}
          target="_blank"
          rel="noreferrer"
          className="mt-1 block break-all text-sm font-medium text-[var(--redeem-red)] underline-offset-2 hover:underline"
        >
          {value}
        </a>
      ) : (
        <p className="mt-1 break-words text-sm font-medium text-white/90">
          {value}
        </p>
      )}
    </div>
  )
}

function Row({
  label,
  value,
  link,
}: {
  label: string
  value: string
  link?: string
}) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
        {label}
      </dt>
      <dd className="mt-0.5 break-words font-medium text-slate-900">
        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="text-[var(--redeem-red)] underline-offset-2 hover:underline"
          >
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  )
}

function CredRow({
  label,
  value,
  onCopy,
  copied,
}: {
  label: string
  value: string
  onCopy: () => void
  copied: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-wider text-white/40">
          {label}
        </p>
        <p className="truncate font-mono font-bold text-white">{value}</p>
      </div>
      <button
        type="button"
        onClick={onCopy}
        className="inline-flex h-9 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 text-[11px] font-bold text-white/80"
      >
        {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}
