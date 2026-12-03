import { app } from 'electron'
import fs from 'fs'
import { join, resolve } from 'path'
import { cpus, totalmem } from 'os'
import { isValidBorderGradient } from '../../../shared/colors'

export interface DeviceInfo {
  deviceId: string
  kind?: string
  label: string
  groupId?: string
}

export type PerformanceMode = 'auto' | 'balanced' | 'eco'
export type RecordingFormat = 'mp4' | 'mov'

export interface SystemCapabilities {
  cpuCores: number
  totalMemoryGB: number
  softwareGpu: boolean
  isLowEndHardware: boolean
  effectivePerformanceMode: 'balanced' | 'eco'
  platform: NodeJS.Platform
  sessionType: string
}

export const defaultShortcuts = {
  topLeft: 'Alt+Q',
  topRight: 'Alt+E',
  leftMiddle: 'Alt+A',
  center: 'Alt+S',
  rightMiddle: 'Alt+D',
  bottomLeft: 'Alt+Z',
  bottomRight: 'Alt+C',
  sizeSmall: '1',
  sizeMedium: '2',
  sizeLarge: '3',
  sizeSidebar: '4',
  sizeFullscreen: '5',
  mirror: 'Alt+M',
  alwaysOnTop: 'Alt+T',
  toggleCamera: 'F9',
  shapeCircle: '',
  shapeSquare: '',
  shapeVertical: '',
  shapeHorizontal: '',
  startRecording: 'F10'
}

function getSafeDefaultEncoder(): string {
  // Never run synchronous shell commands (like deprecated `wmic`) at import
  // time. Hardware encoders are probed asynchronously via FFmpeg and cached.
  if (process.platform === 'darwin') return 'h264_videotoolbox'
  return 'libx264'
}

export const defaultState = {
  devices: [] as DeviceInfo[],
  selectedDeviceId: '',
  isMirrored: false,
  shape: 'circle',
  sizeIndex: 0,
  rounding: 24,
  alwaysOnTop: true,
  borderWidth: 4,
  borderGradient: 'none',
  isBorderAnimated: false,
  x: undefined as number | undefined,
  y: undefined as number | undefined,
  language: (app?.getLocale?.()?.startsWith('pt') ? 'pt' : 'en') as 'en' | 'pt',
  recordingFolder: '',
  recordingResolution: '1080p',
  recordingFps: '60',
  recordingEncoder: getSafeDefaultEncoder(),
  recordingFormat: 'mp4' as RecordingFormat,
  isRecording: false,
  systemAudioVolume: 50,
  microphoneAudioVolume: 100,
  selectedMicrophoneId: 'default',
  cameraScreenId: '',
  recordingScreenId: '',
  sidebarWidthPercentage: 35,
  sidebarPosition: 'right',
  performanceMode: 'auto' as PerformanceMode
}

export type ShortcutKey = keyof typeof defaultShortcuts
export const shortcuts: typeof defaultShortcuts & { [key: string]: string } = {
  ...defaultShortcuts
}
export const currentState: typeof defaultState & { [key: string]: unknown } = { ...defaultState }

const VALID_SHAPES = ['circle', 'square', 'vertical-rect', 'horizontal-rect']
const VALID_RESOLUTIONS = ['720p', '1080p', '1440p', '2160p']
const VALID_PERFORMANCE_MODES: PerformanceMode[] = ['auto', 'balanced', 'eco']
const VALID_RECORDING_FORMATS: RecordingFormat[] = ['mp4', 'mov']

export function getSystemCapabilities(): SystemCapabilities {
  const cpuCores = Math.max(1, cpus()?.length || 1)
  const totalMemoryGB = Math.round((totalmem() / (1024 * 1024 * 1024)) * 10) / 10
  let softwareGpu = false
  try {
    const status = app?.getGPUFeatureStatus?.() as unknown as Record<string, string> | undefined
    if (status) {
      const comp = String(status.gpu_compositing || '')
      softwareGpu = comp.includes('disabled') || comp.includes('software')
    }
  } catch {
    softwareGpu = false
  }
  const isLowEndHardware = cpuCores <= 4 || totalMemoryGB <= 4.5 || softwareGpu
  const mode = (currentState.performanceMode as PerformanceMode) || 'auto'
  const effectivePerformanceMode: 'balanced' | 'eco' =
    mode === 'eco' || (mode === 'auto' && isLowEndHardware) ? 'eco' : 'balanced'

  return {
    cpuCores,
    totalMemoryGB,
    softwareGpu,
    isLowEndHardware,
    effectivePerformanceMode,
    platform: process.platform,
    sessionType: process.env.XDG_SESSION_TYPE || ''
  }
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  const n = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

function sanitizeShortcuts(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== 'object') return {}
  const r = raw as Record<string, unknown>
  const out: Record<string, string> = {}
  for (const key of Object.keys(defaultShortcuts)) {
    if (typeof r[key] === 'string') out[key] = r[key]
  }
  return out
}

