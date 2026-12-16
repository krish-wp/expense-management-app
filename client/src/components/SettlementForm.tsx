import { useState, type FormEvent } from 'react'
import { type User, formatPaise, parseRupeesToPaise } from '../api'
import { MoneyInput } from './MoneyInput'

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
      setError(
        amount.trim()
          ? 'Enter a valid amount greater than ₹0.'
          : 'Enter the repayment amount.',
      )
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
      noValidate
      className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5"
    >
      <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
        Record repayment
      </p>
      <div className="mt-3 grid gap-3">
        <fieldset>
          <legend className="text-xs font-semibold text-[#4c5145]">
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
                    ? 'bg-[#d7ef91] text-[#20231d]'
                    : 'border border-[#d9d9d1] bg-white text-[#4c5145] hover:bg-[#f8f7f1] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#59604f]'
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

        <p className="text-xs text-[#73766d]">
          Paid to{' '}
          <span className="font-semibold text-[#20231d]">
            {toUserId === me.id ? 'You' : friend.name}
          </span>
        </p>

        <MoneyInput
          id="settlement-amount"
          label="Amount"
          value={amount}
          onChange={setAmount}
          error={error}
          tone="warm"
        />
      </div>
      <p className="mt-3 rounded-xl bg-[#f3f2eb] px-3.5 py-3 text-xs text-[#73766d] tabular-nums">
        Current balance:{' '}
        {netPaise > 0
          ? `you get ${formatPaise(netPaise)}`
          : netPaise < 0
            ? `you pay ${formatPaise(-netPaise)}`
            : 'All settled'}
      </p>
      <div className="mt-3 flex flex-col sm:flex-row gap-2">
        <button
          type="submit"
          disabled={busy}
          className="rounded-xl bg-[#d7ef91] px-4 py-2.5 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] disabled:opacity-50 transition"
        >
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded-xl border border-[#d9d9d1] bg-white px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
        >
          Cancel
        </button>
      </div>
    </form>
  )
}
