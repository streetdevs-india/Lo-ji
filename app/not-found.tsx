export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center bg-[#f6f7f9] px-5">
      <div className="max-w-md text-center">
        <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[var(--redeem-red)]">
          Lo-ji
        </p>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-slate-950">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          This link doesn&apos;t exist. Head back home to keep saving.
        </p>
        <a
          href="/"
          className="mt-6 inline-flex rounded-xl bg-[var(--redeem-red)] px-5 py-3 text-sm font-bold text-white"
        >
          Go home
        </a>
      </div>
    </div>
  )
}
