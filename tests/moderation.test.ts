import test from 'node:test'
import assert from 'node:assert/strict'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import {
  AiVerdictSchema,
  combineDecisions,
  moderateIssue,
  UNAVAILABLE,
  type AiVerdict,
  type Classifier,
  type ReportForModeration,
} from '../lib/moderation'

const GWAGWALADA = { lga: 'Gwagwalada', state: 'FCT' }
const report = (over: Partial<ReportForModeration> = {}): ReportForModeration => ({
  title: 'Deep pothole on the market road',
  description: 'A deep pothole outside the market has damaged several cars this month.',
  categoryName: 'Roads',
  ...over,
})
const answer = (verdict: AiVerdict): Classifier => async () => verdict
const mustNotCall: Classifier = async () => {
  throw new Error('The AI should not be called for this report')
}

test('a report naming a town in another state is rejected without an AI call', async () => {
  const result = await moderateIssue(
    report({ title: 'bad pot hole', community: 'ibadan', address: 'morayo hotel' }),
    GWAGWALADA,
    mustNotCall,
  )
  assert.equal(result.decision, 'reject')
  assert.match(result.decision === 'reject' ? result.reason : '', /Oyo State/)
})

test('personal requests are rejected without an AI call', async () => {
  const result = await moderateIssue(
    report({ description: 'Please send money, I am broke and need cash for rent.' }),
    GWAGWALADA,
    mustNotCall,
  )
  assert.equal(result.decision, 'reject')
})

test('the AI sees the reporter’s area and the location fields', async () => {
  let seen: Parameters<Classifier> | null = null
  const result = await moderateIssue(
    report({ community: 'Tunga Maje', lat: 8.94, lng: 7.08 }),
    GWAGWALADA,
    async (...args) => {
      seen = args
      return { decision: 'approve', reason: '' }
    },
  )
  assert.deepEqual(result, { decision: 'approve' })
  assert.deepEqual(seen![1], GWAGWALADA)
  assert.equal(seen![0].community, 'Tunga Maje')
})

test('an AI rejection wins; any doubt holds the report', async () => {
  assert.deepEqual(
    await moderateIssue(
      report(),
      GWAGWALADA,
      answer({ decision: 'reject', reason: 'Lekki is in Lagos State.' }),
    ),
    { decision: 'reject', reason: 'Lekki is in Lagos State.' },
  )
  assert.deepEqual(
    await moderateIssue(
      report(),
      GWAGWALADA,
      answer({ decision: 'review', reason: '' }),
    ),
    { decision: 'review', reason: 'A moderator will check this report before it is published.' },
  )
  // A different LGA in the same state holds even when the AI approves.
  const held = await moderateIssue(
    report({ community: 'Kubwa' }),
    GWAGWALADA,
    answer({ decision: 'approve', reason: '' }),
  )
  assert.equal(held.decision, 'review')
  assert.match(held.decision === 'review' ? held.reason : '', /Kubwa/)
})

test('moderation fails closed when the AI cannot answer', async () => {
  assert.deepEqual(
    await moderateIssue(report(), GWAGWALADA, async () => {
      throw new Error('timeout')
    }),
    { decision: 'unavailable', reason: UNAVAILABLE },
  )
  const saved = process.env.ANTHROPIC_API_KEY
  delete process.env.ANTHROPIC_API_KEY
  try {
    assert.deepEqual(await moderateIssue(report(), GWAGWALADA), {
      decision: 'unavailable',
      reason: UNAVAILABLE,
    })
  } finally {
    if (saved !== undefined) process.env.ANTHROPIC_API_KEY = saved
  }
})

test('decisions combine with location rejections first', () => {
  const approve: AiVerdict = { decision: 'approve', reason: '' }
  assert.deepEqual(combineDecisions({ status: 'ok' }, approve), { decision: 'approve' })
  assert.equal(
    combineDecisions({ status: 'reject', reason: 'x' }, approve).decision,
    'reject',
  )
  assert.equal(
    combineDecisions({ status: 'review', reason: 'x' }, { decision: 'reject', reason: 'y' })
      .decision,
    'reject',
  )
  // Very long model reasons are clipped before they reach the reporter.
  const long = combineDecisions({ status: 'ok' }, { decision: 'reject', reason: 'a'.repeat(900) })
  assert.equal(long.decision === 'reject' ? long.reason.length : 0, 500)
})

test('the verdict schema converts to a structured-output format', () => {
  const format = zodOutputFormat(AiVerdictSchema)
  assert.equal(format.type, 'json_schema')
  assert.equal(AiVerdictSchema.safeParse({ decision: 'maybe', reason: '' }).success, false)
})
