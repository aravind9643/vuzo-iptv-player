import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { categoryCounts } from './categories'
import { daysLeft, parseDate, shortDate } from './dates'
import { detect, expandLines, mask } from './detect'
import { parseM3U } from './m3u'
import { exportStreams, extinf } from './playlist'
import { probe } from './probe'
import { xtreamParts } from './xtream'

describe('detect', () => {
  it('recognises Xtream get.php links', () => {
    const d = detect('http://host:8080/get.php?username=u&password=p&type=m3u_plus')
    expect(d).toMatchObject({ kind: 'xtream', user: 'u', pass: 'p' })
  })
  it('recognises a single Xtream channel link', () => {
    expect(detect('http://host/live/bob/secret/123.ts')).toMatchObject({
      kind: 'xtream',
      url: 'http://host',
      user: 'bob',
      pass: 'secret'
    })
  })
  it('recognises Stalker portals with and without a MAC', () => {
    expect(detect('http://portal.tv/c/ 00:1a:79:12:34:56')).toMatchObject({
      kind: 'stalker',
      mac: '00:1A:79:12:34:56'
    })
    expect(detect('http://portal.tv/c/')).toMatchObject({ kind: 'stalker', mac: '' })
  })
  it('falls back to M3U', () => {
    expect(detect('https://example.com/list.m3u').kind).toBe('m3u')
  })
})

describe('expandLines', () => {
  it('pairs MAC lines with the portal above them', () => {
    const out = expandLines('http://p/c/\n00:1A:79:00:00:01\n00:1A:79:00:00:02\nhttp://x/list.m3u')
    expect(out).toEqual([
      'http://p/c/ 00:1A:79:00:00:01',
      'http://p/c/ 00:1A:79:00:00:02',
      'http://x/list.m3u'
    ])
  })
  it('keeps a portal that has no MAC lines', () => {
    expect(expandLines('http://p/c/\nhttp://x/a.m3u')).toEqual(['http://p/c/', 'http://x/a.m3u'])
  })
  it('splits several MACs on one line and skips comments', () => {
    expect(expandLines('# note\nhttp://p/c/ 00:1A:79:00:00:01 00:1A:79:00:00:02')).toHaveLength(2)
  })
})

describe('mask', () => {
  it('hides plain and URL-encoded secrets', () => {
    expect(mask('u=a&p=p@ss&q=p%40ss', 'p@ss')).toBe('u=a&p=***&q=***')
  })
})

describe('dates', () => {
  const now = new Date(2026, 11, 10, 12).getTime()
  it('parses the formats portals use', () => {
    expect(daysLeft('April 8, 2027, 3:33 am', now)).toBe(118)
    expect(daysLeft('2027-01-31', now)).toBe(51)
    expect(daysLeft('2027-01-31 10:00:00', now)).toBe(51)
    expect(daysLeft('31.01.2027', now)).toBe(51)
    expect(daysLeft('December 9, 2026, 12:00 am', now)).toBeLessThan(0)
  })
  it('returns null for empty or placeholder dates', () => {
    expect(parseDate('0000-00-00 00:00:00')).toBeNull()
    expect(daysLeft('')).toBeNull()
    expect(daysLeft('soon')).toBeNull()
  })
  it('formats unix timestamps', () => {
    expect(shortDate(1806451200)).toBe('3/31/2027')
    expect(shortDate(null)).toBe('Unlimited')
  })
})

describe('parseM3U', () => {
  it('reads header, attributes and names', () => {
    const { header, entries } = parseM3U(
      '#EXTM3U url-tvg="http://e/g.xml"\n#EXTINF:-1 tvg-id="bbc" tvg-logo="l.png" group-title="UK",BBC One\nhttp://s/1.ts\nhttp://s/raw.ts\n'
    )
    expect(header['url-tvg']).toBe('http://e/g.xml')
    expect(entries[0]).toMatchObject({
      name: 'BBC One',
      group: 'UK',
      tvg_id: 'bbc',
      logo: 'l.png',
      url: 'http://s/1.ts'
    })
    expect(entries[1]).toMatchObject({ name: 'raw.ts', group: '' })
  })
})

