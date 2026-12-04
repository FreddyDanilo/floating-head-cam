import { describe, expect, it } from 'vitest'
import { mergeMacYmlContents, parseMacYml } from './merge-mac-yml.mjs'

const ARM64_YML = `version: 1.0.6
files:
  - url: Floating-Head-Cam-1.0.6-arm64.zip
    sha512: arm64ziphash==
    size: 125000000
  - url: Floating-Head-Cam-1.0.6-arm64.dmg
    sha512: arm64dmghash==
    size: 126000000
    blockMapSize: 130000
path: Floating-Head-Cam-1.0.6-arm64.zip
sha512: arm64ziphash==
releaseDate: '2026-12-04T12:00:00.000Z'
`

const X64_YML = `version: 1.0.6
files:
  - url: Floating-Head-Cam-1.0.6-x64.zip
    sha512: x64ziphash==
    size: 138000000
  - url: Floating-Head-Cam-1.0.6-x64.dmg
    sha512: x64dmghash==
    size: 139000000
    blockMapSize: 140000
path: Floating-Head-Cam-1.0.6-x64.zip
sha512: x64ziphash==
releaseDate: '2026-12-04T12:01:00.000Z'
`

describe('merge-mac-yml', () => {
  it('merges arm64 and x64 manifests into a single valid latest-mac.yml', () => {
    const merged = mergeMacYmlContents([ARM64_YML, X64_YML])
    const parsed = parseMacYml(merged)

    expect(parsed.version).toBe('1.0.6')
    expect(parsed.files).toHaveLength(4)
    expect(parsed.files.map((f) => f.url)).toEqual([
      'Floating-Head-Cam-1.0.6-arm64.zip',
      'Floating-Head-Cam-1.0.6-arm64.dmg',
      'Floating-Head-Cam-1.0.6-x64.zip',
      'Floating-Head-Cam-1.0.6-x64.dmg'
    ])
    expect(parsed.path).toBe('Floating-Head-Cam-1.0.6-x64.zip')
    expect(parsed.sha512).toBe('x64ziphash==')
    expect(parsed.releaseDate).toBe("'2026-12-04T12:00:00.000Z'")
  })

  it('deduplicates identical file entries across inputs', () => {
    const merged = mergeMacYmlContents([ARM64_YML, ARM64_YML])
    const parsed = parseMacYml(merged)

    expect(parsed.files).toHaveLength(2)
    expect(parsed.path).toBe('Floating-Head-Cam-1.0.6-arm64.zip')
  })

  it('throws when no valid inputs are provided', () => {
    expect(() => mergeMacYmlContents([])).toThrow()
  })
})
