import { useState, type FormEvent } from 'react'
import { CircleAlert } from 'lucide-react'
import { type User, formatPaise, parseRupeesToPaise } from '../api'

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
  const toUserId = fromUserId === me.id ? friend.id : me.id
  const [amount, setAmount] = useState(
    netPaise !== 0 ? (Math.abs(netPaise) / 100).toString() : '',
  )
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    const amountPaise = parseRupeesToPaise(amount)
    if (amountPaise === null) {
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
      <p className="text-sm font-semibold">Record repayment</p>
      <div className="mt-3 grid gap-3">
        <fieldset>
          <legend className="text-xs font-normal text-neutral-600">
            Paid by
          </legend>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {[
              { value: me.id, label: 'You' },
              { value: friend.id, label: friend.name },
            ].map((opt) => (
              <label
                key={opt.value}
                className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                  fromUserId === opt.value
                    ? 'bg-indigo-600 text-white'
                    : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600'
                }`}
              >
                <input
                  type="radio"
                  name="settlementFrom"
                  value={opt.value}
                  checked={fromUserId === opt.value}
                  onChange={() => setFromUserId(opt.value)}
                  className="sr-only"
                />
                {opt.label}
              </label>
            ))}
          </div>
        </fieldset>

        <p className="text-xs text-neutral-500">
          Paid to{' '}
          <span className="font-semibold text-neutral-700">
            {toUserId === me.id ? 'You' : friend.name}
          </span>
        </p>

        <div>
          <label
            htmlFor="settlement-amount"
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
                id="settlement-amount"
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
      <div className="mt-3 flex flex-col sm:flex-row gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
