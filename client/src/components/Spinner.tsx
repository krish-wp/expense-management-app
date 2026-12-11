import { Loader2 } from 'lucide-react'

type Props = {
  label?: string
}

export function Spinner({ label = 'Loading…' }: Props) {
  return (
    <div
      role="status"
      className="flex flex-col items-center justify-center gap-2 py-16 text-neutral-500"
    >
      <Loader2
        size={24}
        className="animate-spin text-indigo-600"
        aria-hidden="true"
      />
      <p className="text-xs">{label}</p>
    </div>
  )
}
