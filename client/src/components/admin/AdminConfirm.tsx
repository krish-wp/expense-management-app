import { useState, useEffect, useRef } from "react"
import { AlertTriangle } from "lucide-react"

type Props = {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  onConfirm: () => Promise<void> | void
  onCancel: () => void
}

/** Inline destructive confirmation — replaces window.confirm. */
export function AdminConfirm({
  open,
  title,
  description,
  confirmLabel = "Delete",
  onConfirm,
  onCancel,
}: Props) {
  const [busy, setBusy] = useState(false)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const confirmRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    cancelRef.current?.focus()

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault()
        onCancel()
      }
      if (e.key === "Tab") {
        e.preventDefault()
        if (e.shiftKey) {
          if (document.activeElement === cancelRef.current) {
            confirmRef.current?.focus()
          } else {
            cancelRef.current?.focus()
          }
        } else {
          if (document.activeElement === confirmRef.current) {
            cancelRef.current?.focus()
          } else {
            confirmRef.current?.focus()
          }
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [open, onCancel])

  if (!open) return null

  const handleConfirm = async () => {
    setBusy(true)
    try {
      await onConfirm()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 sm:p-6 w-full max-w-sm shadow-xl">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fae8e4] text-[#8e4236]">
            <AlertTriangle size={20} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-[#1d201b]">{title}</h2>
          </div>
        </div>
        <p className="mt-3 text-sm text-[#59604f] leading-relaxed">
          {description}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-xl border border-[#d9d9d1] bg-white px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            ref={confirmRef}
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className="rounded-xl bg-[#8e4236] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#7a382e] active:scale-[.98] transition disabled:opacity-50"
          >
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
