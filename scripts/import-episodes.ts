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

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))


function parseStartToSeconds(start: string): number {
  if (!start || typeof start !== 'string') return 0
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

type ExtractedEntity = {
  name_he: string
  name_en: string
  aliases: string[]
  type: string
}

type ExtractedSection = {
  title_he: string
  title_en: string
  summary: string
  block_start: string
  core_entities: ExtractedEntity[]
  related_entities: ExtractedEntity[]
  themes: ExtractedEntity[]
}

// ── OpenAI extraction ─────────────────────────────────────────────────────────

// Episodes under this fit in one call; larger ones are split into chunks.
const CHUNK_MAX_CHARS = 28000

const CANONICAL_NAMES = `Strict canonical normalization — always use these exact names:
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
- OpenAI → name_he: "OpenAI", name_en: "OpenAI"`

function buildTranscript(blocks: Block[]): string {
  return blocks.map((b) => `[${b.start}] ${cleanText(b.text)}`).join('\n\n')
}

function splitIntoChunks(blocks: Block[]): Block[][] {
  const totalChars = blocks.reduce((n, b) => n + cleanText(b.text).length, 0)
  if (totalChars <= CHUNK_MAX_CHARS) return [blocks]
  const numChunks = totalChars <= CHUNK_MAX_CHARS * 2 ? 2 : 3
  const size = Math.ceil(blocks.length / numChunks)
  return Array.from({ length: numChunks }, (_, i) =>
    blocks.slice(i * size, (i + 1) * size)
  )
}

async function callOpenAI(prompt: string, openai: OpenAI, maxTokens = 4096): Promise<string> {
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const completion = await openai.chat.completions.create({
        model: 'gpt-4.1',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
      })
      return completion.choices[0].message.content ?? ''
    } catch (err: unknown) {
      const status = (err as { status?: number }).status
      if (status === 429 && attempt < 4) {
        const wait = attempt * 30000
        console.log(`  ⏳ Rate limited, retrying in ${wait / 1000}s (attempt ${attempt}/4)...`)
        await sleep(wait)
      } else {
        throw err
      }
    }
  }
  return ''
}

const ENTITY_SCHEMA = `For each section return three lists:

core_entities (3–8): The main subjects this section is substantively about.
  ✓ Iran, Russia, Kalshi, Donald Trump, NATO, Wizz Air, Nuclear Energy
  ✗ anything mentioned once as a passing example or comparison
  If a section has more than 8 core_entities it is probably too broad — consider whether it should be split.

related_entities (0–10): Countries, people, or organizations that appeared in a supporting role.
  ✓ Crimea, Tehran, Brussels, Zelensky, Fukushima, Ben Gurion Airport
  ✗ generic nouns, abstract words, anything not a proper noun or named concept

themes (1–5): Searchable concept-level tags. These must be SHORT (1–3 words), concrete, and literally searchable.
  A valid theme is something a normal user might type into a search box to find a podcast.
  ✓ Water Crisis, Nuclear Energy, Small Modular Reactors, Prediction Markets, Gambling Addiction, Market Deregulation
  ✗ Global Power Struggles, Strategic Divergence, Energy Innovation, Financial Risk, Public Transparency,
    Young Adult Demographics — these are editorial summaries, not search terms
  Rules: 1–3 words max. Common phrases only. No academic or analytical-sounding phrases.

NEVER tag these (or anything like them):
Market, Sports, Basement, Dopamine, Family, Person, Government, Society, Materials Science,
Nanotechnology, History, Culture, Economy, Policy, or any word a user would never search
to find a specific podcast episode.

Entity types: country | person | company | technology | concept | organization | other`

