import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  History,
  Plus,
  Receipt,
  UserMinus,
} from 'lucide-react';
import {
  api,
  formatPaise,
  type Balance,
  type Expense,
  type Friendship,
  type Settlement,
  type SettlementMethod,
  type SplitMode,
} from '../api';
import { useAuth } from '../auth';
import { Avatar } from '../components/Avatar';
import { BalanceCard } from '../components/BalanceCard';
import { ExpenseSheet } from '../components/ExpenseSheet';
import { ExpenseList } from '../components/ExpenseList';
import { EmptyState } from '../components/EmptyState';
import { PendingSettlement } from '../components/PendingSettlement';
import { SettleToZeroCelebration } from '../components/SettleToZeroCelebration';
import { SettleUpModal } from '../components/SettleUpModal';
import { Skeleton } from '../components/Skeleton';
import { Spinner } from '../components/Spinner';
import { useToast } from '../components/Toast';
import { useAutoRefresh } from '../hooks/useAutoRefresh';
import { useFriendshipEvents } from '../hooks/useFriendshipEvents';

export function Friend() {
  const { friendshipId = '' } = useParams();
  const { user, loading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [friendship, setFriendship] = useState<Friendship | null>(null);
  const [balance, setBalance] = useState<Balance | null>(null);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [friendshipLoading, setFriendshipLoading] = useState(true);
  const [balanceLoading, setBalanceLoading] = useState(true);
  const [expensesLoading, setExpensesLoading] = useState(true);
  const [loadingMoreExpenses, setLoadingMoreExpenses] = useState(false);
  const [settlementsLoading, setSettlementsLoading] = useState(true);
  const [nextExpenseCursor, setNextExpenseCursor] = useState<string | null>(
    null,
  );
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [removeBusy, setRemoveBusy] = useState(false);
  const [settleOpen, setSettleOpen] = useState(false);
  const [celebrateOpen, setCelebrateOpen] = useState(false);
  const [pendingBusyId, setPendingBusyId] = useState<string | null>(null);
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);

  const idRef = useRef(friendshipId);
  const mutationStampRef = useRef(0);
  useLayoutEffect(() => {
    idRef.current = friendshipId;
  }, [friendshipId]);
  const [prevFriendshipId, setPrevFriendshipId] = useState(friendshipId);
  if (prevFriendshipId !== friendshipId) {
    setPrevFriendshipId(friendshipId);
    setFriendship(null);
    setBalance(null);
    setExpenses([]);
    setSettlements([]);
    setError(null);
    setFriendshipLoading(true);
    setBalanceLoading(true);
    setExpensesLoading(true);
    setSettlementsLoading(true);
    setConfirmingRemove(false);
    setRemoveBusy(false);
    setSettleOpen(false);
    setPendingBusyId(null);
    setExpenseSheetOpen(false);
  }

  const loadFriendship = useCallback(async () => {
    const id = friendshipId;
    try {
      setFriendshipLoading(true);
      setError(null);
      const { friendship: f } = await api.getFriendship(id);
      if (idRef.current !== id) return;
      setFriendship(f);
    } catch (err) {
      if (idRef.current !== id) return;
      setError(err instanceof Error ? err.message : 'Failed to load friendship');
    } finally {
      if (idRef.current === id) setFriendshipLoading(false);
    }
  }, [friendshipId]);

  const loadBalance = useCallback(
    async (silent = false) => {
      const id = friendshipId;
      try {
        if (!silent) setBalanceLoading(true);
        if (!silent) setError(null);
        const bal = await api.getBalance(id, true);
        if (idRef.current !== id) return;
        setBalance(bal);
        if (bal.netPaise === 0) setSettleOpen(false);
      } catch (err) {
        if (idRef.current !== id) return;
        if (!silent) {
          setError(
            err instanceof Error ? err.message : 'Failed to load balance',
          );
          showToast(
            'error',
            err instanceof Error ? err.message : 'Failed to load balance',
          );
        }
      } finally {
        if (idRef.current === id && !silent) setBalanceLoading(false);
      }
    },
    [friendshipId, showToast],
  );

  const loadExpenses = useCallback(
    async (cursor?: string, append = false) => {
      const id = friendshipId;
      try {
        if (append) setLoadingMoreExpenses(true);
        else {
          setExpensesLoading(true);
          setError(null);
        }
        const exp = await api.listExpenses(id, cursor, 50, !append);
        if (idRef.current !== id) return;
        if (append) {
          setExpenses((prev) => [...prev, ...exp.expenses]);
        } else {
          setExpenses(exp.expenses);
        }
        setNextExpenseCursor(exp.nextCursor);
      } catch (err) {
        if (idRef.current !== id) return;
        setError(
          err instanceof Error ? err.message : 'Failed to load expenses',
        );
        showToast(
          'error',
          err instanceof Error ? err.message : 'Failed to load expenses',
        );
      } finally {
        if (idRef.current === id) {
          setExpensesLoading(false);
          setLoadingMoreExpenses(false);
        }
      }
    },
    [friendshipId, showToast],
  );

  const loadSettlements = useCallback(async () => {
    const id = friendshipId;
    try {
      setSettlementsLoading(true);
      setError(null);
      const res = await api.listSettlements(id, true);
      if (idRef.current !== id) return;
      setSettlements(res.settlements);
    } catch (err) {
      if (idRef.current !== id) return;
      setError(
        err instanceof Error ? err.message : 'Failed to load repayments',
      );
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to load repayments',
      );
    } finally {
      if (idRef.current === id) setSettlementsLoading(false);
    }
  }, [friendshipId, showToast]);

  useEffect(() => {
    if (!user || !friendshipId) return;
    loadFriendship();
    loadBalance();
    loadExpenses();
    loadSettlements();
  }, [
    user,
    friendshipId,
    loadFriendship,
    loadBalance,
    loadExpenses,
    loadSettlements,
  ]);

  const refresh = useCallback(() => {
    const id = friendshipId;
    if (!user || !id) return;
    const startedAt = Date.now();
    void Promise.allSettled([
      api.getBalance(id, true),
      api.listExpenses(id, undefined, 50, true),
      api.listSettlements(id, true),
    ]).then(([bal, exp, setl]) => {
      if (idRef.current !== id) return;
      if (startedAt < mutationStampRef.current) return;
      if (bal.status === 'fulfilled') {
        setBalance(bal.value);
        if (bal.value.netPaise === 0) setSettleOpen(false);
      }
      if (exp.status === 'fulfilled') {
        setExpenses(exp.value.expenses);
        setNextExpenseCursor(exp.value.nextCursor);
      }
      if (setl.status === 'fulfilled') setSettlements(setl.value.settlements);
    });
  }, [user, friendshipId]);
  useFriendshipEvents(user ? friendshipId : undefined, refresh);
  useAutoRefresh(refresh, 30_000);

  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/login" replace />;

  const me = user;
  const friend = friendship?.friend;
  const pendingSettlements = settlements.filter((s) => s.status === 'PENDING');
  const confirmedSettlements = settlements.filter(
    (s) => s.status === 'CONFIRMED',
  );
  const hasActiveLedger =
    expenses.length > 0 || confirmedSettlements.length > 0;

  async function handleCreate(input: {
    title: string;
    amountPaise: number;
    paidById: string;
    splitMode: SplitMode;
    otherSharePaise?: number;
  }) {
    const optimisticExpense: Expense = {
      id: `temp-${Date.now()}`,
      friendshipId,
      title: input.title,
      amountPaise: input.amountPaise,
      paidBy: input.paidById === me.id ? me : (friendship?.friend ?? me),
      addedBy: me,
      splitMode: input.splitMode,
      otherSharePaise: input.otherSharePaise ?? null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setExpenses((prev) => [optimisticExpense, ...prev]);
    setError(null);

    try {
      const result = await api.createExpense({
        friendshipId,
        ...input,
      });
      mutationStampRef.current = Date.now();
      setExpenses((prev) =>
        prev.map((e) => (e.id === optimisticExpense.id ? result.expense : e)),
      );
      await loadBalance(true);
      setExpenseSheetOpen(false);
    } catch (err) {
      setExpenses((prev) => prev.filter((e) => e.id !== optimisticExpense.id));
      setError(err instanceof Error ? err.message : 'Failed to add expense');
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to add expense',
      );
      throw err;
    }
  }

  async function handleCreateSettlement(input: {
    payerId: string;
    payeeId: string;
    amountPaise: number;
    method: SettlementMethod;
    upiRefId: string | null;
    note: string | null;
  }) {
    setError(null);
    try {
      const absNetBefore = Math.abs(balance?.netPaise ?? 0);
      const { settlement } = await api.createSettlement(input);
      mutationStampRef.current = Date.now();
      setSettlements((prev) => [settlement, ...prev]);
      await loadBalance(true);
      // balance state is async; detect full settlement by comparing amount
      if (input.amountPaise === absNetBefore && absNetBefore > 0) {
        setCelebrateOpen(true);
      } else {
        showToast(
          'success',
          settlement.status === 'PENDING'
            ? `Marked as paid — waiting for ${friend?.name ?? 'your friend'} to confirm`
            : settlement.payee.id === me.id
              ? 'Payment received — balance updated'
              : 'Payment recorded',
        );
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to record payment';
      setError(message);
      showToast('error', message);
      throw err;
    }
  }

  async function handleConfirmSettlement(id: string) {
    setPendingBusyId(id);
    setError(null);
    try {
      const absNetBefore = Math.abs(balance?.netPaise ?? 0);
      const pendingSettle = settlements.find((s) => s.id === id);
      const { settlement } = await api.confirmSettlement(id);
      mutationStampRef.current = Date.now();
      setSettlements((prev) =>
        prev.map((item) => (item.id === id ? settlement : item)),
      );
      await loadBalance(true);
      if (
        pendingSettle &&
        pendingSettle.amountPaise === absNetBefore &&
        absNetBefore > 0
      ) {
        setCelebrateOpen(true);
      } else {
        showToast('success', 'Payment confirmed');
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to confirm payment';
      setError(message);
      showToast('error', message);
    } finally {
      setPendingBusyId(null);
    }
  }

  async function handleRejectSettlement(id: string) {
    setPendingBusyId(id);
    setError(null);
    try {
      const { settlement } = await api.rejectSettlement(id);
      mutationStampRef.current = Date.now();
      setSettlements((prev) =>
        prev.map((item) => (item.id === id ? settlement : item)),
      );
      await loadBalance(true);
      showToast('success', 'Payment rejected');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to reject payment';
      setError(message);
      showToast('error', message);
    } finally {
      setPendingBusyId(null);
    }
  }

  async function handleWithdrawSettlement(id: string) {
    setPendingBusyId(id);
    setError(null);
    try {
      await api.deleteSettlement(id);
      mutationStampRef.current = Date.now();
      setSettlements((prev) => prev.filter((item) => item.id !== id));
      await loadBalance(true);
      showToast('success', 'Payment request withdrawn');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to withdraw payment';
      setError(message);
      showToast('error', message);
    } finally {
      setPendingBusyId(null);
    }
  }

  async function handleSettlementEdit(id: string, amountPaise: number) {
    setError(null);
    try {
      const { settlement } = await api.editSettlement(id, amountPaise);
      mutationStampRef.current = Date.now();
      setSettlements((prev) => prev.map((s) => (s.id === id ? settlement : s)));
      await loadBalance(true);
      showToast('success', 'Repayment updated');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to update repayment';
      setError(message);
      showToast('error', message);
      throw err;
    }
  }

  async function handleSettlementDelete(id: string) {
    setError(null);
    try {
      await api.deleteSettlement(id);
      mutationStampRef.current = Date.now();
      setSettlements((prev) => prev.filter((s) => s.id !== id));
      await loadBalance(true);
      showToast('success', 'Repayment deleted');
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Failed to delete repayment';
      setError(message);
      showToast('error', message);
      throw err;
    }
  }

  async function handleRemove() {
    setRemoveBusy(true);
    try {
      await api.removeFriend(friendshipId);
      mutationStampRef.current = Date.now();
      showToast('success', `${friend!.name} removed`);
      navigate('/');
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to remove friend',
      );
      setRemoveBusy(false);
      setConfirmingRemove(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6 sm:py-6 lg:px-8">
      <Link
        to="/"
        aria-label="Back to friends"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-[#59604f] hover:bg-[#ecefe2] hover:text-[#20231d] touch-active"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Friends
      </Link>

      {friendship ? (
        <>
          <header className="mt-3 sm:mt-4 flex items-center gap-3 sm:gap-4 rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-3 sm:p-4">
            <Avatar name={friend!.name} size="md" ariaLabel={friend!.name} />
            <div className="min-w-0">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
                Shared ledger with
              </p>
              <h1 className="mt-1 truncate text-2xl font-semibold tracking-[-0.04em] text-[#20231d] sm:text-3xl">
                {friend!.name}
              </h1>
              <p className="mt-0.5 truncate text-sm text-[#73766d]">
                {friend!.email}
              </p>
            </div>
          </header>

          {error && (
            <p
              className="mt-3 rounded-xl border border-[#8e4236]/20 bg-[#8e4236]/10 px-4 py-3 text-sm text-[#8e4236]"
              role="alert"
            >
              {error}
            </p>
          )}

          <div className="mt-4">
            <BalanceCard
              balance={balance}
              loading={friendshipLoading || balanceLoading}
              friendName={friend!.name}
              onSettleUp={() => setSettleOpen(true)}
            />
            {pendingSettlements.length > 0 && (
              <div className="mt-4 space-y-3">
                {pendingSettlements.map((settlement) => (
                  <PendingSettlement
                    key={settlement.id}
                    settlement={settlement}
                    me={me}
                    busy={pendingBusyId !== null}
                    onConfirm={(id) => void handleConfirmSettlement(id)}
                    onReject={(id) => void handleRejectSettlement(id)}
                    onWithdraw={(id) => void handleWithdrawSettlement(id)}
                  />
                ))}
              </div>
            )}
          </div>

          <section className="mt-6 sm:mt-8">
            <div className="flex items-end justify-between gap-3">
              <div>
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
                  The running tab
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-[-0.04em] text-[#20231d]">
                  Expenses
                </h2>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Link
                  to={`/friends/${friendshipId}/activity`}
                  className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-[#59604f] hover:bg-[#f1f0e9] active:scale-[0.97] transition"
                >
                  <History size={14} aria-hidden="true" />
                  Activity
                </Link>
              </div>
            </div>
            <div className="mt-4">
              {expensesLoading || settlementsLoading ? (
                <div className="overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5">
                  <div className="space-y-4">
                    <Skeleton width="75%" height="18px" />
                    <Skeleton width="45%" height="14px" />
                    <Skeleton width="75%" height="18px" />
                    <Skeleton width="45%" height="14px" />
                  </div>
                </div>
              ) : !hasActiveLedger ? (
                <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5">
                  <EmptyState
                    icon={Receipt}
                    accent
                    title="No expenses yet"
                    hint={`Track what you share with ${friend!.name} — dinners, trips, rent, anything.`}
                    action={
                      <button
                        type="button"
                        onClick={() => setExpenseSheetOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] transition touch-active"
                      >
                        <Plus size={16} aria-hidden="true" />
                        Add your first expense
                      </button>
                    }
                  />
                </div>
              ) : (
                <>
                  <ExpenseList
                    expenses={expenses}
                    settlements={confirmedSettlements}
                    me={me}
                    friend={friend!}
                    onSettlementEdit={handleSettlementEdit}
                    onSettlementDelete={handleSettlementDelete}
                  />
                  {nextExpenseCursor && !expensesLoading && (
                    <button
                      type="button"
                      disabled={loadingMoreExpenses}
                      onClick={() => void loadExpenses(nextExpenseCursor, true)}
                      className="mt-4 w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold text-[#405424] hover:bg-[#526832]/10 active:scale-[.98] disabled:opacity-50 transition touch-active"
                    >
                      {loadingMoreExpenses ? 'Loading…' : 'Load more expenses'}
                      <ChevronDown size={14} aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </div>
          </section>

          <section className="mt-6 border-t border-[#e5e3db] pt-5 pb-16 sm:mt-8 sm:pb-6">
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
              Connection
            </p>
            <h2 className="mt-1 text-lg font-semibold tracking-tight text-[#20231d]">
              Manage this connection
            </h2>
            <div className="mt-3 rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5">
              <p className="text-sm leading-6 text-[#73766d]">
                Removing {friend!.name} permanently deletes your shared expense
                history and balances with them.
              </p>
              {balance && balance.netPaise !== 0 && (
                <p className="mt-1.5 text-sm text-[#8e4236]">
                  You still have an unsettled balance of{' '}
                  <span className="font-bold whitespace-nowrap tabular-nums">
                    {formatPaise(Math.abs(balance.netPaise))}
                  </span>
                  . Settle up before removing.
                </p>
              )}
              {confirmingRemove ? (
                <div className="mt-3 flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={handleRemove}
                    disabled={removeBusy}
                    className="w-full sm:w-auto rounded-xl bg-[#8e4236] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#75362d] active:scale-[.98] disabled:opacity-50 transition touch-active"
                  >
                    {removeBusy ? 'Removing…' : 'Yes, remove'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingRemove(false)}
                    disabled={removeBusy}
                    className="w-full sm:w-auto rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition touch-active"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingRemove(true)}
                  className="mt-3 w-full flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-semibold text-[#8e4236] hover:bg-[#8e4236]/10 active:scale-[.98] transition touch-active"
                >
                  <UserMinus size={15} aria-hidden="true" />
                  Remove friend
                </button>
              )}
            </div>
          </section>

          {settleOpen && balance && friend && balance.netPaise !== 0 && (
            <SettleUpModal
              me={me}
              friend={friend}
              balance={balance}
              onClose={() => setSettleOpen(false)}
              onCreate={handleCreateSettlement}
            />
          )}
          {celebrateOpen && (
            <SettleToZeroCelebration
              open={celebrateOpen}
              onClose={() => setCelebrateOpen(false)}
            />
          )}
        </>
      ) : friendshipLoading ? (
        <div className="mt-3 space-y-6" aria-hidden="true">
          <div className="flex items-center gap-3">
            <Skeleton
              className="shrink-0"
              width="48px"
              height="48px"
              radius="full"
            />
            <div className="space-y-2">
              <Skeleton width="160px" height="28px" />
              <Skeleton width="220px" height="16px" />
            </div>
          </div>
          <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5">
            <div className="space-y-3">
              <Skeleton width="35%" height="14px" />
              <Skeleton width="60%" height="44px" />
            </div>
            <div className="mt-4 h-px bg-[#e9e7df]" />
            <div className="mt-4">
              <Skeleton width="160px" height="40px" radius="lg" />
            </div>
          </div>
          <div className="overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4">
            <div className="space-y-4">
              <Skeleton width="75%" height="18px" />
              <Skeleton width="45%" height="14px" />
              <Skeleton width="75%" height="18px" />
            </div>
          </div>
        </div>
      ) : error ? (
        <div className="mt-3">
          <p className="text-sm text-[#8e4236]" role="alert">
            {error}
          </p>
          <button
            type="button"
            onClick={() => void loadFriendship()}
            className="mt-3 rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#405424] active:scale-[.98]"
          >
            Try again
          </button>
          <Link
            to="/friends"
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-[#59604f] hover:bg-[#f1f0e9] hover:text-[#20231d]"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Friends
          </Link>
        </div>
      ) : null}
      {friendship && !friendshipLoading && (
        <button
          type="button"
          onClick={() => setExpenseSheetOpen(true)}
          aria-label="Add expense"
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 sm:right-6 z-40 inline-flex h-13 items-center gap-2 rounded-full border border-white/10 bg-[#1d201b] px-5 text-sm font-bold text-[#d7ef91] shadow-[var(--shadow-fab)] ring-1 ring-inset ring-white/[0.06] hover:bg-[#2b2f28] active:scale-[0.95] transition touch-active"
        >
          <Plus size={18} strokeWidth={2.5} aria-hidden="true" />
          <span>Add</span>
        </button>
      )}
      {friendship && (
        <ExpenseSheet
          me={me}
          friend={friend!}
          open={expenseSheetOpen}
          onClose={() => setExpenseSheetOpen(false)}
          onSubmit={handleCreate}
        />
      )}
    </main>
  );
}
