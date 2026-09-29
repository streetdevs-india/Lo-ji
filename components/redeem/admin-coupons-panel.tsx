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
  const [createdPreview, setCreatedPreview] = useState<{
    code: string
    title: string
    outlet?: string
    qty: number
  } | null>(null)
  const [formKey, setFormKey] = useState(0)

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
            ? `Offer published · ${payload.usageLimit} coupons · ${res.data?.couponCode ?? ''}`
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

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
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
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-3.5 text-xs font-bold text-white"
          >
            <Plus className="size-3.5" />
            Free welcome
          </button>
          <button
            type="button"
            onClick={() => openCreate()}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-bold text-slate-700"
          >
            <Plus className="size-3.5" />
            Create New Offer
          </button>
        </span>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="bg-slate-50 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-4 py-3">Title</th>
              <th className="px-4 py-3">Outlet / code</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Inventory</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No offers yet. Create a new offer after approving a partner.
                </td>
              </tr>
            ) : (
              items.map((c) => {
                const rules = (c.offerRules ?? {}) as OfferRules
                const inv =
                  c.usageLimit ??
                  rules.maxRedemptions ??
                  rules.perUserQuota ??
                  c.perUserLimit ??
                  '—'
                return (
                  <tr key={c.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {c.title}
                      {c.isWelcomeCoupon ? (
                        <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                          Free welcome
                        </span>
                      ) : null}
                      {c.membershipRequired ? (
                        <span className="ml-2 rounded bg-red-50 px-1.5 py-0.5 text-[10px] font-bold text-[var(--redeem-red)]">
                          Member
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p className="font-medium text-slate-800">
                        {c.outlet?.businessName ?? '—'}
                      </p>
                      <p className="font-mono font-bold text-slate-900">
                        {c.couponCode}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      {c.couponType} · {fmtCouponDiscount(c)}
                    </td>
                    <td className="px-4 py-3 font-semibold text-slate-800">
                      {inv} coupons
                    </td>
                    <td className="px-4 py-3">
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
                          disabled={busyId === c.id || c.status === 'DISABLED'}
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
              })
            )}
          </tbody>
        </table>
      </div>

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
