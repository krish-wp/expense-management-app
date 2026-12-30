import { CircleAlert } from 'lucide-react'
import type { Ref } from 'react'

type Props = {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  required?: boolean
  error?: string | null
  autoComplete?: string
  tone?: 'warm'
  inputRef?: Ref<HTMLInputElement>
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
  tone,
  inputRef,
}: Props) {
  const hasError = error != null && error.length > 0
  const warm = tone === 'warm'
  return (
    <div>
      <label
        htmlFor={id}
        className={`block text-xs font-normal ${warm ? 'text-[#73766d]' : 'text-neutral-600'}`}
      >
        {label}
      </label>
      <div className="relative mt-1">
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm ${
            warm ? 'text-[#73766d]' : 'text-neutral-500'
          }`}
        >
          ₹
        </span>
        <input
          id={id}
          ref={inputRef}
          name={id}
          type="text"
          inputMode="decimal"
          required={required}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          aria-invalid={hasError}
          aria-describedby={hasError ? `${id}-error` : undefined}
          onChange={(e) => onChange(e.target.value)}
          className={`w-full rounded-xl border bg-[#fffefa] pl-7 ${
            hasError ? 'pr-8' : 'pr-3'
          } py-2.5 placeholder:text-neutral-400 tabular-nums focus:outline-none focus-visible:outline-none ${
            warm ? 'text-base sm:text-sm' : 'text-sm'
          } ${
            hasError
              ? 'border-[#8e4236] focus:border-[#8e4236] focus:ring-2 focus:ring-[#8e4236]/15'
              : warm
                ? 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10'
                : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
          }`}
        />
        {hasError && (
            <CircleAlert
              size={14}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8e4236]"
              aria-hidden="true"
            />
        )}
      </div>
      {hasError && (
        <p
          id={`${id}-error`}
          className="mt-1.5 text-xs text-[#8e4236]"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  )
}