function sanitizeState(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') return {}
  const r = raw as Record<string, unknown>
  const out: Record<string, unknown> = {}

  if (typeof r.shape === 'string' && VALID_SHAPES.includes(r.shape)) out.shape = r.shape
  out.rounding = clampNumber(r.rounding, defaultState.rounding, 0, 9999)
  out.borderWidth = clampNumber(r.borderWidth, defaultState.borderWidth, 0, 100)
  if (isValidBorderGradient(r.borderGradient)) out.borderGradient = r.borderGradient.trim()
  if (typeof r.isBorderAnimated === 'boolean') out.isBorderAnimated = r.isBorderAnimated
  out.sizeIndex = Math.round(clampNumber(r.sizeIndex, defaultState.sizeIndex, 0, 4))
  if (typeof r.alwaysOnTop === 'boolean') out.alwaysOnTop = r.alwaysOnTop
  if (typeof r.isMirrored === 'boolean') out.isMirrored = r.isMirrored
  if (typeof r.selectedDeviceId === 'string') out.selectedDeviceId = r.selectedDeviceId
  if (typeof r.x === 'number' && Number.isFinite(r.x)) out.x = r.x
  if (typeof r.y === 'number' && Number.isFinite(r.y)) out.y = r.y
  if (r.language === 'pt' || r.language === 'en') out.language = r.language
  if (typeof r.recordingFolder === 'string' && !r.recordingFolder.includes('\0')) {
    out.recordingFolder = r.recordingFolder ? resolve(r.recordingFolder) : ''
  }
  if (
    typeof r.recordingResolution === 'string' &&
    VALID_RESOLUTIONS.includes(r.recordingResolution)
  ) {
    out.recordingResolution = r.recordingResolution
  }
  if (
    r.recordingFps === '30' ||
    r.recordingFps === '60' ||
    r.recordingFps === 30 ||
    r.recordingFps === 60
  ) {
    out.recordingFps = String(r.recordingFps)
  }
  if (typeof r.recordingEncoder === 'string') out.recordingEncoder = r.recordingEncoder
  if (
    typeof r.recordingFormat === 'string' &&
    VALID_RECORDING_FORMATS.includes(r.recordingFormat as RecordingFormat)
  ) {
    out.recordingFormat = r.recordingFormat
  }
  out.systemAudioVolume = clampNumber(r.systemAudioVolume, defaultState.systemAudioVolume, 0, 100)
  out.microphoneAudioVolume = clampNumber(
    r.microphoneAudioVolume,
    defaultState.microphoneAudioVolume,
    0,
    100
  )
  if (typeof r.selectedMicrophoneId === 'string') out.selectedMicrophoneId = r.selectedMicrophoneId
  if (typeof r.cameraScreenId === 'string') out.cameraScreenId = r.cameraScreenId
  if (typeof r.recordingScreenId === 'string') out.recordingScreenId = r.recordingScreenId
  out.sidebarWidthPercentage = clampNumber(
    r.sidebarWidthPercentage,
    defaultState.sidebarWidthPercentage,
    0,
    100
  )
  if (r.sidebarPosition === 'left' || r.sidebarPosition === 'right') {
    out.sidebarPosition = r.sidebarPosition
  }
  if (
    typeof r.performanceMode === 'string' &&
    VALID_PERFORMANCE_MODES.includes(r.performanceMode as PerformanceMode)
  ) {
    out.performanceMode = r.performanceMode
  }

  return out
}

export function loadSettings(): void {
  const p = join(app.getPath('userData'), 'settings.json')
  if (fs.existsSync(p)) {
    try {
      const data = JSON.parse(fs.readFileSync(p, 'utf-8'))
      Object.assign(shortcuts, defaultShortcuts, sanitizeShortcuts(data.shortcuts))
      Object.assign(currentState, defaultState, sanitizeState(data.state))
      currentState.devices = []
    } catch (err) {
      console.warn('Failed to load settings, using defaults:', err)
    }
  }
}

function serializeSettingsPayload(): string {
  const stateToPersist = { ...currentState } as Record<string, unknown>
  delete stateToPersist.devices
  return JSON.stringify({ shortcuts, state: stateToPersist }, null, 2)
}

export function saveSettings(): void {
  try {
    const p = join(app.getPath('userData'), 'settings.json')
    const tmp = `${p}.tmp`
    fs.writeFileSync(tmp, serializeSettingsPayload())
    fs.renameSync(tmp, p)
  } catch (e) {
    console.error('Failed to save settings:', e)
  }
}

