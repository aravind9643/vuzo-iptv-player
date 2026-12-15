# Vuzo IPTV Player

Vuzo is a desktop IPTV player for Windows, macOS and Linux. It plays your live TV, films and series, and it can check which of your links still work.

It opens M3U playlists, Xtream Codes accounts and Stalker portals. Vuzo does not come with any channels: you add playlists from your own provider.

## Download

Get the latest version from the [Releases page](https://github.com/aravind9643/vuzo-iptv-player/releases/latest):

- **Windows 10 and 11**: `…-windows-setup.exe`
- **macOS**: `…-mac-arm64.dmg` for Apple Silicon (M1 and later), `…-mac-x64.dmg` for Intel
- **Linux**: `…-linux-x86_64.AppImage` for any distro, or `…-linux-amd64.deb` for Debian, Ubuntu and Mint

The app isn't signed with a paid certificate yet, so Windows and macOS ask you to confirm the first time. The release notes say how.

## Watch

- **Add a playlist** from a link, an Xtream or Stalker login, pasted text, or a file. No playlist yet? **Try it** adds four public test streams to look around with. Drop an `.m3u` or `.m3u8` file anywhere on the window, or open one from Explorer or Finder with **Open with › Vuzo IPTV Player**.
- **Home**: a featured title, Continue watching, Recently watched and picks from your playlist.
- **Live TV**: channels by category, with long category lists grouped under headings.
  - The first click on a channel shows what's on now and next; a second click or Enter plays it.
  - Theater mode, a compact list, channel numbers, and a check for which channels work.
- **TV guide**: an XMLTV timeline from the provider (Xtream `xmltv.php` or the playlist's `url-tvg`) or from a file on your computer. Xtream channels that keep an archive can be replayed (catch-up).
- **Movies and Series**: poster grids, film details from TMDB (with your own free key) and series episodes, with resume.
- **Favourites and Watch history** across all your playlists.
- **Player**: HLS, MPEG-TS and video files, switching engine automatically when one fails. Includes subtitles (from the stream or an `.srt`/`.vtt` file), a sleep timer, media keys and the system's media controls, picture-in-picture, full screen, aspect modes, stream info, and opening the stream in VLC or MPV when they're installed. When the network drops, the app says so and restarts the stream once it's back.
- **Downloads**: save films and episodes to your Downloads folder.
- **Find anything** with Ctrl+K: any channel, film, series or command.
- **Settings**: appearance, a PIN lock for chosen categories, and a backup of all your playlists and settings to one file.
- **Updates**: on Windows and with the Linux AppImage, new versions download in the background and install when you restart. On macOS and with the .deb, the app tells you when one is out.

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

| Key                 | Does                                          |
| ------------------- | --------------------------------------------- |
| `Ctrl` `K`          | Find anything, run a command                  |
| `/`                 | Search this section                           |
| `D` `L` `G` `M` `S` | Home, Live TV, TV guide, Movies, Series       |
| `↑` `↓` `←` `→`     | Move through categories, channels and posters |
| `Enter`             | Watch the selected channel, open a film       |
| `Space`             | Play / pause                                  |
| `F`                 | Full screen (while playing)                   |
| `[` `]`             | Previous / next channel or episode            |
| `0`–`9`             | Jump to a channel number                      |
| `T`                 | Theater mode in Live TV                       |

## Your data

Playlists, favourites, history and settings stay on your computer, in the app's data folder (Settings › About › Data folder › Open). Nothing is sent anywhere except requests to the playlists, guides and TMDB you set up yourself.

## Development

Made with Electron, React, TypeScript, Tailwind and Motion.

```bash
npm install
npm run dev          # run with hot reload
npm test             # engine tests (vitest)
npm run test:ui      # opens the bundled app and checks its screens (run `npx electron-vite build` first)
npm run typecheck
npm run lint
```

### Branches

`main` holds code that is released or ready to release, and is protected: nothing is pushed to it directly.

1. Start each change on its own branch from `main`: `feature/…` for something new, `fix/…` for a bug, `chore/…` for upkeep.
2. Push the branch and open a pull request into `main`. Give it a label (`feature`, `fix`, `accessibility`, `security` or `chore`): release notes are grouped by these (`.github/release.yml`).
3. The CI workflow (`.github/workflows/ci.yml`) type-checks, lints, tests and bundles it, then opens the app and checks its main screens (`e2e/smoke.mjs`). Merge once it passes; the branch is then deleted.

### Releases

Installers are built only by GitHub Actions, on Windows, macOS and Linux machines. To publish a release, set the new `version` in `package.json` through a pull request, then tag `main` once it's merged:

```bash
git switch main && git pull
git tag v1.0.1
git push origin v1.0.1
```

GitHub Actions then builds the installers and publishes them as a release (`.github/workflows/release.yml`). To build them without publishing, run the Release workflow by hand from the Actions tab; the installers are then attached to the run.

The checking and playlist engine runs in the main process (`src/main/engine`). The interface (`src/renderer`) talks to it only through the preload API (`src/preload`). Code shared by both lives in `src/shared`, including the app's name in `src/shared/brand.ts`.

## License

[MIT](LICENSE) © 2026 Aravind Merugu
