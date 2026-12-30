import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type FormEvent,
} from 'react'
import { type Expense, type SplitMode, type User, formatPaise, parseRupeesToPaise } from '../api'
import { MoneyInput } from './MoneyInput'
import { PillPicker } from './PillPicker'

type Mode = 'PAID_BY_YOU' | 'PAID_BY_FRIEND'

type Props = {
  me: User
  friend: User
  expense?: Expense
  onSubmit: (input: {
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
    otherSharePaise?: number
  }) => Promise<void>
  onCancel?: () => void
  tone?: 'warm' | 'plain'
  autoFocus?: boolean
  onPreviewChange?: (preview: SplitPreview | null) => void
  onBusyChange?: (busy: boolean) => void
}

type FormHandle = {
  requestSubmit: () => void
}

type SplitPreview = {
  label: string
}

function computeSplitPreview({
  amountPaise,
  mode,
  split,
  friendSharePaise,
  friendName,
}: {
  amountPaise: number
  mode: Mode
  split: SplitMode
  friendSharePaise: number
  friendName: string
}): SplitPreview | null {
  if (!amountPaise || amountPaise <= 0) return null

  let otherSharePaise: number
  let splitLabel: string

  if (split === 'NONE') {
    otherSharePaise = mode === 'PAID_BY_YOU' ? amountPaise : 0
    splitLabel =
      mode === 'PAID_BY_YOU'
        ? 'Not split — you cover the full amount'
        : 'Not split — your friend covers the full amount'
  } else if (split === 'EQUAL') {
    const base = Math.floor(amountPaise / 2)
    otherSharePaise = base
    splitLabel = 'Split equally'
  } else {
    otherSharePaise = friendSharePaise
    splitLabel = 'Custom share'
  }

  const friendOwesMePaise =
    mode === 'PAID_BY_YOU' ? otherSharePaise : -otherSharePaise

  let label: string
  if (split === 'NONE') {
    label = splitLabel
  } else if (friendOwesMePaise > 0) {
    label = `${splitLabel} — ${friendName} owes you ${formatPaise(friendOwesMePaise)}`
  } else if (friendOwesMePaise < 0) {
    label = `${splitLabel} — you pay ${formatPaise(-friendOwesMePaise)}`
  } else {
    label = `${splitLabel} — even split, no balance change`
  }

  return { label }
}

function fromExpense(
  expense: Expense,
  me: User,
): { mode: Mode; split: SplitMode; friendShare: string } {
  const split = expense.splitMode
  let friendShare = ''
  if (split === 'CUSTOM' && expense.otherSharePaise !== null) {
    const friendPaise =
      expense.paidBy.id === me.id
        ? expense.otherSharePaise
        : expense.amountPaise - expense.otherSharePaise
    friendShare = (friendPaise / 100).toString()
  }
  return {
    mode: expense.paidBy.id === me.id ? 'PAID_BY_YOU' : 'PAID_BY_FRIEND',
    split,
    friendShare,
  }
}

const modeOptions: { value: Mode; label: string }[] = [
  { value: 'PAID_BY_YOU', label: 'Paid by you' },
  { value: 'PAID_BY_FRIEND', label: 'Paid by friend' },
]

const splitOptions: { value: SplitMode; label: string }[] = [
  { value: 'NONE', label: 'Not split' },
  { value: 'EQUAL', label: 'Split equally' },
  { value: 'CUSTOM', label: 'Custom share' },
]

