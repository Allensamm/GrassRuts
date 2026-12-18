import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import { one } from '@/lib/relations'

export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** True when a query failed because migration 013 has not been applied yet. */
export function isMissingSchema(error: { code?: string } | null | undefined) {
  return Boolean(
    error &&
      ['42P01', '42703', 'PGRST200', 'PGRST204', 'PGRST205'].includes(
        error.code ?? '',
      ),
  )
}

export interface StateWithLgas {
  id: number
  name: string
  lgas: { id: number; name: string }[]
}

export async function getStatesWithLgas(): Promise<StateWithLgas[]> {
  const db = createAdminClient()
  const [{ data: states }, { data: lgas }] = await Promise.all([
    db.from('states').select('id, name').order('name'),
    db.from('lgas').select('id, name, state_id').order('name').limit(5000),
  ])
  const byState = new Map<number, { id: number; name: string }[]>()
  for (const lga of lgas ?? []) {
    const list = byState.get(lga.state_id) ?? []
    list.push({ id: lga.id, name: lga.name })
    byState.set(lga.state_id, list)
  }
  return (states ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    lgas: byState.get(s.id) ?? [],
  }))
}

export async function getCategoryOptions() {
  const { data } = await createAdminClient()
    .from('categories')
    .select('id, name, slug, government_body')
    .order('id')
  return data ?? []
}

export interface AgencySummary {
  id: string
  name: string
  sector: string | null
  is_active: boolean
  covers_all_areas: boolean
  covers_all_categories: boolean
  lgaIds: number[]
  categoryIds: number[]
  staffCount: number
}

/** Every agency with its coverage. `missing` is true before migration 013. */
export async function getAgencies(): Promise<{
  agencies: AgencySummary[]
  missing: boolean
}> {
  const db = createAdminClient()
  const { data, error } = await db
    .from('agencies')
    .select(
      'id, name, sector, is_active, covers_all_areas, covers_all_categories, agency_lgas(lga_id), agency_categories(category_id), government_users(id, is_active)',
    )
    .order('name')
  if (error) return { agencies: [], missing: isMissingSchema(error) }
  return {
    missing: false,
    agencies: (data ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      sector: a.sector,
      is_active: a.is_active,
      covers_all_areas: a.covers_all_areas,
      covers_all_categories: a.covers_all_categories,
      lgaIds: (a.agency_lgas ?? []).map((l: { lga_id: number }) => l.lga_id),
      categoryIds: (a.agency_categories ?? []).map(
        (c: { category_id: number }) => c.category_id,
      ),
      staffCount: (a.government_users ?? []).filter(
        (g: { is_active: boolean | null }) => g.is_active,
      ).length,
    })),
  }
}

/** Names of the states an agency's LGAs fall in, for coverage summaries. */
export function stateNamesFor(
  lgaIds: Iterable<number>,
  states: StateWithLgas[],
): string[] {
  const ids = new Set(lgaIds)
  return states
    .filter((s) => s.lgas.some((l) => ids.has(l.id)))
    .map((s) => s.name)
}

export function lgaLabel(
  lga: unknown,
): { name: string | null; state: string | null } {
  const row = one(lga as { name: string; state?: unknown } | null)
  const state = one(row?.state as { name: string } | null)
  return { name: row?.name ?? null, state: state?.name ?? null }
}
