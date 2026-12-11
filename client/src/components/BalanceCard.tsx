import { formatPaise, type Balance } from '../api'
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react'

type Props = {
  balance: Balance | null
  onRecordRepayment: () => void
}

export function BalanceCard({ balance, onRecordRepayment }: Props) {
  const net = balance?.netPaise ?? 0
  const getting = net > 0
  const settled = net === 0

  let label: string
  let amountClass: string
  let iconClass: string
  if (getting) {
    label = 'You get'
    amountClass = 'text-green-700'
    iconClass = 'bg-green-50 text-green-700'
  } else if (net < 0) {
    label = 'You pay'
    amountClass = 'text-red-700'
    iconClass = 'bg-red-50 text-red-700'
  } else {
    label = 'All settled'
    amountClass = 'text-neutral-400'
    iconClass = 'bg-neutral-100 text-neutral-400'
  }

  const Icon = getting ? ArrowDownLeft : ArrowUpRight

  return (
    <div className="rounded-xl border border-neutral-200 bg-white p-5 shadow-card">
      <div className="flex items-center gap-3">
        <span
          className={`flex h-10 w-10 items-center justify-center rounded-full ${iconClass}`}
          aria-hidden="true"
        >
          {settled ? (
            <span className="text-lg leading-none">✓</span>
          ) : (
            <Icon size={20} />
          )}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-neutral-500">
            {label}
          </p>
          <p
            className={`mt-0.5 text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl ${amountClass}`}
          >
            {settled ? '₹0' : formatPaise(getting ? net : -net)}
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onRecordRepayment}
        disabled={settled}
        className="mt-4 rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-medium hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
      >
        Record repayment
      </button>
    </div>
  )
}
