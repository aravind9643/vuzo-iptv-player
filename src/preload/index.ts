import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type {
  AccountInfo,
  Detected,
  Download,
  HealthEvent,
  LoadProgress,
  HistoryMeta,
  LinkResult,
  PlaylistRequest,
  PlaylistResult,
  PDetails,
  PEpg,
  PLibrary,
  PSeries,
  StreamJobStart,
  StreamOptions,
  StreamRow
} from '../shared/types'
import type { UpdateState } from '../shared/update'

type Off = () => void
const on = <T>(channel: string, cb: (payload: T) => void): Off => {
  const fn = (_: unknown, p: T): void => cb(p)
  ipcRenderer.on(channel, fn)
  return () => ipcRenderer.removeListener(channel, fn)
}

/** Everything the UI can ask the app to do. */
const api = {
  win: {
    minimize: () => ipcRenderer.invoke('win:minimize'),
    maximize: () => ipcRenderer.invoke('win:maximize'),
    close: () => ipcRenderer.invoke('win:close'),
    onState: (cb: (s: { maximized: boolean }) => void): Off => on('win:state', cb)
  },
  detect: (text: string): Promise<{ kind: string; links: Detected[] }> =>
    ipcRenderer.invoke('detect', text),
  batch: {
    start: (
      text: string
    ): Promise<{
      id?: string
      total?: number
      links?: Detected[]
      capped?: number
      error?: string
    }> => ipcRenderer.invoke('batch:start', text),
    stop: (id: string) => ipcRenderer.invoke('batch:stop', id),
    onProgress: (
      cb: (ev: {
        id: string
        i?: number
        result?: LinkResult
        done?: boolean
        history?: string | null
      }) => void
    ): Off => on('batch:progress', cb)
  },
  xtreamInfo: (a: {
    server: string
    user: string
    pass: string
    save?: boolean
  }): Promise<AccountInfo> => ipcRenderer.invoke('xtream:info', a),
  stalkerInfo: (a: { portal: string; mac: string; save?: boolean }): Promise<AccountInfo> =>
    ipcRenderer.invoke('stalker:info', a),
  countCategories: (a: {
    line: string
    kind: 'VOD' | 'Series'
    only?: string[] | null
    history?: string | null
    index?: number
  }): Promise<{ counts?: Record<string, number>; error?: string }> =>
    ipcRenderer.invoke('categories:count', a),
  streams: {
    start: (o: StreamOptions): Promise<StreamJobStart> => ipcRenderer.invoke('streams:start', o),
    stop: (id: string) => ipcRenderer.invoke('streams:stop', id),
    export: (a: {
      id: string
      fmt: 'm3u' | 'csv'
      which: 'ok' | 'playable' | 'all'
    }): Promise<{ saved?: string; error?: string }> => ipcRenderer.invoke('streams:export', a),
    onProgress: (
      cb: (ev: {
        id: string
        rows: StreamRow[]
        done: number
        total: number
        running: boolean
        seconds: number
        history?: string | null
      }) => void
    ): Off => on('streams:progress', cb)
  },
  playlist: {
    build: (r: PlaylistRequest): Promise<PlaylistResult> => ipcRenderer.invoke('playlist:build', r)
  },
  saveFile: (name: string, text: string): Promise<{ saved?: string; error?: string }> =>
    ipcRenderer.invoke('file:save', { name, text }),
  player: {
    /** opens the saved copy unless fresh, which loads it again from the server */
    load: (source: string, fmt?: 'ts' | 'm3u8', fresh?: boolean): Promise<PLibrary> =>
      ipcRenderer.invoke('player:load', { source, fmt, fresh }),
    /** delete the saved copy of a playlist */
    forget: (source: string): Promise<void> => ipcRenderer.invoke('player:forget', source),
    /** steps and percentage while a playlist loads */
    onLoad: (cb: (p: LoadProgress) => void): Off => on('player:loadProgress', cb),
    series: (source: string, id: string): Promise<PSeries> =>
      ipcRenderer.invoke('player:series', { source, id }),
    epg: (source: string, kind: PLibrary['kind'], ref: string): Promise<PEpg[]> =>
      ipcRenderer.invoke('player:epg', { source, kind, ref }),
    guide: (q: {
      url: string
      channels: [string, string][]
      from: number
      to: number
    }): Promise<{ error?: string; rows: PEpg[][]; total: number }> =>
      ipcRenderer.invoke('player:guide', q),
    vodInfo: (source: string, id: string): Promise<PDetails> =>
      ipcRenderer.invoke('player:vodInfo', { source, id }),
    pickM3u: (): Promise<string> => ipcRenderer.invoke('player:pickM3u'),
    /** size, entry count and own name of a playlist file */
    fileInfo: (
      path: string
    ): Promise<{ size?: number; entries?: number | null; title?: string; error?: string }> =>
      ipcRenderer.invoke('player:fileInfo', path),
    /** the path of a file dropped on the window */
    pathOf: (file: File): string => webUtils.getPathForFile(file),
    pickXmltv: (): Promise<string> => ipcRenderer.invoke('player:pickXmltv'),
    externals: (): Promise<('vlc' | 'mpv')[]> => ipcRenderer.invoke('player:externals'),
    external: (app: 'vlc' | 'mpv', url: string, title: string): Promise<{ error?: string }> =>
      ipcRenderer.invoke('player:external', { app, url, title }),
    link: (source: string, cmd: string): Promise<{ url?: string; error?: string }> =>
      ipcRenderer.invoke('player:link', { source, cmd })
  },
  health: {
    start: (a: {
      items: [string, string][]
      workers: number
      timeout: number
    }): Promise<{ id: string; total: number }> => ipcRenderer.invoke('health:start', a),
    stop: (id: string) => ipcRenderer.invoke('health:stop', id),
    onProgress: (cb: (ev: HealthEvent) => void): Off => on('health:progress', cb)
  },
  downloads: {
    list: (): Promise<Download[]> => ipcRenderer.invoke('dl:list'),
    add: (url: string, name: string): Promise<{ error?: string; id?: string }> =>
      ipcRenderer.invoke('dl:add', { url, name }),
    pause: (id: string) => ipcRenderer.invoke('dl:pause', id),
    resume: (id: string) => ipcRenderer.invoke('dl:resume', id),
    remove: (id: string, file: boolean) => ipcRenderer.invoke('dl:remove', { id, file }),
    show: (file: string) => ipcRenderer.invoke('dl:show', file),
    open: (file: string) => ipcRenderer.invoke('dl:open', file),
    folder: () => ipcRenderer.invoke('dl:folder'),
    onProgress: (cb: (list: Download[]) => void): Off => on('dl:progress', cb)
  },
  openExternal: (url: string) => ipcRenderer.invoke('open:external', url),
  app: {
    info: (): Promise<{ version: string; electron: string; data: string; log: string }> =>
      ipcRenderer.invoke('app:info'),
    usage: (): Promise<{
      cache: { files: number; bytes: number }
      checks: { files: number; bytes: number }
    }> => ipcRenderer.invoke('app:usage'),
    clearCache: (): Promise<number> => ipcRenderer.invoke('app:clearCache'),
    openData: (): Promise<string> => ipcRenderer.invoke('app:openData'),
    openLog: (): Promise<string> => ipcRenderer.invoke('app:openLog'),
    /** returns where it was saved, or '' */
    saveBackup: (text: string): Promise<string> => ipcRenderer.invoke('app:saveBackup', text),
    /** the chosen backup's text, or '' */
    openBackup: (): Promise<string> => ipcRenderer.invoke('app:openBackup'),
    /** a playlist file the app was started with (Explorer, Finder, "Open with"), once */
    startFile: (): Promise<string> => ipcRenderer.invoke('app:startFile'),
    /** a playlist file opened from the system while the app runs */
    onOpenFile: (cb: (path: string) => void): Off => on('app:openFile', cb)
  },
  /** encrypt and decrypt saved logins with the system key store (sync: read before first paint) */
  secret: {
    seal: (text: string): string => ipcRenderer.sendSync('secret:seal', text),
    /** null when it can't be decrypted on this computer */
    open: (text: string): string | null => ipcRenderer.sendSync('secret:open', text)
  },
  update: {
    get: (): Promise<UpdateState> => ipcRenderer.invoke('update:get'),
    check: (): Promise<UpdateState> => ipcRenderer.invoke('update:check'),
    /** check on start and every few hours */
    setAuto: (on: boolean): Promise<void> => ipcRenderer.invoke('update:auto', on),
    /** restart into the downloaded version */
    install: (): Promise<void> => ipcRenderer.invoke('update:install'),
    /** open the release page in the browser */
    openPage: (): Promise<void> => ipcRenderer.invoke('update:page'),
    onState: (cb: (s: UpdateState) => void): Off => on('update:state', cb)
  },
  history: {
    list: (): Promise<HistoryMeta[]> => ipcRenderer.invoke('history:list'),
    open: (id: string): Promise<Record<string, unknown>> => ipcRenderer.invoke('history:open', id),
    remove: (id?: string): Promise<number> => ipcRenderer.invoke('history:delete', id),
    folder: () => ipcRenderer.invoke('history:folder')
  }
}

export type Api = typeof api
contextBridge.exposeInMainWorld('api', api)