const SECTION_OUTPUT_SCHEMA = `Return a JSON object:
{
  "sections": [
    {
      "title_he": "משבר המים באיראן",
      "title_en": "Iran Water Crisis",
      "summary": "2-3 sentence Hebrew summary of what was discussed in this section",
      "block_start": "0:00",
      "core_entities": [
        { "name_he": "איראן", "name_en": "Iran", "aliases": ["Iran", "פרס"], "type": "country" },
        { "name_he": "משמרות המהפכה", "name_en": "Revolutionary Guards", "aliases": [], "type": "organization" }
      ],
      "related_entities": [
        { "name_he": "טהרן", "name_en": "Tehran", "aliases": [], "type": "other" },
        { "name_he": "ישראל", "name_en": "Israel", "aliases": [], "type": "country" }
      ],
      "themes": [
        { "name_he": "משבר מים", "name_en": "Water Crisis", "aliases": [], "type": "concept" },
        { "name_he": "קריסת משטר", "name_en": "Regime Collapse", "aliases": [], "type": "concept" }
      ]
    }
  ]
}`

// Single-call extraction for episodes that fit in one API call.
async function extractEpisode(transcript: string, title: string, openai: OpenAI): Promise<ExtractedSection[]> {
  const prompt = `You are analyzing a Hebrew podcast transcript.

Episode title: "${title}"
The title directly names the main discussion sections — use it to anchor your extraction.

Identify every major discussion section in this episode. A section is a block where the hosts focus on one topic or theme together.

${ENTITY_SCHEMA}

${CANONICAL_NAMES}

${SECTION_OUTPUT_SCHEMA}

Full episode transcript:
${transcript}`

  const raw = await callOpenAI(prompt, openai)
  try {
    return (JSON.parse(raw).sections ?? []) as ExtractedSection[]
  } catch {
    console.error('Failed to parse episode response:', raw.slice(0, 200))
    return []
  }
}

// Per-chunk extraction for large episodes — extracts sections from one chunk.
async function extractChunk(transcript: string, title: string, chunkNum: number, totalChunks: number, openai: OpenAI): Promise<ExtractedSection[]> {
  const prompt = `You are analyzing part ${chunkNum} of ${totalChunks} of a Hebrew podcast transcript.

Episode title: "${title}"
Use the title as context — some of these sections may be named in the title.

Identify every major discussion section in this portion. Extract ALL sections you find, no limit.

${ENTITY_SCHEMA}

${CANONICAL_NAMES}

${SECTION_OUTPUT_SCHEMA}

Transcript (part ${chunkNum} of ${totalChunks}):
${transcript}`

  const raw = await callOpenAI(prompt, openai)
  try {
    return (JSON.parse(raw).sections ?? []) as ExtractedSection[]
  } catch {
    console.error(`Failed to parse chunk ${chunkNum} response:`, raw.slice(0, 200))
    return []
  }
}

// Merge pass — combines sections from all chunks, dedupes any that span a chunk boundary.
async function mergeChunkSections(chunkResults: ExtractedSection[][], title: string, openai: OpenAI): Promise<ExtractedSection[]> {
  const parts = chunkResults
    .map((sections, i) => `--- Part ${i + 1} ---\n${JSON.stringify(sections, null, 2)}`)
    .join('\n\n')

  const prompt = `You are merging section extractions from ${chunkResults.length} parts of a Hebrew podcast.

Episode title: "${title}"

${parts}

Tasks:
1. Collect all sections in chronological order by block_start
2. MERGE only when sections are clearly the same discussion — same topic, continuous conversation.
   Do NOT merge sections just because they are adjacent in time or thematically related.
   Do NOT merge sections that cover different user-searchable topics. For example:
   - "Prediction Markets" and "Gambling Addiction" are different topics — keep separate
   - "Ukraine War" and "EU Future" may be the same geopolitical discussion — merge
   - "Nuclear Energy" and "Aviation" are completely different — never merge
3. Aim for 4–8 total sections. Split if a merged section would have more than 8 core_entities.
4. Normalize entity names to canonical forms (e.g. both "Iran" and "איראן" → name_he: "איראן", name_en: "Iran")
5. After merging, re-evaluate core_entities and related_entities — demote to related anything that is not a main subject of the combined section

${CANONICAL_NAMES}

${SECTION_OUTPUT_SCHEMA}`

  const raw = await callOpenAI(prompt, openai, 16000)
  try {
    return (JSON.parse(raw).sections ?? []) as ExtractedSection[]
  } catch {
    console.error('Failed to parse merge response:', raw.slice(0, 200))
    return []
  }
}

