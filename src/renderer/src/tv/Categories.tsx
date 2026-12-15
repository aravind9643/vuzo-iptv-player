import { AnimatePresence, motion } from 'motion/react'
import {
  ChevronRight,
  Clock,
  Heart,
  LayoutGrid,
  ListTree,
  Lock,
  LockOpen,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X
} from 'lucide-react'
import clsx from 'clsx'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import type { PSection } from '../../../shared/types'
import { Button } from '../components/ui'
import { setAppearance, useAppearance } from '../lib/appearance'
import { useDismiss, useWider } from '../lib/hooks'
import { spring } from '../lib/motion'
import { FAV, RECENT, player, usePlayer } from '../lib/player'
import { locked, relock, unlock, useSettings } from '../lib/settings'
import { groupCats } from './catGroups'
import { focusCol, stepFocus } from './listNav'

/** Below this width Live TV starts with the categories folded, so the video gets the room. */
const ROOMY_PX = 1500

type Counts = {
  groups: (readonly [string, number])[]
  hidden: number
  all: number
  favN: number
  recN: number
}

/** The categories of a section with their sizes, without the locked ones. */
function useCounts(section: PSection): Counts {
  const lib = usePlayer((s) => s.lib)!
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const sec = lib.sections[section]
  const base = useMemo(() => {
    const counts = new Map<string, number>()
    let all = 0
    for (const i of sec?.items ?? [])
      if (!locked(i.group)) {
        counts.set(i.group, (counts.get(i.group) ?? 0) + 1)
        all++
      }
    const gs = sec?.groups ?? []
    return {
      all,
      hidden: gs.filter((g) => locked(g)).length,
      groups: gs.filter((g) => !locked(g)).map((g) => [g, counts.get(g) ?? 0] as const)
    }
  }, [sec, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const ids = useMemo(() => new Set((sec?.items ?? []).map((i) => i.id)), [sec])
  return {
    ...base,
    favN: favs.filter((f) => ids.has(f)).length,
    recN: recent.filter((f) => ids.has(f)).length
  }
}

const isCat = (g: string): boolean => g !== '' && g !== FAV && g !== RECENT

/** Category list for a section: All, Favourites, Recent, then every category with its size. */
export function Categories({ section }: { section: PSection }): React.JSX.Element {
  const group = usePlayer((s) => s.group)
  const narrow = !useWider(ROOMY_PX) && section === 'live'
  const open = useAppearance((a) => (narrow ? a.catsNarrow : a.cats))
  const setOpen = (v: boolean): void => setAppearance(narrow ? { catsNarrow: v } : { cats: v })
  const pinSet = useSettings((s) => !!s.pinHash)
  const unlocked = useSettings((s) => s.unlocked)
  const c = useCounts(section)
  const [q, setQ] = useState('')
  const pick = (g: string): void => player.set({ group: g })

  if (!open) return <Strip c={c} group={group} pick={pick} onOpen={() => setOpen(true)} />

  return (
    <div className="flex w-[244px] flex-none flex-col border-r border-line">
      <div className="flex flex-none items-center gap-1.5 px-4 pb-2 pt-3">
        <span className="eyebrow text-faint">Categories</span>
        <span className="tnum text-[11px] text-faint">{c.groups.length}</span>
        <span className="flex-1" />
        <button
          title="Hide categories"
          onClick={() => setOpen(false)}
          className="grid h-7 w-7 place-items-center rounded-lg text-faint hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
        >
          <PanelLeftClose size={15} />
        </button>
      </div>
      {c.groups.length > 8 && <Filter q={q} setQ={setQ} onDown={() => focusCol('cats')} />}
      <CatList c={c} group={group} q={q} onPick={pick} />
      {pinSet && (c.hidden > 0 || unlocked) && (
        <div className="flex-none border-t border-line px-3 py-2.5">
          {unlocked ? (
            <button
              onClick={relock}
              className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-[var(--text)]"
            >
              <LockOpen size={13} /> Unlocked · lock again
            </button>
          ) : (
            <PinPrompt hidden={c.hidden} />
          )}
        </div>
      )}
    </div>
  )
}

function Filter({
  q,
  setQ,
  autoFocus,
  onDown
}: {
  q: string
  setQ: (q: string) => void
  autoFocus?: boolean
  /** ↓ from the field: into the list */
  onDown: () => void
}): React.JSX.Element {
  return (
    <div className="flex-none px-3 pb-2">
      <label className="field flex h-8 items-center gap-2 rounded-[10px] px-2.5">
        <Search size={13} className="text-faint" />
        <input
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              onDown()
            }
          }}
          placeholder="Filter categories"
          aria-label="Filter categories"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none placeholder:text-faint"
        />
        {q && (
          <button onClick={() => setQ('')} className="text-faint hover:text-[var(--text)]">
            <X size={12} />
          </button>
        )}
      </label>
    </div>
  )
}

