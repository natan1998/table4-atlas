import { Suspense } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import SearchBar from '@/components/SearchBar'
import TypeBadge from '@/components/TypeBadge'
import { getSuggestedTopics, getRecentEpisodes, getFriendsOfPod } from '@/lib/db'
import { formatDate } from '@/lib/utils'

export const revalidate = 3600 // 1 hour — content changes weekly

async function SuggestedTopics() {
  const topics = await getSuggestedTopics(12)
  if (topics.length === 0) return null
  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-stone-400 text-center tracking-wide uppercase">נושאים מומלצים</p>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {topics.map((topic) => (
          <Link
            key={topic.id}
            href={`/topics/${encodeURIComponent(topic.slug)}`}
            className="group rounded-2xl border border-stone-200 bg-white p-4 space-y-2
              hover:border-brand-purple/40 hover:shadow-md transition-all duration-150"
          >
            <TypeBadge type={topic.type} />
            <p className="font-bold text-brand-dark text-base leading-snug" dir="rtl">
              {topic.name_he ?? topic.name}
            </p>
            {topic.name_en && (
              <p className="text-xs text-stone-400">{topic.name_en}</p>
            )}
          </Link>
        ))}
      </div>
      <div className="text-center pt-2">
        <Link
          href="/topics"
          className="text-sm font-medium text-brand-purple hover:opacity-80 transition-opacity"
        >
          כל הנושאים ←
        </Link>
      </div>
    </div>
  )
}

async function FriendsOfThePod() {
  const friends = await getFriendsOfPod()
  if (friends.length === 0) return null
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-bold text-brand-dark text-xl">חברי הפוד המכובדים</h2>
        <p className="text-sm text-stone-400 mt-0.5" dir="rtl">
          התואר המכובד ביותר שניתן להעניק בשולחן 4
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {friends.map((friend) => (
          <Link
            key={friend.id}
            href={`/topics/${encodeURIComponent(friend.slug)}`}
            className="inline-flex items-center gap-2 rounded-xl bg-violet-50 border border-violet-100
              px-4 py-2 text-sm font-semibold text-brand-purple
              hover:bg-brand-purple hover:text-white hover:border-brand-purple
              transition-all duration-150"
            dir="auto"
          >
            {friend.name_he ?? friend.name}
          </Link>
        ))}
      </div>
    </div>
  )
}

async function RecentEpisodes() {
  const episodes = await getRecentEpisodes(5)
  if (episodes.length === 0) return null
  return (
    <div className="space-y-4">
      <h2 className="font-bold text-brand-dark text-xl">פרקים אחרונים</h2>
      <div className="space-y-3">
        {episodes.map((ep) => (
          <div
            key={ep.id}
            className="flex items-center gap-4 rounded-2xl border border-stone-200 bg-white px-5 py-4
              hover:border-brand-purple/30 hover:shadow-sm transition-all duration-150
              border-r-4 border-r-brand-purple"
          >
            {ep.number && (
              <span className="shrink-0 rounded-lg bg-brand-yellow px-2.5 py-1 text-xs font-bold text-brand-dark">
                {ep.number}
              </span>
            )}
            <div className="flex-1 min-w-0">
              <p className="font-semibold text-brand-dark text-sm leading-snug truncate" dir="rtl">
                {ep.title}
              </p>
              <p className="text-xs text-stone-400 mt-0.5">{formatDate(ep.date)}</p>
            </div>
            <a
              href={ep.youtube_url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 text-xs font-semibold text-brand-purple hover:opacity-70 transition-opacity"
            >
              יוטיוב ↗
            </a>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function HomePage() {
  return (
    <div className="max-w-3xl mx-auto px-4 py-16 space-y-16">
      {/* Hero */}
      <div className="text-center space-y-8">
        <div className="flex justify-center">
          <Image
            src="/table4_logo.jpg"
            alt="שולחן 4"
            width={80}
            height={80}
            className="rounded-2xl shadow-md"
            priority
          />
        </div>
        <div className="space-y-3">
          <h1 className="text-4xl sm:text-5xl font-black text-brand-dark tracking-tight" dir="rtl">
            ארכיון הידע של שולחן 4
          </h1>
          <p className="text-stone-500 text-lg">
            חפש כל נושא שנדון בפודקאסט
          </p>
        </div>
        <SearchBar />
      </div>

      {/* Suggested topics */}
      <Suspense fallback={<div className="h-40" />}>
        <SuggestedTopics />
      </Suspense>

      {/* Friends of the pod */}
      <Suspense fallback={null}>
        <FriendsOfThePod />
      </Suspense>

      {/* Recent episodes */}
      <Suspense fallback={null}>
        <RecentEpisodes />
      </Suspense>
    </div>
  )
}
