import { useCallback, useEffect, useState } from 'react'

export function isMacPlatform(): boolean {
  if (typeof window !== 'undefined' && window.electron?.platform) {
    return window.electron.platform === 'darwin'
  }
  return typeof navigator !== 'undefined' && navigator.userAgent.indexOf('Mac') !== -1
}

export function formatMacShortcut(shortcut: string): string {
  if (!shortcut) return 'Unbound'
  return shortcut
    .replace(/CmdOrCtrl/g, '⌘')
    .replace(/Command/g, '⌘')
    .replace(/CommandOrControl/g, '⌘')
    .replace(/Alt/g, '⌥')
    .replace(/Shift/g, '⇧')
    .replace(/Control/g, '⌃')
    .replace(/Ctrl/g, '⌃')
    .replace(/\+/g, ' ')
}

export function formatShortcutForPlatform(shortcut: string): string {
  if (!shortcut) return 'Unbound'
  if (isMacPlatform()) return formatMacShortcut(shortcut)
  return shortcut
    .replace(/CmdOrCtrl/g, 'Ctrl')
    .replace(/CommandOrControl/g, 'Ctrl')
    .replace(/Command/g, 'Super')
}

const SPECIAL_CODE_MAP: Record<string, string> = {
  Space: 'Space',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  Enter: 'Return',
  Tab: 'Tab',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  NumpadAdd: 'numadd',
  NumpadSubtract: 'numsub',
  NumpadMultiply: 'nummult',
  NumpadDivide: 'numdiv',
  NumpadDecimal: 'numdec'
}

export function codeToKey(code: string): string {
  if (code.startsWith('Key')) return code.replace('Key', '')
  if (code.startsWith('Digit')) return code.replace('Digit', '')
  if (code.startsWith('Numpad') && /^Numpad\d$/.test(code)) return `num${code.slice(6)}`
  if (code.includes('Arrow')) return code.replace('Arrow', '')
  if (code in SPECIAL_CODE_MAP) return SPECIAL_CODE_MAP[code]
  return code
}

export function findShortcutConflicts(shortcuts: Record<string, string>): Record<string, string[]> {
  const byAccelerator = new Map<string, string[]>()
  for (const [action, accel] of Object.entries(shortcuts)) {
    if (!accel) continue
    const normalized = accel.trim().toLowerCase()
    const list = byAccelerator.get(normalized) ?? []
    list.push(action)
    byAccelerator.set(normalized, list)
  }
  const conflicts: Record<string, string[]> = {}
  for (const actions of byAccelerator.values()) {
    if (actions.length > 1) {
      for (const action of actions) {
        conflicts[action] = actions.filter((a) => a !== action)
      }
    }
  }
  return conflicts
}

export type PerformanceMode = 'auto' | 'balanced' | 'eco'
export type RecordingFormat = 'mp4' | 'mov'

export type VisualState = {
  shape: string
  rounding: number
  borderGradient: string
  borderWidth: number
  isBorderAnimated: boolean
  isMirrored?: boolean
  alwaysOnTop?: boolean
  selectedDeviceId?: string
  sizeIndex?: number
  sidebarWidthPercentage?: number
  sidebarPosition?: string
  recordingFolder: string
  recordingResolution: string
  recordingFps: string
  recordingEncoder: string
  recordingFormat?: RecordingFormat
  systemAudioVolume: number
  microphoneAudioVolume: number
  selectedMicrophoneId: string
  cameraScreenId: string
  recordingScreenId: string
  performanceMode?: PerformanceMode
}

interface UseShortcutsReturn {
  shortcuts: Record<string, string>
  listeningKey: string | null
  setListeningKey: (key: string | null) => void
  clearShortcut: (key: string) => void
  shortcutErrors: Record<string, string>
  resetSettings: (tab?: string) => void
  formatMacShortcut: (shortcut: string) => string
  formatShortcut: (shortcut: string) => string
  language: 'en' | 'pt'
  setAppLanguage: (lang: 'en' | 'pt') => void
  visualState: VisualState
  updateVisualState: (key: keyof VisualState, value: string | number | boolean) => void
}

