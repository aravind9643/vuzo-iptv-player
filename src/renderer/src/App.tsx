import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { runCheck } from './lib/actions'
import { getState, setState, useStore, type View } from './lib/store'
import { player, usePlayer } from './lib/player'
import { Rail, TopBar } from './tv/Shell'
import { AddPlaylist } from './tv/AddPlaylist'
import { LiveView } from './tv/LiveView'
import { MediaView } from './tv/MediaView'
import { Collection, Dashboard, GuideView, Welcome } from './tv/Home'
import { go, goBack } from './tv/nav'
import { AccountView } from './components/AccountView'
import { BatchView } from './components/BatchView'
import { Composer, StatusLine } from './components/Composer'
import { CopyDialog, PlaylistDialog } from './components/Dialogs'
import { HistoryView } from './components/HistoryView'
import { Palette } from './components/Palette'
import { DownloadsView } from './components/DownloadsView'
import { SettingsView } from './components/SettingsView'
import { Toasts } from './components/Shell'
import { StreamDialog, StreamsView } from './components/StreamsView'

function CheckPage(): React.JSX.Element {
  const type = useStore((s) => s.result?.type)
  return (
    <div className="mx-auto max-w-[1280px] px-8 py-8">
      <Composer />
      <StatusLine />
      <AnimatePresence mode="wait">
        <motion.div
          key={type ?? 'none'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {type === 'batch' && <BatchView />}
          {type === 'account' && <AccountView />}
          {type === 'streams' && <StreamsView />}
        </motion.div>
      </AnimatePresence>
    </div>
  )
}

const PLAYLIST: View[] = ['dashboard', 'live', 'movies', 'series', 'guide', 'search', 'favorites', 'recent', 'player']

function Page({ view }: { view: View }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)
  if (PLAYLIST.includes(view)) {
    if (!lib) return <Welcome />
    if (view === 'live' && lib.sections.live) return <LiveView />
    if (view === 'guide' && lib.sections.live) return <GuideView />
    if ((view === 'movies' || view === 'series') && lib.sections[view]) return <MediaView section={view} />
    if (view === 'search' || view === 'favorites' || view === 'recent') return <Collection kind={view} />
    return <Dashboard />
  }
  const page = view === 'check' ? <CheckPage /> : view === 'downloads' ? <DownloadsView /> : view === 'settings' ? <SettingsView /> : <HistoryView />
  return <div className="h-full overflow-auto">{page}</div>
}

export default function App(): React.JSX.Element {
  const view = useStore((s) => s.view)
  const lib = usePlayer((s) => s.lib)
  const loading = usePlayer((s) => s.loading)
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      const busy = getState().dialog || player.get().adding || player.get().palette
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && getState().view === 'check') {
        e.preventDefault()
        void runCheck()
      } else if (e.key === 'Escape' && getState().status?.stop && !getState().dialog) getState().status!.stop!()
      else if (e.key === 'Escape' && !typing && !busy && (player.get().details || (player.get().playing && player.get().playing!.section !== 'live'))) goBack()
      else if (e.altKey && e.key === 'ArrowLeft') goBack()
      else if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && !busy) {
        const to: Record<string, View> = { d: 'dashboard', l: 'live', m: 'movies', s: 'series', g: 'guide', f: 'favorites', r: 'recent', h: 'history' }
        if (to[e.key]) go(to[e.key])
        if (e.key === '/') {
          e.preventDefault()
          document.getElementById('gq')?.focus()
        }
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])
  // a section the new playlist doesn't have: back to the dashboard
  useEffect(() => {
    const need = { live: 'live', guide: 'live', movies: 'movies', series: 'series' } as const
    const v = view as keyof typeof need
    if (lib && need[v] && !lib.sections[need[v]]) setState({ view: 'dashboard' })
  }, [lib, view])

  return (
    <div className="ambient relative h-screen overflow-hidden">
      <Rail />
      <div className="flex h-full flex-col pl-[72px]">
        <TopBar />
        <main className="relative min-h-0 flex-1 overflow-hidden rounded-tl-2xl border-l border-t border-line bg-[var(--bg-2)]/50">
          {loading && lib && <motion.div className="absolute inset-x-0 top-0 z-20 h-0.5 origin-left bg-[var(--accent)]" initial={{ scaleX: 0 }} animate={{ scaleX: [0, 0.7, 0.9] }} transition={{ duration: 6 }} />}
          <AnimatePresence mode="wait">
            <motion.div
              key={PLAYLIST.includes(view) && !lib ? 'welcome' : view}
              className="h-full"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <Page view={view} />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CopyDialog />
      <PlaylistDialog />
      <StreamDialog />
      <AddPlaylist />
      <Palette />
      <Toasts />
    </div>
  )
}
