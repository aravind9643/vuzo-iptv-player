import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { PLAYLISTS } from './engine/playlist'
import { freshLink } from './engine/stalker'

/**
 * A tiny server on 127.0.0.1 so media players on this PC can open built playlists, and so Stalker channels can be
 * played with a fresh link each time. Only requests addressed to this PC by name are answered: a web page in a
 * browser cannot reach it through another host name (DNS rebinding).
 */
let port = 0
export const localBase = (): string => `http://127.0.0.1:${port}`

export function startLocalServer(preferred = 8765): Promise<void> {
  const server = http.createServer(async (req, res) => {
    const host = (req.headers.host ?? '').toLowerCase()
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      res.writeHead(403).end()
      return
    }
    const url = new URL(req.url ?? '/', localBase())
    const m = url.pathname.match(/^\/playlist\/(\w+)\.m3u8?$/)
    if (m) {
      const text = PLAYLISTS.get(m[1])
      if (text === undefined) {
        res
          .writeHead(404, { 'content-type': 'text/plain' })
          .end('This playlist was built in an earlier session - build it again.')
        return
      }
      res.writeHead(200, { 'content-type': 'audio/x-mpegurl; charset=utf-8' }).end(text)
      return
    }
    if (url.pathname === '/stalker/play') {
      const portal = url.searchParams.get('portal') ?? ''
      const mac = url.searchParams.get('mac') ?? ''
      const cmd = url.searchParams.get('cmd') ?? ''
      try {
        res.writeHead(302, { location: await freshLink(portal, mac, cmd) }).end()
      } catch (e) {
        res
          .writeHead(502, { 'content-type': 'text/plain' })
          .end(`Portal gave no link: ${(e as Error).message}`)
      }
      return
    }
    res.writeHead(404).end()
  })
  return new Promise((resolve) => {
    server.once('error', () => {
      server.listen(0, '127.0.0.1', () => {
        port = (server.address() as AddressInfo).port // preferred port busy: any free one
        resolve()
      })
    })
    server.listen(preferred, '127.0.0.1', () => {
      port = (server.address() as AddressInfo).port
      resolve()
    })
  })
}