/** All, Favourites, Recent, then the categories, those sharing a prefix under a heading. */
function CatList({
  c,
  group,
  q,
  onPick
}: {
  c: Counts
  group: string
  q: string
  onPick: (g: string) => void
}): React.JSX.Element {
  const entries = useMemo(() => groupCats(c.groups), [c.groups])
  const [shut, setShut] = useState<Record<string, boolean>>({})
  // long lists start with the headings closed, except the one holding the chosen category
  const many = c.groups.length > 30
  const isOpen = (key: string, rows: { name: string }[]): boolean =>
    shut[key] === undefined ? !many || rows.some((r) => r.name === group) : !shut[key]
  const setOpenKey = (key: string, v: boolean): void => setShut((s) => ({ ...s, [key]: !v }))
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.querySelector('[data-on]')?.scrollIntoView({ block: 'nearest' })
  }, [group])
  const t = q.trim().toLowerCase()
  const list = t ? c.groups.filter(([g]) => g.toLowerCase().includes(t)) : []

  const keys = (e: React.KeyboardEvent): void => {
    const el = document.activeElement as HTMLElement | null
    const head = el?.dataset.head
    const entry =
      head !== undefined ? entries.find((x) => x.kind === 'group' && x.key === head) : null
    const headOpen = entry?.kind === 'group' && isOpen(entry.key, entry.rows)
    let used = true
    if (stepFocus(ref.current!, e.key)) {
      /* moved */
    } else if (e.key === 'ArrowRight') {
      if (entry && !headOpen) setOpenKey(head!, true)
      else if (el?.dataset.cat !== undefined) {
        onPick(el.dataset.cat)
        setTimeout(() => focusCol('items'), 30)
      } else used = false
    } else if (e.key === 'ArrowLeft') {
      if (entry && headOpen) setOpenKey(head!, false)
      else if (el?.dataset.in) {
        ref.current
          ?.querySelector<HTMLElement>(`[data-head="${CSS.escape(el.dataset.in)}"]`)
          ?.focus()
      } else used = false
    } else used = false
    if (used) {
      e.preventDefault()
      // the video player would take the arrows for the volume
      e.stopPropagation()
    }
  }

  return (
    <div
      ref={ref}
      data-col="cats"
      onKeyDown={keys}
      className="thin-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-3"
    >
      {t ? (
        <>
          {list.map(([g, n]) => (
            <Row key={g} on={group === g} cat={g} onClick={() => onPick(g)} label={g} n={n} />
          ))}
          {!list.length && (
            <div className="px-3 py-6 text-center text-[12px] text-faint">No category matches.</div>
          )}
        </>
      ) : (
        <>
          <Row on={group === ''} cat="" onClick={() => onPick('')} label="All" n={c.all} strong />
          <Row
            on={group === FAV}
            cat={FAV}
            onClick={() => onPick(FAV)}
            label="Favourites"
            n={c.favN}
            strong
          />
          {c.recN > 0 && (
            <Row
              on={group === RECENT}
              cat={RECENT}
              onClick={() => onPick(RECENT)}
              label="Recently watched"
              n={c.recN}
              strong
            />
          )}
          {c.groups.length > 0 && <div className="mx-2.5 my-2 h-px bg-[var(--line)]" />}
          {entries.map((x) =>
            x.kind === 'cat' ? (
              <Row
                key={x.row.name}
                on={group === x.row.name}
                cat={x.row.name}
                onClick={() => onPick(x.row.name)}
                label={x.row.label}
                n={x.row.n}
              />
            ) : (
              <Heading
                key={`\u0002${x.key}`}
                name={x.key}
                n={x.n}
                open={isOpen(x.key, x.rows)}
                holds={x.rows.some((r) => r.name === group)}
                onToggle={(v) => setOpenKey(x.key, v)}
              >
                {x.rows.map((r) => (
                  <Row
                    key={r.name}
                    on={group === r.name}
                    cat={r.name}
                    in={x.key}
                    onClick={() => onPick(r.name)}
                    label={r.label}
                    title={r.name}
                    n={r.n}
                  />
                ))}
              </Heading>
            )
          )}
        </>
      )}
    </div>
  )
}

