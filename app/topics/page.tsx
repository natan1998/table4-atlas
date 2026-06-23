import { getTopics } from '@/lib/db'
import TopicChip from '@/components/TopicChip'

export const dynamic = 'force-dynamic'

export const metadata = {
  title: 'כל הנושאים — Table4 Atlas',
}

export default async function TopicsPage() {
  const topics = await getTopics()

  // Group alphabetically: Hebrew letters first (Hebrew Unicode ֐-׾), then Latin
  const hebrew = topics.filter((t) => /^[א-ת]/.test(t.name))
  const latin = topics.filter((t) => /^[a-zA-Z]/.test(t.name))
  const other = topics.filter((t) => !/^[א-ת]/.test(t.name) && !/^[a-zA-Z]/.test(t.name))

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 space-y-12">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-stone-900">כל הנושאים</h1>
        <p className="text-stone-500">{topics.length} נושאים שנדונו בפודקאסט</p>
      </div>

      {hebrew.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-sm font-medium text-stone-400 uppercase tracking-wider">עברית</h2>
          <div className="flex flex-wrap gap-2">
            {hebrew.map((topic) => (
              <TopicChip key={topic.id} topic={topic} />
            ))}
          </div>
        </section>
      )}

      {latin.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-sm font-medium text-stone-400 uppercase tracking-wider">English</h2>
          <div className="flex flex-wrap gap-2">
            {latin.map((topic) => (
              <TopicChip key={topic.id} topic={topic} />
            ))}
          </div>
        </section>
      )}

      {other.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-sm font-medium text-stone-400 uppercase tracking-wider">אחר</h2>
          <div className="flex flex-wrap gap-2">
            {other.map((topic) => (
              <TopicChip key={topic.id} topic={topic} />
            ))}
          </div>
        </section>
      )}

      {topics.length === 0 && (
        <div className="text-center py-20 text-stone-400">
          <p className="text-lg">אין נושאים עדיין</p>
          <p className="text-sm mt-2">יש להריץ את סקריפט הייבוא תחילה</p>
        </div>
      )}
    </div>
  )
}
