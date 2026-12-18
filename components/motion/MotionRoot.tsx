'use client'
import { usePathname } from 'next/navigation'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(ScrollTrigger, useGSAP)

/** Elements already on screen are never hidden and re-shown. */
function onScreen(el: Element) {
  const rect = el.getBoundingClientRect()
  return rect.top < window.innerHeight && rect.bottom > 0
}

/**
 * Site-wide motion, driven by data attributes:
 *   data-reveal          fade and rise into view on scroll
 *   data-reveal-stagger  same, for each child in turn
 *   data-count="123"     count up from zero when scrolled into view
 *   .meter > span        support meters fill when scrolled into view
 *   .hero-mark           landing headline underline draws in
 * Uses opacity, never visibility, so screen readers still reach everything.
 * Does nothing when the visitor prefers reduced motion.
 */
export default function MotionRoot() {
  const pathname = usePathname()

  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        gsap.utils.toArray<HTMLElement>('.hero-mark').forEach((mark) => {
          gsap.fromTo(
            mark,
            { backgroundSize: '0% 0.12em' },
            {
              backgroundSize: '100% 0.12em',
              duration: 1,
              delay: 0.45,
              ease: 'power3.inOut',
            },
          )
        })

        gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
          if (onScreen(el)) return
          gsap.from(el, {
            y: 28,
            opacity: 0,
            duration: 0.8,
            ease: 'power3.out',
            scrollTrigger: { trigger: el, start: 'top 88%', once: true },
          })
        })

        gsap.utils
          .toArray<HTMLElement>('[data-reveal-stagger]')
          .forEach((group) => {
            if (onScreen(group)) return
            gsap.from(group.children, {
              y: 24,
              opacity: 0,
              duration: 0.7,
              ease: 'power3.out',
              stagger: 0.08,
              scrollTrigger: { trigger: group, start: 'top 86%', once: true },
            })
          })

        const format = new Intl.NumberFormat('en-NG')
        gsap.utils.toArray<HTMLElement>('[data-count]').forEach((el) => {
          const end = Number(el.dataset.count)
          if (!Number.isFinite(end) || end <= 0 || onScreen(el)) return
          const counter = { value: 0 }
          const tween = gsap.to(counter, {
            value: end,
            paused: true,
            duration: Math.min(1.6, 0.6 + end / 500),
            ease: 'power2.out',
            onUpdate: () => {
              el.textContent = format.format(Math.round(counter.value))
            },
          })
          ScrollTrigger.create({
            trigger: el,
            start: 'top 92%',
            once: true,
            onEnter: () => tween.play(0),
          })
        })

        gsap.utils.toArray<HTMLElement>('.meter > span').forEach((bar) => {
          if (onScreen(bar)) return
          gsap.from(bar, {
            scaleX: 0,
            transformOrigin: 'left center',
            duration: 1,
            ease: 'power3.out',
            scrollTrigger: { trigger: bar, start: 'top 94%', once: true },
          })
        })
      })
      return () => mm.revert()
    },
    { dependencies: [pathname], revertOnUpdate: true },
  )

  return null
}
