import { Info, Play, RotateCcw } from 'lucide-react'
import { useMemo } from 'react'
import type { PItem } from '../../../shared/types'
import { Img } from '../components/ui'
import { resume, usePlayer, type Progress } from '../lib/player'
import { seasonsOf, useSeriesInfo } from '../lib/seriesInfo'
import { openItem, watch } from './actions'
import { Monogram } from './Cards'

type Pick = { item: PItem; why: string; p?: Progress }
function choose(items: PItem[], progress: Progress[], recent: string[]): Pick | null {
  const byId = new Map(items.map((i) => [i.id, i]))
  for (const p of progress) {
    const it = p.section === 'series' ? byId.get(p.id.split(':')[0]) : undefined
    if (it) return { item: it, why: 'Continue watching', p }
  }
  for (const id of recent) {
    const it = byId.get(id)
    if (it) return { item: it, why: 'Watched lately' }
  }
  let best: PItem | undefined
  for (const it of items)
    if (it.logo && (!best || Number(it.rating || 0) > Number(best.rating || 0))) best = it
  return best ? { item: best, why: 'Featured' } : null
}

/**
 * The series at the top of Series: the one being watched, else the last one opened, else the
 * best rated with a poster. Seasons and episodes are a click away without opening its page.
 */
export function FeaturedSeries({ items }: { items: PItem[] }): React.JSX.Element | null {
  const progress = usePlayer((s) => s.progress)
  const recent = usePlayer((s) => s.recent)
  const pick = useMemo(() => choose(items, progress, recent), [items, progress, recent])
  const info = useSeriesInfo(pick?.item ?? null, true)
  if (!pick) return null
  const { item, why, p } = pick
  const seasons = info ? seasonsOf(info) : []
  const first = info?.episodes
    .filter((e) => e.season === seasons[0])
    .sort((a, b) => a.num - b.num)[0]
  const art = info?.cover || item.logo
  const facts = [
    seasons.length && `${seasons.length} season${seasons.length === 1 ? '' : 's'}`,
    info && `${info.episodes.length} episode${info.episodes.length === 1 ? '' : 's'}`,
    item.year,
    item.group
  ].filter(Boolean)
  return (
    <section
      aria-label={`${why}: ${item.name}`}
      className="relative mb-6 mt-2 overflow-hidden rounded-[20px] border border-line bg-[var(--surface)]"
    >
      {art && (
        <Img
          src={art}
          className="pointer-events-none absolute inset-0 h-full w-full scale-125 object-cover opacity-40 blur-2xl"
        />
      )}
      {/* keeps the text readable over the art, in either theme */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--surface)] via-[var(--surface)]/85 to-[var(--surface)]/30" />
      <div className="relative flex gap-6 p-5">
        <button
          onClick={() => openItem(item, 'series')}
          aria-label={`${item.name}: details`}
          className="lift w-[118px] flex-none overflow-hidden rounded-[12px] shadow-[0_14px_30px_-18px_rgba(0,0,0,.8)] ring-1 ring-[var(--line)]"
        >
          <div className="aspect-[2/3] bg-[var(--surface-2)]">
            <Img
              src={item.logo}
              className="h-full w-full object-cover"
              fallback={<Monogram name={item.name} />}
            />
          </div>
        </button>
        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <div className="eyebrow text-accent mb-1">{why}</div>
          <div className="display truncate text-[24px] font-semibold leading-tight">
            {item.name}
          </div>
          <div className="mt-1 truncate text-[12.5px] text-faint">{facts.join(' · ')}</div>
          {info?.plot && (
            <p className="mt-2 line-clamp-2 max-w-[70ch] text-[13px] leading-relaxed text-muted">
              {info.plot}
            </p>
          )}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            {p ? (
              <button
                onClick={() => resume(p)}
                className="press grad-accent inline-flex h-9 items-center gap-2 rounded-[10px] px-3.5 text-[13px] font-semibold text-[var(--on-accent)]"
              >
                <RotateCcw size={14} />
                {p.episode ? `Resume S${p.episode.season} E${p.episode.num}` : 'Resume'}
              </button>
            ) : (
              first && (
                <button
                  onClick={() => watch(item, 'series', first)}
                  className="press grad-accent inline-flex h-9 items-center gap-2 rounded-[10px] px-3.5 text-[13px] font-semibold text-[var(--on-accent)]"
                >
                  <Play size={14} fill="currentColor" />
                  Play S{first.season} E{first.num}
                </button>
              )
            )}
            <button
              onClick={() => openItem(item, 'series')}
              className="press inline-flex h-9 items-center gap-2 rounded-[10px] border border-[var(--line-2)] px-3.5 text-[13px] font-medium hover:bg-[var(--surface-2)]"
            >
              <Info size={14} /> Details
            </button>
            {seasons.length > 1 && (
              <div className="no-scrollbar ml-1 flex min-w-0 gap-1 overflow-x-auto">
                {seasons.map((n) => (
                  <button
                    key={n}
                    title={`Season ${n}`}
                    onClick={() => openItem(item, 'series', n)}
                    className="h-9 flex-none rounded-full border border-line px-3 text-[12.5px] font-medium text-muted transition-colors hover:border-[var(--accent-line)] hover:text-[var(--text)]"
                  >
                    S{n}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
