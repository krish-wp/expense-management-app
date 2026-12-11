import { type Expense, type User, formatPaise } from '../api'

type Props = {
  expenses: Expense[]
  me: User
  onEdit: (expense: Expense) => void
  onDelete: (expense: Expense) => void
  deletingId?: string | null
}

export function ExpenseList({ expenses, me, onEdit, onDelete, deletingId }: Props) {
  if (expenses.length === 0) {
    return (
      <p className="rounded border border-neutral-200 bg-white px-4 py-6 text-sm text-neutral-500">
        No expenses yet.
      </p>
    )
  }

  return (
    <ul className="divide-y divide-neutral-200 rounded border border-neutral-200 bg-white">
      {expenses.map((e) => {
        const mine = e.addedBy.id === me.id
        return (
          <li key={e.id} className="px-4 py-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{e.title}</p>
                <p className="mt-0.5 text-neutral-600">
                  {e.paidBy.id === me.id ? 'You' : e.paidBy.name} paid{' '}
                  {formatPaise(e.amountPaise)}
                </p>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Added by {e.addedBy.id === me.id ? 'you' : e.addedBy.name} ·{' '}
                  {new Date(e.createdAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              </div>
              {mine && (
                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => onEdit(e)}
                    className="text-neutral-600 underline"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(e)}
                    disabled={deletingId === e.id}
                    className="text-red-700 underline disabled:opacity-50"
                  >
                    {deletingId === e.id ? 'Deleting…' : 'Delete'}
                  </button>
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
