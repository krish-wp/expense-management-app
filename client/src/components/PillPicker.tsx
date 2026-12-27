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
    <fieldset>
      <legend className={`text-xs font-normal ${warm ? 'text-[#73766d]' : 'text-neutral-600'}`}>
        {legend}
      </legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {options.map((opt) => (
          <label
            key={opt.value}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold transition ${
              value === opt.value
                ? warm
                  ? 'bg-[#d7ef91] text-[#20231d]'
                  : 'bg-indigo-600 text-white'
                : warm
                  ? 'border border-[#d9d9d1] bg-[#fffefa] text-[#4c5145] hover:bg-[#f8f7f1] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#59604f]'
                  : 'border border-neutral-300 bg-[#fffefa] text-neutral-700 hover:bg-neutral-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600'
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
