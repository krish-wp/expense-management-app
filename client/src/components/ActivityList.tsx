import { useState } from 'react'
import { type ActivityItem, type User, api, formatPaise } from '../api'

type Props = {
  activity: ActivityItem[]
  me: User
  friend: User
  onSettleChange: () => void
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ActivityList({
  activity,
  me,
  friend,
  onSettleChange,
}: Props) {
  if (activity.length === 0) {
    return (
      <p className="rounded border border-neutral-200 bg-white px-4 py-6 text-sm text-neutral-500">
        No activity yet.
      </p>
    )
  }

  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [editAmount, setEditAmount] = useState('')
  const [editBusy, setEditBusy] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  async function handleEditSave(id: string) {
    setEditError(null)
    setEditBusy(true)
    const amountPaise = Number(editAmount)
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      setEditError('Enter a positive amount')
      setEditBusy(false)
      return
    }
    try {
      await api.editSettlement(id, amountPaise)
      setEditingId(null)
      setEditAmount('')
      setEditError(null)
      onSettleChange()
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Failed to update')
      setEditBusy(false)
    }
  }

  async function handleDeleteConfirm(id: string) {
    try {
      await api.deleteSettlement(id)
      setDeletingId(null)
      onSettleChange()
    } catch {
      // Error surfaced by parent; row stays for retry
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <ul className="divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
      {activity.map((item) => {
        if (item.kind === 'expense') {
          const e = item.expense
          const payer = e.paidBy.id === me.id ? 'you' : friend.name
          const splitNote =
            e.splitMode === 'NONE'
              ? 'no split'
              : e.splitMode === 'CUSTOM'
                ? 'custom split'
                : 'split equally'
          return (
            <li key={`e-${e.id}`} className="px-4 py-3 text-sm">
              <p>
                <span className="font-semibold">
                  {e.addedBy.id === me.id ? 'You' : e.addedBy.name}
                </span>{' '}
                added “{e.title}” — {formatPaise(e.amountPaise)}, paid by{' '}
                {payer} ({splitNote})
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">
                {formatDate(item.at)}
              </p>
            </li>
          )
        }

        // item.kind === 'settlement'
        const s = item.settlement
        const isEditing = editingId === s.id
        const isDeleting = deletingId === s.id
        const isMine = s.addedBy.id === me.id

        // Only the person who recorded the settlement can edit/delete it
        if (!isMine) {
          return (
            <li key={`s-${s.id}`} className="px-4 py-3 text-sm">
              <p>
                <span className="font-semibold">
                  {s.addedBy.id === me.id ? 'You' : s.addedBy.name}
                </span>{' '}
                recorded repayment — {s.fromUser.id === me.id ? 'you' : s.fromUser.name} paid{' '}
                {s.toUser.id === me.id ? 'you' : s.toUser.name} {formatPaise(s.amountPaise)}
              </p>
              <p className="mt-0.5 text-xs text-neutral-500">{formatDate(item.at)}</p>
            </li>
          )
        }

        if (isDeleting) {
          return (
            <li key={`s-${s.id}`} className="px-4 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-red-700">
                    Delete this repayment? Balance will be recalculated.
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {formatDate(item.at)}
                  </p>
                </div>
                <div className="shrink-0 flex gap-1">
                  <button
                    type="button"
                    disabled={editBusy}
                    onClick={() => void handleDeleteConfirm(s.id)}
                    className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    Yes, delete
                  </button>
                  <button
                    type="button"
                    disabled={editBusy}
                    onClick={() => setDeletingId(null)}
                    className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </li>
          )
        }

        if (isEditing) {
          return (
            <li key={`s-${s.id}`} className="px-4 py-3 text-sm">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  handleEditSave(s.id)
                }}
                className="flex flex-col gap-2"
              >
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-500"
                  >
                    ₹
                  </span>
                  <input
                    id={`edit-settlement-${s.id}`}
                    type="text"
                    inputMode="decimal"
                    required
                    autoComplete="off"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    className="w-full rounded-lg border border-neutral-300 bg-white pl-7 pr-3 py-2 text-xs placeholder:text-neutral-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 tabular-nums"
                  />
                </div>
                {editError && (
                  <p className="mt-0.5 text-xs text-red-700">{editError}</p>
                )}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={editBusy}
                    className="flex-1 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    {editBusy ? 'Saving…' : 'Save'}
                  </button>
                  <button
                    type="button"
                    disabled={editBusy}
                    onClick={() => {
                      setEditingId(null)
                      setEditAmount('')
                      setEditError(null)
                    }}
                    className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    Cancel
                  </button>
                </div>
              </form>
              <p className="mt-0.5 text-xs text-neutral-500">{formatDate(item.at)}</p>
            </li>
          )
        }

        return (
          <li key={`s-${s.id}`} className="px-4 py-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p>
                  <span className="font-semibold">
                    {s.addedBy.id === me.id ? 'You' : s.addedBy.name}
                  </span>{' '}
                  recorded repayment — {s.fromUser.id === me.id ? 'you' : s.fromUser.name} paid{' '}
                  {s.toUser.id === me.id ? 'you' : s.toUser.name} {formatPaise(s.amountPaise)}
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">{formatDate(item.at)}</p>
              </div>
              <div className="shrink-0 flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(s.id)
                    setEditAmount((s.amountPaise / 100).toString())
                    setEditError(null)
                    setDeletingId(null)
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 active:scale-[.98] transition"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDeletingId(s.id)
                    setEditingId(null)
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 active:scale-[.98] transition"
                >
                  Delete
                </button>
              </div>
            </div>
          </li>
        )
      })}
    </ul>
  )
}
