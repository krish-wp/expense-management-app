import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react'
import {
  api,
  formatPaise,
  type Expense,
  type Friendship,
  type SplitMode,
  type User,
} from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { ExpenseForm } from '../components/ExpenseForm'
import { Spinner } from '../components/Spinner'

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function shareFor(expense: Expense, me: User) {
  const iPaid = expense.paidBy.id === me.id
  const amount =
    expense.splitMode === 'NONE'
      ? expense.amountPaise
      : expense.splitMode === 'CUSTOM'
        ? (expense.otherSharePaise ?? 0)
        : Math.floor(expense.amountPaise / 2)
  if (iPaid) {
    return { label: 'You get', amountPaise: amount, color: 'text-green-700' }
  }
  return { label: 'You pay', amountPaise: amount, color: 'text-red-700' }
}

export function ExpenseDetail() {
  const { expenseId = '' } = useParams()
  const { user, loading } = useAuth()
  const navigate = useNavigate()

  const [expense, setExpense] = useState<Expense | null>(null)
  const [friendship, setFriendship] = useState<Friendship | null>(null)
  const [editing, setEditing] = useState(false)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Drop stale data when the route id changes — show a placeholder, not
  // the previous expense, while the next one loads.
  const idRef = useRef(expenseId)
  useLayoutEffect(() => {
    idRef.current = expenseId
  }, [expenseId])
  const [prevExpenseId, setPrevExpenseId] = useState(expenseId)
  if (prevExpenseId !== expenseId) {
    setPrevExpenseId(expenseId)
    setExpense(null)
    setFriendship(null)
    setError(null)
    setEditing(false)
    setConfirmingDelete(false)
  }

  const load = useCallback(async () => {
    const id = expenseId
    const { expense: e } = await api.getExpense(id)
    if (idRef.current !== id) return
    const all = await api.listFriendships('ACCEPTED')
    if (idRef.current !== id) return
    setExpense(e)
    setFriendship(
      all.friendships.find((f) => f.id === e.friendshipId) ?? null,
    )
  }, [expenseId])

  useEffect(() => {
    if (!user || !expenseId) return
    load().catch((err) =>
      setError(err instanceof Error ? err.message : 'Failed to load'),
    )
  }, [user, expenseId, load])

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-24">
        <Spinner />
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  if (error && !expense) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-24">
        <p className="text-sm text-red-700">{error}</p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Friends
        </Link>
      </main>
    )
  }

  if (!expense) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-24">
        <Spinner />
      </main>
    )
  }

  if (!friendship) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-24">
        <p className="text-sm text-red-700" role="alert">
          Expense not found or not accessible.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Friends
        </Link>
      </main>
    )
  }

  const friend = friendship.friend
  const mine = expense.addedBy.id === user.id
  const share = shareFor(expense, user)

  async function handleUpdate(input: {
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
    otherSharePaise?: number
  }) {
    setBusy(true)
    try {
      await api.updateExpense(expenseId, input)
      setError(null)
      setEditing(false)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    setBusy(true)
    try {
      await api.deleteExpense(expenseId)
      navigate(`/friends/${friendship!.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete')
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-24">
      <Link
        to={`/friends/${friendship.id}`}
        aria-label="Back to friend"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {friend.name}
      </Link>

      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

      {editing ? (
        <div className="mt-4">
          <ExpenseForm
            me={user}
            friend={friend}
            expense={expense}
            onSubmit={handleUpdate}
            onCancel={() => setEditing(false)}
          />
        </div>
      ) : (
        <>
          <section className="mt-4 rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-card">
            <p className="text-xs font-semibold text-neutral-500">
              Expense
            </p>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold tracking-tight">
              {expense.title}
            </h1>
            <p className="mt-2 text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
              {formatPaise(expense.amountPaise)}
            </p>

            <div className="mt-4 flex items-center gap-3 rounded-lg bg-neutral-50 px-3 py-2.5">
              <Avatar name={expense.paidBy.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-neutral-500">Paid by</p>
                <p className="truncate text-sm font-semibold">
                  {expense.paidBy.id === user.id ? 'You' : expense.paidBy.name}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-neutral-500">
                  {share.label}
                </p>
                <p className={`text-sm font-bold tabular-nums ${share.color}`}>
                  {formatPaise(share.amountPaise)}
                </p>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-y-3 text-sm">
              <dt className="text-neutral-500">Added by</dt>
              <dd className="text-right font-semibold">
                {expense.addedBy.id === user.id ? 'You' : expense.addedBy.name}
              </dd>
              <dt className="text-neutral-500">Split</dt>
              <dd className="text-right font-semibold">
                {expense.splitMode === 'NONE'
                  ? 'No split'
                  : expense.splitMode === 'CUSTOM'
                    ? 'Custom split'
                    : 'Split equally'}
              </dd>
              <dt className="text-neutral-500">Date</dt>
              <dd className="text-right font-bold tabular-nums">
                {shortDate(expense.createdAt)}
              </dd>
            </dl>
          </section>

          {mine && (
            <div className="mt-4 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] transition"
              >
                <Pencil size={15} aria-hidden="true" />
                Edit
              </button>
              {confirmingDelete ? (
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={busy}
                    className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    {busy ? 'Deleting…' : 'Yes, delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={busy}
                    className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 active:scale-[.98] transition"
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Delete
                </button>
              )}
            </div>
          )}
        </>
      )}
    </main>
  )
}
