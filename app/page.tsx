import { Suspense } from 'react'
import SearchBar from '@/components/SearchBar'
import TopicChip from '@/components/TopicChip'
import { getSuggestedTopics, getRecentEpisodes } from '@/lib/db'
import { formatDate } from '@/lib/utils'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

async function SuggestedTopics() {
  const topics = await getSuggestedTopics(12)
  if (topics.length === 0) return null
  return (
    <div className="space-y-3">
      <p className="text-sm font-medium text-stone-500 text-center">נושאים מומלצים</p>
      <div className="flex flex-wrap gap-2 justify-center">
        {topics.map((topic) => (
          <TopicChip key={topic.id} topic={topic} size="md" />
        ))}
      </div>
    </div>
  )
}

async function RecentEpisodes() {
  const episodes = await getRecentEpisodes(5)
  if (episodes.length === 0) return null
  return (
    <div className="space-y-3">
      <h2 className="font-semibold text-stone-700 text-lg">פרקים אחרונים</h2>
      <div className="space-y-2">
        {episodes.map((ep) => (
          <div key={ep.id} className="flex items-center justify-between rounded-xl border border-stone-200 bg-white px-4 py-3 hover:border-stone-300 transition-colors">
            <div>
              <p className="font-medium text-stone-800 text-sm" dir="rtl">
                {ep.number ? `פרק ${ep.number} — ` : ''}{ep.title}
              </p>
              <p className="text-xs text-stone-400 mt-0.5">{formatDate(ep.date)}</p>
            </div>
            <a
              href={ep.youtube_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-red-600 hover:text-red-700 transition-colors shrink-0 mr-4"
            >
              יוטיוב ↗
            </a>
          </div>
        ))}
      </div>
      <div className="text-center">
        <Link href="/topics" className="text-sm text-stone-500 hover:text-stone-800 transition-colors">
          ראה את כל הנושאים →
        </Link>
      </div>
    </div>
  )
}

export default function HomePage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16 space-y-16">
      {/* Hero */}
      <div className="text-center space-y-6">
        <div className="space-y-2">
          <h1 className="text-4xl font-bold text-stone-900 tracking-tight">Table4 Atlas</h1>
          <p className="text-stone-500 text-lg">
            מצא איפה שולחן 4 דיבר על כל נושא
          </p>
        </div>
        <SearchBar />
        <Suspense fallback={<div className="h-12" />}>
          <SuggestedTopics />
        </Suspense>
      </div>

      {/* Recent episodes */}
      <Suspense fallback={null}>
        <RecentEpisodes />
      </Suspense>
    </div>
  )
}
