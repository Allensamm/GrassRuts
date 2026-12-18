'use client'
import { useMemo, useState } from 'react'
import { ChevronRight, Search } from 'lucide-react'
import { FieldError } from './FormMessage'

interface StateOption {
  id: number
  name: string
  lgas: { id: number; name: string }[]
}

export function AreaChecklist({
  states,
  initialAllAreas,
  initialLgaIds,
  error,
}: {
  states: StateOption[]
  initialAllAreas: boolean
  initialLgaIds: number[]
  error?: string
}) {
  const [allAreas, setAllAreas] = useState(initialAllAreas)
  const [selected, setSelected] = useState(() => new Set(initialLgaIds))
  const [open, setOpen] = useState<Set<number>>(() => new Set())
  const [query, setQuery] = useState('')
  const q = query.trim().toLowerCase()

  // Which states and LGAs match the search box. Non-matching rows are hidden,
  // not removed, so every checked LGA is still submitted with the form.
  const visible = useMemo(() => {
    const map = new Map<number, { stateMatch: boolean; lgaIds: Set<number> }>()
    for (const state of states) {
      const stateMatch = !q || state.name.toLowerCase().includes(q)
      const lgaIds = new Set(
        state.lgas
          .filter((l) => stateMatch || l.name.toLowerCase().includes(q))
          .map((l) => l.id),
      )
      map.set(state.id, { stateMatch, lgaIds })
    }
    return map
  }, [states, q])

  const selectedStates = states.filter((s) =>
    s.lgas.some((l) => selected.has(l.id)),
  )

  const toggleLga = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleState = (state: StateOption, on: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev)
      for (const lga of state.lgas) {
        if (on) next.add(lga.id)
        else next.delete(lga.id)
      }
      return next
    })
  const toggleOpen = (id: number) =>
    setOpen((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  return (
    <fieldset className="field" data-invalid={error ? 'true' : undefined}>
      <legend className="field-label">Areas this agency covers</legend>
      <p className="field-hint mb-3">
        Staff will see and respond to issues in these LGAs only. Choose a whole
        state with its checkbox, or open it to pick individual LGAs.
      </p>
      <FieldError message={error} />
      <div className="grid gap-3 md:grid-cols-2">
        <label className="choice">
          <input
            type="radio"
            name="areas_scope"
            value="all"
            checked={allAreas}
            onChange={() => setAllAreas(true)}
          />
          <span>
            <span className="choice-title">All of Nigeria</span>
            <span className="choice-text">
              Every LGA, including any added later. For federal bodies.
            </span>
          </span>
        </label>
        <label className="choice">
          <input
            type="radio"
            name="areas_scope"
            value="selected"
            checked={!allAreas}
            onChange={() => setAllAreas(false)}
          />
          <span>
            <span className="choice-title">Selected states and LGAs</span>
            <span className="choice-text">
              For state ministries, LGA councils and local agencies.
            </span>
          </span>
        </label>
      </div>

      <div hidden={allAreas} className="mt-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Find a state or LGA"
              aria-label="Find a state or LGA"
              className="input pl-9"
            />
          </div>
          <p className="text-[14px] text-ink-2" aria-live="polite">
            <span className="mono font-medium text-ink">{selected.size}</span>{' '}
            LGA{selected.size === 1 ? '' : 's'} in{' '}
            <span className="mono font-medium text-ink">
              {selectedStates.length}
            </span>{' '}
            state{selectedStates.length === 1 ? '' : 's'}
          </p>
          {selected.size > 0 && (
            <button
              type="button"
              className="button button-ghost button-sm"
              onClick={() => setSelected(new Set())}
            >
              Clear all
            </button>
          )}
        </div>

        {states.length === 0 ? (
          <p className="callout callout-neutral text-[14px]">
            No states or LGAs are loaded in the database yet. Run the location
            seed first.
          </p>
        ) : (
          <ul className="coverage-list">
            {states.map((state) => {
              const match = visible.get(state.id)!
              const shown = match.stateMatch || match.lgaIds.size > 0
              const count = state.lgas.filter((l) => selected.has(l.id)).length
              const all = count > 0 && count === state.lgas.length
              const some = count > 0 && !all
              const expanded = open.has(state.id) || (q !== '' && !match.stateMatch && shown)
              return (
                <li key={state.id} hidden={!shown}>
                  <div className="coverage-state">
                    <input
                      type="checkbox"
                      checked={all}
                      disabled={!state.lgas.length}
                      ref={(el) => {
                        if (el) el.indeterminate = some
                      }}
                      onChange={() => toggleState(state, !all)}
                      aria-label={`Every LGA in ${state.name}`}
                    />
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={`state-${state.id}-lgas`}
                      onClick={() => toggleOpen(state.id)}
                    >
                      <ChevronRight size={16} aria-hidden="true" />
                      {state.name}
                      <span
                        className={`mono ml-auto text-[12.5px] font-normal ${count ? 'text-brand' : 'text-ink-3'}`}
                      >
                        {count}/{state.lgas.length}
                      </span>
                    </button>
                  </div>
                  <div
                    id={`state-${state.id}-lgas`}
                    hidden={!expanded}
                    className="grid gap-x-2 border-t border-line bg-canvas/50 px-3 py-2 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    {state.lgas.map((lga) => (
                      <label
                        key={lga.id}
                        className="check"
                        hidden={!match.lgaIds.has(lga.id)}
                      >
                        <input
                          type="checkbox"
                          name="lga"
                          value={lga.id}
                          checked={selected.has(lga.id)}
                          onChange={() => toggleLga(lga.id)}
                        />
                        {lga.name}
                      </label>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </fieldset>
  )
}

export function CategoryChecklist({
  categories,
  initialAll,
  initialIds,
  error,
}: {
  categories: { id: number; name: string }[]
  initialAll: boolean
  initialIds: number[]
  error?: string
}) {
  const [all, setAll] = useState(initialAll)
  return (
    <fieldset className="field" data-invalid={error ? 'true' : undefined}>
      <legend className="field-label">Categories this agency handles</legend>
      <p className="field-hint mb-3">
        Most councils handle everything in their area. Limit categories for
        sector bodies, such as a water board or an electricity company.
      </p>
      <FieldError message={error} />
      <div className="grid gap-3 md:grid-cols-2">
        <label className="choice">
          <input
            type="radio"
            name="categories_scope"
            value="all"
            checked={all}
            onChange={() => setAll(true)}
          />
          <span>
            <span className="choice-title">All categories</span>
            <span className="choice-text">
              Roads, water, power, health, safety and everything else.
            </span>
          </span>
        </label>
        <label className="choice">
          <input
            type="radio"
            name="categories_scope"
            value="selected"
            checked={!all}
            onChange={() => setAll(false)}
          />
          <span>
            <span className="choice-title">Only some categories</span>
            <span className="choice-text">Choose them below.</span>
          </span>
        </label>
      </div>
      <div
        hidden={all}
        className="mt-3 grid gap-x-2 rounded-[6px] border border-line p-2 sm:grid-cols-2"
      >
        {categories.map((c) => (
          <label key={c.id} className="check">
            <input
              type="checkbox"
              name="category"
              value={c.id}
              defaultChecked={initialIds.includes(c.id)}
            />
            {c.name}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
