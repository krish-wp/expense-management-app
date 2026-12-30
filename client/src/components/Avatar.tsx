type Props = {
  name: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
  /** Accessible label announced by screen readers. Defaults to the person's name. */
  ariaLabel?: string
}

const palettes = [
  'bg-[#f1f0e9] text-[#59604f]',
  'bg-[#e8d8c6] text-[#72583d]',
  'bg-[#dbe7df] text-[#385a47]',
  'bg-[#e8dfe8] text-[#665267]',
  'bg-[#dfe5ec] text-[#45546a]',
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
      role="img"
      aria-label={ariaLabel ?? name}
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold select-none ${sizes[size]} ${palette} ${className}`}
    >
      {initials(name)}
    </span>
  )
}
