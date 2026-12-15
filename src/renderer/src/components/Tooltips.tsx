import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

type Side = 'top' | 'bottom' | 'right'
interface Tip {
  id: number
  text: string
  key?: string
  side: Side
  x: number
  y: number
}

/** "Reload (R)" → ["Reload", "R"]: a shortcut at the end of a title becomes a key cap. */
const KEYISH =
  /^(.*\S)\s*\(((?:Ctrl|Shift|Alt)\+.{1,8}|Esc|Enter|Space|Tab|Home|End|PgUp|PgDn|F\d{1,2}|[A-Z0-9]|[←→↑↓?/,.[\]])\)$/

/**
 * One tooltip for the whole app. Any element with a title (or data-tip, with data-key for a
 * shortcut) gets an animated tooltip in place of the slow native one. Inside an element with
 * data-tip-side="right" (the sidebar) tips open to the right; inside data-tip-instant, at once.
 */
export function Tooltips(): React.JSX.Element {
  const [tip, setTip] = useState<Tip | null>(null)

  useEffect(() => {
    let timer = 0
    let el: HTMLElement | null = null
    let warm = 0 // moving from one tip to the next shows it at once
    let n = 0
    // the element under a tip: if it changes size (the sidebar unfolding) the tip is in the wrong place
    let watch: ResizeObserver | null = null

    const label = (t: HTMLElement): string | undefined => {
      const title = t.getAttribute('title')
      if (title) {
        // keep it for screen readers, then take it off so the native tooltip stays away
        if (!t.getAttribute('aria-label') && !t.textContent?.trim())
          t.setAttribute('aria-label', title)
        t.dataset.tip = title
        t.removeAttribute('title')
      }
      return t.dataset.tip || undefined
    }
    const hide = (): void => {
      clearTimeout(timer)
      watch?.disconnect()
      watch = null
      el = null
      setTip((cur) => {
        if (cur) warm = Date.now() + 500
        return null
      })
    }
    const enter = (target: EventTarget | null): void => {
      const t = (target as Element | null)?.closest?.<HTMLElement>('[title],[data-tip]') ?? null
      if (t === el) return
      hide()
      if (!t) return
      const text = label(t)
      if (!text) return
      el = t
      const side = (t.closest<HTMLElement>('[data-tip-side]')?.dataset.tipSide ?? 'top') as Side
      const delay = t.closest('[data-tip-instant]') || Date.now() < warm ? 0 : 450
      timer = window.setTimeout(() => {
        if (el !== t || !t.isConnected) return
        const r = t.getBoundingClientRect()
        const m = KEYISH.exec(text)
        const s: Side = side === 'top' && r.top < 56 ? 'bottom' : side
        setTip({
          id: ++n,
          text: m && !t.dataset.key ? m[1] : text,
          key: t.dataset.key ?? m?.[2],
          side: s,
          x: s === 'right' ? r.right + 10 : r.left + r.width / 2,
          y: s === 'right' ? r.top + r.height / 2 : s === 'top' ? r.top - 8 : r.bottom + 8
        })
        watch?.disconnect()
        let first = true // an observer reports once at the start
        watch = new ResizeObserver(() => (first ? (first = false) : hide()))
        watch.observe(t)
      }, delay)
    }
    const over = (e: PointerEvent): void => enter(e.target)
    const focus = (e: FocusEvent): void => {
      if ((e.target as Element).matches?.(':focus-visible')) enter(e.target)
    }
    const out = (e: PointerEvent): void => {
      if (!e.relatedTarget) hide() // left the window
    }
    document.addEventListener('pointerover', over)
    document.addEventListener('pointerout', out)
    document.addEventListener('focusin', focus)
    document.addEventListener('focusout', hide)
    document.addEventListener('pointerdown', hide, true)
    document.addEventListener('keydown', hide, true)
    document.addEventListener('wheel', hide, { capture: true, passive: true })
    window.addEventListener('blur', hide)
    return () => {
      clearTimeout(timer)
      watch?.disconnect()
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointerout', out)
      document.removeEventListener('focusin', focus)
      document.removeEventListener('focusout', hide)
      document.removeEventListener('pointerdown', hide, true)
      document.removeEventListener('keydown', hide, true)
      document.removeEventListener('wheel', hide, true)
      window.removeEventListener('blur', hide)
    }
  }, [])

  // in full screen only the full-screen element is drawn: put the tip inside it
  return createPortal(
    <AnimatePresence>{tip && <Bubble key={tip.id} tip={tip} />}</AnimatePresence>,
    document.fullscreenElement ?? document.body
  )
}

function Bubble({ tip }: { tip: Tip }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [dx, setDx] = useState(0)
  // keep it inside the window
  useLayoutEffect(() => {
    const r = ref.current?.getBoundingClientRect()
    if (!r) return
    const over = r.right - (window.innerWidth - 8)
    const under = 8 - r.left
    if (over > 0) setDx(-over)
    else if (under > 0) setDx(under)
  }, [])
  const from = { top: { y: 4 }, bottom: { y: -4 }, right: { x: -4 } }[tip.side]
  return (
    <div
      className="pointer-events-none fixed z-[95]"
      style={{
        left: tip.x + dx,
        top: tip.y,
        transform:
          tip.side === 'right'
            ? 'translateY(-50%)'
            : tip.side === 'top'
              ? 'translate(-50%, -100%)'
              : 'translateX(-50%)'
      }}
    >
      <motion.div
        ref={ref}
        role="tooltip"
        initial={{ opacity: 0, scale: 0.94, ...from }}
        animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.08 } }}
        transition={{ type: 'spring', stiffness: 700, damping: 38, mass: 0.6 }}
        className="flex max-w-[320px] items-center gap-2 rounded-lg border border-[var(--line-2)] bg-[var(--surface-3)] px-2.5 py-1.5 text-[12px] font-medium leading-snug text-[var(--text)] shadow-[0_12px_30px_-10px_rgba(0,0,0,.65)]"
      >
        <span className="min-w-0">{tip.text}</span>
        {tip.key && (
          <kbd className="flex-none rounded border border-[var(--line-2)] bg-[var(--surface-2)] px-1 font-sans text-[10.5px] text-faint">
            {tip.key}
          </kbd>
        )}
      </motion.div>
    </div>
  )
}
