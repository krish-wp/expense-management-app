import { useEffect, useRef, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import {
  formatPaise,
  parseRupeesToPaise,
  type Balance,
  type SettlementMethod,
  type User,
} from '../api'
import { isValidUpiId } from '../upi'
import { MoneyInput } from './MoneyInput'
import { UpiPaymentPanel } from './UpiPaymentPanel'

type CreateInput = {
  payerId: string
  payeeId: string
  amountPaise: number
  method: SettlementMethod
  upiRefId: string | null
  note: string | null
}

type Props = {
  me: User
  friend: User
  balance: Balance
  onClose: () => void
  onCreate: (input: CreateInput) => Promise<void>
}

function paiseToInput(paise: number): string {
  const rupees = Math.floor(paise / 100)
  const rem = paise % 100
  return rem === 0 ? String(rupees) : `${rupees}.${String(rem).padStart(2, '0')}`
}

const METHOD_OPTIONS: { value: SettlementMethod; label: string }[] = [
  { value: 'UPI', label: 'UPI' },
  { value: 'CASH', label: 'Cash' },
  { value: 'OTHER', label: 'Other' },
]

const RADIO_ACTIVE = 'border-[#1d201b] bg-[#1d201b] text-[#d7ef91]'
const RADIO_IDLE =
  'border-[#d9d9d1] bg-[#fffefa] text-[#4c5145] hover:bg-[#f8f7f1] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#526832]'

export function SettleUpModal({
  me,
  friend,
  balance,
  onClose,
  onCreate,
}: Props) {
  const absNet = Math.abs(balance.netPaise)
  // A negative net means you owe the friend, so only you can initiate a payment.
  // A positive net means the friend owes you, so you only record/share a receipt.
  const youPay = balance.netPaise < 0
  const targetUpi = youPay ? friend.upiId : me.upiId

  const [amount, setAmount] = useState(paiseToInput(absNet))
  const [method, setMethod] = useState<SettlementMethod>(
    targetUpi && isValidUpiId(targetUpi) ? 'UPI' : 'CASH',
  )
  const [upiRef, setUpiRef] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [amountError, setAmountError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const reduceMotion = useReducedMotion()

  const busy = submitting

  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    dialogRef.current?.focus()
    return () => previous?.focus()
  }, [])

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onClose])

  const parsedAmount = parseRupeesToPaise(amount)
  const previewAmount =
    parsedAmount !== null && parsedAmount <= absNet ? parsedAmount : null
  const remainingPaise = previewAmount !== null ? absNet - previewAmount : null

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setAmountError(null)

    const amountPaise = parseRupeesToPaise(amount)
    if (amountPaise === null) {
      setAmountError('Enter a valid amount greater than ₹0.')
      return
    }
    if (amountPaise > absNet) {
      setAmountError(`Amount cannot exceed ${formatPaise(absNet)}.`)
      return
    }

    setSubmitting(true)
    try {
      await onCreate({
        payerId: youPay ? me.id : friend.id,
        payeeId: youPay ? friend.id : me.id,
        amountPaise,
        method,
        upiRefId: method === 'UPI' && upiRef.trim() ? upiRef.trim() : null,
        note: note.trim() || null,
      })
      onClose()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : youPay
            ? 'Failed to record payment'
            : 'Failed to record receipt',
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reduceMotion ? 0.12 : 0.22, ease: 'easeOut' }}
        className="absolute inset-0 bg-[#1d201b]/50"
        aria-hidden="true"
        onClick={() => {
          if (!busy) onClose()
        }}
      />
      <motion.div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settle-up-title"
        aria-describedby="settle-up-outstanding"
        tabIndex={-1}
        initial={
          reduceMotion
            ? { opacity: 0 }
            : { opacity: 0, y: 24, scale: 0.98 }
        }
        animate={
          reduceMotion
            ? { opacity: 1 }
            : { opacity: 1, y: 0, scale: 1 }
        }
        transition={{
          duration: reduceMotion ? 0.12 : 0.28,
          ease: [0.32, 0.72, 0, 1],
        }}
        className="relative z-10 flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[1.75rem] bg-[#fffefa] outline-none sm:max-h-[calc(100dvh-2rem)] sm:rounded-[1.75rem] sm:border sm:border-[#e5e3db] sm:shadow-card"
      >
        <div className="flex shrink-0 justify-center pt-3 pb-1 sm:hidden" aria-hidden="true">
          <span className="h-1.5 w-11 rounded-full bg-[#d9d9d1]" />
        </div>
        <div className="flex items-start justify-between gap-3 border-b border-[#e9e7df] px-5 pb-3 pt-2 sm:border-b-0 sm:px-6 sm:pb-4 sm:pt-6">
          <div className="min-w-0">
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
              Settle up
            </p>
            <h2
              id="settle-up-title"
              className="mt-0.5 break-words text-xl font-semibold leading-tight tracking-[-0.03em] text-[#20231d] sm:mt-1 sm:text-2xl sm:tracking-[-0.04em]"
            >
              {youPay ? `Pay ${friend.name}` : `Receive from ${friend.name}`}
            </h2>
            <p
              id="settle-up-outstanding"
              className="mt-1 text-sm text-[#73766d] tabular-nums"
            >
              Outstanding {formatPaise(absNet)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close settle up dialog"
            className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#73766d] transition hover:bg-[#f1f0e9] hover:text-[#20231d] active:scale-[.98] disabled:opacity-50"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-3 sm:px-6 sm:pb-5 sm:pt-4">
            <MoneyInput
              id="settle-amount"
              label="Amount"
              value={amount}
              onChange={(next) => {
                setAmount(next)
                setAmountError(null)
                setError(null)
              }}
              error={amountError}
              tone="warm"
            />
            {remainingPaise !== null && !amountError && (
              <p className="mt-2 inline-flex items-center rounded-lg bg-[#edf6da] px-2.5 py-1 text-xs font-semibold text-[#405424] tabular-nums">
                {remainingPaise === 0
                  ? 'Clears balance completely'
                  : `${formatPaise(remainingPaise)} left after this`}
              </p>
            )}

            <fieldset className="mt-3 sm:mt-4">
              <legend className="text-xs font-semibold text-[#4c5145]">
                Payment method
              </legend>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {METHOD_OPTIONS.map((opt) => (
                  <label
                    key={opt.value}
                    className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border px-3 py-2 text-center text-sm font-semibold transition ${
                      method === opt.value ? RADIO_ACTIVE : RADIO_IDLE
                    }`}
                  >
                    <input
                      type="radio"
                      name="settlement-method"
                      value={opt.value}
                      checked={method === opt.value}
                      onChange={() => {
                        setMethod(opt.value)
                        setError(null)
                      }}
                      className="sr-only"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            </fieldset>

            {method === 'UPI' && (
              <div className="mt-3 sm:mt-4">
                <UpiPaymentPanel
                  me={me}
                  friend={friend}
                  viewerIsPayer={youPay}
                  amountPaise={previewAmount}
                  note={note}
                  onClose={onClose}
                />
              </div>
            )}

            {method === 'UPI' && (
              <div className="mt-4">
                <label
                  htmlFor="settle-upi-ref"
                  className="block text-xs font-normal text-[#73766d]"
                >
                  UPI reference (optional)
                </label>
                <input
                  id="settle-upi-ref"
                  name="settle-upi-ref"
                  type="text"
                  autoComplete="off"
                  maxLength={120}
                  placeholder="Transaction ID or last 4 digits"
                  value={upiRef}
                  onChange={(e) => setUpiRef(e.target.value)}
                  className="mt-1 min-h-11 w-full rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-3 py-2.5 text-base text-[#20231d] placeholder:text-[#989990] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10 sm:text-sm"
                />
              </div>
            )}

            <div className="mt-4">
              <label
                htmlFor="settle-note"
                className="block text-xs font-normal text-[#73766d]"
              >
                Note (optional)
              </label>
              <input
                id="settle-note"
                name="settle-note"
                type="text"
                autoComplete="off"
                maxLength={500}
                placeholder="What was this for?"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="mt-1 min-h-11 w-full rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-3 py-2.5 text-base text-[#20231d] placeholder:text-[#989990] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10 sm:text-sm"
              />
            </div>

            <p className="mt-4 rounded-xl bg-[#f3f2eb] px-3.5 py-3 text-xs leading-5 text-[#73766d]">
              {youPay
                ? `You're marking this as paid. ${friend.name} will confirm before it changes your balance.`
                : `Mark received once ${friend.name} has paid you — the balance updates immediately. Share your UPI ID if they haven't paid yet.`}
            </p>
          </div>

          <div className="border-t border-[#e9e7df] bg-[#f8f7f1] px-5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-5 sm:pt-4">
            {error && (
              <p
                className="mb-3 rounded-xl bg-[#8e4236]/10 px-3 py-2 text-sm leading-5 text-[#8e4236]"
                role="alert"
              >
                {error}
              </p>
            )}
            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[#1d201b] px-4 py-3 text-sm font-bold text-[#d7ef91] transition hover:bg-[#2b2f28] active:scale-[0.97] disabled:opacity-50"
              >
                {submitting
                  ? 'Recording…'
                  : youPay
                    ? 'Mark as paid'
                    : 'Mark as received'}
              </button>
              <button
                type="button"
                onClick={onClose}
                disabled={busy}
                className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-3 text-sm font-semibold text-[#4c5145] transition hover:bg-[#f1f0e9] active:scale-[0.97] disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </form>
      </motion.div>
    </div>
  )
}