async function extractTopics(blocks: Block[], title: string, openai: OpenAI): Promise<ExtractedSection[]> {
  const chunks = splitIntoChunks(blocks)

  if (chunks.length === 1) {
    return extractEpisode(buildTranscript(chunks[0]), title, openai)
  }

  const totalChars = blocks.reduce((n, b) => n + cleanText(b.text).length, 0)
  console.log(`  📦 Splitting into ${chunks.length} chunks (${totalChars} chars total)...`)

  const chunkResults: ExtractedSection[][] = []
  for (let i = 0; i < chunks.length; i++) {
    const transcript = buildTranscript(chunks[i])
    console.log(`  🔍 Chunk ${i + 1}/${chunks.length}: ${chunks[i].length} blocks, ${transcript.length} chars`)
    const sections = await extractChunk(transcript, title, i + 1, chunks.length, openai)
    console.log(`     → ${sections.length} sections`)
    chunkResults.push(sections)
    if (i < chunks.length - 1) await sleep(15000)
  }

  console.log(`  🔀 Merging ${chunkResults.flat().length} sections...`)
  await sleep(15000)
  return mergeChunkSections(chunkResults, title, openai)
}

// ── database upsert ───────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function upsertEntityLink(supabase: any, sectionId: number, entity: ExtractedEntity, relevance: 'core' | 'related'): Promise<boolean> {
  const slug = generateSlug(entity.name_en, entity.name_he)
  const allAliases = Array.from(
    new Set([entity.name_he, entity.name_en, ...entity.aliases].filter(Boolean))
  )

  let topicId: number | null = null

  const { data: topic, error: topicError } = await supabase
    .from('topics')
    .upsert(
      { name: entity.name_he, name_he: entity.name_he, name_en: entity.name_en, slug, aliases: allAliases, type: entity.type },
      { onConflict: 'slug' }
    )
    .select()
    .single()

  if (topicError) {
    const { data: existing } = await supabase
      .from('topics').select('id, aliases').eq('name_he', entity.name_he).single()
    if (!existing) {
      console.warn(`  ⚠ Skipping entity "${entity.name_he}": ${topicError.message}`)
      return false
    }
    const mergedAliases = Array.from(new Set([...(existing.aliases ?? []), ...allAliases]))
    await supabase.from('topics').update({ aliases: mergedAliases, type: entity.type }).eq('id', existing.id)
    topicId = existing.id
  } else {
    topicId = topic.id
  }

  if (!topicId) return false

  const { error: stError } = await supabase
    .from('section_topics')
    .upsert({ section_id: sectionId, topic_id: topicId, relevance }, { onConflict: 'section_id,topic_id' })

  if (stError) {
    console.warn(`  ⚠ section_topics link failed: ${stError.message}`)
    return false
  }
  return true
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function importEpisode(episodeFile: EpisodeFile, supabase: any, openai: OpenAI, skipExisting = false) {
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

  // Skip if already has sections and --skip-existing is set
  if (skipExisting) {
    const { count } = await supabase
      .from('sections')
      .select('*', { count: 'exact', head: true })
      .eq('episode_id', episode.id)
    if (count && count > 0) {
      console.log(`  ⏭ Already imported (${count} sections), skipping`)
      return
    }
  }

  // 2. Extract sections via OpenAI
  console.log(`  🤖 Extracting sections from ${episodeFile.blocks.length} blocks...`)
  const sections = await extractTopics(episodeFile.blocks, episodeFile.title, openai)
  console.log(`  ✓ Found ${sections.length} sections`)

  // Delete old sections for this episode (section_topics cascade via FK)
  await supabase.from('sections').delete().eq('episode_id', episode.id)

  // 3. Insert each section, upsert its entities, link section_topics
  let totalLinks = 0
  for (const sec of sections) {
    const { data: section, error: secError } = await supabase
      .from('sections')
      .insert({
        episode_id: episode.id,
        title_he: sec.title_he,
        title_en: sec.title_en,
        summary: sec.summary || null,
        block_start: sec.block_start,
        block_start_seconds: parseStartToSeconds(sec.block_start),
      })
      .select()
      .single()

    if (secError) {
      console.warn(`  ⚠ Section insert failed ("${sec.title_he}"): ${secError.message}`)
      continue
    }

    // Process related first so core/themes can override if the same entity appears in both
    for (const entity of (sec.related_entities ?? [])) {
      if (await upsertEntityLink(supabase, section.id, entity, 'related')) totalLinks++
    }
    for (const entity of [...(sec.core_entities ?? []), ...(sec.themes ?? [])]) {
      if (await upsertEntityLink(supabase, section.id, entity, 'core')) totalLinks++
    }
  }

  console.log(`  ✓ Done — ${sections.length} sections, ${totalLinks} entity links`)
}

