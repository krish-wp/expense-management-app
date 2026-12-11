import { useState, type FormEvent } from 'react'
import { type User, formatPaise } from '../api'

type Props = {
  me: User
  friend: User
  /** Net from viewer's perspective: >0 friend owes me, <0 I owe friend. */
  netPaise: number
  onSubmit: (input: {
    fromUserId: string
    toUserId: string
    amountPaise: number
  }) => Promise<void>
  onCancel: () => void
}

export function SettlementForm({ me, friend, netPaise, onSubmit, onCancel }: Props) {
  const defaultToFriend = netPaise < 0
  const [fromUserId, setFromUserId] = useState(defaultToFriend ? me.id : friend.id)
  const [toUserId, setToUserId] = useState(defaultToFriend ? friend.id : me.id)
  const [amount, setAmount] = useState(
    netPaise !== 0 ? (Math.abs(netPaise) / 100).toString() : '',
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const amountPaise = Math.round(Number(amount) * 100)
    if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
      setError('Enter a positive amount')
      return
    }

    setBusy(true)
    try {
      await onSubmit({ fromUserId, toUserId, amountPaise })
      onCancel()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record repayment')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-neutral-200 bg-white p-4 shadow-card"
    >
      <p className="text-sm font-medium">Record repayment</p>
      <div className="mt-3 grid gap-3">
        <div>
          <label
            htmlFor="settlement-from"
            className="block text-xs font-medium text-neutral-600"
          >
            Paid by
          </label>
          <select
            id="settlement-from"
            value={fromUserId}
            onChange={(e) => {
              setFromUserId(e.target.value)
              setToUserId(e.target.value === me.id ? friend.id : me.id)
            }}
            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100"
          >
            <option value={me.id}>You</option>
            <option value={friend.id}>{friend.name}</option>
          </select>
        </div>
        <div>
          <label
            htmlFor="settlement-to"
            className="block text-xs font-medium text-neutral-600"
          >
            Paid to
          </label>
          <select
            id="settlement-to"
            value={toUserId}
            disabled
            className="mt-1 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm"
          >
            <option value={fromUserId === me.id ? friend.id : me.id}>
              {fromUserId === me.id ? friend.name : 'You'}
            </option>
          </select>
        </div>
        <div>
          <label
            htmlFor="settlement-amount"
            className="block text-xs font-medium text-neutral-600"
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
              id="settlement-amount"
              type="text"
              inputMode="decimal"
              required
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pl-7 pr-3 text-sm placeholder:text-neutral-400 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100 tabular-nums"
            />
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-neutral-500 tabular-nums">
        Current balance:{' '}
        {netPaise > 0
          ? `you get ${formatPaise(netPaise)}`
          : netPaise < 0
            ? `you pay ${formatPaise(-netPaise)}`
            : 'All settled'}
      </p>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
