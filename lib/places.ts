/**
 * Location checks for new reports.
 *
 * A resident may only report issues in the local government area (LGA) on
 * their account. The community and address fields are free text, so this
 * module looks for well-known place names in them and compares each one with
 * the reporter's registered state and LGA. It also sanity-checks the optional
 * map pin.
 *
 * Only places that unambiguously belong to one state (or a known set of
 * states) are listed. Names that are also common words ("Delta", "Niger",
 * "Plateau") are listed only in the "<name> State" form. Unknown names are
 * never a problem here: the AI moderator and the review queue handle those.
 *
 * Kept free of `@/` imports so the test runner can load it directly.
 */
import { insideNigeria, STATE_CAPITALS } from './nigeria-geo'

/** The area on the reporter's account, using the database's names. */
export interface ReporterArea {
  /** LGA name, e.g. "Gwagwalada". */
  lga: string
  /** State name, e.g. "FCT" or "Oyo". */
  state: string
}

export interface ReportLocation {
  community?: string | null
  address?: string | null
  lat?: number | null
  lng?: number | null
}

export type LocationCheck =
  | { status: 'ok' }
  | { status: 'review'; reason: string }
  | { status: 'reject'; reason: string }

interface Candidate {
  state: string
  /** LGAs the place lies in. Omitted when it spans several or is unclear. */
  lgas?: string[]
}

// ── Gazetteer ──────────────────────────────────────────────────────────────

const AMAC = 'Municipal Area Council'
const IBADAN_LGAS = [
  'Ibadan North',
  'Ibadan North-East',
  'Ibadan North-West',
  'Ibadan South-East',
  'Ibadan South-West',
  'Akinyele',
  'Egbeda',
  'Lagelu',
  'Oluyole',
  'Ona Ara',
]

