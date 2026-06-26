import { getTopics } from '@/lib/db'
import TypeBadge from '@/components/TypeBadge'
import Link from 'next/link'

export const revalidate = 3600 // 1 hour

export const metadata = {
  title: 'כל הנושאים — Table4 Atlas',
  description: 'כל הנושאים, האנשים, המדינות והחברות שנדונו בפודקאסט שולחן 4',
  openGraph: {
    title: 'כל הנושאים — Table4 Atlas',
    description: 'כל הנושאים, האנשים, המדינות והחברות שנדונו בפודקאסט שולחן 4',
  },
}

const TYPE_TABS = [
  { key: 'all', label: 'הכל' },
  { key: 'country', label: 'מדינות' },
  { key: 'person', label: 'אנשים' },
  { key: 'company', label: 'חברות' },
  { key: 'technology', label: 'טכנולוגיה' },
  { key: 'concept', label: 'מושגים' },
  { key: 'organization', label: 'ארגונים' },
  { key: 'other', label: 'אחר' },
]

type Props = {
  searchParams: Promise<{ type?: string }>
}

export default async function TopicsPage({ searchParams }: Props) {
  const { type } = await searchParams
  const activeType = type ?? 'all'

  const topics = await getTopics()
  const filtered = activeType === 'all' ? topics : topics.filter((t) => t.type === activeType)

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-black text-brand-dark tracking-tight">כל הנושאים</h1>
        <p className="text-stone-400">
          <span className="text-brand-purple font-semibold">{topics.length}</span> נושאים שנדונו בפודקאסט
        </p>
      </div>

      {/* Type filter tabs */}
      <div className="flex flex-wrap gap-2">
        {TYPE_TABS.map((tab) => {
          const isActive = tab.key === activeType
          return (
            <Link
              key={tab.key}
              href={tab.key === 'all' ? '/topics' : `/topics?type=${tab.key}`}
              className={`px-4 py-2 rounded-full text-sm font-semibold transition-all duration-150 ${
                isActive
                  ? 'bg-brand-purple text-white shadow-sm'
                  : 'bg-white border border-stone-200 text-stone-600 hover:border-brand-purple/40 hover:text-brand-purple'
              }`}
            >
              {tab.label}
            </Link>
          )
        })}
      </div>

      {/* Topic grid */}
      {filtered.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {filtered.map((topic) => (
            <Link
              key={topic.id}
              href={`/topics/${encodeURIComponent(topic.slug)}`}
              className="group rounded-2xl border border-stone-200 bg-white p-4 space-y-2
                hover:border-brand-purple/40 hover:shadow-md transition-all duration-150"
            >
              <TypeBadge type={topic.type} />
              <p className="font-bold text-brand-dark text-sm leading-snug" dir="rtl">
                {topic.name_he ?? topic.name}
              </p>
              {topic.name_en && (
                <p className="text-xs text-stone-400 truncate">{topic.name_en}</p>
              )}
            </Link>
          ))}
        </div>
      ) : (
        <div className="text-center py-24 space-y-2">
          <p className="text-lg font-medium text-stone-400">אין נושאים עדיין</p>
          <p className="text-sm text-stone-300">יש להריץ את סקריפט הייבוא תחילה</p>
        </div>
      )}
    </div>
  )
}
