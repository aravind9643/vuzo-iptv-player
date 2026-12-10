import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Clock, Heart, LayoutGrid, LockOpen, Search } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PSection } from '../../../shared/types'
import { PinPrompt } from '../components/PlayerView'
import { spring } from '../components/ui'
import { FAV, RECENT, player, usePlayer } from '../lib/player'
import { locked, relock, useSettings } from '../lib/settings'

/** A row of category chips, with every category one click away in a searchable popover. */
export function Categories({ section, compact }: { section: PSection; compact?: boolean }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const group = usePlayer((s) => s.group)
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const sec = lib.sections[section]
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const pinSet = useSettings((s) => !!s.pinHash)
  const unlocked = useSettings((s) => s.unlocked)
  const [open, setOpen] = useState(false)
  const { groups, hidden, all } = useMemo(() => {
    const counts = new Map<string, number>()
    let all = 0
    for (const i of sec?.items ?? []) if (!locked(i.group)) { counts.set(i.group, (counts.get(i.group) ?? 0) + 1); all++ }
    const gs = sec?.groups ?? []
    return { all, hidden: gs.filter((g) => locked(g)).length, groups: gs.filter((g) => !locked(g)).map((g) => [g, counts.get(g) ?? 0] as const) }
  }, [sec, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const ids = useMemo(() => new Set((sec?.items ?? []).map((i) => i.id)), [sec])
  const favN = favs.filter((f) => ids.has(f)).length
  const recN = recent.filter((f) => ids.has(f)).length
  const pick = (g: string): void => player.set({ group: g })
  const shown = groups.slice(0, compact ? 0 : 14)
  const custom = group && group !== FAV && group !== RECENT && !shown.some(([g]) => g === group)
  const strip = useRef<HTMLDivElement>(null)
  useEffect(() => { strip.current?.querySelector('[data-on]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }) }, [group])

  return (
    <div className="relative flex flex-none items-center gap-2 px-5 py-3">
      <div ref={strip} className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [mask-image:linear-gradient(90deg,#000_92%,transparent)]">
        <Chip on={group === ''} onClick={() => pick('')} icon={<LayoutGrid size={13} />} label="All" n={all} />
        <Chip on={group === FAV} onClick={() => pick(FAV)} icon={<Heart size={13} />} label="Favourites" n={favN} />
        {recN > 0 && <Chip on={group === RECENT} onClick={() => pick(RECENT)} icon={<Clock size={13} />} label="Recent" n={recN} />}
        {(shown.length > 0 || custom) && <span className="mx-1 h-5 w-px flex-none bg-[var(--line-2)]" />}
        {custom && <Chip on onClick={() => {}} label={group} n={groups.find(([g]) => g === group)?.[1] ?? 0} />}
        {shown.map(([g, n]) => <Chip key={g} on={group === g} onClick={() => pick(g)} label={g} n={n} />)}
      </div>
      {groups.length > 0 && (
        <button onClick={() => setOpen(!open)} className={clsx('flex h-8 flex-none items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-medium ring-1 transition-colors', open ? 'bg-[var(--accent-soft)] text-[var(--accent)] ring-[var(--accent)]/40' : 'text-muted ring-line hover:text-[var(--text)]')}>
          {groups.length} categories <ChevronDown size={13} />
        </button>
      )}
      {pinSet && (hidden > 0 || unlocked) && (
        <div className="flex-none text-[12px]">
          {unlocked ? <button onClick={relock} className="inline-flex items-center gap-1.5 text-muted hover:text-[var(--text)]"><LockOpen size={13} /> Lock</button> : <PinPrompt hidden={hidden} />}
        </div>
      )}
      <AnimatePresence>{open && <Popover groups={groups} group={group} close={() => setOpen(false)} />}</AnimatePresence>
    </div>
  )
}

function Chip({ on, onClick, label, n, icon }: { on: boolean; onClick: () => void; label: string; n: number; icon?: React.ReactNode }): React.JSX.Element {
  return (
    <button data-on={on || undefined} onClick={onClick} className={clsx('relative flex h-8 flex-none items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-[12.5px] font-medium transition-colors', on ? 'text-[#1b0d06]' : 'bg-panel2 text-muted ring-1 ring-line hover:text-[var(--text)]')}>
      {on && <motion.span layoutId="chip" transition={spring} className="absolute inset-0 rounded-full bg-[var(--text)]" />}
      {icon && <span className="relative">{icon}</span>}
      <span className="relative max-w-[180px] truncate">{label}</span>
      <span className={clsx('tnum relative text-[11px]', on ? 'opacity-60' : 'text-faint')}>{n.toLocaleString()}</span>
    </button>
  )
}

function Popover({ groups, group, close }: { groups: (readonly [string, number])[]; group: string; close: () => void }): React.JSX.Element {
  const [q, setQ] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const f = (e: MouseEvent): void => { if (!ref.current?.contains(e.target as Node)) close() }
    const k = (e: KeyboardEvent): void => void (e.key === 'Escape' && close())
    const t = setTimeout(() => window.addEventListener('mousedown', f))
    window.addEventListener('keydown', k)
    return () => { clearTimeout(t); window.removeEventListener('mousedown', f); window.removeEventListener('keydown', k) }
  }, [close])
  const t = q.trim().toLowerCase()
  const list = t ? groups.filter(([g]) => g.toLowerCase().includes(t)) : groups
  return (
    <motion.div ref={ref} initial={{ opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }} transition={spring}
      className="solid absolute right-5 top-[52px] z-40 flex max-h-[min(560px,70vh)] w-[min(720px,calc(100%-40px))] origin-top-right flex-col overflow-hidden rounded-2xl shadow-[0_30px_70px_-20px_rgba(0,0,0,.75)]">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Search size={15} className="text-faint" />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Find among ${groups.length} categories`} className="flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-faint" />
      </div>
      <div className="grid min-h-0 grid-cols-2 gap-1 overflow-auto p-2 md:grid-cols-3">
        {list.map(([g, n]) => (
          <button key={g} onClick={() => { player.set({ group: g }); close() }} className={clsx('flex items-center gap-2 rounded-xl px-3 py-2 text-left text-[12.5px] transition-colors', g === group ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent)]' : 'text-muted hover:bg-panel2 hover:text-[var(--text)]')}>
            <span className="min-w-0 flex-1 truncate">{g}</span>
            <span className="tnum flex-none text-[11px] text-faint">{n.toLocaleString()}</span>
          </button>
        ))}
        {!list.length && <div className="col-span-full py-8 text-center text-[12.5px] text-faint">No categories match.</div>}
      </div>
    </motion.div>
  )
}