/** [names, candidates]: each name is matched as a whole phrase. */
const PLACES: [string[], Candidate[]][] = [
  // States. Bare names only where the name is not also a common word.
  [['Abia'], [{ state: 'Abia' }]],
  [['Adamawa'], [{ state: 'Adamawa' }]],
  [['Akwa Ibom'], [{ state: 'Akwa Ibom' }]],
  [['Anambra'], [{ state: 'Anambra' }]],
  [['Bauchi'], [{ state: 'Bauchi' }]],
  [['Bayelsa'], [{ state: 'Bayelsa' }]],
  [['Benue'], [{ state: 'Benue' }]],
  [['Borno'], [{ state: 'Borno' }]],
  [['Cross River', 'Cross River State'], [{ state: 'Cross River' }]],
  [['Delta State'], [{ state: 'Delta' }]],
  [['Ebonyi'], [{ state: 'Ebonyi' }]],
  [['Edo'], [{ state: 'Edo' }]],
  // Ekiti is also an LGA in Kwara.
  [['Ekiti'], [{ state: 'Ekiti' }, { state: 'Kwara', lgas: ['Ekiti'] }]],
  [['Ekiti State'], [{ state: 'Ekiti' }]],
  [['Enugu'], [{ state: 'Enugu' }]],
  [['Gombe'], [{ state: 'Gombe' }]],
  [['Imo'], [{ state: 'Imo' }]],
  [['Jigawa'], [{ state: 'Jigawa' }]],
  [['Kaduna'], [{ state: 'Kaduna' }]],
  [['Kano'], [{ state: 'Kano' }]],
  [['Katsina'], [{ state: 'Katsina' }]],
  [['Kebbi'], [{ state: 'Kebbi' }]],
  [['Kogi'], [{ state: 'Kogi' }]],
  [['Kwara'], [{ state: 'Kwara' }]],
  [['Lagos'], [{ state: 'Lagos' }]],
  // Nasarawa is also an LGA in Kano.
  [['Nasarawa', 'Nassarawa'], [{ state: 'Nasarawa' }, { state: 'Kano', lgas: ['Nasarawa'] }]],
  [['Nasarawa State'], [{ state: 'Nasarawa' }]],
  [['Niger State'], [{ state: 'Niger' }]],
  [['Ogun'], [{ state: 'Ogun' }]],
  [['Ondo'], [{ state: 'Ondo' }]],
  [['Osun'], [{ state: 'Osun' }]],
  [['Oyo'], [{ state: 'Oyo' }]],
  [['Plateau State'], [{ state: 'Plateau' }]],
  [['Rivers State'], [{ state: 'Rivers' }]],
  [['Sokoto'], [{ state: 'Sokoto' }]],
  [['Taraba'], [{ state: 'Taraba' }]],
  [['Yobe'], [{ state: 'Yobe' }]],
  [['Zamfara'], [{ state: 'Zamfara' }]],
  [['FCT', 'Abuja', 'Federal Capital Territory'], [{ state: 'FCT' }]],
  [['AMAC'], [{ state: 'FCT', lgas: [AMAC] }]],

  // FCT districts.
  [
    [
      'Wuse', 'Maitama', 'Asokoro', 'Gwarinpa', 'Gwarimpa', 'Lugbe', 'Jabi',
      'Utako', 'Nyanya', 'Lokogoma', 'Apo', 'Galadimawa', 'Kado', 'Katampe',
      'Mabushi', 'Durumi', 'Gudu', 'Wuye', 'Jikwoyi', 'Karmo', 'Kurudu',
      'Karshi', 'Life Camp', 'Lifecamp', 'Jahi',
    ],
    [{ state: 'FCT', lgas: [AMAC] }],
  ],
  // Garki is also an LGA in Jigawa; Karu also in Nasarawa; Dutse also in Jigawa.
  [['Garki'], [{ state: 'FCT', lgas: [AMAC] }, { state: 'Jigawa', lgas: ['Garki'] }]],
  [['Karu'], [{ state: 'FCT', lgas: [AMAC] }, { state: 'Nasarawa', lgas: ['Karu'] }]],
  [['Dutse'], [{ state: 'FCT', lgas: ['Bwari'] }, { state: 'Jigawa', lgas: ['Dutse'] }]],
  [['Kubwa', 'Bwari', 'Ushafa'], [{ state: 'FCT', lgas: ['Bwari'] }]],
  [['Gwagwalada', 'Zuba'], [{ state: 'FCT', lgas: ['Gwagwalada'] }]],
  [['Kuje'], [{ state: 'FCT', lgas: ['Kuje'] }]],
  [['Kwali'], [{ state: 'FCT', lgas: ['Kwali'] }]],
  [['Abaji'], [{ state: 'FCT', lgas: ['Abaji'] }]],

  // Lagos districts.
  [['Ikeja', 'Ojodu', 'Alausa'], [{ state: 'Lagos', lgas: ['Ikeja'] }]],
  [['Lekki'], [{ state: 'Lagos', lgas: ['Eti-Osa', 'Ibeju-Lekki'] }]],
  [['Ajah', 'Victoria Island', 'Ikoyi', 'Obalende', 'Oniru', 'Eti Osa'], [{ state: 'Lagos', lgas: ['Eti-Osa'] }]],
  [['Ibeju', 'Ibeju Lekki'], [{ state: 'Lagos', lgas: ['Ibeju-Lekki'] }]],
  [['Yaba', 'Ebute Metta', 'Ebute Meta'], [{ state: 'Lagos', lgas: ['Lagos Mainland'] }]],
  [['Festac', 'Amuwo Odofin'], [{ state: 'Lagos', lgas: ['Amuwo-Odofin'] }]],
  [['Ikorodu'], [{ state: 'Lagos', lgas: ['Ikorodu'] }]],
  [['Badagry'], [{ state: 'Lagos', lgas: ['Badagry'] }]],
  [['Epe'], [{ state: 'Lagos', lgas: ['Epe'] }]],
  [['Ikotun', 'Igando', 'Ipaja', 'Alimosho'], [{ state: 'Lagos', lgas: ['Alimosho'] }]],
  [['Gbagada', 'Ketu', 'Ojota', 'Ogudu', 'Kosofe'], [{ state: 'Lagos', lgas: ['Kosofe'] }]],
  [['Mushin'], [{ state: 'Lagos', lgas: ['Mushin'] }]],
  [['Oshodi', 'Isolo'], [{ state: 'Lagos', lgas: ['Oshodi-Isolo'] }]],
  [['Agege'], [{ state: 'Lagos', lgas: ['Agege'] }]],
  [['Apapa'], [{ state: 'Lagos', lgas: ['Apapa'] }]],
  [['Ajegunle'], [{ state: 'Lagos', lgas: ['Ajeromi-Ifelodun'] }]],
  [['Somolu', 'Shomolu', 'Bariga'], [{ state: 'Lagos', lgas: ['Shomolu'] }]],
  [['Lagos Island'], [{ state: 'Lagos', lgas: ['Lagos Island'] }]],
  // Surulere and Egbeda are LGAs in both Lagos (district) and Oyo.
  [['Surulere'], [{ state: 'Lagos', lgas: ['Surulere'] }, { state: 'Oyo', lgas: ['Surulere'] }]],
  [['Egbeda'], [{ state: 'Lagos', lgas: ['Alimosho'] }, { state: 'Oyo', lgas: ['Egbeda'] }]],

  // Major towns and cities, by state.
  [['Aba', 'Umuahia'], [{ state: 'Abia' }]],
  [['Yola', 'Mubi'], [{ state: 'Adamawa' }]],
  [['Uyo', 'Eket', 'Ikot Ekpene', 'Oron'], [{ state: 'Akwa Ibom' }]],
  [['Onitsha', 'Awka', 'Nnewi'], [{ state: 'Anambra' }]],
  [['Azare'], [{ state: 'Bauchi' }]],
  [['Yenagoa'], [{ state: 'Bayelsa' }]],
  [['Makurdi', 'Gboko', 'Otukpo'], [{ state: 'Benue' }]],
  [['Maiduguri'], [{ state: 'Borno' }]],
  [['Calabar', 'Ogoja', 'Ikom'], [{ state: 'Cross River' }]],
  [['Warri', 'Asaba', 'Effurun', 'Sapele', 'Ughelli'], [{ state: 'Delta' }]],
  [['Abakaliki', 'Afikpo'], [{ state: 'Ebonyi' }]],
  [['Benin City', 'Benin', 'Auchi', 'Ekpoma', 'Uromi'], [{ state: 'Edo' }]],
  [['Ado Ekiti'], [{ state: 'Ekiti' }]],
  [['Nsukka'], [{ state: 'Enugu' }]],
  [['Owerri', 'Orlu', 'Okigwe'], [{ state: 'Imo' }]],
  [['Hadejia'], [{ state: 'Jigawa' }]],
  [['Zaria', 'Kafanchan'], [{ state: 'Kaduna' }]],
  [['Daura', 'Funtua'], [{ state: 'Katsina' }]],
  [['Katsina Ala'], [{ state: 'Benue' }]],
  [['Birnin Kebbi', 'Argungu'], [{ state: 'Kebbi' }]],
  [['Lokoja', 'Okene'], [{ state: 'Kogi' }]],
  [['Ilorin', 'Offa'], [{ state: 'Kwara' }]],
  [['Lafia', 'Keffi', 'Mararaba', 'Maraba', 'Masaka'], [{ state: 'Nasarawa' }]],
  [['Minna', 'Suleja', 'Bida', 'Kontagora'], [{ state: 'Niger' }]],
  [['Abeokuta', 'Ota', 'Sango Ota', 'Ijebu Ode', 'Sagamu', 'Shagamu', 'Mowe', 'Ibafo'], [{ state: 'Ogun' }]],
  [['Akure'], [{ state: 'Ondo' }]],
  [['Osogbo', 'Oshogbo', 'Ile Ife', 'Ilesa', 'Ilesha'], [{ state: 'Osun' }]],
  [['Ibadan'], [{ state: 'Oyo', lgas: IBADAN_LGAS }]],
  [['Ogbomoso', 'Ogbomosho', 'Iseyin', 'Saki'], [{ state: 'Oyo' }]],
  [['Jos'], [{ state: 'Plateau' }]],
  [['Port Harcourt', 'Okrika', 'Eleme', 'Obio Akpor'], [{ state: 'Rivers' }]],
  [['Gusau'], [{ state: 'Zamfara' }]],
  [['Jalingo'], [{ state: 'Taraba' }]],
  [['Damaturu', 'Potiskum'], [{ state: 'Yobe' }]],
]

