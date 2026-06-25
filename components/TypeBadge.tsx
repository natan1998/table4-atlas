type Props = {
  type: string | null | undefined
}

const TYPE_CONFIG: Record<string, { label: string; bg: string; text: string }> = {
  country:      { label: 'מדינה',      bg: 'bg-blue-50',    text: 'text-blue-600'   },
  person:       { label: 'אדם',        bg: 'bg-amber-50',   text: 'text-amber-700'  },
  company:      { label: 'חברה',       bg: 'bg-violet-50',  text: 'text-violet-700' },
  concept:      { label: 'מושג',       bg: 'bg-stone-100',  text: 'text-stone-600'  },
  organization: { label: 'ארגון',      bg: 'bg-sky-50',     text: 'text-sky-700'    },
  technology:   { label: 'טכנולוגיה', bg: 'bg-emerald-50', text: 'text-emerald-700'},
  other:        { label: 'אחר',        bg: 'bg-stone-50',   text: 'text-stone-500'  },
}

export default function TypeBadge({ type }: Props) {
  if (!type) return null
  const config = TYPE_CONFIG[type] ?? TYPE_CONFIG.other
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${config.bg} ${config.text}`}>
      {config.label}
    </span>
  )
}
