'use client'

export default function Error({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <div className="grid min-h-[60vh] place-items-center bg-[#f6f7f9] px-5">
      <div className="max-w-md text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
          Lo-ji
        </p>
        <h1 className="mt-3 font-display text-2xl font-extrabold text-slate-950">
          Something went wrong
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Please try again. If it keeps happening, go back home.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="rounded-xl bg-[var(--redeem-red)] px-5 py-3 text-sm font-bold text-white"
          >
            Try again
          </button>
          <a
            href="/"
            className="rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-800"
          >
            Home
          </a>
        </div>
      </div>
    </div>
  )
}
