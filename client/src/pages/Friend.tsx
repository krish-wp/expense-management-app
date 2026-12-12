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
import { useToast } from '../components/Toast'

export function Friend() {
  const { friendshipId = '' } = useParams()
  const { user } = useAuth()
  const { showToast } = useToast()

  // All hooks must be called unconditionally (React rules-of-hooks)
  const [friendship, setFriendship] = useState<Friendship | null>(null)
  const [balance, setBalance] = useState<Balance | null>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [showSettlement, setShowSettlement] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [friendshipLoading, setFriendshipLoading] = useState(true)
  const [balanceLoading, setBalanceLoading] = useState(true)
  const [expensesLoading, setExpensesLoading] = useState(true)

  const me = user!

  const loadFriendship = useCallback(async () => {
    try {
      setFriendshipLoading(true)
      const { friendship: f } = await api.getFriendship(friendshipId)
      setFriendship(f)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load friendship')
    } finally {
      setFriendshipLoading(false)
    }
  }, [friendshipId, showToast])

  const loadBalance = useCallback(async () => {
    try {
      setBalanceLoading(true)
      const bal = await api.getBalance(friendshipId)
      setBalance(bal)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load balance')
    } finally {
      setBalanceLoading(false)
    }
  }, [friendshipId, showToast])

  const loadExpenses = useCallback(async () => {
    try {
      setExpensesLoading(true)
      const exp = await api.listExpenses(friendshipId)
      setExpenses(exp.expenses)
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'Failed to load expenses')
    } finally {
      setExpensesLoading(false)
    }
  }, [friendshipId, showToast])

  useEffect(() => {
    if (!friendshipId) return
    loadFriendship()
    loadBalance()
    loadExpenses()
  }, [friendshipId, loadFriendship, loadBalance, loadExpenses])

  if (!user) return <Navigate to="/login" replace />

  const friend = friendship?.friend

  async function handleCreate(input: {
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
  }) {
    const optimisticExpense: Expense = {
      id: `temp-${Date.now()}`,
      friendshipId,
      title: input.title,
      amountPaise: input.amountPaise,
      paidBy: me,
      addedBy: me,
      splitMode: input.splitMode,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }

    setExpenses((prev) => [optimisticExpense, ...prev])
    setError(null)

    try {
      const result = await api.createExpense({
        friendshipId,
        ...input,
      })
      setExpenses((prev) =>
        prev.map((e) => (e.id === optimisticExpense.id ? result.expense : e)),
      )
      await loadBalance()
    } catch (err) {
      setExpenses((prev) => prev.filter((e) => e.id !== optimisticExpense.id))
      setError(err instanceof Error ? err.message : 'Failed to add expense')
      showToast('error', err instanceof Error ? err.message : 'Failed to add expense')
    }
  }

  async function handleSettlement(input: {
    fromUserId: string
    toUserId: string
    amountPaise: number
  }) {
    const prevBalance = balance
    const prevNet = balance?.netPaise ?? 0

    const fromMe = input.fromUserId === me.id
    const adjustment = input.amountPaise
    setBalance((b) => {
      const currentNet = b?.netPaise ?? 0
      const currentFriendshipId = b?.friendshipId ?? friendshipId
      return {
        friendshipId: currentFriendshipId,
        netPaise: fromMe ? currentNet - adjustment : currentNet + adjustment,
        youOwePaise: b?.youOwePaise ?? 0,
        friendOwesPaise: b?.friendOwesPaise ?? 0,
      }
    })

    setError(null)

    try {
      await api.createSettlement({ friendshipId, ...input })
      await loadBalance()
      setShowSettlement(false)
    } catch (err) {
      if (prevBalance) {
        setBalance({ ...prevBalance, netPaise: prevNet })
      }
      setError(err instanceof Error ? err.message : 'Failed to record repayment')
      showToast('error', err instanceof Error ? err.message : 'Failed to record repayment')
    }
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

      {friendship ? (
        <>
          <div className="mt-3 flex items-center gap-3">
            <Avatar name={friend!.name} size="lg" />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-semibold tracking-tight">
                {friend!.name}
              </h1>
              <p className="truncate text-sm text-neutral-500">{friend!.email}</p>
            </div>
          </div>

          {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

          <div className="mt-6">
            <BalanceCard
              balance={
                friendshipLoading || balanceLoading
                  ? null
                  : balance
              }
              onRecordRepayment={() => setShowSettlement(true)}
            />
          </div>

          {showSettlement && balance && !balanceLoading && (
            <div className="mt-4">
              <SettlementForm
                me={me}
                friend={friend!}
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
              <ExpenseForm me={me} friend={friend!} onSubmit={handleCreate} />
            </div>
            <div className="mt-4">
              <ExpenseList
                expenses={expensesLoading ? [] : expenses}
                me={me}
                friend={friend!}
              />
            </div>
          </section>
        </>
      ) : (
        <p className="mt-3 text-sm text-red-700">
          Friendship not found or not accessible.
        </p>
      )}
    </main>
  )
}
