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

/* ---------- player ---------- */
export type PSection = 'live' | 'movies' | 'series'
export interface PItem {
  /** unique within the library */
  id: string
  name: string
  logo: string
  group: string
  /** playable URL (empty for a series: open its episodes) */
  url: string
  /** Xtream stream / series id or Stalker channel id, for EPG and episodes */
  ref?: string
  /** Stalker command, resolved to a fresh link when played */
  cmd?: string
  num?: number
  rating?: string
  year?: string
  /** guide channel id (tvg-id / epg_channel_id) */
  epg?: string
  /** days of catch-up the server keeps (Xtream tv_archive) */
  archive?: number
}
export interface PLibrary {
  error?: string
  /** stable key for favourites and history */
  key: string
  kind: 'm3u' | 'xtream' | 'stalker'
  title: string
  sections: Partial<Record<PSection, { groups: string[]; items: PItem[] }>>
  note?: string
  /** XMLTV guide URL, if the source has one */
  epgUrl?: string
  /** Xtream catch-up URL builder pieces */
  timeshift?: string
  /** M3U series grouped into shows: seasons and episodes by show item id */
  shows?: Record<string, PSeries>
  /** when it was last loaded from the server (ms) */
  fetched?: number
  /** opened from the copy on disk rather than the server */
  cached?: boolean
}
export interface PEpisode {
  id: string
  season: string
  num: number
  title: string
  url: string
  plot?: string
  duration?: string
  image?: string
}
export interface PSeries {
  error?: string
  plot?: string
  cover?: string
  seasons: string[]
  episodes: PEpisode[]
}
export interface PEpg {
  title: string
  start: number
  end: number
  desc?: string
}

/** A step of opening a playlist, for the progress shown while it loads. */
export interface LoadStep {
  label: string
  state: 'wait' | 'run' | 'done' | 'fail'
  detail?: string
}
export interface LoadProgress {
  source: string
  steps: LoadStep[]
  /** 0–100 */
  pct: number
}

/** One channel checked from the player. */
export interface HealthRow {
  id: string
  status: StreamStatus
  ms?: number
  reason: string
  /** best resolution, when the stream says */
  res?: string
}
export interface HealthEvent {
  id: string
  rows: HealthRow[]
  done: number
  total: number
  running: boolean
}

/* ---------- downloads ---------- */
export interface Download {
  id: string
  name: string
  url: string
  file: string
  got: number
  size: number
  state: 'queued' | 'running' | 'paused' | 'done' | 'error'
  error?: string
  speed: number
  at: number
}

/** Details for a film or series (from the server or TMDB). */
export interface PDetails {
  error?: string
  title?: string
  plot?: string
  year?: string
  rating?: string
  genre?: string
  duration?: string
  director?: string
  cast?: { name: string; role?: string; photo?: string }[]
  poster?: string
  backdrop?: string
  /** YouTube video id */
  trailer?: string
  source?: 'server' | 'tmdb'
}
