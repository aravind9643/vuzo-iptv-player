# Vuzo IPTV Player

Vuzo is a desktop IPTV player for Windows, macOS and Linux. It plays your live TV, films and series, and it can check which of your links still work.

It opens M3U playlists, Xtream Codes accounts and Stalker portals. Vuzo does not come with any channels: you add playlists from your own provider.

## Watch

- **Home**: a featured title, Continue watching, Recently watched and picks from your playlist.
- **Live TV**: channels by category, with long category lists grouped under headings.
  - The first click on a channel shows what's on now and next; a second click or Enter plays it.
  - Theater mode, a compact list, channel numbers, and a check for which channels work.
- **TV guide**: an XMLTV timeline from the provider (Xtream `xmltv.php` or the playlist's `url-tvg`) or from a file on your computer. Xtream channels that keep an archive can be replayed (catch-up).
- **Movies and Series**: poster grids, film details from TMDB (with your own free key) and series episodes, with resume.
- **Favourites and Watch history** across all your playlists.
- **Player**: HLS, MPEG-TS and video files, switching engine automatically when one fails. Includes picture-in-picture, full screen, aspect modes, stream info, and opening the stream in VLC or MPV when they're installed.
- **Downloads**: save films and episodes to your Downloads folder.
- **Find anything** with Ctrl+K: any channel, film, series or command.
- **Settings**: appearance, a PIN lock for chosen categories, and a backup of all your playlists and settings to one file.

## Check links

The **Link checker** tests links without opening them in the player:

- **M3U playlists**: probes every stream (TS, HLS, DASH) and reports status, response time, resolution, bitrate and codecs. Export the working streams as `.m3u`, or all results as CSV.
- **Xtream accounts**: status, expiry, connections, channel/film/series counts and categories, and optionally a test of the live streams.
- **Stalker portals**: a portal URL followed by MAC lines checks each MAC. Item counts per category are fetched when you ask for them.
- **Many links at once**: a card or table row for each link, with tabs, a filter and sorting.
- **Copy dialog**: presets, field choice, a category filter (`nba, us|, -adult`) and a live preview.
- **Playlist builder**: pick categories from an Xtream or Stalker account and get an `.m3u`. Stalker links can be served through the app so they stay fresh.
- **Saved checks**: every check is kept on your computer and can be reopened.

## Keyboard

Press `?` in the app for the full list. The most used keys:

| Key                 | Does                                    |
| ------------------- | --------------------------------------- |
| `Ctrl` `K`          | Find anything, run a command            |
| `/`                 | Search this section                     |
| `D` `L` `G` `M` `S` | Home, Live TV, TV guide, Movies, Series |
| `↑` `↓` `←` `→`     | Move through categories and channels    |
| `Enter`             | Watch the selected channel              |
| `Space`             | Play / pause                            |
| `F`                 | Full screen (while playing)             |
| `[` `]`             | Previous / next channel or episode      |
| `0`–`9`             | Jump to a channel number                |
| `T`                 | Theater mode in Live TV                 |

## Your data

Playlists, favourites, history and settings stay on your computer, in the app's data folder (Settings › About › Data folder › Open). Nothing is sent anywhere except requests to the playlists, guides and TMDB you set up yourself.

## Development

Made with Electron, React, TypeScript, Tailwind and Motion.

```bash
npm install
npm run dev          # run with hot reload
npm test             # engine tests (vitest)
npm run typecheck
npm run lint
npm run build:win    # Windows installer
npm run build:mac    # macOS .dmg
npm run build:linux  # AppImage, snap and deb
```

Installers are written to `dist/` as `Vuzo-IPTV-Player-<version>-setup.exe`, `.dmg` and `.AppImage`.

The checking and playlist engine runs in the main process (`src/main/engine`). The interface (`src/renderer`) talks to it only through the preload API (`src/preload`). Code shared by both lives in `src/shared`, including the app's name in `src/shared/brand.ts`.

## License

[MIT](LICENSE) © 2026 Aravind Merugu