const ROW =
  'relative flex h-[34px] w-full items-center gap-2 rounded-[10px] px-2.5 text-left text-[13px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)]'

const Row = memo(function Row({
  on,
  onClick,
  label,
  title,
  n,
  cat,
  in: inside,
  strong
}: {
  on: boolean
  onClick: () => void
  label: string
  title?: string
  n: number
  /** the category this row picks */
  cat: string
  /** the heading it sits under */
  in?: string
  /** All, Favourites, Recent */
  strong?: boolean
}): React.JSX.Element {
  return (
    <button
      data-nav
      data-cat={cat}
      data-in={inside}
      data-on={on || undefined}
      aria-current={on || undefined}
      tabIndex={on ? 0 : -1}
      onClick={onClick}
      title={title ?? label}
      style={{ contentVisibility: 'auto', containIntrinsicSize: '0 34px' }}
      className={clsx(
        ROW,
        on
          ? 'is-sel font-semibold'
          : clsx(
              'hover:bg-[var(--surface-2)] hover:text-[var(--text)]',
              strong ? 'font-medium text-[var(--text)]' : 'text-muted'
            )
      )}
    >
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {n > 0 && (
        <span className={clsx('tnum flex-none text-[11px]', on ? 'text-accent' : 'text-faint')}>
          {n.toLocaleString()}
        </span>
      )}
    </button>
  )
})

/** "UK" over "General", "Sports"…: folds open and shut. */
function Heading({
  name,
  n,
  open,
  holds,
  onToggle,
  children
}: {
  name: string
  n: number
  open: boolean
  /** the chosen category is inside */
  holds: boolean
  onToggle: (open: boolean) => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div>
      <button
        data-nav
        data-head={name}
        data-on={(holds && !open) || undefined}
        tabIndex={holds && !open ? 0 : -1}
        aria-expanded={open}
        onClick={() => onToggle(!open)}
        className={clsx(
          ROW,
          'font-medium',
          holds && !open
            ? 'is-sel'
            : 'text-[var(--text)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
        )}
      >
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="tnum flex-none text-[11px] text-faint">{n.toLocaleString()}</span>
        <ChevronRight
          size={13}
          className={clsx('flex-none text-faint transition-transform', open && 'rotate-90')}
        />
      </button>
      {open && <div className="ml-3 border-l border-[var(--line)] pl-1">{children}</div>}
    </div>
  )
}

