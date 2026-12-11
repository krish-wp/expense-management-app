import { formatPaise, type Balance } from '../api'

type Props = {
  balance: Balance | null
  friendName: string
  onRecordRepayment: () => void
}

export function BalanceCard({ balance, friendName, onRecordRepayment }: Props) {
  const net = balance?.netPaise ?? 0

  let label: string
  let tone: string
  if (net > 0) {
    label = `${friendName} owes you ${formatPaise(net)}`
    tone = 'text-green-700'
  } else if (net < 0) {
    label = `You owe ${friendName} ${formatPaise(-net)}`
    tone = 'text-red-700'
  } else {
    label = 'Settled up'
    tone = 'text-neutral-600'
  }

  return (
    <div className="rounded border border-neutral-200 bg-white px-4 py-3">
      <p className={`text-sm font-medium ${tone}`}>{label}</p>
      <button
        type="button"
        onClick={onRecordRepayment}
        disabled={net === 0}
        className="mt-2 rounded border border-neutral-300 px-3 py-1.5 text-sm hover:bg-neutral-100 disabled:opacity-50"
      >
        Record repayment
      </button>
    </div>
  )
}
