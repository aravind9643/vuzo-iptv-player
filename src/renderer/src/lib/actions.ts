import type {
  AccountInfo,
  Detected,
  LinkResult,
  StreamJobStart,
  StreamRow
} from '../../../shared/types'
import { getState, setState, toast, type Mode } from './store'

const api = window.api
const KIND: Record<string, Mode> = {
  m3u: 'm3u',
  xtream: 'xt',
  stalker: 'st',
  text: 'm3u',
  many: 'many'
}

/* ---------- live progress pushed by the app ---------- */
api.batch.onProgress((ev) => {
  const r = getState().result
  if (r?.type !== 'batch' || r.id !== ev.id) return
  if (ev.result !== undefined && ev.i !== undefined) {
    const results = r.results.slice()
    results[ev.i] = ev.result
    const done = results.filter(Boolean).length
    setState({
      result: { ...r, results },
      status: {
        text: `Checking links: ${done} of ${results.length}`,
        stop: () => api.batch.stop(ev.id)
      }
    })
  }
  if (ev.done) {
    setState({ result: { ...r, done: true, history: ev.history ?? null }, status: null })
    const ok = r.results.filter((x) => x?.ok).length
    toast(`Done · ${ok} working of ${r.results.filter(Boolean).length}`, 'ok')
  }
})

api.streams.onProgress((ev) => {
  const r = getState().result
  if (r?.type !== 'streams' || r.start.job !== ev.id) return
  const rows = ev.rows.length ? [...r.rows, ...ev.rows] : r.rows
  setState({
    result: {
      ...r,
      rows,
      done: ev.done,
      total: ev.total,
      running: ev.running,
      seconds: ev.seconds,
      history: ev.history ?? r.history
    },
    status: ev.running
      ? {
          text: `Checking streams: ${ev.done.toLocaleString()} of ${ev.total.toLocaleString()} (${Math.round((100 * ev.done) / Math.max(1, ev.total))}%)`,
          stop: () => api.streams.stop(ev.id)
        }
      : null
  })
  if (!ev.running)
    toast(
      `Done · ${rows.filter((x) => x.status === 'ok').length.toLocaleString()} working streams`,
      'ok'
    )
})

/* ---------- detection of what was pasted ---------- */
let dt: ReturnType<typeof setTimeout> | undefined
/** settles once the latest text has been looked at */
let detecting: Promise<void> = Promise.resolve()
export function setText(text: string): void {
  setState({ text })
  clearTimeout(dt)
  let done = (): void => {}
  detecting = new Promise((r) => (done = r))
  dt = setTimeout(() => void look(text).finally(done), 180)
}

async function look(text: string): Promise<void> {
  const d = text.trim() ? await api.detect(text) : { kind: '', links: [] as Detected[] }
  const mode = KIND[d.kind] ?? ''
  const patch: Partial<ReturnType<typeof getState>> = { detected: d, mode }
  if (d.kind === 'xtream') {
    const l = d.links[0]
    let server = l.url
    try {
      server = new URL(l.url).origin
    } catch {
      /* keep */
    }
    patch.xt = { server, user: l.user ?? '', pass: l.pass ?? '' }
  }
  if (d.kind === 'stalker' && d.links[0].mac) patch.mac = d.links[0].mac
  setState(patch)
}

/** Put a link in the box and check it straight away. */
export async function checkText(text: string): Promise<void> {
  if (getState().busy) return
  setState({ view: 'check' })
  setText(text)
  await detecting
  await runCheck()
}

function acctFrom(
  kind: 'xtream' | 'stalker',
  data: AccountInfo,
  url: string,
  line: string
): LinkResult {
  const good = (data.summary ?? []).some(([, k, v]) => k === 'Status' && String(v).includes('✅'))
  return {
    kind,
    ok: good,
    summary: data.summary,
    categories: data.categories,
    days_left: data.days_left,
    url,
    line
  }
}

/* ---------- running checks ---------- */
export async function runCheck(): Promise<void> {
  const s = getState()
  if (s.busy) return
  const text = s.text.trim()
  if (!text && s.mode !== 'xt') {
    setState({ status: { text: 'Paste a link or a playlist first.', error: true } })
    return
  }
  setState({ busy: true, result: null, status: null, gq: '' })
  try {
    if (s.mode === 'many') await runBatch(text)
    else if (s.mode === 'xt') await runXtream()
    else if (s.mode === 'st') await runStalker(text)
    else await runStreams(text)
  } catch (e) {
    setState({ status: { text: `Something went wrong: ${(e as Error).message}`, error: true } })
  } finally {
    setState({ busy: false })
  }
}

async function runBatch(text: string): Promise<void> {
  setState({ status: { text: 'Starting…' } })
  const r = await api.batch.start(text)
  if (r.error || !r.id) {
    setState({ status: { text: r.error ?? 'Could not start', error: true } })
    return
  }
  if (r.capped) toast(`Checking the first ${r.total} of ${r.capped} links`)
  setState({
    layout: r.total! > 6 ? 'table' : 'cards',
    result: {
      type: 'batch',
      id: r.id,
      links: r.links!,
      results: r.links!.map(() => null),
      done: false,
      history: null
    },
    status: { text: `Checking links: 0 of ${r.total}`, stop: () => api.batch.stop(r.id!) }
  })
}

