import { useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { formatPaise } from '../api'
import { useCountUp } from '../hooks/useCountUp'

type Props = {
  open: boolean
  onClose: () => void
}

export function SettleToZeroCelebration({ open, onClose }: Props) {
  const [animating, setAnimating] = useState(false)
  const durationRef = useRef(900)

  // Stagger the entrance animation when the celebration opens
  useEffect(() => {
    if (!open) {
      setAnimating(false)
      return
    }
    setAnimating(true)
  }, [open])

  // Auto-close after the celebration animation plays out
  useEffect(() => {
    if (!open || !animating) return
    const t = setTimeout(() => onClose(), durationRef.current + 400)
    return () => clearTimeout(t)
  }, [open, animating, onClose])

  const reduce =
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const amount = useCountUp(0, reduce ? 0 : 900)

  const opacity = animating ? 1 : 0
  const translateY = animating ? 0 : 20

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#1d201b]/55 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative z-10 flex h-[100dvh] w-full flex-col items-center justify-center bg-[#fffefa] outline-none sm:h-auto sm:max-h-[calc(100dvh-2rem)] sm:rounded-[1.75rem] sm:border sm:border-[#e5e3db] sm:shadow-card"
        aria-modal="true"
        role="dialog"
        aria-labelledby="celebrate-title"
      >
        <div className="mx-auto w-20 h-20 shrink-0 rounded-full bg-[#edf6da] flex items-center justify-center mb-6 sm:mb-8 transition-all duration-700 ease-out">
          <Check
            size={48}
            className={`text-[#405424] transition-transform duration-700 ease-out ${
              animating
                ? 'scale-100 rotate-0'
                : 'scale-50 rotate-180'
            }`}
            aria-hidden="true"
          />
        </div>

        <h2
          id="celebrate-title"
          className="text-2xl font-semibold tracking-tight text-[#20231d] sm:text-3xl transition-opacity duration-500"
          style={{ opacity, transform: `translateY(${translateY}px)` }}
        >
          You&apos;re square
        </h2>

        <p className="mt-2 text-sm text-[#73766d] transition-opacity duration-500" style={{ opacity, transform: `translateY(${translateY}px)` }}>
          Balance cleared — no one owes anyone.
        </p>

        <div className="mt-8 sm:mt-10">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#73766d]">
            Net position
          </p>
          <div className="mt-1">
            <span
              className={`whitespace-nowrap font-display text-6xl font-bold tracking-[-0.06em] tabular-nums text-[#20231d] transition-all duration-900`}
              style={{
                opacity,
                transform: `translateY(${translateY}px)`,
              }}
            >
              ₹{formatPaise(amount)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-10 sm:mt-12 inline-flex items-center gap-2 rounded-xl bg-[#d7ef91] px-5 py-3 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] transition"
        >
          <X size={16} aria-hidden="true" />
          Close
        </button>
      </div>
    </div>
  )
}
