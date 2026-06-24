import { NextRequest, NextResponse } from 'next/server'
import { getTopicBySlug, getSectionsByTopic } from '@/lib/db'

type Params = { params: Promise<{ slug: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  const { slug } = await params
  const topic = await getTopicBySlug(decodeURIComponent(slug))
  if (!topic) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const sections = await getSectionsByTopic(topic.id)
  return NextResponse.json({ topic, sections })
}
