import { useState, type FormEvent } from 'react'
import { type Expense, type User } from '../api'

type Props = {
  me: User
  friend: User
  expense?: Expense
  onSubmit: (input: {
    title: string
    amountPaise: number
    paidById: string
  }) => Promise<void>
  onCancel?: () => void
}

function rupeesToPaise(value: string): number {
  return Math.round(Number(value) * 100)
}

export function ExpenseForm({ me, friend, expense, onSubmit, onCancel }: Props) {
  const [title, setTitle] = useState(expense?.title ?? '')
  const [amount, setAmount] = useState(
    expense ? (expense.amountPaise / 100).toString() : '',
  )
  const [paidById, setPaidById] = useState(expense?.paidBy.id ?? me.id)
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
      await onSubmit({ title: title.trim(), amountPaise, paidById })
      if (!expense) {
        setTitle('')
        setAmount('')
        setPaidById(me.id)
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
      <div className="mt-3 grid gap-2">
        <input
          type="text"
          required
          maxLength={200}
          placeholder="Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="rounded border border-neutral-300 px-3 py-2 text-sm"
        />
        <div className="flex gap-2">
          <input
            type="number"
            required
            min="0.01"
            step="0.01"
            placeholder="Amount (₹)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="min-w-0 flex-1 rounded border border-neutral-300 px-3 py-2 text-sm"
          />
          <select
            value={paidById}
            onChange={(e) => setPaidById(e.target.value)}
            className="rounded border border-neutral-300 px-3 py-2 text-sm"
          >
            <option value={me.id}>I paid</option>
            <option value={friend.id}>{friend.name} paid</option>
          </select>
        </div>
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy ? 'Saving…' : expense ? 'Save' : 'Add'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded border border-neutral-300 px-3 py-2 text-sm disabled:opacity-50"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}
