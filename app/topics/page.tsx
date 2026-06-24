import { getTopics } from '@/lib/db'
import TopicChip from '@/components/TopicChip'
import Link from 'next/link'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'כל הנושאים — Table4 Atlas',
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
        <h1 className="text-3xl font-bold text-stone-900">כל הנושאים</h1>
        <p className="text-stone-500">{topics.length} נושאים שנדונו בפודקאסט</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TYPE_TABS.map((tab) => {
          const isActive = tab.key === activeType
          return (
            <Link
              key={tab.key}
              href={tab.key === 'all' ? '/topics' : `/topics?type=${tab.key}`}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-stone-800 text-white'
                  : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
              }`}
            >
              {tab.label}
            </Link>
          )
        })}
      </div>

      {filtered.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {filtered.map((topic) => (
            <TopicChip key={topic.id} topic={topic} />
          ))}
        </div>
      ) : (
        <div className="text-center py-20 text-stone-400">
          <p className="text-lg">אין נושאים עדיין</p>
          <p className="text-sm mt-2">יש להריץ את סקריפט הייבוא תחילה</p>
        </div>
      )}
    </div>
  )
}
