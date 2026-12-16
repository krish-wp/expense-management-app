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
    <main className="relative flex min-h-[calc(100vh-3.75rem)] items-center justify-center overflow-hidden bg-[#f3f2eb] px-4 py-7 sm:px-6 sm:py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-36 -top-32 h-96 w-96 rounded-full border border-[#dfe2d1]"
      />
      <div className="grid w-full max-w-5xl overflow-hidden rounded-[2rem] border border-[#e5e3db] bg-[#fffefa] shadow-[0_24px_70px_rgba(31,35,27,0.10)] lg:grid-cols-[0.92fr_1.08fr]">
        <aside className="relative isolate overflow-hidden bg-[#1d201b] px-6 py-7 text-white sm:px-9 sm:py-9 lg:flex lg:min-h-[620px] lg:flex-col lg:justify-between lg:p-11">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/10"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-14 h-52 w-52 rounded-full border border-white/10"
          />
          <div className="relative">
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1.5 text-[0.62rem] font-bold uppercase tracking-[0.18em] text-white/65">
              <span className="h-1.5 w-1.5 rounded-full bg-[#d7ef91]" />
              Shared, made simple
            </p>
            <h2 className="mt-7 max-w-sm text-3xl font-semibold leading-[1.12] tracking-[-0.05em] sm:text-4xl">
              Good money moments,
              <span className="block text-[#d7ef91]">minus the awkward.</span>
            </h2>
            <p className="mt-4 max-w-sm text-sm leading-6 text-white/65">
              Clear balances, thoughtful splits, and an easier way to settle up
              with the people you share life with.
            </p>
          </div>
          <p className="relative mt-8 border-t border-white/15 pt-5 text-xs font-medium tracking-wide text-white/45">
            Your shared ledger, always in good company.
          </p>
        </aside>

        <section className="px-5 py-8 sm:px-9 sm:py-10 lg:px-12 lg:py-12">
          <p className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-[#73766d]">
            {eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.05em] text-[#20231d] sm:text-4xl">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-[#73766d]">{description}</p>
          {children}
          <div className="mt-6 border-t border-[#e9e7df] pt-5">{footer}</div>
        </section>
      </div>
    </main>
  )
}
