type Option<T extends string> = { value: T; label: string }

type Props<T extends string> = {
  legend: string
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  tone?: 'warm'
}

export function PillPicker<T extends string>({
  legend,
  options,
  value,
  onChange,
  tone,
}: Props<T>) {
  const warm = tone === 'warm'
  return (
    <fieldset className="mt-4">
      <legend className={`text-xs font-semibold ${warm ? 'text-[#4c5145]' : 'text-neutral-600'}`}>
        {legend}
      </legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {options.map((opt) => (
          <label
            key={opt.value}
            className={`inline-flex min-h-11 cursor-pointer select-none items-center justify-center rounded-xl border px-3.5 py-2 text-sm font-semibold active:scale-[0.97] transition ${
              value === opt.value
                ? warm
                  ? 'border-[#1d201b] bg-[#1d201b] text-[#d7ef91]'
                  : 'border-indigo-600 bg-indigo-600 text-white'
                : warm
                  ? 'border-[#d9d9d1] bg-[#fffefa] text-[#4c5145] hover:bg-[#f8f7f1] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#526832]'
                  : 'border-neutral-300 bg-[#fffefa] text-neutral-700 hover:bg-neutral-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600'
            }`}
          >
            <input
              type="radio"
              name={legend}
              value={opt.value}
              checked={value === opt.value}
              onChange={() => onChange(opt.value)}
              className="sr-only"
            />
            {opt.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
