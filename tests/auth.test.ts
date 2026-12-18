import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { compileFunction } from 'node:vm'
import ts from 'typescript'
import { NextRequest, NextResponse } from 'next/server'
import { isDisposableEmail } from '../lib/disposable-emails'
import { isAdminUser } from '../lib/admin-access'

const APP = 'https://grassruts.example'
const require = createRequire(import.meta.url)
type Handler = (request: NextRequest) => Promise<NextResponse>

// Execute the real route handlers, replacing only their external services.
// Unknown imports fail rather than accidentally contacting a real database.
async function loadRoute(path: string, dependencies: Record<string, unknown>) {
  const source = await readFile(path, 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText
  const routeModule = { exports: {} as Record<string, Handler> }
  compileFunction(compiled, ['require', 'module', 'exports', 'process'], {
    filename: path,
  })(
    (name: string) => {
      if (name in dependencies) return dependencies[name]
      if (['next/server', 'zod'].includes(name)) return require(name)
      throw new Error(`Unmocked dependency: ${name}`)
    },
    routeModule,
    routeModule.exports,
    { env: { NEXT_PUBLIC_APP_URL: APP } },
  )
  return routeModule.exports
}

async function confirmation(
  options: { profile?: boolean; invalid?: boolean; throws?: boolean } = {},
) {
  const calls: string[] = []
  const route = await loadRoute('app/api/auth/confirm/route.ts', {
    '@supabase/ssr': {
      createServerClient: (
        _url: unknown,
        _key: unknown,
        config: {
          cookies: { setAll: (cookies: unknown[]) => void }
        },
      ) => {
        const verify = async (method: string) => {
          calls.push(method)
          if (options.throws) throw new Error('Network unavailable')
          if (options.invalid)
            return {
              data: { user: null, session: null },
              error: { message: 'Invalid token' },
            }
          config.cookies.setAll([
            {
              name: 'test-session',
              value: 'session-value',
              options: {
                path: '/',
                sameSite: 'lax',
                secure: true,
                maxAge: 3600,
              },
            },
            {
              name: 'test-code-verifier',
              value: '',
              options: { path: '/', maxAge: 0 },
            },
          ])
          return {
            data: {
              user: { id: 'resident-a' },
              session: { access_token: 'test-token' },
            },
            error: null,
          }
        }
        return {
          auth: {
            exchangeCodeForSession: () => verify('code'),
            verifyOtp: () => verify('otp'),
          },
          from: () => ({
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: options.profile ? { id: 'resident-a' } : null,
                }),
              }),
            }),
          }),
        }
      },
    },
  })
  return {
    get: (query: string) =>
      route.GET(new NextRequest(`${APP}/api/auth/confirm?${query}`)),
    calls,
  }
}

test('signup confirmation accepts PKCE and OTP links and preserves session cookies', async () => {
  for (const query of ['code=valid-code', 'token_hash=valid-hash&type=email']) {
    const fixture = await confirmation()
    const response = await fixture.get(query)
    assert.equal(response.headers.get('location'), `${APP}/signup/profile`)
    assert.equal(fixture.calls.length, 1)
    const cookie = response.cookies.get('test-session')
    assert.equal(cookie?.sameSite, 'lax')
    assert.equal(cookie?.secure, true)
    assert.equal(cookie?.maxAge, 3600)
    assert.equal(response.cookies.get('test-code-verifier')?.maxAge, 0)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer')
  }
})

test('confirmed existing residents go to their dashboard; external redirects are ignored', async () => {
  const fixture = await confirmation({ profile: true })
  for (const next of [
    'https://attacker.example',
    '//attacker.example',
    '/admin',
  ]) {
    const response = await fixture.get(
      `code=valid-code&next=${encodeURIComponent(next)}`,
    )
    assert.equal(response.headers.get('location'), `${APP}/dashboard`)
  }
})

test('password recovery reaches the reset form only after token verification', async () => {
  for (const query of [
    'code=valid-code&next=/reset-password',
    'token_hash=valid-hash&type=recovery',
  ]) {
    const valid = await confirmation()
    assert.equal(
      (await valid.get(query)).headers.get('location'),
      `${APP}/reset-password`,
    )
    const invalid = await confirmation({ invalid: true })
    const rejected = await invalid.get(query)
    assert.equal(
      rejected.headers.get('location'),
      `${APP}/login?error=confirmation_failed`,
    )
    assert.equal(rejected.cookies.get('test-session'), undefined)
  }
})

test('missing, unsupported, expired and failed confirmation links fail closed', async () => {
  const unsupported = await confirmation()
  for (const query of [
    '',
    'token_hash=hash&type=sms',
    'token_hash=hash&type=made-up',
    'next=/dashboard',
  ]) {
    const response = await unsupported.get(query)
    assert.equal(
      response.headers.get('location'),
      `${APP}/login?error=confirmation_failed`,
    )
  }
  assert.equal(unsupported.calls.length, 0)
  for (const options of [{ invalid: true }, { throws: true }]) {
    const fixture = await confirmation(options)
    const response = await fixture.get('code=expired-code')
    assert.equal(
      response.headers.get('location'),
      `${APP}/login?error=confirmation_failed`,
    )
    assert.equal(response.cookies.getAll().length, 0)
  }
})

