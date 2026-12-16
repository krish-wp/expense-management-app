import { ArrowRight, Receipt } from 'lucide-react'
import { Link } from 'react-router-dom'
import { type Expense, type User, formatPaise } from '../api'
import { Avatar } from './Avatar'
import { EmptyState } from './EmptyState'

type Props = {
  expenses: Expense[]
  me: User
  friend: User
}

function splitLabel(e: Expense, me: User, friend: User): string {
  const payer = e.paidBy.id === me.id ? 'you' : friend.name
  if (e.splitMode === 'NONE') {
    return `no split · paid by ${payer}`
  }
  if (e.splitMode === 'CUSTOM') {
    return `custom split · paid by ${payer}`
  }
  return `split equally · paid by ${payer}`
}

/** Viewer's share: what they get back (+) or pay (−) from this expense. */
function contribution(e: Expense, me: User) {
  const iPaid = e.paidBy.id === me.id
  const amount =
    e.splitMode === 'NONE'
      ? e.amountPaise
      : e.splitMode === 'CUSTOM'
        ? (e.otherSharePaise ?? 0)
        : Math.floor(e.amountPaise / 2)

  return {
    label: iPaid ? 'You get' : 'You pay',
    amountPaise: amount,
    color: iPaid ? 'text-green-700' : 'text-red-700',
    bg: iPaid ? 'bg-green-50' : 'bg-red-50',
  }
}

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function ExpenseList({ expenses, me, friend }: Props) {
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
        const c = contribution(e, me)
        return (
          <li
            key={e.id}
            className="border-t border-neutral-100 first:border-t-0"
          >
            <Link
              to={`/expenses/${e.id}`}
              className="group flex items-center gap-3 px-4 py-3.5 hover:bg-neutral-50 transition-colors"
            >
              <Avatar
                name={e.paidBy.name}
                size="sm"
                ariaLabel={`Paid by ${e.paidBy.name}`}
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">
                  {e.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-neutral-500 tabular-nums">
                  {formatPaise(e.amountPaise)} · {splitLabel(e, me, friend)}
                </p>
                <p className="mt-0.5 truncate text-xs text-neutral-500">
                  Added by{' '}
                  {e.addedBy.id === me.id ? 'you' : e.addedBy.name} ·{' '}
                  {shortDate(e.createdAt)}
                </p>
              </div>
              <div
                className={`shrink-0 flex items-center gap-1.5 text-right ${c.color}`}
              >
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${c.bg}`}>
                  {c.label}
                </span>
                <p className="text-sm font-bold tabular-nums leading-none">
                  {formatPaise(c.amountPaise)}
                </p>
              </div>
              <ArrowRight
                size={16}
                aria-hidden="true"
                className="shrink-0 text-neutral-400 transition-transform group-hover:translate-x-0.5 group-hover:text-indigo-500"
              />
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
