import type { Metadata, Viewport } from 'next'
import { DM_Sans, Manrope, Pacifico } from 'next/font/google'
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

const script = Pacifico({
  subsets: ['latin'],
  variable: '--font-script-family',
  weight: '400',
  display: 'swap',
})

/** Entire app is client-routed — never static-prerender pages (fixes Render useContext crash) */
export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Lo-ji — Discover better deals. Save more every day.',
  description:
    'Exclusive coupons, special offers and rewards from brands and local outlets.',
  icons: {
    icon: [{ url: '/icon.png', type: 'image/png' }],
    apple: [{ url: '/apple-icon.png', type: 'image/png' }],
  },
}

export const viewport: Viewport = {
  themeColor: '#080b0d',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${body.variable} ${script.variable} antialiased`}
    >
      <body className="min-h-screen overflow-x-hidden bg-background font-sans text-foreground">
        {children}
      </body>
    </html>
  )
}
