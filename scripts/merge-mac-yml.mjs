import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

/**
 * Parses an electron-builder latest-mac.yml file without external YAML dependencies.
 * @param {string} text
 */
export function parseMacYml(text) {
  const lines = text.split(/\r?\n/)
  let version = ''
  let pathVal = ''
  let sha512 = ''
  let releaseDate = ''
  /** @type {Array<{ url: string; sha512?: string; size?: string; blockMapSize?: string }>} */
  const files = []
  let inFiles = false
  /** @type {{ url: string; sha512?: string; size?: string; blockMapSize?: string } | null} */
  let currentFile = null

  for (const rawLine of lines) {
    const line = rawLine.trimEnd()
    if (!line.trim()) continue

    if (/^files:\s*$/.test(line)) {
      inFiles = true
      continue
    }

    if (inFiles && /^\s+-\s+url:\s*(.+)$/.test(line)) {
      if (currentFile) files.push(currentFile)
      const match = line.match(/^\s+-\s+url:\s*(.+)$/)
      currentFile = { url: match[1].trim() }
      continue
    }

    if (inFiles && currentFile && /^\s+(sha512|size|blockMapSize):\s*(.+)$/.test(line)) {
      const match = line.match(/^\s+(sha512|size|blockMapSize):\s*(.+)$/)
      currentFile[match[1]] = match[2].trim()
      continue
    }

    if (!/^\s/.test(line)) {
      if (currentFile) {
        files.push(currentFile)
        currentFile = null
      }
      inFiles = false
      const kv = line.match(/^([a-zA-Z0-9_]+):\s*(.+)$/)
      if (!kv) continue
      const [, key, value] = kv
      if (key === 'version') version = value.trim()
      else if (key === 'path') pathVal = value.trim()
      else if (key === 'sha512') sha512 = value.trim()
      else if (key === 'releaseDate') releaseDate = value.trim()
    }
  }

  if (currentFile) files.push(currentFile)

  return { version, files, path: pathVal, sha512, releaseDate }
}

/**
 * Merges multiple latest-mac.yml manifests (e.g. arm64 + x64) into a single
 * unified latest-mac.yml so electron-updater works seamlessly on both
 * Apple Silicon and Intel Macs.
 * @param {string[]} ymlTexts
 */
export function mergeMacYmlContents(ymlTexts) {
  const parsed = ymlTexts.filter((t) => t && t.trim()).map(parseMacYml)
  if (parsed.length === 0) {
    throw new Error('No latest-mac.yml inputs provided to merge')
  }

  const version = parsed.find((p) => p.version)?.version ?? ''
  const releaseDate = parsed.find((p) => p.releaseDate)?.releaseDate ?? ''

  /** @type {Map<string, { url: string; sha512?: string; size?: string; blockMapSize?: string }>} */
  const filesByUrl = new Map()
  for (const manifest of parsed) {
    for (const file of manifest.files) {
      if (!filesByUrl.has(file.url)) {
        filesByUrl.set(file.url, file)
      }
    }
  }

  const mergedFiles = Array.from(filesByUrl.values())

  // Prefer the Intel x64 zip as top-level fallback `path`/`sha512` (electron-updater on arm64
  // selects the `-arm64.zip` entry from `files`, while older x64 clients may fall back to `path`).
  const x64Zip = mergedFiles.find((f) => f.url.endsWith('.zip') && !f.url.includes('arm64'))
  const fallbackZip = x64Zip ?? mergedFiles.find((f) => f.url.endsWith('.zip'))
  const topPath = fallbackZip?.url ?? parsed[0].path
  const topSha512 = fallbackZip?.sha512 ?? parsed[0].sha512

  const out = [`version: ${version}`, 'files:']
  for (const file of mergedFiles) {
    out.push(`  - url: ${file.url}`)
    if (file.sha512) out.push(`    sha512: ${file.sha512}`)
    if (file.size) out.push(`    size: ${file.size}`)
    if (file.blockMapSize) out.push(`    blockMapSize: ${file.blockMapSize}`)
  }
  if (topPath) out.push(`path: ${topPath}`)
  if (topSha512) out.push(`sha512: ${topSha512}`)
  if (releaseDate) out.push(`releaseDate: ${releaseDate}`)

  return `${out.join('\n')}\n`
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isMain) {
  const [outputPath, ...inputPaths] = process.argv.slice(2)
  if (!outputPath || inputPaths.length === 0) {
    console.error('Usage: node scripts/merge-mac-yml.mjs <outputPath> <input1> [input2 ...]')
    process.exit(1)
  }
  const existingInputs = inputPaths.filter((p) => fs.existsSync(p))
  if (existingInputs.length === 0) {
    console.error('No input latest-mac.yml files found:', inputPaths)
    process.exit(1)
  }
  const contents = existingInputs.map((p) => fs.readFileSync(p, 'utf8'))
  const merged = mergeMacYmlContents(contents)
  fs.mkdirSync(path.dirname(outputPath), { recursive: true })
  fs.writeFileSync(outputPath, merged, 'utf8')
  console.log(`Merged ${existingInputs.length} macOS update manifests into ${outputPath}`)
}
