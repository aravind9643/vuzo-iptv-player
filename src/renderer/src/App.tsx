import clsx from 'clsx'
import { History as HistoryIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { runCheck } from './lib/actions'
import { typing, useWider } from './lib/hooks'
import { player, usePlayer } from './lib/player'
import { getState, setState, useStore, type View } from './lib/store'
import { AccountView } from './components/AccountView'
import { BatchView } from './components/BatchView'
import { Composer, StatusLine } from './components/Composer'
import { CopyDialog, PlaylistDialog } from './components/Dialogs'
import { DownloadsView } from './components/DownloadsView'
import { CheckHistory } from './components/CheckHistory'
import { QuickStart } from './components/QuickStart'
import { Palette } from './components/Palette'
import { SettingsView } from './components/settings/SettingsView'
import { StreamDialog, StreamsView } from './components/StreamsView'
import { Toasts } from './components/Toasts'
import { Tooltips } from './components/Tooltips'
import { ConfirmHost } from './components/Confirm'
import { AddPlaylist } from './tv/AddPlaylist'
import { Collection } from './tv/Collection'
import { GuideView } from './tv/GuideView'
import { Dashboard } from './tv/Home'
import { LiveView } from './tv/LiveView'
import { MediaView } from './tv/MediaView'
import { go, goBack, PLAYLIST_VIEWS } from './tv/nav'
import { OpeningDialog } from './tv/OpeningDialog'
import { MiniPlayer } from './tv/Screen'
import { Sidebar, TopBar } from './tv/Shell'
import { Shortcuts } from './tv/Shortcuts'
import { Playlists, Welcome } from './tv/Welcome'

/** The link checker, with every saved check beside it. */
function CheckPage(): React.JSX.Element {
  const type = useStore((s) => s.result?.type)
  // nothing checked yet: the box sits in the middle with ways to start under it
  const empty = useStore((s) => !s.result && !s.busy)
  const wide = useWider(1180)
  // shown on wide windows unless hidden; on narrow ones only when asked for
  const [pref, setPref] = useState(() => localStorage.getItem('check.saved'))
  const shown = pref === null ? wide : pref === '1'
  const show = (on: boolean): void => {
    localStorage.setItem('check.saved', on ? '1' : '0')
    setPref(on ? '1' : '0')
  }
  return (
    <div className="page-in flex h-full min-h-0">
      {shown && <CheckHistory onHide={() => show(false)} />}
      <div className="min-w-0 flex-1 overflow-y-auto">
        <div
          className={clsx(
            'mx-auto px-8 pt-4',
            empty
              ? 'flex min-h-full max-w-[860px] flex-col justify-center pb-[12vh]'
              : 'max-w-[1280px] pb-10'
          )}
        >
          {!shown && (
            <button
              onClick={() => show(true)}
              className="press mb-3 inline-flex h-8 items-center self-start gap-2 rounded-lg px-2.5 text-[12.5px] font-medium text-muted hover:bg-[var(--surface-2)] hover:text-[var(--text)]"
            >
              <HistoryIcon size={14} /> Show saved checks
            </button>
          )}
          <CheckView type={type} />
          {empty && <QuickStart />}
        </div>
      </div>
    </div>
  )
}

function CheckView({ type }: { type?: string }): React.JSX.Element {
  return (
    <>
      <Composer />
      <StatusLine />
      <AnimatePresence mode="popLayout">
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
    </>
  )
}

function Page({ view }: { view: View }): React.JSX.Element {
  const lib = usePlayer((s) => s.lib)
  if (view === 'playlists') return <Playlists />
  if (PLAYLIST_VIEWS.includes(view) || view === 'player') {
    if (!lib) return <Welcome />
    if (view === 'live' && lib.sections.live) return <LiveView />
    if (view === 'guide' && lib.sections.live) return <GuideView />
    if ((view === 'movies' || view === 'series') && lib.sections[view])
      return <MediaView section={view} />
    if (view === 'search' || view === 'favorites' || view === 'recent')
      return <Collection kind={view} />
    return <Dashboard />
  }
  // saved checks live beside the checker now
  if (view === 'check' || view === 'history') return <CheckPage />
  const page = view === 'downloads' ? <DownloadsView /> : <SettingsView />
  return <div className="h-full overflow-y-auto">{page}</div>
}

const KEYS: Record<string, View> = {
  d: 'dashboard',
  l: 'live',
  m: 'movies',
  s: 'series',
  g: 'guide',
  f: 'favorites',
  r: 'recent',
  h: 'check',
  p: 'playlists'
}

export default function App(): React.JSX.Element {
  const view = useStore((s) => s.view)
  const lib = usePlayer((s) => s.lib)
  const loading = usePlayer((s) => s.loading)
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      const busy =
        getState().dialog || player.get().adding || player.get().palette || player.get().help
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && getState().view === 'check') {
        e.preventDefault()
        void runCheck()
      } else if (e.key === 'Escape' && getState().status?.stop && !getState().dialog)
        getState().status!.stop!()
      else if (
        e.key === 'Escape' &&
        !typing(e) &&
        !busy &&
        (player.get().details || (player.get().playing && player.get().playing!.section !== 'live'))
      )
        goBack()
      else if ((e.altKey && e.key === 'ArrowLeft') || e.key === 'BrowserBack') goBack()
      else if (!typing(e) && !e.ctrlKey && !e.metaKey && !e.altKey && !busy) {
        if (e.key === '/') {
          e.preventDefault()
          document.getElementById('gq')?.focus()
        } else if (KEYS[e.key] || e.key === '?')
          // after every other listener: the video player claims f, m, r… for itself
          setTimeout(() => {
            if (e.defaultPrevented) return
            if (e.key === '?') player.set({ help: true })
            else go(KEYS[e.key])
          })
      }
    }
    // the mouse's back button
    const m = (e: MouseEvent): void => {
      if (e.button === 3) goBack()
    }
    window.addEventListener('keydown', k)
    window.addEventListener('mouseup', m)
    return () => {
      window.removeEventListener('keydown', k)
      window.removeEventListener('mouseup', m)
    }
  }, [])
  // a section the new playlist doesn't have: back to Home
  useEffect(() => {
    const need = { live: 'live', guide: 'live', movies: 'movies', series: 'series' } as const
    const v = view as keyof typeof need
    if (lib && need[v] && !lib.sections[need[v]]) setState({ view: 'dashboard' })
  }, [lib, view])

  return (
    <div className="backdrop flex h-screen overflow-hidden">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="relative min-h-0 flex-1 overflow-hidden">
          {loading && lib && (
            <div className="absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden">
              <div className="loading-bar grad-accent h-full" />
            </div>
          )}
          <div key={PLAYLIST_VIEWS.includes(view) && !lib ? 'welcome' : view} className="h-full">
            <Page view={view} />
          </div>
        </main>
      </div>
      <MiniPlayer />
      <CopyDialog />
      <PlaylistDialog />
      <StreamDialog />
      <AddPlaylist />
      <OpeningDialog />
      <Palette />
      <Shortcuts />
      <Toasts />
      <Tooltips />
      <ConfirmHost />
    </div>
  )
}
