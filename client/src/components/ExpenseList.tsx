import { useState } from 'react'
import { ArrowRight, Receipt } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  type ActivityItem,
  type Expense,
  type Settlement,
  type User,
  formatPaise,
} from '../api'
import { Avatar } from './Avatar'
import { EmptyState } from './EmptyState'
import {
  SettlementConfirm,
  SettlementDisplay,
  SettlementEdit,
} from './ActivityRow'

type Props = {
  expenses: Expense[]
  settlements: Settlement[]
  me: User
  friend: User
  onSettlementEdit: (id: string, amountPaise: number) => Promise<void>
  onSettlementDelete: (id: string) => Promise<void>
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
    color: iPaid ? 'text-[#405424]' : 'text-[#8e4236]',
    bg: iPaid ? 'bg-[#526832]/10' : 'bg-[#8e4236]/10',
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
  settlements,
  me,
  friend,
  onSettlementEdit,
  onSettlementDelete,
}: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  const entries: ActivityItem[] = [
    ...expenses.map(
      (expense) =>
        ({ kind: 'expense' as const, at: expense.createdAt, expense }),
    ),
    ...settlements
      .filter((settlement) => settlement.status === 'CONFIRMED')
      .map(
        (settlement) =>
          ({ kind: 'settlement' as const, at: settlement.createdAt, settlement }),
      ),
  ].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))

  async function handleEditSave(id: string, amountPaise: number) {
    setEditError(null)
    setBusy(true)
    try {
      await onSettlementEdit(id, amountPaise)
      setEditingId(null)
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Failed to update repayment',
      )
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteConfirm(id: string) {
    setBusy(true)
    try {
      await onSettlementDelete(id)
      setDeletingId(null)
    } catch {
      setDeletingId(null)
    } finally {
      setBusy(false)
    }
  }

  if (entries.length === 0) {
    return (
      <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
        <EmptyState
          icon={Receipt}
          title="No expenses yet"
          hint="Add one above to start tracking."
        />
      </div>
    )
  }

  return (
    <ul className="divide-y divide-[#eeece5] overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
      {entries.map((entry) => {
        if (entry.kind === 'expense') {
          const e = entry.expense
          const c = contribution(e, me)
          return (
            <li key={`e-${e.id}`}>
              <Link
                to={`/expenses/${e.id}`}
                className="group flex items-center gap-3 px-4 py-4 transition-colors hover:bg-[#f8f7f1] active:bg-[#f1f0e9] sm:px-5"
              >
                <Avatar
                  name={e.paidBy.name}
                  size="sm"
                  ariaLabel={`Paid by ${e.paidBy.name}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#20231d]">{e.title}</p>
                  <p className="mt-0.5 truncate text-xs text-[#73766d] tabular-nums">
                    {formatPaise(e.amountPaise)} · {splitLabel(e, me, friend)}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#73766d]">
                    Added by{' '}
                    {e.addedBy.id === me.id ? 'you' : e.addedBy.name} ·{' '}
                    {shortDate(e.createdAt)}
                  </p>
                </div>
                <div
                  className={`shrink-0 flex flex-col items-end gap-1 text-right sm:flex-row sm:items-center sm:gap-1.5 ${c.color}`}
                >
                  <span
                    className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.bg}`}
                  >
                    {c.label}
                  </span>
                  <p className="whitespace-nowrap text-sm font-bold tabular-nums leading-none">
                    {formatPaise(c.amountPaise)}
                  </p>
                </div>
                <ArrowRight
                  size={16}
                  aria-hidden="true"
                  className="shrink-0 text-[#aaa99f] transition-transform group-hover:translate-x-0.5 group-hover:text-[#59604f]"
                />
              </Link>
            </li>
          )
        }

        const s = entry.settlement

        if (editingId === s.id) {
          return (
            <SettlementEdit
              key={`s-${s.id}`}
              id={s.id}
              currentAmountPaise={s.amountPaise}
              onSave={(amountPaise) => void handleEditSave(s.id, amountPaise)}
              onCancel={() => {
                setEditingId(null)
                setEditError(null)
              }}
              busy={busy}
              error={editError}
              tone="warm"
            />
          )
        }

        if (deletingId === s.id) {
          return (
            <SettlementConfirm
              key={`s-${s.id}`}
              onConfirm={() => void handleDeleteConfirm(s.id)}
              onCancel={() => setDeletingId(null)}
              busy={busy}
              tone="warm"
            />
          )
        }

        return (
          <SettlementDisplay
            key={`s-${s.id}`}
            item={entry}
            me={me}
            onEdit={() => {
              setEditingId(s.id)
              setEditError(null)
              setDeletingId(null)
            }}
            onDelete={() => setDeletingId(s.id)}
            tone="warm"
          />
        )
      })}
    </ul>
  )
}
