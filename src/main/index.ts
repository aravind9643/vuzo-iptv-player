import './dataDir'
import { app, BrowserWindow, dialog, ipcMain, session as eSession, shell } from 'electron'
import { existsSync } from 'fs'
import { join } from 'path'
import fs from 'node:fs/promises'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'
import type { LinkResult, PlaylistRequest, StreamOptions } from '../shared/types'
import { detect, expandLines } from './engine/detect'
import { History } from './engine/history'
import { Batch, StreamJob, prepareStreams } from './engine/jobs'
import { exportStreams, buildPlaylist } from './engine/playlist'
import { stalkerCategoryCounts, stalkerInfo } from './engine/stalker'
import { xtreamInfo } from './engine/xtream'
import { startLocalServer, localBase } from './localServer'
import { epg, loadLibrary, seriesInfo, vodInfo } from './engine/player'
import { guideFor, type GuideQuery } from './engine/epg'
import { Downloads } from './engine/downloads'
import { findPlayers, openExternal as openInPlayer, type ExtApp } from './engine/external'
import { freshLink } from './engine/stalker'
import { HealthJob } from './engine/health'
import { LibCache } from './engine/libcache'
import { registerAppData, startLog } from './appData'
import { registerUpdater } from './updater'
import { registerSecure, seal, sealOldFiles, unseal } from './secure'
import { keepBounds, savedBounds } from './windowState'
import { openFromArgv, registerOpenFiles } from './openFiles'
import { ownName } from '../shared/playlistName'
import { APP_NAME, OLD_NAME } from '../shared/brand'
import type { Codec } from '../shared/sealed'

/** Saved checks, cached playlists and the downloads list hold logins: keep them encrypted on disk. */
const sealed: Codec = { encode: seal, decode: unseal }

/** Only web pages go to the browser: never file:, or links that start other programs. */
function webUrl(u: unknown): string | null {
  try {
    const x = new URL(String(u))
    return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : null
  } catch {
    return null
  }
}

/** Downloads › Vuzo IPTV Player, or the folder the old name made if there is one. */
function downloadDir(): string {
  const old = join(app.getPath('downloads'), OLD_NAME)
  return existsSync(old) ? old : join(app.getPath('downloads'), APP_NAME)
}

let win: BrowserWindow | null = null
const history = new History(join(app.getPath('userData'), 'history'), sealed)
const libCache = new LibCache(join(app.getPath('userData'), 'playlists'), sealed)
const batches = new Map<string, Batch>()
const streams = new Map<string, StreamJob>()
const checks = new Map<string, HealthJob>()

const send = (channel: string, payload: unknown): void => {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}
const streamEmit: ConstructorParameters<typeof StreamJob>[6] = (ev) => send('streams:progress', ev)

/** Forget finished jobs after an hour so memory does not keep growing. */
setInterval(() => {
  const old = Date.now() - 60 * 60_000
  for (const [id, j] of streams)
    if (!j.running && j.finished && j.finished < old) streams.delete(id)
  for (const [id, b] of batches) if (b.history && !b.results.includes(null)) batches.delete(id)
}, 10 * 60_000)

