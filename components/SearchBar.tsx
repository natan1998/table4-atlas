'use client'

import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'

type SearchResult = {
  id: number
  name: string
  slug: string
}

export default function SearchBar({ autoFocus = false }: { autoFocus?: boolean }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const router = useRouter()
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  async function fetchResults(q: string): Promise<SearchResult[]> {
    if (!q.trim()) return []
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`)
    if (!res.ok) return []
    return res.json()
  }

  const handleChange = (value: string) => {
    setQuery(value)
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (!value.trim()) {
      setResults([])
      setIsOpen(false)
      return
    }
    debounceRef.current = setTimeout(async () => {
      setIsLoading(true)
      const data = await fetchResults(value)
      setResults(data)
      setIsOpen(data.length > 0)
      setIsLoading(false)
    }, 200)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!query.trim()) return
    if (debounceRef.current) clearTimeout(debounceRef.current)
    if (results.length > 0) {
      setIsOpen(false)
      router.push(`/topics/${encodeURIComponent(results[0].slug)}`)
      return
    }
    setIsLoading(true)
    const fresh = await fetchResults(query)
    setIsLoading(false)
    if (fresh.length > 0) {
      setIsOpen(false)
      router.push(`/topics/${encodeURIComponent(fresh[0].slug)}`)
    } else {
      setResults([])
      setIsOpen(false)
    }
  }

  const handleSelect = (slug: string) => {
    setIsOpen(false)
    setQuery('')
    setResults([])
    router.push(`/topics/${encodeURIComponent(slug)}`)
  }

  return (
    <div className="relative w-full max-w-2xl mx-auto">
      <form onSubmit={handleSubmit}>
        <div className="relative">
          <input
            type="text"
            value={query}
            onChange={(e) => handleChange(e.target.value)}
            onBlur={() => setTimeout(() => setIsOpen(false), 150)}
            onFocus={() => results.length > 0 && setIsOpen(true)}
            autoFocus={autoFocus}
            placeholder="חפש נושא, מדינה, אדם, חברה..."
            dir="auto"
            className="w-full rounded-2xl border-2 border-stone-200 bg-white pl-6 pr-28 py-5 text-lg text-brand-dark
              placeholder-stone-400 shadow-sm
              focus:border-brand-purple focus:outline-none focus:ring-4 focus:ring-brand-purple/10
              transition-all"
          />
          <button
            type="submit"
            disabled={isLoading}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-xl bg-brand-purple px-5 py-2.5
              text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50 transition-opacity"
          >
            {isLoading ? '...' : 'חפש'}
          </button>
        </div>
      </form>

      {isOpen && results.length > 0 && (
        <div className="absolute top-full mt-2 w-full rounded-2xl border border-stone-200 bg-white shadow-xl z-50 overflow-hidden">
          {results.map((r) => (
            <button
              key={r.id}
              onMouseDown={() => handleSelect(r.slug)}
              className="w-full px-5 py-3.5 text-right text-brand-dark hover:bg-stone-50
                transition-colors flex items-center gap-3 border-r-2 border-transparent hover:border-brand-purple"
              dir="auto"
            >
              <span className="text-xs font-medium text-stone-400 shrink-0">נושא</span>
              <span className="font-medium">{r.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
