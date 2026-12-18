/**
 * Runs a task once the page has finished loading and the browser is idle, so
 * optional extras (the 3D map, animation, live counts) never compete with the
 * page itself for a slow connection or a busy phone. Returns a cancel function.
 */
export function afterLoad(task: () => void, idleTimeout = 2000): () => void {
  let cancelled = false
  let idleId: number | undefined
  let timer: ReturnType<typeof setTimeout> | undefined

  const run = () => {
    if (!cancelled) task()
  }
  const schedule = () => {
    if (cancelled) return
    if (typeof window.requestIdleCallback === 'function')
      idleId = window.requestIdleCallback(run, { timeout: idleTimeout })
    else timer = setTimeout(run, 200)
  }

  if (document.readyState === 'complete') schedule()
  else window.addEventListener('load', schedule, { once: true })

  return () => {
    cancelled = true
    window.removeEventListener('load', schedule)
    if (idleId !== undefined) window.cancelIdleCallback?.(idleId)
    if (timer !== undefined) clearTimeout(timer)
  }
}

/** localStorage key for the visitor's data saver choice: 'on', 'off', or unset (automatic). */
export const DATA_SAVER_KEY = 'gr-data-saver'

/** True when the page should stay light: data saver, a slow connection, or the visitor's choice. */
export function isLiteMode() {
  return document.documentElement.dataset.lite === '1'
}
