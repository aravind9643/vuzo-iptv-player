import { AnimatePresence, motion } from 'motion/react'
import {
  CheckCircle2,
  Download as DownloadIcon,
  FolderOpen,
  Pause,
  Play,
  RotateCw,
  Trash2,
  X
} from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import type { Download } from '../../../shared/types'
import { Button, IconButton, spring } from './ui'

const size = (b: number): string =>
  b >= 1e9
    ? `${(b / 1e9).toFixed(2)} GB`
    : b >= 1e6
      ? `${(b / 1e6).toFixed(1)} MB`
      : `${Math.round(b / 1e3)} KB`

let cached: Download[] = []
window.api.downloads.onProgress((l) => (cached = l))
void window.api.downloads.list().then((l) => (cached = l))

/** Number of downloads in progress, for the sidebar badge. */
export function useActiveDownloads(): number {
  const [n, setN] = useState(() => cached.filter((d) => d.state === 'running').length)
  useEffect(
    () =>
      window.api.downloads.onProgress((l) => setN(l.filter((d) => d.state === 'running').length)),
    []
  )
  return n
}

export function DownloadsView(): React.JSX.Element {
  const [list, setList] = useState<Download[]>(cached)
  useEffect(() => {
    void window.api.downloads.list().then(setList)
    return window.api.downloads.onProgress(setList)
  }, [])
  const active = list.filter((d) => d.state === 'running')
  const speed = active.reduce((a, d) => a + d.speed, 0)

  return (
    <div className="mx-auto max-w-[980px] px-8 py-8">
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div className="flex-1">
          <h1 className="grad-text text-[28px] font-semibold tracking-tight">Downloads</h1>
          <p className="text-[13px] text-muted">
            {active.length
              ? `${active.length} downloading · ${size(speed)}/s`
              : 'Films and episodes you download are saved to Downloads › IPTV Player.'}
          </p>
        </div>
        <Button
          variant="ghost"
          icon={<FolderOpen size={15} />}
          onClick={() => window.api.downloads.folder()}
        >
          Open folder
        </Button>
        <Button
          variant="danger"
          icon={<Trash2 size={15} />}
          disabled={!list.some((d) => d.state === 'done' || d.state === 'error')}
          onClick={() =>
            list
              .filter((d) => d.state === 'done' || d.state === 'error')
              .forEach((d) => window.api.downloads.remove(d.id, false))
          }
        >
          Clear finished
        </Button>
      </div>
      {!list.length ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="glass grid place-items-center gap-2 rounded-3xl py-20 text-center"
        >
          <DownloadIcon size={36} className="text-faint" />
          <div className="font-medium">No downloads yet</div>
          <div className="text-[13px] text-muted">
            Open a film and choose Download, or use the download button on an episode.
          </div>
        </motion.div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {list.map((d) => {
              const pct = d.size ? (100 * d.got) / d.size : 0
              return (
                <motion.div
                  key={d.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 40 }}
                  transition={spring}
                  className="glass rounded-2xl px-5 py-4"
                >
                  <div className="flex items-center gap-4">
                    <div
                      className={clsx(
                        'grid h-10 w-10 flex-none place-items-center rounded-xl',
                        d.state === 'done'
                          ? 'bg-ok/15 text-ok'
                          : d.state === 'error'
                            ? 'bg-bad/15 text-bad'
                            : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      )}
                    >
                      {d.state === 'done' ? <CheckCircle2 size={18} /> : <DownloadIcon size={18} />}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-medium">{d.name}</div>
                      <div className="tnum truncate text-[12px] text-faint">
                        {d.state === 'done'
                          ? `${size(d.size)} · ${d.file}`
                          : d.state === 'error'
                            ? d.error
                            : `${size(d.got)}${d.size ? ` of ${size(d.size)} · ${pct.toFixed(0)}%` : ''}${d.state === 'running' && d.speed ? ` · ${size(d.speed)}/s${d.size ? ` · ${Math.ceil((d.size - d.got) / d.speed / 60)} min left` : ''}` : d.state === 'paused' ? ' · paused' : ''}`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      {d.state === 'running' && (
                        <IconButton title="Pause" onClick={() => window.api.downloads.pause(d.id)}>
                          <Pause size={16} />
                        </IconButton>
                      )}
                      {d.state === 'paused' && (
                        <IconButton
                          title="Resume"
                          onClick={() => window.api.downloads.resume(d.id)}
                        >
                          <Play size={16} />
                        </IconButton>
                      )}
                      {d.state === 'error' && (
                        <IconButton
                          title="Try again"
                          onClick={() => window.api.downloads.resume(d.id)}
                        >
                          <RotateCw size={16} />
                        </IconButton>
                      )}
                      {d.state === 'done' && (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={<Play size={13} />}
                            onClick={() => window.api.downloads.open(d.file)}
                          >
                            Play
                          </Button>
                          <IconButton
                            title="Show in folder"
                            onClick={() => window.api.downloads.show(d.file)}
                          >
                            <FolderOpen size={16} />
                          </IconButton>
                        </>
                      )}
                      <IconButton
                        title={d.state === 'done' ? 'Remove from list (keeps the file)' : 'Cancel'}
                        onClick={() => window.api.downloads.remove(d.id, false)}
                      >
                        <X size={16} />
                      </IconButton>
                    </div>
                  </div>
                  {d.state !== 'done' && d.state !== 'error' && (
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--line)]">
                      <motion.div
                        className={clsx(
                          'h-full rounded-full',
                          d.state === 'paused'
                            ? 'bg-faint'
                            : 'bg-gradient-to-r from-brand-1 to-brand-2'
                        )}
                        animate={{ width: d.size ? `${pct}%` : '30%' }}
                        transition={{ ease: 'linear', duration: 0.5 }}
                      />
                    </div>
                  )}
                </motion.div>
              )
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
