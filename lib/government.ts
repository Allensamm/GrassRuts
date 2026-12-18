import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  agencyCoversIssue,
  coverageFilter,
  type AgencyCoverage,
} from './agency-scope'
import { isWithinJurisdiction, type Jurisdiction } from './jurisdiction'

export interface GovernmentContext {
  govUser: {
    id: string
    full_name: string
    department: string | null
    role: string | null
    email: string
  }
  agency: { id: string; name: string; sector: string | null } | null
  /** Agency coverage. Null only before migration 013 is applied. */
  coverage: AgencyCoverage | null
  /** Pre-013 single LGA / state scope, kept so the portal works mid-deploy. */
  legacy: (Jurisdiction & { stateLgaIds: number[] | null }) | null
}

/**
 * Load the signed-in official, their agency and its coverage using the
 * caller's own session, so row-level security applies to every read.
 * Returns null when the account is not an active official of an active agency.
 */
export async function getGovernmentContext(
  supabase: SupabaseClient,
  authUserId: string,
): Promise<GovernmentContext | null> {
  const { data: row } = await supabase
    .from('government_users')
    .select('*')
    .eq('auth_user_id', authUserId)
    .maybeSingle()
  if (!row || !row.is_active) return null

  const govUser = {
    id: row.id as string,
    full_name: row.full_name as string,
    department: (row.department as string | null) ?? null,
    role: (row.role as string | null) ?? null,
    email: row.email as string,
  }

  if (!('agency_id' in row)) {
    let stateLgaIds: number[] | null = null
    if (row.state_id) {
      const { data: lgas } = await supabase
        .from('lgas')
        .select('id')
        .eq('state_id', row.state_id)
      stateLgaIds = (lgas ?? []).map((l) => l.id as number)
    }
    return {
      govUser,
      agency: null,
      coverage: null,
      legacy: {
        lga_id: row.lga_id ?? null,
        state_id: row.state_id ?? null,
        stateLgaIds,
      },
    }
  }
  if (!row.agency_id) return null

  const [{ data: agency }, { data: lgas }, { data: categories }] =
    await Promise.all([
      supabase
        .from('agencies')
        .select(
          'id, name, sector, is_active, covers_all_areas, covers_all_categories',
        )
        .eq('id', row.agency_id)
        .maybeSingle(),
      supabase
        .from('agency_lgas')
        .select('lga_id')
        .eq('agency_id', row.agency_id)
        .limit(5000),
      supabase
        .from('agency_categories')
        .select('category_id')
        .eq('agency_id', row.agency_id),
    ])
  if (!agency?.is_active) return null

  return {
    govUser,
    agency: { id: agency.id, name: agency.name, sector: agency.sector },
    coverage: {
      agencyId: agency.id,
      isActive: agency.is_active,
      allAreas: agency.covers_all_areas,
      allCategories: agency.covers_all_categories,
      lgaIds: new Set((lgas ?? []).map((l) => l.lga_id as number)),
      categoryIds: new Set(
        (categories ?? []).map((c) => c.category_id as number),
      ),
    },
    legacy: null,
  }
}

export function canAccessIssue(
  ctx: GovernmentContext,
  issue: {
    lga_id: number | null
    category_id: number | null
    assigned_agency_id?: string | null
    state_id: number | null
  },
): boolean {
  if (ctx.coverage) return agencyCoversIssue(ctx.coverage, issue)
  if (ctx.legacy)
    return isWithinJurisdiction(ctx.legacy, {
      lga_id: issue.lga_id,
      state_id: issue.state_id,
    })
  return false
}

/**
 * How to restrict an issues query to what the official's agency covers:
 * apply `or` with query.or() and `lgaIds` with query.in('lga_id', ...).
 * Both null means national coverage with every category.
 */
export function issueScope(ctx: GovernmentContext): {
  or: string | null
  lgaIds: number[] | null
} {
  if (ctx.coverage) return { or: coverageFilter(ctx.coverage), lgaIds: null }
  const legacy = ctx.legacy
  if (!legacy) return { or: null, lgaIds: [-1] }
  if (legacy.lga_id) {
    const allowed =
      !legacy.stateLgaIds || legacy.stateLgaIds.includes(legacy.lga_id)
    return { or: null, lgaIds: allowed ? [legacy.lga_id] : [-1] }
  }
  if (legacy.stateLgaIds)
    return {
      or: null,
      lgaIds: legacy.stateLgaIds.length ? legacy.stateLgaIds : [-1],
    }
  return { or: null, lgaIds: null }
}
