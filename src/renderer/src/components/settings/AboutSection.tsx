import { ExternalLink, FileText, FolderOpen, RefreshCw, RotateCw } from 'lucide-react'
import clsx from 'clsx'
import { useEffect, useState } from 'react'
import { APP_NAME, TAGLINE } from '../../../../shared/brand'
import { setSettings, useSettings } from '../../lib/settings'
import { checkNow, restartToUpdate, useUpdate } from '../../lib/update'
import { useActiveDownloads } from '../../lib/downloads'
import { Button, Switch } from '../ui'
import { Section, Row } from './parts'
import { type Flash } from './find'

export function AboutSection({ flash, flashKey }: Flash): React.JSX.Element {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof window.api.app.info>> | null>(null)
  useEffect(() => {
    void window.api.app.info().then(setInfo)
  }, [])
  return (
    <Section id="about" title="About">
      <Row
        label={APP_NAME}
        sub={
          <>
            {TAGLINE}
            {info && (
              <span className="block text-faint">
                Version {info.version} · Electron {info.electron}
              </span>
            )}
          </>
        }
        find="version name"
      />
      <UpdateRows flash={flash} flashKey={flashKey} />
      <Row
        label="Data folder"
        sub={<span className="mono break-all text-[12px]">{info?.data}</span>}
        find="files location"
      >
        <Button
          size="sm"
          variant="ghost"
          icon={<FolderOpen size={13} />}
          onClick={() => window.api.app.openData()}
        >
          Open
        </Button>
      </Row>
      <Row
        label="Log"
        sub="Warnings and errors, without passwords. Useful when reporting a problem."
        find="debug errors"
      >
        <Button
          size="sm"
          variant="ghost"
          icon={<FileText size={13} />}
          onClick={() => window.api.app.openLog()}
        >
          Open log
        </Button>
      </Row>
    </Section>
  )
}

/** Which version is newest, and the way to get it. */
function UpdateRows({ flash, flashKey }: Flash): React.JSX.Element {
  const u = useUpdate((s) => s)
  const auto = useSettings((s) => s.autoUpdate)
  const downloads = useActiveDownloads()
  const v = u.version
  const when = u.checked
    ? new Date(u.checked).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : ''
  const text = {
    off: 'Updates are checked by the installed app, not when it runs from source.',
    idle: 'New versions come from the app’s GitHub releases.',
    checking: 'Looking for a new version…',
    none: `You have the latest version${when ? `, checked at ${when}` : ''}.`,
    available: `Version ${v} is out. Download it and install it over this one; your playlists and settings stay.`,
    downloading: `Downloading version ${v}… ${Math.round(u.percent ?? 0)}%`,
    ready: `Version ${v} is downloaded. Restart the app to finish updating.`,
    error: `Couldn’t check: ${u.error}.`
  }[u.status]
  return (
    <>
      <Row label="Updates" sub={text} find="update upgrade new version download">
        {u.status === 'ready' ? (
          <Button
            size="sm"
            variant="primary"
            icon={<RotateCw size={13} />}
            onClick={() => void restartToUpdate(downloads)}
          >
            Restart and update
          </Button>
        ) : u.status === 'available' ? (
          <Button
            size="sm"
            variant="primary"
            icon={<ExternalLink size={13} />}
            onClick={() => void window.api.update.openPage()}
          >
            Download
          </Button>
        ) : (
          <Button
            size="sm"
            icon={
              <RefreshCw size={13} className={clsx(u.status === 'checking' && 'animate-spin')} />
            }
            disabled={u.status === 'off' || u.status === 'checking' || u.status === 'downloading'}
            onClick={() => void checkNow()}
          >
            Check now
          </Button>
        )}
      </Row>
      <Row
        label="Check for updates automatically"
        sub={
          u.canInstall || u.status === 'off'
            ? 'When the app starts and every few hours. A new version downloads in the background and is installed when you restart.'
            : 'When the app starts and every few hours. You’re told when a new version is out.'
        }
        find="update automatic"
        saved={flashKey === 'update'}
      >
        <Switch
          checked={auto}
          onChange={(autoUpdate) => {
            setSettings({ autoUpdate })
            flash('update')
          }}
        />
      </Row>
    </>
  )
}
