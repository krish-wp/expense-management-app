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
    <form onSubmit={handleSubmit} className="rounded border border-neutral-200 bg-white p-4">
      <p className="text-sm font-medium">Record repayment</p>
      <div className="mt-3 grid gap-2">
        <label className="text-xs text-neutral-600">
          Paid by
          <select
            value={fromUserId}
            onChange={(e) => {
              setFromUserId(e.target.value)
              setToUserId(e.target.value === me.id ? friend.id : me.id)
            }}
            className="mt-1 w-full rounded border border-neutral-300 px-3 py-2 text-sm"
          >
            <option value={me.id}>You</option>
            <option value={friend.id}>{friend.name}</option>
          </select>
        </label>
        <label className="text-xs text-neutral-600">
          Paid to
          <select
            value={toUserId}
            disabled
            className="mt-1 w-full rounded border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm"
          >
            <option value={fromUserId === me.id ? friend.id : me.id}>
              {fromUserId === me.id ? friend.name : 'You'}
            </option>
          </select>
        </label>
        <input
          type="number"
          required
          min="0.01"
          step="0.01"
          placeholder="Amount (₹)"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="rounded border border-neutral-300 px-3 py-2 text-sm"
        />
      </div>
      <p className="mt-2 text-xs text-neutral-500">
        Current balance: {netPaise > 0 ? `owed ${formatPaise(netPaise)}` : netPaise < 0 ? `owing ${formatPaise(-netPaise)}` : 'settled'}
      </p>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded border border-neutral-300 px-3 py-2 text-sm disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
