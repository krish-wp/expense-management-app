import type { ReactNode } from "react"

type Props = {
  children: ReactNode
  /** Minimum width before horizontal scroll kicks in on mobile. */
  minWidth?: string
  /** Accessible label for the table. */
  label?: string
}

/** Responsive table wrapper — scrolls horizontally on narrow screens. */
export function AdminTable({ children, minWidth = "640px", label }: Props) {
  return (
    <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left" style={{ minWidth }} aria-label={label}>
          {children}
        </table>
      </div>
    </div>
  )
}

type ThProps = {
  children: ReactNode
  align?: "left" | "right"
}

export function AdminTh({ children, align = "left" }: ThProps) {
  return (
    <th
      className={`px-4 py-3 text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[#73766d] border-b border-[#e5e3db] whitespace-nowrap ${
        align === "right" ? "text-right" : "text-left"
      }`}
      scope="col"
    >
      {children}
    </th>
  )
}

/** Truncated CUID display — full ID on hover via title attribute. */
export function AdminId({ id }: { id: string }) {
  return (
    <span
      title={id}
      className="text-xs tabular-nums text-[#a0a399] font-mono"
    >
      {id.length > 10 ? `${id.slice(0, 8)}…` : id}
    </span>
  )
}

/** Date cell using en-IN format per app conventions. */
export function AdminDate({ value }: { value: string }) {
  return (
    <span className="text-sm text-[#59604f] whitespace-nowrap tabular-nums">
      {new Date(value).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })}
    </span>
  )
}

/** Status badge — uses money color palette for semantic states. */
export function AdminBadge({
  variant,
  children,
}: {
  variant: "positive" | "negative" | "neutral"
  children: ReactNode
}) {
  const styles = {
    positive: "bg-[#526832]/10 text-[#405424]",
    negative: "bg-[#8e4236]/10 text-[#8e4236]",
    neutral: "bg-[#f1f0e9] text-[#73766d]",
  }
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[0.68rem] font-semibold whitespace-nowrap ${styles[variant]}`}
    >
      {children}
    </span>
  )
}
