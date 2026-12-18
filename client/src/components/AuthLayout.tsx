import type { ReactNode } from 'react'

type Props = {
  eyebrow: string
  title: string
  description: string
  children: ReactNode
  footer: ReactNode
}

export function AuthLayout({
  eyebrow,
  title,
  description,
  children,
  footer,
}: Props) {
  return (
    <main className="relative flex min-h-[calc(100dvh_-_4.25rem_-_env(safe-area-inset-top))] flex-col items-center justify-center overflow-hidden bg-[#f3f2eb] px-4 py-6 sm:px-6 sm:py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-24 -top-16 h-64 w-64 rounded-full border border-[#dfe2d1] sm:-right-36 sm:-top-32 sm:h-96 sm:w-96"
      />
      <div className="grid w-full max-w-md overflow-hidden rounded-[2rem] border border-[#e5e3db] bg-[#fffefa] shadow-[0_24px_70px_rgba(31,35,27,0.10)] sm:max-w-5xl sm:rounded-[2.5rem] lg:grid-cols-[0.92fr_1.08fr]">
        <aside className="relative isolate overflow-hidden bg-[#1d201b] px-4 py-6 text-white sm:px-6 sm:py-8 lg:flex lg:min-h-[560px] lg:flex-col lg:justify-between lg:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full border border-white/10 sm:-right-20 sm:-top-24 sm:h-72 sm:w-72"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full border border-white/10 sm:-right-10 sm:-top-14 sm:h-52 sm:w-52"
          />
          <div className="relative">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-[0.62rem] font-bold uppercase tracking-[0.18em] text-white/65">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d7ef91]" />
              Shared, made simple
            </p>
            <h2 className="mt-5 max-w-sm text-2xl font-semibold leading-[1.12] tracking-[-0.05em] sm:text-3xl sm:mt-7">
              Good money moments,
              <span className="block text-[#d7ef91]">minus the awkward.</span>
            </h2>
            <p className="mt-3 max-w-sm text-sm leading-6 text-white/65">
              Clear balances, thoughtful splits, and an easier way to settle up
              with the people you share life with.
            </p>
          </div>
          <p className="relative mt-6 border-t border-white/15 pt-4 text-xs font-medium tracking-wide text-white/45">
            Your shared ledger, always in good company.
          </p>
        </aside>

        <section className="px-4 py-6 sm:px-7 sm:py-8 lg:px-12 lg:py-12">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-[#73766d]">
            {eyebrow}
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-[-0.05em] text-[#20231d] sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#73766d]">{description}</p>
          {children}
          <div className="mt-5 sm:mt-6 border-t border-[#e9e7df] pt-4 sm:pt-5">{footer}</div>
        </section>
      </div>
    </main>
  )
}
