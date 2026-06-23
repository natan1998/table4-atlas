import { notFound } from 'next/navigation'
import { getTopicBySlug, getMentionsByTopic } from '@/lib/db'
import EpisodeCard from '@/components/EpisodeCard'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

type Props = {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const topic = await getTopicBySlug(decodeURIComponent(slug))
  if (!topic) return { title: 'נושא לא נמצא' }
  const displayName = topic.name_he ?? topic.name
  const englishName = topic.name_en
  return { title: `${displayName}${englishName ? ` / ${englishName}` : ''} — Table4 Atlas` }
}

export default async function TopicPage({ params }: Props) {
  const { slug } = await params
  const topic = await getTopicBySlug(decodeURIComponent(slug))
  if (!topic) notFound()

  const mentions = await getMentionsByTopic(topic.id)
  const primary = mentions.filter((m) => m.role === 'primary')
  const secondary = mentions.filter((m) => m.role === 'secondary')

  const displayName = topic.name_he ?? topic.name
  const englishName = topic.name_en
  const otherAliases = topic.aliases.filter(
    (a) => a !== displayName && a !== englishName
  )

  return (
    <div className="max-w-3xl mx-auto px-4 py-12 space-y-10">
      {/* Header */}
      <div className="space-y-2">
        <Link href="/topics" className="text-sm text-stone-400 hover:text-stone-600 transition-colors">
          ← כל הנושאים
        </Link>
        <div className="flex items-end gap-3 mt-2">
          <h1 className="text-3xl font-bold text-stone-900" dir="rtl">
            {displayName}
          </h1>
          {englishName && (
            <span className="text-xl text-stone-400 font-medium pb-0.5">{englishName}</span>
          )}
        </div>
        {otherAliases.length > 0 && (
          <p className="text-sm text-stone-400" dir="rtl">
            גם: {otherAliases.join(', ')}
          </p>
        )}
        <p className="text-stone-500 text-sm">
          {mentions.length === 0
            ? 'אין פרקים עדיין'
            : `הופיע ב-${mentions.length} פרק${mentions.length === 1 ? '' : 'ים'}`}
        </p>
      </div>

      {mentions.length === 0 && (
        <div className="text-center py-20 text-stone-400">
          <p className="text-lg">אין פרקים עדיין</p>
        </div>
      )}

      {/* Primary episodes */}
      {primary.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-stone-500 uppercase tracking-wider">
            פרקים מרכזיים
          </h2>
          {primary.map((mention) => (
            <EpisodeCard key={mention.id} mention={mention} />
          ))}
        </section>
      )}

      {/* Secondary episodes */}
      {secondary.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-sm font-semibold text-stone-500 uppercase tracking-wider">
            אזכורים נוספים
          </h2>
          {secondary.map((mention) => (
            <EpisodeCard key={mention.id} mention={mention} />
          ))}
        </section>
      )}
    </div>
  )
}