describe('categories and playlists', () => {
  it('counts items per category and keeps empty ones', () => {
    const names = new Map([
      ['1', 'News'],
      ['2', 'Sport'],
      ['3', 'Empty']
    ])
    expect(categoryCounts(names, ['1', '2', '2'])).toEqual([
      ['News', 1],
      ['Sport', 2],
      ['Empty', 0]
    ])
  })
  it('writes safe EXTINF lines', () => {
    expect(extinf('A "B"', 'G')).toBe(
      `#EXTINF:-1 tvg-id="" tvg-name="A 'B'" tvg-logo="" group-title="G",A "B"`
    )
  })
  it('exports working streams and CSV', () => {
    const entries = [
      { name: 'A', group: 'G', logo: '', tvg_id: '', url: 'http://a', extinf: '' },
      { name: 'B, the "best"', group: 'G', logo: '', tvg_id: '', url: 'http://b', extinf: '' }
    ]
    const base = {
      reason: '',
      code: 200,
      ms: 10,
      type: '',
      resolution: '',
      bitrate: '',
      codecs: '',
      fps: '',
      variants: '',
      server: '',
      final_url: '',
      segment: ''
    } as const
    const results = [
      { ...base, status: 'ok' as const },
      { ...base, status: 'dead' as const }
    ]
    const m3u = exportStreams(entries, results, {}, 'm3u', 'ok')
    expect(m3u).toContain('http://a')
    expect(m3u).not.toContain('http://b')
    expect(exportStreams(entries, results, {}, 'csv', 'all')).toContain('"B, the ""best"""')
  })
  it('splits Xtream server links', () => {
    expect(xtreamParts('http://h:8080/get.php?username=u&password=p')).toEqual({
      base: 'http://h:8080',
      user: 'u',
      pw: 'p'
    })
  })
})

describe('probe (against a local test server)', () => {
  let server: http.Server
  let base = ''
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const u = req.url ?? ''
      if (u === '/ts')
        res.writeHead(200, { 'content-type': 'video/mp2t' }).end(Buffer.from([0x47, 0, 0, 0]))
      else if (u === '/master.m3u8')
        res
          .writeHead(200)
          .end(
            '#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=3000000,RESOLUTION=1920x1080,CODECS="avc1,mp4a"\nmedia.m3u8\n'
          )
      else if (u === '/media.m3u8') res.writeHead(200).end('#EXTM3U\n#EXTINF:6,\nseg1.ts\n')
      else if (u === '/seg1.ts') res.writeHead(200, { 'content-type': 'video/mp2t' }).end('G')
      else if (u === '/nosegs.m3u8') res.writeHead(200).end('#EXTM3U\n#EXTINF:6,\nmissing.ts\n')
      else if (u === '/redirect') res.writeHead(302, { location: '/ts' }).end()
      else if (u === '/forbidden') res.writeHead(403).end()
      else if (u === '/html') res.writeHead(200, { 'content-type': 'text/html' }).end('<html>')
      else res.writeHead(404).end()
    })
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => new Promise<void>((r) => server.close(() => r())))

  it('detects a TS stream', async () =>
    expect(await probe(`${base}/ts`)).toMatchObject({ status: 'ok', type: 'MPEG-TS' }))
  it('follows HLS to the first segment', async () => {
    expect(await probe(`${base}/master.m3u8`)).toMatchObject({
      status: 'ok',
      type: 'HLS',
      resolution: '1080p',
      bitrate: '3.0 Mbps',
      variants: 1
    })
  })
  it('marks HLS with a missing segment as broken', async () => {
    expect((await probe(`${base}/nosegs.m3u8`)).status).toBe('broken')
  })
  it('follows redirects and reports the final URL', async () => {
    expect(await probe(`${base}/redirect`)).toMatchObject({ status: 'ok', final_url: `${base}/ts` })
  })
  it('maps HTTP errors', async () => {
    expect((await probe(`${base}/forbidden`)).status).toBe('blocked')
    expect((await probe(`${base}/gone`)).status).toBe('dead')
    expect((await probe(`${base}/html`)).status).toBe('unknown')
  })
  it('reports unknown hosts as dead', async () => {
    expect((await probe('http://nonexistent.invalid/x.ts', 5)).status).toBe('dead')
  })
})

