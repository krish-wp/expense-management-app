import { useState, type FormEvent } from 'react'
import { type Expense, type SplitMode, type User } from '../api'

type Mode = 'PAID_BY_YOU' | 'PAID_BY_FRIEND' | 'SPLIT'

type Props = {
  me: User
  friend: User
  expense?: Expense
  onSubmit: (input: {
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
  }) => Promise<void>
  onCancel?: () => void
}

function rupeesToPaise(value: string): number {
  return Math.round(Number(value) * 100)
}

function modeFromExpense(expense: Expense, me: User): { mode: Mode; splitPayer: string } {
  if (expense.splitMode === 'EQUAL') {
    return { mode: 'SPLIT', splitPayer: expense.paidBy.id }
  }
  return {
    mode: expense.paidBy.id === me.id ? 'PAID_BY_YOU' : 'PAID_BY_FRIEND',
    splitPayer: expense.paidBy.id,
  }
}

function toApi(mode: Mode, splitPayer: string, me: User, friend: User) {
  if (mode === 'PAID_BY_YOU') return { paidById: me.id, splitMode: 'NONE' as const }
  if (mode === 'PAID_BY_FRIEND') return { paidById: friend.id, splitMode: 'NONE' as const }
  return { paidById: splitPayer, splitMode: 'EQUAL' as const }
}

const modeOptions: { value: Mode; label: string }[] = [
  { value: 'PAID_BY_YOU', label: 'Paid by you' },
  { value: 'PAID_BY_FRIEND', label: 'Paid by friend' },
  { value: 'SPLIT', label: 'Split' },
]

export function ExpenseForm({ me, friend, expense, onSubmit, onCancel }: Props) {
  const initial = expense ? modeFromExpense(expense, me) : { mode: 'PAID_BY_YOU' as Mode, splitPayer: me.id }
  const [title, setTitle] = useState(expense?.title ?? '')
  const [amount, setAmount] = useState(
    expense ? (expense.amountPaise / 100).toString() : '',
  )
  const [mode, setMode] = useState<Mode>(initial.mode)
  const [splitPayer, setSplitPayer] = useState(initial.splitPayer)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const amountPaise = rupeesToPaise(amount)
    if (!title.trim() || !Number.isFinite(amountPaise) || amountPaise <= 0) {
      setError('Enter a title and positive amount')
      return
    }

    setBusy(true)
    try {
      await onSubmit({
        title: title.trim(),
        amountPaise,
        ...toApi(mode, splitPayer, me, friend),
      })
      if (!expense) {
        setTitle('')
        setAmount('')
        setMode('PAID_BY_YOU')
        setSplitPayer(me.id)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save expense')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded border border-neutral-200 bg-white p-4">
      <p className="text-sm font-medium">{expense ? 'Edit expense' : 'Add expense'}</p>
      <div className="mt-3 grid gap-3">
        <div>
          <label
            htmlFor="expense-title"
            className="block text-xs font-medium text-neutral-600"
          >
            Title
          </label>
          <input
            id="expense-title"
            type="text"
            required
            maxLength={200}
            placeholder="e.g. Dinner"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
          />
        </div>
        <div>
          <label
            htmlFor="expense-amount"
            className="block text-xs font-medium text-neutral-600"
          >
            Amount (₹)
          </label>
          <input
            id="expense-amount"
            type="text"
            inputMode="decimal"
            required
            placeholder="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
          />
        </div>

        <fieldset>
          <legend className="text-xs font-medium text-neutral-600">
            How it was paid
          </legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {modeOptions.map((opt) => (
              <label
                key={opt.value}
                className={`cursor-pointer rounded border px-3 py-1.5 text-sm ${
                  mode === opt.value
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-neutral-300 hover:bg-neutral-50'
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

        {mode === 'SPLIT' && (
          <div>
            <label
              htmlFor="expense-payer"
              className="block text-xs font-medium text-neutral-600"
            >
              Who paid?
            </label>
            <select
              id="expense-payer"
              value={splitPayer}
              onChange={(e) => setSplitPayer(e.target.value)}
              className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
            >
              <option value={me.id}>You</option>
              <option value={friend.id}>{friend.name}</option>
            </select>
          </div>
        )}
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-indigo-600 px-3 py-2 text-sm text-white hover:bg-indigo-700 disabled:opacity-50"
        >
          {busy ? 'Saving…' : expense ? 'Save' : 'Add'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded border border-neutral-300 px-3 py-2 text-sm hover:bg-neutral-100 disabled:opacity-50"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
