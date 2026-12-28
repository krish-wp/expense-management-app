const RADIUS_CLASS = {
  sm: 'rounded-sm',
  md: 'rounded-md',
  lg: 'rounded-lg',
  full: 'rounded-full',
  none: 'rounded-none',
} as const

type Radius = keyof typeof RADIUS_CLASS

type Props = {
  className?: string
  width?: string | number
  height?: string | number
  radius?: Radius
}

export function Skeleton({
  className = '',
  width = '100%',
  height = '1em',
  radius = 'sm',
}: Props) {
  return (
    <span
      className={`block animate-pulse bg-[#e9e7df] ${RADIUS_CLASS[radius]} ${className}`}
      style={{ width, height }}
      aria-hidden="true"
    />
  )
}
