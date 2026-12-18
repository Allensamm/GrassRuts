# Grassruts

A Nigerian civic reporting platform built with Next.js, React, and Supabase. Residents document local issues, support reports from their community, follow authority updates, and verify claimed resolutions.

## Local preview

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Keep the terminal running. Local source edits refresh the preview automatically; they do not publish the site.

Use `.env.example` as a reference for `.env.local`. Do not overwrite an existing `.env.local` or commit its contents. Restart the server after changing environment variables.

| Variable                        | Purpose                                                                  |
| ------------------------------- | ------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase project URL                                                     |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public anonymous/publishable project key                                 |
| `NEXT_PUBLIC_APP_URL`           | App origin for authentication callbacks; `http://localhost:3000` locally |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server-only database operations and shared rate limiting                 |
| `ANTHROPIC_API_KEY`             | Server-only moderation for new issues (Claude Haiku 5.5)                 |
| `ADMIN_EMAIL`                   | Verified account allowed to open the `/admin` console                    |

The public URL and key are enough to preview public pages and sign in during development. New issue submission requires both server-only keys and the database migration below. Missing configuration returns an error and preserves the form draft.

Use a separate development Supabase project for test accounts and submissions. A local server connected to the production Supabase project still reads and writes production data.

## Required database migration

`supabase/migrations/011_security_boundaries.sql` is required for the updated report APIs, public evidence/vote views, authority audit entries, and production rate limiter. Pushing the repository or redeploying Vercel does not apply this SQL automatically. Check the target database before running it; do not rerun a successfully applied migration.

For an existing database with migrations 001–010, review and apply 011 to a development database first. Apply the migration and matching application release together when deploying later: older clients that write issues directly will be denied after this migration.

**Signup security follow-up:** after 011, apply `supabase/migrations/012_reference_data_permissions.sql`. It makes states, LGAs and categories readable by everyone but writable only by trusted server tooling. The isolated database test reproduced anonymous state edits with migrations through 011 and rejects them after 012. Redeploying the application does not apply 012; an existing installation with 011 already applied needs only this new migration.

**Agency coverage and admin console:** apply `supabase/migrations/013_agency_coverage_and_admin.sql` before deploying the release that contains `/admin`. It adds agencies, the LGAs and categories each agency covers, admin assignment of issues, and the admin activity log. Existing `government_users` keep their current reach: each is moved into its own agency covering their old LGA, their old state's LGAs, or all of Nigeria. The database also refuses agency responses outside an agency's coverage. Until 013 is applied, the agency portal keeps the old single-LGA/state scope and the admin console shows a "Database update needed" notice on agency features.

**Report review queue:** apply `supabase/migrations/014_report_review_queue.sql` after 013 and before deploying the release that holds reports for review. It adds a moderation state to every issue (existing issues stay published), hides held and rejected issues from everyone except the resident who filed them and the admin console, stops anyone backing, voting on or responding to them, and notifies the reporter when an admin decides. Until 014 is applied, reports that moderation would hold are refused with the reason instead, and the admin console shows a "Database update needed" notice on the review queue.

For a fresh database, apply the SQL files in this order:

1. 001 through 004.
2. `005_government_portal.sql`, then `005_gov_api.sql`.
3. 006 through 010, then 011, 012, 013 and 014.

The repository has two historical files numbered 005. Do not use a migration runner that assumes unique numeric versions without first reconciling that history. The isolated database test applies the explicit order above. Fixes to the guarded constraints in 006/007 support fresh installations; do not rerun already-applied historical migrations on production.

Create a public Storage bucket named `evidence` before applying 011. The migration sets a 5 MB object limit, permits JPEG/PNG/WebP, and confines uploads to the authenticated account's folder. Public photos should never contain private documents or identifiable bystanders. `scripts/seed-locations.mjs` contains the location seed workflow; review its target before running it.

Configure Supabase authentication to allow the local app URL and its confirmation/reset routes when using a development project.

## Admin console and agency onboarding

The admin console is at `/admin`. Only the verified account whose email matches `ADMIN_EMAIL` can open it; every change is written to the activity log.

- **Issues:** search and filter every issue, change its status, assign it to an agency, edit its text, review flagged support, or delete it.
- **Held for review:** reports whose location moderation could not confirm wait on the overview, hidden from the public. Each shows the reporter's registered LGA, what the report says about the location, why it was held, its photos and a map link for its pin. Publish it, or reject it with a reason the reporter will see. Any published issue can be hidden the same way, for example reports filed before these checks existed.
- **Agencies:** onboard a public body, then tick the LGAs it covers (a whole state at once, individual LGAs, or all of Nigeria) and, optionally, the categories it handles. Its staff see only issues inside that coverage, plus any issue assigned to the agency.
- **Staff accounts:** adding a staff member creates their sign-in and shows a one-time link. Send it to them directly; it lets them set a password, then they sign in at `/government`. The link is not stored or emailed by Grassruts. Create a new one from the agency page if it expires.
- **Residents, categories, activity log:** browse accounts, edit category names and the authority shown as usually responsible, and review admin changes.

