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
import ExpenseForm from '../components/ExpenseForm'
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
    return { label: 'You get', amountPaise: amount, color: 'text-[#526832]' }
  }
  return { label: 'You pay', amountPaise: amount, color: 'text-[#8e4236]' }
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
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <Spinner />
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  if (error && !expense) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <div
          className="flex items-center justify-between gap-3 rounded-xl border border-[#8e4236]/20 bg-[#8e4236]/10 px-4 py-3 text-sm text-[#8e4236]"
          role="alert"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              setError(null)
              void load().catch((err) =>
                setError(err instanceof Error ? err.message : 'Failed to load'),
              )
            }}
            className="shrink-0 rounded-lg bg-[#8e4236] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#75362d] active:scale-[.98] transition"
          >
            Try again
          </button>
        </div>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-[#59604f] hover:bg-[#f1f0e9] hover:text-[#20231d]"
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Friends
        </Link>
      </main>
    )
  }

  if (!expense) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <Spinner />
      </main>
    )
  }

  if (!friendship) {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        <p className="text-sm text-red-700" role="alert">
          Expense not found or not accessible.
        </p>
        <Link
          to="/"
          className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-[#59604f] hover:bg-[#f1f0e9] hover:text-[#20231d]"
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
    if (!friendship) return
    setBusy(true)
    try {
      await api.deleteExpense(expenseId)
      navigate(`/friends/${friendship.id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete')
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <Link
        to={`/friends/${friendship.id}`}
        aria-label="Back to friend"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-[#59604f] hover:bg-[#f1f0e9] hover:text-[#20231d]"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {friend.name}
      </Link>

      {error && <p className="mt-3 rounded-xl border-0 bg-[#8e4236]/10 px-4 py-3 text-sm text-[#8e4236]" role="alert">{error}</p>}

      {editing ? (
        <div className="mt-4">
          <ExpenseForm
            me={user}
            friend={friend}
            expense={expense}
            onSubmit={handleUpdate}
            onCancel={() => setEditing(false)}
            tone="warm"
          />
        </div>
      ) : (
        <>
          <section className="mt-4 overflow-hidden rounded-[1.75rem] border border-[#e5e3db] bg-[#fffefa]">
            <div className="border-b border-[#eeece5] bg-[#f8f7f1] p-5 sm:p-7">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
                Expense details
              </p>
              <h1 className="mt-2 text-2xl font-semibold tracking-[-0.04em] sm:text-3xl">
                {expense.title}
              </h1>
              <p className="mt-3 font-display text-4xl font-semibold tracking-[-0.055em] tabular-nums text-[#405424] sm:text-5xl">
                {formatPaise(expense.amountPaise)}
              </p>
            </div>

            <div className="p-4 sm:p-6">
            <div className="flex items-center gap-3 rounded-xl border border-[#eeece5] bg-[#f8f7f1] px-3 py-3">
              <Avatar name={expense.paidBy.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-xs text-[#73766d]">Paid by</p>
                <p className="truncate text-sm font-semibold text-[#20231d]">
                  {expense.paidBy.id === user.id ? 'You' : expense.paidBy.name}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#73766d]">
                  {share.label}
                </p>
                <p className={`text-sm font-bold tabular-nums ${share.color}`}>
                  {formatPaise(share.amountPaise)}
                </p>
              </div>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-x-4 text-sm">
              <dt className="border-b border-[#eeece5] py-3 text-[#73766d]">Added by</dt>
              <dd className="border-b border-[#eeece5] py-3 text-right font-semibold text-[#20231d]">
                {expense.addedBy.id === user.id ? 'You' : expense.addedBy.name}
              </dd>
              <dt className="border-b border-[#eeece5] py-3 text-[#73766d]">Split</dt>
              <dd className="border-b border-[#eeece5] py-3 text-right font-semibold text-[#20231d]">
                {expense.splitMode === 'NONE'
                  ? 'No split'
                  : expense.splitMode === 'CUSTOM'
                    ? 'Custom split'
                    : 'Split equally'}
              </dd>
              <dt className="py-3 text-[#73766d]">Date</dt>
              <dd className="py-3 text-right font-semibold tabular-nums text-[#20231d]">
                {shortDate(expense.createdAt)}
              </dd>
            </dl>
            </div>
          </section>

          {mine && (
            <div className="mt-4 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="flex items-center gap-1.5 rounded-xl border border-[#d9d9d1] bg-white px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition"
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
                    className="rounded-xl bg-[#8e4236] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#75362d] active:scale-[.98] disabled:opacity-50 transition"
                  >
                    {busy ? 'Deleting…' : 'Yes, delete'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={busy}
                    className="rounded-xl border border-[#d9d9d1] bg-white px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#8e4236] hover:bg-[#8e4236]/10 active:scale-[.98] transition"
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
