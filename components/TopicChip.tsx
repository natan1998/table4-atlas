'use client'

import Link from 'next/link'
import type { Topic } from '@/lib/supabase'

type Props = {
  topic: Topic
  size?: 'sm' | 'md' | 'lg'
}

const sizeClasses = {
  sm: 'px-3 py-1 text-xs',
  md: 'px-4 py-1.5 text-sm',
  lg: 'px-5 py-2 text-base',
}

export default function TopicChip({ topic, size = 'md' }: Props) {
  return (
    <Link
      href={`/topics/${encodeURIComponent(topic.slug)}`}
      className={`inline-block rounded-xl border border-stone-200 bg-white font-medium text-brand-dark
        hover:bg-brand-purple hover:text-white hover:border-brand-purple
        transition-all duration-150 cursor-pointer ${sizeClasses[size]}`}
      dir="auto"
    >
      {topic.name_he ?? topic.name}
    </Link>
  )
}
