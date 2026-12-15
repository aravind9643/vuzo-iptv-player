import { Check } from 'lucide-react'
import clsx from 'clsx'
import { AnimatePresence, motion } from 'motion/react'
import { useContext, useId, useState } from 'react'
import { termTest } from '../../lib/format'
import { LabelledBy } from '../labelled'
import { Button } from '../ui'
import { Find } from './find'

export function Section({
  id,
  title,
  sub,
  children
}: {
  id: string
  title: string
  sub?: string
  children: React.ReactNode
}): React.JSX.Element {
  const q = useContext(Find)
  const all = !q || termTest(q)(`${title} ${sub ?? ''}`)
  return (
    <section
      id={id}
      data-section
      // hidden while a search matches none of its rows
      className="scroll-mt-6 border-t border-line pt-8 first:border-t-0 first:pt-0 [&:not(:has([data-row]))]:hidden"
    >
      <h2 className="display text-[17px] font-semibold">{title}</h2>
      {sub && <p className="mt-0.5 text-[12.5px] text-muted">{sub}</p>}
      <div className="mt-3 divide-y divide-[var(--line)]">
        <Find.Provider value={all ? '' : q}>{children}</Find.Provider>
      </div>
    </section>
  )
}

/** One setting: what it is on the left, its control on the right; "Saved" flashes after a change. */
export function Row({
  label,
  sub,
  find = '',
  saved,
  stack,
  children
}: {
  label: React.ReactNode
  sub?: React.ReactNode
  /** more words to find it by */
  find?: string
  saved?: boolean
  /** put the control under the text instead of beside it */
  stack?: boolean
  children?: React.ReactNode
}): React.JSX.Element | null {
  const q = useContext(Find)
  const id = useId()
  const text = `${typeof label === 'string' ? label : ''} ${typeof sub === 'string' ? sub : ''} ${find}`
  if (q && !termTest(q)(text)) return null
  return (
    <div
      data-row
      className={clsx('flex gap-x-6 gap-y-3 py-4', stack ? 'flex-col' : 'flex-wrap items-center')}
    >
      <div className="min-w-[220px] flex-1">
        <div className="flex items-center gap-2 text-[13.5px] font-medium">
          <span id={id}>{label}</span>
          <AnimatePresence>
            {saved && (
              <motion.span
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                className="inline-flex items-center gap-1 text-[12px] font-normal text-ok"
              >
                <Check size={13} strokeWidth={2.6} /> Saved
              </motion.span>
            )}
          </AnimatePresence>
        </div>
        {sub && <div className="mt-0.5 text-[12.5px] leading-snug text-muted">{sub}</div>}
      </div>
      {children && (
        <LabelledBy.Provider value={id}>
          <div className="flex flex-wrap items-center gap-2">{children}</div>
        </LabelledBy.Provider>
      )}
    </div>
  )
}

/** A text setting: Save shows only while it differs from what is saved; Enter saves, Esc undoes. */
export function TextSetting({
  value,
  onSave,
  placeholder,
  width = 300,
  label
}: {
  value: string
  onSave: (v: string) => void
  placeholder?: string
  width?: number
  label: string
}): React.JSX.Element {
  const [draft, setDraft] = useState(value)
  const [was, setWas] = useState(value)
  if (value !== was) {
    setWas(value)
    setDraft(value)
  }
  const dirty = draft.trim() !== value.trim()
  return (
    <>
      <input
        value={draft}
        aria-label={label}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && dirty) onSave(draft.trim())
          if (e.key === 'Escape' && dirty) {
            e.stopPropagation()
            setDraft(value)
          }
        }}
        placeholder={placeholder}
        spellCheck={false}
        style={{ width }}
        className="field h-9 max-w-full px-3 text-[13px] placeholder:text-faint"
      />
      {dirty && (
        <Button size="sm" variant="primary" onClick={() => onSave(draft.trim())}>
          Save
        </Button>
      )}
    </>
  )
}

/** A number on a slider, with its value beside it */
export function Slider({
  value,
  min,
  max,
  unit = '',
  onChange,
  label
}: {
  value: number
  min: number
  max: number
  unit?: string
  onChange: (v: number) => void
  label: string
}): React.JSX.Element {
  return (
    <span className="flex items-center gap-3">
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(+e.target.value)}
        className="w-[180px] accent-[var(--accent)]"
      />
      <span className="tnum w-12 text-right text-[13px] font-medium">
        {value}
        {unit}
      </span>
    </span>
  )
}