let saveDebounceTimer: ReturnType<typeof setTimeout> | null = null
let writeInFlight = false
let writePending = false

async function flushSettingsAsync(): Promise<void> {
  if (writeInFlight) {
    writePending = true
    return
  }
  writeInFlight = true
  try {
    const p = join(app.getPath('userData'), 'settings.json')
    const tmp = `${p}.tmp`
    await fs.promises.writeFile(tmp, serializeSettingsPayload())
    await fs.promises.rename(tmp, p)
  } catch (e) {
    console.error('Failed to save settings asynchronously:', e)
  } finally {
    writeInFlight = false
    if (writePending) {
      writePending = false
      void flushSettingsAsync()
    }
  }
}

/**
 * Debounced async persistence for high-frequency controls (sliders, drag) so
 * main-process event loop is never blocked by synchronous disk I/O.
 */
export function saveSettingsDebounced(delayMs = 300): void {
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer)
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null
    void flushSettingsAsync()
  }, delayMs)
}

export function flushPendingSettingsSync(): void {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer)
    saveDebounceTimer = null
  }
  saveSettings()
}

export type SettingsTab =
  | 'general'
  | 'visuals'
  | 'positioning'
  | 'cameraControl'
  | 'sizing'
  | 'recording'
  | 'shortcuts'
  | undefined

export function resetToDefaults(tab?: SettingsTab | unknown): void {
  const validTabs = [
    'general',
    'visuals',
    'positioning',
    'cameraControl',
    'sizing',
    'recording',
    'shortcuts'
  ]
  const targetTab =
    typeof tab === 'string' && validTabs.includes(tab) ? (tab as SettingsTab) : undefined

  if (!targetTab || targetTab === 'general') {
    currentState.isMirrored = defaultState.isMirrored
    currentState.alwaysOnTop = defaultState.alwaysOnTop
    currentState.performanceMode = defaultState.performanceMode
  }

  if (!targetTab || targetTab === 'recording') {
    currentState.recordingFolder = defaultState.recordingFolder
    currentState.recordingResolution = defaultState.recordingResolution
    currentState.recordingFps = defaultState.recordingFps
    currentState.recordingEncoder = defaultState.recordingEncoder
    currentState.recordingFormat = defaultState.recordingFormat
    currentState.systemAudioVolume = defaultState.systemAudioVolume
    currentState.microphoneAudioVolume = defaultState.microphoneAudioVolume
    currentState.selectedMicrophoneId = defaultState.selectedMicrophoneId
    currentState.recordingScreenId = defaultState.recordingScreenId
    shortcuts['startRecording'] = defaultShortcuts.startRecording
  }

  if (!targetTab || targetTab === 'visuals') {
    currentState.shape = defaultState.shape
    currentState.rounding = defaultState.rounding
    currentState.borderWidth = defaultState.borderWidth
    currentState.borderGradient = defaultState.borderGradient
    currentState.isBorderAnimated = defaultState.isBorderAnimated
    shortcuts['shapeCircle'] = defaultShortcuts.shapeCircle
    shortcuts['shapeSquare'] = defaultShortcuts.shapeSquare
    shortcuts['shapeVertical'] = defaultShortcuts.shapeVertical
    shortcuts['shapeHorizontal'] = defaultShortcuts.shapeHorizontal
  }

  if (!targetTab || targetTab === 'positioning') {
    const posKeys: ShortcutKey[] = [
      'topLeft',
      'topRight',
      'leftMiddle',
      'center',
      'rightMiddle',
      'bottomLeft',
      'bottomRight'
    ]
    posKeys.forEach((k) => (shortcuts[k] = defaultShortcuts[k]))
  }

  if (!targetTab || targetTab === 'cameraControl') {
    const camKeys: ShortcutKey[] = ['mirror', 'alwaysOnTop', 'toggleCamera']
    camKeys.forEach((k) => (shortcuts[k] = defaultShortcuts[k]))
    currentState.isMirrored = defaultState.isMirrored
    currentState.alwaysOnTop = defaultState.alwaysOnTop
  }

  if (!targetTab || targetTab === 'sizing') {
    const sizeKeys: ShortcutKey[] = [
      'sizeSmall',
      'sizeMedium',
      'sizeLarge',
      'sizeSidebar',
      'sizeFullscreen'
    ]
    sizeKeys.forEach((k) => (shortcuts[k] = defaultShortcuts[k]))
    currentState.sizeIndex = defaultState.sizeIndex
    currentState.sidebarWidthPercentage = defaultState.sidebarWidthPercentage
    currentState.sidebarPosition = defaultState.sidebarPosition
  }

  if (targetTab === 'shortcuts') {
    Object.assign(shortcuts, defaultShortcuts)
  }
}