/** The folded pane: All, Favourites, Recent, and every category in a pop-out list. */
function Strip({
  c,
  group,
  pick,
  onOpen
}: {
  c: Counts
  group: string
  pick: (g: string) => void
  onOpen: () => void
}): React.JSX.Element {
  const [pop, setPop] = useState(false)
  const [q, setQ] = useState('')
  const wrap = useRef<HTMLDivElement>(null)
  useDismiss(wrap, () => setPop(false))
  const ref = useRef<HTMLDivElement>(null)
  return (
    <div
      ref={ref}
      data-col="cats"
      onKeyDown={(e) => {
        if (pop) return
        let used = stepFocus(ref.current!, e.key)
        if (!used && e.key === 'ArrowRight') used = focusCol('items')
        if (used) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
      className="flex w-[52px] flex-none flex-col items-center gap-1 border-r border-line py-3"
    >
      <RailBtn title="Show categories" onClick={onOpen}>
        <PanelLeftOpen size={17} />
      </RailBtn>
      <div className="my-1 h-px w-6 bg-[var(--line-2)]" />
      <RailBtn title="All" on={group === ''} onClick={() => pick('')}>
        <LayoutGrid size={16} />
      </RailBtn>
      <RailBtn title="Favourites" on={group === FAV} onClick={() => pick(FAV)}>
        <Heart size={16} />
      </RailBtn>
      {c.recN > 0 && (
        <RailBtn title="Recently watched" on={group === RECENT} onClick={() => pick(RECENT)}>
          <Clock size={16} />
        </RailBtn>
      )}
      {c.groups.length > 0 && (
        <div ref={wrap} className="relative">
          <RailBtn
            title={isCat(group) ? `Category: ${group}` : 'Categories'}
            on={isCat(group) || pop}
            onClick={() => setPop(!pop)}
          >
            <ListTree size={16} />
          </RailBtn>
          <AnimatePresence>
            {pop && (
              <motion.div
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -6 }}
                transition={spring}
                className="pop absolute left-[46px] top-0 z-40 flex max-h-[min(560px,70vh)] w-[272px] flex-col overflow-hidden rounded-2xl pt-3"
              >
                <div className="flex flex-none items-center gap-1.5 px-4 pb-2">
                  <span className="eyebrow text-faint">Categories</span>
                  <span className="tnum text-[11px] text-faint">{c.groups.length}</span>
                </div>
                {c.groups.length > 8 && (
                  <Filter
                    q={q}
                    setQ={setQ}
                    autoFocus
                    onDown={() =>
                      wrap.current?.querySelector<HTMLElement>('.pop [data-nav]')?.focus()
                    }
                  />
                )}
                <CatList
                  c={c}
                  group={group}
                  q={q}
                  onPick={(g) => {
                    pick(g)
                    setPop(false)
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}

function RailBtn({
  title,
  on,
  onClick,
  children
}: {
  title: string
  on?: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <button
      data-nav
      data-on={on || undefined}
      data-tip={title}
      aria-label={title}
      onClick={onClick}
      className={clsx(
        'relative grid h-9 w-9 place-items-center rounded-[10px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--accent)]',
        on
          ? 'is-sel text-accent'
          : 'text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
      )}
    >
      {children}
    </button>
  )
}

/** "3 hidden · unlock", which turns into a PIN field. */
export function PinPrompt({ hidden }: { hidden: number }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [pin, setPin] = useState('')
  const [bad, setBad] = useState(false)
  if (!open)
    return (
      <button
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-[var(--text)]"
      >
        <Lock size={13} /> {hidden} hidden {hidden === 1 ? 'category' : 'categories'} · unlock
      </button>
    )
  return (
    <motion.form
      animate={bad ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }}
      transition={{ duration: 0.35 }}
      onSubmit={async (e) => {
        e.preventDefault()
        if (await unlock(pin)) setOpen(false)
        else {
          setBad(true)
          setPin('')
          setTimeout(() => setBad(false), 400)
        }
      }}
      className="flex gap-1.5"
    >
      <input
        autoFocus
        type="password"
        inputMode="numeric"
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
        onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
        placeholder="PIN"
        className={clsx('field h-8 w-full px-2.5 text-[12.5px]', bad && 'border-bad')}
      />
      <Button size="sm" variant="primary" type="submit">
        Unlock
      </Button>
    </motion.form>
  )
}
