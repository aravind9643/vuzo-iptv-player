import { useEffect, useState, useSyncExternalStore } from 'react'
import { createStore } from './store'

/* ---------- one clock for the whole app ---------- */
const clock = createStore({ now: Date.now() })
let timer: ReturnType<typeof setInterval> | undefined
let users = 0
/** The current time, ticking every 30 s. All components share one timer. */
export function useNow(): number {
  useEffect(() => {
    if (users++ === 0) {
      clock.set({ now: Date.now() })
      timer = setInterval(() => clock.set({ now: Date.now() }), 30_000)
    }
    return () => {
      if (--users === 0) clearInterval(timer)
    }
  }, [])
  return clock.use((s) => s.now)
}

/* ---------- scroll viewport for virtual lists ---------- */
export interface Viewport {
  top: number
  h: number
  w: number
}
/**
 * Size and scroll position of a scrolling element. Scroll is read once per frame and
 * rounded down to `step` px, so a list of rows `step` tall redraws once per row, not per pixel.
 */
export function useViewport(ref: React.RefObject<HTMLElement | null>, step = 1): Viewport {
  const [v, setV] = useState<Viewport>({ top: 0, h: 800, w: 1000 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let raf = 0
    const read = (): void => {
      raf = 0
      const top = Math.floor(el.scrollTop / step) * step
      const h = el.clientHeight
      const w = el.clientWidth
      setV((o) => (o.top === top && o.h === h && o.w === w ? o : { top, h, w }))
    }
    const later = (): void => {
      if (!raf) raf = requestAnimationFrame(read)
    }
    later()
    el.addEventListener('scroll', later, { passive: true })
    const ro = new ResizeObserver(later)
    ro.observe(el)
    return () => {
      el.removeEventListener('scroll', later)
      ro.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [ref, step])
  return v
}

/* ---------- popovers ---------- */
/** Call `close` on a click outside `ref` or on Escape. */
export function useDismiss(ref: React.RefObject<HTMLElement | null>, close: () => void): void {
  useEffect(() => {
    const down = (e: MouseEvent): void => {
      if (!ref.current?.contains(e.target as Node)) close()
    }
    const key = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        close()
      }
    }
    const t = setTimeout(() => window.addEventListener('mousedown', down))
    window.addEventListener('keydown', key, true)
    return () => {
      clearTimeout(t)
      window.removeEventListener('mousedown', down)
      window.removeEventListener('keydown', key, true)
    }
  }, [ref, close])
}

/* ---------- window width ---------- */
const subscribeResize = (f: () => void): (() => void) => {
  window.addEventListener('resize', f)
  return () => window.removeEventListener('resize', f)
}
/** Window width, re-rendering only when it crosses `px`. */
export function useWider(px: number): boolean {
  return useSyncExternalStore(subscribeResize, () => window.innerWidth >= px)
}

/** True while typing in a field: global shortcuts should stay quiet. */
export const typing = (e: Event): boolean =>
  /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName ?? '') ||
  (e.target as HTMLElement)?.isContentEditable === true

export const hm = (t: number): string =>
  new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** `value`, settled for `ms` before it changes. */
export function useDebounced<T>(value: T, ms = 150): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}
