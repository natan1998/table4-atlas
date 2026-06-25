import { getSupabase, type Episode, type Topic, type SectionWithEpisode } from './supabase'

export async function getTopics(): Promise<Topic[]> {
  const { data, error } = await getSupabase()
    .from('topics')
    .select('*')
    .order('name')
  if (error) throw error
  return data ?? []
}

export async function getTopicBySlug(slug: string): Promise<Topic | null> {
  const { data, error } = await getSupabase()
    .from('topics')
    .select('*')
    .eq('slug', slug)
    .single()
  if (error) return null
  return data
}

export async function getSectionsByTopic(topicId: number): Promise<SectionWithEpisode[]> {
  const { data, error } = await getSupabase()
    .from('section_topics')
    .select('section:sections(*, episode:episodes(*))')
    .eq('topic_id', topicId)
  if (error) throw error

  const sections = ((data ?? []) as { section: SectionWithEpisode }[])
    .map((row) => row.section)
    .filter(Boolean)

  return sections.sort(
    (a, b) => new Date(b.episode.date).getTime() - new Date(a.episode.date).getTime()
  )
}

export async function searchTopics(query: string): Promise<Topic[]> {
  if (!query.trim()) return []

  // Try the RPC search function first (case-insensitive, alias-aware)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: rpcData, error: rpcError } = await (getSupabase() as any)
    .rpc('search_topics', { query: query.trim() })

  if (!rpcError && rpcData) {
    return rpcData as Topic[]
  }

  // Fallback: name-only search
  const { data } = await getSupabase()
    .from('topics')
    .select('*')
    .ilike('name', `%${query.trim()}%`)
    .order('name')
    .limit(20)

  return (data as Topic[]) ?? []
}

export async function getSuggestedTopics(limit = 12): Promise<Topic[]> {
  // Try RPC for top topics by mention count
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: rpcData, error: rpcError } = await (getSupabase() as any)
    .rpc('get_top_topics', { limit_val: limit })

  if (!rpcError && rpcData && (rpcData as Topic[]).length > 0) {
    return rpcData as Topic[]
  }

  // Fallback: return most recently created topics
  const { data } = await getSupabase()
    .from('topics')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)

  return (data as Topic[]) ?? []
}

export async function getFriendsOfPod(): Promise<Topic[]> {
  const { data, error } = await getSupabase()
    .from('topics')
    .select('*')
    .eq('is_friend_of_pod', true)
    .order('name_he')
  if (error) throw error
  return data ?? []
}

export async function getRecentEpisodes(limit = 5): Promise<Episode[]> {
  const { data, error } = await getSupabase()
    .from('episodes')
    .select('*')
    .order('date', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data ?? []
}
