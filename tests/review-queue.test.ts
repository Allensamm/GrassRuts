import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { PGlite } from '@electric-sql/pglite'

const REPORTER = '00000000-0000-4000-8000-0000000000d1'
const NEIGHBOUR = '00000000-0000-4000-8000-0000000000d2'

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
  '013_agency_coverage_and_admin',
  '014_report_review_queue',
]

/** Fresh Supabase-like database with every migration applied. */
async function migratedDatabase() {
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
const asAnon = `RESET ROLE; SET ROLE anon; SELECT set_config('request.jwt.claim.sub','',false)`
const asServer = `RESET ROLE; SET ROLE service_role; SELECT set_config('request.jwt.claim.sub','',false)`

test('held reports stay hidden until an admin publishes them', async () => {
  const db = await migratedDatabase()
  try {
    await db.exec(`
      INSERT INTO auth.users VALUES('${REPORTER}','r@example.test'),('${NEIGHBOUR}','n@example.test');
      INSERT INTO states(id,name,code) VALUES(1,'FCT','FC');
      INSERT INTO lgas(id,name,state_id) VALUES(1,'Gwagwalada',1);
      INSERT INTO users(id,email,full_name,lga_id) VALUES
        ('${REPORTER}','r@example.test','Reporter',1),
        ('${NEIGHBOUR}','n@example.test','Neighbour',1);
      INSERT INTO agencies(id,name,covers_all_areas) VALUES('00000000-0000-4000-8000-0000000000e1','National desk',true);
    `)

    await db.exec(asServer)
    const submit = async (title: string, holdReason?: string) => {
      const payload = JSON.stringify({
        title,
        description: `${title} has been a problem for weeks now.`,
        category_slug: 'water',
        photo_urls: [`https://example.test/${REPORTER}/${title.length}.jpg`],
      })
      const { rows } = holdReason
        ? await db.query<{ id: string }>(
            'SELECT public.submit_community_issue($1,$2,null,$3) AS id',
            [REPORTER, payload, holdReason],
          )
        : // Three arguments, as releases before 014 call it.
          await db.query<{ id: string }>(
            'SELECT public.submit_community_issue($1,$2,null) AS id',
            [REPORTER, payload],
          )
      return rows[0].id
    }
    const published = await submit('Broken water pipe')
    const held = await submit('Burst main in Ibadan', '“Ibadan” is in Oyo State.')

    const states = await db.query<{ id: string; moderation_status: string; moderation_note: string | null }>(
      'SELECT id, moderation_status, moderation_note FROM issues ORDER BY created_at',
    )
    assert.deepEqual(
      states.rows.map((r) => [r.id, r.moderation_status, r.moderation_note]),
      [
        [published, 'published', null],
        [held, 'held', '“Ibadan” is in Oyo State.'],
      ],
    )
    // Only the four-argument function exists, so calls are never ambiguous.
    const versions = await db.query(
      "SELECT 1 FROM pg_proc WHERE proname='submit_community_issue'",
    )
    assert.equal(versions.rows.length, 1)

    // Visitors and neighbours see only the published issue and its photos.
    for (const role of [asAnon, asUser(NEIGHBOUR)]) {
      await db.exec(role)
      const issues = await db.query<{ id: string }>('SELECT id FROM issues')
      assert.deepEqual(issues.rows.map((r) => r.id), [published])
      const photos = await db.query<{ issue_id: string }>(
        'SELECT issue_id FROM public_issue_evidence',
      )
      assert.deepEqual(photos.rows.map((r) => r.issue_id), [published])
      assert.equal((await db.query('SELECT id FROM evidence')).rows.length, 1)
    }

    // The reporter sees their own held issue, with its note and photo.
    await db.exec(asUser(REPORTER))
    const own = await db.query<{ id: string }>('SELECT id FROM issues ORDER BY created_at')
    assert.deepEqual(own.rows.map((r) => r.id), [published, held])
    const ownPhotos = await db.query('SELECT 1 FROM public_issue_evidence WHERE issue_id=$1', [held])
    assert.equal(ownPhotos.rows.length, 1)

    // Nobody can back, update or cover a held issue.
    await db.exec(asServer)
    await assert.rejects(
      db.query('SELECT public.add_community_report($1,$2,$3)', [NEIGHBOUR, held, '{}']),
      { code: '42501' },
    )
    await db.query('SELECT public.add_community_report($1,$2,$3)', [NEIGHBOUR, published, '{}'])
    await assert.rejects(
      db.query(
        `SELECT public.record_authority_update($1,'in_review','in_progress','Looking into it','Water board',null,null)`,
        [held],
      ),
      { code: 'P0002' },
    )
    const covers = await db.query<{ published: boolean; held: boolean }>(
      `SELECT public.agency_covers_issue('00000000-0000-4000-8000-0000000000e1',$1) AS published,
              public.agency_covers_issue('00000000-0000-4000-8000-0000000000e1',$2) AS held`,
      [published, held],
    )
    assert.deepEqual(covers.rows[0], { published: true, held: false })

    // Publishing makes it public and tells the reporter.
    await db.query(
      "UPDATE issues SET moderation_status='published', moderation_note=null, moderated_at=now() WHERE id=$1",
      [held],
    )
    const told = await db.query<{ type: string; user_id: string }>(
      'SELECT type, user_id FROM notifications WHERE issue_id=$1',
      [held],
    )
    assert.deepEqual(told.rows, [{ type: 'report_published', user_id: REPORTER }])
    await db.exec(asAnon)
    assert.equal((await db.query('SELECT id FROM issues')).rows.length, 2)

    // Rejecting hides it again and passes the moderator's reason on.
    await db.exec(asServer)
    await db.query(
      "UPDATE issues SET moderation_status='rejected', moderation_note='This is in Oyo State.' WHERE id=$1",
      [held],
    )
    const rejected = await db.query<{ title: string; message: string }>(
      "SELECT title, message FROM notifications WHERE issue_id=$1 AND type='report_rejected'",
      [held],
    )
    assert.equal(rejected.rows[0].title, 'Your report was removed from public view')
    assert.match(rejected.rows[0].message, /^This is in Oyo State\. Report: Burst main in Ibadan$/)
    await db.exec(asAnon)
    assert.equal((await db.query('SELECT id FROM issues')).rows.length, 1)

    // Residents still cannot change moderation themselves.
    await db.exec(asUser(REPORTER))
    await assert.rejects(
      db.query("UPDATE issues SET moderation_status='published' WHERE id=$1", [held]),
      { code: '42501' },
    )
    await assert.rejects(
      db.query("INSERT INTO issues(title,description,moderation_status) VALUES('x','y','published')"),
      { code: '42501' },
    )
  } finally {
    await db.close()
  }
})
