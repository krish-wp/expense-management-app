type Props = {
  className?: string
  width?: string | number
  height?: string | number
  radius?: string
}

export function Skeleton({
  className = '',
  width = '100%',
  height = '1em',
  radius = 'sm',
}: Props) {
  const radiusMap = {
    sm: '0.125rem',
    md: '0.375rem',
    lg: '0.5rem',
    full: '9999px',
    none: '0',
  }

  return (
    <span
      className={`block animate-pulse bg-neutral-200 rounded-${radiusMap[radius as keyof typeof radiusMap]} ${className}`}
      style={{ width, height }}
      aria-hidden="true"
    />
  )
}
