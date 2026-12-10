# IPTV Player

A desktop IPTV player with a built-in link checker, made with Electron, React, TypeScript, Tailwind and Motion.

- **Watch**: open an M3U playlist, an Xtream account or a Stalker portal and browse Live TV, Movies and Series by category.
  - Search, favourites and recently watched.
  - Series episodes and an EPG now/next panel.
  - Plays HLS, MPEG-TS and video files, switching engine automatically if one fails.
  - Keyboard control, channel numbers, resume, picture-in-picture and full screen.
  - Reopens your last source on start.
  - **TV guide**: XMLTV timeline (Xtream `xmltv.php` or the playlist's `url-tvg`), with catch-up replay on Xtream channels that keep an archive.
  - Poster grid for movies and series, with a Continue watching row.
  - Command palette (Ctrl+K) to jump to any channel, film or action.
  - Opens the current stream in VLC or MPV when they're installed.

The **Check** section tests links:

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

## Credits

The player layout (icon rail, playlist switcher, dashboard, Live TV with day guide, film and series pages, Add playlist dialog) follows [IPTVnator](https://github.com/4gray/iptvnator) by 4gray, MIT licence.
