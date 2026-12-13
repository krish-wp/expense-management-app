import { useEffect, useRef, useState } from 'react'

/**
 * Animates a paise amount from its previous value to the target on change.
 * Jumps straight to the target when prefers-reduced-motion is set.
 */
export function useCountUp(target: number, duration = 650): number {
  const [value, setValue] = useState(0)
  const displayed = useRef(0)
  const raf = useRef(0)

  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const from = displayed.current
    if (reduce || from === target) {
      displayed.current = target
      setValue(target)
      return
    }

    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = Math.round(from + (target - from) * eased)
      displayed.current = next
      setValue(next)
      if (t < 1) raf.current = requestAnimationFrame(tick)
      else displayed.current = target
    }
    raf.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf.current)
  }, [target, duration])

  return value
}
