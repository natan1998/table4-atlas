import type { SectionWithEpisode } from '@/lib/supabase'
import { secondsToTimestamp, formatDate, youtubeTimestampUrl } from '@/lib/utils'

type Props = {
  section: SectionWithEpisode
}

export default function SectionCard({ section }: Props) {
  const { episode, title_he, title_en, summary, block_start_seconds } = section
  const timestamp = secondsToTimestamp(block_start_seconds)
  const ytUrl = youtubeTimestampUrl(episode.youtube_url, block_start_seconds)
  const episodeLabel = episode.number ? `פרק ${episode.number} — ${episode.title}` : episode.title

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-3
      hover:border-brand-purple/30 hover:shadow-sm transition-all duration-150">

      {/* Episode meta + timestamp button */}
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-0.5 min-w-0">
          <p className="text-xs font-medium text-brand-purple/70 truncate" dir="rtl">
            {episodeLabel}
          </p>
          <p className="text-xs text-stone-300">{formatDate(episode.date)}</p>
        </div>
        <a
          href={ytUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-purple
            bg-violet-50 hover:bg-brand-purple hover:text-white
            rounded-lg px-3 py-1.5 transition-all duration-150"
          title={`פתח ב-${timestamp}`}
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="currentColor">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
          {timestamp}
        </a>
      </div>

      {/* Section title */}
      <div className="space-y-0.5">
        <p className="font-bold text-brand-dark text-base leading-snug" dir="rtl">{title_he}</p>
        {title_en && <p className="text-xs text-stone-400">{title_en}</p>}
      </div>

      {/* Summary */}
      {summary && (
        <p className="text-stone-600 text-sm leading-relaxed" dir="rtl">{summary}</p>
      )}
    </div>
  )
}
