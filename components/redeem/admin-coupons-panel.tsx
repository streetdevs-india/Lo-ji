'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react'
import { api } from '@/lib/redeem'
import { type OfferRules } from '@/lib/offer-rules'
import {
  AdminOfferForm,
  buildOfferSavePayload,
  couponRowToOfferForm,
  emptyOfferForm,
  validateOfferForm,
  welcomeOfferForm,
  type OfferFormState,
  type OutletBrief,
} from '@/components/redeem/admin-offer-form'

type Paginated<T> = { items?: T[]; total?: number }

async function fetchItems<T>(path: string): Promise<T[]> {
  const res = await api<Paginated<T> | T[]>(path)
  const d = res.data
  if (!d) return []
  if (Array.isArray(d)) return d
  if (typeof d === 'object' && 'items' in d && Array.isArray(d.items))
    return d.items
  return []
}

function fmtCouponDiscount(c: { couponType?: string; discountValue?: unknown }) {
  const v = Number(c.discountValue)
  if (!Number.isFinite(v)) return '—'
  if (c.couponType === 'PERCENTAGE') return `${v}%`
  if (c.couponType === 'FIXED_AMOUNT' || c.couponType === 'COMPLIMENTARY_VALUE')
    return `₹${v}`
  if (c.couponType === 'BOGO') return 'BOGO'
  return v ? String(v) : 'Special'
}

/** Internal sentinel: 900+ (or null) means unlimited — never show "999 coupons". */
function isUnlimitedCap(n: unknown): boolean {
  if (n == null) return true
  const v = Number(n)
  return Number.isFinite(v) && v >= 900
}

function formatInventoryLabel(c: {
  usageLimit?: number | null
  perUserLimit?: number
  offerRules?: OfferRules | null
}): string {
  const rules = (c.offerRules ?? {}) as OfferRules
  // Inventory = global stock only — do NOT fall back to per-user quota (that caused "999 coupons")
  const raw = c.usageLimit ?? rules.maxRedemptions ?? null
  if (raw == null || isUnlimitedCap(raw)) return 'Unlimited'
  return `${raw} coupons`
}

function formatPerMemberLabel(c: {
  perUserLimit?: number
  offerRules?: OfferRules | null
}): string {
  const rules = (c.offerRules ?? {}) as OfferRules
  const raw = rules.perUserQuota ?? c.perUserLimit ?? null
  if (raw == null || isUnlimitedCap(raw)) return 'Unlimited'
  return String(raw)
}

type CouponRow = {
  id: string
  title?: string
  couponCode?: string | null
  couponType?: string
  discountValue?: number | string
  membershipRequired?: boolean
  isWelcomeCoupon?: boolean
  status?: string
  shortDescription?: string | null
  validFrom?: string
  validUntil?: string
  outletId?: string | null
  perUserLimit?: number
  usageLimit?: number | null
  image?: string | null
  termsConditions?: string | null
  offerRules?: OfferRules | null
  outlet?: { id?: string; businessName?: string; city?: string | null } | null
}

