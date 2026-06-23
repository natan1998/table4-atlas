# How to Import Episodes into Table4 Atlas

## One-time setup

### 1. Create a Supabase project
Go to supabase.com → New project.

### 2. Run the database migrations
In **Supabase Dashboard → SQL Editor**, run these three files in order:

```
supabase/migrations/001_initial.sql          ← creates tables and indexes
supabase/migrations/002_rls_and_search.sql   ← adds RLS policies + search functions
supabase/migrations/003_topic_redesign.sql   ← adds name_he/name_en, role, summary fields
```

Paste each file's contents and click **Run**.

### 3. Set environment variables
Copy `.env.local.example` → `.env.local` and fill in all four values:

```
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
OPENAI_API_KEY=your-openai-api-key
```

Where to find each key:
- `NEXT_PUBLIC_SUPABASE_URL` → Supabase Dashboard → Settings → API → Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` → Supabase Dashboard → Settings → API → `anon public` key
- `SUPABASE_SERVICE_ROLE_KEY` → Supabase Dashboard → Settings → API → `service_role` secret key
- `OPENAI_API_KEY` → platform.openai.com → API keys

The service role key is used only by the import script (local CLI) and bypasses RLS so it can write to the database. The anon key is used by the web app for reads. Never commit either key to git.

---

## Import all existing episodes

From inside the `app-build` folder:

```bash
npm run import:all
```

This imports everything in `../claude_json/`. For each episode it will:
1. Save the episode to Supabase
2. Send the transcript to OpenAI (`gpt-4.1-mini`) to extract topics
3. Save **3–5 primary topics** (with AI-written summaries) and **up to 5 secondary topics** (timestamp only) per episode
4. Save one mention row per topic per episode (not per transcript block)

You should see output like:
```
📺 Importing: פרק 60 — ...
  ✓ Episode saved (id=60)
  🤖 Extracting topics from 45 blocks...
  ✓ Found 4 primary + 3 secondary topics
  ✓ Done — 7 topics processed
```

**Cost:** ~$0.10–0.40 total for 64 episodes (gpt-4.1-mini).  
**Time:** ~15–25 minutes.

---

## Add a new episode each week

1. Place the new episode JSON file anywhere (e.g. `~/Downloads/episode_061.json`)
2. Run:
   ```bash
   npm run import -- --file ~/Downloads/episode_061.json
   ```
3. Done — the topic map updates immediately.

---

## Episode JSON format

```json
{
  "episode_number": 61,
  "date": "2026-06-26",
  "title": "כותרת הפרק",
  "youtube_id": "abc123xyz",
  "youtube_url": "https://www.youtube.com/watch?v=abc123xyz",
  "blocks": [
    { "start": "0:00", "end": "2:00", "text": "תמליל בעברית..." },
    { "start": "2:00", "end": "4:00", "text": "..." }
  ]
}
```

For special episodes without a number (e.g. קבלת קהל), set `"episode_number": null`.

---

## Re-importing an episode

Re-running the importer on an existing episode is safe — it deletes and recreates the mentions for that episode with fresh topic extraction. Useful if you want to update the data.

```bash
npm run import -- --file ../claude_json/episode_060.json
```

---

## Topic system design

Each topic has:
- `name_he` — canonical Hebrew name (e.g. "איראן")
- `name_en` — canonical English name (e.g. "Iran")
- `aliases` — all variant forms seen in transcripts
- `category` — country / person / company / technology / medical / economic / geopolitical / other

Each mention (one per topic per episode) has:
- `role` — `primary` (central topic with AI summary) or `secondary` (brief mention)
- `summary` — 2–3 sentence Hebrew summary written by the AI (primary only)
- `block_start` — YouTube timestamp of the main discussion

The topic page shows **Primary episodes** (with summaries) first, then **Secondary mentions** (timestamp links only). Target: 100–200 canonical topics across all episodes.
