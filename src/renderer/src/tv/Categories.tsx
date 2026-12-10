import { Clock, Heart, LockOpen, Search, X, LayoutList } from 'lucide-react'
import clsx from 'clsx'
import { motion } from 'motion/react'
import { useMemo, useState } from 'react'
import type { PSection } from '../../../shared/types'
import { PinPrompt } from '../components/PlayerView'
import { spring } from '../components/ui'
import { FAV, RECENT, player, usePlayer } from '../lib/player'
import { locked, relock, useSettings } from '../lib/settings'

const TITLE: Record<PSection, string> = { live: 'Live TV Categories', movies: 'Movie Categories', series: 'Series Categories' }

/** Left column: the section's categories with counts, favourites and recently viewed. */
export function Categories({ section }: { section: PSection }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const group = usePlayer((s) => s.group)
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const sec = lib.sections[section]
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const pinSet = useSettings((s) => !!s.pinHash)
  const unlocked = useSettings((s) => s.unlocked)
  const [q, setQ] = useState('')
  const [find, setFind] = useState(false)
  const { groups, hidden, all } = useMemo(() => {
    const counts = new Map<string, number>()
    let all = 0
    for (const i of sec?.items ?? []) if (!locked(i.group)) { counts.set(i.group, (counts.get(i.group) ?? 0) + 1); all++ }
    const t = q.trim().toLowerCase()
    const gs = sec?.groups ?? []
    return {
      all,
      hidden: gs.filter((g) => locked(g)).length,
      groups: gs.filter((g) => !locked(g) && (!t || g.toLowerCase().includes(t))).map((g) => [g, counts.get(g) ?? 0] as const)
    }
  }, [sec, q, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const ids = useMemo(() => new Set((sec?.items ?? []).map((i) => i.id)), [sec])
  const favN = favs.filter((f) => ids.has(f)).length
  const recN = recent.filter((f) => ids.has(f)).length

  return (
    <aside className="flex w-[260px] flex-none flex-col border-r border-line bg-[var(--bg-2)]/40">
      <div className="flex h-12 flex-none items-center gap-2 px-4">
        {find ? (
          <div className="flex h-8 flex-1 items-center gap-2 rounded-lg bg-panel2 px-2.5 ring-1 ring-line focus-within:ring-[var(--accent)]/60">
            <Search size={13} className="text-faint" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Escape' && (setQ(''), setFind(false))} placeholder="Find a category" className="min-w-0 flex-1 bg-transparent text-[12.5px] outline-none" />
            <button onClick={() => (setQ(''), setFind(false))} className="text-faint hover:text-muted"><X size={13} /></button>
          </div>
        ) : (
          <>
            <span className="flex-1 truncate text-[14px] font-semibold">{TITLE[section]}</span>
            <button title="Find a category" onClick={() => setFind(true)} className="rounded-lg p-1.5 text-faint hover:bg-panel2 hover:text-[var(--text)]"><Search size={15} /></button>
          </>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-3">
        <Row on={group === ''} onClick={() => player.set({ group: '' })} label="All items" n={all} icon={<LayoutList size={14} />} />
        <Row on={group === FAV} onClick={() => player.set({ group: FAV })} label="Favourites" n={favN} icon={<Heart size={14} />} />
        <Row on={group === RECENT} onClick={() => player.set({ group: RECENT })} label="Recently viewed" n={recN} icon={<Clock size={14} />} />
        <div className="mx-2 my-2 border-t border-line" />
        {groups.map(([g, n]) => <Row key={g} on={group === g} onClick={() => player.set({ group: g })} label={g} n={n} />)}
        {!groups.length && <div className="px-3 py-6 text-center text-[12px] text-faint">No categories match.</div>}
      </div>
      {pinSet && (hidden > 0 || unlocked) && (
        <div className="border-t border-line px-4 py-2.5">
          {unlocked ? (
            <button onClick={relock} className="inline-flex items-center gap-1.5 text-[12px] text-muted hover:text-[var(--text)]"><LockOpen size={13} /> Unlocked · lock again</button>
          ) : <PinPrompt hidden={hidden} />}
        </div>
      )}
      {lib.note && <div className="border-t border-line px-4 py-2 text-[11px] text-faint">{lib.note}</div>}
    </aside>
  )
}

function Row({ on, onClick, label, n, icon }: { on: boolean; onClick: () => void; label: string; n: number; icon?: React.ReactNode }): React.JSX.Element {
  return (
    <button onClick={onClick} className={clsx('relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[13px] transition-colors', on ? 'font-semibold text-[var(--accent)]' : 'text-muted hover:bg-panel2 hover:text-[var(--text)]')}>
      {on && <motion.span layoutId="catpill" transition={spring} className="absolute inset-0 rounded-xl bg-[var(--accent-soft)]" />}
      {icon && <span className="relative flex-none">{icon}</span>}
      <span className="relative min-w-0 flex-1 truncate">{label}</span>
      <span className={clsx('tnum relative flex-none rounded-md px-1.5 text-[11px]', on ? 'bg-[var(--accent)]/20' : 'text-faint')}>{n.toLocaleString()}</span>
    </button>
  )
}