export function CouponsPanel() {
  const [items, setItems] = useState<CouponRow[]>([])
  const [outlets, setOutlets] = useState<OutletBrief[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [editing, setEditing] = useState<CouponRow | null>(null)
  const [formSeed, setFormSeed] = useState<OfferFormState>(emptyOfferForm())
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [flash, setFlash] = useState('')
  const [linkWelcomeOnCreate, setLinkWelcomeOnCreate] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'welcome' | 'member'>(
    'all',
  )
  const [createdPreview, setCreatedPreview] = useState<{
    code: string
    title: string
    outlet?: string
    qty: number | null
  } | null>(null)
  const [formKey, setFormKey] = useState(0)

  const welcomeCount = items.filter((c) => c.isWelcomeCoupon).length
  const memberCount = items.filter((c) => !c.isWelcomeCoupon).length
  const visibleItems = items.filter((c) => {
    if (categoryFilter === 'welcome') return Boolean(c.isWelcomeCoupon)
    if (categoryFilter === 'member') return !c.isWelcomeCoupon
    return true
  })

  function CategoryBadge({ c }: { c: CouponRow }) {
    if (c.isWelcomeCoupon) {
      return (
        <span className="inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200/80">
          Free welcome
        </span>
      )
    }
    return (
      <span className="inline-block rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-[var(--redeem-red)] ring-1 ring-red-200/70">
        Membership
      </span>
    )
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await fetchItems<CouponRow>('/admin/coupons?limit=80'))
      try {
        setOutlets(await fetchItems<OutletBrief>('/admin/outlets?limit=100'))
      } catch {
        setOutlets([])
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load coupons')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function openCreate(prefill?: OfferFormState, linkWelcome = false) {
    setEditing(null)
    setFormSeed(prefill ?? emptyOfferForm())
    setFormKey((k) => k + 1)
    setLinkWelcomeOnCreate(linkWelcome)
    setFormError('')
    setCreatedPreview(null)
    setModal('create')
  }

  function openEdit(c: CouponRow) {
    setEditing(c)
    setFormSeed(couponRowToOfferForm(c))
    setFormKey((k) => k + 1)
    setLinkWelcomeOnCreate(false)
    setFormError('')
    setCreatedPreview(null)
    setModal('edit')
  }

  function closeModal() {
    if (saving) return
    setModal(null)
    setEditing(null)
    setFormError('')
    setLinkWelcomeOnCreate(false)
    setCreatedPreview(null)
  }

  async function persist(form: OfferFormState, status: 'DRAFT' | 'ACTIVE') {
    const err = validateOfferForm(form)
    if (err) {
      setFormError(err)
      return
    }
    const payload = buildOfferSavePayload(form, status)
    if (linkWelcomeOnCreate || form.isWelcomeCoupon) {
      payload.isWelcomeCoupon = true
      payload.membershipRequired = false
    }
    const selectedOutlet = outlets.find((o) => o.id === form.outletId)

    setSaving(true)
    setFormError('')
    try {
      if (modal === 'create') {
        const res = await api<CouponRow>('/admin/coupons', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        if (linkWelcomeOnCreate && res.data?.id) {
          try {
            await api(`/admin/coupons/${res.data.id}/welcome`, {
              method: 'POST',
            })
          } catch {
            /* backend also links when isWelcomeCoupon=true */
          }
        }
        if (status === 'ACTIVE') {
          setCreatedPreview({
            code: res.data?.couponCode ?? '—',
            title: res.data?.title ?? form.title,
            outlet: selectedOutlet?.businessName,
            qty: payload.usageLimit,
          })
        } else {
          setFlash(`Draft saved · ${res.data?.couponCode ?? ''}`)
          closeModal()
        }
        setFlash(
          status === 'ACTIVE'
            ? `Offer published · ${
                payload.usageLimit == null
                  ? 'Unlimited'
                  : `${payload.usageLimit} coupons`
              } · ${res.data?.couponCode ?? ''}`
            : `Draft saved · ${res.data?.couponCode ?? ''}`,
        )
      } else if (editing) {
        await api(`/admin/coupons/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        setFlash(status === 'ACTIVE' ? 'Offer updated & published.' : 'Draft updated.')
        closeModal()
      }
      await load()
      window.setTimeout(() => setFlash(''), 6000)
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function disable(id: string) {
    if (!window.confirm('Disable this coupon?')) return
    setBusyId(id)
    try {
      await api(`/admin/coupons/${id}`, { method: 'DELETE' })
      setFlash('Coupon disabled.')
      await load()
      window.setTimeout(() => setFlash(''), 3500)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Disable failed')
    } finally {
      setBusyId(null)
    }
  }

  async function setAsWelcome(id: string) {
    setBusyId(id)
    setError(null)
    try {
      await api(`/admin/coupons/${id}/welcome`, { method: 'POST' })
      setFlash('Linked as Free Welcome offer — customers can claim after signup.')
      await load()
      window.setTimeout(() => setFlash(''), 5000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not link welcome offer')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-8 animate-spin text-[var(--redeem-red)]" />
      </div>
    )
  }

  if (error && items.length === 0) {
    return (
      <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
        {error}
      </p>
    )
  }

  return (
    <>
      {flash ? (
        <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {flash}
        </p>
      ) : null}
      {error && items.length > 0 ? (
        <p className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-950">
            Offers / Coupons
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Create one offer type with N individual coupons — inventory,
            rules, and live customer preview.
          </p>
        </div>
        <span className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openCreate(welcomeOfferForm(), true)}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-3.5 text-xs font-bold text-white sm:h-9 sm:flex-none"
          >
            <Plus className="size-3.5" />
            Free welcome
          </button>
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700 sm:h-9 sm:flex-none"
          >
            <Plus className="size-3.5" />
            Create New Offer
          </button>
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-12 text-center text-sm text-slate-500">
          No offers yet. Create a new offer after approving a partner.
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {(
              [
                { id: 'all' as const, label: `All (${items.length})` },
                {
                  id: 'welcome' as const,
                  label: `Free welcome (${welcomeCount})`,
                },
                {
                  id: 'member' as const,
                  label: `Membership (${memberCount})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                  categoryFilter === tab.id
                    ? 'bg-slate-900 text-white'
                    : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Mobile / narrow: full-info cards */}
          <ul className="space-y-3 lg:hidden">
            {visibleItems.map((c) => {
              const inv = formatInventoryLabel(c)
              const perUser = formatPerMemberLabel(c)
              const until = c.validUntil
                ? new Date(c.validUntil).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                : '—'
              return (
                <li
                  key={c.id}
                  className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:rounded-2xl sm:p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-display text-sm font-extrabold text-slate-950 sm:text-base">
                        {c.title}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        <CategoryBadge c={c} />
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            c.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700'
                              : c.status === 'DRAFT'
                                ? 'bg-amber-50 text-amber-700'
                                : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {c.status}
                        </span>
                      </div>
                    </div>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-[#fafafb] px-3 py-2 ring-1 ring-slate-100">
                      <dt className="font-bold uppercase tracking-wider text-slate-400">
                        Outlet
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {c.outlet?.businessName ?? '—'}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#fafafb] px-3 py-2 ring-1 ring-slate-100">
                      <dt className="font-bold uppercase tracking-wider text-slate-400">
                        Type
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {c.couponType} · {fmtCouponDiscount(c)}
                      </dd>
                    </div>
                    <div className="col-span-2 rounded-xl bg-[#fafafb] px-3 py-2 ring-1 ring-slate-100">
                      <dt className="font-bold uppercase tracking-wider text-slate-400">
                        Offer code
                      </dt>
                      <dd className="mt-0.5 font-mono text-sm font-black tracking-wide text-slate-950">
                        {c.couponCode || '—'}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#fafafb] px-3 py-2 ring-1 ring-slate-100">
                      <dt className="font-bold uppercase tracking-wider text-slate-400">
                        Inventory
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {inv}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-[#fafafb] px-3 py-2 ring-1 ring-slate-100">
                      <dt className="font-bold uppercase tracking-wider text-slate-400">
                        Per member
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {perUser}
                      </dd>
                    </div>
                    <div className="col-span-2 rounded-xl bg-[#fafafb] px-3 py-2 ring-1 ring-slate-100">
                      <dt className="font-bold uppercase tracking-wider text-slate-400">
                        Valid until
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900">
                        {until}
                      </dd>
                    </div>
                    {c.shortDescription ? (
                      <div className="col-span-2 rounded-xl bg-[#fafafb] px-3 py-2 ring-1 ring-slate-100">
                        <dt className="font-bold uppercase tracking-wider text-slate-400">
                          Description
                        </dt>
                        <dd className="mt-0.5 text-slate-700">
                          {c.shortDescription}
                        </dd>
                      </div>
                    ) : null}
                  </dl>

                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="inline-flex h-10 flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 px-3 text-xs font-bold text-slate-700 sm:flex-none"
                    >
                      <Pencil className="size-3" />
                      Edit
                    </button>
                    {!c.isWelcomeCoupon ? (
                      <button
                        type="button"
                        disabled={busyId === c.id}
                        onClick={() => void setAsWelcome(c.id)}
                        className="inline-flex h-10 items-center gap-1 rounded-lg border border-emerald-200 px-3 text-xs font-bold text-emerald-700 disabled:opacity-40"
                      >
                        Set Free Welcome
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={busyId === c.id || c.status === 'DISABLED'}
                      onClick={() => disable(c.id)}
                      className="inline-flex h-10 items-center gap-1 rounded-lg border border-red-200 px-3 text-xs font-bold text-red-600 disabled:opacity-40"
                    >
                      {busyId === c.id ? (
                        <Loader2 className="size-3 animate-spin" />
                      ) : (
                        <Trash2 className="size-3" />
                      )}
                      Disable
                    </button>
                  </div>
                </li>
              )
            })}
          </ul>

          {/* Desktop: scrollable full table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white lg:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="whitespace-nowrap px-4 py-3">Title</th>
                    <th className="whitespace-nowrap px-4 py-3">Outlet / code</th>
                    <th className="whitespace-nowrap px-4 py-3">Type</th>
                    <th className="whitespace-nowrap px-4 py-3">Inventory</th>
                    <th className="whitespace-nowrap px-4 py-3">Per member</th>
                    <th className="whitespace-nowrap px-4 py-3">Valid until</th>
                    <th className="whitespace-nowrap px-4 py-3">Status</th>
                    <th className="whitespace-nowrap px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleItems.map((c) => {
                    const inv = formatInventoryLabel(c)
                    const perUser = formatPerMemberLabel(c)
                    const until = c.validUntil
                      ? new Date(c.validUntil).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })
                      : '—'
                    return (
                      <tr key={c.id} className="border-t border-slate-100">
                        <td className="max-w-[220px] px-4 py-3 font-semibold text-slate-900">
                          <span className="line-clamp-2">{c.title}</span>
                          <div className="mt-1">
                            <CategoryBadge c={c} />
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                          <p className="font-medium text-slate-800">
                            {c.outlet?.businessName ?? '—'}
                          </p>
                          <p className="font-mono font-bold text-slate-900">
                            {c.couponCode}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          {c.couponType} · {fmtCouponDiscount(c)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                          {inv}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-semibold text-slate-800">
                          {perUser}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                          {until}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${
                              c.status === 'ACTIVE'
                                ? 'bg-emerald-50 text-emerald-700'
                                : c.status === 'DRAFT'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {c.status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700"
                            >
                              <Pencil className="size-3" />
                              Edit
                            </button>
                            {!c.isWelcomeCoupon ? (
                              <button
                                type="button"
                                disabled={busyId === c.id}
                                onClick={() => void setAsWelcome(c.id)}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 px-2.5 py-1.5 text-xs font-bold text-emerald-700 disabled:opacity-40"
                              >
                                Set Free Welcome
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={
                                busyId === c.id || c.status === 'DISABLED'
                              }
                              onClick={() => disable(c.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-600 disabled:opacity-40"
                            >
                              {busyId === c.id ? (
                                <Loader2 className="size-3 animate-spin" />
                              ) : (
                                <Trash2 className="size-3" />
                              )}
                              Disable
                            </button>
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {modal ? (
        <AdminOfferForm
          key={formKey}
          mode={modal}
          outlets={outlets}
          initial={formSeed}
          saving={saving}
          formError={formError}
          createdPreview={createdPreview}
          onClose={closeModal}
          onSaveDraft={(f) => void persist(f, 'DRAFT')}
          onPublish={(f) => void persist(f, 'ACTIVE')}
          onDone={closeModal}
        />
      ) : null}
    </>
  )
}
