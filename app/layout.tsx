import type { Metadata } from 'next'
import { Geist } from 'next/font/google'
import Link from 'next/link'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist' })

export const metadata: Metadata = {
  title: 'Table4 Atlas',
  description: 'מצא כל נושא שנדון בפודקאסט שולחן 4',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={`${geist.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-stone-50 text-stone-800 antialiased font-[family-name:var(--font-geist)]">
        <nav className="border-b border-stone-200 bg-white/80 backdrop-blur-sm sticky top-0 z-40">
          <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between">
            <Link href="/" className="font-bold text-lg text-stone-900 hover:text-stone-700 transition-colors">
              Table4 Atlas
            </Link>
            <div className="flex items-center gap-6 text-sm font-medium text-stone-600">
              <Link href="/" className="hover:text-stone-900 transition-colors">
                בית
              </Link>
              <Link href="/topics" className="hover:text-stone-900 transition-colors">
                כל הנושאים
              </Link>
            </div>
          </div>
        </nav>
        <main className="flex-1">{children}</main>
        <footer className="border-t border-stone-200 py-6 text-center text-sm text-stone-400">
          Table4 Atlas — מפת נושאים לפודקאסט שולחן 4
        </footer>
      </body>
    </html>
  )
}
