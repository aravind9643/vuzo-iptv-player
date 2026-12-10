import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import { runCheck } from './lib/actions'
import { getState, setState, useStore } from './lib/store'
import { AccountView } from './components/AccountView'
import { BatchView } from './components/BatchView'
import { Composer, StatusLine } from './components/Composer'
import { CopyDialog, PlaylistDialog } from './components/Dialogs'
import { HistoryView } from './components/HistoryView'
import { PlayerView } from './components/PlayerView'
import { Palette } from './components/Palette'
import { DetailsDialog } from './components/Details'
import { DownloadsView } from './components/DownloadsView'
import { SettingsView } from './components/SettingsView'
import { Sidebar, TitleBar, Toasts } from './components/Shell'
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

export default function App(): React.JSX.Element {
  const view = useStore((s) => s.view)
  useEffect(() => {
    const k = (e: KeyboardEvent): void => {
      const typing = /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        void runCheck()
      } else if (e.key === 'Escape' && getState().status?.stop && !getState().dialog)
        getState().status!.stop!()
      else if (!typing && !e.ctrlKey && !e.metaKey && !getState().dialog) {
        if (e.key === 'c' && getState().view === 'history') setState({ view: 'check' })
        if (e.key === 'h') setState({ view: 'history' })
        if (e.key === 'w' && getState().view !== 'player') setState({ view: 'player' })
        if (e.key === '/') {
          e.preventDefault()
          document.getElementById('gq')?.focus()
        }
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

  return (
    <div className="ambient flex h-screen flex-col overflow-hidden">
      <TitleBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main
          className={
            view === 'player'
              ? 'relative min-w-0 flex-1 overflow-hidden'
              : 'relative min-w-0 flex-1 overflow-auto'
          }
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={view}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            >
              {view === 'check' ? (
                <CheckPage />
              ) : view === 'player' ? (
                <PlayerView />
              ) : view === 'downloads' ? (
                <DownloadsView />
              ) : view === 'settings' ? (
                <SettingsView />
              ) : (
                <HistoryView />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CopyDialog />
      <PlaylistDialog />
      <StreamDialog />
      <DetailsDialog />
      <Palette />
      <Toasts />
    </div>
  )
}
