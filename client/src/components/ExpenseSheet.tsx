import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AnimatePresence,
  animate,
  motion,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion'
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

const DISMISS_THRESHOLD = 110
const FLICK_VELOCITY = 420
const REST_WINDOW_MS = 50
const SHEET_SPRING = { type: 'spring' as const, duration: 0.42, bounce: 0.14 }
const SHEET_CLOSE_EASE = [0.32, 0.72, 0, 1] as const

export function ExpenseSheet({
  me,
  friend,
  open,
  onClose,
  onSubmit,
}: Props) {
  const [preview, setPreview] = useState<{ label: string } | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const expenseFormRef = useRef<{ requestSubmit: () => void }>(null)
  const lastDragRef = useRef({ t: 0, velocity: 0 })
  const dragControls = useDragControls()
  const reduceMotion = useReducedMotion()

  const y = useMotionValue(0)
  // Kept on a separate layer from AnimatePresence's mount/unmount opacity fade
  // so drag progress and open/close transitions never fight over the same style.
  const dragBackdropOpacity = useTransform(y, [0, 320], [1, 0])

  useEffect(() => {
    if (open) {
      y.set(0)
      setPreview(null)
    }
  }, [open, y])

  useEffect(() => {
    if (!open) return
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const focusTimer = setTimeout(() => {
      const input = document.getElementById('expense-title') as HTMLInputElement | null
      input?.focus({ preventScroll: true })
    }, 60)
    return () => {
      clearTimeout(focusTimer)
      previous?.focus()
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitting) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, submitting, onClose])

  const handleBackdropClick = useCallback(() => {
    if (!submitting) onClose()
  }, [submitting, onClose])

  const handleDragPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (reduceMotion || submitting) return
      // Ignore presses on interactive controls inside the header (e.g. Close button).
      if ((event.target as HTMLElement).closest('button, a, input')) return
      dragControls.start(event)
    },
    [dragControls, reduceMotion, submitting],
  )

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.12 : 0.22, ease: 'easeOut' }}
            className="absolute inset-0"
            onClick={handleBackdropClick}
          >
            <motion.div
              style={{ opacity: dragBackdropOpacity }}
              className="h-full w-full bg-[#1d201b]/50"
              aria-hidden="true"
            />
          </motion.div>
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="expense-sheet-title"
            tabIndex={-1}
            initial={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0, y: '100%' }
            }
            animate={
              reduceMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0 }
            }
            exit={
              reduceMotion
                ? { opacity: 0 }
                : { opacity: 0.9, y: '100%' }
            }
            transition={
              reduceMotion
                ? { duration: 0.12 }
                : { duration: 0.34, ease: SHEET_CLOSE_EASE }
            }
            drag={reduceMotion || submitting ? false : 'y'}
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0 }}
            dragElastic={{ top: 0.08, bottom: 0.35 }}
            dragMomentum={false}
            onDragStart={() => {
              lastDragRef.current = { t: performance.now(), velocity: 0 }
            }}
            onDrag={(_, info) => {
              if (!info.delta.y) return
              const now = performance.now()
              lastDragRef.current = {
                velocity: (info.delta.y / Math.max(now - lastDragRef.current.t, 8)) * 1000,
                t: now,
              }
            }}
            onDragEnd={(event, info) => {
              const cancelled = event.type === 'pointercancel'
              const rested = performance.now() - lastDragRef.current.t > REST_WINDOW_MS
              const velocity = cancelled || rested ? 0 : lastDragRef.current.velocity
              const flickedBack = velocity < -200
              if (
                !cancelled &&
                !flickedBack &&
                (info.offset.y > DISMISS_THRESHOLD || velocity > FLICK_VELOCITY)
              ) {
                onClose()
              } else {
                animate(y, 0, { ...SHEET_SPRING, velocity })
              }
            }}
            style={{ y }}
            className="relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[1.75rem] bg-[#fffefa] outline-none sm:max-h-[calc(100dvh-2rem)] sm:max-w-xl sm:rounded-[1.75rem] sm:border sm:border-[#e5e3db] sm:shadow-card"
          >
            {/* Mobile drag grabber — owns vertical drag so scrolling the form stays native */}
            <div
              className="drag-handle flex shrink-0 cursor-grab justify-center pt-3 pb-1 active:cursor-grabbing sm:hidden"
              style={{ touchAction: 'none' }}
              onPointerDown={handleDragPointerDown}
              aria-hidden="true"
            >
              <span className="h-1.5 w-11 rounded-full bg-[#d9d9d1]" />
            </div>

            <div
              className="flex items-start justify-between gap-3 border-b border-[#e9e7df] px-5 pb-3 pt-2 sm:border-b-0 sm:px-6 sm:pb-3 sm:pt-6"
              style={{ touchAction: 'pan-x' }}
              onPointerDown={handleDragPointerDown}
            >
              <div className="min-w-0">
                <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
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
                disabled={submitting}
                aria-label="Close add expense"
                className="-mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[#73766d] transition hover:bg-[#f1f0e9] hover:text-[#20231d] active:scale-[0.95] disabled:opacity-50"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {preview && (
              <div className="px-5 pt-3 sm:px-6">
                <p className="inline-flex max-w-full items-center rounded-xl bg-[#edf6da] px-3 py-1.5 text-xs font-semibold leading-5 text-[#405424] tabular-nums">
                  {preview.label}
                </p>
              </div>
            )}

            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-5 pt-2 sm:px-6">
                <ExpenseForm
                  ref={expenseFormRef}
                  me={me}
                  friend={friend}
                  onSubmit={onSubmit}
                  onCancel={onClose}
                  tone="plain"
                  onPreviewChange={setPreview}
                  onBusyChange={setSubmitting}
                />
              </div>
              <div className="border-t border-[#e9e7df] bg-[#f8f7f1] px-5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] pt-3 sm:px-6 sm:pb-5 sm:pt-4">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => expenseFormRef.current?.requestSubmit()}
                    className="inline-flex min-h-12 flex-1 items-center justify-center rounded-xl bg-[#1d201b] px-4 py-3 text-sm font-bold text-[#d7ef91] transition hover:bg-[#2b2f28] active:scale-[0.97] disabled:opacity-50"
                  >
                    {submitting ? 'Adding…' : 'Add expense'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={onClose}
                    className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-3 text-sm font-semibold text-[#4c5145] transition hover:bg-[#f1f0e9] active:scale-[0.97] disabled:opacity-50"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
