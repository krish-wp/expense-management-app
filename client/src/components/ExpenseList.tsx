import { useState } from 'react'
import { type Expense, type User, formatPaise } from '../api'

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
    label: iPaid ? 'to get' : 'to pay',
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
      <p className="rounded border border-neutral-200 bg-white px-4 py-6 text-sm text-neutral-500">
        No expenses yet. Add one above.
      </p>
    )
  }

  return (
    <ul className="divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
      {expenses.map((e) => {
        const mine = e.addedBy.id === me.id
        const c = contribution(e, me)
        const confirming = confirmId === e.id
        return (
          <li key={e.id} className="px-4 py-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{e.title}</p>
                <p className="mt-0.5 text-neutral-600">
                  {formatPaise(e.amountPaise)} · {splitLabel(e, me, friend)}
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Added by {e.addedBy.id === me.id ? 'you' : e.addedBy.name} ·{' '}
                  {shortDate(e.createdAt)}
                </p>
              </div>
              <div className={`shrink-0 text-right ${c.color}`}>
                <p className="text-xs">{c.label}</p>
                <p className="font-medium">{formatPaise(c.amountPaise)}</p>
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
                      className="text-xs font-medium text-red-700 underline disabled:opacity-50"
                    >
                      {deletingId === e.id ? 'Deleting…' : 'Yes, delete'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      disabled={deletingId === e.id}
                      className="text-xs text-neutral-500 underline disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onEdit(e)}
                      className="text-xs text-neutral-600 underline"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(e.id)}
                      className="text-xs text-red-700 underline"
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
