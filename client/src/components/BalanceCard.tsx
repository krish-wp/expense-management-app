import { useState } from 'react'
import { formatPaise, type Balance } from '../api'
import { useCountUp } from '../hooks/useCountUp'
import { ArrowDownLeft, ArrowUpRight, Check } from 'lucide-react'

type Props = {
  balance: Balance | null
  loading?: boolean
  friendName: string
  onSettleFull: (amountPaise: number) => void
  settling: boolean
}

export function BalanceCard({
  balance,
  loading,
  friendName,
  onSettleFull,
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
    labelClass = 'text-green-700'
    chipClass = 'bg-green-50 text-green-700'
  } else if (net < 0) {
    label = 'You pay'
    labelClass = 'text-red-700'
    chipClass = 'bg-red-50 text-red-700'
  } else {
    label = 'All settled'
    labelClass = 'text-neutral-500'
    chipClass = 'bg-neutral-100 text-neutral-500'
  }

  const Icon = getting ? ArrowDownLeft : ArrowUpRight

  if (loading) {
    return (
      <div
        className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-card"
        aria-hidden="true"
      >
        <div className="space-y-3">
          <span className="block w-1/3 h-4 bg-neutral-200 rounded-sm animate-pulse" />
          <span className="block w-3/5 h-10 bg-neutral-200 rounded-sm animate-pulse" />
        </div>
        <div className="mt-4 h-px bg-neutral-200" />
        <div className="mt-4">
          <span className="block w-48 h-10 bg-neutral-200 rounded-sm animate-pulse" />
        </div>
      </div>
    )
  }

  const settledText = formatPaise(Math.abs(net))

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-normal whitespace-nowrap ${labelClass}`}>
            {label}
          </p>
          <p className="mt-1 font-display whitespace-nowrap text-3xl font-bold tracking-tight tabular-nums text-neutral-900 sm:text-4xl">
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

      <div className="mt-4 h-px bg-neutral-200" />

      {!settled && !confirming && (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={settling}
          className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
        >
          {settling ? 'Settling…' : `Settle ${formatPaise(Math.abs(net))}`}
        </button>
      )}

      {confirming && (
        <>
          <div className="mt-4 h-px bg-neutral-200" />
          <p className="mt-3 text-sm text-neutral-500">
            Settle <span className="font-bold tabular-nums whitespace-nowrap">{settledText}</span> with{' '}
            <span className="font-bold">{friendName}</span>? All past expenses will be cleared.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirming(false)
                onSettleFull(Math.abs(net))
              }}
              disabled={settling}
              className="flex-1 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
            >
              {settling ? 'Settling…' : 'Yes, settle'}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="flex-1 rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
            >
              Cancel
            </button>
          </div>
        </>
      )}
    </div>
  )
}