describe('player library', () => {
  it('splits an M3U into live, movies and series with groups', async () => {
    const { loadLibrary } = await import('./player')
    const text = [
      '#EXTM3U',
      '#EXTINF:-1 tvg-logo="l.png" group-title="News",CNN',
      'http://h/live/u/p/1.ts',
      '#EXTINF:-1 group-title="Films",Heat',
      'http://h/movie/u/p/2.mp4',
      '#EXTINF:-1 group-title="Shows",Ep 1',
      'http://h/series/u/p/3.mkv'
    ].join('\n')
    const lib = await loadLibrary(text)
    expect(lib.error).toBeUndefined()
    expect(lib.kind).toBe('m3u')
    expect(lib.sections.live?.items[0]).toMatchObject({ name: 'CNN', group: 'News', logo: 'l.png' })
    expect(lib.sections.movies?.groups).toEqual(['Films'])
    expect(lib.sections.series?.items).toHaveLength(1)
  })
})

describe('xmltv guide', () => {
  it('parses channels, programmes and time zones', async () => {
    const { parseXmltv, xmltvTime, norm } = await import('./epg')
    expect(xmltvTime('20261210180000 +0100')).toBe(Date.UTC(2026, 11, 10, 17, 0, 0))
    const now = Date.UTC(2026, 11, 10, 17, 30)
    const g = parseXmltv(
      `<tv><channel id="cnn.us"><display-name>CNN HD</display-name></channel>
       <programme start="20261210170000 +0000" stop="20261210180000 +0000" channel="cnn.us"><title lang="en">News &amp; More</title><desc>Live</desc></programme>
       <programme start="20261201170000 +0000" stop="20261201180000 +0000" channel="cnn.us"><title>Old</title></programme></tv>`,
      now
    )
    expect(g.byId.get('cnn.us')).toEqual([
      {
        title: 'News & More',
        desc: 'Live',
        start: Date.UTC(2026, 11, 10, 17),
        end: Date.UTC(2026, 11, 10, 18)
      }
    ])
    expect(g.byName.get(norm('US: CNN (backup)'))).toBe('cnn.us')
  })
})

describe('downloads', () => {
  it('downloads a file, and resumes a partial one with a range request', async () => {
    const http = await import('node:http')
    const fs = await import('node:fs')
    const os = await import('node:os')
    const path = await import('node:path')
    const { Downloads } = await import('./downloads')
    const body = Buffer.alloc(300_000, 7)
    const ranges: string[] = []
    const srv = http.createServer((req, res) => {
      const m = /bytes=(\d+)-/.exec(req.headers.range ?? '')
      ranges.push(req.headers.range ?? '')
      const from = m ? +m[1] : 0
      res.writeHead(m ? 206 : 200, { 'content-length': body.length - from })
      res.end(body.subarray(from))
    })
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r))
    const url = `http://127.0.0.1:${(srv.address() as { port: number }).port}/film.mp4`
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dl-'))
    let last: { state: string; file: string }[] = []
    const dl = new Downloads(
      () => dir,
      (l) => (last = l),
      path.join(dir, 'list.json')
    )
    // a partial file from an earlier session
    fs.writeFileSync(path.join(dir, 'Film.mp4.part'), body.subarray(0, 100_000))
    expect(dl.add('http://x/live.m3u8', 'x').error).toMatch(/HLS/)
    // reuse the .part name: add() picks "Film.mp4" since it does not exist yet
    dl.add(url, 'Film')
    for (let i = 0; i < 100 && last[0]?.state !== 'done'; i++)
      await new Promise((r) => setTimeout(r, 30))
    expect(last[0].state).toBe('done')
    expect(ranges.at(-1)).toBe('bytes=100000-')
    expect(fs.readFileSync(last[0].file).equals(body)).toBe(true)
    srv.close()
  })

  it('reads a gzipped guide file from disk', async () => {
    const fs = await import('node:fs')
    const os = await import('node:os')
    const path = await import('node:path')
    const zlib = await import('node:zlib')
    const { loadGuide } = await import('./epg')
    const now = new Date()
    const t = (d: Date): string => d.toISOString().replace(/[-:T]/g, '').slice(0, 14) + ' +0000'
    const xml = `<tv><programme start="${t(new Date(+now - 1800e3))}" stop="${t(new Date(+now + 1800e3))}" channel="a"><title>Now on</title></programme></tv>`
    const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'epg-')), 'g.xml.gz')
    fs.writeFileSync(f, zlib.gzipSync(xml))
    const g = await loadGuide(f)
    expect(g.byId.get('a')?.[0].title).toBe('Now on')
  })
})
