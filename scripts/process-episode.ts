#!/usr/bin/env tsx
/**
 * Full pipeline for a new episode: download Hebrew VTT → parse → write JSON → import to Supabase.
 *
 * Usage:
 *   npx tsx scripts/process-episode.ts <youtube-url>
 *   npx tsx scripts/process-episode.ts <youtube-url> --keep   (don't delete temp files)
 *   npx tsx scripts/process-episode.ts <youtube-url> --json-only  (skip Supabase import)
 *
 * Requirements: yt-dlp installed (brew install yt-dlp)
 */

import fs from 'fs'
import path from 'path'
import { execSync, spawnSync } from 'child_process' // execSync used for import step
import 'dotenv/config'

// ── config ─────────────────────────────────────────────────────────────────────

const CLAUDE_JSON_DIR = path.resolve(__dirname, '../../claude_json')
const BLOCK_DURATION_SEC = 120 // 2-minute blocks, matching existing JSON format
const TEMP_DIR = path.resolve(__dirname, '.episode-tmp')

// ── logging ────────────────────────────────────────────────────────────────────

function log(step: string, msg: string) {
  console.log(`[${step}] ${msg}`)
}
function ok(step: string, msg: string) {
  console.log(`[${step}] ✓ ${msg}`)
}
function fail(step: string, msg: string): never {
  console.error(`[${step}] ✗ ${msg}`)
  process.exit(1)
}

// ── VTT parsing ────────────────────────────────────────────────────────────────

type Cue = { startSec: number; endSec: number; text: string }
type Block = { start: string; end: string; text: string }

function vttTimestampToSeconds(ts: string): number {
  // Handles HH:MM:SS.mmm and MM:SS.mmm
  const parts = ts.trim().split(':')
  if (parts.length === 3) {
    return parseInt(parts[0]) * 3600 + parseInt(parts[1]) * 60 + parseFloat(parts[2])
  }
  return parseInt(parts[0]) * 60 + parseFloat(parts[1])
}

function secondsToBlockLabel(sec: number): string {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  return `${m}:${String(s).padStart(2, '0')}`
}

