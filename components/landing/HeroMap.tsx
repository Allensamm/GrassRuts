'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { afterLoad, isLiteMode } from '@/lib/client/after-load'
import { NIGERIA_OUTLINE, type MapPin } from '@/lib/nigeria-geo'

const STATUS_COLOR: Record<string, string> = {
  pending: 'var(--st-pending-dot)',
  high_priority: 'var(--st-high-dot)',
  in_review: 'var(--st-review-dot)',
  resolved: 'var(--st-resolved-dot)',
  verified: 'var(--st-verified-dot)',
}

// Flat map: drawn by the server, so it shows at first paint on every phone and
// stays for data saver mode, low-end devices and browsers without WebGL.
// Longitude 2.5–14.9, latitude 4.1–14.0.
const project = ([lng, lat]: [number, number]) =>
  [((lng - 2.5) / 12.4) * 100, ((14 - lat) / 9.9) * 80] as const
const OUTLINE_PATH =
  NIGERIA_OUTLINE.map((point, i) => {
    const [x, y] = project(point)
    return `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`
  }).join('') + 'Z'

/** Phones with very little memory or few cores keep the flat map. */
function isLowEndDevice() {
  const memory = (navigator as Navigator & { deviceMemory?: number })
    .deviceMemory
  return (memory !== undefined && memory <= 1) ||
    (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 2)
}

function FlatMap({ pins, hidden }: { pins: MapPin[]; hidden: boolean }) {
  return (
    <svg
      viewBox="0 0 100 80"
      className={`absolute inset-0 h-full w-full p-6 transition-opacity duration-500 ${
        hidden ? 'opacity-0' : 'opacity-100'
      }`}
      aria-hidden="true"
    >
      <path d={OUTLINE_PATH} fill="#eef0f3" stroke="#8a929c" strokeWidth="0.3" />
      {pins.map((pin) => {
        const [x, y] = project(pin.at)
        return (
          <circle
            key={pin.id}
            cx={x.toFixed(2)}
            cy={y.toFixed(2)}
            r={(0.9 + pin.support * 1.2).toFixed(2)}
            fill={STATUS_COLOR[pin.status] ?? STATUS_COLOR.pending}
          />
        )
      })}
    </svg>
  )
}

export default function HeroMap({ pins }: { pins: MapPin[] }) {
  const router = useRouter()
  const containerRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    const tooltip = tooltipRef.current
    const labels = labelsRef.current
    if (!container || !canvas || !tooltip || !labels) return
    if (isLiteMode() || isLowEndDevice()) return
    let dispose: (() => void) | null = null
    let cancelled = false
    let observer: IntersectionObserver | undefined

    // three.js loads after the page has finished loading, and only when the
    // map is about to be seen. Until it is ready, the flat map stays.
    const start = () => {
      import('./nigeriaScene')
        .then(({ createNigeriaScene }) => {
          if (cancelled) return
          dispose = createNigeriaScene({
            canvas,
            container,
            tooltip,
            labels,
            pins,
            reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)')
              .matches,
            onSelect: (id) => router.push(`/issues/${id}`),
            onReady: () => setReady(true),
          })
        })
        .catch(() => {
          // No WebGL or a failed download: the flat map stays.
        })
    }
    const cancelWait = afterLoad(() => {
      observer = new IntersectionObserver(
        ([entry]) => {
          if (!entry.isIntersecting) return
          observer?.disconnect()
          start()
        },
        { rootMargin: '200px' },
      )
      observer.observe(container)
    })

    return () => {
      cancelled = true
      cancelWait()
      observer?.disconnect()
      dispose?.()
    }
  }, [pins, router])

  return (
    <div
      ref={containerRef}
      className="relative aspect-[5/4] w-full overflow-hidden bg-[radial-gradient(ellipse_at_50%_42%,#ffffff_0%,#f6f7f9_58%,#eef0f3_100%)]"
    >
      <FlatMap pins={pins} hidden={ready} />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div ref={labelsRef} aria-hidden="true" className="pointer-events-none absolute inset-0" />
      <div
        ref={tooltipRef}
        hidden
        className="pointer-events-none absolute z-10 w-max max-w-[240px] -translate-x-1/2 -translate-y-full rounded-[6px] border border-line bg-white px-3 py-2 text-[13px] shadow-[0_6px_20px_rgba(17,21,24,0.12)]"
      />
    </div>
  )
}
