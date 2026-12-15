## Download

| System               | File                                       |
| -------------------- | ------------------------------------------ |
| Windows 10 and 11    | `Vuzo-IPTV-Player-…-windows-setup.exe`     |
| macOS, Apple Silicon | `Vuzo-IPTV-Player-…-mac-arm64.dmg`         |
| macOS, Intel         | `Vuzo-IPTV-Player-…-mac-x64.dmg`           |
| Linux, any distro    | `Vuzo-IPTV-Player-…-linux-x86_64.AppImage` |
| Debian, Ubuntu, Mint | `Vuzo-IPTV-Player-…-linux-amd64.deb`       |

Vuzo does not come with any channels: add a playlist from your own provider.

## First start

The app isn't signed with a paid Microsoft or Apple certificate yet, so the first start asks you to confirm.

- **Windows**: if SmartScreen says "Windows protected your PC", click **More info**, then **Run anyway**.
- **macOS**: open the `.dmg` and drag the app to Applications. If macOS says it can't check the app, open **System Settings › Privacy & Security** and click **Open Anyway**. Or run this once in Terminal:
  `xattr -dr com.apple.quarantine "/Applications/Vuzo IPTV Player.app"`
- **Linux AppImage**: make it runnable with `chmod +x Vuzo-IPTV-Player-*.AppImage`. On Ubuntu 22.04 and later it needs `libfuse2` (`sudo apt install libfuse2t64` on 24.04).
- **Linux .deb**: `sudo apt install ./Vuzo-IPTV-Player-*-linux-amd64.deb`

## Updates

The app looks for new versions itself (Settings › About › Updates).

- **Windows** and the **Linux AppImage** download a new version in the background; it is installed when you restart the app.
- **macOS** and the **Linux .deb** tell you when a new version is out and open its download page.
