import test from 'node:test'
import assert from 'node:assert/strict'
import {
  checkReportLocation,
  distanceKm,
  findPlaces,
  MAX_KM_FROM_CAPITAL,
} from '../lib/places'
import { STATE_CAPITALS } from '../lib/nigeria-geo'

const GWAGWALADA = { lga: 'Gwagwalada', state: 'FCT' }
const AMAC = { lga: 'Municipal Area Council', state: 'FCT' }
const IKEJA = { lga: 'Ikeja', state: 'Lagos' }

test('a town in another state rejects the report (GR-03AE98)', () => {
  const result = checkReportLocation(
    { community: 'ibadan', address: 'morayo hotel' },
    GWAGWALADA,
  )
  assert.equal(result.status, 'reject')
  assert.match(
    result.status === 'reject' ? result.reason : '',
    /“Ibadan” is in Oyo State, but your account is registered in Gwagwalada, FCT/,
  )
})

test('street, road and landmark names are not treated as locations', () => {
  for (const address of [
    'Ibadan Street, Area 3',
    'No 4 Lagos St',
    'Lagos-Ibadan Expressway',
    'Along Abuja to Keffi road',
    'Opposite Kano motor park',
    'Behind Benin-Ore road junction',
    'Imo River bridge',
  ]) {
    assert.deepEqual(
      checkReportLocation({ address }, AMAC),
      { status: 'ok' },
      address,
    )
  }
})

test('places inside the reporter’s area pass, including shared names', () => {
  assert.deepEqual(checkReportLocation({ community: 'Garki Area 11' }, AMAC), { status: 'ok' })
  assert.deepEqual(checkReportLocation({ community: 'Wuse 2, Abuja' }, AMAC), { status: 'ok' })
  assert.deepEqual(checkReportLocation({ community: 'Zuba' }, GWAGWALADA), { status: 'ok' })
  assert.deepEqual(checkReportLocation({ address: 'Allen Avenue, Ikeja' }, IKEJA), { status: 'ok' })
  // Surulere is an LGA in both Lagos and Oyo.
  assert.deepEqual(
    checkReportLocation({ community: 'Surulere' }, { lga: 'Surulere', state: 'Oyo' }),
    { status: 'ok' },
  )
  // Unknown names and numbers are never a problem on their own.
  assert.deepEqual(checkReportLocation({ community: '34', address: 'ikeja' }, IKEJA), { status: 'ok' })
  assert.deepEqual(checkReportLocation({ community: 'Tunga Maje' }, GWAGWALADA), { status: 'ok' })
  assert.deepEqual(checkReportLocation({}, GWAGWALADA), { status: 'ok' })
})

test('a different LGA in the same state is held for review', () => {
  const kubwa = checkReportLocation({ community: 'Kubwa' }, GWAGWALADA)
  assert.equal(kubwa.status, 'review')
  assert.match(kubwa.status === 'review' ? kubwa.reason : '', /“Kubwa” is in Bwari, not Gwagwalada/)
  assert.equal(checkReportLocation({ address: 'Lekki Phase 1' }, IKEJA).status, 'review')
})

test('naming the reporter’s own area alongside another state holds instead of rejecting', () => {
  const result = checkReportLocation(
    { community: 'Ibadan quarters', address: 'Gwagwalada market' },
    GWAGWALADA,
  )
  assert.equal(result.status, 'review')
  // A shared name that exists in the reporter's state is not a conflict.
  assert.equal(
    checkReportLocation({ community: 'Garki' }, { lga: 'Dutse', state: 'Jigawa' }).status,
    'review',
  )
  const lagosGarki = checkReportLocation({ community: 'Garki' }, IKEJA)
  assert.equal(lagosGarki.status, 'reject')
  assert.match(
    lagosGarki.status === 'reject' ? lagosGarki.reason : '',
    /Places called “Garki” are in the FCT and Jigawa State/,
  )
})

test('the longest place name wins', () => {
  assert.deepEqual(
    findPlaces('Katsina-Ala').map((p) => p.name),
    ['katsina ala'],
  )
  assert.deepEqual(
    findPlaces('Port Harcourt').map((p) => p.name),
    ['port harcourt'],
  )
})

test('map pins far outside the state are rejected, outside Nigeria held', () => {
  const ibadan = { lat: 7.3775, lng: 3.947 }
  const far = checkReportLocation(ibadan, GWAGWALADA)
  assert.equal(far.status, 'reject')
  assert.match(far.status === 'reject' ? far.reason : '', /remove the pin/)
  // A pin in the reporter's own state passes.
  assert.deepEqual(checkReportLocation({ lat: 8.94, lng: 7.08 }, GWAGWALADA), { status: 'ok' })
  // Accra, Ghana.
  assert.equal(checkReportLocation({ lat: 5.6, lng: -0.19 }, GWAGWALADA).status, 'review')
})

test('the pin distance limit is larger than any state', () => {
  // Far corners of the largest states, from their capitals.
  const corners: [string, [number, number]][] = [
    ['Niger', [3.6, 10.4]],
    ['Taraba', [11.0, 6.45]],
    ['Borno', [13.0, 13.6]],
    ['Yobe', [10.05, 13.13]],
    ['Kebbi', [4.6, 10.5]],
  ]
  for (const [state, corner] of corners) {
    assert.ok(
      distanceKm(corner, STATE_CAPITALS[state].at) < MAX_KM_FROM_CAPITAL - 50,
      state,
    )
  }
})
