import { useState, type FormEvent } from 'react'
import { type ActivityItem, type User, formatPaise } from '../api'

function shortDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

type ExpenseRowProps = {
  item: Extract<ActivityItem, { kind: 'expense' }>
  me: User
  friend: User
}

export function ExpenseRow({ item, me, friend }: ExpenseRowProps) {
  const e = item.expense
  const payer = e.paidBy.id === me.id ? 'you' : friend.name
  const splitNote =
    e.splitMode === 'NONE'
      ? 'no split'
      : e.splitMode === 'CUSTOM'
        ? 'custom split'
        : 'split equally'

  return (
    <li className="px-4 py-3 text-sm border-b border-neutral-100 last:border-b-0">
      <p>
        <span className="font-semibold">
          {e.addedBy.id === me.id ? 'You' : e.addedBy.name}
        </span>{' '}
        added “{e.title}” — {formatPaise(e.amountPaise)}, paid by{' '}
        {payer} ({splitNote})
      </p>
      <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
        {shortDateTime(item.at)}
      </p>
    </li>
  )
}

type SettlementDisplayProps = {
  item: Extract<ActivityItem, { kind: 'settlement' }>
  me: User
  onEdit: (id: string) => void
  onDelete: (id: string) => void
}

export function SettlementDisplay({
  item,
  me,
  onEdit,
  onDelete,
}: SettlementDisplayProps) {
  const s = item.settlement
  const isMine = s.addedBy.id === me.id

  if (!isMine) {
    return (
      <li className="px-4 py-3 text-sm border-b border-neutral-100 last:border-b-0">
        <p>
          <span className="font-semibold">
            {s.addedBy.name}
          </span>{' '}
          recorded repayment — {s.fromUser.id === me.id ? 'you' : s.fromUser.name} paid{' '}
          {s.toUser.id === me.id ? 'you' : s.toUser.name} {formatPaise(s.amountPaise)}
        </p>
        <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
          {shortDateTime(item.at)}
        </p>
      </li>
    )
  }

  return (
    <li className="px-4 py-3 text-sm border-b border-neutral-100 last:border-b-0">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p>
            <span className="font-semibold">
              {s.addedBy.name}
            </span>{' '}
            recorded repayment — {s.fromUser.id === me.id ? 'you' : s.fromUser.name} paid{' '}
            {s.toUser.id === me.id ? 'you' : s.toUser.name} {formatPaise(s.amountPaise)}
          </p>
          <p className="mt-0.5 text-xs text-neutral-500 tabular-nums">
            {shortDateTime(item.at)}
          </p>
        </div>
        <div className="shrink-0 flex gap-1">
          <button
            type="button"
            onClick={() => onEdit(s.id)}
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 active:scale-[.98] transition"
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => onDelete(s.id)}
            className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 active:scale-[.98] transition"
          >
            Delete
          </button>
        </div>
      </div>
    </li>
  )
}

type SettlementEditProps = {
  id: string
  currentAmountPaise: number
  onSave: (amountPaise: number) => void
  onCancel: () => void
  busy: boolean
  error: string | null
}

export function SettlementEdit({
  id,
  currentAmountPaise,
  onSave,
  onCancel,
  busy,
  error,
}: SettlementEditProps) {
  const [amount, setAmount] = useState((currentAmountPaise / 100).toString())

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    const amountPaise = Number(amount)
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      return
    }
    onSave(amountPaise)
  }

  return (
    <li className="px-4 py-3 text-sm border-b border-neutral-100 last:border-b-0">
      <form onSubmit={handleSave} className="flex flex-col gap-2">
        <div className="relative">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-500"
          >
            ₹
          </span>
          <input
            id={`edit-settlement-${id}`}
            type="text"
            inputMode="decimal"
            required
            autoComplete="off"
            defaultValue={(currentAmountPaise / 100).toString()}
            className="w-full rounded-lg border border-neutral-300 bg-white pl-7 pr-3 py-2 text-xs placeholder:text-neutral-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 tabular-nums"
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
        {error && <p className="mt-0.5 text-xs text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={busy}
            className="flex-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
          >
            Cancel
          </button>
        </div>
      </form>
    </li>
  )
}

type SettlementConfirmProps = {
  onConfirm: () => void
  onCancel: () => void
  busy: boolean
}

export function SettlementConfirm({
  onConfirm,
  onCancel,
  busy,
}: SettlementConfirmProps) {
  return (
    <li className="px-4 py-3 text-sm border-b border-neutral-100 last:border-b-0">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm text-red-700">
            Delete this repayment? Balance will be recalculated.
          </p>
        </div>
        <div className="shrink-0 flex gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 active:scale-[.98] disabled:opacity-50 transition"
          >
            Yes, delete
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
          >
            Cancel
          </button>
        </div>
      </div>
    </li>
  )
}
