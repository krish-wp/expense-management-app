import { useState } from 'react'
import { formatPaise, type Balance } from '../api'
import { useCountUp } from '../hooks/useCountUp'
import { ArrowDownLeft, ArrowUpRight, Check } from 'lucide-react'

type Props = {
  balance: Balance | null
  loading?: boolean
  friendName: string
  onSettleFull: (amountPaise: number) => void
  onRecordRepayment: () => void
  settling: boolean
}

export function BalanceCard({
  balance,
  loading,
  friendName,
  onSettleFull,
  onRecordRepayment,
  settling,
}: Props) {
  const net = balance?.netPaise ?? 0
  const getting = net > 0
  const settled = net === 0
  const amount = useCountUp(settled ? 0 : Math.abs(net))
  const [confirming, setConfirming] = useState(false)

  let label: string
  let labelClass: string
  let chipClass: string
  if (getting) {
    label = 'You get'
    labelClass = 'text-[#526832]'
    chipClass = 'bg-[#edf6da] text-[#405424]'
  } else if (net < 0) {
    label = 'You pay'
    labelClass = 'text-[#8e4236]'
    chipClass = 'bg-[#fae8e4] text-[#8e4236]'
  } else {
    label = 'All settled'
    labelClass = 'text-[#73766d]'
    chipClass = 'bg-[#f1f0e9] text-[#73766d]'
  }

  const Icon = getting ? ArrowDownLeft : ArrowUpRight

  if (loading) {
    return (
      <div
        className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 sm:p-6"
        aria-hidden="true"
      >
        <div className="space-y-3">
          <span className="block w-1/3 h-4 bg-neutral-200 rounded-sm animate-pulse" />
          <span className="block w-3/5 h-10 bg-neutral-200 rounded-sm animate-pulse" />
        </div>
        <div className="mt-4 h-px bg-[#e9e7df]" />
        <div className="mt-4">
          <span className="block w-48 h-10 rounded-sm bg-[#e9e7df] animate-pulse" />
        </div>
      </div>
    )
  }

  const settledText = formatPaise(Math.abs(net))

  return (
    <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-normal whitespace-nowrap ${labelClass}`}>
            {label}
          </p>
          <p className="mt-1 font-display whitespace-nowrap text-3xl font-semibold tracking-[-0.045em] tabular-nums text-[#20231d] sm:text-4xl">
            {settled ? (
              <span className="whitespace-nowrap">₹0</span>
            ) : (
              <span className="flex items-baseline gap-1">
                <Icon size={20} className={labelClass} />
                <span>{getting ? '+' : '−'}{formatPaise(amount)}</span>
              </span>
            )}
          </p>
        </div>
        {settled && (
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${chipClass}`}
            aria-hidden="true"
          >
            <Check size={20} />
          </span>
        )}
      </div>

      <div className="mt-4 h-px bg-[#e9e7df]" />

      {!settled && !confirming && (
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            onClick={() => setConfirming(true)}
            disabled={settling}
            className="flex-1 rounded-xl bg-[#d7ef91] px-4 py-2.5 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] disabled:opacity-50 transition"
          >
            {settling ? 'Settling…' : `Settle ${formatPaise(Math.abs(net))}`}
          </button>
          <button
            type="button"
            onClick={onRecordRepayment}
            disabled={settling}
            className="flex-1 rounded-xl border border-[#d9d9d1] bg-white px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
          >
            Record repayment
          </button>
        </div>
      )}

      {!settled && confirming && (
        <>
          <div className="mt-4 h-px bg-[#e9e7df]" />
          <p className="mt-3 text-sm leading-6 text-[#73766d]">
            Settle <span className="font-bold tabular-nums whitespace-nowrap">{settledText}</span> with{' '}
            <span className="font-bold">{friendName}</span>? This records a settlement and keeps
            your expense history intact.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirming(false)
                onSettleFull(Math.abs(net))
              }}
              disabled={settling}
              className="flex-1 rounded-xl bg-[#d7ef91] px-4 py-2.5 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] disabled:opacity-50 transition"
            >
              {settling ? 'Settling…' : 'Yes, settle'}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="flex-1 rounded-xl border border-[#d9d9d1] bg-white px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  )
}
