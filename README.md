# Table4 Atlas

A searchable knowledge atlas for the Hebrew podcast **שולחן 4** (Table4).

## What it does

Table4 Atlas turns podcast transcripts into a browsable topic map. For each episode, an AI reads the full transcript and identifies the main topics discussed — countries, people, companies, technologies, geopolitical events — along with a written summary of what was actually said about each topic and a YouTube timestamp link to jump straight to that moment.

The result is a living index of everything שולחן 4 has ever covered, searchable in Hebrew or English.

## How it works

1. **Episode transcripts** are stored as JSON files, each containing the full transcript split into 2-minute blocks with timestamps.
2. **An import script** sends each transcript to OpenAI (`gpt-4.1`), which extracts:
   - 3–5 **primary topics** — things the hosts substantially discussed, with a 2–3 sentence Hebrew summary
   - Up to 5 **secondary topics** — meaningful mentions, with a timestamp only
   - For long episodes, the transcript is split into chunks and a final merge pass deduplicates and synthesizes the results
3. **Topics and mentions** are stored in Supabase (Postgres). Topics are canonical — "איראן" across 20 episodes is one topic record with 20 mention rows.
4. **The web app** (Next.js) serves a searchable homepage, a browsable topics index, and individual topic pages showing which episodes covered it and what was said.

## Stack

- **Frontend**: Next.js 16 (App Router), TypeScript, Tailwind CSS
- **Database**: Supabase (Postgres + RLS)
- **AI extraction**: OpenAI `gpt-4.1` via Chat Completions API
- **Deployment**: Vercel

## Project structure

```
app-build/
├── app/                    # Next.js pages
│   ├── page.tsx            # Homepage — search + recent episodes
│   ├── topics/page.tsx     # Full topic index
│   └── topics/[slug]/      # Individual topic page
├── components/             # React components
├── lib/
│   ├── db.ts               # All Supabase queries
│   └── supabase.ts         # Client + TypeScript types
├── scripts/
│   ├── import-episodes.ts  # CLI import tool
│   └── HOW-TO-IMPORT.md    # Setup and import instructions
└── supabase/migrations/    # Database schema
```

## Setup

See [`scripts/HOW-TO-IMPORT.md`](scripts/HOW-TO-IMPORT.md) for full setup instructions including database migrations, environment variables, and how to run the importer.

```bash
npm run dev          # local dev server
npm run import:all   # import all episodes from ../claude_json/
npm run import -- --file ../claude_json/episode_060.json  # single episode
```
