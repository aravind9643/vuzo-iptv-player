import { motion } from 'motion/react'
import { Download as DownloadIcon, Tv } from 'lucide-react'
import { NowNext } from '../components/PlayerView'
import { Spinner } from '../components/ui'
import { VideoPlayer } from '../components/VideoPlayer'
import { download, saveProgress, step, usePlayer } from '../lib/player'
import { toast } from '../lib/store'

/** The video area: what's playing, or an idle hint. */
export function Screen({ idle = 'Pick a channel to start watching' }: { idle?: string }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)
  const playing = usePlayer((s) => s.playing)
  const externals = usePlayer((s) => s.externals)
  if (!playing)
    return (
      <div className="grid h-full place-items-center bg-black">
        <div className="text-center">
          <motion.div animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 3, ease: 'easeInOut' }} className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-brand-1/30 to-brand-2/30">
            <Tv size={28} className="text-white/80" />
          </motion.div>
          <div className="text-[14px] font-medium text-white/85">{idle}</div>
          <div className="mt-1 text-[12px] text-white/45">type a channel number, or press Ctrl+K to search everything</div>
        </div>
      </div>
    )
  if (!playing.url) return <div className="grid h-full place-items-center bg-black text-white/60"><Spinner className="h-8 w-8" /></div>
  const zapping = playing.section === 'live' && !playing.catchup
  const canStep = zapping || (!playing.episode && playing.section !== 'series')
  const sub = playing.catchup ? `${playing.item.name} · from the archive` : playing.episode ? `${playing.item.name} · S${playing.episode.season} E${playing.episode.num}` : playing.item.group
  return (
    <div className="relative h-full bg-black">
      <VideoPlayer
        key={playing.url}
        url={playing.url}
        title={playing.catchup?.title || playing.episode?.title || playing.item.name}
        sub={sub}
        live={zapping}
        logo={playing.item.logo}
        onPrev={canStep ? () => step(-1) : undefined}
        onNext={canStep ? () => step(1) : undefined}
        onProgress={saveProgress}
        extra={[
          ...(!zapping && !playing.catchup
            ? [<button key="dl" title="Download" onClick={() => void download(playing.item, playing.episode)} className="grid h-9 w-9 place-items-center rounded-xl text-white/90 hover:bg-white/15"><DownloadIcon size={17} /></button>]
            : []),
          ...externals.map((app) => (
            <button key={app} title={`Open in ${app.toUpperCase()}`} onClick={async () => { const r = await window.api.player.external(app, playing.url, playing.item.name); toast(r.error || `Opened in ${app.toUpperCase()}`, r.error ? 'bad' : 'ok') }} className="grid h-9 place-items-center rounded-xl px-2 text-[11px] font-bold text-white/90 hover:bg-white/15">
              {app.toUpperCase()}
            </button>
          ))
        ]}
      >
        {zapping && lib && (lib.kind !== 'm3u' || lib.epgUrl) ? <NowNext item={playing.item} /> : null}
      </VideoPlayer>
    </div>
  )
}
