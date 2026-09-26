'use client'

import { Analytics } from '@vercel/analytics/react'
import { useEffect, useState } from 'react'

/** Client-only analytics — avoids SSR prerender useContext crash on Render */
export function ClientAnalytics() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    setReady(true)
  }, [])
  if (!ready) return null
  return <Analytics />
}
