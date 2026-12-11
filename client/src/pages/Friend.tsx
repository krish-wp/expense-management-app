import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import {
  api,
  type Balance,
  type Expense,
  type Friendship,
  type SplitMode,
} from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { BalanceCard } from '../components/BalanceCard'
import { ExpenseForm } from '../components/ExpenseForm'
import { ExpenseList } from '../components/ExpenseList'
import { SettlementForm } from '../components/SettlementForm'
import { Spinner } from '../components/Spinner'

export function Friend() {
  const { friendshipId = '' } = useParams()
  const { user, loading } = useAuth()

  const [friendship, setFriendship] = useState<Friendship | null>(null)
  const [balance, setBalance] = useState<Balance | null>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [editing, setEditing] = useState<Expense | null>(null)
  const [showSettlement, setShowSettlement] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [all, bal, exp] = await Promise.all([
      api.listFriendships('ACCEPTED'),
      api.getBalance(friendshipId),
      api.listExpenses(friendshipId),
    ])
    setFriendship(all.friendships.find((f) => f.id === friendshipId) ?? null)
    setBalance(bal)
    setExpenses(exp.expenses)
  }, [friendshipId])

  useEffect(() => {
    if (!user || !friendshipId) return
    load().catch((err) =>
      setError(err instanceof Error ? err.message : 'Failed to load'),
    )
  }, [user, friendshipId, load])

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <Spinner />
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  if (error && !friendship) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <p className="text-sm text-red-700">{error}</p>
      </main>
    )
  }

  if (!friendship) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
        <Spinner />
      </main>
    )
  }

  const friend = friendship.friend

  async function handleCreate(input: {
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
  }) {
    await api.createExpense({ friendshipId, ...input })
    setError(null)
    await load()
  }

  async function handleUpdate(input: {
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
  }) {
    if (!editing) return
    await api.updateExpense(editing.id, input)
    setEditing(null)
    setError(null)
    await load()
  }

  async function handleDelete(expense: Expense) {
    setDeletingId(expense.id)
    try {
      await api.deleteExpense(expense.id)
      setError(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete')
    } finally {
      setDeletingId(null)
    }
  }

  async function handleSettlement(input: {
    fromUserId: string
    toUserId: string
    amountPaise: number
  }) {
    await api.createSettlement({ friendshipId, ...input })
    setError(null)
    await load()
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6">
      <Link
        to="/"
        aria-label="Back to friends"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-medium text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Friends
      </Link>

      <div className="mt-3 flex items-center gap-3">
        <Avatar name={friend.name} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-tight">
            {friend.name}
          </h1>
          <p className="truncate text-sm text-neutral-500">{friend.email}</p>
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

      <div className="mt-6">
        <BalanceCard
          balance={balance}
          onRecordRepayment={() => setShowSettlement(true)}
        />
      </div>

      {showSettlement && balance && (
        <div className="mt-4">
          <SettlementForm
            me={user}
            friend={friend}
            netPaise={balance.netPaise}
            onSubmit={handleSettlement}
            onCancel={() => setShowSettlement(false)}
          />
        </div>
      )}

      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">
          Expenses
        </h2>
        <div className="mt-3">
          {editing ? (
            <ExpenseForm
              me={user}
              friend={friend}
              expense={editing}
              onSubmit={handleUpdate}
              onCancel={() => setEditing(null)}
            />
          ) : (
            <ExpenseForm me={user} friend={friend} onSubmit={handleCreate} />
          )}
        </div>
        <div className="mt-4">
          <ExpenseList
            expenses={expenses}
            me={user}
            friend={friend}
            onEdit={setEditing}
            onDelete={handleDelete}
            deletingId={deletingId}
          />
        </div>
      </section>
    </main>
  )
}
