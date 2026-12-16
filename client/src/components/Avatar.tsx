type Props = {
  name: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
  /** Accessible label announced by screen readers. Defaults to the person's name. */
  ariaLabel?: string
}

const palettes = [
  'bg-indigo-500 text-white',
  'bg-sky-500 text-white',
  'bg-amber-500 text-white',
  'bg-violet-500 text-white',
  'bg-blue-500 text-white',
]

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function hash(name: string): number {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0
  return Math.abs(h)
}

const sizes = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
}

export function Avatar({
  name,
  size = 'md',
  className = '',
  ariaLabel,
}: Props) {
  const palette = palettes[hash(name) % palettes.length]
  return (
    <span
      aria-label={ariaLabel ?? name}
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold select-none ${sizes[size]} ${palette} ${className}`}
    >
      {initials(name)}
    </span>
  )
}
