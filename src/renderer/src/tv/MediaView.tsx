import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ArrowDownUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { PItem, PSection } from '../../../shared/types'
import { PosterGrid } from '../components/PlayerView'
import { useDebounced } from '../components/ui'
import { FAV, RECENT, player, usePlayer, visible } from '../lib/player'
import { useSettings } from '../lib/settings'
import { Categories } from './Categories'
import { DetailsPage } from './DetailsPage'
import { Screen } from './Screen'

type Sort = 'default' | 'name' | 'year' | 'rating'
const SORTS: [Sort, string][] = [['default', 'Playlist order'], ['name', 'Name A–Z'], ['year', 'Newest first'], ['rating', 'Top rated']]
export function sortItems(items: PItem[], s: Sort): PItem[] {
  if (s === 'default') return items
  const a = [...items]
  if (s === 'name') return a.sort((x, y) => x.name.localeCompare(y.name))
  if (s === 'year') return a.sort((x, y) => Number(y.year || 0) - Number(x.year || 0))
  return a.sort((x, y) => Number(y.rating || 0) - Number(x.rating || 0))
}

/** Movies / Series: categories · poster grid; details and playback take the whole area. */
export function MediaView({ section }: { section: PSection }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const group = usePlayer((s) => s.group)
  const q = useDebounced(usePlayer((s) => s.q))
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const playing = usePlayer((s) => s.playing)
  const details = usePlayer((s) => s.details)
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const [sort, setSort] = useState<Sort>(() => (localStorage.getItem('tv.sort') as Sort) || 'default')
  const items = useMemo(() => sortItems(visible(lib, section, group, q, favs, recent), sort), [lib, section, group, q, favs, recent, sort, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps

  if (playing && playing.section === section)
    return (
      <div className="flex h-full flex-col bg-black">
        <div className="flex h-11 flex-none items-center gap-3 px-3">
          <button onClick={() => player.set({ playing: null })} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-white/85 hover:bg-white/10">
            <ArrowLeft size={14} /> Back
          </button>
          <span className="truncate text-[13px] text-white/60">{playing.episode ? `${playing.item.name} · S${playing.episode.season} E${playing.episode.num}` : playing.item.name}</span>
        </div>
        <div className="min-h-0 flex-1"><Screen /></div>
      </div>
    )
  const label = group === '' ? 'All items' : group === FAV ? 'Favourites' : group === RECENT ? 'Recently viewed' : group
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <AnimatePresence>
        {details && (
          <>
            <motion.div key="dim" className="absolute inset-0 z-20 bg-black/55 backdrop-blur-[2px]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => player.set({ details: null })} />
            <motion.aside key="sheet" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', stiffness: 320, damping: 36 }}
              className="absolute inset-y-0 right-0 z-30 w-[min(880px,94%)] overflow-hidden border-l border-line bg-[var(--bg)] shadow-[-30px_0_80px_-20px_rgba(0,0,0,.8)]">
              <DetailsPage />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <Categories section={section} />
      <div className="min-h-0 flex-1">
        <PosterGrid
          items={items}
          section={section}
          favs={favs}
          head={
            <div className="flex items-center gap-3">
              <div className="min-w-0">
                <div className="truncate text-[17px] font-semibold">{label}</div>
                <div className="tnum text-[12px] text-faint">{items.length.toLocaleString()} items{q ? ` matching “${q}”` : ''}</div>
              </div>
              <label className="ml-auto flex flex-none items-center gap-1.5 rounded-lg bg-panel2 px-2.5 py-1.5 text-[12px] text-muted ring-1 ring-line">
                <ArrowDownUp size={13} />
                <select value={sort} onChange={(e) => { setSort(e.target.value as Sort); localStorage.setItem('tv.sort', e.target.value) }} className="bg-transparent outline-none">
                  {SORTS.map(([v, l]) => <option key={v} value={v} className="bg-[var(--panel-solid)]">{l}</option>)}
                </select>
              </label>
            </div>
          }
        />
      </div>
    </div>
  )
}
