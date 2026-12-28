import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { type SplitMode, type User } from '../api'
import ExpenseForm from './ExpenseForm'

type Props = {
  me: User
  friend: User
  open: boolean
  onClose: () => void
  onSubmit: (input: {
    title: string
    amountPaise: number
    paidById: string
    splitMode: SplitMode
    otherSharePaise?: number
  }) => Promise<void>
}

export function ExpenseSheet({
  me,
  friend,
  open,
  onClose,
  onSubmit,
}: Props) {
  const [dragging, setDragging] = useState(false)
  const [dragY, setDragY] = useState(0)
  const [preview, setPreview] = useState<{ label: string } | null>(null)
  const dialogRef = useRef<HTMLDivElement>(null)
  const startYRef = useRef(0)
  const formRef = useRef<HTMLDivElement>(null)
  const expenseFormRef = useRef<{ requestSubmit: () => void }>(null)
  const startSheetYRef = useRef(0)

  // Focus management — focus title input on open, restore on close
  useEffect(() => {
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    if (open) {
      const input = document.getElementById('expense-title') as
        | HTMLInputElement
        | null
      input?.focus({ preventScroll: true })
    }
    return () => {
      if (open && previous) previous.focus()
    }
  }, [open])

  // Body scroll lock while sheet is open
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    if (open) document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  // Escape to close (not while submitting/dragging)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !dragging) onClose()
    }
    if (open) window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, dragging, onClose])

  const DISMISS_THRESHOLD = 120

  const handleBackdropClick = useCallback(
    (event: React.MouseEvent) => {
      if (event.target !== event.currentTarget) return
      onClose()
    },
    [onClose],
  )

  const handlePointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (dragging) return
      setDragging(true)
      startYRef.current = event.clientY
      startSheetYRef.current = dragY
    },
    [dragging, dragY],
  )

  const handlePointerMove = useCallback(
    (event: React.PointerEvent) => {
      if (!dragging) return
      const dy = event.clientY - startYRef.current
      const next = Math.max(0, startSheetYRef.current + dy)
      setDragY(next)
    },
    [dragging],
  )

  const handlePointerUp = useCallback(() => {
    if (!dragging) return
    setDragging(false)
    if (dragY > DISMISS_THRESHOLD) {
      onClose()
    } else {
      setDragY(0)
    }
  }, [dragging, dragY, onClose])

  const sheetTransform = open ? `translateY(${dragY}px)` : 'translateY(100dvh)'

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch justify-center sm:items-center sm:p-4"
      onClick={handleBackdropClick}
    >
        <div
          className={`absolute inset-0 bg-[#1d201b]/45 transition-opacity duration-280 ${
            open ? 'opacity-100' : 'opacity-0'
          }`}
          aria-hidden="true"
        />
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="expense-sheet-title"
          tabIndex={-1}
          className="relative z-10 flex h-[100dvh] w-full flex-col overflow-hidden bg-[#fffefa] outline-none sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:max-w-xl sm:rounded-[1.75rem] sm:border sm:border-[#e5e3db] sm:shadow-card"
          style={{ transform: sheetTransform }}
        >
          {/* Header — grabber + title + close */}
          <div
            className="flex items-start justify-between gap-3 border-b border-[#e9e7df] px-4 pb-2.5 pt-[calc(0.5rem+env(safe-area-inset-top))] sm:border-b-0 sm:px-6 sm:pb-4 sm:pt-6"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            style={{ touchAction: 'pan-y' }}
          >
            <div className="min-w-0">
              <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
                Add expense
              </p>
              <h2
                id="expense-sheet-title"
                className="mt-0.5 break-words text-xl font-semibold leading-tight tracking-[-0.03em] text-[#20231d] sm:mt-1 sm:text-2xl sm:tracking-[-0.04em]"
              >
                Shared with {friend.name}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={dragging}
              aria-label="Close add expense"
              className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#73766d] transition hover:bg-[#f1f0e9] hover:text-[#20231d] active:scale-[.98] disabled:opacity-50"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {/* Grabber handle (mobile only) */}
          <div
            className="mx-auto mt-2 mb-1 h-1.5 w-12 rounded-full bg-[#e5e3db] sm:hidden"
            aria-hidden="true"
          />

          {preview && (
            <div className="px-4 sm:px-6">
              <p className="text-xs font-medium leading-5 text-[#73766d] tabular-nums">
                {preview.label}
              </p>
            </div>
          )}

          <div
            ref={formRef}
            className="flex min-h-0 flex-1 flex-col"
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-3 sm:px-6 sm:pb-5 sm:pt-4">
              <ExpenseForm
                ref={expenseFormRef}
                me={me}
                friend={friend}
                onSubmit={onSubmit}
                onCancel={onClose}
                tone="plain"
                autoFocus
                onPreviewChange={setPreview}
              />
            </div>
            {/* Sticky CTA footer */}
            <div className="border-t border-[#e9e7df] bg-[#f8f7f1] px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-5 sm:pt-4">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => expenseFormRef.current?.requestSubmit()}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#405424] active:scale-[.98] disabled:opacity-50"
                >
                  Add expense
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] transition hover:bg-[#f8f7f1] active:scale-[.98]"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }
