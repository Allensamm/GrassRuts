import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { HEAD_SCRIPT } from '../lib/head-script'
import { hasSessionCookie } from '../lib/session-cookie'

test('session cookie detection matches Supabase session cookies only', () => {
  assert.equal(hasSessionCookie('sb-abcd1234-auth-token=base64-xyz'), true)
  assert.equal(hasSessionCookie('theme=dark; sb-abcd1234-auth-token.0=a'), true)
  assert.equal(hasSessionCookie('x=1;sb-abcd1234-auth-token.12=a'), true)
  assert.equal(hasSessionCookie(''), false)
  assert.equal(hasSessionCookie('theme=dark'), false)
  // The PKCE verifier exists before sign-in completes; it is not a session.
  assert.equal(hasSessionCookie('sb-abcd1234-auth-token-code-verifier=v'), false)
  assert.equal(hasSessionCookie('xsb-abcd1234-auth-token=a'), false)
  assert.equal(hasSessionCookie('note=sb-abcd1234-auth-token=a'), false)
})

interface Browser {
  reducedMotion?: boolean
  saved?: string | null
  storageThrows?: boolean
  connection?: { effectiveType?: string; saveData?: boolean }
  cookie?: string
}

/** Runs the inline head script against a stub browser and returns <html>'s dataset. */
function runHeadScript(browser: Browser) {
  const dataset: Record<string, string> = {}
  vm.runInNewContext(HEAD_SCRIPT, {
    document: { documentElement: { dataset }, cookie: browser.cookie ?? '' },
    matchMedia: () => ({ matches: !!browser.reducedMotion }),
    localStorage: {
      getItem: () => {
        if (browser.storageThrows) throw new Error('blocked')
        return browser.saved ?? null
      },
    },
    navigator: { connection: browser.connection },
  })
  return dataset
}

test('head script marks slow connections and data saver for the light page', () => {
  assert.deepEqual(runHeadScript({ connection: { effectiveType: '4g' } }), {
    motion: 'ok',
  })
  for (const effectiveType of ['slow-2g', '2g', '3g'])
    assert.equal(runHeadScript({ connection: { effectiveType } }).lite, '1')
  assert.equal(
    runHeadScript({ connection: { effectiveType: '4g', saveData: true } }).lite,
    '1',
  )
  // Browsers without the Network Information API (Safari, Firefox) get the full page.
  assert.equal(runHeadScript({}).lite, undefined)
  assert.equal(runHeadScript({ reducedMotion: true }).motion, 'reduce')
})

test('the visitor’s data saver choice overrides the automatic one', () => {
  assert.equal(
    runHeadScript({ saved: 'on', connection: { effectiveType: '4g' } }).lite,
    '1',
  )
  assert.equal(
    runHeadScript({ saved: 'off', connection: { effectiveType: '2g' } }).lite,
    undefined,
  )
  // Blocked storage falls back to the default full page instead of failing.
  assert.deepEqual(
    runHeadScript({ storageThrows: true, connection: { effectiveType: '2g' } }),
    { motion: 'ok' },
  )
})

test('head script flags a likely session for the header link', () => {
  assert.equal(runHeadScript({ cookie: 'sb-ref-auth-token=a' }).auth, '1')
  assert.equal(
    runHeadScript({ cookie: 'sb-ref-auth-token-code-verifier=a' }).auth,
    undefined,
  )
})
