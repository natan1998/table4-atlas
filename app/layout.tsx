import type { Metadata } from 'next'
import { Heebo } from 'next/font/google'
import Image from 'next/image'
import Link from 'next/link'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const heebo = Heebo({
  subsets: ['latin', 'hebrew'],
  weight: ['300', '400', '500', '700', '900'],
  variable: '--font-heebo',
  display: 'swap',
})

const SITE_URL = 'https://table4-atlas.vercel.app'

export const metadata: Metadata = {
  title: 'Table4 Atlas',
  description: 'מצא כל נושא שנדון בפודקאסט שולחן 4',
  metadataBase: new URL(SITE_URL),
  openGraph: {
    title: 'Table4 Atlas',
    description: 'מצא כל נושא שנדון בפודקאסט שולחן 4',
    url: SITE_URL,
    siteName: 'Table4 Atlas',
    locale: 'he_IL',
    type: 'website',
    images: [{ url: '/table4_logo.jpg', width: 176, height: 176, alt: 'Table4 Atlas — שולחן 4' }],
  },
  twitter: {
    card: 'summary',
    title: 'Table4 Atlas',
    description: 'מצא כל נושא שנדון בפודקאסט שולחן 4',
    images: ['/table4_logo.jpg'],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={`${heebo.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-brand-cream text-brand-dark antialiased font-sans">
        <nav className="border-b border-stone-200 bg-white sticky top-0 z-40">
          <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-3 shrink-0">
              <Image
                src="/table4_logo.jpg"
                alt="שולחן 4"
                width={40}
                height={40}
                className="rounded-lg"
                priority
              />
              <span className="font-bold text-base text-brand-dark hidden sm:block tracking-tight">
                Table4 Atlas
              </span>
            </Link>
            <div className="flex items-center gap-6 text-sm font-medium text-stone-500">
              <Link href="/" className="hover:text-brand-purple transition-colors">
                בית
              </Link>
              <Link href="/topics" className="hover:text-brand-purple transition-colors">
                כל הנושאים
              </Link>
            </div>
          </div>
        </nav>

        <main className="flex-1">{children}</main>

        <footer className="border-t border-stone-200 bg-white py-8 text-center">
          <p className="text-sm text-stone-400">
            Table4 Atlas — ארכיון הנושאים של{' '}
            <span className="text-brand-purple font-semibold">שולחן 4</span>
          </p>
        </footer>
        <Analytics />
      </body>
    </html>
  )
}
