import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="max-w-xl mx-auto px-4 py-24 text-center space-y-4">
      <p className="text-5xl font-bold text-stone-200">404</p>
      <h1 className="text-xl font-semibold text-stone-700">הדף לא נמצא</h1>
      <Link href="/" className="inline-block mt-4 text-sm text-stone-500 hover:text-stone-800 transition-colors">
        ← חזרה לדף הבית
      </Link>
    </div>
  )
}
