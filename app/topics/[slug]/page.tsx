import { notFound } from 'next/navigation'
import { getTopicBySlug, getSectionsByTopic } from '@/lib/db'
import SectionCard from '@/components/SectionCard'
import TypeBadge from '@/components/TypeBadge'
import Link from 'next/link'

export const revalidate = 86400 // 24 hours — topic pages are very stable

type Props = {
  params: Promise<{ slug: string }>
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const topic = await getTopicBySlug(decodeURIComponent(slug))
  if (!topic) return { title: 'נושא לא נמצא' }
  const displayName = topic.name_he ?? topic.name
  const englishName = topic.name_en
  const title = `${displayName}${englishName ? ` / ${englishName}` : ''} — Table4 Atlas`
  const description = `כל הפרקים של שולחן 4 שבהם ${displayName} הוזכר — חיפוש לפי נושא עם קישורים לרגע המדויק ביוטיוב`
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
    },
    twitter: {
      card: 'summary',
      title,
      description,
    },
  }
}

export default async function TopicPage({ params }: Props) {
  const { slug } = await params
  const topic = await getTopicBySlug(decodeURIComponent(slug))
  if (!topic) notFound()

  const sections = await getSectionsByTopic(topic.id)

  const displayName = topic.name_he ?? topic.name
  const englishName = topic.name_en
  const otherAliases = topic.aliases.filter(
    (a) => a !== displayName && a !== englishName
  )

  return (
    <div className="max-w-3xl mx-auto px-4 py-12 space-y-10">
      {/* Header */}
      <div className="space-y-3">
        <Link
          href="/topics"
          className="inline-flex items-center gap-1 text-sm font-medium text-brand-purple hover:opacity-70 transition-opacity"
        >
          ← כל הנושאים
        </Link>

        <div className="space-y-2 pt-1">
          <TypeBadge type={topic.type} />
          <h1 className="text-3xl sm:text-4xl font-black text-brand-dark tracking-tight leading-tight" dir="rtl">
            {displayName}
          </h1>
          {englishName && (
            <p className="text-lg text-stone-400 font-medium">{englishName}</p>
          )}
        </div>

        {otherAliases.length > 0 && (
          <p className="text-sm text-stone-400" dir="rtl">
            גם: {otherAliases.join(', ')}
          </p>
        )}

        <p className="text-stone-400 text-sm">
          {sections.length === 0
            ? 'אין פרקים עדיין'
            : `הופיע ב-${sections.length} דיונים`}
        </p>
      </div>

      {/* Section cards */}
      {sections.length === 0 ? (
        <div className="text-center py-24 space-y-2">
          <p className="text-lg font-medium text-stone-400">אין פרקים עדיין</p>
        </div>
      ) : (
        <section className="space-y-4">
          {sections.map((section) => (
            <SectionCard key={section.id} section={section} />
          ))}
        </section>
      )}
    </div>
  )
}
