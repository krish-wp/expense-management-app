import { formatPaise, type Balance } from '../api'
import { useCountUp } from '../hooks/useCountUp'
import { Skeleton } from './Skeleton'
import { ArrowDownLeft, ArrowUpRight, Check } from 'lucide-react'

type Props = {
  balance: Balance | null
  loading?: boolean
  onSettleFull: () => void
}

export function BalanceCard({ balance, loading, onSettleFull }: Props) {
  const net = balance?.netPaise ?? 0
  const getting = net > 0
  const settled = net === 0
  const amount = useCountUp(settled ? 0 : Math.abs(net))

  if (loading) {
    return (
      <div
        className="rounded-xl border border-neutral-200 bg-white p-5 shadow-card"
        aria-hidden="true"
      >
        <div className="space-y-3">
          <Skeleton width="35%" height="14px" />
          <Skeleton width="60%" height="44px" />
        </div>
        <div className="mt-4 h-px bg-neutral-200" />
        <div className="mt-4">
          <Skeleton width="160px" height="40px" radius="sm" />
        </div>
      </div>
    )
  }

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

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-xs font-normal ${labelClass}`}>{label}</p>
          <p className="mt-1 font-display text-4xl font-bold tracking-tight tabular-nums text-neutral-900 sm:text-5xl">
            {settled ? '₹0' : formatPaise(amount)}
          </p>
        </div>
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${chipClass}`}
          aria-hidden="true"
        >
          {settled ? <Check size={20} /> : <Icon size={20} />}
        </span>
      </div>
      <div className="mt-4 h-px bg-neutral-200" />
      {net < 0 && (
        <button
          type="button"
          onClick={onSettleFull}
          disabled={settled}
          className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
        >
          Settle up in full
        </button>
      )}
    </div>
  )
}
