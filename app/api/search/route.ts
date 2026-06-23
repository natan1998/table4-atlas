import { NextRequest, NextResponse } from 'next/server'
import { searchTopics } from '@/lib/db'

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get('q') ?? ''
  if (!q.trim()) return NextResponse.json([])
  try {
    const topics = await searchTopics(q)
    return NextResponse.json(topics)
  } catch {
    return NextResponse.json([], { status: 500 })
  }
}
