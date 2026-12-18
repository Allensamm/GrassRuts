import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'
import {
  agencyCoversIssue,
  coverageFilter,
  describeCoverage,
  parseCoverageForm,
  type AgencyCoverage,
} from '../lib/agency-scope'

const OFFICIAL = '00000000-0000-4000-8000-0000000000a1'
const RESIDENT = '00000000-0000-4000-8000-0000000000b1'
const OUTSIDER = '00000000-0000-4000-8000-0000000000c1'

const MIGRATIONS = [
  '002_make_phone_optional',
  '003_threshold_notifications',
  '004_add_lat_lng',
  '005_government_portal',
  '005_gov_api',
  '006_hardening',
  '007_hash_api_keys',
  '008_security_hardening',
  '009_comments',
  '010_idempotency',
  '011_security_boundaries',
  '012_reference_data_permissions',
]

/** Fresh Supabase-like database with every migration up to 012 applied. */
async function databaseBefore013() {
  const db = new PGlite()
  await db.exec(`
 CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
 CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY,email text);
 CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 GRANT USAGE ON SCHEMA auth,public TO anon,authenticated,service_role;
 GRANT EXECUTE ON FUNCTION auth.uid() TO anon,authenticated,service_role;
 CREATE SCHEMA storage;
 CREATE TABLE storage.buckets(id text PRIMARY KEY,file_size_limit bigint,allowed_mime_types text[]);
 CREATE TABLE storage.objects(id uuid,name text,bucket_id text);
 ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
 CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql AS $$ SELECT string_to_array($1,'/') $$;
 GRANT USAGE ON SCHEMA storage TO anon,authenticated;
 GRANT ALL ON storage.objects TO anon,authenticated;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon,authenticated,service_role;
 ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon,authenticated,service_role;
 `)
  const baseline = (
    await readFile('supabase/migrations/001_initial_schema.sql', 'utf8')
  )
    .replace('CREATE EXTENSION IF NOT EXISTS postgis;', '')
    .replace('location GEOMETRY(POINT, 4326)', 'location text')
    .replace(
      'CREATE INDEX idx_issues_location ON issues USING GIST(location);',
      '',
    )
  await db.exec(baseline)
  for (const name of MIGRATIONS)
    await db.exec(await readFile(`supabase/migrations/${name}.sql`, 'utf8'))
  return db
}

const asUser = (id: string) =>
  `RESET ROLE; SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub','${id}',false)`

