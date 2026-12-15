import { app, ipcMain, type BrowserWindow } from 'electron'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * Playlist files opened from the system: double-clicked in Explorer or Finder, "Open with", or dragged
 * onto the app's icon. Windows and Linux pass them on the command line (to the second copy, when the
 * app is already open); macOS sends an open-file event, sometimes before the app is ready.
 */
const isPlaylist = (p: string): boolean => /\.m3u8?$/i.test(p) && existsSync(p)

export function playlistIn(argv: string[]): string {
  // the first arguments are the app (and, from source, the project folder)
  for (const a of argv.slice(app.isPackaged ? 1 : 2)) {
    if (a.startsWith('-')) continue
    const p = resolve(a)
    if (isPlaylist(p)) return p
  }
  return ''
}

let waiting = playlistIn(process.argv)

// macOS: may come before the window exists
app.on('open-file', (e, path) => {
  e.preventDefault()
  if (!isPlaylist(path)) return
  waiting = path
  give()
})

let target: (() => BrowserWindow | null) | null = null
function give(): void {
  const win = target?.()
  if (!win || win.isDestroyed() || win.webContents.isLoading() || !waiting) return
  win.webContents.send('app:openFile', waiting)
  waiting = ''
}

/** Hand a file from a second copy of the app to the open window. */
export function openFromArgv(argv: string[]): void {
  const p = playlistIn(argv)
  if (!p) return
  waiting = p
  give()
}

export function registerOpenFiles(getWin: () => BrowserWindow | null): void {
  target = getWin
  // the window asks once it has loaded; anything later is sent to it
  ipcMain.handle('app:startFile', () => {
    const p = waiting
    waiting = ''
    return p
  })
}