## Signup and email verification

- Keep email confirmations enabled and anonymous sign-ins disabled in Supabase Auth. A read-only settings check on 2026-10-08 confirmed these settings on the configured project.
- Set the production Site URL to `https://grassrut.com` and allow the app's callback URLs: `https://grassrut.com/api/auth/confirm` and `https://grassrut.com/api/auth/confirm?next=/reset-password`. Use the corresponding localhost URLs only for development. `NEXT_PUBLIC_APP_URL` must match the intended environment.
- The confirmation handler supports both Supabase PKCE `code` callbacks and email-template `token_hash` links. For custom templates, signup links should use `/api/auth/confirm?token_hash={{ .TokenHash }}&type=email`, and recovery links should use `/api/auth/confirm?token_hash={{ .TokenHash }}&type=recovery` on the app's configured origin. Default PKCE links need to be opened in the browser that started the request.
- Verify actual delivery using a test inbox: sign up, confirm the email, complete a profile, sign out/in, then request a password reset. Automated tests stub Auth responses; they do not verify SMTP delivery or production email templates.
- Configure password strength at Supabase Auth as well as in the app. Direct calls to the public Supabase Auth API bypass the app's password validation, disposable-email filtering and custom rate limits; Supabase's own protections must cover that route. Review [Supabase password security](https://supabase.com/docs/guides/auth/password-security) and [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits).
- CAPTCHA is not integrated into these forms. Adding it requires a site widget and passing its token to Supabase on signup, login and recovery, then enabling the provider in Supabase. Enabling CAPTCHA alone will break these flows. See [Supabase CAPTCHA setup](https://supabase.com/docs/guides/auth/auth-captcha).

The seed script reads credentials from the environment and only writes when called with `--apply`. Without that flag it prints the selected project host and exits. Load your development environment explicitly, for example `node --env-file=.env.local scripts/seed-locations.mjs`, and verify the target before adding `--apply`.

## What changed in this release

**Design.** The interface was redesigned to look and read like a public service rather than a marketing site. It uses IBM Plex Sans and IBM Plex Mono, neutral greys with a single brand green (`#0a6b3d`), and one fixed set of colours for issue status. Public, sign-in, resident, agency and admin pages share the same layouts, tables, forms and status badges. Keyboard focus is now shown with a green ring around inputs, selects and text areas and a green outline on links and buttons, replacing the earlier yellow outline. The earlier interface work is kept: public explore and detail pages with title search, category/state/status filters and pagination; dashboard totals scoped to a resident's area or a diaspora user's watchlist; a five-step reporting form with optional compressed photos and an encrypted draft; and a clear distinction between a reported issue, high community support, an authority response and community verification. Statistics still come from the database.

**Map and motion.** The home page now shows a map of Nigeria with up to 400 recent public reports. A report with coordinates inside Nigeria is placed at that point. Any other report is placed near its state capital. Every visitor first sees a flat map drawn by the server. On capable phones and computers, a three.js version loads after the page has finished and fades in over it. Pins are coloured by status and high-priority reports pulse. Hovering a pin shows the report and clicking opens it. The 3D map pauses when off-screen. GSAP adds short entrance animations, counting figures and filling progress bars; it also loads only after the page has finished. Visitors whose device asks for reduced motion get static pages, and no content waits on an animation to become visible.

**Speed on slow connections.** The site is built so that a phone on 2G or 3G downloads as little as possible:

- **Data saver mode.** It switches on by itself when the browser reports data saver or a 2G/3G-class connection (Chrome on Android reports this; Safari and Firefox do not, so they get the full page). Visitors can also switch it on or off from the footer, and the choice is remembered on that device. In data saver mode there is no 3D map, no animation library, no live report counter and no link prefetching, and system fonts replace IBM Plex.
- **Cached public pages.** The home page is the same for everyone, so it is built once and served from Vercel's network, refreshing at most once a minute. About, contact, policies and the sign-in pages are fully static. Explore results are cached on the server for a minute and the list of states for a day. Issue pages still load per visitor because they show the visitor's own vote, report and watchlist, but their database lookups now run together instead of one after another.
- **Less code up front.** The Supabase library is no longer loaded on public pages for signed-out visitors. The header's Sign in/Dashboard link is chosen in the browser from the session cookie, so public pages no longer read cookies on the server. The request proxy skips the cached public pages entirely.

Measured on a simulated budget Android phone against a local production build, the home page on 2G went from 527 KB (usable after about 12 seconds) to 192 KB (complete in about 7 seconds). On 3G it is complete in about 2 seconds. On faster connections the full 3D experience is ready about 2 seconds sooner than before. Real-world times also depend on the distance to the server: set the Vercel Function Region (Project Settings → Functions) to the region of the Supabase project (Supabase → Project Settings → General), so each database call stays short.

**Agency coverage.** Every government body is now an agency. When you onboard an agency in the admin console, you tick the states and LGAs it covers, either a whole state at once, individual LGAs, or "All of Nigeria". You can also tick the issue categories it handles (all categories by default). Agency staff see only issues inside that coverage, plus any issue an administrator assigns to the agency directly. An agency that covers all of Nigeria and all categories sees every issue. Deactivating an agency or a staff account removes their access. Both the application and the database check coverage, so an agency response outside its coverage is refused, including through the API-key route. Staff still sign in at `/government`. After setting a password through their one-time link, they land on the agency dashboard. It groups issues into Needs a response, In progress, Below threshold and Resolved, summarises the agency's coverage, and shows 25 issues per page. Before migration 013 is applied, the portal keeps the previous single-LGA/state scope.

**Admin console.** `/admin` is new. It gives the `ADMIN_EMAIL` account one place to see and manage everything: an overview of open work, issues needing moderation, escalated issues that no agency can see, and recent agency responses; a searchable, filterable issue list where any issue can have its status changed, be assigned to an agency, be edited, have flagged support reviewed, or be deleted; agency onboarding with the coverage checklist and staff accounts; residents; categories; and an activity log of every admin change. See [Admin console and agency onboarding](#admin-console-and-agency-onboarding).

**Reports stay in the reporter's area.** A resident can only report issues in the LGA on their account. The database already filed every report under that LGA, but the community and address fields were free text, so a Gwagwalada account could file a report saying "Ibadan". Three checks now run before a report is saved:

1. **Place names.** The community and address are compared with a list of well-known Nigerian cities, towns and districts, and with state names. A place that is only in another state ("Ibadan" from an FCT account) is refused with an explanation. A place in the same state but a different LGA ("Kubwa" from a Gwagwalada account) is held for review. Street and landmark names such as "Ibadan Street" or "Lagos-Ibadan Expressway" are ignored, and unfamiliar names are never a problem on their own. A map pin more than 400 km from the reporter's state capital (further than any part of any state) is refused; one outside Nigeria is held.
2. **AI review.** Claude Haiku 5.5 now sees the reporter's registered LGA and state alongside the title, description, community, address and map pin. It approves, refuses (a personal matter, or a place it recognises as being elsewhere), or holds the report when it is unsure. Its answer must match a fixed format. If it cannot be reached, nothing is published and the reporter is asked to try again.
3. **Review queue.** A held report is saved but hidden: only its reporter can see it, with the reason, until an admin publishes or rejects it from the admin console. The reporter is notified either way.

These checks raise the bar; they cannot prove where someone lives. The LGA on an account is still chosen by the resident at signup.

**Database and tests.** Migration `013_agency_coverage_and_admin.sql` adds the agency tables, issue assignment, the coverage rule and the admin activity log, and moves existing government accounts into agencies without changing what they can see. It has not been applied to any database as part of this change. New tests run the migration in the isolated database and cover coverage, assignment, inactive agencies, the API-key route, row-level security and the onboarding form. Further tests check the data saver detection and the session-cookie check that runs before first paint. Migration `014_report_review_queue.sql` adds the review queue; it has not been applied to any database either. New tests cover the place-name and map-pin checks (including report GR-03AE98), how the location check and the AI answer combine (with the AI replaced by a stub, so no API calls are made), and, in the isolated database, that held issues and their photos stay hidden and cannot be backed, updated or covered until published. The full suite passes (42 tests).

## Security boundaries

**Previously exposed credential:** a hard-coded Supabase service-role key was found in the tracked location seed script and removed from the working tree. Treat that old key as exposed. Replace it everywhere it is used and revoke/disable the old key in Supabase. Creating a replacement alone does not invalidate the exposed key, and deleting it from source does not remove it from existing Git history.

**2026-10-09 verification: unresolved.** The historical service-role credential still returned HTTP 200 for a read-only request for zero rows from the protected profiles table. The public key was denied the equivalent request. This confirms the exposed credential is still accepted; it does not establish whether anyone else has used it. The local server key is a new `sb_secret_` key. The checked production browser bundles already use a publishable key; `.env.local` was updated to that same public key after validating it against the configured project. Production backend settings and other integrations still need to be checked before deactivation.

To retire the exposed credential without breaking clients:

1. In Supabase **Settings → API Keys**, obtain a publishable key (`sb_publishable_...`). Put it in the existing `NEXT_PUBLIC_SUPABASE_ANON_KEY` variable in both `.env.local` and Vercel. The variable name can stay unchanged.
2. Confirm every backend uses the replacement `sb_secret_...` key in `SUPABASE_SERVICE_ROLE_KEY`, including Vercel and any scripts or integrations.
3. Redeploy so browser assets contain the publishable key, restart local development, and verify access.
4. Deactivate the legacy `anon`/`service_role` keys in Supabase **Settings → API Keys**, then verify the old credential is rejected. Review Auth/API logs for unexpected activity. Replacing keys in environment variables or applying migration 012 does not retire the exposed key.

See [Supabase's compromised-key procedure](https://supabase.com/docs/guides/getting-started/api-keys) and [migration guide](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys). No production environment variables or Supabase settings were changed during this review.

- Profiles and individual reporting/voting records are restricted to their owners. Public views expose evidence and aggregate vote counts.
- Trusted issue writes use server-only, transactional database functions. Browser clients cannot bypass moderation by inserting an issue directly.
- Held and rejected issues are visible only to the resident who filed them and to the admin console. Row-level security hides them from visitors, other residents and agency staff, and every server route that reads issues with the service-role key also leaves them out. The database refuses to let anyone back, respond to or cover them, and residents cannot change an issue's moderation state.
- Agency reads and updates are limited to the agency's coverage (its LGAs and categories, plus issues assigned to it), for both staff accounts and API keys; status changes retain an audit entry. Agency tables are read-only to signed-in users, and only server code using the service-role key can change coverage. Admin console actions re-check the admin account on every request and are recorded in the activity log.
- Idempotency keys belong to a submitting account. Report totals are derived from actual report rows.
- Rate limits are shared through Postgres in production and fail closed if unavailable. Local development permits an in-memory fallback. Client-IP attribution currently supports Vercel's trusted header; other hosts share a conservative fallback bucket and need an appropriate trusted-proxy integration before deployment.
- The service worker never caches authenticated HTML, React navigation payloads, API responses, or evidence. Existing private caches are removed on activation.
- Drafts/outbox entries use a random per-account key held in the current browser tab. Signing out clears device data. Closing the tab removes its key, so unsent drafts cannot be recovered in a new session. Keep the tab open until a queued report is submitted.

These controls require both the database migration and the matching application deployment. An application rollback alone does not undo the database permission changes.

## Validation

```sh
npm run lint
npm test
npm run build
npm audit --omit=dev
```

Tests run against an isolated PGlite database and route handlers with stubbed external services, with no production credentials or writes. They cover signup confirmation and recovery callbacks, session cookie preservation, duplicate-email responses, rejected tokens/redirects, missing admin configuration, private profiles, profile creation and privilege escalation, read-only reference data, immutable trusted fields, reporter-only voting, atomic/idempotent submission, rate limiting, upload ownership, jurisdiction boundaries, agency coverage and assignment, the agency onboarding form, report location checks and the review queue, per-account draft encryption, and private-page cache exclusion. PostGIS is omitted from this test database; actual Supabase auth/storage integration still needs a development-project test.

On 2026-12-18, `npm audit --omit=dev` reported four advisories in packages that were already installed: one critical in `next` 16.4.0 (affected range 16.0.0–16.4.4), one high in `zod` (below 4.6.6), one high in `ws` (via Supabase Realtime) and one moderate in `semver` (via `sharp`). They were fixed by upgrading to `next` 16.4.6 and `zod` 4.6.7 and by `npm audit fix` for `ws` and `semver`. `npm audit` now reports no known vulnerabilities, including development dependencies. No forced upgrades or downgrades were applied.

For this release, lint, type checking, the test suite and a production build pass. Public routes and protected-page redirects were checked over HTTP, and the landing page was checked visually on desktop and mobile, with and without WebGL. The admin forms were checked visually with sample data only. Signed-in end-to-end checks of the admin console, the agency dashboard and the review queue still need a configured development database with migrations 013 and 014 applied. The AI moderator's answers on real reports have not been sampled yet: no live Claude API calls were made while building the location checks.