test('agency coverage limits what officials can act on, in the database', async () => {
  const db = await databaseBefore013()
  try {
    // Two states, three LGAs; an official scoped to State 1 before the migration.
    await db.exec(`
      INSERT INTO auth.users VALUES('${OFFICIAL}','works@agency.test'),('${RESIDENT}','r@example.test'),('${OUTSIDER}','o@example.test');
      INSERT INTO states(id,name,code) VALUES(1,'State One','S1'),(2,'State Two','S2');
      INSERT INTO lgas(id,name,state_id) VALUES(1,'North',1),(2,'South',1),(3,'Far',2);
      INSERT INTO users(id,email,full_name,lga_id) VALUES('${RESIDENT}','r@example.test','Resident',1),('${OUTSIDER}','o@example.test','Outsider',3);
      INSERT INTO government_users(email,full_name,department,state_id,auth_user_id,is_active)
        VALUES('works@agency.test','Ada Official','State One Works',1,'${OFFICIAL}',true);
    `)
    await db.exec(
      await readFile(
        'supabase/migrations/013_agency_coverage_and_admin.sql',
        'utf8',
      ),
    )

    // Backfill: the official now belongs to an agency covering every LGA in State 1.
    const agency = await db.query<{
      id: string
      name: string
      covers_all_areas: boolean
    }>(
      `SELECT a.id,a.name,a.covers_all_areas FROM agencies a JOIN government_users g ON g.agency_id=a.id WHERE g.auth_user_id='${OFFICIAL}'`,
    )
    assert.equal(agency.rows.length, 1)
    assert.equal(agency.rows[0].name, 'State One Works')
    assert.equal(agency.rows[0].covers_all_areas, false)
    const agencyId = agency.rows[0].id
    const areas = await db.query<{ lga_id: number }>(
      'SELECT lga_id FROM agency_lgas WHERE agency_id=$1 ORDER BY lga_id',
      [agencyId],
    )
    assert.deepEqual(
      areas.rows.map((r) => r.lga_id),
      [1, 2],
    )

    // Residents file issues in LGA 1 (covered) and LGA 3 (not covered).
    await db.exec('RESET ROLE; SET ROLE service_role')
    const submit = async (user: string, title: string, category: string) =>
      (
        await db.query<{ id: string }>(
          'SELECT public.submit_community_issue($1,$2,null) AS id',
          [
            user,
            JSON.stringify({
              title,
              description: `${title} has been a problem for weeks now.`,
              category_slug: category,
              photo_urls: [],
            }),
          ],
        )
      ).rows[0].id
    const inArea = await submit(RESIDENT, 'Broken culvert', 'infrastructure')
    const outside = await submit(OUTSIDER, 'Dry borehole', 'water')

    const covers = async (issue: string) =>
      (
        await db.query<{ ok: boolean }>(
          'SELECT public.agency_covers_issue($1,$2) AS ok',
          [agencyId, issue],
        )
      ).rows[0].ok
    assert.equal(await covers(inArea), true)
    assert.equal(await covers(outside), false)

    const govUser = (
      await db.query<{ id: string }>(
        `SELECT id FROM government_users WHERE auth_user_id='${OFFICIAL}'`,
      )
    ).rows[0].id
    const respond = (issue: string) =>
      db.query(
        `SELECT public.record_authority_update($1,'in_review','in_progress','Team is on site','State One Works',null,$2)`,
        [issue, govUser],
      )
    await respond(inArea)
    await assert.rejects(
      respond(outside),
      { code: '42501' },
      'An official must not respond to an issue outside their agency coverage',
    )

    // Explicit assignment by an admin extends reach to a single issue.
    await db.query('UPDATE issues SET assigned_agency_id=$1 WHERE id=$2', [
      agencyId,
      outside,
    ])
    assert.equal(await covers(outside), true)
    await respond(outside)

    // Category limits: a water-only agency does not cover a roads issue.
    await db.query('UPDATE issues SET assigned_agency_id=null WHERE id=$1', [
      outside,
    ])
    const water = (
      await db.query<{ id: number }>(
        `SELECT id FROM categories WHERE slug='water'`,
      )
    ).rows[0].id
    await db.query('SELECT public.set_agency_coverage($1,true,$2,false,$3)', [
      agencyId,
      [1, 999999],
      [water, 999999],
    ])
    assert.equal(
      (
        await db.query('SELECT * FROM agency_lgas WHERE agency_id=$1', [
          agencyId,
        ])
      ).rows.length,
      0,
      'National coverage stores no LGA rows',
    )
    assert.equal(await covers(outside), true)
    assert.equal(await covers(inArea), false)

    // A deactivated agency covers nothing.
    await db.query('UPDATE agencies SET is_active=false WHERE id=$1', [
      agencyId,
    ])
    assert.equal(await covers(outside), false)
    await db.query('UPDATE agencies SET is_active=true WHERE id=$1', [agencyId])

    // API-key updates (no signed-in official) still work as before.
    await db.query(
      `SELECT public.record_authority_update($1,null,'acknowledged','Logged by the ministry','Ministry',null,null)`,
      [inArea],
    )

    // Staff read their own agency; residents and visitors read none, and nobody writes.
    await db.exec(asUser(OFFICIAL))
    assert.equal((await db.query('SELECT id FROM agencies')).rows.length, 1)
    assert.ok((await db.query('SELECT * FROM agency_categories')).rows.length)
    await assert.rejects(
      db.query(`UPDATE agencies SET covers_all_areas=true`),
      { code: '42501' },
    )
    await assert.rejects(
      db.query(`INSERT INTO agency_lgas(agency_id,lga_id) VALUES($1,3)`, [
        agencyId,
      ]),
      { code: '42501' },
    )
    await assert.rejects(
      db.query(`UPDATE government_users SET agency_id=null`),
      { code: '42501' },
    )
    await assert.rejects(db.query('SELECT * FROM admin_audit_log'), {
      code: '42501',
    })
    await assert.rejects(
      db.query('SELECT public.agency_covers_issue($1,$2)', [agencyId, inArea]),
      { code: '42501' },
    )
    await assert.rejects(
      db.query('SELECT public.set_agency_coverage($1,true,null,true,null)', [
        agencyId,
      ]),
      { code: '42501' },
    )
    await db.exec(asUser(RESIDENT))
    assert.equal((await db.query('SELECT id FROM agencies')).rows.length, 0)
    await assert.rejects(
      db.query(`INSERT INTO agencies(name) VALUES('Self-made agency')`),
      { code: '42501' },
    )
    await db.exec('RESET ROLE; SET ROLE anon')
    await assert.rejects(db.query('SELECT id FROM agencies'), {
      code: '42501',
    })
  } finally {
    await db.close()
  }
})