/**
 * A place name followed by one of these is part of a street or landmark name
 * ("Ibadan Street" in Garki, "Lagos-Ibadan Expressway", "Imo River"), not a
 * statement about where the issue is.
 */
const NAMED_AFTER = new Set([
  'road', 'rd', 'street', 'st', 'str', 'avenue', 'ave', 'close', 'crescent',
  'cres', 'way', 'expressway', 'expy', 'express', 'drive', 'dr', 'lane', 'ln',
  'junction', 'jct', 'bypass', 'highway', 'hwy', 'bridge', 'river', 'garage',
  'park', 'motor', 'motorpark', 'terminal', 'boulevard', 'blvd', 'link',
  'bound', 'line',
])
/** Words that may join a chain of place names before a road word. */
const CONNECTORS = new Set(['to', 'and', 'via'])

// ── Matching ───────────────────────────────────────────────────────────────

export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

const INDEX = new Map<string, Candidate[]>()
let LONGEST = 1
for (const [names, candidates] of PLACES) {
  for (const name of names) {
    const key = normalize(name)
    INDEX.set(key, [...(INDEX.get(key) ?? []), ...candidates])
    LONGEST = Math.max(LONGEST, key.split(' ').length)
  }
}

export interface PlaceMention {
  /** The name as it appeared, normalised, e.g. "ibadan". */
  name: string
  candidates: Candidate[]
}

