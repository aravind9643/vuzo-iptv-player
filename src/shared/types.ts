/* Types shared by the checking engine (main process) and the UI (renderer). */

export type LinkKind = 'm3u' | 'xtream' | 'stalker'
export type StreamStatus = 'ok' | 'blocked' | 'broken' | 'dead' | 'unknown'
export type CatKind = 'Live' | 'VOD' | 'Series'

/** [name, number of items or null when unknown] */
export type Category = [string, number | null]
export type Categories = Partial<Record<CatKind, Category[]>>

/** [emoji, label, value] */
export type SummaryRow = [string, string, string | number]

export interface Detected {
  kind: LinkKind
  url: string
  user?: string
  pass?: string
  mac?: string
  line: string
}

/** Result of checking one link (an M3U, an Xtream account or a Stalker MAC). */
export interface LinkResult {
  kind: LinkKind | '?'
  /** display URL: secrets masked, "  ·  MAC xx" appended for Stalker */
  url: string
  /** the line as pasted (holds the password for Xtream) */
  line: string
  ok: boolean
  error?: string
  seconds?: number
  summary?: SummaryRow[]
  categories?: Categories
  days_left?: number | null
  kind_note?: string
}

export interface ProbeResult {
  status: StreamStatus
  reason: string
  code: number | ''
  ms: number | ''
  type: string
  resolution: string
  bitrate: string
  codecs: string
  fps: string
  variants: number | ''
  server: string
  final_url: string
  segment: string
}

export interface Entry {
  name: string
  group: string
  logo: string
  tvg_id: string
  url: string
  extinf: string
}

export interface StreamRow extends ProbeResult {
  i: number
  name: string
  group: string
  logo: string
  tvg_id: string
  url: string
}

export interface AccountInfo {
  error?: string
  summary?: SummaryRow[]
  categories?: Categories
  days_left?: number | null
  history?: string
}

export interface StreamJobStart {
  error?: string
  job?: string
  total?: number
  groups?: number
  epg?: string
  skipped?: number
  cut?: number
}

export interface StreamOptions {
  source: string
  workers: number
  timeout: number
  limit: number
  liveOnly: boolean
}

export type HistoryKind = 'batch' | 'streams' | 'xtream' | 'stalker'
export interface HistoryMeta {
  id: string
  time: string
  kind: HistoryKind
  title: string
  ok: number
  bad: number
  total: number
}

export interface PlaylistRequest {
  line: string
  kinds: CatKind[]
  /** per kind: null = every category, else the names to keep */
  categories: Partial<Record<CatKind, string[] | null>>
  fmt: 'ts' | 'm3u8'
  mode: 'proxy' | 'direct'
}

export interface PlaylistResult {
  error?: string
  id?: string
  count?: number
  text?: string
  size?: number
  url?: string
  filename?: string
  note?: string
}