function createWindow(): void {
  const last = savedBounds()
  win = new BrowserWindow({
    width: last.width ?? 1320,
    height: last.height ?? 880,
    ...(last.x !== undefined && last.y !== undefined ? { x: last.x, y: last.y } : {}),
    minWidth: 980,
    minHeight: 640,
    show: false,
    frame: false, // custom title bar in the UI
    backgroundColor: '#0a0c12',
    titleBarStyle: 'hidden',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: { preload: join(__dirname, '../preload/index.js'), sandbox: true }
  })
  if (last.maximized) win.maximize()
  keepBounds(win)
  win.on('ready-to-show', () => win?.show())
  win.on('maximize', () => send('win:state', { maximized: true }))
  win.on('unmaximize', () => send('win:state', { maximized: false }))
  win.webContents.setWindowOpenHandler((d) => {
    const url = webUrl(d.url)
    if (url) void shell.openExternal(url)
    return { action: 'deny' }
  })
  // the app never moves away from its own page
  win.webContents.on('will-navigate', (e, url) => {
    if (url !== win?.webContents.getURL()) e.preventDefault()
  })
  if (is.dev && process.env['ELECTRON_RENDERER_URL'])
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

function registerIpc(): void {
  // window controls
  ipcMain.handle('win:minimize', () => win?.minimize())
  ipcMain.handle('win:maximize', () => (win?.isMaximized() ? win.unmaximize() : win?.maximize()))
  ipcMain.handle('win:close', () => win?.close())

  // detection of what was pasted
  ipcMain.handle('detect', (_e, text: string) => {
    const lines = expandLines(text)
    if (text.trimStart().startsWith('#EXTM3U') || !lines.length)
      return { kind: text.trim() ? 'text' : '', links: [] }
    return {
      kind: lines.length > 1 ? 'many' : detect(lines[0]).kind,
      links: lines.map((l) => detect(l))
    }
  })

  // many links
  ipcMain.handle('batch:start', (_e, text: string) => {
    const lines = expandLines(text)
    if (!lines.length) return { error: 'No links found.' }
    const b = new Batch(lines.slice(0, 500), text, (ev) => send('batch:progress', ev), history)
    batches.set(b.id, b)
    void b.run()
    return {
      id: b.id,
      total: b.lines.length,
      links: b.links,
      capped: lines.length > 500 ? lines.length : 0
    }
  })
  ipcMain.handle('batch:stop', (_e, id: string) => {
    const b = batches.get(id)
    if (b) b.cancelled = true
  })

  // single accounts
  ipcMain.handle(
    'xtream:info',
    async (_e, a: { server: string; user: string; pass: string; save?: boolean }) => {
      const d = await xtreamInfo(a.server, a.user, a.pass)
      // a quick test from the add-playlist dialog is not kept as a saved check
      if (!d.error && a.save !== false) {
        const good = (d.summary ?? []).some(
          ([, k, v]) => k === 'Status' && String(v).includes('✅')
        )
        let host = a.server
        try {
          host = new URL(a.server).hostname
        } catch {
          /* keep */
        }
        d.history = await history.save(
          'xtream',
          `Xtream · ${a.user} @ ${host}`,
          { input: a, data: d },
          +good,
          +!good
        )
      }
      return d
    }
  )
  ipcMain.handle('stalker:info', async (_e, a: { portal: string; mac: string; save?: boolean }) => {
    const d = await stalkerInfo(a.portal, a.mac)
    if (!d.error && a.save !== false) {
      const good = (d.summary ?? []).some(([, k, v]) => k === 'Status' && String(v).includes('✅'))
      let host = a.portal
      try {
        host = new URL(a.portal).hostname
      } catch {
        /* keep */
      }
      d.history = await history.save(
        'stalker',
        `Stalker · ${a.mac.toUpperCase()} @ ${host}`,
        { input: a, data: d },
        +good,
        +!good
      )
    }
    return d
  })
  ipcMain.handle(
    'categories:count',
    async (
      _e,
      a: {
        line: string
        kind: 'VOD' | 'Series'
        only?: string[] | null
        history?: string | null
        index?: number
      }
    ) => {
      const d = detect(a.line)
      if (d.kind !== 'stalker' || !d.mac) return { error: 'Only Stalker accounts need this.' }
      try {
        const counts = await stalkerCategoryCounts(d.url, d.mac, a.kind, a.only)
        if (a.history) {
          // keep the counts in the saved check too
          await history.patch(a.history, (rec) => {
            const target = (
              a.index !== undefined
                ? (rec.results as LinkResult[])?.[a.index]
                : (rec.data as LinkResult)
            ) as LinkResult | undefined
            const list = target?.categories?.[a.kind]
            if (list) for (const c of list) if (counts[c[0]] !== undefined) c[1] = counts[c[0]]
          })
        }
        return { counts }
      } catch (e) {
        return { error: (e as Error).message }
      }
    }
  )

  // playlist stream checks
  ipcMain.handle('streams:start', async (_e, o: StreamOptions) => {
    const j = await prepareStreams(o, streamEmit, history)
    if ('error' in j) return j
    streams.set(j.id, j)
    void j.run(o.workers, o.timeout)
    return j.start()
  })
  ipcMain.handle('streams:stop', (_e, id: string) => {
    const j = streams.get(id)
    if (j) j.cancelled = true
  })
  ipcMain.handle(
    'streams:export',
    async (_e, a: { id: string; fmt: 'm3u' | 'csv'; which: 'ok' | 'playable' | 'all' }) => {
      const j = streams.get(a.id)
      if (!j) return { error: 'That check is no longer open — reopen it from History.' }
      const text = exportStreams(j.entries, j.results, j.header, a.fmt, a.which)
      return saveFile(a.fmt === 'csv' ? 'check-results.csv' : `checked-${a.which}.m3u`, text)
    }
  )

  // playlists
  ipcMain.handle('playlist:build', (_e, req: PlaylistRequest) => buildPlaylist(req, localBase()))
  ipcMain.handle('file:save', (_e, a: { name: string; text: string }) => saveFile(a.name, a.text))
  ipcMain.handle('open:external', (_e, url: string) => {
    const ok = webUrl(url)
    return ok ? shell.openExternal(ok) : undefined
  })

  // player
  // saved playlists open from the copy on disk; only a manual reload (fresh) asks the server
  ipcMain.handle(
    'player:load',
    async (e, a: { source: string; fmt?: 'ts' | 'm3u8'; fresh?: boolean }) => {
      if (!a.fresh) {
        const kept = await libCache.get(a.source, a.fmt)
        if (kept) return { ...kept, cached: true }
      }
      const lib = await loadLibrary(a.source, a.fmt, (steps, pct) => {
        if (!e.sender.isDestroyed())
          e.sender.send('player:loadProgress', { source: a.source, steps, pct })
      })
      if (!lib.error) {
        lib.fetched = Date.now()
        void libCache.put(a.source, a.fmt, lib)
      }
      return lib
    }
  )
  ipcMain.handle('player:forget', (_e, source: string) => libCache.remove(source))
  ipcMain.handle('player:series', (_e, a: { source: string; id: string }) =>
    seriesInfo(a.source, a.id)
  )
  ipcMain.handle(
    'player:epg',
    (_e, a: { source: string; kind: 'm3u' | 'xtream' | 'stalker'; ref: string }) =>
      epg(a.source, a.kind, a.ref)
  )
  // downloads
  const downloads = new Downloads(
    downloadDir,
    (list) => send('dl:progress', list),
    join(app.getPath('userData'), 'downloads.json'),
    sealed
  )
  ipcMain.handle('dl:list', () => downloads.all())
  ipcMain.handle('dl:add', (_e, a: { url: string; name: string }) => downloads.add(a.url, a.name))
  ipcMain.handle('dl:pause', (_e, id: string) => downloads.pause(id))
  ipcMain.handle('dl:resume', (_e, id: string) => downloads.resume(id))
  ipcMain.handle('dl:remove', (_e, a: { id: string; file: boolean }) =>
    downloads.remove(a.id, a.file)
  )
  // only files the app downloaded itself
  ipcMain.handle('dl:show', (_e, file: string) => {
    if (downloads.owns(file)) shell.showItemInFolder(file)
  })
  ipcMain.handle('dl:folder', async () => {
    const dir = downloadDir()
    await fs.mkdir(dir, { recursive: true })
    return shell.openPath(dir)
  })
  ipcMain.handle('dl:open', (_e, file: string) =>
    downloads.owns(file) ? shell.openPath(file) : 'Not a download of this app'
  )
  ipcMain.handle('player:pickM3u', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Choose a playlist',
      filters: [{ name: 'Playlist', extensions: ['m3u', 'm3u8'] }],
      properties: ['openFile']
    })
    return r.canceled ? '' : r.filePaths[0]
  })
  // what a chosen or dropped playlist file holds, before it is added
  ipcMain.handle('player:fileInfo', async (_e, path: string) => {
    if (typeof path !== 'string' || !/\.m3u8?$/i.test(path)) return { error: 'Not a playlist file' }
    try {
      const st = await fs.stat(path)
      if (!st.isFile()) return { error: 'Not a file' }
      const text = st.size <= 60e6 ? await fs.readFile(path, 'utf8') : ''
      return {
        size: st.size,
        entries: text ? (text.match(/^#EXTINF/gm) ?? []).length : null,
        title: text ? ownName(text) : ''
      }
    } catch (e) {
      return { error: (e as Error).message }
    }
  })
  ipcMain.handle('player:pickXmltv', async () => {
    const r = await dialog.showOpenDialog(win!, {
      title: 'Choose a programme guide (XMLTV)',
      filters: [{ name: 'XMLTV guide', extensions: ['xml', 'gz'] }],
      properties: ['openFile']
    })
    return r.canceled ? '' : r.filePaths[0]
  })
  ipcMain.handle('player:vodInfo', (_e, a: { source: string; id: string }) =>
    vodInfo(a.source, a.id)
  )
  ipcMain.handle('player:guide', (_e, q: GuideQuery) => guideFor(q))
  // channel checks from the player: one at a time, the new one replaces the old
  ipcMain.handle(
    'health:start',
    (_e, a: { items: [string, string][]; workers: number; timeout: number }) => {
      for (const j of checks.values()) j.cancelled = true
      checks.clear()
      const j = new HealthJob(a.items, (ev) => send('health:progress', ev))
      checks.set(j.id, j)
      void j.run(a.workers, a.timeout).finally(() => checks.delete(j.id))
      return { id: j.id, total: a.items.length }
    }
  )
  ipcMain.handle('health:stop', (_e, id: string) => {
    const j = checks.get(id)
    if (j) j.cancelled = true
  })
  ipcMain.handle('player:externals', () => findPlayers())
  ipcMain.handle('player:external', (_e, a: { app: ExtApp; url: string; title: string }) =>
    openInPlayer(a.app, a.url, a.title)
  )
  ipcMain.handle('player:link', async (_e, a: { source: string; cmd: string }) => {
    const d = detect(a.source)
    try {
      return { url: await freshLink(d.url, d.mac!, a.cmd) }
    } catch (e) {
      return { error: `The portal gave no link for this channel (${(e as Error).message})` }
    }
  })

  // history
  ipcMain.handle('history:list', () => history.list())
  ipcMain.handle('history:delete', (_e, id?: string) => history.remove(id))
  ipcMain.handle('history:folder', () => shell.openPath(join(app.getPath('userData'), 'history')))
  ipcMain.handle('history:open', async (_e, id: string) => {
    const rec = await history.get(id)
    if (!rec) return { error: 'That check is no longer in the history.' }
    if (rec.kind === 'streams') {
      const j = StreamJob.restore(rec, streamEmit, history)
      streams.set(j.id, j)
      const rows = j.order.map((i) => j.row(i))
      return {
        kind: 'streams',
        id: rec.id,
        time: rec.time,
        title: rec.title,
        source: rec.source,
        ...j.start(),
        rows,
        seconds: Number(rec.seconds ?? 0)
      }
    }
    return rec
  })
}

async function saveFile(name: string, text: string): Promise<{ saved?: string; error?: string }> {
  if (!win) return { error: 'No window' }
  const ext = name.split('.').pop() ?? 'txt'
  const r = await dialog.showSaveDialog(win, {
    defaultPath: join(app.getPath('downloads'), name),
    filters: [{ name: ext.toUpperCase(), extensions: [ext] }]
  })
  if (r.canceled || !r.filePath) return {}
  await fs.writeFile(r.filePath, text, 'utf8')
  return { saved: r.filePath }
}

startLog()

// one copy at a time: a second start brings the open window forward instead
const first = app.requestSingleInstanceLock()
if (!first) app.quit()
app.on('second-instance', (_e, argv) => {
  if (!win || win.isDestroyed()) return
  openFromArgv(argv)
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
})

app.whenReady().then(async () => {
  if (!first) return
  electronApp.setAppUserModelId('com.aravind.vuzo')
  app.on('browser-window-created', (_, w) => optimizer.watchWindowShortcuts(w))
  await startLocalServer()
  allowStreams()
  registerIpc()
  registerAppData()
  registerUpdater()
  registerSecure()
  registerOpenFiles(() => win)
  void sealOldFiles(
    [join(app.getPath('userData'), 'playlists'), join(app.getPath('userData'), 'history')],
    [join(app.getPath('userData'), 'downloads.json')]
  ).then((n) => n && console.warn(`[secure] encrypted ${n} older files`))
  createWindow()
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

/**
 * Let the player in the window read IPTV streams: IPTV servers send no CORS headers and often refuse browser
 * user agents, so media requests from the window go out like a media player's and come back readable.
 */
function allowStreams(): void {
  const ses = eSession.defaultSession
  const remote = { urls: ['http://*/*', 'https://*/*'] }
  // the dev server that serves the UI itself is left alone
  const own = (url: string): boolean =>
    !!process.env['ELECTRON_RENDERER_URL'] && url.startsWith(process.env['ELECTRON_RENDERER_URL'])
  ses.webRequest.onBeforeSendHeaders(remote, (d, cb) => {
    if (own(d.url)) return cb({ requestHeaders: d.requestHeaders })
    const h = { ...d.requestHeaders }
    delete h.Origin
    delete h.Referer
    delete h['Sec-Fetch-Mode']
    delete h['Sec-Fetch-Site']
    delete h['Sec-Fetch-Dest']
    h['User-Agent'] = 'VLC/3.0.20 LibVLC/3.0.20'
    cb({ requestHeaders: h })
  })
  ses.webRequest.onHeadersReceived(remote, (d, cb) => {
    if (own(d.url)) return cb({ responseHeaders: d.responseHeaders })
    const h: Record<string, string[]> = {}
    for (const [k, v] of Object.entries(d.responseHeaders ?? {}))
      if (!/^access-control-/i.test(k)) h[k] = v
    h['Access-Control-Allow-Origin'] = ['*']
    h['Access-Control-Allow-Headers'] = ['*']
    h['Access-Control-Expose-Headers'] = ['*']
    cb({ responseHeaders: h })
  })
}
