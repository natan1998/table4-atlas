import { NextRequest, NextResponse } from 'next/server'
import { getTopicBySlug, getMentionsByTopic } from '@/lib/db'

type Params = { params: Promise<{ slug: string }> }

export async function GET(_req: NextRequest, { params }: Params) {
  const { slug } = await params
  const topic = await getTopicBySlug(decodeURIComponent(slug))
  if (!topic) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const mentions = await getMentionsByTopic(topic.id)
  return NextResponse.json({ topic, mentions })
}
