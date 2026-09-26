import { Suspense } from 'react'
import HomeClient from './home-client'

/** Skip static prerender — app is fully client-routed and GSAP/motion heavy */
export const dynamic = 'force-dynamic'

export default function Page() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#080b0d]" />}>
      <HomeClient />
    </Suspense>
  )
}
