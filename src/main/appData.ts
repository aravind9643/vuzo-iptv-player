import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import fs from 'node:fs/promises'
import { appendFileSync, mkdirSync, statSync, truncateSync } from 'node:fs'
import { join } from 'node:path'

const data = (): string => app.getPath('userData')
const logFile = (): string => join(app.getPath('logs'), 'main.log')

/** Warnings and errors of the app go to a small log file too, so they can be shared. */
export function startLog(): void {
  try {
    mkdirSync(app.getPath('logs'), { recursive: true })
    // keep it small: start again once it passes 1 MB
    if ((statSync(logFile(), { throwIfNoEntry: false })?.size ?? 0) > 1e6) truncateSync(logFile())
  } catch {
    /* logging is a nicety */
  }
  const write = (level: string, args: unknown[]): void => {
    try {
      const text = args
        .map((a) =>
          a instanceof Error
            ? (a.stack ?? a.message)
            : typeof a === 'string'
              ? a
              : JSON.stringify(a)
        )
        .join(' ')
        // never write passwords into the log
        .replace(/((?:password|pass)=)[^&\s"]+/gi, '$1***')
      appendFileSync(logFile(), `${new Date().toISOString()} ${level} ${text}\n`)
    } catch {
      /* ignore */
    }
  }
  for (const level of ['warn', 'error'] as const) {
    const orig = console[level].bind(console)
    console[level] = (...args: unknown[]): void => {
      orig(...args)
      write(level.toUpperCase(), args)
    }
  }
  process.on('uncaughtException', (e) => write('CRASH', [e]))
  write('INFO', [`started ${app.getName()} ${app.getVersion()}`])
}

async function usage(
  dir: string,
  match: (name: string) => boolean = () => true
): Promise<{ files: number; bytes: number }> {
  let files = 0
  let bytes = 0
  try {
    for (const n of await fs.readdir(dir)) {
      if (!match(n)) continue
      const st = await fs.stat(join(dir, n)).catch(() => null)
      if (st?.isFile()) {
        files++
        bytes += st.size
      }
    }
  } catch {
    /* nothing there yet */
  }
  return { files, bytes }
}

/** About, storage and backups, for the settings page. */
export function registerAppData(): void {
  ipcMain.handle('app:info', () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    data: data(),
    log: logFile()
  }))
  ipcMain.handle('app:usage', async () => {
    const cache = await usage(join(data(), 'playlists'), (n) => n.endsWith('.json'))
    const all = await usage(join(data(), 'history'))
    const checks = await usage(join(data(), 'history'), (n) => n.endsWith('.meta.json'))
    return { cache, checks: { files: checks.files, bytes: all.bytes } }
  })
  ipcMain.handle('app:clearCache', async () => {
    const dir = join(data(), 'playlists')
    const { files } = await usage(dir)
    await fs.rm(dir, { recursive: true, force: true })
    return files
  })
  ipcMain.handle('app:openData', () => shell.openPath(data()))
  ipcMain.handle('app:openLog', async () => {
    await fs.appendFile(logFile(), '')
    return shell.openPath(logFile())
  })
  ipcMain.handle('app:saveBackup', async (e, text: string) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const stamp = new Date().toISOString().slice(0, 10)
    const r = await dialog.showSaveDialog(win, {
      title: 'Save a backup',
      defaultPath: `vuzo-iptv-player-backup-${stamp}.json`,
      filters: [{ name: 'Backup', extensions: ['json'] }]
    })
    if (r.canceled || !r.filePath) return ''
    await fs.writeFile(r.filePath, text)
    return r.filePath
  })
  ipcMain.handle('app:openBackup', async (e) => {
    const win = BrowserWindow.fromWebContents(e.sender)!
    const r = await dialog.showOpenDialog(win, {
      title: 'Restore a backup',
      filters: [{ name: 'Backup', extensions: ['json'] }],
      properties: ['openFile']
    })
    if (r.canceled || !r.filePaths[0]) return ''
    const st = await fs.stat(r.filePaths[0])
    if (st.size > 50e6) return ''
    return fs.readFile(r.filePaths[0], 'utf8')
  })
}
