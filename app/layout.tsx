import type { Metadata, Viewport } from 'next'
import { DM_Sans, Manrope } from 'next/font/google'
import { ClientAnalytics } from '@/components/redeem/client-analytics'
import './globals.css'

const display = Manrope({
  subsets: ['latin'],
  variable: '--font-display-family',
  weight: ['500', '600', '700', '800'],
  display: 'swap',
})

const body = DM_Sans({
  subsets: ['latin'],
  variable: '--font-body-family',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'Lo-ji — Discover better deals. Save more every day.',
  description:
    'Exclusive coupons, special offers and rewards from brands and local outlets.',
  generator: 'v0.app',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/brand/lo-ji-logo.png', type: 'image/png' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  themeColor: '#080b0d',
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`light ${display.variable} ${body.variable} antialiased`}
      style={{ colorScheme: 'light' }}
    >
      <body className="min-h-screen bg-background font-sans text-foreground">
        {children}
        {process.env.NODE_ENV === 'production' ? <ClientAnalytics /> : null}
      </body>
    </html>
  )
}