async function signup(
  options: {
    limited?: boolean
    session?: boolean
    profile?: boolean
    error?: unknown
  } = {},
) {
  const calls: Array<{ email: string; password: string }> = []
  const route = await loadRoute('app/api/auth/signup/route.ts', {
    '@/lib/rate-limit': {
      getClientIp: () => 'test-ip',
      rateLimit: async () => ({
        success: !options.limited,
        resetAt: Date.now() + 60000,
      }),
    },
    '@/lib/disposable-emails': { isDisposableEmail },
    '@/lib/supabase/server': {
      createClient: async () => ({
        auth: {
          signUp: async (input: { email: string; password: string }) => {
            calls.push(input)
            return {
              data: {
                user: options.session ? { id: 'resident-a' } : null,
                session: options.session ? {} : null,
              },
              error: options.error ?? null,
            }
          },
        },
        from: () => {
          assert.equal(
            options.session,
            true,
            'Never query private profiles before confirmation',
          )
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: options.profile ? { id: 'resident-a' } : null,
                }),
              }),
            }),
          }
        },
      }),
    },
  })
  return {
    post: (body: unknown) =>
      route.POST(
        new NextRequest(`${APP}/api/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }),
      ),
    calls,
  }
}

const validSignup = {
  email: ' Resident@Example.com ',
  password: 'StrongTest123',
}

test('signup normalizes email and exposes no account details before confirmation', async () => {
  const fixture = await signup()
  const response = await fixture.post(validSignup)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    success: true,
    needsEmailConfirmation: true,
  })
  assert.equal(fixture.calls[0].email, 'resident@example.com')
})

test('duplicate emails have the same response as a pending new signup', async () => {
  const fresh = await signup()
  const expected = await (await fresh.post(validSignup)).json()
  for (const code of ['user_already_exists', 'email_exists']) {
    const duplicate = await signup({
      error: { code, message: 'Account already exists' },
    })
    const response = await duplicate.post(validSignup)
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), expected)
  }
})

test('invalid emails and weak passwords are rejected before contacting Supabase', async () => {
  const fixture = await signup()
  for (const password of [
    'short',
    'alllowercase123',
    'ALLUPPERCASE123',
    'NoNumbersHere',
    'x'.repeat(129),
  ]) {
    assert.equal((await fixture.post({ ...validSignup, password })).status, 400)
  }
  assert.equal(
    (await fixture.post({ ...validSignup, email: 'not-an-email' })).status,
    400,
  )
  assert.equal(
    (await fixture.post({ ...validSignup, email: 'test@mailinator.com' }))
      .status,
    400,
  )
  assert.equal(fixture.calls.length, 0)
})

test('rate-limited signup never creates an account; provider failures reveal no internal errors', async () => {
  const limited = await signup({ limited: true })
  const response = await limited.post(validSignup)
  assert.equal(response.status, 429)
  assert.ok(Number(response.headers.get('retry-after')) > 0)
  assert.equal(limited.calls.length, 0)
  const failed = await signup({
    error: { message: 'Sensitive database error detail' },
  })
  assert.doesNotMatch(
    await (await failed.post(validSignup)).text(),
    /Sensitive database/,
  )
})

test('signup with an immediate session sends the user to the appropriate next step', async () => {
  for (const profile of [false, true]) {
    const fixture = await signup({ session: true, profile })
    const response = await fixture.post(validSignup)
    assert.deepEqual(await response.json(), {
      success: true,
      needsEmailConfirmation: false,
      needsProfile: !profile,
    })
  }
})

test('admin access requires a configured address and a verified email, including when configuration is missing', () => {
  const verified = {
    email: 'admin@example.com',
    email_confirmed_at: '2026-01-01T00:00:00Z',
  }
  assert.equal(isAdminUser(verified, verified.email), true)
  assert.equal(isAdminUser(verified, undefined), false)
  assert.equal(isAdminUser(verified, ''), false)
  assert.equal(
    isAdminUser({ email: undefined, email_confirmed_at: undefined }, undefined),
    false,
  )
  assert.equal(
    isAdminUser({ ...verified, email_confirmed_at: undefined }, verified.email),
    false,
  )
  assert.equal(
    isAdminUser({ ...verified, email: 'resident@example.com' }, verified.email),
    false,
  )
  assert.equal(isAdminUser(null, verified.email), false)
})

test('forged cookies do not unlock protected pages and stale cookie deletions survive redirects', async () => {
  const route = await loadRoute('proxy.ts', {
    '@supabase/ssr': {
      createServerClient: (
        _url: unknown,
        _key: unknown,
        config: {
          cookies: { setAll: (cookies: unknown[]) => void }
        },
      ) => ({
        auth: {
          getUser: async () => {
            config.cookies.setAll([
              {
                name: 'forged-session',
                value: '',
                options: { maxAge: 0, path: '/', sameSite: 'lax' },
              },
            ])
            return { data: { user: null }, error: { message: 'Invalid JWT' } }
          },
        },
      }),
    },
  })
  for (const path of ['/dashboard', '/profile', '/signup/profile']) {
    const response = await route.proxy(
      new NextRequest(`${APP}${path}`, {
        headers: { cookie: 'forged-session=attacker-controlled' },
      }),
    )
    assert.equal(response.headers.get('location'), `${APP}/login`)
    assert.equal(response.cookies.get('forged-session')?.maxAge, 0)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
  }
})

test('cross-site auth requests are blocked before Supabase, including requests with no Origin', async () => {
  const route = await loadRoute('proxy.ts', {
    '@supabase/ssr': {
      createServerClient: () => {
        throw new Error('Must reject before auth')
      },
    },
  })
  const attackHeaders: Record<string, string>[] = [
    { host: 'grassruts.example', origin: 'https://attacker.example' },
    { host: 'grassruts.example', 'sec-fetch-site': 'cross-site' },
  ]
  for (const headers of attackHeaders) {
    const response = await route.proxy(
      new NextRequest(`${APP}/api/auth/signup`, {
        method: 'POST',
        headers: new Headers(headers),
      }),
    )
    assert.equal(response.status, 403)
  }
})
