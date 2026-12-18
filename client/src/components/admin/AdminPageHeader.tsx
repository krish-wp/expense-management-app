import type { ReactNode } from "react"

type Props = {
  eyebrow: string
  title: string
  description?: string
  action?: ReactNode
}

/** Consistent page header for all admin pages. */
export function AdminPageHeader({ eyebrow, title, description, action }: Props) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 mb-6">
      <div>
        <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
          {eyebrow}
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-[-0.03em] text-[#1d201b] sm:text-3xl">
          {title}
        </h1>
        {description && (
          <p className="mt-1 text-sm text-[#73766d] max-w-lg">{description}</p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}
