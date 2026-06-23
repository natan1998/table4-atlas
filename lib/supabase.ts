import { createClient } from '@supabase/supabase-js'

let _client: ReturnType<typeof createClient> | null = null

export function getSupabase() {
  if (!_client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    _client = createClient(url, key)
  }
  return _client
}

// Alias for convenience
export const supabase = {
  get instance() {
    return getSupabase()
  },
}

export type Episode = {
  id: number
  number: number | null
  title: string
  date: string
  youtube_id: string
  youtube_url: string
}

export type Topic = {
  id: number
  name: string
  name_he: string | null
  name_en: string | null
  slug: string
  aliases: string[]
  category: string | null
}

export type Mention = {
  id: number
  episode_id: number
  topic_id: number
  block_start: string
  block_start_seconds: number
  role: string
  summary: string | null
  context_snippet: string | null
}

export type MentionWithEpisode = Mention & {
  episode: Episode
}
