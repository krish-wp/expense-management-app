import { useState } from 'react'
import { Clock } from 'lucide-react'
import { formatPaise, type Settlement, type User } from '../api'
import { settlementMethodLabel } from '../settlement'

type Props = {
  settlement: Settlement
  me: User
  busy: boolean
  onConfirm: (id: string) => void
  onReject: (id: string) => void
  onWithdraw: (id: string) => void
}

export function PendingSettlement({
  settlement: s,
  me,
  busy,
  onConfirm,
  onReject,
  onWithdraw,
}: Props) {
  const [confirming, setConfirming] = useState<'reject' | 'withdraw' | null>(
    null,
  )
  const isPayee = s.payee.id === me.id
  const amount = formatPaise(s.amountPaise)
  const method = settlementMethodLabel(s.method)
  const payerName = s.payer.id === me.id ? 'You' : s.payer.name
  const payeeName = s.payee.id === me.id ? 'you' : s.payee.name
  const detail = [
    `Via ${method}`,
    s.upiRefId ? `UPI ref ${s.upiRefId}` : null,
    s.note,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <article className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f1f0e9] text-[#59604f]"
          aria-hidden="true"
        >
          <Clock size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
            {isPayee ? 'Awaiting your confirmation' : 'Waiting for confirmation'}
          </p>
          <p className="mt-1 text-sm font-medium leading-6 text-[#20231d]">
            {isPayee ? (
              <>
                <span className="font-semibold">{payerName}</span> marked{' '}
                <span className="font-semibold tabular-nums whitespace-nowrap">
                  {amount}
                </span>{' '}
                as paid. Confirm once you&apos;ve received it.
              </>
            ) : (
              <>
                You marked{' '}
                <span className="font-semibold tabular-nums whitespace-nowrap">
                  {amount}
                </span>{' '}
                as paid to {payeeName}. It will count once confirmed.
              </>
            )}
          </p>
          <p className="mt-1 truncate text-xs text-[#85877e]">{detail}</p>
          <p className="mt-1 text-xs text-[#85877e] tabular-nums">
            {new Date(s.createdAt).toLocaleString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
        </div>
        <p className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-[#20231d]">
          {amount}
        </p>
      </div>

      <div className="mt-4 sm:pl-12">
        {isPayee && confirming === 'reject' && (
          <div>
            <p className="text-sm leading-6 text-[#73766d]">
              Reject this payment? It won&apos;t count toward the balance.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onReject(s.id)}
                className="rounded-xl bg-[#8e4236] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#75362d] active:scale-[.98] disabled:opacity-50 transition"
              >
                {busy ? 'Rejecting…' : 'Yes, reject'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming(null)}
                className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {isPayee && confirming !== 'reject' && (
          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              disabled={busy}
              onClick={() => onConfirm(s.id)}
              className="flex-1 rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50 transition"
            >
              {busy ? 'Confirming…' : 'Confirm received'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirming('reject')}
              className="flex-1 rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
            >
              Reject
            </button>
          </div>
        )}

        {!isPayee && confirming === 'withdraw' && (
          <div>
            <p className="text-sm leading-6 text-[#73766d]">
              Withdraw this payment claim? It won&apos;t count toward the
              balance.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onWithdraw(s.id)}
                className="rounded-xl bg-[#8e4236] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#75362d] active:scale-[.98] disabled:opacity-50 transition"
              >
                {busy ? 'Withdrawing…' : 'Yes, withdraw'}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirming(null)}
                className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {!isPayee && confirming !== 'withdraw' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirming('withdraw')}
            className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
          >
            Withdraw
          </button>
        )}
      </div>
    </article>
  )
}
