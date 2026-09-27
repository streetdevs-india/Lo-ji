'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import {
  CircleDollarSign,
  Eye,
  Loader2,
  Pencil,
  Plus,
  ShoppingBag,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { api } from '@/lib/redeem'
import {
  firstError,
  positiveNumber,
  requiredEmail,
  requiredName,
  requiredText,
} from '@/lib/form-validation'

type Paginated<T> = { items?: T[]; total?: number; page?: number }

async function fetchItems<T>(path: string): Promise<T[]> {
  const res = await api<Paginated<T> | T[]>(path)
  const d = res.data
  if (!d) return []
  if (Array.isArray(d)) return d
  if (typeof d === 'object' && 'items' in d && Array.isArray(d.items)) return d.items
  return []
}

function Stat({
  label,
  value,
  icon: Icon,
}: {
  label: string
  value: string
  icon: typeof Users
}) {
  return (
    <div className="redeem-card min-w-0 rounded-2xl border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500">{label}</p>
          <p className="mt-2 font-display text-3xl font-black tracking-tight">{value}</p>
        </div>
        <span className="grid size-10 place-items-center rounded-xl bg-red-50 text-[var(--redeem-red)]">
          <Icon className="size-5" />
        </span>
      </div>
    </div>
  )
}

function LoadingBlock() {
  return (
    <div className="flex items-center gap-2 py-16 text-slate-500">
      <Loader2 className="size-5 animate-spin text-[var(--redeem-red)]" />
      Loading…
    </div>
  )
}

function ErrorBlock({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
      {message}
    </div>
  )
}

