import { useState } from 'react'
import { Receipt } from 'lucide-react'
import { type Expense, type User, formatPaise } from '../api'
import { Avatar } from './Avatar'
import { EmptyState } from './EmptyState'

type Props = {
  expenses: Expense[]
  me: User
  friend: User
  onEdit: (expense: Expense) => void
  onDelete: (expense: Expense) => void
  deletingId?: string | null
}

function splitLabel(e: Expense, me: User, friend: User): string {
  const payer = e.paidBy.id === me.id ? 'you' : friend.name
  if (e.splitMode === 'NONE') {
    return `no split · paid by ${payer}`
  }
  return `split equally · paid by ${payer}`
}

/** Viewer's share: what they get back (+) or pay (−) from this expense. */
function contribution(e: Expense, me: User) {
  const iPaid = e.paidBy.id === me.id
  const amount =
    e.splitMode === 'NONE'
      ? e.amountPaise
      : Math.floor(e.amountPaise / 2)

  return {
    label: iPaid ? 'You get' : 'You pay',
    amountPaise: amount,
    color: iPaid ? 'text-green-700' : 'text-red-700',
  }
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function ExpenseList({
  expenses,
  me,
  friend,
  onEdit,
  onDelete,
  deletingId,
}: Props) {
  const [confirmId, setConfirmId] = useState<string | null>(null)

  if (expenses.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white shadow-card">
        <EmptyState
          icon={Receipt}
          title="No expenses yet"
          hint="Add one above to start tracking."
        />
      </div>
    )
  }

  return (
    <ul className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-card">
      {expenses.map((e) => {
        const mine = e.addedBy.id === me.id
        const c = contribution(e, me)
        const confirming = confirmId === e.id
        return (
          <li
            key={e.id}
            className="border-t border-neutral-100 px-4 py-3.5 first:border-t-0 hover:bg-neutral-50 transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 gap-3">
                <Avatar name={e.paidBy.name} size="sm" className="mt-0.5" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{e.title}</p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    {splitLabel(e, me, friend)}
                  </p>
                  <p className="mt-0.5 text-xs text-neutral-500">
                    Added by {e.addedBy.id === me.id ? 'you' : e.addedBy.name} ·{' '}
                    {shortDate(e.createdAt)}
                  </p>
                </div>
              </div>
              <div className={`shrink-0 text-right ${c.color}`}>
                <p className="text-xs">{c.label}</p>
                <p className="text-sm font-medium tabular-nums">
                  {formatPaise(e.amountPaise)}
                </p>
                <p className="text-xs tabular-nums">{formatPaise(c.amountPaise)}</p>
              </div>
            </div>
            {mine && (
              <div className="mt-2 flex items-center gap-3 border-t border-neutral-100 pt-2">
                {confirming ? (
                  <>
                    <span className="text-xs text-neutral-600">
                      Delete “{e.title}”?
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmId(null)
                        onDelete(e)
                      }}
                      disabled={deletingId === e.id}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 transition"
                    >
                      {deletingId === e.id ? 'Deleting…' : 'Yes, delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      disabled={deletingId === e.id}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-neutral-500 hover:bg-neutral-100 disabled:opacity-50 transition"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit(e)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-neutral-600 hover:bg-neutral-100 transition"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(e.id)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition"
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