async function runXtream(): Promise<void> {
  const { xt } = getState()
  setState({
    status: {
      text: 'Contacting the server… counting channels can take up to a minute on big servers'
    }
  })
  const d = await api.xtreamInfo(xt)
  if (d.error) return setState({ status: { text: d.error, error: true } })
  const line = `${xt.server.replace(/\/$/, '')}/get.php?username=${encodeURIComponent(xt.user)}&password=${encodeURIComponent(xt.pass)}`
  setState({
    status: null,
    result: {
      type: 'account',
      kind: 'xtream',
      data: d,
      acct: acctFrom('xtream', d, `${xt.server.replace(/\/$/, '')}  (user ${xt.user})`, line)
    }
  })
}

async function runStalker(text: string): Promise<void> {
  const { mac, detected } = getState()
  if (!mac.trim())
    return setState({ status: { text: 'Enter the MAC address for this portal.', error: true } })
  const portal = detected.links[0]?.url || text
  setState({ status: { text: 'Logging in to the portal…' } })
  const d = await api.stalkerInfo({ portal, mac })
  if (d.error) return setState({ status: { text: d.error, error: true } })
  setState({
    status: null,
    result: {
      type: 'account',
      kind: 'stalker',
      data: d,
      acct: acctFrom(
        'stalker',
        d,
        `${portal}  ·  MAC ${mac.toUpperCase()}`,
        `${portal} ${mac.toUpperCase()}`
      )
    }
  })
}

export async function runStreams(
  source: string,
  override?: Partial<ReturnType<typeof getState>['opts']>
): Promise<void> {
  const o = { ...getState().opts, ...override }
  setState({ busy: true, status: { text: 'Downloading the playlist…' } })
  try {
    const d = await api.streams.start({
      source,
      workers: o.workers,
      timeout: o.timeout,
      limit: o.limit,
      liveOnly: o.liveOnly
    })
    if (d.error || !d.job)
      return setState({ status: { text: d.error ?? 'Could not start', error: true } })
    setState({
      result: {
        type: 'streams',
        start: d,
        rows: [],
        done: 0,
        total: d.total ?? 0,
        running: true,
        seconds: 0,
        history: null,
        source: /^https?:/.test(source) ? source : ''
      },
      status: {
        text: `Checking streams: 0 of ${d.total?.toLocaleString()}`,
        stop: () => api.streams.stop(d.job!)
      }
    })
  } finally {
    setState({ busy: false })
  }
}

/** Test the live channels of the Xtream account on screen. */
export function testXtreamStreams(): void {
  const { xt } = getState()
  const u = `${xt.server.replace(/\/$/, '')}/get.php?username=${encodeURIComponent(xt.user)}&password=${encodeURIComponent(xt.pass)}&type=m3u_plus&output=ts`
  const lim = getState().opts.limit || 500
  void runStreams(u, { liveOnly: true, limit: lim })
}

/* ---------- history ---------- */
export async function openSaved(id: string): Promise<void> {
  setState({ view: 'check', result: null, status: { text: 'Opening saved check…' }, gq: '' })
  const rec = (await api.history.open(id)) as Record<string, unknown> & { error?: string }
  if (rec.error) return setState({ status: { text: rec.error, error: true } })
  const saved = { time: String(rec.time) }
  if (rec.kind === 'batch') {
    const links = rec.links as Detected[]
    setText(String(rec.text ?? links.map((l) => l.line).join('\n')))
    setState({
      status: null,
      layout: links.length > 6 ? 'table' : 'cards',
      result: {
        type: 'batch',
        id: null,
        links,
        results: rec.results as LinkResult[],
        done: true,
        history: String(rec.id),
        saved
      }
    })
  } else if (rec.kind === 'streams') {
    const start = rec as unknown as StreamJobStart & {
      rows: StreamRow[]
      seconds: number
      source: string
    }
    if (start.source) setText(start.source)
    setState({
      status: null,
      result: {
        type: 'streams',
        start,
        rows: start.rows,
        done: start.rows.length,
        total: start.total ?? 0,
        running: false,
        seconds: start.seconds,
        history: String(rec.id),
        source: start.source,
        saved
      }
    })
  } else {
    const i = rec.input as {
      server?: string
      user?: string
      pass?: string
      portal?: string
      mac?: string
    }
    const data = rec.data as AccountInfo
    if (rec.kind === 'xtream') {
      const line = `${i.server!.replace(/\/$/, '')}/get.php?username=${encodeURIComponent(i.user!)}&password=${encodeURIComponent(i.pass!)}`
      setText(line)
      setState({
        xt: { server: i.server!, user: i.user!, pass: i.pass! },
        status: null,
        result: {
          type: 'account',
          kind: 'xtream',
          data,
          acct: acctFrom('xtream', data, `${i.server}  (user ${i.user})`, line),
          saved
        }
      })
    } else {
      setText(`${i.portal} ${i.mac}`)
      setState({
        mac: i.mac!,
        status: null,
        result: {
          type: 'account',
          kind: 'stalker',
          data,
          acct: acctFrom('stalker', data, `${i.portal}  ·  MAC ${i.mac}`, `${i.portal} ${i.mac}`),
          saved
        }
      })
    }
  }
}

/** Open a saved check and run it again. */
export async function rerunSaved(id: string): Promise<void> {
  if (getState().busy) return
  await openSaved(id)
  await detecting
  await runCheck()
}
