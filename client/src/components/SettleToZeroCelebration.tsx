import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Check, X } from 'lucide-react'
import { formatPaise } from '../api'
import { useCountUp } from '../hooks/useCountUp'

type Props = {
  open: boolean
  onClose: () => void
}

export function SettleToZeroCelebration({ open, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const reduceMotion = useReducedMotion()
  const amount = useCountUp(0, reduceMotion ? 0 : 750)

  useEffect(() => {
    if (!open) return
    const previous =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus({ preventScroll: true })
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    const timer = setTimeout(() => onClose(), 2600)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      clearTimeout(timer)
      document.body.style.overflow = previousOverflow
      previous?.focus()
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduceMotion ? 0.12 : 0.22, ease: 'easeOut' }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1d201b]/55 p-4"
      onClick={onClose}
    >
      <motion.div
        initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 12 }}
        animate={reduceMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
        transition={
          reduceMotion
            ? { duration: 0.12 }
            : { type: 'spring', duration: 0.42, bounce: 0.18 }
        }
        onClick={(e) => e.stopPropagation()}
        className="relative z-10 flex w-full max-w-sm flex-col items-center rounded-[2rem] border border-white/10 bg-[#1d201b] px-7 py-10 text-center text-white ring-1 ring-inset ring-white/[0.06] shadow-[var(--shadow-toast)]"
        aria-modal="true"
        role="dialog"
        aria-labelledby="celebrate-title"
      >
        <motion.div
          initial={reduceMotion ? { scale: 1 } : { scale: 0.72, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={
            reduceMotion
              ? { duration: 0 }
              : { type: 'spring', duration: 0.48, bounce: 0.3, delay: 0.06 }
          }
          className="mb-5 flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#d7ef91] text-[#1d201b]"
        >
          <Check size={32} strokeWidth={2.75} aria-hidden="true" />
        </motion.div>

        <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-white/55">
          All clear
        </p>
        <h2
          id="celebrate-title"
          className="mt-1.5 font-display text-3xl font-semibold tracking-[-0.04em] text-white"
        >
          You&apos;re square
        </h2>
        <p className="mt-2 text-sm text-white/65">
          Balance cleared — no one owes anyone.
        </p>

        <div className="mt-7 w-full rounded-2xl bg-white/[0.06] px-4 py-4 ring-1 ring-inset ring-white/[0.06]">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-white/50">
            Net position
          </p>
          <p className="mt-1 font-display text-5xl font-semibold tracking-[-0.06em] tabular-nums text-[#d7ef91]">
            {formatPaise(amount)}
          </p>
        </div>

        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#d7ef91] px-5 py-3 text-sm font-bold text-[#1d201b] transition hover:bg-[#c8e47a] active:scale-[0.97]"
        >
          <X size={16} aria-hidden="true" />
          Done
        </button>
      </motion.div>
    </motion.div>
  )
}