// ── CLI ───────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2)

  if (args.includes('--help') || args.length === 0) {
    console.log(`
Table4 Atlas — Episode Importer

Usage:
  npx tsx scripts/import-episodes.ts --file <path>                    Import a single episode JSON
  npx tsx scripts/import-episodes.ts --all <directory>                Import all JSON files in directory
  npx tsx scripts/import-episodes.ts --all <directory> --from <N>     Import episodes N and above
  npx tsx scripts/import-episodes.ts --all <directory> --skip-existing  Skip episodes already imported

Examples:
  npx tsx scripts/import-episodes.ts --file ../claude_json/episode_060.json
  npx tsx scripts/import-episodes.ts --all ../claude_json
  npx tsx scripts/import-episodes.ts --all ../claude_json --from 50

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

  const skipExisting = args.includes('--skip-existing')
  const fromIdx = args.indexOf('--from')
  const fromEpisode = fromIdx !== -1 ? parseInt(args[fromIdx + 1], 10) : null
  const remainingArgs = args.filter((a, i) =>
    a !== '--skip-existing' && a !== '--from' && (fromIdx === -1 || i !== fromIdx + 1)
  )

  let files: string[] = []

  if (remainingArgs[0] === '--file') {
    const filePath = remainingArgs[1]
    if (!filePath || !fs.existsSync(filePath)) {
      console.error(`❌ File not found: ${filePath}`)
      process.exit(1)
    }
    files = [path.resolve(filePath)]
  } else if (remainingArgs[0] === '--all') {
    const dir = remainingArgs[1]
    if (!dir || !fs.existsSync(dir)) {
      console.error(`❌ Directory not found: ${dir}`)
      process.exit(1)
    }
    files = fs
      .readdirSync(dir)
      .filter((f) => {
        if (!f.endsWith('.json')) return false
        if (fromEpisode !== null) {
          const match = f.match(/episode_(\d+)\.json/)
          if (match && parseInt(match[1], 10) < fromEpisode) return false
        }
        return true
      })
      .map((f) => path.resolve(dir, f))
      .sort()
  } else {
    console.error('❌ Unknown flag. Use --file or --all')
    process.exit(1)
  }

  console.log(`\nTable4 Atlas Importer`)
  console.log(`Importing ${files.length} file(s)...\n`)

  for (let i = 0; i < files.length; i++) {
    const file = files[i]
    try {
      const raw = fs.readFileSync(file, 'utf-8')
      const data = JSON.parse(raw) as EpisodeFile
      await importEpisode(data, supabase, openai, skipExisting)
    } catch (err) {
      console.error(`  ✗ Error processing ${path.basename(file)}:`, (err as Error).message)
    }
    // Pace calls to stay under 30k TPM — wait 15s between episodes
    if (i < files.length - 1) await sleep(15000)
  }

  console.log('\n✅ Import complete!')
}

main()
