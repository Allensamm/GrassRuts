export const CATEGORIES = [
  {
    slug: 'infrastructure',
    name: 'Roads & infrastructure',
    short: 'Roads',
    description: 'Roads, bridges, drainage, streetlights',
  },
  {
    slug: 'water',
    name: 'Water supply',
    short: 'Water',
    description: 'Public water supply, boreholes, sewage',
  },
  {
    slug: 'electricity',
    name: 'Electricity',
    short: 'Power',
    description: 'Outages, transformers, exposed cables',
  },
  {
    slug: 'public_health',
    name: 'Public health',
    short: 'Health',
    description: 'Clinics, sanitation, disease risks',
  },
  {
    slug: 'security',
    name: 'Community safety',
    short: 'Safety',
    description: 'Unsafe areas, lighting, policing gaps',
  },
  {
    slug: 'education',
    name: 'Education',
    short: 'Education',
    description: 'Public schools and their facilities',
  },
  {
    slug: 'environment',
    name: 'Environment',
    short: 'Environment',
    description: 'Flooding, erosion, dumping, pollution',
  },
  {
    slug: 'other',
    name: 'Other issues',
    short: 'Other',
    description: 'Other shared community problems',
  },
] as const

export type CategorySlug = (typeof CATEGORIES)[number]['slug']

export const STATUSES = [
  { value: 'pending', label: 'Reported' },
  { value: 'high_priority', label: 'High priority' },
  { value: 'in_review', label: 'Under review' },
  { value: 'resolved', label: 'Awaiting verification' },
  { value: 'verified', label: 'Community verified' },
] as const

/** Ordered issue lifecycle, used for steppers and explanations. */
export const LIFECYCLE = [
  {
    status: 'pending',
    label: 'Reported',
    actor: 'Residents',
    text: 'A resident files a report in their own LGA. Every submission is screened by moderation before it is published.',
  },
  {
    status: 'high_priority',
    label: 'High priority',
    actor: 'Community',
    text: 'When 50 residents back the same issue, it is flagged high priority and appears on the responsible agency’s dashboard.',
  },
  {
    status: 'in_review',
    label: 'Under review',
    actor: 'Agency',
    text: 'A registered official acknowledges the issue. Their updates are added to its public timeline.',
  },
  {
    status: 'resolved',
    label: 'Awaiting verification',
    actor: 'Agency',
    text: 'The agency marks the issue resolved. Residents who reported it are asked whether it is actually fixed.',
  },
  {
    status: 'verified',
    label: 'Community verified',
    actor: 'Residents',
    text: 'If at least half of reporters confirm, the fix is verified. If not, the issue returns to high priority.',
  },
] as const

const EMOJI_TO_SLUG: Record<string, CategorySlug> = {
  '🛣️': 'infrastructure',
  '🛣': 'infrastructure',
  '💧': 'water',
  '⚡': 'electricity',
  '🏥': 'public_health',
  '🔒': 'security',
  '🏫': 'education',
  '🌍': 'environment',
  '🌿': 'environment',
}

/** Resolve a category slug from whatever the query returned. */
export function resolveCategorySlug(category?: {
  slug?: string | null
  icon?: string | null
  name?: string | null
} | null): CategorySlug {
  if (!category) return 'other'
  const bySlug = CATEGORIES.find((c) => c.slug === category.slug)
  if (bySlug) return bySlug.slug
  if (category.icon && EMOJI_TO_SLUG[category.icon])
    return EMOJI_TO_SLUG[category.icon]
  const name = category.name?.toLowerCase() ?? ''
  const byName = CATEGORIES.find(
    (c) =>
      c.name.toLowerCase() === name ||
      name.includes(c.short.toLowerCase()) ||
      name.includes(c.slug.replace('_', ' ')),
  )
  return byName?.slug ?? 'other'
}
