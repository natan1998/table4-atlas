import type { MetadataRoute } from 'next'
import { getTopics } from '@/lib/db'

export const revalidate = 86400 // regenerate daily

const SITE_URL = 'https://table4-atlas.vercel.app'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const topics = await getTopics()

  const topicUrls: MetadataRoute.Sitemap = topics.map((topic) => ({
    url: `${SITE_URL}/topics/${encodeURIComponent(topic.slug)}`,
    changeFrequency: 'weekly',
    priority: 0.8,
  }))

  return [
    {
      url: SITE_URL,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/topics`,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    ...topicUrls,
  ]
}