function DataTableSection({
  title,
  columns,
  rows,
  empty,
  actions,
}: {
  title: string
  columns: string[]
  rows: React.ReactNode[][]
  empty: string
  actions?: React.ReactNode
}) {
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5">
        <h3 className="font-black">{title}</h3>
        {actions}
      </div>
      <div className="overflow-x-auto">
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">{empty}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-400">
              <tr>
                {columns.map((c) => (
                  <th key={c} className="px-5 py-4 first:pl-5">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((cells, i) => (
                <tr key={i} className="border-t">
                  {cells.map((cell, j) => (
                    <td key={j} className="px-5 py-4 first:font-bold">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  )
}

function fmtMoney(n: number) {
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`
  return `₹${n.toLocaleString('en-IN')}`
}

function FlashBanner({ message }: { message: string }) {
  if (!message) return null
  return (
    <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
      {message}
    </p>
  )
}

function isoToDateInput(iso?: string | null) {
  if (!iso) return ''
  return String(iso).slice(0, 10)
}

function dateInputToIso(value: string, endOfDay = false) {
  const time = endOfDay ? 'T23:59:59.999' : 'T00:00:00.000'
  return new Date(`${value}${time}`).toISOString()
}

function settingString(v: unknown): string {
  if (v == null) return ''
  if (typeof v === 'string') return v
  return String(v)
}

function settingBool(v: unknown, defaultVal: boolean): boolean {
  if (v === true || v === 'true') return true
  if (v === false || v === 'false') return false
  return defaultVal
}

function fmtCouponDiscount(c: { couponType?: string; discountValue?: unknown }) {
  const v = Number(c.discountValue)
  if (!Number.isFinite(v)) return '—'
  if (c.couponType === 'PERCENTAGE') return `${v}%`
  if (c.couponType === 'FIXED_AMOUNT') return fmtMoney(v)
  return v ? String(v) : 'Special offer'
}

type AdminDash = {
  totalUsers?: number
  activeOutlets?: number
  couponRedemptions?: number
  membershipRevenue?: number
  todayRedemptions?: number
  pendingApplications?: number
  activeCoupons?: number
  activeMemberships?: number
}

function PendingApplicationsPanel({
  onAction,
}: {
  onAction: () => void
}) {
  const [items, setItems] = useState<
    {
      id: string
      businessName?: string
      ownerName?: string
      email?: string | null
      mobile?: string
      city?: string
      status?: string
      createdAt?: string
    }[]
  >([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await fetchItems('/admin/outlet-applications?status=PENDING&limit=20'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load applications')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const approve = async (id: string) => {
    setBusyId(id)
    setError(null)
    try {
      const res = await api<{
        login?: {
          email?: string
          temporaryPassword?: string | null
          note?: string
        }
      }>(`/admin/outlet-applications/${id}/approve`, { method: 'POST' })
      const login = res.data?.login
      if (login?.email) {
        setFlash(
          login.temporaryPassword
            ? `Approved. Login: ${login.email} / ${login.temporaryPassword}`
            : `Approved. Login email: ${login.email} (password from join form)`,
        )
      } else {
        setFlash('Outlet application approved.')
      }
      window.setTimeout(() => setFlash(''), 12000)
      await load()
      onAction()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Approve failed')
    } finally {
      setBusyId(null)
    }
  }

  const reject = async (id: string) => {
    setBusyId(id)
    setError(null)
    try {
      await api(`/admin/outlet-applications/${id}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejectionReason: 'Not a fit' }),
      })
      setFlash('Application rejected.')
      window.setTimeout(() => setFlash(''), 3500)
      await load()
      onAction()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Reject failed')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <LoadingBlock />

  return (
    <>
      {flash ? (
        <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {flash}
        </p>
      ) : null}
      {error ? (
        <div className="mb-4">
          <ErrorBlock message={error} />
        </div>
      ) : null}
      <DataTableSection
        title="Pending outlet applications"
        columns={['Business', 'Owner / Email', 'City', 'Submitted', 'Actions']}
        empty="No pending applications."
        rows={items.map((app) => [
          <div key={`${app.id}-biz`}>
            <p className="font-bold">{app.businessName ?? '—'}</p>
            {!app.email ? (
              <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-600">
                No email (will auto-generate on approve)
              </p>
            ) : null}
          </div>,
          <div key={`${app.id}-owner`}>
            <p className="font-bold">{app.ownerName ?? '—'}</p>
            <p className="mt-0.5 text-xs font-normal text-slate-500">
              {app.email || '—'} · {app.mobile || ''}
            </p>
          </div>,
          app.city ?? '—',
          app.createdAt ? new Date(app.createdAt).toLocaleDateString('en-IN') : '—',
          <span key={app.id} className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busyId === app.id}
              onClick={() => approve(app.id)}
              className="rounded-lg bg-[var(--redeem-red)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
            >
              Approve
            </button>
            <button
              type="button"
              disabled={busyId === app.id}
              onClick={() => reject(app.id)}
              className="rounded-lg border px-3 py-1.5 text-xs font-bold disabled:opacity-50"
            >
              Reject
            </button>
          </span>,
        ])}
      />
    </>
  )
}

type PlanOutletBrief = {
  id: string
  businessName: string
  city?: string | null
  state?: string | null
  status?: string
  category?: { name: string } | null
}

type MembershipPlanRow = {
  id: string
  name: string
  description?: string | null
  price: number | string
  currency?: string
  durationValue: number
  durationUnit: 'DAY' | 'MONTH' | 'YEAR'
  discountPercentage?: number | string | null
  exclusiveCouponAccess?: boolean
  status: string
  planOutlets?: { outletId: string; outlet: PlanOutletBrief }[]
  _count?: { planOutlets?: number }
}

type PlanForm = {
  name: string
  description: string
  price: string
  durationValue: string
  durationUnit: 'DAY' | 'MONTH' | 'YEAR'
  discountPercentage: string
  exclusiveCouponAccess: boolean
  status: 'DRAFT' | 'ACTIVE' | 'INACTIVE'
  outletIds: string[]
}

const EMPTY_PLAN_FORM: PlanForm = {
  name: '',
  description: '',
  price: '',
  durationValue: '1',
  durationUnit: 'MONTH',
  discountPercentage: '',
  exclusiveCouponAccess: false,
  status: 'ACTIVE',
  outletIds: [],
}

function planToForm(p: MembershipPlanRow): PlanForm {
  return {
    name: p.name ?? '',
    description: p.description ?? '',
    price: String(p.price ?? ''),
    durationValue: String(p.durationValue ?? 1),
    durationUnit: p.durationUnit ?? 'MONTH',
    discountPercentage:
      p.discountPercentage != null && p.discountPercentage !== ''
        ? String(p.discountPercentage)
        : '',
    exclusiveCouponAccess: Boolean(p.exclusiveCouponAccess),
    status: (p.status as PlanForm['status']) || 'ACTIVE',
    outletIds: (p.planOutlets ?? [])
      .map((po) => po.outletId ?? po.outlet?.id)
      .filter(Boolean) as string[],
  }
}

function billingLabel(p: MembershipPlanRow) {
  return `${p.durationValue} ${String(p.durationUnit).toLowerCase()}${
    p.durationValue === 1 ? '' : 's'
  }`
}

function MembershipPlansPanel() {
  const [plans, setPlans] = useState<MembershipPlanRow[]>([])
  const [outletOptions, setOutletOptions] = useState<PlanOutletBrief[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [editing, setEditing] = useState<MembershipPlanRow | null>(null)
  const [form, setForm] = useState<PlanForm>(EMPTY_PLAN_FORM)
  const [outletSearch, setOutletSearch] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [flash, setFlash] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const planRows = await fetchItems<MembershipPlanRow>(
        '/admin/memberships/plans',
      )
      setPlans(planRows)
      try {
        setOutletOptions(
          await fetchItems<PlanOutletBrief>('/admin/outlets?limit=100'),
        )
      } catch {
        setOutletOptions([])
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load plans')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_PLAN_FORM)
    setOutletSearch('')
    setFormError('')
    setModal('create')
  }

  function openEdit(p: MembershipPlanRow) {
    setEditing(p)
    setForm(planToForm(p))
    setOutletSearch('')
    setFormError('')
    setModal('edit')
  }

  function closeModal() {
    if (saving) return
    setModal(null)
    setEditing(null)
    setFormError('')
  }

  function toggleOutlet(id: string) {
    setForm((f) => ({
      ...f,
      outletIds: f.outletIds.includes(id)
        ? f.outletIds.filter((x) => x !== id)
        : [...f.outletIds, id],
    }))
  }

  const filteredOutlets = outletOptions.filter((o) => {
    const q = outletSearch.trim().toLowerCase()
    if (!q) return true
    return [o.businessName, o.city, o.state, o.category?.name]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(q)
  })

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const nameErr = requiredName(form.name, 'Plan name')
    const priceErr = positiveNumber(form.price, 'Price', { min: 0 })
    const durationErr = positiveNumber(form.durationValue, 'Duration', {
      min: 1,
      integer: true,
    })
    const discountRaw = form.discountPercentage.trim()
    const discountErr =
      discountRaw === ''
        ? null
        : positiveNumber(discountRaw, 'Discount', { min: 0, max: 100 })
    const top = firstError(nameErr, priceErr, durationErr, discountErr)
    if (top) {
      setFormError(top)
      return
    }
    const name = form.name.trim()
    const price = Number(form.price)
    const durationValue = Number(form.durationValue)
    const discountPercentage =
      discountRaw === '' ? undefined : Number(discountRaw)

    setSaving(true)
    try {
      if (modal === 'create') {
        await api('/admin/memberships/plans', {
          method: 'POST',
          body: JSON.stringify({
            name,
            description: form.description.trim() || undefined,
            price,
            currency: 'INR',
            durationValue,
            durationUnit: form.durationUnit,
            discountPercentage,
            exclusiveCouponAccess: form.exclusiveCouponAccess,
            status: form.status,
            outletIds: form.outletIds,
          }),
        })
      } else if (editing) {
        await api(`/admin/memberships/plans/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name,
            description: form.description.trim() || null,
            price,
            durationValue,
            durationUnit: form.durationUnit,
            discountPercentage: discountPercentage ?? null,
            exclusiveCouponAccess: form.exclusiveCouponAccess,
            status: form.status,
            outletIds: form.outletIds,
          }),
        })
      }
      setModal(null)
      setEditing(null)
      setFlash(
        modal === 'create'
          ? 'Plan saved with selected outlets.'
          : 'Plan updated in database.',
      )
      await load()
      window.setTimeout(() => setFlash(''), 3500)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function deactivate(id: string) {
    if (!window.confirm('Deactivate this membership plan in the database?')) return
    setBusyId(id)
    setError(null)
    try {
      await api(`/admin/memberships/plans/${id}`, { method: 'DELETE' })
      setFlash('Plan deactivated in database.')
      await load()
      window.setTimeout(() => setFlash(''), 3500)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <LoadingBlock />
  if (error && plans.length === 0) return <ErrorBlock message={error} />

  return (
    <>
      {flash ? (
        <p className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {flash}
        </p>
      ) : null}
      {error && plans.length > 0 ? (
        <div className="mb-4">
          <ErrorBlock message={error} />
        </div>
      ) : null}
      <DataTableSection
        title="Membership plans"
        columns={['Name', 'Price', 'Billing', 'Outlets', 'Status', 'Actions']}
        empty="No membership plans yet. Create one to get started."
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-3.5 text-xs font-bold text-white"
          >
            <Plus className="size-3.5" />
            Create plan
          </button>
        }
        rows={plans.map((p) => [
          <div key={`${p.id}-name`}>
            <p className="font-bold text-slate-950">{p.name}</p>
            {p.description ? (
              <p className="mt-0.5 line-clamp-1 text-xs font-normal text-slate-400">
                {p.description}
              </p>
            ) : null}
          </div>,
          fmtMoney(Number(p.price)),
          billingLabel(p),
          <span key={`${p.id}-outlets`} className="text-sm font-semibold text-slate-700">
            {p._count?.planOutlets ?? p.planOutlets?.length ?? 0}
          </span>,
          <span
            key={`${p.id}-status`}
            className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
              p.status === 'ACTIVE'
                ? 'bg-emerald-50 text-emerald-700'
                : p.status === 'DRAFT'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-slate-100 text-slate-500'
            }`}
          >
            {p.status}
          </span>,
          <span key={`${p.id}-actions`} className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openEdit(p)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="size-3" />
              Edit
            </button>
            <button
              type="button"
              disabled={busyId === p.id || p.status === 'INACTIVE'}
              onClick={() => deactivate(p.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-40"
            >
              {busyId === p.id ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Trash2 className="size-3" />
              )}
              Delete
            </button>
          </span>,
        ])}
      />

      {modal && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-black/60 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal()
          }}
        >
          <form
            onSubmit={onSave}
            className="no-scrollbar max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)]">
                  Memberships
                </p>
                <h3 className="mt-1 font-display text-2xl font-black text-slate-950">
                  {modal === 'create' ? 'Create plan' : 'Edit plan'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-full bg-slate-100 p-2 text-slate-600"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Plan name
                </span>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                  placeholder="Lo-ji Plus Monthly"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Description
                </span>
                <input
                  value={form.description}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, description: e.target.value }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                  placeholder="Optional short pitch"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Price (₹)
                </span>
                <input
                  required
                  type="number"
                  min={0}
                  step="1"
                  value={form.price}
                  onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))}
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                  placeholder="199"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Member discount %
                </span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="1"
                  value={form.discountPercentage}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, discountPercentage: e.target.value }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                  placeholder="10"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Duration value
                </span>
                <input
                  required
                  type="number"
                  min={1}
                  value={form.durationValue}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, durationValue: e.target.value }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Duration unit
                </span>
                <select
                  value={form.durationUnit}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      durationUnit: e.target.value as PlanForm['durationUnit'],
                    }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                >
                  <option value="DAY">Day</option>
                  <option value="MONTH">Month</option>
                  <option value="YEAR">Year</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Status
                </span>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      status: e.target.value as PlanForm['status'],
                    }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="DRAFT">Draft</option>
                  <option value="INACTIVE">Inactive</option>
                </select>
              </label>
              <label className="flex items-end gap-2 pb-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form.exclusiveCouponAccess}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      exclusiveCouponAccess: e.target.checked,
                    }))
                  }
                  className="size-4 rounded border-slate-300"
                />
                Exclusive coupon access
              </label>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-200 bg-[#fafafb] p-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Included outlets
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    Select which outlets unlock with this plan ·{' '}
                    <span className="font-bold text-slate-950">
                      {form.outletIds.length} selected
                    </span>
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        outletIds: outletOptions.map((o) => o.id),
                      }))
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Select all
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, outletIds: [] }))}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <input
                type="search"
                value={outletSearch}
                onChange={(e) => setOutletSearch(e.target.value)}
                placeholder="Search outlet, city or category…"
                className="mt-3 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-[var(--redeem-red)]"
              />
              <div className="no-scrollbar mt-3 max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {filteredOutlets.length === 0 ? (
                  <p className="px-2 py-6 text-center text-sm text-slate-500">
                    {outletOptions.length === 0
                      ? 'No outlets in database yet. Approve outlets first.'
                      : 'No outlets match your search.'}
                  </p>
                ) : (
                  filteredOutlets.map((o) => {
                    const checked = form.outletIds.includes(o.id)
                    return (
                      <label
                        key={o.id}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border px-3 py-2.5 transition ${
                          checked
                            ? 'border-[var(--redeem-red)]/40 bg-red-50/60'
                            : 'border-transparent bg-white hover:border-slate-200'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOutlet(o.id)}
                          className="mt-1 size-4 rounded border-slate-300"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-bold text-slate-950">
                            {o.businessName}
                          </span>
                          <span className="mt-0.5 block text-xs text-slate-500">
                            {[o.city, o.state, o.category?.name]
                              .filter(Boolean)
                              .join(' · ') || '—'}
                            {o.status && o.status !== 'ACTIVE' ? (
                              <span className="ml-1.5 font-semibold text-amber-600">
                                ({o.status})
                              </span>
                            ) : null}
                          </span>
                        </span>
                      </label>
                    )
                  })
                )}
              </div>
            </div>

            {formError ? (
              <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">
                {formError}
              </p>
            ) : null}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white disabled:opacity-60"
              >
                {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                {modal === 'create' ? 'Create plan' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}

type UserRow = {
  id: string
  fullName?: string | null
  mobile?: string | null
  email?: string | null
  status?: string
  createdAt?: string
  lastLoginAt?: string | null
  isMobileVerified?: boolean
}

type UserDetail = UserRow & {
  role?: string
  isEmailVerified?: boolean
}

type UserMembershipInfo = {
  status?: string
  startDate?: string | null
  expiryDate?: string | null
  plan?: { name?: string; price?: number | string } | null
} | null

function formatMobile(m?: string | null) {
  if (!m) return '—'
  const d = m.replace(/\D/g, '')
  if (d.length >= 10) {
    const local = d.slice(-10)
    return `+91 ${local.slice(0, 5)} ${local.slice(5)}`
  }
  return m
}

function UsersPanel() {
  const [items, setItems] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [flash, setFlash] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [detail, setDetail] = useState<UserDetail | null>(null)
  const [membership, setMembership] = useState<UserMembershipInfo>(null)
  const [claims, setClaims] = useState<
    { id: string; status?: string; uniqueCustomerCouponCode?: string; coupon?: { title?: string } }[]
  >([])
  const [redemptions, setRedemptions] = useState<
    {
      id: string
      status?: string
      redeemedAt?: string
      coupon?: { title?: string }
      outlet?: { businessName?: string }
    }[]
  >([])
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await fetchItems<UserRow>('/admin/users?limit=50'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load users')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (!selectedId) {
      setDetail(null)
      setMembership(null)
      setClaims([])
      setRedemptions([])
      return
    }
    let cancelled = false
    ;(async () => {
      setDetailLoading(true)
      setDetailError(null)
      try {
        const [uRes, mRes, cItems, rItems] = await Promise.all([
          api<UserDetail>(`/admin/users/${selectedId}`),
          api<UserMembershipInfo>(`/admin/users/${selectedId}/membership`).catch(
            () => ({ data: null as UserMembershipInfo }),
          ),
          fetchItems<{
            id: string
            status?: string
            uniqueCustomerCouponCode?: string
            coupon?: { title?: string }
          }>(`/admin/users/${selectedId}/coupons?limit=10`),
          fetchItems<{
            id: string
            status?: string
            redeemedAt?: string
            coupon?: { title?: string }
            outlet?: { businessName?: string }
          }>(`/admin/users/${selectedId}/redemptions?limit=10`),
        ])
        if (cancelled) return
        setDetail(uRes.data ?? null)
        setMembership(mRes.data ?? null)
        setClaims(cItems)
        setRedemptions(rItems)
      } catch (e) {
        if (!cancelled) {
          setDetailError(e instanceof Error ? e.message : 'Failed to load user details')
        }
      } finally {
        if (!cancelled) setDetailLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [selectedId])

  const setStatus = async (id: string, status: 'ACTIVE' | 'DISABLED') => {
    setBusyId(id)
    try {
      await api(`/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setFlash(status === 'ACTIVE' ? 'User activated.' : 'User suspended.')
      await load()
      if (selectedId === id) {
        setDetail((d) => (d ? { ...d, status } : d))
      }
      window.setTimeout(() => setFlash(''), 3500)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <LoadingBlock />
  if (error && items.length === 0) return <ErrorBlock message={error} />

  return (
    <>
      <FlashBanner message={flash} />
      {error && items.length > 0 ? (
        <div className="mb-4">
          <ErrorBlock message={error} />
        </div>
      ) : null}
      <DataTableSection
        title="Users"
        columns={['Name', 'Mobile', 'Verified', 'Status', 'Joined', 'Actions']}
        empty="No customers yet. Real signups will appear here."
        rows={items.map((u) => [
          <div key={`${u.id}-name`}>
            <p className="font-bold text-slate-950">{u.fullName || 'Unnamed'}</p>
            <p className="mt-0.5 text-xs font-normal text-slate-400">
              {u.email || 'No email'}
            </p>
          </div>,
          formatMobile(u.mobile),
          u.isMobileVerified ? (
            <span
              key={`${u.id}-v`}
              className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-emerald-700"
            >
              Verified
            </span>
          ) : (
            <span
              key={`${u.id}-uv`}
              className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-700"
            >
              Pending
            </span>
          ),
          <span
            key={`${u.id}-status`}
            className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
              u.status === 'ACTIVE'
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-slate-100 text-slate-500'
            }`}
          >
            {u.status ?? '—'}
          </span>,
          u.createdAt
            ? new Date(u.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })
            : '—',
          <span key={`${u.id}-actions`} className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedId(u.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Eye className="size-3" />
              Details
            </button>
            {u.status !== 'ACTIVE' ? (
              <button
                type="button"
                disabled={busyId === u.id}
                onClick={() => setStatus(u.id, 'ACTIVE')}
                className="rounded-lg bg-[var(--redeem-red)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
              >
                Activate
              </button>
            ) : (
              <button
                type="button"
                disabled={busyId === u.id}
                onClick={() => setStatus(u.id, 'DISABLED')}
                className="rounded-lg border border-red-200 px-3 py-1.5 text-xs font-bold text-red-600 disabled:opacity-50"
              >
                Suspend
              </button>
            )}
          </span>,
        ])}
      />

      {selectedId ? (
        <div
          className="fixed inset-0 z-[100] flex justify-end bg-black/50 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedId(null)
          }}
        >
          <div className="flex h-full w-full max-w-lg flex-col overflow-hidden bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)]">
                  Customer profile
                </p>
                <h3 className="mt-1 font-display text-2xl font-black text-slate-950">
                  {detail?.fullName || 'Loading…'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="rounded-full bg-slate-100 p-2 text-slate-600"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="no-scrollbar flex-1 overflow-y-auto p-5">
              {detailLoading ? (
                <LoadingBlock />
              ) : detailError ? (
                <ErrorBlock message={detailError} />
              ) : detail ? (
                <div className="space-y-5">
                  <div className="grid gap-3 rounded-2xl border border-slate-200 bg-[#fafafb] p-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Mobile
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-950">
                        {formatMobile(detail.mobile)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Email
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-950">
                        {detail.email || '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Status
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-950">
                        {detail.status}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Mobile verified
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-950">
                        {detail.isMobileVerified ? 'Yes' : 'No'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Joined
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-950">
                        {detail.createdAt
                          ? new Date(detail.createdAt).toLocaleString('en-IN')
                          : '—'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Last login
                      </p>
                      <p className="mt-1 text-sm font-bold text-slate-950">
                        {detail.lastLoginAt
                          ? new Date(detail.lastLoginAt).toLocaleString('en-IN')
                          : 'Never'}
                      </p>
                    </div>
                  </div>

                  <section className="rounded-2xl border border-slate-200 p-4">
                    <h4 className="font-black text-slate-950">Membership</h4>
                    {membership?.plan ? (
                      <div className="mt-3 space-y-1 text-sm text-slate-600">
                        <p>
                          <span className="font-bold text-slate-900">
                            {membership.plan.name}
                          </span>{' '}
                          · {membership.status}
                        </p>
                        <p>
                          Expires:{' '}
                          {membership.expiryDate
                            ? new Date(membership.expiryDate).toLocaleDateString(
                                'en-IN',
                              )
                            : '—'}
                        </p>
                      </div>
                    ) : (
                      <p className="mt-2 text-sm text-slate-500">No active membership.</p>
                    )}
                  </section>

                  <section className="rounded-2xl border border-slate-200 p-4">
                    <h4 className="font-black text-slate-950">
                      Claimed coupons ({claims.length})
                    </h4>
                    {claims.length === 0 ? (
                      <p className="mt-2 text-sm text-slate-500">No coupons claimed yet.</p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {claims.map((c) => (
                          <li
                            key={c.id}
                            className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm"
                          >
                            <span className="font-bold text-slate-900">
                              {c.coupon?.title ?? 'Coupon'}
                            </span>
                            <span className="text-xs text-slate-500">
                              {c.status}
                              {c.uniqueCustomerCouponCode
                                ? ` · ${c.uniqueCustomerCouponCode}`
                                : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="rounded-2xl border border-slate-200 p-4">
                    <h4 className="font-black text-slate-950">
                      Redemptions ({redemptions.length})
                    </h4>
                    {redemptions.length === 0 ? (
                      <p className="mt-2 text-sm text-slate-500">No redemptions yet.</p>
                    ) : (
                      <ul className="mt-3 space-y-2">
                        {redemptions.map((r) => (
                          <li
                            key={r.id}
                            className="rounded-xl bg-slate-50 px-3 py-2 text-sm"
                          >
                            <p className="font-bold text-slate-900">
                              {r.coupon?.title ?? 'Coupon'}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {r.outlet?.businessName ?? 'Outlet'} · {r.status}
                              {r.redeemedAt
                                ? ` · ${new Date(r.redeemedAt).toLocaleString('en-IN')}`
                                : ''}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <div className="flex flex-wrap gap-2">
                    {detail.status !== 'ACTIVE' ? (
                      <button
                        type="button"
                        disabled={busyId === detail.id}
                        onClick={() => setStatus(detail.id, 'ACTIVE')}
                        className="rounded-xl bg-[var(--redeem-red)] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50"
                      >
                        Activate user
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busyId === detail.id}
                        onClick={() => setStatus(detail.id, 'DISABLED')}
                        className="rounded-xl border border-red-200 px-4 py-2.5 text-sm font-bold text-red-600 disabled:opacity-50"
                      >
                        Suspend user
                      </button>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  )
}

type OutletRow = {
  id: string
  businessName?: string | null
  city?: string | null
  status?: string
}

function OutletsPanel() {
  const [items, setItems] = useState<OutletRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [flash, setFlash] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await fetchItems<OutletRow>('/admin/outlets?limit=50'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load outlets')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const setStatus = async (id: string, status: 'ACTIVE' | 'SUSPENDED') => {
    setBusyId(id)
    try {
      await api(`/admin/outlets/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      })
      setFlash(status === 'ACTIVE' ? 'Outlet activated.' : 'Outlet deactivated.')
      await load()
      window.setTimeout(() => setFlash(''), 3500)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <LoadingBlock />
  if (error && items.length === 0) return <ErrorBlock message={error} />

  return (
    <>
      <FlashBanner message={flash} />
      {error && items.length > 0 ? (
        <div className="mb-4">
          <ErrorBlock message={error} />
        </div>
      ) : null}
      <DataTableSection
        title="Outlets"
        columns={['Business', 'City', 'Status', 'Actions']}
        empty="No outlets found."
        rows={items.map((o) => [
          o.businessName ?? '—',
          o.city ?? '—',
          <span
            key={`${o.id}-status`}
            className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
              o.status === 'ACTIVE'
                ? 'bg-emerald-50 text-emerald-700'
                : o.status === 'PENDING'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-slate-100 text-slate-500'
            }`}
          >
            {o.status ?? '—'}
          </span>,
          <span key={`${o.id}-actions`} className="flex flex-wrap gap-2">
            {o.status !== 'ACTIVE' ? (
              <button
                type="button"
                disabled={busyId === o.id}
                onClick={() => setStatus(o.id, 'ACTIVE')}
                className="rounded-lg bg-[var(--redeem-red)] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50"
              >
                Activate
              </button>
            ) : null}
            {o.status === 'ACTIVE' ? (
              <button
                type="button"
                disabled={busyId === o.id}
                onClick={() => setStatus(o.id, 'SUSPENDED')}
                className="rounded-lg border px-3 py-1.5 text-xs font-bold disabled:opacity-50"
              >
                Deactivate
              </button>
            ) : null}
          </span>,
        ])}
      />
      <div className="mt-8">
        <PendingApplicationsPanel onAction={() => load().catch(() => {})} />
      </div>
    </>
  )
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
}

type CouponForm = {
  title: string
  shortDescription: string
  couponType: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'SPECIAL_OFFER'
  discountValue: string
  membershipRequired: boolean
  isWelcomeCoupon: boolean
  status: 'DRAFT' | 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'DISABLED'
  validFrom: string
  validUntil: string
}

const EMPTY_COUPON_FORM: CouponForm = {
  title: '',
  shortDescription: '',
  couponType: 'PERCENTAGE',
  discountValue: '',
  membershipRequired: false,
  isWelcomeCoupon: false,
  status: 'ACTIVE',
  validFrom: isoToDateInput(new Date().toISOString()),
  validUntil: isoToDateInput(
    new Date(Date.now() + 365 * 86400000).toISOString(),
  ),
}

function welcomeCouponDefaults(): CouponForm {
  const today = new Date()
  const nextYear = new Date(today)
  nextYear.setFullYear(nextYear.getFullYear() + 1)
  return {
    title: 'Free welcome 20% OFF',
    shortDescription: 'Free signup welcome coupon',
    couponType: 'PERCENTAGE',
    discountValue: '20',
    membershipRequired: false,
    isWelcomeCoupon: true,
    status: 'ACTIVE',
    validFrom: isoToDateInput(today.toISOString()),
    validUntil: isoToDateInput(nextYear.toISOString()),
  }
}

function couponToForm(c: CouponRow): CouponForm {
  return {
    title: c.title ?? '',
    shortDescription: c.shortDescription ?? '',
    couponType: (c.couponType as CouponForm['couponType']) || 'PERCENTAGE',
    discountValue: c.discountValue != null ? String(c.discountValue) : '',
    membershipRequired: Boolean(c.membershipRequired),
    isWelcomeCoupon: Boolean(c.isWelcomeCoupon),
    status: (c.status as CouponForm['status']) || 'ACTIVE',
    validFrom: isoToDateInput(c.validFrom),
    validUntil: isoToDateInput(c.validUntil),
  }
}

function CouponsPanel() {
  const [items, setItems] = useState<CouponRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [modal, setModal] = useState<'create' | 'edit' | null>(null)
  const [editing, setEditing] = useState<CouponRow | null>(null)
  const [form, setForm] = useState<CouponForm>(EMPTY_COUPON_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [flash, setFlash] = useState('')
  const [linkWelcomeOnCreate, setLinkWelcomeOnCreate] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setItems(await fetchItems<CouponRow>('/admin/coupons?status=ACTIVE&limit=50'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load coupons')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  function openCreate(prefill?: CouponForm, linkWelcome = false) {
    setEditing(null)
    setForm(prefill ?? EMPTY_COUPON_FORM)
    setLinkWelcomeOnCreate(linkWelcome)
    setFormError('')
    setModal('create')
  }

  function openEdit(c: CouponRow) {
    setEditing(c)
    setForm(couponToForm(c))
    setLinkWelcomeOnCreate(false)
    setFormError('')
    setModal('edit')
  }

  function closeModal() {
    if (saving) return
    setModal(null)
    setEditing(null)
    setFormError('')
    setLinkWelcomeOnCreate(false)
  }

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setFormError('')
    const titleErr = requiredName(form.title, 'Title')
    const discountErr = positiveNumber(form.discountValue, 'Discount value', {
      min: 0,
    })
    const datesErr =
      !form.validFrom || !form.validUntil
        ? 'Valid from and until dates are required.'
        : null
    const top = firstError(titleErr, discountErr, datesErr)
    if (top) {
      setFormError(top)
      return
    }
    const title = form.title.trim()
    const discountValue = Number(form.discountValue)

    const payload = {
      title,
      shortDescription: form.shortDescription.trim() || undefined,
      couponType: form.couponType,
      discountValue,
      membershipRequired: form.membershipRequired,
      isWelcomeCoupon: form.isWelcomeCoupon,
      status: form.status,
      validFrom: dateInputToIso(form.validFrom),
      validUntil: dateInputToIso(form.validUntil, true),
    }

    setSaving(true)
    try {
      if (modal === 'create') {
        const res = await api<CouponRow>('/admin/coupons', {
          method: 'POST',
          body: JSON.stringify(payload),
        })
        if (linkWelcomeOnCreate && res.data?.id) {
          try {
            await api('/admin/settings', {
              method: 'PATCH',
              body: JSON.stringify({ welcome_coupon_id: res.data.id }),
            })
          } catch {
            /* optional link */
          }
        }
        setFlash('Coupon created in database.')
      } else if (editing) {
        await api(`/admin/coupons/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        })
        setFlash('Coupon updated in database.')
      }
      setModal(null)
      setEditing(null)
      await load()
      window.setTimeout(() => setFlash(''), 3500)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Save failed')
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

  if (loading) return <LoadingBlock />
  if (error && items.length === 0) return <ErrorBlock message={error} />

  return (
    <>
      <FlashBanner message={flash} />
      {error && items.length > 0 ? (
        <div className="mb-4">
          <ErrorBlock message={error} />
        </div>
      ) : null}
      <DataTableSection
        title="Coupons"
        columns={[
          'Title',
          'Code',
          'Discount',
          'Membership?',
          'Welcome/Free?',
          'Status',
          'Actions',
        ]}
        empty="No coupons found."
        actions={
          <span className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openCreate(welcomeCouponDefaults(), true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--redeem-red)] px-3.5 text-xs font-bold text-white"
            >
              <Plus className="size-3.5" />
              Create free coupon
            </button>
            <button
              type="button"
              onClick={() => openCreate()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-xs font-bold text-slate-700"
            >
              <Plus className="size-3.5" />
              Create coupon
            </button>
          </span>
        }
        rows={items.map((c) => [
          c.title ?? '—',
          c.couponCode ?? '—',
          fmtCouponDiscount(c),
          c.membershipRequired ? 'Yes' : 'No',
          c.isWelcomeCoupon ? 'Yes' : 'No',
          <span
            key={`${c.id}-status`}
            className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
              c.status === 'ACTIVE'
                ? 'bg-emerald-50 text-emerald-700'
                : c.status === 'DISABLED'
                  ? 'bg-slate-100 text-slate-500'
                  : 'bg-amber-50 text-amber-700'
            }`}
          >
            {c.status ?? '—'}
          </span>,
          <span key={`${c.id}-actions`} className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => openEdit(c)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <Pencil className="size-3" />
              Edit
            </button>
            <button
              type="button"
              disabled={busyId === c.id || c.status === 'DISABLED'}
              onClick={() => disable(c.id)}
              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-red-600 hover:bg-red-50 disabled:opacity-40"
            >
              {busyId === c.id ? (
                <Loader2 className="size-3 animate-spin" />
              ) : (
                <Trash2 className="size-3" />
              )}
              Disable
            </button>
          </span>,
        ])}
      />

      {modal && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-black/60 px-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeModal()
          }}
        >
          <form
            onSubmit={onSave}
            className="no-scrollbar max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[var(--redeem-red)]">
                  Coupons
                </p>
                <h3 className="mt-1 font-display text-2xl font-black text-slate-950">
                  {modal === 'create' ? 'Create coupon' : 'Edit coupon'}
                </h3>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-full bg-slate-100 p-2 text-slate-600"
                aria-label="Close"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Title
                </span>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Short description
                </span>
                <input
                  value={form.shortDescription}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, shortDescription: e.target.value }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Coupon type
                </span>
                <select
                  value={form.couponType}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      couponType: e.target.value as CouponForm['couponType'],
                    }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                >
                  <option value="PERCENTAGE">Percentage</option>
                  <option value="FIXED_AMOUNT">Fixed amount</option>
                  <option value="SPECIAL_OFFER">Special offer</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Discount value
                </span>
                <input
                  required
                  type="number"
                  min={0}
                  step="any"
                  value={form.discountValue}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, discountValue: e.target.value }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Status
                </span>
                <select
                  value={form.status}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      status: e.target.value as CouponForm['status'],
                    }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                >
                  <option value="ACTIVE">Active</option>
                  <option value="DRAFT">Draft</option>
                  <option value="PAUSED">Paused</option>
                  <option value="EXPIRED">Expired</option>
                  <option value="DISABLED">Disabled</option>
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Valid from
                </span>
                <input
                  required
                  type="date"
                  value={form.validFrom}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, validFrom: e.target.value }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                />
              </label>
              <label className="block">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Valid until
                </span>
                <input
                  required
                  type="date"
                  value={form.validUntil}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, validUntil: e.target.value }))
                  }
                  className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
                />
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.membershipRequired}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, membershipRequired: e.target.checked }))
                  }
                  className="size-4 rounded border-slate-300"
                />
                Membership required
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.isWelcomeCoupon}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, isWelcomeCoupon: e.target.checked }))
                  }
                  className="size-4 rounded border-slate-300"
                />
                Free welcome coupon
              </label>
            </div>

            {formError ? (
              <p className="mt-4 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">
                {formError}
              </p>
            ) : null}

            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={closeModal}
                disabled={saving}
                className="h-11 rounded-xl border border-slate-200 px-4 text-sm font-bold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white disabled:opacity-60"
              >
                {saving ? <Loader2 className="size-4 animate-spin" /> : null}
                {modal === 'create' ? 'Create coupon' : 'Save changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}

type SettingsForm = {
  brand_name: string
  support_email: string
  support_phone: string
  membership_enabled: boolean
  sms_enabled: boolean
  join_outlet_enabled: boolean
}

function SettingsPanel() {
  const [form, setForm] = useState<SettingsForm>({
    brand_name: '',
    support_email: '',
    support_phone: '',
    membership_enabled: true,
    sms_enabled: false,
    join_outlet_enabled: true,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [flash, setFlash] = useState('')

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await api<Record<string, unknown>>('/admin/settings')
        const s = res.data ?? {}
        if (!cancelled) {
          setForm({
            brand_name: settingString(s.brand_name),
            support_email: settingString(s.support_email),
            support_phone: settingString(s.support_phone),
            membership_enabled: settingBool(s.membership_enabled, true),
            sms_enabled: settingBool(s.sms_enabled, false),
            join_outlet_enabled: settingBool(s.join_outlet_enabled, true),
          })
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to load settings')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  async function onSave(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const brandErr = requiredText(form.brand_name, 'Brand name')
    const emailErr = form.support_email.trim()
      ? requiredEmail(form.support_email)
      : null
    const phoneDigits = form.support_phone.replace(/\D/g, '')
    const phoneErr = form.support_phone.trim()
      ? phoneDigits.length < 10
        ? 'Enter a valid support phone'
        : null
      : null
    const top = firstError(brandErr, emailErr, phoneErr)
    if (top) {
      setError(top)
      return
    }
    setSaving(true)
    try {
      await api('/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(form),
      })
      setFlash('Settings saved to database')
      window.setTimeout(() => setFlash(''), 3500)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <LoadingBlock />
  if (error && !flash) return <ErrorBlock message={error} />

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6">
      <FlashBanner message={flash} />
      {error ? (
        <div className="mb-4">
          <ErrorBlock message={error} />
        </div>
      ) : null}
      <h3 className="font-black">Platform settings</h3>
      <p className="mt-1 text-sm text-slate-500">
        Public configuration stored in the database (secrets are not editable here).
      </p>
      <form onSubmit={onSave} className="mt-6 grid max-w-xl gap-4">
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Brand name
          </span>
          <input
            value={form.brand_name}
            onChange={(e) => setForm((f) => ({ ...f, brand_name: e.target.value }))}
            className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
          />
        </label>
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Support email
          </span>
          <input
            type="email"
            value={form.support_email}
            onChange={(e) => setForm((f) => ({ ...f, support_email: e.target.value }))}
            className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
          />
        </label>
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Support phone
          </span>
          <input
            value={form.support_phone}
            onChange={(e) => setForm((f) => ({ ...f, support_phone: e.target.value }))}
            className="mt-2 h-11 w-full rounded-xl border border-slate-200 bg-[#fafafb] px-3 text-sm text-slate-950 outline-none focus:border-[var(--redeem-red)]"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={form.membership_enabled}
            onChange={(e) =>
              setForm((f) => ({ ...f, membership_enabled: e.target.checked }))
            }
            className="size-4 rounded border-slate-300"
          />
          Membership enabled
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={form.sms_enabled}
            onChange={(e) => setForm((f) => ({ ...f, sms_enabled: e.target.checked }))}
            className="size-4 rounded border-slate-300"
          />
          SMS enabled
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={form.join_outlet_enabled}
            onChange={(e) =>
              setForm((f) => ({ ...f, join_outlet_enabled: e.target.checked }))
            }
            className="size-4 rounded border-slate-300"
          />
          Join outlet enabled
        </label>
        <div>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-11 items-center gap-2 rounded-xl bg-[var(--redeem-red)] px-5 text-sm font-bold text-white disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Save settings
          </button>
        </div>
      </form>
    </section>
  )
}

function GenericListTab({
  path,
  title,
  columns,
  mapRow,
  empty,
}: {
  path: string
  title: string
  columns: string[]
  mapRow: (item: Record<string, unknown>) => React.ReactNode[]
  empty: string
}) {
  const [rows, setRows] = useState<React.ReactNode[][]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const items = await fetchItems<Record<string, unknown>>(path)
        if (!cancelled) setRows(items.map(mapRow))
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps -- mapRow is stable per tab
  }, [path])

  if (loading) return <LoadingBlock />
  if (error) return <ErrorBlock message={error} />
  return <DataTableSection title={title} columns={columns} rows={rows} empty={empty} />
}

export function AdminWorkspace({ active }: { active: string }) {
  const [dash, setDash] = useState<AdminDash | null>(null)
  const [loading, setLoading] = useState(active === 'Dashboard')
  const [error, setError] = useState<string | null>(null)

  const loadDash = useCallback(async () => {
    const res = await api<AdminDash>('/admin/dashboard')
    setDash(res.data ?? null)
  }, [])

  useEffect(() => {
    if (active !== 'Dashboard') return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        await loadDash()
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load dashboard')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [active, loadDash])

  if (active === 'Dashboard') {
    if (loading) return <LoadingBlock />
    if (error) return <ErrorBlock message={error} />
    return (
      <div>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm text-slate-500">Platform overview</p>
            <h2 className="mt-1 font-display text-3xl font-black tracking-tight">Super Admin</h2>
          </div>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Total users" value={String(dash?.totalUsers ?? 0)} icon={Users} />
          <Stat label="Active outlets" value={String(dash?.activeOutlets ?? 0)} icon={ShoppingBag} />
          <Stat
            label="Coupons redeemed"
            value={String(dash?.couponRedemptions ?? 0)}
            icon={Ticket}
          />
          <Stat
            label="Membership revenue"
            value={fmtMoney(Number(dash?.membershipRevenue ?? 0))}
            icon={CircleDollarSign}
          />
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Today&apos;s redemptions</p>
            <p className="mt-2 font-display text-3xl font-black">{dash?.todayRedemptions ?? 0}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Pending applications</p>
            <p className="mt-2 font-display text-3xl font-black text-[var(--redeem-red)]">
              {dash?.pendingApplications ?? 0}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5">
            <p className="text-xs text-slate-500">Active memberships</p>
            <p className="mt-2 font-display text-3xl font-black">{dash?.activeMemberships ?? 0}</p>
          </div>
        </div>
        <div className="mt-8">
          <PendingApplicationsPanel onAction={() => loadDash().catch(() => {})} />
        </div>
      </div>
    )
  }

  if (active === 'Users') return <UsersPanel />

  if (active === 'Outlets') return <OutletsPanel />

  if (active === 'Coupons') return <CouponsPanel />

  if (active === 'Memberships') {
    return <MembershipPlansPanel />
  }

  if (active === 'Redemptions') {
    return (
      <GenericListTab
        path="/admin/redemptions?limit=20"
        title="Redemptions"
        columns={['Customer', 'Coupon', 'Outlet', 'Status', 'When']}
        empty="No redemptions yet."
        mapRow={(r) => {
          const user = r.user as { fullName?: string } | undefined
          const coupon = r.coupon as { title?: string } | undefined
          const outlet = r.outlet as { businessName?: string } | undefined
          return [
            user?.fullName ?? '—',
            coupon?.title ?? '—',
            outlet?.businessName ?? '—',
            String(r.status ?? '—'),
            r.redeemedAt ? new Date(String(r.redeemedAt)).toLocaleString('en-IN') : '—',
          ]
        }}
      />
    )
  }

  if (active === 'Payments') {
    return (
      <GenericListTab
        path="/admin/payments?limit=20"
        title="Payments"
        columns={['User', 'Amount', 'Status', 'Created']}
        empty="No payments found."
        mapRow={(p) => {
          const user = p.user as { fullName?: string } | undefined
          return [
            user?.fullName ?? '—',
            p.amount != null ? fmtMoney(Number(p.amount)) : '—',
            String(p.status ?? '—'),
            p.createdAt ? new Date(String(p.createdAt)).toLocaleString('en-IN') : '—',
          ]
        }}
      />
    )
  }

  if (active === 'Settings') return <SettingsPanel />

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-sm text-slate-600">
      API ready — connect details next.
    </div>
  )
}
