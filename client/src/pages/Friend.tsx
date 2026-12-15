import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, History, UserMinus } from 'lucide-react'
import {
  api,
  formatPaise,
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
import { Skeleton } from '../components/Skeleton'
import { Spinner } from '../components/Spinner'
import { useToast } from '../components/Toast'
import { useAutoRefresh } from '../hooks/useAutoRefresh'

export function Friend() {
  const { friendshipId = '' } = useParams()
  const { user, loading } = useAuth()
  const { showToast } = useToast()
  const navigate = useNavigate()

  // All hooks must be called unconditionally (React rules-of-hooks)
  const [friendship, setFriendship] = useState<Friendship | null>(null)
  const [balance, setBalance] = useState<Balance | null>(null)
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [showSettlement, setShowSettlement] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [friendshipLoading, setFriendshipLoading] = useState(true)
  const [balanceLoading, setBalanceLoading] = useState(true)
  const [expensesLoading, setExpensesLoading] = useState(true)
  const [confirmingRemove, setConfirmingRemove] = useState(false)
  const [removeBusy, setRemoveBusy] = useState(false)

  // Drop stale data the moment the route id changes — never render the
  // previous friendship (or its errors) while the next one loads.
  const idRef = useRef(friendshipId)
  // Timestamp of our last successful mutation; background refreshes that
  // started before it hold a pre-mutation snapshot and must be discarded.
  const mutationStampRef = useRef(0)
  useLayoutEffect(() => {
    idRef.current = friendshipId
  }, [friendshipId])
  const [prevFriendshipId, setPrevFriendshipId] = useState(friendshipId)
  if (prevFriendshipId !== friendshipId) {
    setPrevFriendshipId(friendshipId)
    setFriendship(null)
    setBalance(null)
    setExpenses([])
    setError(null)
    setShowSettlement(false)
    setFriendshipLoading(true)
    setBalanceLoading(true)
    setExpensesLoading(true)
    setConfirmingRemove(false)
    setRemoveBusy(false)
  }

  const me = user!

  const loadFriendship = useCallback(async () => {
    const id = friendshipId
    try {
      setFriendshipLoading(true)
      const { friendship: f } = await api.getFriendship(id)
      if (idRef.current !== id) return
      setFriendship(f)
    } catch (err) {
      if (idRef.current !== id) return
      showToast('error', err instanceof Error ? err.message : 'Failed to load friendship')
    } finally {
      if (idRef.current === id) setFriendshipLoading(false)
    }
  }, [friendshipId, showToast])

  const loadBalance = useCallback(async () => {
    const id = friendshipId
    try {
      setBalanceLoading(true)
      const bal = await api.getBalance(id)
      if (idRef.current !== id) return
      setBalance(bal)
    } catch (err) {
      if (idRef.current !== id) return
      showToast('error', err instanceof Error ? err.message : 'Failed to load balance')
    } finally {
      if (idRef.current === id) setBalanceLoading(false)
    }
  }, [friendshipId, showToast])

  const loadExpenses = useCallback(async () => {
    const id = friendshipId
    try {
      setExpensesLoading(true)
      const exp = await api.listExpenses(id)
      if (idRef.current !== id) return
      setExpenses(exp.expenses)
    } catch (err) {
      if (idRef.current !== id) return
      showToast('error', err instanceof Error ? err.message : 'Failed to load expenses')
    } finally {
      if (idRef.current === id) setExpensesLoading(false)
    }
  }, [friendshipId, showToast])

  useEffect(() => {
    if (!user || !friendshipId) return
    loadFriendship()
    loadBalance()
    loadExpenses()
  }, [user, friendshipId, loadFriendship, loadBalance, loadExpenses])

  // Background freshness: when the friend adds an expense or records a
  // repayment on their device, pick it up here within ~10s (and instantly
  // on app refocus). Silent — never toggles loading spinners.
  const refresh = useCallback(() => {
    const id = friendshipId
    if (!user || !id) return
    const startedAt = Date.now()
    void Promise.allSettled([api.getBalance(id), api.listExpenses(id)]).then(
      ([bal, exp]) => {
        if (idRef.current !== id) return
        if (startedAt < mutationStampRef.current) return
        if (bal.status === 'fulfilled') setBalance(bal.value)
        if (exp.status === 'fulfilled') setExpenses(exp.value.expenses)
      },
    )
  }, [user, friendshipId])
  useAutoRefresh(refresh)

  if (loading) return <Spinner />
  if (!user) return <Navigate to="/login" replace />

  const friend = friendship?.friend

  async function handleCreate(input: {
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
    otherSharePaise?: number
  }) {
    const optimisticExpense: Expense = {
      id: `temp-${Date.now()}`,
      friendshipId,
      title: input.title,
      amountPaise: input.amountPaise,
      paidBy: input.paidById === me.id ? me : friendship?.friend ?? me,
      addedBy: me,
      splitMode: input.splitMode,
      otherSharePaise: input.otherSharePaise ?? null,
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
      mutationStampRef.current = Date.now()
      setExpenses((prev) =>
        prev.map((e) => (e.id === optimisticExpense.id ? result.expense : e)),
      )
      await loadBalance()
    } catch (err) {
      setExpenses((prev) => prev.filter((e) => e.id !== optimisticExpense.id))
      setError(err instanceof Error ? err.message : 'Failed to add expense')
      showToast('error', err instanceof Error ? err.message : 'Failed to add expense')
      throw err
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
      const netPaise = fromMe
        ? currentNet + adjustment
        : currentNet - adjustment
      return {
        friendshipId: currentFriendshipId,
        netPaise,
        youOwePaise: netPaise < 0 ? -netPaise : 0,
        friendOwesPaise: netPaise > 0 ? netPaise : 0,
      }
    })

    setError(null)

    try {
      await api.createSettlement({ friendshipId, ...input })
      mutationStampRef.current = Date.now()
      await loadBalance()
      setShowSettlement(false)
    } catch (err) {
      if (prevBalance) {
        setBalance({ ...prevBalance, netPaise: prevNet })
      }
      setError(err instanceof Error ? err.message : 'Failed to record repayment')
      showToast('error', err instanceof Error ? err.message : 'Failed to record repayment')
      throw err
    }
  }

  async function handleRemove() {
    setRemoveBusy(true)
    try {
      await api.removeFriend(friendshipId)
      mutationStampRef.current = Date.now()
      showToast('success', `${friend!.name} removed`)
      navigate('/')
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to remove friend',
      )
      setRemoveBusy(false)
      setConfirmingRemove(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-8 sm:px-6 pb-24">
      <Link
        to="/"
        aria-label="Back to friends"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Friends
      </Link>

      {friendship ? (
        <>
          <div className="mt-3 flex items-center gap-3">
            <Avatar name={friend!.name} size="lg" />
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold tracking-tight">
                {friend!.name}
              </h1>
              <p className="truncate text-sm text-neutral-500">{friend!.email}</p>
            </div>
          </div>

          {error && <p className="mt-3 text-sm text-red-700">{error}</p>}

          <div className="mt-6">
            <BalanceCard
              balance={balance}
              loading={friendshipLoading || balanceLoading}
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
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-neutral-500">
                Expenses
              </h2>
              <Link
                to={`/friends/${friendshipId}/activity`}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50 active:scale-[.98] transition"
              >
                <History size={14} aria-hidden="true" />
                Activity
              </Link>
            </div>
            <div className="mt-3">
              <ExpenseForm me={me} friend={friend!} onSubmit={handleCreate} />
            </div>
            <div className="mt-4">
              {expensesLoading ? (
                <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white p-4 shadow-card">
                  <div className="space-y-4">
                    <Skeleton width="75%" height="18px" />
                    <Skeleton width="45%" height="14px" />
                    <Skeleton width="75%" height="18px" />
                    <Skeleton width="45%" height="14px" />
                  </div>
                </div>
              ) : (
                <ExpenseList
                  expenses={expenses}
                  me={me}
                  friend={friend!}
                />
              )}
            </div>
          </section>

          <section className="mt-8">
            <h2 className="text-sm font-semibold text-neutral-500">
              Connection
            </h2>
            <div className="mt-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-card">
              <p className="text-sm text-neutral-500">
                Removing {friend!.name} permanently deletes your shared expense
                history and balances with them.
              </p>
              {balance && balance.netPaise !== 0 && (
                <p className="mt-1.5 text-sm text-red-700">
                  You still have an unsettled balance of{' '}
                  <span className="font-bold tabular-nums">
                    {formatPaise(Math.abs(balance.netPaise))}
                  </span>
                  .
                </p>
              )}
              {confirmingRemove ? (
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={removeBusy}
                    className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    {removeBusy ? 'Removing…' : 'Yes, remove'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingRemove(false)}
                    disabled={removeBusy}
                    className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingRemove(true)}
                  className="mt-3 flex items-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 active:scale-[.98] transition"
                >
                  <UserMinus size={15} aria-hidden="true" />
                  Remove friend
                </button>
              )}
            </div>
          </section>
        </>
      ) : friendshipLoading ? (
        <div className="mt-3 space-y-6" aria-hidden="true">
          <div className="flex items-center gap-3">
            <Skeleton className="shrink-0" width="48px" height="48px" radius="full" />
            <div className="space-y-2">
              <Skeleton width="160px" height="28px" />
              <Skeleton width="220px" height="16px" />
            </div>
          </div>
          <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-card">
            <div className="space-y-3">
              <Skeleton width="35%" height="14px" />
              <Skeleton width="60%" height="44px" />
            </div>
            <div className="mt-4 h-px bg-neutral-200" />
            <div className="mt-4">
              <Skeleton width="160px" height="40px" radius="sm" />
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white p-4 shadow-card">
            <div className="space-y-4">
              <Skeleton width="75%" height="18px" />
              <Skeleton width="45%" height="14px" />
              <Skeleton width="75%" height="18px" />
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-sm text-red-700">
            Friendship not found or not accessible.
          </p>
          <Link
            to="/"
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Friends
          </Link>
        </div>
      )}
    </main>
  )
}
