#!/usr/bin/env tsx
/**
 * Import one or more episode JSON files into Supabase.
 * Reads the transcript, calls OpenAI to extract 3-5 primary topics (with
 * AI-written summaries) and up to 5 secondary topics (timestamp only),
 * then writes episodes / topics / mentions to the database.
 *
 * Usage:
 *   npx tsx scripts/import-episodes.ts --file ../claude_json/episode_060.json
 *   npx tsx scripts/import-episodes.ts --all ../claude_json
 */

import fs from 'fs'
import path from 'path'
import OpenAI from 'openai'
import { createClient } from '@supabase/supabase-js'
import 'dotenv/config'

// ── helpers ──────────────────────────────────────────────────────────────────

function parseStartToSeconds(start: string): number {
  const parts = start.split(':').map(Number)
  if (parts.length === 2) return parts[0] * 60 + parts[1]
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2]
  return 0
}

function generateSlug(nameEn: string, nameHe: string): string {
  if (nameEn && /^[a-zA-Z]/.test(nameEn)) {
    return nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  }
  return nameHe.replace(/\s+/g, '-')
}

function cleanText(text: string): string {
  return text
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/\[מוזיקה\]/g, '')
    .replace(/>> /g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// ── types ─────────────────────────────────────────────────────────────────────

type Block = { start: string; end: string; text: string }

type EpisodeFile = {
  episode_number: number | null
  date: string
  title: string
  youtube_id: string
  youtube_url: string
  blocks: Block[]
}

type ExtractedTopic = {
  name_he: string
  name_en: string
  aliases: string[]
  category: string
  role: 'primary' | 'secondary'
  summary: string   // filled for primary; empty for secondary
  block_start: string
}

// ── OpenAI extraction ─────────────────────────────────────────────────────────

async function extractTopics(
  blocks: Block[],
  openai: OpenAI
): Promise<ExtractedTopic[]> {
  const blockSummary = blocks.map((b) => ({
    start: b.start,
    text: cleanText(b.text).slice(0, 600),
  }))

  const prompt = `You are analyzing a Hebrew podcast transcript. Identify the most important topics discussed.

Return a JSON object with this exact structure:
{
  "primary": [3–5 topics that are CENTRAL to this episode — topics the hosts spend substantial time discussing],
  "secondary": [up to 5 topics mentioned briefly but not discussed in depth]
}

Each primary topic:
{
  "name_he": "canonical Hebrew name (e.g. 'איראן', 'טראמפ', 'בינה מלאכותית')",
  "name_en": "canonical English name (e.g. 'Iran', 'Trump', 'AI')",
  "aliases": ["every variant form that appears in the transcript — Hebrew, English, abbreviations"],
  "category": "country | person | company | technology | medical | economic | geopolitical | other",
  "summary": "2-3 sentence Hebrew summary of what was actually said about this topic in this episode",
  "block_start": "timestamp (e.g. '14:00') where the main discussion begins"
}

Each secondary topic (same fields but summary is an empty string ""):
{
  "name_he": "...",
  "name_en": "...",
  "aliases": [...],
  "category": "...",
  "summary": "",
  "block_start": "timestamp of first mention"
}

Strict canonical normalization — always use these exact names:
- ישראל / Israel → name_he: "ישראל", name_en: "Israel"
- איראן / Iran → name_he: "איראן", name_en: "Iran"
- ארה"ב / USA / United States → name_he: 'ארה"ב', name_en: "United States"
- טראמפ / Trump / Donald Trump → name_he: "טראמפ", name_en: "Donald Trump"
- בינה מלאכותית / AI / Artificial Intelligence → name_he: "בינה מלאכותית", name_en: "AI"
- אנטרופיק / Anthropic → name_he: "אנטרופיק", name_en: "Anthropic"
- פיפ"א / FIFA → name_he: 'פיפ"א', name_en: "FIFA"
- טורקיה / Turkey / Türkiye → name_he: "טורקיה", name_en: "Turkey"
- סין / China → name_he: "סין", name_en: "China"
- רוסיה / Russia → name_he: "רוסיה", name_en: "Russia"
- גרמניה / Germany → name_he: "גרמניה", name_en: "Germany"
- נתניהו / Netanyahu → name_he: "נתניהו", name_en: "Netanyahu"
- ביידן / Biden → name_he: "ביידן", name_en: "Biden"
- פוטין / Putin → name_he: "פוטין", name_en: "Putin"
- OpenAI → name_he: "OpenAI", name_en: "OpenAI"

Primary = the hosts spend >2 minutes OR return to the topic multiple times.
Secondary = mentioned in passing or briefly referenced.
Skip anything mentioned only once in a single sentence.

Transcript blocks:
${JSON.stringify(blockSummary, null, 2)}`

  const completion = await openai.chat.completions.create({
    model: 'gpt-4.1-mini',
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 4096,
    response_format: { type: 'json_object' },
  })

  const raw = completion.choices[0].message.content ?? ''

  try {
    const parsed = JSON.parse(raw)
    const primary: ExtractedTopic[] = (parsed.primary ?? []).map((t: ExtractedTopic) => ({
      ...t,
      role: 'primary' as const,
    }))
    const secondary: ExtractedTopic[] = (parsed.secondary ?? []).map((t: ExtractedTopic) => ({
      ...t,
      role: 'secondary' as const,
      summary: '',
    }))
    return [...primary, ...secondary]
  } catch {
    console.error('Failed to parse OpenAI response:', raw.slice(0, 200))
    return []
  }
}

// ── database upsert ───────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function importEpisode(episodeFile: EpisodeFile, supabase: any, openai: OpenAI) {
  console.log(`\n📺 Importing: ${episodeFile.title}`)

  // 1. Upsert episode
  const { data: episode, error: epError } = await supabase
    .from('episodes')
    .upsert(
      {
        number: episodeFile.episode_number,
        title: episodeFile.title,
        date: episodeFile.date,
        youtube_id: episodeFile.youtube_id,
        youtube_url: episodeFile.youtube_url,
      },
      { onConflict: 'youtube_id' }
    )
    .select()
    .single()

  if (epError) {
    console.error('  ✗ Episode upsert failed:', epError.message)
    return
  }
  console.log(`  ✓ Episode saved (id=${episode.id})`)

  // 2. Extract topics via OpenAI
  console.log(`  🤖 Extracting topics from ${episodeFile.blocks.length} blocks...`)
  const extracted = await extractTopics(episodeFile.blocks, openai)
  const primaryCount = extracted.filter((t) => t.role === 'primary').length
  const secondaryCount = extracted.filter((t) => t.role === 'secondary').length
  console.log(`  ✓ Found ${primaryCount} primary + ${secondaryCount} secondary topics`)

  // Delete old mentions for this episode (re-import is idempotent)
  await supabase.from('mentions').delete().eq('episode_id', episode.id)

  // 3. Process each topic — one mention row per topic per episode
  for (const t of extracted) {
    const slug = generateSlug(t.name_en, t.name_he)
    const allAliases = Array.from(
      new Set([t.name_he, t.name_en, ...t.aliases].filter(Boolean))
    )

    // Upsert topic by slug
    const { data: topic, error: topicError } = await supabase
      .from('topics')
      .upsert(
        {
          name: t.name_he,
          name_he: t.name_he,
          name_en: t.name_en,
          slug,
          aliases: allAliases,
          category: t.category,
        },
        { onConflict: 'slug' }
      )
      .select()
      .single()

    if (topicError) {
      // Slug collision with different name: look up by name
      const { data: existing } = await supabase
        .from('topics')
        .select()
        .eq('name', t.name_he)
        .single()
      if (!existing) {
        console.warn(`  ⚠ Skipping topic "${t.name_he}": ${topicError.message}`)
        continue
      }
      // Merge aliases on existing topic
      const mergedAliases = Array.from(new Set([...(existing.aliases ?? []), ...allAliases]))
      await supabase.from('topics').update({
        name_he: t.name_he,
        name_en: t.name_en,
        aliases: mergedAliases,
      }).eq('id', existing.id)

      await insertMention(supabase, episode.id, existing.id, t)
      continue
    }

    await insertMention(supabase, episode.id, topic.id, t)
  }

  console.log(`  ✓ Done — ${extracted.length} topics processed`)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function insertMention(supabase: any, episodeId: number, topicId: number, t: ExtractedTopic) {
  const { error } = await supabase.from('mentions').insert({
    episode_id: episodeId,
    topic_id: topicId,
    block_start: t.block_start,
    block_start_seconds: parseStartToSeconds(t.block_start),
    role: t.role,
    summary: t.summary || null,
    context_snippet: null,
  })
  if (error) {
    console.warn(`  ⚠ Mention insert failed (${t.name_he}): ${error.message}`)
  }
}

// ── CLI ───────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2)

  if (args.includes('--help') || args.length === 0) {
    console.log(`
Table4 Atlas — Episode Importer

Usage:
  npx tsx scripts/import-episodes.ts --file <path>           Import a single episode JSON
  npx tsx scripts/import-episodes.ts --all <directory>       Import all JSON files in directory

Examples:
  npx tsx scripts/import-episodes.ts --file ../claude_json/episode_060.json
  npx tsx scripts/import-episodes.ts --all ../claude_json

Environment (.env.local):
  NEXT_PUBLIC_SUPABASE_URL
  SUPABASE_SERVICE_ROLE_KEY   ← required for writes (bypasses RLS)
  OPENAI_API_KEY
    `)
    process.exit(0)
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const openaiKey = process.env.OPENAI_API_KEY

  if (!supabaseUrl || !serviceRoleKey || !openaiKey) {
    console.error('❌ Missing environment variables.')
    console.error('   Required in .env.local:')
    console.error('   NEXT_PUBLIC_SUPABASE_URL')
    console.error('   SUPABASE_SERVICE_ROLE_KEY  ← Supabase Dashboard → Settings → API → service_role')
    console.error('   OPENAI_API_KEY')
    process.exit(1)
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const supabase: any = createClient(supabaseUrl, serviceRoleKey)
  const openai = new OpenAI({ apiKey: openaiKey })

  let files: string[] = []

  if (args[0] === '--file') {
    const filePath = args[1]
    if (!filePath || !fs.existsSync(filePath)) {
      console.error(`❌ File not found: ${filePath}`)
      process.exit(1)
    }
    files = [path.resolve(filePath)]
  } else if (args[0] === '--all') {
    const dir = args[1]
    if (!dir || !fs.existsSync(dir)) {
      console.error(`❌ Directory not found: ${dir}`)
      process.exit(1)
    }
    files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => path.resolve(dir, f))
      .sort()
  } else {
    console.error('❌ Unknown flag. Use --file or --all')
    process.exit(1)
  }

  console.log(`\nTable4 Atlas Importer`)
  console.log(`Importing ${files.length} file(s)...\n`)

  for (const file of files) {
    try {
      const raw = fs.readFileSync(file, 'utf-8')
      const data = JSON.parse(raw) as EpisodeFile
      await importEpisode(data, supabase, openai)
    } catch (err) {
      console.error(`  ✗ Error processing ${path.basename(file)}:`, (err as Error).message)
    }
  }

  console.log('\n✅ Import complete!')
}

main()