function stripVttTags(text: string): string {
  return text
    .replace(/<\d{2}:\d{2}:\d{2}\.\d{3}>/g, '') // inline timestamp tags
    .replace(/<[^>]+>/g, '')                       // all other HTML/VTT tags
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseVtt(content: string): Cue[] {
  const lines = content.split('\n')
  const raw: Cue[] = []
  let i = 0

  while (i < lines.length) {
    const line = lines[i].trim()
    // VTT timestamp line: "00:00:01.000 --> 00:00:03.000 align:start position:0%"
    if (line.includes(' --> ')) {
      const [startRaw, endRaw] = line.split(' --> ')
      const startSec = vttTimestampToSeconds(startRaw.trim())
      const endSec = vttTimestampToSeconds(endRaw.split(' ')[0].trim())
      i++
      const textLines: string[] = []
      while (i < lines.length && lines[i].trim() !== '') {
        const t = stripVttTags(lines[i])
        if (t) textLines.push(t)
        i++
      }
      const text = textLines.join(' ').trim()
      if (text) raw.push({ startSec, endSec, text })
    } else {
      i++
    }
  }

  return raw
}

/**
 * YouTube auto-captions emit the same text multiple times as the subtitle
 * scrolls (rolling caption style). We deduplicate by keeping the last cue
 * for each unique start-time bucket (rounded to 0.1s), which is always the
 * most complete version of that subtitle window.
 */
function deduplicateCues(cues: Cue[]): Cue[] {
  // Group by start time (rounded to nearest 100ms to catch near-duplicates)
  const byStart = new Map<number, Cue>()
  for (const cue of cues) {
    const key = Math.round(cue.startSec * 10)
    byStart.set(key, cue) // later occurrence wins (most complete text)
  }

  // Also deduplicate consecutive identical text across different start times
  const sorted = Array.from(byStart.values()).sort((a, b) => a.startSec - b.startSec)
  const deduped: Cue[] = []
  let prevText = ''
  for (const cue of sorted) {
    if (cue.text === prevText) continue // exact duplicate text at adjacent time
    // Partial overlap: new cue is just the tail of the previous one — skip
    if (prevText.endsWith(cue.text) && cue.text.length < prevText.length * 0.6) continue
    deduped.push(cue)
    prevText = cue.text
  }
  return deduped
}

function groupIntoBlocks(cues: Cue[]): Block[] {
  if (cues.length === 0) return []

  const blocks: Block[] = []
  let blockStart = 0
  let blockTexts: string[] = []

  for (const cue of cues) {
    const blockIndex = Math.floor(cue.startSec / BLOCK_DURATION_SEC)
    const blockStartSec = blockIndex * BLOCK_DURATION_SEC
    const blockEndSec = blockStartSec + BLOCK_DURATION_SEC

    if (blockStartSec !== blockStart && blockTexts.length > 0) {
      blocks.push({
        start: secondsToBlockLabel(blockStart),
        end: secondsToBlockLabel(blockStart + BLOCK_DURATION_SEC),
        text: blockTexts.join(' '),
      })
      blockStart = blockStartSec
      blockTexts = []
    } else if (blockTexts.length === 0) {
      blockStart = blockStartSec
    }

    blockTexts.push(cue.text)
    void blockEndSec // used implicitly via blockIndex calc
  }

  // flush final block
  if (blockTexts.length > 0) {
    blocks.push({
      start: secondsToBlockLabel(blockStart),
      end: secondsToBlockLabel(blockStart + BLOCK_DURATION_SEC),
      text: blockTexts.join(' '),
    })
  }

  return blocks
}

// ── episode number detection ───────────────────────────────────────────────────

function detectEpisodeNumber(title: string): number | null {
  // Matches "פרק 61", "פרק 61:", "episode 61", etc.
  const hebrewMatch = title.match(/פרק\s+(\d+)/i)
  if (hebrewMatch) return parseInt(hebrewMatch[1])
  const englishMatch = title.match(/episode\s+(\d+)/i)
  if (englishMatch) return parseInt(englishMatch[1])
  return null
}

function buildOutputFilename(title: string, episodeNumber: number | null): string {
  if (episodeNumber !== null) {
    return `episode_${String(episodeNumber).padStart(3, '0')}.json`
  }
  // Special episodes: "קבלת קהל" → קבלת_קהל_פרק_X.json
  if (title.includes('קבלת קהל') || title.includes('קבלת_קהל')) {
    // Count existing קבלת קהל files to determine the next letter
    const existing = fs.readdirSync(CLAUDE_JSON_DIR).filter(f => f.startsWith('קבלת_קהל'))
    const nextLetter = ['א', 'ב', 'ג', 'ד', 'ה', 'ו', 'ז', 'ח'][existing.length] ?? String(existing.length + 1)
    return `קבלת_קהל_פרק_${nextLetter}.json`
  }
  // Unknown format — prompt the user
  fail('OUTPUT', `Could not detect episode number from title: "${title}"\nRe-run with: npx tsx scripts/process-episode.ts <url> --episode-number <N>`)
}

// ── main ───────────────────────────────────────────────────────────────────────

async function main() {
  const args = process.argv.slice(2)

  if (args.length === 0 || args.includes('--help')) {
    console.log(`
Table4 Atlas — Episode Pipeline

Usage:
  npx tsx scripts/process-episode.ts <youtube-url>
  npx tsx scripts/process-episode.ts <youtube-url> --keep         Keep temp VTT files
  npx tsx scripts/process-episode.ts <youtube-url> --json-only    Write JSON, skip Supabase import
  npx tsx scripts/process-episode.ts <youtube-url> --episode-number <N>  Override episode number

Requirements: yt-dlp (brew install yt-dlp)
    `)
    process.exit(0)
  }

  const youtubeUrl = args.find(a => a.startsWith('http'))
  if (!youtubeUrl) fail('ARGS', 'No YouTube URL provided')

  const keepFiles = args.includes('--keep')
  const jsonOnly = args.includes('--json-only')
  const epNumOverride = args.includes('--episode-number')
    ? parseInt(args[args.indexOf('--episode-number') + 1])
    : null

  // ── Step 1: check dependencies ──────────────────────────────────────────────
  log('DEPS', 'Checking yt-dlp...')
  const ytdlp = spawnSync('which', ['yt-dlp'])
  if (ytdlp.status !== 0) fail('DEPS', 'yt-dlp not found. Install with: brew install yt-dlp')
  ok('DEPS', `yt-dlp found at ${ytdlp.stdout.toString().trim()}`)

  // ── Step 2: download VTT + info JSON ────────────────────────────────────────
  log('DOWNLOAD', `Fetching Hebrew subtitles from: ${youtubeUrl}`)
  fs.mkdirSync(TEMP_DIR, { recursive: true })

  log('DOWNLOAD', 'Running yt-dlp (this may take a few seconds)...')
  const ytResult = spawnSync('yt-dlp', [
    '--write-auto-subs',
    '--sub-langs', 'iw',
    '--sub-format', 'vtt',
    '--write-info-json',
    '--skip-download',
    '--no-playlist',
    '-P', TEMP_DIR,
    '-o', '%(upload_date)s - %(title)s [%(id)s].%(ext)s',
    youtubeUrl,
  ], { encoding: 'utf-8' })

  if (ytResult.status !== 0) {
    fail('DOWNLOAD', `yt-dlp failed:\n${ytResult.stderr || ytResult.stdout}`)
  }

  // ── Step 3: locate downloaded files ─────────────────────────────────────────
  log('FILES', 'Locating downloaded files...')
  const allFiles = fs.readdirSync(TEMP_DIR)

  const vttFile = allFiles.find(f => f.endsWith('.iw.vtt') && !f.endsWith('.iw-orig.vtt'))
  if (!vttFile) {
    fail(
      'FILES',
      `No Hebrew (.iw.vtt) subtitle file found. Available files: ${allFiles.join(', ') || 'none'}\n` +
      `The video may not have Hebrew auto-captions yet (new uploads can take a few hours).`
    )
  }
  ok('FILES', `VTT: ${vttFile}`)

  const infoFile = allFiles.find(f => f.endsWith('.info.json'))
  if (!infoFile) fail('FILES', 'No .info.json found — yt-dlp may have failed silently')
  ok('FILES', `Info: ${infoFile}`)

  // ── Step 4: parse info JSON ──────────────────────────────────────────────────
  log('META', 'Parsing episode metadata...')
  const info = JSON.parse(fs.readFileSync(path.join(TEMP_DIR, infoFile), 'utf-8'))

  const youtubeId: string = info.id
  const rawDate: string = info.upload_date // "20260626"
  const date = `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
  const title: string = info.title
  const youtubeUrl2 = `https://www.youtube.com/watch?v=${youtubeId}`

  ok('META', `Title: ${title}`)
  ok('META', `Date: ${date}`)
  ok('META', `YouTube ID: ${youtubeId}`)

  const episodeNumber = epNumOverride ?? detectEpisodeNumber(title)
  ok('META', `Episode number: ${episodeNumber ?? 'null (special episode)'}`)

  // ── Step 5: parse VTT ───────────────────────────────────────────────────────
  log('VTT', 'Parsing subtitle file...')
  const vttContent = fs.readFileSync(path.join(TEMP_DIR, vttFile), 'utf-8')
  const rawCues = parseVtt(vttContent)
  ok('VTT', `Parsed ${rawCues.length} raw cues`)

  const dedupedCues = deduplicateCues(rawCues)
  ok('VTT', `After deduplication: ${dedupedCues.length} cues (removed ${rawCues.length - dedupedCues.length} duplicates)`)

  // ── Step 6: group into 2-minute blocks ──────────────────────────────────────
  log('BLOCKS', `Grouping into ${BLOCK_DURATION_SEC}s blocks...`)
  const blocks = groupIntoBlocks(dedupedCues)
  ok('BLOCKS', `${blocks.length} blocks | first: [${blocks[0]?.start}] | last: [${blocks[blocks.length - 1]?.start}]`)

  if (blocks.length < 5) {
    console.warn(`  ⚠ Only ${blocks.length} blocks — transcript may be incomplete or dedup was too aggressive`)
  }

  // ── Step 7: write episode JSON ───────────────────────────────────────────────
  log('OUTPUT', 'Building episode JSON...')
  const outputFilename = buildOutputFilename(title, episodeNumber)
  const outputPath = path.join(CLAUDE_JSON_DIR, outputFilename)

  if (fs.existsSync(outputPath)) {
    console.warn(`  ⚠ ${outputFilename} already exists — overwriting`)
  }

  const episodeJson = {
    episode_number: episodeNumber,
    date,
    title,
    youtube_id: youtubeId,
    youtube_url: youtubeUrl2,
    source_file: vttFile,
    blocks,
  }

  fs.writeFileSync(outputPath, JSON.stringify(episodeJson, null, 2))
  ok('OUTPUT', `Written to: ${outputPath}`)
  ok('OUTPUT', `${blocks.length} blocks, covering ${blocks[blocks.length - 1]?.end ?? '?'} of audio`)

  // ── Step 8: run Supabase import ──────────────────────────────────────────────
  if (jsonOnly) {
    log('IMPORT', 'Skipping Supabase import (--json-only)')
  } else {
    log('IMPORT', 'Running Supabase import...')
    const importCmd = `npx tsx ${path.resolve(__dirname, 'import-episodes.ts')} --file ${outputPath}`
    try {
      execSync(importCmd, { stdio: 'inherit', cwd: path.resolve(__dirname, '..') })
      ok('IMPORT', 'Episode imported to Supabase')
    } catch {
      fail('IMPORT', 'Import failed — JSON is saved, re-run manually:\n  npx tsx scripts/import-episodes.ts --file ' + outputPath)
    }
  }

  // ── Step 9: cleanup ──────────────────────────────────────────────────────────
  if (!keepFiles) {
    log('CLEANUP', 'Removing temp files...')
    fs.rmSync(TEMP_DIR, { recursive: true, force: true })
    ok('CLEANUP', 'Temp directory removed')
  } else {
    log('CLEANUP', `Temp files kept at: ${TEMP_DIR}`)
  }

  console.log(`\n✅ Done — episode_${String(episodeNumber).padStart(3, '0')} is live in Supabase.`)
}

main().catch((err) => {
  console.error('\n✗ Unexpected error:', err)
  process.exit(1)
})