const ExpenseForm = forwardRef<FormHandle, Props>(
  ({ me, friend, expense, onSubmit, onCancel, tone, autoFocus, onPreviewChange, onBusyChange }, ref) => {
    const warm = tone === 'warm'
    const plain = tone === 'plain'
    const initial = expense
      ? fromExpense(expense, me)
      : { mode: 'PAID_BY_YOU' as Mode, split: 'NONE' as SplitMode, friendShare: '' }
    const [title, setTitle] = useState(expense?.title ?? '')
    const [amount, setAmount] = useState(
      expense ? (expense.amountPaise / 100).toString() : '',
    )
    const [mode, setMode] = useState<Mode>(initial.mode)
    const [split, setSplit] = useState<SplitMode>(initial.split)
    const [friendShare, setFriendShare] = useState(initial.friendShare)
    const [error, setError] = useState<string | null>(null)
    const [fieldErrors, setFieldErrors] = useState<{
      title?: string
      amount?: string
      friendShare?: string
    }>({})
    const [busy, setBusy] = useState(false)
    const titleRef = useRef<HTMLInputElement>(null)
    const amountRef = useRef<HTMLInputElement>(null)
    const friendShareRef = useRef<HTMLInputElement>(null)
    const formRef = useRef<HTMLFormElement>(null)

    useImperativeHandle(ref, () => ({
      requestSubmit: () => formRef.current?.requestSubmit(),
    }))

    // Live split preview — recomputed whenever amount/split/payer/share changes.
    useEffect(() => {
      const amountPaise = parseRupeesToPaise(amount)
      if (!amountPaise) {
        onPreviewChange?.(null)
        return
      }
      const friendSharePaise =
        split === 'CUSTOM' ? parseRupeesToPaise(friendShare, true) ?? 0 : 0
      onPreviewChange?.(
        computeSplitPreview({
          amountPaise,
          mode,
          split,
          friendSharePaise,
          friendName: friend.name,
        }),
      )
    }, [amount, mode, split, friendShare, friend.name, onPreviewChange])

    async function handleSubmit(e: FormEvent) {
      e.preventDefault()
      setError(null)
      setFieldErrors({})
      if (!title.trim()) {
        setFieldErrors({ title: 'Add a short description, like Dinner.' })
        titleRef.current?.focus()
        return
      }

      const amountPaise = parseRupeesToPaise(amount)
      if (amountPaise === null) {
        setFieldErrors({
          amount: amount.trim()
            ? 'Enter a valid amount greater than ₹0.'
            : 'Enter the expense amount.',
        })
        amountRef.current?.focus()
        return
      }

      let otherSharePaise: number | undefined
      if (split === 'CUSTOM') {
        const share = parseRupeesToPaise(friendShare, true)
        if (share === null) {
          setFieldErrors({
            friendShare: friendShare.trim()
              ? "Enter a valid share amount for your friend."
              : "Enter your friend's share, or use 0.",
          })
          friendShareRef.current?.focus()
          return
        }
        if (share > amountPaise) {
          setFieldErrors({
            friendShare: "Your friend's share can't be more than the total.",
          })
          friendShareRef.current?.focus()
          return
        }
        otherSharePaise =
          mode === 'PAID_BY_YOU' ? share : amountPaise - share
      }

      setBusy(true)
      onBusyChange?.(true)
      try {
        await onSubmit({
          title: title.trim(),
          amountPaise,
          paidById: mode === 'PAID_BY_YOU' ? me.id : friend.id,
          splitMode: split,
          ...(otherSharePaise !== undefined ? { otherSharePaise } : {}),
        })
        if (!expense) {
          setTitle('')
          setAmount('')
          setMode('PAID_BY_YOU')
          setSplit('NONE')
          setFriendShare('')
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to save expense')
      } finally {
        setBusy(false)
        onBusyChange?.(false)
      }
    }

    return (
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        noValidate
        className={
          plain
            ? ''
            : warm
              ? 'rounded-[1.5rem] border-0 bg-[#f3f2eb] p-4 sm:p-5'
              : 'rounded-xl border border-neutral-200 bg-white p-4 sm:p-5 shadow-card'
        }
      >
        {!plain && (
          <p className={`text-sm font-semibold ${warm ? 'text-[#20231d]' : ''}`}>
            {expense ? 'Edit expense' : 'Add expense'}
          </p>
        )}

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div className="col-span-full sm:col-span-1">
            <label
              htmlFor="expense-title"
              className={`block text-xs font-normal ${warm ? 'text-[#73766d]' : 'text-neutral-600'}`}
            >
              Title
            </label>
            <input
              id="expense-title"
              ref={titleRef}
              name="title"
              type="text"
              required
              maxLength={200}
              autoComplete="off"
              autoFocus={autoFocus}
              placeholder="e.g. Dinner…"
              value={title}
              aria-invalid={Boolean(fieldErrors.title)}
              aria-describedby={fieldErrors.title ? 'expense-title-error' : undefined}
              onChange={(e) => {
                setTitle(e.target.value)
                setFieldErrors((current) => ({ ...current, title: undefined }))
                setError(null)
              }}
              className={`mt-1 w-full rounded-xl border bg-[#fffefa] px-3 py-2.5 text-base sm:text-sm placeholder:text-neutral-400 ${
                fieldErrors.title
                  ? 'border-[#8e4236] focus:border-[#8e4236] focus:ring-2 focus:ring-[#8e4236]/15'
                  : warm || plain
                    ? 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10'
                    : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
              }`}
            />
            {fieldErrors.title && (
              <p
                id="expense-title-error"
                className="mt-1.5 text-xs text-[#8e4236]"
                role="alert"
              >
                {fieldErrors.title}
              </p>
            )}
          </div>

          <div className="col-span-full sm:col-span-1">
            <MoneyInput
              id="expense-amount"
              inputRef={amountRef}
              label="Amount"
              value={amount}
              onChange={(value) => {
                setAmount(value)
                setFieldErrors((current) => ({ ...current, amount: undefined }))
                setError(null)
              }}
              error={fieldErrors.amount}
              tone={warm || plain ? 'warm' : undefined}
            />
          </div>
        </div>

        <PillPicker
          legend="Split"
          options={splitOptions}
          value={split}
          onChange={setSplit}
          tone={warm || plain ? 'warm' : undefined}
        />

        {split === 'CUSTOM' && (
          <div className="mt-3">
            <MoneyInput
              id="expense-friend-share"
              inputRef={friendShareRef}
              label="Friend's share"
              value={friendShare}
              onChange={(value) => {
                setFriendShare(value)
                setFieldErrors((current) => ({ ...current, friendShare: undefined }))
                setError(null)
              }}
              error={fieldErrors.friendShare}
              tone={warm || plain ? 'warm' : undefined}
            />
            <p className={`mt-1.5 text-xs ${warm || plain ? 'text-[#73766d]' : 'text-neutral-500'}`}>
              The rest is yours. Friend owes you their share if you paid.
            </p>
          </div>
        )}

        <PillPicker
          legend="Paid by"
          options={modeOptions}
          value={mode}
          onChange={setMode}
          tone={warm || plain ? 'warm' : undefined}
        />

        {error && (
          <p
            className="mt-3 rounded-xl bg-[#8e4236]/10 px-3 py-2 text-sm text-[#8e4236]"
            role="alert"
          >
            {error}
          </p>
        )}
        {!plain && (
          <div className="mt-3 flex flex-col sm:flex-row gap-2">
            <button
              type="submit"
              disabled={busy}
              className={
                warm
                  ? 'rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50 transition'
                  : 'rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition'
              }
            >
              {busy ? 'Saving…' : expense ? 'Save' : 'Add'}
            </button>
            {onCancel && (
              <button
                type="button"
                onClick={onCancel}
                disabled={busy}
                className={
                  warm
                    ? 'rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition'
                    : 'rounded-lg border border-neutral-300 bg-[#fffefa] px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition'
                }
              >
                Cancel
              </button>
            )}
          </div>
        )}
      </form>
    )
  }
)

export default ExpenseForm
