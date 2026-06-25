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
  type: string | null
  is_friend_of_pod: boolean
}

export type Section = {
  id: number
  episode_id: number
  title_he: string
  title_en: string
  summary: string | null
  block_start: string
  block_start_seconds: number
  created_at: string
}

export type SectionWithEpisode = Section & {
  episode: Episode
}