/** Find known place names in free text, ignoring street and landmark names. */
export function findPlaces(text: string): PlaceMention[] {
  const tokens = normalize(text).split(' ').filter(Boolean)
  const matches: { start: number; end: number; name: string; candidates: Candidate[] }[] = []
  for (let i = 0; i < tokens.length; ) {
    let found = false
    for (let len = Math.min(LONGEST, tokens.length - i); len > 0; len--) {
      const name = tokens.slice(i, i + len).join(' ')
      const candidates = INDEX.get(name)
      if (candidates) {
        matches.push({ start: i, end: i + len, name, candidates })
        i += len
        found = true
        break
      }
    }
    if (!found) i++
  }

  // Drop chains of names that lead into a road word ("Lagos Ibadan Expressway").
  const kept: PlaceMention[] = []
  for (let m = 0; m < matches.length; ) {
    let last = m
    for (;;) {
      let next = matches[last].end
      while (next < tokens.length && CONNECTORS.has(tokens[next])) next++
      if (matches[last + 1]?.start === next) last++
      else break
    }
    let after = matches[last].end
    while (after < tokens.length && CONNECTORS.has(tokens[after])) after++
    // Allow up to two unlisted words before the road word ("Benin-Ore Road").
    const named = [0, 1, 2].some((k) => NAMED_AFTER.has(tokens[after + k] ?? ''))
    if (!named) {
      for (let k = m; k <= last; k++)
        kept.push({ name: matches[k].name, candidates: matches[k].candidates })
    }
    m = last + 1
  }
  return kept
}

function containsPhrase(text: string, phrase: string): boolean {
  const p = normalize(phrase)
  return p.length > 0 && ` ${normalize(text)} `.includes(` ${p} `)
}

const same = (a: string, b: string) => normalize(a) === normalize(b)

export function stateLabel(state: string): string {
  return state === 'FCT' ? 'the FCT' : `${state} State`
}

