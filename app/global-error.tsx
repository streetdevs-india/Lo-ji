'use client'

/** Required by Next.js — must define its own <html> / <body> */
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#080b0d',
          color: '#fff',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ textAlign: 'center', padding: 24 }}>
          <p
            style={{
              margin: 0,
              fontSize: 12,
              fontWeight: 700,
              letterSpacing: '0.2em',
              textTransform: 'uppercase',
              color: '#ff3038',
            }}
          >
            Lo-ji
          </p>
          <h1 style={{ margin: '12px 0 8px', fontSize: 28 }}>
            Something went wrong
          </h1>
          <p style={{ margin: '0 0 20px', color: '#94a3b8', fontSize: 14 }}>
            Please try again. If it keeps happening, refresh the page.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              border: 0,
              borderRadius: 12,
              background: '#ff3038',
              color: '#fff',
              fontWeight: 700,
              fontSize: 14,
              padding: '12px 20px',
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  )
}
