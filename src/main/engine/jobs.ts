import { randomBytes } from 'node:crypto'
import type {
  Detected,
  Entry,
  LinkResult,
  ProbeResult,
  StreamJobStart,
  StreamOptions,
  StreamRow
} from '../../shared/types'
import { checkLink } from './check'
import { detect, mask } from './detect'
import type { History } from './history'
import { pool } from './http'
import { VOD, loadText, parseM3U } from './m3u'
import { probe } from './probe'

const newId = (): string => randomBytes(5).toString('hex')

export function batchTitle(lines: string[]): string {
  const hosts: string[] = []
  for (const l of lines) {
    let h: string
    try {
      h = new URL(detect(l).url).hostname
    } catch {
      h = l.slice(0, 40)
    }
    if (!hosts.includes(h)) hosts.push(h)
  }
  return `${lines.length} link${lines.length === 1 ? '' : 's'} · ${hosts.slice(0, 3).join(', ')}${hosts.length > 3 ? ` +${hosts.length - 3}` : ''}`
}

/** Many links checked 4 at a time; each result is pushed as soon as it is ready. */
export class Batch {
  id = newId()
  results: (LinkResult | null)[]
  links: Detected[]
  cancelled = false
  history: string | null = null

  constructor(
    public lines: string[],
    private text: string,
    private emit: (
      ev:
        | { id: string; i: number; result: LinkResult }
        | { id: string; done: true; history: string | null }
    ) => void,
    private store: History
  ) {
    this.results = lines.map(() => null)
    this.links = lines.map((l) => detect(l))
  }

  async run(): Promise<void> {
    await pool(
      this.lines,
      4,
      async (line, i) => {
        let r: LinkResult
        try {
          r = await checkLink(line)
        } catch (e) {
          r = { kind: '?', url: line.slice(0, 80), line, ok: false, error: (e as Error).message }
        }
        this.results[i] = r
        this.emit({ id: this.id, i, result: r })
      },
      () => this.cancelled
    )
    const done = this.results.filter(Boolean) as LinkResult[]
    const ok = done.filter((r) => r.ok).length
    this.history = await this.store.save(
      'batch',
      batchTitle(this.lines),
      { text: this.text, links: this.links, results: this.results },
      ok,
      done.length - ok
    )
    this.emit({ id: this.id, done: true, history: this.history })
  }
}

/** Every stream of a playlist tested; rows are pushed in small bundles. */
export class StreamJob {
  id = newId()
  results: (ProbeResult | null)[]
  order: number[] = []
  cancelled = false
  running = false
  started = Date.now()
  finished = 0
  history: string | null = null
  private pending: StreamRow[] = []
  private timer: NodeJS.Timeout | null = null

  constructor(
    public entries: Entry[],
    public header: Record<string, string>,
    public secrets: string[],
    public title: string,
    public source: string,
    public meta: Record<string, unknown>,
    private emit: (ev: {
      id: string
      rows: StreamRow[]
      done: number
      total: number
      running: boolean
      seconds: number
      history?: string | null
    }) => void,
    private store: History
  ) {
    this.results = entries.map(() => null)
  }

  row(i: number): StreamRow {
    const e = this.entries[i]
    const r = this.results[i]!
    const hide = (t: string): string => mask(t, ...this.secrets)
    return {
      ...r,
      i,
      name: e.name,
      group: e.group,
      logo: e.logo,
      tvg_id: e.tvg_id,
      url: hide(e.url),
      final_url: hide(r.final_url)
    }
  }

  private flush(): void {
    this.timer = null
    const rows = this.pending
    this.pending = []
    this.emit({
      id: this.id,
      rows,
      done: this.order.length,
      total: this.entries.length,
      running: this.running,
      seconds: (Date.now() - this.started) / 1000
    })
  }

  async run(workers: number, timeout: number): Promise<void> {
    this.running = true
    await pool(
      this.entries,
      Math.max(1, Math.min(workers, 64)),
      async (e, i) => {
        this.results[i] = await probe(e.url, timeout)
        this.order.push(i)
        this.pending.push(this.row(i))
        this.timer ??= setTimeout(() => this.flush(), 250)
      },
      () => this.cancelled
    )
    if (this.timer) clearTimeout(this.timer)
    this.running = false
    this.finished = Date.now()
    const ok = this.results.filter((r) => r?.status === 'ok').length
    this.history = await this.store.save(
      'streams',
      this.title,
      {
        source: this.source,
        header: this.header,
        meta: this.meta,
        secrets: this.secrets,
        entries: this.entries,
        results: this.results,
        order: this.order,
        seconds: (this.finished - this.started) / 1000
      },
      ok,
      this.order.length - ok
    )
    const rows = this.pending
    this.pending = []
    this.emit({
      id: this.id,
      rows,
      done: this.order.length,
      total: this.entries.length,
      running: false,
      seconds: (this.finished - this.started) / 1000,
      history: this.history
    })
  }

  /** Rebuild from history so the table, filters and exports work again. */
  static restore(rec: Record<string, unknown>, emit: StreamJob['emit'], store: History): StreamJob {
    const j = new StreamJob(
      rec.entries as Entry[],
      (rec.header ?? {}) as Record<string, string>,
      (rec.secrets ?? []) as string[],
      String(rec.title),
      String(rec.source ?? ''),
      (rec.meta ?? {}) as Record<string, unknown>,
      emit,
      store
    )
    j.results = rec.results as (ProbeResult | null)[]
    j.order = (rec.order as number[]) ?? j.results.flatMap((r, i) => (r ? [i] : []))
    j.finished = Date.now()
    j.started = j.finished - Number(rec.seconds ?? 0) * 1000
    j.history = String(rec.id)
    return j
  }

  start(): StreamJobStart {
    return {
      job: this.id,
      total: this.entries.length,
      groups: new Set(this.entries.map((e) => e.group)).size,
      epg: this.header['url-tvg'] || this.header['x-tvg-url'] || '',
      ...(this.meta as object)
    }
  }
}

/** Load a playlist (URL or text) and prepare a stream job. */
export async function prepareStreams(
  o: StreamOptions,
  emit: StreamJob['emit'],
  store: History
): Promise<StreamJob | { error: string }> {
  const src = o.source.trim()
  let parsed
  try {
    parsed = parseM3U(await loadText(src))
  } catch (e) {
    return { error: `Could not load the playlist: ${(e as Error).message}` }
  }
  let entries = parsed.entries
  if (!entries.length) return { error: 'No streams found in that playlist.' }
  let skipped = 0
  let cut = 0
  if (o.liveOnly) {
    const live = entries.filter((e) => !VOD.test(e.url))
    skipped = entries.length - live.length
    entries = live
  }
  if (o.limit && entries.length > o.limit) {
    entries = entries.slice(0, o.limit)
    cut = 1
  }
  if (!entries.length) return { error: 'No live streams found (only movies / series).' }
  let pw = ''
  if (/^https?:\/\//.test(src)) {
    try {
      pw = new URL(src).searchParams.get('password') ?? ''
    } catch {
      /* not a URL */
    }
  }
  const isUrl = /^https?:\/\//.test(src)
  const title = isUrl
    ? mask(src, pw).slice(0, 120)
    : `Pasted playlist · ${entries.length.toLocaleString('en-US')} streams`
  return new StreamJob(
    entries,
    parsed.header,
    pw ? [pw] : [],
    title,
    isUrl ? src : '',
    { skipped, cut },
    emit,
    store
  )
}
