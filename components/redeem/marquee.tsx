'use client'

const BRANDS = [
  'amazon',
  'Myntra',
  'Flipkart',
  'zomato',
  'AJIO',
  'lifestyle',
  'TATA CLiQ',
  "Domino's",
  'Nykaa',
  'Swiggy',
  'BigBasket',
  'Croma',
]

/** Compact black marquee under hero */
export function BrandMarquee() {
  const row = [...BRANDS, ...BRANDS]
  return (
    <section className="relative overflow-hidden border-y border-white/10 bg-black py-3.5">
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-12 bg-gradient-to-r from-black to-transparent sm:w-20" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-12 bg-gradient-to-l from-black to-transparent sm:w-20" />
        <div className="marquee-track flex w-max items-center gap-8 whitespace-nowrap px-3">
          {row.map((b, i) => (
            <span
              key={`${b}-${i}`}
              className="inline-flex shrink-0 items-center gap-8 font-display text-sm font-bold tracking-tight text-white/85 sm:text-base"
            >
              {b}
              <span className="text-[var(--redeem-red)]" aria-hidden>
                ✦
              </span>
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
