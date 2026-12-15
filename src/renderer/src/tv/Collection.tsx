import { Clock, Heart, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { PItem, PSection } from '../../../shared/types'
import { Empty, Seg } from '../components/ui'
import { useDebounced } from '../lib/hooks'
import { lname, usePlayer, visible } from '../lib/player'
import { useSettings } from '../lib/settings'
import { useLookup } from './actions'
import { LiveCard, Poster } from './Cards'

type Tab = 'all' | PSection
const NAMES: Record<PSection, string> = { live: 'Live TV', movies: 'Movies', series: 'Series' }

/** Favourites, recently watched, or search results across the open playlist. */
export function Collection({
  kind
}: {
  kind: 'favorites' | 'recent' | 'search'
}): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)!
  const favs = usePlayer((s) => s.favs)
  const recent = usePlayer((s) => s.recent)
  const q = useDebounced(
    usePlayer((s) => s.q),
    200
  )
  const lockKey = useSettings((s) => `${s.pinHash}|${s.unlocked}|${s.lockWords}`)
  const [tab, setTab] = useState<Tab>('all')
  const find = useLookup()
  const favSet = useMemo(() => new Set(favs), [favs])
  const groups = useMemo(() => {
    const out: Record<PSection, PItem[]> = { live: [], movies: [], series: [] }
    const t = q.trim().toLowerCase()
    if (kind === 'search') {
      if (t.length >= 2)
        for (const s of ['live', 'movies', 'series'] as PSection[])
          out[s] = visible(lib, s, '', t, [], []).slice(0, 200)
    } else
      for (const id of kind === 'favorites' ? favs : recent) {
        const e = find(id)
        if (e && (!t || lname(e.item).includes(t))) out[e.section].push(e.item)
      }
    return out
  }, [kind, lib, favs, recent, q, lockKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const total = groups.live.length + groups.movies.length + groups.series.length
  const present = (['live', 'movies', 'series'] as PSection[]).filter((s) => groups[s].length)
  const shown = tab === 'all' || !groups[tab].length ? present : [tab]
  const title = {
    favorites: 'All favourites',
    recent: 'Watch history',
    search: q.trim() ? `Results for “${q.trim()}”` : 'Search'
  }[kind]
  const Icon = { favorites: Heart, recent: Clock, search: Search }[kind]

  return (
    <div className="page-in h-full overflow-y-auto px-8 pb-12 pt-4">
      <div className="mb-6 flex flex-wrap items-end gap-4">
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <div className="grad-accent grid h-12 w-12 flex-none place-items-center rounded-2xl text-[var(--on-accent)]">
            <Icon size={21} />
          </div>
          <div className="min-w-0">
            <h1 className="display truncate text-[26px] font-semibold leading-tight">{title}</h1>
            <div className="tnum text-[13px] text-faint">
              {total.toLocaleString()} {total === 1 ? 'item' : 'items'} in {lib.title}
            </div>
          </div>
        </div>
        {present.length > 1 && (
          <Seg
            label="Show"
            value={tab}
            onChange={setTab}
            options={[
              { v: 'all' as Tab, label: 'All' },
              ...present.map((s) => ({
                v: s as Tab,
                label: (
                  <>
                    {NAMES[s]}{' '}
                    <span className="tnum text-[11px] text-faint">{groups[s].length}</span>
                  </>
                )
              }))
            ]}
          />
        )}
      </div>
      {kind === 'search' && q.trim().length < 2 ? (
        <Empty
          icon={<Search size={26} />}
          title="Search everything"
          text="Type in the search box above to find channels, films and series in this playlist."
        />
      ) : !total ? (
        <Empty
          icon={<Icon size={26} />}
          title={
            kind === 'search'
              ? 'Nothing matches'
              : kind === 'favorites'
                ? 'No favourites yet'
                : 'Nothing watched yet'
          }
          text={
            kind === 'search'
              ? 'Try fewer letters, or another spelling.'
              : kind === 'favorites'
                ? 'Press ♥ on a channel, film or series to keep it here.'
                : 'Channels, films and series you open show up here.'
          }
        />
      ) : (
        <div className="space-y-10">
          {shown.map((s) => (
            <section key={s}>
              {shown.length > 1 && (
                <h2 className="display mb-3.5 text-[17px] font-semibold">
                  {NAMES[s]}{' '}
                  <span className="tnum text-[12.5px] font-normal text-faint">
                    {groups[s].length}
                  </span>
                </h2>
              )}
              {s === 'live' ? (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
                  {(tab === 'live' ? groups.live : groups.live.slice(0, 60)).map((i) => (
                    <LiveCard key={i.id} item={i} wide />
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-x-4 gap-y-6">
                  {groups[s].map((i) => (
                    <Poster key={i.id} item={i} section={s} fav={favSet.has(i.id)} />
                  ))}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
