import { CircleAlert } from 'lucide-react'

type Props = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
  error?: string | null
  autoComplete?: string
}

export function MoneyInput({
  id,
  label,
  value,
  onChange,
  placeholder = '0',
  required = true,
  error,
  autoComplete = 'off',
}: Props) {
  const hasError = error != null && error.length > 0
  return (
    <div>
      <label
        htmlFor={id}
        className="block text-xs font-normal text-neutral-600"
      >
        {label}
      </label>
      <div className="relative mt-1">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-neutral-500"
        >
          ₹
        </span>
        <input
          id={id}
          name={id}
          type="text"
          inputMode="decimal"
          required={required}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full rounded-lg border bg-white pl-7 pr-3 py-2.5 text-sm placeholder:text-neutral-400 tabular-nums ${
            hasError
              ? 'border-red-500 focus:ring-red-500 focus:ring-1'
              : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
          }`}
        />
        {hasError && (
          <CircleAlert
            size={14}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
            aria-hidden="true"
          />
        )}
      </div>
    </div>
  )
}
