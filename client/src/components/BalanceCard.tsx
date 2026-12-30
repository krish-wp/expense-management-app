import { formatPaise, type Balance } from '../api'
import { useCountUp } from '../hooks/useCountUp'
import { ArrowDownLeft, ArrowUpRight, Check } from 'lucide-react'

type Props = {
  balance: Balance | null
  loading?: boolean
  friendName: string
  onSettleUp: () => void
}

export function BalanceCard({ balance, loading, friendName, onSettleUp }: Props) {
  const net = balance?.netPaise ?? 0
  const getting = net > 0
  const settled = net === 0
  const amount = useCountUp(settled ? 0 : Math.abs(net))

  let label: string
  let labelClass: string
  let chipClass: string
  if (getting) {
    label = 'You get'
    labelClass = 'text-[#526832]'
    chipClass = 'bg-[#526832]/10 text-[#405424]'
  } else if (net < 0) {
    label = 'You pay'
    labelClass = 'text-[#8e4236]'
    chipClass = 'bg-[#8e4236]/10 text-[#8e4236]'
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
          <span className="block w-1/3 h-4 bg-[#e9e7df] rounded-sm animate-pulse" />
          <span className="block w-3/5 h-10 bg-[#e9e7df] rounded-md animate-pulse" />
        </div>
        <div className="mt-4 h-px bg-[#e9e7df]" />
        <div className="mt-4">
          <span className="block w-48 h-10 rounded-xl bg-[#e9e7df] animate-pulse" />
        </div>
      </div>
    )
  }

  const pendingToPay = balance?.pendingToPayPaise ?? 0
  const pendingToGet = balance?.pendingToGetPaise ?? 0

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
                <span>
                  {getting ? '+' : '−'}
                  {formatPaise(amount)}
                </span>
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

      {(pendingToPay > 0 || pendingToGet > 0) && (
        <div className="mt-3 space-y-1 text-xs leading-5 text-[#73766d] tabular-nums">
          {pendingToPay > 0 && (
            <p>
              You marked {formatPaise(pendingToPay)} as paid — waiting for{' '}
              {friendName} to confirm.
            </p>
          )}
          {pendingToGet > 0 && (
            <p>
              {friendName} marked {formatPaise(pendingToGet)} as paid — confirm
              below.
            </p>
          )}
        </div>
      )}

      {!settled && (
        <div className="mt-4">
          <button
            type="button"
            onClick={onSettleUp}
            className="min-h-12 w-full rounded-xl bg-[#1d201b] px-4 py-3 text-sm font-bold text-[#d7ef91] hover:bg-[#2b2f28] active:scale-[0.97] transition"
          >
            {getting ? `Request from ${friendName}` : `Pay ${friendName}`}
          </button>
        </div>
      )}
    </div>
  )
}
