import type { MentionWithEpisode } from '@/lib/supabase'
import { secondsToTimestamp, formatDate, youtubeTimestampUrl } from '@/lib/utils'

type Props = {
  mention: MentionWithEpisode
}

export default function MentionCard({ mention }: Props) {
  const { episode, block_start_seconds, context_snippet } = mention
  const timestamp = secondsToTimestamp(block_start_seconds)
  const ytUrl = youtubeTimestampUrl(episode.youtube_url, block_start_seconds)
  const episodeLabel = episode.number ? `פרק ${episode.number}` : episode.title

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3 hover:border-stone-300 transition-colors">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-semibold text-stone-800 text-base" dir="rtl">
            {episodeLabel}
          </p>
          <p className="text-sm text-stone-500">{formatDate(episode.date)}</p>
        </div>
        <span className="font-mono text-sm text-stone-500 bg-stone-100 rounded-lg px-2 py-1 shrink-0">
          {timestamp}
        </span>
      </div>

      <p
        className="text-stone-700 text-sm leading-relaxed line-clamp-3"
        dir="rtl"
      >
        {context_snippet}
      </p>

      <a
        href={ytUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-red-600 hover:text-red-700 transition-colors"
      >
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
        </svg>
        פתח ביוטיוב
      </a>
    </div>
  )
}
