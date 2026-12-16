import { useState, type FormEvent } from 'react'
import { type Expense, type SplitMode, type User, parseRupeesToPaise } from '../api'
import { MoneyInput } from './MoneyInput'
import { PillPicker } from './PillPicker'

type Mode = 'PAID_BY_YOU' | 'PAID_BY_FRIEND'

type Props = {
  me: User
  friend: User
  expense?: Expense
  onSubmit: (input: {
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
    otherSharePaise?: number
  }) => Promise<void>
  onCancel?: () => void
}

function fromExpense(
  expense: Expense,
  me: User,
): { mode: Mode; split: SplitMode; friendShare: string } {
  const split = expense.splitMode
  let friendShare = ''
  if (split === 'CUSTOM' && expense.otherSharePaise !== null) {
    const friendPaise =
      expense.paidBy.id === me.id
        ? expense.otherSharePaise
        : expense.amountPaise - expense.otherSharePaise
    friendShare = (friendPaise / 100).toString()
  }
  return {
    mode: expense.paidBy.id === me.id ? 'PAID_BY_YOU' : 'PAID_BY_FRIEND',
    split,
    friendShare,
  }
}

const modeOptions: { value: Mode; label: string }[] = [
  { value: 'PAID_BY_YOU', label: 'Paid by you' },
  { value: 'PAID_BY_FRIEND', label: 'Paid by friend' },
]

const splitOptions: { value: SplitMode; label: string }[] = [
  { value: 'NONE', label: 'Not split' },
  { value: 'EQUAL', label: 'Split equally' },
  { value: 'CUSTOM', label: 'Custom share' },
]

export function ExpenseForm({ me, friend, expense, onSubmit, onCancel }: Props) {
  const initial = expense
    ? fromExpense(expense, me)
    : { mode: 'PAID_BY_YOU' as Mode, split: 'NONE' as SplitMode, friendShare: '' }
  const [title, setTitle] = useState(expense?.title ?? '')
  const [amount, setAmount] = useState(
    expense ? (expense.amountPaise / 100).toString() : '',
  )
  const [mode, setMode] = useState<Mode>(initial.mode)
  const [split, setSplit] = useState<SplitMode>(initial.split)
  const [friendShare, setFriendShare] = useState(initial.friendShare)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const amountPaise = parseRupeesToPaise(amount)
    if (!title.trim() || amountPaise === null) {
      setError('Enter a title and positive amount')
      return
    }

    let otherSharePaise: number | undefined
    if (split === 'CUSTOM') {
      const share = parseRupeesToPaise(friendShare, true)
      if (share === null) {
        setError("Enter the friend's share as an amount (0 or more)")
        return
      }
      if (share > amountPaise) {
        setError("Friend's share cannot exceed the total amount")
        return
      }
      otherSharePaise =
        mode === 'PAID_BY_YOU' ? share : amountPaise - share
    }

    setBusy(true)
    try {
      await onSubmit({
        title: title.trim(),
        amountPaise,
        paidById: mode === 'PAID_BY_YOU' ? me.id : friend.id,
        splitMode: split,
        ...(otherSharePaise !== undefined ? { otherSharePaise } : {}),
      })
      if (!expense) {
        setTitle('')
        setAmount('')
        setMode('PAID_BY_YOU')
        setSplit('NONE')
        setFriendShare('')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-card"
    >
      <p className="text-sm font-semibold">{expense ? 'Edit expense' : 'Add expense'}</p>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="col-span-full sm:col-span-1">
          <label
            htmlFor="expense-title"
            className="block text-xs font-normal text-neutral-600"
          >
            Title
          </label>
          <input
            id="expense-title"
            name="title"
            type="text"
            required
            maxLength={200}
            autoComplete="off"
            placeholder="e.g. Dinner…"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 ${
              error
                ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
            }`}
          />
        </div>

        <div className="col-span-full sm:col-span-1">
          <MoneyInput
            id="expense-amount"
            label="Amount"
            value={amount}
            onChange={setAmount}
            error={error}
          />
        </div>
      </div>

      <PillPicker
        legend="Split"
        options={splitOptions}
        value={split}
        onChange={setSplit}
      />

      {split === 'CUSTOM' && (
        <div className="mt-3">
          <MoneyInput
            id="expense-friend-share"
            label="Friend's share"
            value={friendShare}
            onChange={setFriendShare}
            error={error}
          />
          <p className="mt-1.5 text-xs text-neutral-500">
            The rest is yours. Friend owes you their share if you paid.
          </p>
        </div>
      )}

      <PillPicker
        legend="Paid by"
        options={modeOptions}
        value={mode}
        onChange={setMode}
      />

      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex flex-col sm:flex-row gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
        >
          {busy ? 'Saving…' : expense ? 'Save' : 'Add'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
