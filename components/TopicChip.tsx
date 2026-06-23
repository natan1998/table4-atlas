'use client'

import Link from 'next/link'
import type { Topic } from '@/lib/supabase'

type Props = {
  topic: Topic
  size?: 'sm' | 'md' | 'lg'
}

const sizeClasses = {
  sm: 'px-3 py-1 text-sm',
  md: 'px-4 py-1.5 text-base',
  lg: 'px-5 py-2 text-lg',
}

export default function TopicChip({ topic, size = 'md' }: Props) {
  return (
    <Link
      href={`/topics/${encodeURIComponent(topic.slug)}`}
      className={`inline-block rounded-full border border-stone-300 bg-white hover:bg-stone-900 hover:text-white hover:border-stone-900 transition-colors duration-150 font-medium text-stone-800 cursor-pointer ${sizeClasses[size]}`}
      dir="auto"
    >
      {topic.name}
    </Link>
  )
}
