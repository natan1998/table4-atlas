#!/usr/bin/env tsx
/**
 * Scan episode transcripts for "friend of the pod" mentions, identify the person
 * via GPT, and optionally upsert them into the topics table with is_friend_of_pod = true.
 *
 * Usage:
 *   npx tsx scripts/extract-friends.ts --file ../claude_json/episode_032.json --dry-run
 *   npx tsx scripts/extract-friends.ts --all ../claude_json --dry-run
 *   npx tsx scripts/extract-friends.ts --all ../claude_json --apply
 */

import fs from 'fs'
import path from 'path'
import OpenAI from 'openai'
import { createClient } from '@supabase/supabase-js'
import 'dotenv/config'

// ── types ──────────────────────────────────────────────────────────────────────

type Block = { start: string; end: string; text: string }

type EpisodeFile = {
  episode_number: number | null
  title: string
  youtube_id: string
  blocks: Block[]
}

type AIResult = {
  name_he: string | null
  name_en: string | null
  confidence: 'high' | 'medium' | 'low'
  evidence: string | null
}

type LogEntry = {
  episode: string
  block_start: string
  name_he: string | null
  name_en: string | null
  confidence: string
  evidence: string | null
}

// ── regex ──────────────────────────────────────────────────────────────────────

const FOPOD_PATTERNS = [
  /friend\s+of\s+the/gi,          // catches pod/podcast/פ/ASR artifacts — LLM decides
  /friend\s+of\s+(?:a\s+)?pod/gi, // "friend of pod" without "the"
  /חבר\s+(?:של\s+)?ה?פוד/gi,     // חבר הפוד / חבר של הפוד
  /פרנד\s+אוף/gi,                 // פרנד אוף [דה] פוד
]

function matchesFoPod(text: string): boolean {
  return FOPOD_PATTERNS.some((re) => { re.lastIndex = 0; return re.test(text) })
}

// ── helpers ────────────────────────────────────────────────────────────────────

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

function generateSlug(nameEn: string | null, nameHe: string | null): string {
  if (nameEn && /^[a-zA-Z]/.test(nameEn)) {
    return nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  }
  return (nameHe ?? 'unknown').replace(/\s+/g, '-')
}

// ── AI extraction ──────────────────────────────────────────────────────────────

const PROMPT = `You are analyzing a Hebrew podcast transcript. The hosts sometimes call a person "friend of the pod" / "חבר הפוד" as a joking honorific.

Given the excerpt, identify the specific person being referred to by that title.

Important:
- The name may appear before or after the phrase.
- The transcript may contain Hebrew/English mix and ASR mistakes.
- Prefer a named person/entity explicitly mentioned in the excerpt.
- If the phrase is used generally, jokingly, or ambiguously, return nulls.
- Do not guess.

Return JSON only:
{
  "name_he": string | null,
  "name_en": string | null,
  "confidence": "high" | "medium" | "low",
  "evidence": string | null
}`

async function extractFoPod(contextText: string, openai: OpenAI): Promise<AIResult | null> {
  try {
    const completion = await openai.chat.completions.create({
      model: 'gpt-4.1-mini',
      messages: [
        { role: 'user', content: `${PROMPT}\n\nExcerpt:\n${contextText}` },
      ],
      max_tokens: 256,
      response_format: { type: 'json_object' },
    })
    const raw = completion.choices[0].message.content ?? ''
    return JSON.parse(raw) as AIResult
  } catch (err) {
    console.error('  ⚠ AI call failed:', (err as Error).message)
    return null
  }
}

// ── DB upsert ──────────────────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function markFriendOfPod(supabase: any, name_he: string, name_en: string | null): Promise<void> {
  const slug = generateSlug(name_en, name_he)
  const aliases = Array.from(new Set([name_he, name_en].filter(Boolean))) as string[]

  const { data: existing } = await supabase
    .from('topics')
    .select('id')
    .eq('slug', slug)
    .single()

  if (existing) {
    await supabase.from('topics').update({ is_friend_of_pod: true }).eq('id', existing.id)
  } else {
    await supabase.from('topics').upsert(
      { name: name_he, name_he, name_en, slug, aliases, type: 'person', is_friend_of_pod: true },
      { onConflict: 'slug' }
    )
  }
}

// ── per-episode processing ─────────────────────────────────────────────────────