test('migration gives officials with no old scope national coverage', async () => {
  const db = await databaseBefore013()
  try {
    await db.exec(`
      INSERT INTO auth.users VALUES('${OFFICIAL}','federal@agency.test');
      INSERT INTO government_users(email,full_name,department,auth_user_id,is_active)
        VALUES('federal@agency.test','Federal Desk',null,'${OFFICIAL}',true),
              ('second@agency.test','Federal Desk',null,null,false);
    `)
    await db.exec(
      await readFile(
        'supabase/migrations/013_agency_coverage_and_admin.sql',
        'utf8',
      ),
    )
    const rows = await db.query<{
      name: string
      covers_all_areas: boolean
      is_active: boolean
    }>('SELECT name,covers_all_areas,is_active FROM agencies ORDER BY name')
    // Duplicate names are made unique instead of failing the migration.
    assert.deepEqual(rows.rows, [
      { name: 'Federal Desk', covers_all_areas: true, is_active: true },
      { name: 'Federal Desk (2)', covers_all_areas: true, is_active: false },
    ])
  } finally {
    await db.close()
  }
})

const coverage = (over: Partial<AgencyCoverage> = {}): AgencyCoverage => ({
  agencyId: 'agency-1',
  isActive: true,
  allAreas: false,
  allCategories: true,
  lgaIds: new Set([1, 2]),
  categoryIds: new Set(),
  ...over,
})

test('app-side coverage check matches the database rules', () => {
  const issue = {
    lga_id: 3,
    category_id: 2,
    assigned_agency_id: null as string | null,
  }
  assert.equal(agencyCoversIssue(coverage(), issue), false)
  assert.equal(agencyCoversIssue(coverage(), { ...issue, lga_id: 1 }), true)
  assert.equal(agencyCoversIssue(coverage({ allAreas: true }), issue), true)
  assert.equal(
    agencyCoversIssue(coverage(), {
      ...issue,
      assigned_agency_id: 'agency-1',
    }),
    true,
  )
  assert.equal(
    agencyCoversIssue(
      coverage({ allAreas: true, allCategories: false, categoryIds: new Set([5]) }),
      issue,
    ),
    false,
  )
  assert.equal(
    agencyCoversIssue(coverage({ allAreas: true, isActive: false }), issue),
    false,
  )
  assert.equal(agencyCoversIssue(null, { ...issue, lga_id: 1 }), false)
})

test('coverage form input is validated and normalised', () => {
  const form = new FormData()
  form.append('lga', '4')
  form.append('lga', '4')
  form.append('lga', '12')
  form.append('lga', 'drop table')
  form.append('category', '2')
  form.set('categories_scope', 'selected')
  const parsed = parseCoverageForm(form)
  assert.equal(parsed.allAreas, false)
  assert.deepEqual(parsed.lgaIds, [4, 12])
  assert.equal(parsed.allCategories, false)
  assert.deepEqual(parsed.categoryIds, [2])

  const national = new FormData()
  national.set('areas_scope', 'all')
  national.append('lga', '4')
  const all = parseCoverageForm(national)
  assert.equal(all.allAreas, true)
  assert.deepEqual(all.lgaIds, [])
  assert.equal(all.allCategories, true)

  assert.equal(
    describeCoverage({ allAreas: true, lgaCount: 0, stateNames: [] }),
    'All of Nigeria',
  )
  assert.equal(
    describeCoverage({ allAreas: false, lgaCount: 0, stateNames: [] }),
    'No areas yet',
  )
  assert.equal(
    describeCoverage({ allAreas: false, lgaCount: 1, stateNames: ['Oyo'] }),
    '1 LGA in Oyo',
  )
  assert.equal(
    describeCoverage({
      allAreas: false,
      lgaCount: 9,
      stateNames: ['Oyo', 'Ogun', 'Osun'],
    }),
    '9 LGAs in 3 states',
  )
})

test('dashboard filter mirrors coverage and always includes assigned issues', () => {
  const id = '6a1f2b3c-4d5e-4f60-8a7b-9c0d1e2f3a4b'
  assert.equal(
    coverageFilter(coverage({ agencyId: id, allAreas: true })),
    null,
  )
  assert.equal(
    coverageFilter(coverage({ agencyId: id })),
    `assigned_agency_id.eq.${id},lga_id.in.(1,2)`,
  )
  assert.equal(
    coverageFilter(
      coverage({
        agencyId: id,
        allCategories: false,
        categoryIds: new Set([3]),
      }),
    ),
    `assigned_agency_id.eq.${id},and(lga_id.in.(1,2),category_id.in.(3))`,
  )
  assert.equal(
    coverageFilter(coverage({ agencyId: id, lgaIds: new Set() })),
    `assigned_agency_id.eq.${id},lga_id.in.(-1)`,
  )
  assert.throws(() =>
    coverageFilter(coverage({ agencyId: 'x),status.eq.pending' })),
  )
})
