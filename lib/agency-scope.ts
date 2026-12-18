/**
 * Agency coverage: which issues an agency's staff can see and respond to.
 *
 * An agency covers an issue when the agency is active and either
 *   - an admin assigned the issue to it, or
 *   - the issue's LGA is in its areas (or it covers all of Nigeria) AND
 *     the issue's category is in its categories (or it covers all categories).
 *
 * The database function public.agency_covers_issue applies the same rule, so
 * responses are refused there too if this check is ever bypassed.
 */

export interface AgencyCoverage {
  agencyId: string
  isActive: boolean
  allAreas: boolean
  allCategories: boolean
  lgaIds: Set<number>
  categoryIds: Set<number>
}

export interface CoverableIssue {
  lga_id: number | null
  category_id: number | null
  assigned_agency_id?: string | null
}

export function agencyCoversIssue(
  coverage: AgencyCoverage | null,
  issue: CoverableIssue,
): boolean {
  if (!coverage?.isActive) return false
  if (issue.assigned_agency_id && issue.assigned_agency_id === coverage.agencyId)
    return true
  const inArea =
    coverage.allAreas ||
    (issue.lga_id != null && coverage.lgaIds.has(issue.lga_id))
  const inCategory =
    coverage.allCategories ||
    (issue.category_id != null && coverage.categoryIds.has(issue.category_id))
  return inArea && inCategory
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * PostgREST `or` filter selecting the issues an agency covers.
 * Returns null when nothing needs filtering (national, all categories).
 * Ids are integers or a validated UUID, so the string cannot be injected into.
 */
export function coverageFilter(coverage: AgencyCoverage): string | null {
  if (!UUID.test(coverage.agencyId)) throw new Error('Invalid agency id')
  if (coverage.allAreas && coverage.allCategories) return null
  const parts: string[] = []
  if (!coverage.allAreas) {
    const ids = [...coverage.lgaIds].filter(Number.isSafeInteger)
    // No areas: match nothing by area. -1 is never a valid LGA id.
    parts.push(`lga_id.in.(${ids.length ? ids.join(',') : '-1'})`)
  }
  if (!coverage.allCategories) {
    const ids = [...coverage.categoryIds].filter(Number.isSafeInteger)
    parts.push(`category_id.in.(${ids.length ? ids.join(',') : '-1'})`)
  }
  const scope = parts.length === 1 ? parts[0] : `and(${parts.join(',')})`
  return `assigned_agency_id.eq.${coverage.agencyId},${scope}`
}

const MAX_IDS = 2000

function idList(values: FormDataEntryValue[]): number[] {
  const ids = new Set<number>()
  for (const value of values) {
    if (typeof value !== 'string' || !/^\d{1,9}$/.test(value)) continue
    const id = Number(value)
    if (id > 0) ids.add(id)
    if (ids.size >= MAX_IDS) break
  }
  return [...ids].sort((a, b) => a - b)
}

export interface CoverageInput {
  allAreas: boolean
  lgaIds: number[]
  allCategories: boolean
  categoryIds: number[]
}

/**
 * Read the onboarding checklist. Fields:
 *   areas_scope = "all" | "selected" (default selected)
 *   lga = <id> (repeated)
 *   categories_scope = "all" | "selected" (default all)
 *   category = <id> (repeated)
 */
export function parseCoverageForm(form: FormData): CoverageInput {
  const allAreas = form.get('areas_scope') === 'all'
  const allCategories = form.get('categories_scope') !== 'selected'
  return {
    allAreas,
    lgaIds: allAreas ? [] : idList(form.getAll('lga')),
    allCategories,
    categoryIds: allCategories ? [] : idList(form.getAll('category')),
  }
}

export function describeCoverage({
  allAreas,
  lgaCount,
  stateNames,
}: {
  allAreas: boolean
  lgaCount: number
  stateNames: string[]
}): string {
  if (allAreas) return 'All of Nigeria'
  if (!lgaCount) return 'No areas yet'
  const lgas = `${lgaCount} LGA${lgaCount === 1 ? '' : 's'}`
  if (stateNames.length === 1) return `${lgas} in ${stateNames[0]}`
  return `${lgas} in ${stateNames.length} states`
}
