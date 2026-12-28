import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

type ConfirmDialogProps = {
  isOpen: boolean
  onClose: () => void
  onConfirm: () => void
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  loading?: boolean
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  loading = false,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!isOpen) return
    dialogRef.current?.focus()
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseRef.current()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isOpen])

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center sm:items-center sm:p-4">
      <div
        className="absolute inset-0 bg-[#1d201b]/45"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        tabIndex={-1}
        className="relative z-10 flex h-[100dvh] w-full max-w-md flex-col overflow-hidden bg-[#f3f2eb] outline-none sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:rounded-[1.75rem] sm:border sm:border-[#e5e3db] sm:shadow-card"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e9e7df] px-4 pb-2.5 pt-[calc(0.5rem+env(safe-area-inset-top))] sm:border-b-0 sm:px-6 sm:pb-4 sm:pt-6">
          <div className="min-w-0">
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
              Confirm
            </p>
            <h2
              id="confirm-dialog-title"
              className="mt-0.5 break-words text-xl font-semibold leading-tight tracking-[-0.03em] text-[#20231d] sm:mt-1 sm:text-2xl sm:tracking-[-0.04em]"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close dialog"
            className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#73766d] transition hover:bg-[#f1f0e9] hover:text-[#20231d] active:scale-[.98] disabled:opacity-50"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {description && (
          <div className="px-4 py-3 sm:px-6 sm:pt-4 sm:pb-3">
            <p className="text-sm text-[#73766d] leading-relaxed">{description}</p>
          </div>
        )}

        <div className="border-t border-[#e9e7df] bg-[#f3f2eb] px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-5 sm:pt-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] transition hover:bg-[#f8f7f1] active:scale-[.98] disabled:opacity-50"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={loading}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#405424] active:scale-[.98] disabled:opacity-50"
            >
              {loading ? 'Processing…' : confirmLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
