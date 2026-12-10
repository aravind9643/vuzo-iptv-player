import { spawn, execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

export type ExtApp = 'vlc' | 'mpv'
const env = (k: string): string => process.env[k] ?? ''

/** Where VLC and MPV usually live, by platform; PATH is searched too. */
const CANDIDATES: Record<ExtApp, string[]> = {
  vlc:
    process.platform === 'win32'
      ? [
          path.join(env('ProgramFiles'), 'VideoLAN/VLC/vlc.exe'),
          path.join(env('ProgramFiles(x86)'), 'VideoLAN/VLC/vlc.exe')
        ]
      : process.platform === 'darwin'
        ? ['/Applications/VLC.app/Contents/MacOS/VLC']
        : ['/usr/bin/vlc', '/snap/bin/vlc'],
  mpv:
    process.platform === 'win32'
      ? [
          path.join(env('ProgramFiles'), 'mpv/mpv.exe'),
          path.join(env('LOCALAPPDATA'), 'Programs/mpv/mpv.exe'),
          path.join(env('USERPROFILE'), 'scoop/apps/mpv/current/mpv.exe')
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/mpv.app/Contents/MacOS/mpv',
            '/opt/homebrew/bin/mpv',
            '/usr/local/bin/mpv'
          ]
        : ['/usr/bin/mpv']
}

const onPath = (name: string): Promise<string> =>
  new Promise((resolve) =>
    execFile(process.platform === 'win32' ? 'where' : 'which', [name], (err, out) =>
      resolve(err ? '' : out.split(/\r?\n/)[0].trim())
    )
  )

const found = new Map<ExtApp, string>()
export async function findPlayers(): Promise<ExtApp[]> {
  for (const app of ['vlc', 'mpv'] as ExtApp[]) {
    const file = CANDIDATES[app].find((f) => f && fs.existsSync(f)) || (await onPath(app))
    if (file) found.set(app, file)
    else found.delete(app)
  }
  return [...found.keys()]
}

export async function openExternal(
  app: ExtApp,
  url: string,
  title: string
): Promise<{ error?: string }> {
  if (!found.has(app)) await findPlayers()
  const exe = found.get(app)
  if (!exe) return { error: `${app.toUpperCase()} was not found on this PC` }
  if (!/^https?:\/\//i.test(url)) return { error: 'Only web streams can be opened' }
  const args =
    app === 'vlc'
      ? ['--meta-title', title, '--http-user-agent', 'VLC/3.0.20 LibVLC/3.0.20', url]
      : [`--force-media-title=${title}`, '--user-agent=VLC/3.0.20 LibVLC/3.0.20', url]
  spawn(exe, args, { detached: true, stdio: 'ignore' }).unref()
  return {}
}
