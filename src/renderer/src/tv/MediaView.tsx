import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownUp, ArrowLeft, Clapperboard, Heart } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PItem, PSection } from '../../../shared/types'
import { Empty, Seg } from '../components/ui'
import { POSTER_W, setAppearance, useAppearance, type PosterSize } from '../lib/appearance'
import { useDebounced, useViewport } from '../lib/hooks'
import { FAV, RECENT, player, usePlayer, visible } from '../lib/player'
import { useSettings } from '../lib/settings'
import { ContinueCard, Poster } from './Cards'
import { Categories } from './Categories'
import { DetailsPage } from './DetailsPage'
import { FeaturedSeries } from './Featured'
import { focusCol } from './listNav'
import { Screen } from './Screen'

type Sort = 'default' | 'name' | 'year' | 'rating'
const SORTS: [Sort, string][] = [
  ['default', 'Playlist order'],
  ['name', 'Name A–Z'],
  ['year', 'Newest first'],
  ['rating', 'Top rated']
]
function sortItems(items: PItem[], s: Sort): PItem[] {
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
  const [sort, setSort] = useState<Sort>(
    () => (localStorage.getItem('tv.sort') as Sort) || 'default'
  )
  const items = useMemo(
    () => sortItems(visible(lib, section, group, q, favs, recent), sort),
    // the lock settings change what visible() returns
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lib, section, group, q, favs, recent, sort, lockKey]
  )

  if (playing && playing.section === section)
    return (
      <div className="fade-in flex h-full flex-col bg-black">
        <div className="flex h-11 flex-none items-center gap-3 px-3">
          <button
            onClick={() => player.set({ playing: null })}
            className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] font-medium text-white/85 hover:bg-white/10"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <span className="truncate text-[13px] text-white/60">
            {playing.episode
              ? `${playing.item.name} · S${playing.episode.season} E${playing.episode.num}`
              : playing.item.name}
          </span>
        </div>
        <div className="min-h-0 flex-1">
          <Screen />
        </div>
      </div>
    )
  const label =
    group === ''
      ? section === 'movies'
        ? 'All films'
        : 'All series'
      : group === FAV
        ? 'Favourites'
        : group === RECENT
          ? 'Recently watched'
          : group
  return (
    <div className="relative flex h-full min-h-0">
      <Categories section={section} />
      <div className="page-in min-w-0 flex-1">
        <PosterGrid
          items={items}
          section={section}
          favs={favs}
          group={group}
          hero={
            section === 'series' && group === '' && !q && items.length > 0 ? (
              <FeaturedSeries items={items} />
            ) : null
          }
          head={
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="display truncate text-[20px] font-semibold">{label}</div>
                <div className="tnum text-[12px] text-faint">
                  {items.length.toLocaleString()} {section === 'movies' ? 'films' : 'series'}
                  {q ? ` matching “${q}”` : ''}
                </div>
              </div>
              <SizeSeg />
              <label className="field flex h-9 flex-none items-center gap-1.5 rounded-[10px] px-2.5 text-[12.5px] text-muted">
                <ArrowDownUp size={13} />
                <select
                  value={sort}
                  onChange={(e) => {
                    setSort(e.target.value as Sort)
                    localStorage.setItem('tv.sort', e.target.value)
                  }}
                  className="bg-transparent text-[var(--text)] outline-none"
                >
                  {SORTS.map(([v, l]) => (
                    <option key={v} value={v} className="bg-[var(--surface)]">
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          }
        />
      </div>
      <AnimatePresence>
        {details && (
          <motion.div
            key="details"
            initial={{ opacity: 0, scale: 0.985 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 z-30 bg-[var(--bg)]"
          >
            <DetailsPage key={details.item.id} open={details} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function SizeSeg(): React.JSX.Element {
  const size = useAppearance((a) => a.poster)
  return (
    <Seg
      label="Poster size"
      size="sm"
      value={size}
      onChange={(v: PosterSize) => setAppearance({ poster: v })}
      options={[
        { v: 's', label: <GridIcon n={4} />, title: 'Small posters' },
        { v: 'm', label: <GridIcon n={3} />, title: 'Medium posters' },
        { v: 'l', label: <GridIcon n={2} />, title: 'Large posters' }
      ]}
    />
  )
}
const GridIcon = ({ n }: { n: number }): React.JSX.Element => (
  <span
    className="grid h-3.5 w-3.5 gap-[1.5px] py-px"
    style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
  >
    {Array.from({ length: n * 2 }, (_, i) => (
      <span key={i} className="rounded-[1px] bg-current" />
    ))}
  </span>
)

const PAD = 28
const GAP = 18
/** Films and series as posters; only the rows on screen are drawn. */
function PosterGrid({
  items,
  section,
  favs,
  group,
  head,
  hero
}: {
  items: PItem[]
  section: PSection
  favs: string[]
  group: string
  head: React.ReactNode
  /** a featured card between the header and the posters */
  hero?: React.ReactNode
}): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const size = useAppearance((a) => a.poster)
  const progress = usePlayer((s) => s.progress)
  const lib = usePlayer((s) => s.lib)!
  const favSet = useMemo(() => new Set(favs), [favs])
  const target = POSTER_W[size]
  const [gridTop, setGridTop] = useState(80)
  const vp = useViewport(ref, 40)
  const inner = Math.max(200, vp.w - PAD * 2)
  const cols = Math.max(2, Math.floor((inner + GAP) / (target + GAP)))
  const cardW = (inner - GAP * (cols - 1)) / cols
  const rowH = Math.round(cardW * 1.5 + 64)
  const rows = Math.ceil(items.length / cols)
  const r0 = Math.max(0, Math.floor((vp.top - gridTop) / rowH) - 2)
  const r1 = Math.min(rows, Math.ceil((vp.top - gridTop + vp.h) / rowH) + 2)
  const cont = progress.filter((p) => p.section === section)
  const byId = useMemo(
    () => new Map((lib.sections[section]?.items ?? []).map((i) => [i.id, i])),
    [lib, section]
  )
  const pct = useMemo(() => new Map(progress.map((p) => [p.id, p.pos / p.dur])), [progress])

  // where the grid starts below the header and the Continue row
  const hasCont = cont.length > 0
  const hasHero = !!hero
  useEffect(() => {
    const box = ref.current
    const grid = gridRef.current
    if (!box || !grid) return
    const ro = new ResizeObserver(() => setGridTop(grid.offsetTop))
    for (const c of box.children) if (c !== grid) ro.observe(c)
    return () => ro.disconnect()
  }, [hasCont, hasHero])
  useEffect(() => {
    ref.current?.scrollTo({ top: 0 })
  }, [items])

  // arrow keys move between posters; one that isn't drawn yet gets focus once it is
  const pending = useRef<number | null>(null)
  useEffect(() => {
    if (pending.current === null) return
    const el = ref.current?.querySelector<HTMLElement>(`[data-idx="${pending.current}"] [data-nav]`)
    if (!el) return
    pending.current = null
    el.focus({ preventScroll: true })
  })
  const onKey = (e: React.KeyboardEvent): void => {
    const t = e.target as HTMLElement
    if (!t.matches('[data-nav]')) return
    const at = Number(t.closest<HTMLElement>('[data-idx]')?.dataset.idx ?? -1)
    if (at < 0) return
    const page = Math.max(1, Math.floor(vp.h / rowH)) * cols
    let next: number
    switch (e.key) {
      case 'ArrowRight':
        next = at + 1
        break
      case 'ArrowLeft':
        if (at % cols === 0) {
          if (focusCol('cats')) {
            e.preventDefault()
            e.stopPropagation()
          }
          return
        }
        next = at - 1
        break
      case 'ArrowDown':
        next = at + cols
        break
      case 'ArrowUp':
        next = at - cols
        break
      case 'PageDown':
        next = at + page
        break
      case 'PageUp':
        next = at - page
        break
      case 'Home':
        next = 0
        break
      case 'End':
        next = items.length - 1
        break
      default:
        return
    }
    // the player and the page would take these otherwise
    e.preventDefault()
    e.stopPropagation()
    if (next < 0 && e.key === 'ArrowUp') return
    next = Math.min(items.length - 1, Math.max(0, next))
    const box = ref.current!
    const head = (box.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0
    const top = gridTop + Math.floor(next / cols) * rowH
    if (top - head < box.scrollTop) box.scrollTop = top - head
    else if (top + rowH > box.scrollTop + box.clientHeight)
      box.scrollTop = top + rowH - box.clientHeight
    const el = box.querySelector<HTMLElement>(`[data-idx="${next}"] [data-nav]`)
    if (el) el.focus({ preventScroll: true })
    else pending.current = next
  }

  return (
    <div
      ref={ref}
      data-col="items"
      onKeyDown={onKey}
      className="h-full overflow-y-auto"
      style={{ paddingInline: PAD }}
    >
      <div className="frost sticky top-0 z-10 -mx-7 px-7 pb-3 pt-4">{head}</div>
      {hero}
      {cont.length > 0 && (
        <div className="pb-4 pt-2">
          <div className="eyebrow mb-2.5 text-faint">Continue watching</div>
          <div className="no-scrollbar -mx-7 flex gap-4 overflow-x-auto px-7 pb-2">
            {cont.map((p) => {
              const it = byId.get(p.id.split(':')[0])
              return it ? <ContinueCard key={p.id} p={p} item={it} /> : null
            })}
          </div>
        </div>
      )}
      <div ref={gridRef}>
        {!items.length ? (
          group === FAV ? (
            <Empty
              icon={<Heart size={26} />}
              title="No favourites yet"
              text={`Click the ♥ on a ${section === 'movies' ? 'film' : 'series'} to keep it here.`}
            />
          ) : (
            <Empty
              icon={<Clapperboard size={26} />}
              title="Nothing here"
              text="Try another category, or clear the search."
            />
          )
        ) : (
          <div className="relative" style={{ height: rows * rowH }}>
            {items.slice(r0 * cols, r1 * cols).map((it, k) => {
              const n = r0 * cols + k
              return (
                <div
                  key={it.id}
                  data-idx={n}
                  className="absolute"
                  style={{
                    top: Math.floor(n / cols) * rowH,
                    left: (n % cols) * (cardW + GAP),
                    width: cardW
                  }}
                >
                  <Poster
                    item={it}
                    section={section}
                    fav={favSet.has(it.id)}
                    progress={pct.get(it.id)}
                  />
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
