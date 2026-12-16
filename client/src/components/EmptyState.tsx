import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'

type Props = {
  icon: LucideIcon
  title: string
  hint?: string
  action?: ReactNode
  /** When true, renders the icon on an indigo chip instead of neutral. Use for primary empty states. */
  accent?: boolean
}

export function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
  accent = false,
}: Props) {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-10 text-center">
      <span
        className={`flex h-12 w-12 items-center justify-center rounded-full ${
          accent
            ? 'bg-indigo-600 text-white'
            : 'bg-neutral-100 text-neutral-400'
        }`}
      >
        <Icon size={22} aria-hidden="true" />
      </span>
      <p className="mt-3 text-sm font-semibold text-neutral-700">{title}</p>
      {hint && (
        <p className="mt-1 text-sm text-neutral-500 max-w-xs mx-auto">
          {hint}
        </p>
      )}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
