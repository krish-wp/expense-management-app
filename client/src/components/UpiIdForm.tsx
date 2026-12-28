import { useEffect, useState, type FormEvent } from 'react'
import { Check, Copy } from 'lucide-react'
import { api, type User } from '../api'
import { isValidUpiId } from '../upi'

type Props = {
  upiId: string | null
  onUpdated: (user: User) => void
}

export function UpiIdForm({ upiId, onUpdated }: Props) {
  const [value, setValue] = useState(upiId ?? '')
  const [fieldError, setFieldError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [copied, setCopied] = useState(false)

  const trimmed = value.trim()
  const isValid = trimmed !== '' && isValidUpiId(trimmed)
  const hasChanged = trimmed !== (upiId ?? '').trim()
  const canSave = !busy && isValid && hasChanged

  useEffect(() => {
    if (!message && !copied) return
    const timer = setTimeout(() => {
      setMessage(null)
      setCopied(false)
    }, 2500)
    return () => clearTimeout(timer)
  }, [message, copied])

  async function copyText(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      textarea.remove()
      return ok
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault()
    setError(null)
    setMessage(null)
    if (!isValid) {
      setFieldError('Enter a valid UPI ID like name@bank.')
      return
    }

    setBusy(true)
    try {
      const { user } = await api.updateUpi(trimmed)
      onUpdated(user)
      setValue(trimmed)
      setMessage('UPI ID saved')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save UPI ID')
    } finally {
      setBusy(false)
    }
  }

  async function handleRemove() {
    setError(null)
    setMessage(null)
    setCopied(false)
    setBusy(true)
    try {
      const { user } = await api.updateUpi(null)
      onUpdated(user)
      setValue('')
      setConfirmRemove(false)
      setMessage('UPI ID removed')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove UPI ID')
    } finally {
      setBusy(false)
    }
  }

  async function handleCopyUpi() {
    if (!upiId) return
    const ok = await copyText(upiId)
    if (ok) setCopied(true)
  }

  return (
    <form
      onSubmit={handleSave}
      noValidate
      className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5"
      aria-busy={busy}
    >
      <div>
        {upiId && (
          <div className="mb-3 flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#d9d9d1] bg-[#f8f7f1] px-3 py-2 text-sm font-semibold text-[#4c5145]"
            >
              <span className="whitespace-nowrap tabular-nums">{upiId}</span>
              <button
                type="button"
                onClick={handleCopyUpi}
                disabled={busy}
                aria-label={copied ? 'UPI ID copied' : 'Copy UPI ID'}
                className="rounded-lg p-1 text-[#4c5145] hover:bg-[#ecefe2] active:scale-[.98] disabled:opacity-50 transition"
              >
                {copied ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Copy size={14} aria-hidden="true" />
                )}
              </button>
            </span>
          </div>
        )}
        <label
          htmlFor="profile-upi-id"
          className="block text-xs font-normal text-[#73766d]"
        >
          UPI ID
        </label>
        <input
          id="profile-upi-id"
          name="upiId"
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="name@bank"
          maxLength={321}
          aria-invalid={fieldError ? true : undefined}
          aria-describedby={['profile-upi-help', fieldError && 'profile-upi-error'].filter(Boolean).join(' ') || undefined}
          value={value}
          onChange={(e) => {
            const next = e.target.value
            setValue(next)
            setError(null)
            const t = next.trim()
            if (t !== '' && !isValidUpiId(t)) {
              setFieldError('Enter a valid UPI ID like name@bank.')
            } else {
              setFieldError(null)
            }
          }}
          className={`mt-1 w-full rounded-xl border bg-[#fffefa] px-3 py-2.5 text-sm text-[#20231d] placeholder:text-[#989990] focus:ring-2 ${
            fieldError || error
              ? 'border-[#8e4236] focus:border-[#8e4236] focus:ring-[#8e4236]/10'
              : 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-[#20231d]/10'
          }`}
        />
        {fieldError && (
          <p id="profile-upi-error" className="mt-1 text-xs text-[#8e4236]">
            {fieldError}
          </p>
        )}
        <p id="profile-upi-help" className="mt-1 text-xs leading-5 text-[#73766d]">
          Friends can pay you directly in their UPI app. Use an ID you control.
        </p>
      </div>

      {error && (
        <p className="mt-2 text-sm text-[#8e4236]" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="mt-2 text-sm font-medium text-[#526832]" role="status">
          {message}
        </p>
      )}

      {confirmRemove ? (
        <div className="mt-3">
          <p className="text-sm leading-6 text-[#73766d]">
            Remove your saved UPI ID? Friends won&apos;t be able to pay you via
            UPI links.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleRemove()}
              disabled={busy}
              className="rounded-xl bg-[#8e4236] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#75362d] active:scale-[.98] disabled:opacity-50 transition"
            >
              {busy ? 'Removing…' : 'Yes, remove'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmRemove(false)}
              disabled={busy}
              className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="submit"
            disabled={!canSave}
            className="rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50 transition"
          >
            {busy ? 'Saving…' : 'Save UPI ID'}
          </button>
          {upiId && (
            <button
              type="button"
              onClick={() => setConfirmRemove(true)}
              disabled={busy}
              className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50 transition"
            >
              Remove UPI ID
            </button>
          )}
        </div>
      )}
    </form>
  )
}
