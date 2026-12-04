import fs from 'fs'
import path from 'path'

const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'))
const releaseNotesPath = path.join(process.cwd(), 'build', 'release-notes.md')

const content = `# Floating Head Cam v${pkg.version}

## Downloads

| Platform | Architecture | Installer |
| :--- | :--- | :--- |
| **macOS** | Apple Silicon (M1–M4) | \`Floating-Head-Cam-${pkg.version}-arm64.dmg\` *(Signed & Notarized)* |
| **macOS** | Intel (\`x86_64\`) | \`Floating-Head-Cam-${pkg.version}-x64.dmg\` *(Signed & Notarized)* |
| **Windows** | 64-bit (\`x64\`) | \`Floating-Head-Cam-${pkg.version}-setup.exe\` |
| **Linux** | 64-bit (\`x64\`) | \`Floating-Head-Cam-${pkg.version}.AppImage\` / \`floating-head-cam_${pkg.version}_amd64.deb\` |

## Highlights
- **Full macOS Intel & Apple Silicon Support:** Native signed and notarized builds for both Apple Silicon (\`arm64\`) and Intel (\`x64\`), with unified \`latest-mac.yml\` auto-updater manifest.
- **Single-Instance Lock:** Relaunching while the app is already running opens/focuses Preferences instead of spawning duplicate instances (contributed by @gleisonkz).
- **Linux & Desktop Resilience:** Right-click camera context menu, graceful \`initTray()\` fallback on environments without system tray (e.g. XFCE), \`CommandOrControl+Shift+C\` persistent shortcut to open Preferences, and right-click drag guard (contributed by @JoseIzataQuinvula).
- **Dedicated Permissions Setup:** Interactive permissions window with direct macOS/Windows System Settings deep links and live status indicators.
- **Preferences Bento UI & Performance:** Minimalist borderless Bento Grid with native macOS vibrancy / Windows 11 acrylic blur, lazy-spawned recording worker, Eco Mode, and 100% EN/PT parity.
`

fs.mkdirSync(path.dirname(releaseNotesPath), { recursive: true })
fs.writeFileSync(releaseNotesPath, content)
console.log('Release notes generated at build/release-notes.md')
