import type { AccountInfo, LinkResult, SummaryRow } from '../../shared/types'
import { groups } from './categories'
import { detect, mask } from './detect'
import { HttpError, NetError, pool } from './http'
import { VOD, loadText, parseM3U } from './m3u'
import { probe } from './probe'
import { stalkerInfo } from './stalker'
import { xtreamInfo } from './xtream'

const XT_PATH = /^\/(?:live\/)?([^/]+)\/([^/]+)\/\d+(?:\.\w+)?$/

/** A quick look at an M3U: counts, groups and a sample of streams tested. */
export async function m3uOverview(
  url: string,
  sample = 10,
  timeout = 10
): Promise<AccountInfo & { xtream?: [string, string, string] }> {
  let text: string
  try {
    text = await loadText(url)
  } catch (e) {
    if (e instanceof HttpError)
      return {
        error:
          `HTTP ${e.code}` +
          (e.code === 404 ? ' - not found' : [401, 403].includes(e.code) ? ' - refused' : '')
      }
    if (e instanceof NetError)
      return {
        error: e.dns ? 'Server not found' : `Server not reachable (${e.message.slice(0, 60)})`
      }
    return { error: `Cannot load it (${(e as Error).name})` }
  }
  const { header, entries } = parseM3U(text)
  if (!entries.length) return { error: 'Not a playlist (no streams inside)' }
  const live = entries.filter((e) => !VOD.test(e.url))
  const base = live.length ? live : entries
  const step = Math.max(1, Math.floor(base.length / sample))
  const picks = base.filter((_, i) => i % step === 0).slice(0, sample) // spread over the list
  const res = new Array(picks.length)
  await pool(picks, sample, async (e, i) => {
    res[i] = await probe(e.url, timeout)
  })
  const ok = res.filter((r) => r.status === 'ok').length
  const vod = entries.filter((e) => VOD.test(e.url))
  const summary: SummaryRow[] = [
    ['📡', 'Live Channels', live.length.toLocaleString('en-US')],
    ['🎬', 'Movies & Series', vod.length.toLocaleString('en-US')],
    ['🗂️', 'Groups', new Set(entries.map((e) => e.group)).size.toLocaleString('en-US')],
    ['🧪', 'Sample test', `${ok} of ${res.length} working`],
    ['🤝', 'Status', ok ? '✅ Working' : '❌ Not working'],
    ['📅', 'EPG', header['url-tvg'] || header['x-tvg-url'] ? 'yes' : 'no']
  ]
  const out: AccountInfo & { xtream?: [string, string, string] } = {
    summary,
    categories: { Live: groups(live), VOD: groups(vod) }
  }
  try {
    const first = new URL(entries[0].url)
    const m = first.pathname.match(XT_PATH)
    if (m)
      out.xtream = [
        `${first.protocol}//${first.host}`,
        decodeURIComponent(m[1]),
        decodeURIComponent(m[2])
      ]
  } catch {
    /* not a URL */
  }
  return out
}

/** Everything worth knowing about one pasted link, without testing every channel. */
export async function checkLink(line: string): Promise<LinkResult> {
  const t0 = Date.now()
  const d = detect(line)
  const out: LinkResult = { kind: d.kind, url: mask(d.url, d.pass), line: line.trim(), ok: false }
  if (d.mac) out.url += '  ·  MAC ' + d.mac
  let info: AccountInfo & { xtream?: [string, string, string] }
  if (d.kind === 'xtream') info = await xtreamInfo(d.url, d.user, d.pass)
  else if (d.kind === 'stalker')
    info = d.mac
      ? await stalkerInfo(d.url, d.mac)
      : { error: 'Add the MAC address on the same line, e.g.  http://host/c/  00:1A:79:12:34:56' }
  else {
    info = await m3uOverview(d.url)
    if (info.xtream) {
      // an M3U whose channels are Xtream links: show the account as well
      const acc = await xtreamInfo(...info.xtream)
      if (!acc.error) {
        info.summary = [...(acc.summary ?? []), ...(info.summary ?? [])]
        info.days_left = acc.days_left
        out.kind_note = 'Xtream account'
      }
      delete info.xtream
    }
  }
  Object.assign(out, info)
  out.seconds = Math.round((Date.now() - t0) / 100) / 10
  if (!info.error)
    out.ok = (info.summary ?? []).some(([, k, v]) => k === 'Status' && String(v).includes('✅'))
  return out
}
