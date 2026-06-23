export function parseStartToSeconds(start: string): number {
  const parts = start.split(':').map(Number)
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1]
  }
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2]
  }
  return 0
}

export function secondsToTimestamp(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }
  return `${m}:${String(s).padStart(2, '0')}`
}

export function formatDate(dateStr: string): string {
  const d = new Date(dateStr)
  return d.toLocaleDateString('he-IL', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

export function youtubeTimestampUrl(youtubeUrl: string, seconds: number): string {
  const url = new URL(youtubeUrl)
  url.searchParams.set('t', String(seconds))
  return url.toString()
}

export function generateSlug(name: string, englishAlias?: string): string {
  if (englishAlias) {
    return englishAlias
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  }
  // For Hebrew or mixed names, use the name directly (URL-encoded by browsers)
  return name
    .replace(/[^֐-׾a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}