export function useShortcuts(): UseShortcutsReturn {
  const [shortcuts, setShortcuts] = useState<Record<string, string>>({})
  const [listeningKey, setListeningKey] = useState<string | null>(null)
  const [shortcutErrors, setShortcutErrors] = useState<Record<string, string>>({})
  const [language, setLanguage] = useState<'en' | 'pt'>('en')

  const [visualState, setVisualState] = useState<VisualState>({
    shape: 'circle',
    rounding: 24,
    borderGradient: 'none',
    borderWidth: 4,
    isBorderAnimated: false,
    isMirrored: false,
    alwaysOnTop: true,
    selectedDeviceId: '',
    sizeIndex: 0,
    sidebarWidthPercentage: 35,
    sidebarPosition: 'right',
    recordingFolder: '',
    recordingResolution: '1080p',
    recordingFps: '60',
    recordingEncoder: 'libx264',
    recordingFormat: 'mp4',
    systemAudioVolume: 50,
    microphoneAudioVolume: 100,
    selectedMicrophoneId: 'default',
    cameraScreenId: '',
    recordingScreenId: '',
    performanceMode: 'auto'
  })

  useEffect(() => {
    const ipc = window.electron?.ipcRenderer
    if (!ipc) return
    ipc.invoke('get-shortcuts').then((data) => {
      if (data) setShortcuts(data)
    })
    ipc.invoke('get-initial-state').then((data) => {
      if (!data) return
      if (data.language) setLanguage(data.language)
      setVisualState({
        shape: data.shape || 'circle',
        rounding: data.rounding ?? 24,
        borderGradient: data.borderGradient || 'none',
        borderWidth: data.borderWidth ?? 4,
        isBorderAnimated: Boolean(data.isBorderAnimated),
        isMirrored: Boolean(data.isMirrored),
        alwaysOnTop: data.alwaysOnTop ?? true,
        selectedDeviceId: data.selectedDeviceId || '',
        sizeIndex: data.sizeIndex ?? 0,
        sidebarWidthPercentage: data.sidebarWidthPercentage ?? 35,
        sidebarPosition: data.sidebarPosition || 'right',
        recordingFolder: typeof data.recordingFolder === 'string' ? data.recordingFolder : '',
        recordingResolution: data.recordingResolution || '1080p',
        recordingFps: data.recordingFps || '60',
        recordingEncoder: data.recordingEncoder || 'libx264',
        recordingFormat: data.recordingFormat === 'mov' ? 'mov' : 'mp4',
        systemAudioVolume: data.systemAudioVolume ?? 50,
        microphoneAudioVolume: data.microphoneAudioVolume ?? 100,
        selectedMicrophoneId: data.selectedMicrophoneId || 'default',
        cameraScreenId: data.cameraScreenId || '',
        recordingScreenId: data.recordingScreenId || '',
        performanceMode: (data.performanceMode as PerformanceMode) || 'auto'
      })
    })
    const handleReset = (
      _e: unknown,
      payload: {
        shortcuts: Record<string, string>
        state?: Partial<VisualState> & { language?: 'en' | 'pt' }
      }
    ): void => {
      setShortcuts(payload.shortcuts)
      setShortcutErrors({})
      if (payload.state?.language) setLanguage(payload.state.language)
      if (payload.state) {
        setVisualState({
          shape: payload.state.shape || 'circle',
          rounding: payload.state.rounding ?? 24,
          borderGradient: payload.state.borderGradient || 'none',
          borderWidth: payload.state.borderWidth ?? 4,
          isBorderAnimated: Boolean(payload.state.isBorderAnimated),
          isMirrored: Boolean(payload.state.isMirrored),
          alwaysOnTop: payload.state.alwaysOnTop ?? true,
          selectedDeviceId: payload.state.selectedDeviceId || '',
          sizeIndex: payload.state.sizeIndex ?? 0,
          sidebarWidthPercentage: payload.state.sidebarWidthPercentage ?? 35,
          sidebarPosition: payload.state.sidebarPosition || 'right',
          recordingFolder:
            typeof payload.state.recordingFolder === 'string' ? payload.state.recordingFolder : '',
          recordingResolution: payload.state.recordingResolution || '1080p',
          recordingFps: payload.state.recordingFps || '60',
          recordingEncoder: payload.state.recordingEncoder || 'libx264',
          recordingFormat: payload.state.recordingFormat === 'mov' ? 'mov' : 'mp4',
          systemAudioVolume: payload.state.systemAudioVolume ?? 50,
          microphoneAudioVolume: payload.state.microphoneAudioVolume ?? 100,
          selectedMicrophoneId: payload.state.selectedMicrophoneId || 'default',
          cameraScreenId: payload.state.cameraScreenId || '',
          recordingScreenId: payload.state.recordingScreenId || '',
          performanceMode: (payload.state.performanceMode as PerformanceMode) || 'auto'
        })
      }
    }
    const handleSyncLanguage = (_e: unknown, lang: 'en' | 'pt'): void => setLanguage(lang)

    const handleSyncSetting = (
      _e: unknown,
      { key, value }: { key: string; value: unknown }
    ): void => {
      setVisualState((prev) => ({ ...prev, [key]: value }) as VisualState)
    }

    ipc.on('settings-reset', handleReset)
    ipc.on('sync-language', handleSyncLanguage)
    ipc.on('sync-setting', handleSyncSetting)
    return () => {
      ipc.removeAllListeners('settings-reset')
      ipc.removeAllListeners('sync-language')
      ipc.removeAllListeners('sync-setting')
    }
  }, [])

  const applyShortcut = useCallback((key: string, shortcutString: string): void => {
    setShortcuts((prev) => ({ ...prev, [key]: shortcutString }))
    const ipc = window.electron?.ipcRenderer
    if (!ipc) return
    ipc.send('update-shortcut', key, shortcutString)
    // Also verify global shortcut registration asynchronously if supported.
    if (key === 'toggleCamera' || key === 'startRecording') {
      ipc
        .invoke('update-shortcut-checked', key, shortcutString)
        .then((res: { ok?: boolean; error?: string } | undefined) => {
          if (res && res.ok === false) {
            setShortcutErrors((prev) => ({ ...prev, [key]: res.error || 'registration-failed' }))
          } else {
            setShortcutErrors((prev) => {
              const next = { ...prev }
              delete next[key]
              return next
            })
          }
        })
        .catch(() => {
          /* fallback for test mocks that only handle update-shortcut */
        })
    }
  }, [])

  const clearShortcut = useCallback(
    (key: string): void => {
      applyShortcut(key, '')
      setListeningKey((cur) => (cur === key ? null : cur))
    },
    [applyShortcut]
  )

  useEffect(() => {
    if (!listeningKey) return
    const handleKeyDown = (e: KeyboardEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      const modifiers = [
        'MetaLeft',
        'MetaRight',
        'ControlLeft',
        'ControlRight',
        'AltLeft',
        'AltRight',
        'ShiftLeft',
        'ShiftRight'
      ]
      if (modifiers.includes(e.code)) return
      if (e.code === 'Escape') {
        setListeningKey(null)
        return
      }
      if (
        (e.code === 'Backspace' || e.code === 'Delete') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        applyShortcut(listeningKey, '')
        setListeningKey(null)
        return
      }
      const keys: string[] = []
      if (e.metaKey || e.ctrlKey) keys.push('CmdOrCtrl')
      if (e.altKey) keys.push('Alt')
      if (e.shiftKey) keys.push('Shift')
      keys.push(codeToKey(e.code))
      const shortcutString = keys.join('+')
      applyShortcut(listeningKey, shortcutString)
      setListeningKey(null)
    }

    const handleMouseDown = (e: MouseEvent): void => {
      const target = e.target as HTMLElement | null
      if (!target?.closest('[data-shortcut-recorder]')) {
        setListeningKey(null)
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('mousedown', handleMouseDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('mousedown', handleMouseDown)
    }
  }, [listeningKey, applyShortcut])

  const resetSettings = useCallback((tab?: string): void => {
    window.electron?.ipcRenderer.send('reset-settings', tab)
  }, [])

  const setAppLanguage = useCallback((lang: 'en' | 'pt'): void => {
    setLanguage(lang)
    window.electron?.ipcRenderer.send('sync-tray', { language: lang })
  }, [])

  const updateVisualState = useCallback(
    (key: keyof VisualState, value: string | number | boolean): void => {
      setVisualState((prev) => ({ ...prev, [key]: value }))
      window.electron?.ipcRenderer.send('update-setting', { key, value })
    },
    []
  )

  return {
    shortcuts,
    listeningKey,
    setListeningKey,
    clearShortcut,
    shortcutErrors,
    resetSettings,
    formatMacShortcut,
    formatShortcut: formatShortcutForPlatform,
    language,
    setAppLanguage,
    visualState,
    updateVisualState
  }
}
