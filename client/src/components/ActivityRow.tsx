import { useState, type FormEvent } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import {
  type ActivityItem,
  type User,
  formatPaise,
  parseRupeesToPaise,
} from '../api'
import { settlementMethodLabel } from '../settlement'

function shortDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

type ExpenseRowProps = {
  item: Extract<ActivityItem, { kind: 'expense' }>
  me: User
  friend: User
}

export function ExpenseRow({ item, me, friend }: ExpenseRowProps) {
  const e = item.expense
  const payer = e.paidBy.id === me.id ? 'you' : friend.name
  const splitNote =
    e.splitMode === 'NONE'
      ? 'no split'
      : e.splitMode === 'CUSTOM'
        ? 'custom split'
        : 'split equally'

  return (
    <li className="flex items-center gap-3 px-4 py-4 sm:px-5">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#f1f0e9] text-[#59604f]"
        aria-hidden="true"
      >
        <span className="text-sm font-bold">₹</span>
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[#20231d]">{e.title}</p>
        <p className="mt-0.5 truncate text-xs text-[#73766d]">
          {e.addedBy.id === me.id ? 'You' : e.addedBy.name} added · paid by {payer} · {splitNote}
        </p>
        <p className="mt-1 text-xs text-[#85877e] tabular-nums">
          {shortDateTime(item.at)}
        </p>
      </div>
      <p className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-[#20231d]">
        {formatPaise(e.amountPaise)}
      </p>
    </li>
  )
}

type SettlementDisplayProps = {
  item: Extract<ActivityItem, { kind: 'settlement' }>
  me: User
  onEdit?: (id: string) => void
  onDelete?: (id: string) => void
  tone?: 'warm'
}

export function SettlementDisplay({
  item,
  me,
  onEdit,
  onDelete,
  tone,
}: SettlementDisplayProps) {
  const s = item.settlement
  const canManage = s.status === 'CONFIRMED' && s.addedBy.id === me.id && onEdit && onDelete
  const warm = tone === 'warm'
  const payerName = s.payer.id === me.id ? 'you' : s.payer.name
  const payeeName = s.payee.id === me.id ? 'you' : s.payee.name
  const addedByName = s.addedBy.id === me.id ? 'You' : s.addedBy.name
  const detailParts = [`Via ${settlementMethodLabel(s.method)}`]
  if (s.upiRefId) detailParts.push(`UPI ref ${s.upiRefId}`)
  if (s.note) detailParts.push(s.note)
  const detail = detailParts.join(' · ')

  return (
    <li className={warm ? 'px-4 py-4 sm:px-5' : 'px-4 py-3 text-sm'}>
      <div className={warm ? 'flex items-center gap-3' : 'flex items-center justify-between gap-2'}>
        {warm && (
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#526832]/10 text-[#526832]"
            aria-hidden="true"
          >
            <ArrowLeftRight size={16} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          {warm && (
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[#526832]">
              Payment confirmed
            </p>
          )}
          <p className={warm ? 'mt-0.5 text-sm font-medium leading-5 text-[#20231d]' : ''}>
            {!warm && (
              <>
                <span className="font-semibold">{addedByName}</span>{' '}
                recorded payment —{' '}
              </>
            )}
            {warm && <span className="font-semibold">{addedByName}</span>}
            {warm ? ' · ' : ''}
            {payerName} paid {payeeName}
            {!warm && ` ${formatPaise(s.amountPaise)}`}
          </p>
          <p className="mt-0.5 truncate text-xs text-[#85877e]">{detail}</p>
          <p className={`${warm ? 'mt-1 text-xs text-[#85877e]' : 'mt-0.5 text-xs text-neutral-500'} tabular-nums`}>
            {shortDateTime(item.at)}
          </p>
        </div>
        {warm && (
          <p className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-[#405424]">
            {formatPaise(s.amountPaise)}
          </p>
        )}
        {canManage && (
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => onEdit(s.id)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold active:scale-[.98] transition ${
                warm
                  ? 'text-[#59604f] hover:bg-[#f1f0e9]'
                  : 'text-indigo-600 hover:bg-indigo-50'
              }`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDelete(s.id)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold active:scale-[.98] transition ${
                warm
                  ? 'text-[#8e4236] hover:bg-[#8e4236]/10'
                  : 'text-red-700 hover:bg-red-50'
              }`}
            >
              Delete
            </button>
          </div>
        )}
      </div>
    </li>
  )
}

type SettlementEditProps = {
  id: string
  currentAmountPaise: number
  onSave: (amountPaise: number) => void
  onCancel: () => void
  busy: boolean
  error: string | null
  tone?: 'warm'
}

export function SettlementEdit({
  id,
  currentAmountPaise,
  onSave,
  onCancel,
  busy,
  error,
  tone,
}: SettlementEditProps) {
  const [amount, setAmount] = useState((currentAmountPaise / 100).toString())
  const [localError, setLocalError] = useState<string | null>(null)
  const displayError = localError ?? error
  const warm = tone === 'warm'

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    const amountPaise = parseRupeesToPaise(amount)
    if (amountPaise === null) {
      setLocalError('Enter a positive amount')
      return
    }
    setLocalError(null)
    onSave(amountPaise)
  }

  return (
    <li className={warm ? 'px-4 py-4 sm:px-5' : 'px-4 py-3 text-sm'}>
      <form onSubmit={handleSave} className="flex flex-col gap-2">
        <div className="relative">
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs ${warm ? 'text-[#73766d]' : 'text-neutral-500'}`}
          >
            ₹
          </span>
          <input
            id={`edit-settlement-${id}`}
            type="text"
            inputMode="decimal"
            required
            autoComplete="off"
            aria-label="Repayment amount"
            value={amount}
            className={`w-full rounded-lg border bg-[#fffefa] pl-7 pr-3 py-2 text-xs placeholder:text-neutral-400 tabular-nums ${
              warm
                ? 'border-[#d9d9d1] focus:border-[#59604f] focus:ring-2 focus:ring-[#59604f]/10'
                : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
            }`}
            onChange={(e) => {
              setAmount(e.target.value)
              setLocalError(null)
            }}
          />
        </div>
        {displayError && (
          <p className={`mt-0.5 text-xs ${warm ? 'text-[#8e4236]' : 'text-red-700'}`}>
            {displayError}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={busy}
            className={`flex-1 rounded-lg px-3 py-2 text-xs font-semibold active:scale-[.98] disabled:opacity-50 transition ${
              warm
                ? 'bg-[#d7ef91] text-[#20231d] hover:bg-[#c8e47a]'
                : 'bg-indigo-600 text-white hover:bg-indigo-700'
            }`}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={`rounded-lg border bg-[#fffefa] px-3 py-2 text-xs font-semibold active:scale-[.98] disabled:opacity-50 transition ${
              warm
                ? 'border-[#d9d9d1] text-[#4c5145] hover:bg-[#f8f7f1]'
                : 'border-neutral-300 hover:bg-neutral-50'
            }`}
          >
            Cancel
          </button>
        </div>
      </form>
    </li>
  )
}

type SettlementConfirmProps = {
  onConfirm: () => void
  onCancel: () => void
  busy: boolean
  tone?: 'warm'
}

export function SettlementConfirm({
  onConfirm,
  onCancel,
  busy,
  tone,
}: SettlementConfirmProps) {
  const warm = tone === 'warm'
  return (
    <li className={warm ? 'px-4 py-4 sm:px-5' : 'px-4 py-3 text-sm'}>
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className={`text-sm ${warm ? 'text-[#8e4236]' : 'text-red-700'}`}>
            Delete this repayment? Balance will be recalculated.
          </p>
        </div>
        <div className="shrink-0 flex gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white active:scale-[.98] disabled:opacity-50 transition ${
              warm
                ? 'bg-[#8e4236] hover:bg-[#75362d]'
                : 'bg-red-600 hover:bg-red-700'
            }`}
          >
            Yes, delete
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className={`rounded-lg border bg-[#fffefa] px-2.5 py-1.5 text-xs font-semibold active:scale-[.98] disabled:opacity-50 transition ${
              warm
                ? 'border-[#d9d9d1] text-[#4c5145] hover:bg-[#f8f7f1]'
                : 'border-neutral-300 hover:bg-neutral-50'
            }`}
          >
            Cancel
          </button>
        </div>
      </div>
    </li>
  )
}
