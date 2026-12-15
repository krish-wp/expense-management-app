import { useState, type FormEvent } from 'react'
import { CircleAlert } from 'lucide-react'
import { type Expense, type SplitMode, type User, parseRupeesToPaise } from '../api'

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
    // Stored value is the non-payer's share; the form asks for the
    // friend's portion of the total (person-relative).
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
  { value: 'EQUAL', label: 'Equal' },
  { value: 'CUSTOM', label: 'Custom' },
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
      className="rounded-xl border border-neutral-200 bg-white p-4 shadow-card"
    >
      <p className="text-sm font-semibold">{expense ? 'Edit expense' : 'Add expense'}</p>
      <div className="mt-3 grid gap-3">
        <div>
          <label
            htmlFor="expense-title"
            className="block text-xs font-normal text-neutral-600"
          >
            Title
          </label>
          <div className="relative mt-1">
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
            {error && (
              <CircleAlert
                size={14}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                aria-hidden="true"
              />
            )}
          </div>
        </div>
        <div>
          <label
            htmlFor="expense-amount"
            className="block text-xs font-normal text-neutral-600"
          >
            Amount
          </label>
          <div className="relative mt-1">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500"
            >
              ₹
            </span>
              <input
                id="expense-amount"
                name="amount"
                type="text"
                inputMode="decimal"
                required
                autoComplete="off"
                placeholder="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className={`w-full rounded-lg border bg-white py-2.5 pl-7 pr-3 text-sm placeholder:text-neutral-400 ${
                  error
                    ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                    : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                } tabular-nums`}
              />
              {error && (
                <CircleAlert
                  size={14}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                  aria-hidden="true"
                />
              )}
          </div>
        </div>

        <fieldset>
          <legend className="text-xs font-normal text-neutral-600">Split</legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {splitOptions.map((opt) => (
              <label
                key={opt.value}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                  split === opt.value
                    ? 'bg-indigo-600 text-white'
                    : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600'
                }`}
              >
                <input
                  type="radio"
                  name="splitMode"
                  value={opt.value}
                  checked={split === opt.value}
                  onChange={() => setSplit(opt.value)}
                  className="sr-only"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>

        {split === 'CUSTOM' && (
          <div>
            <label
              htmlFor="expense-friend-share"
              className="block text-xs font-normal text-neutral-600"
            >
              Friend&rsquo;s share
            </label>
            <div className="relative mt-1">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500"
              >
                ₹
              </span>
              <input
                id="expense-friend-share"
                name="friendShare"
                type="text"
                inputMode="decimal"
                required
                autoComplete="off"
                placeholder="0"
                value={friendShare}
                onChange={(e) => setFriendShare(e.target.value)}
                className={`w-full rounded-lg border bg-white py-2.5 pl-7 pr-3 text-sm placeholder:text-neutral-400 ${
                  error
                    ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                    : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                } tabular-nums`}
              />
              {error && (
                <CircleAlert
                  size={14}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                  aria-hidden="true"
                />
              )}
            </div>
            <p className="mt-1 text-xs text-neutral-500">
              The rest is yours. Friend owes you their share if you paid.
            </p>
          </div>
        )}

        <fieldset>
          <legend className="text-xs font-normal text-neutral-600">
            Paid by
          </legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {modeOptions.map((opt) => (
              <label
                key={opt.value}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                  mode === opt.value
                    ? 'bg-indigo-600 text-white'
                    : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600'
                }`}
              >
                <input
                  type="radio"
                  name="payMode"
                  value={opt.value}
                  checked={mode === opt.value}
                  onChange={() => setMode(opt.value)}
                  className="sr-only"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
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
