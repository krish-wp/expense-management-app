import { useCallback, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import {
  api,
  type ActivityItem,
  type Balance,
  type Expense,
  type Friendship,
} from '../api'
import { useAuth } from '../auth'
import { ActivityList } from '../components/ActivityList'
import { BalanceCard } from '../components/BalanceCard'
import { ExpenseForm } from '../components/ExpenseForm'
import { ExpenseList } from '../components/ExpenseList'
import { SettlementForm } from '../components/SettlementForm'

export function Friend() {
  const { friendshipId = '' } = useParams()
  const { user, loading } = useAuth()

  const [friendship, setFriendship] = useState<Friendship | null>(null)
  const [balance, setBalance] = useState<Balance | null>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [activity, setActivity] = useState<ActivityItem[]>([])
  const [editing, setEditing] = useState<Expense | null>(null)
  const [showSettlement, setShowSettlement] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const [all, bal, exp, act] = await Promise.all([
      api.listFriendships('ACCEPTED'),
      api.getBalance(friendshipId),
      api.listExpenses(friendshipId),
      api.getActivity(friendshipId),
    ])
    setFriendship(all.friendships.find((f) => f.id === friendshipId) ?? null)
    setBalance(bal)
    setExpenses(exp.expenses)
    setActivity(act.activity)
  }, [friendshipId])

  useEffect(() => {
    if (!user || !friendshipId) return
    load().catch((err) =>
      setError(err instanceof Error ? err.message : 'Failed to load'),
    )
  }, [user, friendshipId, load])

  if (loading) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-sm text-neutral-500">
        Loading…
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  if (error && !friendship) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16">
        <Link to="/" className="text-sm underline">
          ← Friends
        </Link>
        <p className="mt-4 text-sm text-red-700">{error}</p>
      </main>
    )
  }

  if (!friendship) {
    return (
      <main className="mx-auto max-w-lg px-4 py-16 text-sm text-neutral-500">
        Loading…
      </main>
    )
  }

  const friend = friendship.friend

  async function handleCreate(input: {
    title: string
    amountPaise: number
    paidById: string
  }) {
    await api.createExpense({ friendshipId, ...input })
    setError(null)
    await load()
  }

  async function handleUpdate(input: {
    title: string
    amountPaise: number
    paidById: string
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
    <main className="mx-auto max-w-lg px-4 py-16">
      <Link to="/" className="text-sm underline">
        ← Friends
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight">{friend.name}</h1>
      <p className="mt-1 text-sm text-neutral-600">{friend.email}</p>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}

      <div className="mt-6">
        <BalanceCard
          balance={balance}
          friendName={friend.name}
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
        <h2 className="text-sm font-medium">Expenses</h2>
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
            onEdit={setEditing}
            onDelete={handleDelete}
            deletingId={deletingId}
          />
        </div>
      </section>

      <section className="mt-8">
        <h2 className="text-sm font-medium">Activity</h2>
        <div className="mt-3">
          <ActivityList activity={activity} me={user} />
        </div>
      </section>
    </main>
  )
}
