import fs from 'fs'
import path from 'path'

const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'))
const releaseNotesPath = path.join(process.cwd(), 'build', 'release-notes.md')

const content = `# Floating Head Cam v${pkg.version}

## Highlights
- **Preferences Redesign (Bento UI):** Minimalist borderless Bento Grid layout with native macOS vibrancy / Windows 11 acrylic blur, live appearance preview, responsive container queries, and full Tray parity.
- **Security Hardening:** Strict preload IPC channel whitelist, Electron \`sandbox: true\` across all windows, validated external links, unified CSP, and minimal macOS entitlements.
- **Performance & Eco Mode:** Lazy-spawned recording worker (~100MB+ less idle RAM), GPU-composited border animation, automatic Low-End Eco Mode, debounced async settings persistence, and direct FFmpeg pipeline with backpressure.
- **Cross-Platform Compatibility:** Native builds for macOS (Apple Silicon & Intel), Windows (x64), and Linux (AppImage & deb) with Linux Wayland PipeWire support and default \`.mp4\` recording output.
- **Bug Fixes & i18n:** Fixed camera resize animation, gradient editor loop, audio meter throttle, shortcut registration/formatting per OS, monitor hotplug, and enforced 100% EN/PT translation parity.
`

fs.mkdirSync(path.dirname(releaseNotesPath), { recursive: true })
fs.writeFileSync(releaseNotesPath, content)
console.log('Release notes generated at build/release-notes.md')