async function processEpisode(
  filePath: string,
  openai: OpenAI,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  mode: 'dry-run' | 'apply',
  log: LogEntry[]
): Promise<void> {
  const episodeName = path.basename(filePath, '.json')
  const raw = fs.readFileSync(filePath, 'utf-8')
  const data = JSON.parse(raw) as EpisodeFile

  // Find matching block indices (dedupe)
  const matchingIndices = new Set<number>()
  data.blocks.forEach((block, i) => {
    if (matchesFoPod(cleanText(block.text))) matchingIndices.add(i)
  })

  if (matchingIndices.size === 0) {
    console.log(`  — no matches`)
    return
  }

  console.log(`  🔍 ${matchingIndices.size} match(es)`)

  for (const i of matchingIndices) {
    const start = Math.max(0, i - 3)
    const end = Math.min(data.blocks.length - 1, i + 3)
    const contextBlocks = data.blocks.slice(start, end + 1)
    const contextText = contextBlocks
      .map((b) => `[${b.start}] ${cleanText(b.text)}`)
      .join('\n\n')

    const result = await extractFoPod(contextText, openai)
    if (!result) continue

    const entry: LogEntry = {
      episode: episodeName,
      block_start: data.blocks[i].start,
      name_he: result.name_he,
      name_en: result.name_en,
      confidence: result.confidence,
      evidence: result.evidence,
    }
    log.push(entry)

    const nameLabel = result.name_he ?? result.name_en ?? 'unknown'
    const marker = result.confidence === 'high' ? '✓' : result.confidence === 'medium' ? '~' : '?'
    console.log(`  ${marker} [${result.confidence}] ${nameLabel} | ${result.evidence?.slice(0, 80) ?? '—'}`)

    if (mode === 'apply' && result.name_he && result.confidence !== 'low') {
      await markFriendOfPod(supabase, result.name_he, result.name_en ?? null)
      console.log(`    ↳ saved to DB`)
    }
  }
}

// ── CLI ────────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2)

  if (args.includes('--help') || args.length === 0) {
    console.log(`
Table4 Atlas — Friend of the Pod Extractor

Usage:
  npx tsx scripts/extract-friends.ts --file <path> --dry-run    Scan one episode, no DB writes
  npx tsx scripts/extract-friends.ts --all <dir>  --dry-run    Scan all episodes, no DB writes
  npx tsx scripts/extract-friends.ts --all <dir>  --apply      Scan + upsert high/medium results

Results are always written to scripts/friend-of-pod-results.json for review.
    `)
    process.exit(0)
  }

  const isDryRun = args.includes('--dry-run')
  const isApply = args.includes('--apply')
  const mode = isApply ? 'apply' : 'dry-run'

  if (!isDryRun && !isApply) {
    console.error('❌ Specify --dry-run or --apply')
    process.exit(1)
  }

  const openaiKey = process.env.OPENAI_API_KEY
  if (!openaiKey) { console.error('❌ Missing OPENAI_API_KEY'); process.exit(1) }
  const openai = new OpenAI({ apiKey: openaiKey })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let supabase: any = null
  if (mode === 'apply') {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) { console.error('❌ Missing Supabase env vars'); process.exit(1) }
    supabase = createClient(url, key)
  }

  const remainingArgs = args.filter((a) => a !== '--dry-run' && a !== '--apply')
  let files: string[] = []

  if (remainingArgs[0] === '--file') {
    const p = remainingArgs[1]
    if (!p || !fs.existsSync(p)) { console.error(`❌ File not found: ${p}`); process.exit(1) }
    files = [path.resolve(p)]
  } else if (remainingArgs[0] === '--all') {
    const dir = remainingArgs[1]
    if (!dir || !fs.existsSync(dir)) { console.error(`❌ Directory not found: ${dir}`); process.exit(1) }
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => path.resolve(dir, f)).sort()
  } else {
    console.error('❌ Use --file or --all'); process.exit(1)
  }

  const log: LogEntry[] = []
  const logPath = path.resolve(__dirname, 'friend-of-pod-results.json')

  console.log(`\nFriend of the Pod Extractor [${mode}]`)
  console.log(`Scanning ${files.length} file(s)...\n`)

  for (const file of files) {
    console.log(`\n📺 ${path.basename(file, '.json')}`)
    try {
      await processEpisode(file, openai, supabase, mode, log)
    } catch (err) {
      console.error(`  ✗ Error:`, (err as Error).message)
    }
  }

  // Write evidence log
  fs.writeFileSync(logPath, JSON.stringify(log, null, 2))
  console.log(`\n📄 Results written to scripts/friend-of-pod-results.json (${log.length} entries)`)

  const applied = log.filter((e) => e.confidence !== 'low' && e.name_he)
  const skipped = log.filter((e) => e.confidence === 'low' || !e.name_he)
  console.log(`   ${applied.length} high/medium • ${skipped.length} low/null`)
  if (mode === 'dry-run') console.log(`   Run with --apply to write to DB`)
  console.log('\n✅ Done!')
}

main()