function listStates(states: string[]): string {
  const labels = [...new Set(states)].map(stateLabel)
  return labels.length <= 1
    ? labels.join('')
    : `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
}

function display(name: string): string {
  return name.replace(/\b[a-z]/g, (c) => c.toUpperCase())
}

// ── Map pin ────────────────────────────────────────────────────────────────

/**
 * No point in any state is this far from its capital (the largest real
 * distance is about 340 km, in Niger State), so a pin further away than this
 * cannot be in the reporter's state.
 */
export const MAX_KM_FROM_CAPITAL = 400

export function distanceKm([lng1, lat1]: [number, number], [lng2, lat2]: [number, number]): number {
  const rad = Math.PI / 180
  const dLat = (lat2 - lat1) * rad
  const dLng = (lng2 - lng1) * rad
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.sqrt(a))
}

function checkPin(location: ReportLocation, area: ReporterArea): LocationCheck {
  const { lat, lng } = location
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng))
    return { status: 'ok' }
  if (!insideNigeria([lng, lat]))
    return {
      status: 'review',
      reason:
        'The map pin on this report is outside Nigeria. A moderator will check where the issue is before it is published.',
    }
  const capital = STATE_CAPITALS[area.state]
  if (!capital) return { status: 'ok' }
  const km = distanceKm([lng, lat], capital.at)
  if (km > MAX_KM_FROM_CAPITAL)
    return {
      status: 'reject',
      reason: `The map pin is about ${Math.round(km / 10) * 10} km from ${capital.city}, outside ${stateLabel(area.state)}. You can only report issues in ${area.lga}, the local government area on your account. If you are not at the issue right now, remove the pin and describe where it is instead.`,
    }
  return { status: 'ok' }
}

// ── Check ──────────────────────────────────────────────────────────────────

/**
 * Compare the place names in a report's community and address with the
 * reporter's registered area.
 *
 * - A place that is only in other states rejects the report, unless the
 *   report also names the reporter's own area, in which case it is held.
 * - A place in the reporter's state but a different LGA holds the report.
 * - A map pin outside Nigeria holds it; one far outside the state rejects it.
 */
export function checkReportLocation(location: ReportLocation, area: ReporterArea): LocationCheck {
  const fields = [location.community, location.address].filter(
    (f): f is string => Boolean(f?.trim()),
  )
  const where = `${area.lga}, ${area.state === 'FCT' ? 'FCT' : `${area.state} State`}`

  const otherStates: { name: string; states: string[] }[] = []
  const otherLgas: { name: string; lgas: string[] }[] = []
  let namesOwnArea = fields.some(
    (f) => containsPhrase(f, area.lga) || containsPhrase(f, area.state),
  )

  for (const mention of fields.flatMap(findPlaces)) {
    const inState = mention.candidates.filter((c) => same(c.state, area.state))
    if (!inState.length) {
      otherStates.push({ name: mention.name, states: mention.candidates.map((c) => c.state) })
      continue
    }
    const inLga = inState.some((c) => !c.lgas || c.lgas.some((l) => same(l, area.lga)))
    if (inLga) namesOwnArea = true
    else otherLgas.push({ name: mention.name, lgas: inState.flatMap((c) => c.lgas ?? []) })
  }

  if (otherStates.length) {
    const first = otherStates[0]
    const placed =
      new Set(first.states).size > 1
        ? `Places called “${display(first.name)}” are in ${listStates(first.states)}`
        : `“${display(first.name)}” is in ${listStates(first.states)}`
    if (!namesOwnArea)
      return {
        status: 'reject',
        reason: `${placed}, but your account is registered in ${where}. You can only report issues in the local government area on your account.`,
      }
    return {
      status: 'review',
      reason: `${placed}, but your account is registered in ${where}. A moderator will check where the issue is before it is published.`,
    }
  }

  const pin = checkPin(location, area)
  if (pin.status === 'reject') return pin

  if (otherLgas.length) {
    const first = otherLgas[0]
    return {
      status: 'review',
      reason: `“${display(first.name)}” is in ${[...new Set(first.lgas)].join(' or ')}, not ${area.lga}. A moderator will check that the issue is in your local government area before it is published.`,
    }
  }
  return pin
}
