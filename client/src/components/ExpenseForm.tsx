import { useState, type FormEvent } from 'react'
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
  }) => Promise<void>
  onCancel?: () => void
}

function fromExpense(expense: Expense, me: User): { mode: Mode; split: boolean } {
  return {
    mode: expense.paidBy.id === me.id ? 'PAID_BY_YOU' : 'PAID_BY_FRIEND',
    split: expense.splitMode === 'EQUAL',
  }
}

function toApi(mode: Mode, split: boolean, me: User, friend: User) {
  const paidById = mode === 'PAID_BY_YOU' ? me.id : friend.id
  return { paidById, splitMode: (split ? 'EQUAL' : 'NONE') as SplitMode }
}

const modeOptions: { value: Mode; label: string }[] = [
  { value: 'PAID_BY_YOU', label: 'Paid by you' },
  { value: 'PAID_BY_FRIEND', label: 'Paid by friend' },
]

export function ExpenseForm({ me, friend, expense, onSubmit, onCancel }: Props) {
  const initial = expense
    ? fromExpense(expense, me)
    : { mode: 'PAID_BY_YOU' as Mode, split: false }
  const [title, setTitle] = useState(expense?.title ?? '')
  const [amount, setAmount] = useState(
    expense ? (expense.amountPaise / 100).toString() : '',
  )
  const [mode, setMode] = useState<Mode>(initial.mode)
  const [split, setSplit] = useState(initial.split)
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

    setBusy(true)
    try {
      await onSubmit({
        title: title.trim(),
        amountPaise,
        ...toApi(mode, split, me, friend),
      })
      if (!expense) {
        setTitle('')
        setAmount('')
        setMode('PAID_BY_YOU')
        setSplit(false)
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
            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
          />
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
              className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-7 pr-3 text-sm placeholder:text-neutral-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 tabular-nums"
            />
          </div>
        </div>

        <label
          htmlFor="expense-split"
          className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2.5"
        >
          <span className="text-sm font-semibold text-neutral-700">
            Split equally
          </span>
          <input
            id="expense-split"
            type="checkbox"
            checked={split}
            onChange={(e) => setSplit(e.target.checked)}
            className="peer sr-only"
          />
          <span
            aria-hidden="true"
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              split ? 'bg-indigo-600' : 'bg-neutral-300'
            }`}
          >
            <span
              className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                split ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </span>
        </label>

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
      <div className="mt-3 flex gap-2">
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
