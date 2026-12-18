import 'server-only'
import { unstable_cache } from 'next/cache'
import { createPublicClient } from '@/lib/supabase/public'
import type { IssueStatus } from '@/types'

// Public data, cached on the server so most page views skip the database.
// Failed queries throw, so an error is never cached.

const DAY = 86400
export const EXPLORE_PAGE_SIZE = 24

/** States never change; cached for a day. */
export const getStateOptions = unstable_cache(
  async () => {
    const { data, error } = await createPublicClient()
      .from('states')
      .select('id, name')
      .order('name')
    if (error) throw error
    return (data ?? []) as { id: number; name: string }[]
  },
  ['public-states-v1'],
  { revalidate: DAY, tags: ['reference'] },
)

/** Category slug → id. Slugs are fixed; cached for a day. */
const getCategoryIds = unstable_cache(
  async () => {
    const { data, error } = await createPublicClient()
      .from('categories')
      .select('id, slug')
    if (error) throw error
    return Object.fromEntries(
      (data ?? []).map((c) => [c.slug as string, c.id as number]),
    ) as Record<string, number>
  },
  ['public-category-ids-v1'],
  { revalidate: DAY, tags: ['reference'] },
)

/** LGA ids in a state. LGAs never move; cached for a day. */
const getLgaIdsInState = unstable_cache(
  async (stateId: number) => {
    const { data, error } = await createPublicClient()
      .from('lgas')
      .select('id')
      .eq('state_id', stateId)
    if (error) throw error
    return (data ?? []).map((l) => l.id as number)
  },
  ['public-state-lga-ids-v1'],
  { revalidate: DAY, tags: ['reference'] },
)

export interface ExploreQuery {
  status?: IssueStatus
  category?: string
  stateId?: number
  q?: string
  page: number
}

/**
 * One page of public issues for /explore. Results are shared by everyone who
 * asks for the same filters and refreshed at most a minute later.
 */
export const searchPublicIssues = unstable_cache(
  async ({ status, category, stateId, q, page }: ExploreQuery) => {
    const [categoryIds, lgaIds] = await Promise.all([
      category ? getCategoryIds() : null,
      stateId ? getLgaIdsInState(stateId) : null,
    ])
    let query = createPublicClient()
      .from('issues')
      .select(
        `
        id, title, description, status, report_count, threshold,
        community, address, created_at, updated_at, lat, lng,
        category:categories(name, icon, slug),
        lga:lgas(name, state:states(id, name))
      `,
        { count: 'exact' },
      )
      .order('report_count', { ascending: false })

    if (status) query = query.eq('status', status)
    if (categoryIds) query = query.eq('category_id', categoryIds[category!] ?? -1)
    if (q) query = query.ilike('title', `%${q}%`)
    if (lgaIds) query = query.in('lga_id', lgaIds.length ? lgaIds : [-1])
    query = query.range(
      (page - 1) * EXPLORE_PAGE_SIZE,
      page * EXPLORE_PAGE_SIZE - 1,
    )

    const { data, error, count } = await query
    if (error) throw error
    return { rows: data ?? [], count: count ?? 0 }
  },
  ['public-explore-issues-v1'],
  { revalidate: 60, tags: ['issues'] },
)
