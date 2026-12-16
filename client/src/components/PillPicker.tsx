type Option<T extends string> = { value: T; label: string }

type Props<T extends string> = {
  legend: string
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
}

export function PillPicker<T extends string>({
  legend,
  options,
  value,
  onChange,
}: Props<T>) {
  return (
    <fieldset>
      <legend className="text-xs font-normal text-neutral-600">
        {legend}
      </legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {options.map((opt) => (
          <label
            key={opt.value}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-semibold transition ${
              value === opt.value
                ? 'bg-indigo-600 text-white'
                : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-indigo-600'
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
