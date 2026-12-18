import Link from '@/components/ui/Link'

export function Brand({
  light = false,
  descriptor = false,
}: {
  light?: boolean
  descriptor?: boolean
}) {
  return (
    <Link
      href="/"
      className="brand-link inline-flex items-center"
      aria-label="Grassruts home"
    >
      <span className={`brand ${light ? 'brand-light' : ''}`}>GRASSRUTS</span>
      {descriptor && (
        <span className="brand-descriptor hidden lg:inline">
          Community issue
          <br />
          reporting · Nigeria
        </span>
      )}
    </Link>
  )
}
