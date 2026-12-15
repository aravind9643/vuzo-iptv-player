import { Download, FolderOpen, Trash2, Upload } from 'lucide-react'
import { useEffect, useState } from 'react'
import { ask } from '../../lib/confirm'
import { player, usePlayer } from '../../lib/player'
import { BACKUP_TAG, BACKUP_TAGS } from '../../../../shared/brand'
import { setState, toast } from '../../lib/store'
import { sizeText } from '../../tv/addSources'
import { Button } from '../ui'
import { Section, Row } from './parts'
import { readSecret, SECRET_KEYS } from '../../lib/vault'

const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`
const countPositions = (): number =>
  Object.keys(localStorage).filter((k) => k.startsWith('pos:')).length

export function DataSection(): React.JSX.Element {
  const lib = usePlayer((x) => x.lib)
  const favs = usePlayer((x) => x.favs.length)
  const recent = usePlayer((x) => x.recent.length)
  const progress = usePlayer((x) => x.progress.length)
  const sources = usePlayer((x) => x.sources)
  const [usage, setUsage] = useState<Awaited<ReturnType<typeof window.api.app.usage>> | null>(null)
  const [positions, setPositions] = useState(countPositions)
  const refresh = (): void => {
    setPositions(countPositions())
    void window.api.app.usage().then(setUsage)
  }
  useEffect(() => {
    void window.api.app.usage().then(setUsage)
  }, [])
  const clear = async (
    title: string,
    body: string,
    confirm: string,
    run: () => void | Promise<void>
  ): Promise<void> => {
    if (!(await ask({ title, body, confirm, danger: true }))) return
    await run()
    refresh()
  }

  const backup = async (): Promise<void> => {
    const data: Record<string, string> = {}
    // logins are saved encrypted with this computer's key: the backup carries them readable, so it
    // restores on another computer (the Restore re-encrypts them)
    for (const k of Object.keys(localStorage))
      data[k] = (SECRET_KEYS.includes(k) ? readSecret(k) : localStorage.getItem(k)) ?? ''
    const text = JSON.stringify({
      app: BACKUP_TAG,
      version: 1,
      created: new Date().toISOString(),
      data
    })
    const where = await window.api.app.saveBackup(text)
    if (where) toast(`Backup saved to ${where}`, 'ok')
  }
  const restore = async (): Promise<void> => {
    const text = await window.api.app.openBackup()
    if (!text) return
    let b: { app?: string; created?: string; data?: Record<string, string> }
    try {
      b = JSON.parse(text)
    } catch {
      return toast('This file is not a backup of this app', 'bad')
    }
    if (!BACKUP_TAGS.includes(b.app ?? '') || !b.data || typeof b.data !== 'object')
      return toast('This file is not a backup of this app', 'bad')
    let n = 0
    try {
      n = (JSON.parse(b.data['player.sources'] ?? '[]') as unknown[]).length
    } catch {
      /* counted as none */
    }
    if (
      !(await ask({
        title: 'Restore this backup?',
        body: `It replaces your playlists, favourites, positions and settings with the ones saved ${
          b.created ? `on ${new Date(b.created).toLocaleDateString()}` : 'in it'
        } (${plural(n, 'playlist')}). The app reloads afterwards.`,
        confirm: 'Restore',
        danger: true
      }))
    )
      return
    localStorage.clear()
    for (const [k, v] of Object.entries(b.data))
      if (typeof v === 'string') localStorage.setItem(k, v)
    location.reload()
  }

  return (
    <Section id="data" title="Your data" sub="Everything is kept on this computer only">
      {lib && (
        <Row
          label={`Favourites and history of “${lib.title}”`}
          sub={`${plural(favs, 'favourite')} · ${recent.toLocaleString()} recently watched · ${progress.toLocaleString()} in progress`}
          find="favorites recent"
        >
          <Button
            size="sm"
            variant="danger"
            icon={<Trash2 size={13} />}
            disabled={!favs && !recent && !progress}
            onClick={() =>
              clear(
                `Clear favourites and history of “${lib.title}”?`,
                `${plural(favs, 'favourite')}, ${recent.toLocaleString()} recently watched and ${progress.toLocaleString()} in progress will be forgotten.`,
                'Clear',
                () => {
                  for (const k of ['fav', 'recent', 'progress'])
                    localStorage.removeItem(`player.${k}.${lib.key}`)
                  player.set({ favs: [], recent: [], progress: [] })
                  toast('Cleared', 'ok')
                }
              )
            }
          >
            Clear
          </Button>
        </Row>
      )}
      <Row
        label="Resume positions"
        sub={`Where to carry on watching ${plural(positions, 'film or episode', 'films and episodes')}`}
        find="progress continue"
      >
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 size={13} />}
          disabled={!positions}
          onClick={() =>
            clear(
              'Clear all resume positions?',
              `${plural(positions, 'film or episode', 'films and episodes')} will start from the beginning next time.`,
              'Clear positions',
              () => {
                Object.keys(localStorage)
                  .filter((k) => k.startsWith('pos:'))
                  .forEach((k) => localStorage.removeItem(k))
                toast('Positions cleared', 'ok')
              }
            )
          }
        >
          Clear
        </Button>
      </Row>
      <Row
        label="Playlist copies"
        sub={
          usage
            ? `${plural(usage.cache.files, 'playlist')} · ${sizeText(usage.cache.bytes)}. Playlists open from these until you reload them.`
            : 'Counting…'
        }
        find="cache storage disk space"
      >
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 size={13} />}
          disabled={!usage?.cache.files}
          onClick={() =>
            clear(
              'Delete the playlist copies?',
              `${sizeText(usage?.cache.bytes ?? 0)} is freed. Each playlist downloads again from its server the next time you open it.`,
              'Delete copies',
              async () => {
                const n = await window.api.app.clearCache()
                toast(`Deleted ${plural(n, 'copy', 'copies')}`, 'ok')
              }
            )
          }
        >
          Clear
        </Button>
      </Row>
      <Row
        label="Saved checks"
        sub={
          usage
            ? `${plural(usage.checks.files, 'check')} · ${sizeText(usage.checks.bytes)}`
            : 'Counting…'
        }
        find="history checker results"
      >
        <Button
          size="sm"
          variant="ghost"
          icon={<FolderOpen size={13} />}
          onClick={() => window.api.history.folder()}
        >
          Open folder
        </Button>
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 size={13} />}
          disabled={!usage?.checks.files}
          onClick={() =>
            clear(
              'Delete every saved check?',
              `All ${plural(usage?.checks.files ?? 0, 'saved check')} are deleted. This can’t be undone.`,
              'Delete all',
              async () => {
                await window.api.history.remove()
                setState({ result: null })
                toast('Saved checks deleted', 'ok')
              }
            )
          }
        >
          Delete
        </Button>
      </Row>
      <Row
        label="Saved playlists"
        sub={`${plural(sources.length, 'playlist')}, with their logins. The playlists on the servers are not touched.`}
        find="sources forget"
      >
        <Button
          size="sm"
          variant="danger"
          icon={<Trash2 size={13} />}
          disabled={!sources.length}
          onClick={() =>
            clear(
              'Forget every saved playlist?',
              `${plural(sources.length, 'playlist')} and their logins are removed from this computer. You can add them again later.`,
              'Forget all',
              () => {
                localStorage.removeItem('player.sources')
                player.set({ sources: [] })
                toast('Saved playlists forgotten', 'ok')
              }
            )
          }
        >
          Clear
        </Button>
      </Row>
      <Row
        label="Backup"
        sub="Playlists, favourites, positions and settings in one file. It includes your logins, so keep it private."
        find="export import restore"
      >
        <Button size="sm" icon={<Download size={13} />} onClick={() => void backup()}>
          Export…
        </Button>
        <Button size="sm" icon={<Upload size={13} />} onClick={() => void restore()}>
          Restore…
        </Button>
      </Row>
    </Section>
  )
}
