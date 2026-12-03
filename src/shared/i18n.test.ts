import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'
import { SUPPORTED_LANGUAGES, translations, t } from './i18n'

function collectSourceFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath))
    } else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx') &&
      !fullPath.endsWith(path.join('shared', 'i18n.ts'))
    ) {
      results.push(fullPath)
    }
  }
  return results
}

function extractPlaceholders(value: string): string[] {
  return [...value.matchAll(/\{[a-zA-Z0-9_]+\}/g)].map((m) => m[0]).sort()
}

describe('i18n integrity', () => {
  const enKeys = Object.keys(translations.en).sort()

  it('has 100% key parity across all supported languages', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const langKeys = Object.keys(translations[lang]).sort()
      expect(langKeys).toEqual(enKeys)
    }
  })

  it('has non-empty strings for every key in every language', () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      for (const key of enKeys) {
        const value = (translations[lang] as Record<string, string>)[key]
        expect(typeof value).toBe('string')
        expect(value.trim().length, `Empty value for ${lang}.${key}`).toBeGreaterThan(0)
      }
    }
  })

  it('preserves identical interpolation placeholders across all languages', () => {
    for (const key of enKeys) {
      const expected = extractPlaceholders((translations.en as Record<string, string>)[key])
      for (const lang of SUPPORTED_LANGUAGES) {
        const actual = extractPlaceholders((translations[lang] as Record<string, string>)[key])
        expect(actual, `Placeholder mismatch for ${lang}.${key}`).toEqual(expected)
      }
    }
  })

  it('contains zero unused translation keys', () => {
    const srcRoot = path.resolve(__dirname, '..')
    const allSource = collectSourceFiles(srcRoot)
      .map((file) => fs.readFileSync(file, 'utf8'))
      .join('\n')

    const unusedKeys: string[] = []
    for (const key of enKeys) {
      const directMatch = allSource.includes(`'${key}'`) || allSource.includes(`"${key}"`)
      if (directMatch) continue

      const dynamicMatch =
        /^settings\.recording\.(720p|1080p|1440p|2160p|30fps|60fps)$/.test(key) ||
        /^settings\.border\.gradient_0[1-8]$/.test(key) ||
        /^recording\.error\.(disk-full|codec-unavailable|permission-denied|unknown)$/.test(key) ||
        /^settings\.shape(Circle|Square|Vertical|Horizontal)$/.test(key)

      if (!dynamicMatch) {
        unusedKeys.push(key)
      }
    }

    expect(unusedKeys).toEqual([])
  })

  it('resolves translations and falls back cleanly for unknown keys', () => {
    expect(t('settings.title', 'en')).toBe('Floating Head Cam')
    expect(t('settings.visuals', 'pt')).toBe('Aparência')
    expect(t('nonexistent.key', 'en')).toBe('nonexistent.key')
  })
})
