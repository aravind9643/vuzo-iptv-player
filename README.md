# IPTV Checker (desktop)

A desktop app for checking IPTV links, built with Electron, React, TypeScript, Tailwind and Motion.

- **M3U playlists**: probes every stream (TS, HLS, DASH) and reports status, response time, resolution, bitrate and codecs. Export the working streams as `.m3u`, or the full results as CSV.
- **Xtream accounts**: shows status, expiry, connections, channel/movie/series counts and categories. Can also test the account's live streams.
- **Stalker portals**: a portal URL followed by MAC lines checks each MAC. Item counts per category are fetched on demand.
- **Many links at once**: a card or table for each link, with tabs, a global filter and sorting.
- **Copy dialog**: presets, field choice, a category filter (`nba, us|, -adult`) and a live preview.
- **Playlist builder**: pick categories from an Xtream or Stalker account and get an `.m3u`. Stalker links can be served through the app so they stay fresh.
- **History**: every check is saved locally under the app's user-data folder and can be reopened.

## Development

```bash
npm install
npm run dev        # run with hot reload
npm test           # engine tests (vitest)
npm run typecheck
npm run build:win  # installer
```

The checking engine runs in the main process (`src/main/engine`). The UI (`src/renderer`) talks to it only through the preload API.
