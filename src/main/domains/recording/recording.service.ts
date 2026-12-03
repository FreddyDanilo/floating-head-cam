import { ipcMain, app, BrowserWindow } from 'electron'
import { spawn, type ChildProcessWithoutNullStreams } from 'child_process'
import ffmpegStatic from 'ffmpeg-static'
import path from 'path'
import fs from 'fs'
import {
  currentState,
  getSystemCapabilities,
  type RecordingFormat
} from '../settings/settings.service'

export function resolveFfmpegBinary(): string {
  let ffmpegPath = ffmpegStatic || ''
  if (ffmpegPath && ffmpegPath.includes('app.asar')) {
    ffmpegPath = ffmpegPath.replace('app.asar', 'app.asar.unpacked')
  }
  if (ffmpegPath && fs.existsSync(ffmpegPath)) {
    return ffmpegPath
  }
  // Fallback to system PATH ffmpeg (useful on Linux distros or custom setups)
  return process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
}

type FfmpegErrorCode = 'disk-full' | 'codec-unavailable' | 'permission-denied' | 'unknown'

function classifyFfmpegError(stderr: string): FfmpegErrorCode {
  const s = (stderr ?? '').toLowerCase()
  if (s.includes('no space left') || s.includes('not enough space') || s.includes('enospc')) {
    return 'disk-full'
  }
  if (
    s.includes('unknown encoder') ||
    s.includes('encoder not found') ||
    s.includes('codec not found') ||
    s.includes('no such encoder') ||
    s.includes('cannot load') ||
    s.includes('no capable devices found')
  ) {
    return 'codec-unavailable'
  }
  if (s.includes('permission denied') || s.includes('access denied') || s.includes('eperm')) {
    return 'permission-denied'
  }
  return 'unknown'
}

export function getRecordingTargetFolder(): string {
  const fallback = app.getPath('videos')
  try {
    const configured =
      typeof currentState.recordingFolder === 'string' ? currentState.recordingFolder : ''
    if (configured) {
      fs.mkdirSync(configured, { recursive: true })
      fs.accessSync(configured, fs.constants.W_OK)
      return configured
    }
  } catch (err) {
    console.warn(
      `Recording folder "${String(currentState.recordingFolder)}" is unavailable, falling back to "${fallback}":`,
      err instanceof Error ? err.message : err
    )
  }
  fs.mkdirSync(fallback, { recursive: true })
  return fallback
}

export interface RecordingResult {
  success: boolean
  filePath?: string
  error?: string
}

const RESOLUTION_DIMENSIONS: Record<string, { width: number; height: number }> = {
  '720p': { width: 1280, height: 720 },
  '1080p': { width: 1920, height: 1080 },
  '1440p': { width: 2560, height: 1440 },
  '2160p': { width: 3840, height: 2160 }
}

const RESOLUTION_BITRATES: Record<string, number> = {
  '720p': 5000,
  '1080p': 8000,
  '1440p': 14000,
  '2160p': 24000
}

const ALLOWED_ENCODERS = [
  'libx264',
  'h264_videotoolbox',
  'h264_nvenc',
  'h264_qsv',
  'h264_amf',
  'h264_vaapi'
] as const

export type EncoderId = (typeof ALLOWED_ENCODERS)[number]

export function defaultEncoderForPlatform(platform: string = process.platform): EncoderId {
  return platform === 'darwin' ? 'h264_videotoolbox' : 'libx264'
}

export function resolveEncoder(encoder: unknown, platform: string = process.platform): EncoderId {
  if (typeof encoder === 'string' && (ALLOWED_ENCODERS as readonly string[]).includes(encoder)) {
    return encoder as EncoderId
  }
  return defaultEncoderForPlatform(platform)
}

export type ResolutionId = keyof typeof RESOLUTION_DIMENSIONS

export function resolveResolution(resolution: unknown): ResolutionId {
  if (typeof resolution === 'string' && resolution in RESOLUTION_DIMENSIONS) {
    return resolution as ResolutionId
  }
  return '1080p'
}

export function resolveFps(fps: unknown): number {
  const n = Number(fps)
  if (!Number.isFinite(n)) return 30
  return Math.min(120, Math.max(1, Math.round(n)))
}

export function resolveFormat(format: unknown): RecordingFormat {
  return format === 'mov' ? 'mov' : 'mp4'
}

let cachedAvailableEncoders: EncoderId[] | null = null

/**
 * Asynchronously probes which H.264 encoders the bundled FFmpeg supports on
 * the current OS. Never blocks the main thread and caches the result.
 */
export async function probeAvailableEncoders(): Promise<{
  available: EncoderId[]
  recommended: EncoderId
}> {
  const platformCandidates: EncoderId[] =
    process.platform === 'darwin'
      ? ['h264_videotoolbox', 'libx264']
      : process.platform === 'win32'
        ? ['h264_nvenc', 'h264_qsv', 'h264_amf', 'libx264']
        : ['h264_vaapi', 'h264_nvenc', 'libx264']

  if (cachedAvailableEncoders) {
    return {
      available: cachedAvailableEncoders,
      recommended: cachedAvailableEncoders[0] || 'libx264'
    }
  }

  const bin = resolveFfmpegBinary()
  const detected = await new Promise<EncoderId[]>((resolve) => {
    let stdout = ''
    let settled = false
    const done = (list: EncoderId[]): void => {
      if (settled) return
      settled = true
      resolve(list)
    }

    try {
      const child = spawn(bin, ['-hide_banner', '-encoders'], { windowsHide: true })
      const timer = setTimeout(() => {
        try {
          child.kill('SIGKILL')
        } catch {
          /* ignore */
        }
        done(['libx264'])
      }, 2500)

      child.stdout.on('data', (d: Buffer) => {
        stdout += d.toString('utf8')
      })
      child.on('error', () => {
        clearTimeout(timer)
        done(['libx264'])
      })
      child.on('close', () => {
        clearTimeout(timer)
        const found = platformCandidates.filter((enc) => stdout.includes(enc))
        done(found.length > 0 ? found : ['libx264'])
      })
    } catch {
      done(['libx264'])
    }
  })

  cachedAvailableEncoders = detected
  return {
    available: detected,
    recommended: detected[0] || 'libx264'
  }
}

let ffmpegChild: ChildProcessWithoutNullStreams | null = null
let currentResolve: ((value: RecordingResult) => void) | null = null
let currentReject: ((reason?: Error) => void) | null = null
let recordingOwnerContentsId: number | null = null
let isAborted = false
let isQuitting = false
let onRecordingAborted: (() => void) | null = null
let quitTimer: NodeJS.Timeout | null = null
let stopGuardTimer: NodeJS.Timeout | null = null

export function setOnRecordingAborted(fn: (() => void) | null): void {
  onRecordingAborted = fn
}

function abortIfOrphaned(contentsId: number): void {
  if (contentsId !== recordingOwnerContentsId) return
  if (!ffmpegChild) return
  console.warn('Renderer disconnected during recording; finalizing the file')
  isAborted = true
  try {
    ffmpegChild.stdin.end()
  } catch {
    /* ignore */
  }
}

function cleanup(): void {
  ffmpegChild = null
  currentResolve = null
  currentReject = null
  recordingOwnerContentsId = null
  isAborted = false
  isQuitting = false
  if (quitTimer) {
    clearTimeout(quitTimer)
    quitTimer = null
  }
  if (stopGuardTimer) {
    clearTimeout(stopGuardTimer)
    stopGuardTimer = null
  }
}

function buildUniqueFileName(folder: string, ext: RecordingFormat): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const base = `Recording-${stamp}`
  let candidate = `${base}.${ext}`
  let counter = 1
  while (
    fs.existsSync(path.join(folder, candidate)) ||
    fs.existsSync(path.join(folder, `${candidate}.tmp`))
  ) {
    candidate = `${base}-${counter}.${ext}`
    counter++
  }
  return candidate
}

function finalizeTempFile(tempPath: string, filePath: string): string {
  try {
    fs.renameSync(tempPath, filePath)
    return filePath
  } catch (renameErr) {
    console.error('Failed to rename temp recording file, falling back to copy:', renameErr)
  }
  try {
    fs.copyFileSync(tempPath, filePath)
    fs.rmSync(tempPath, { force: true })
    return filePath
  } catch (copyErr) {
    console.error('Failed to copy temp recording file; keeping temp file:', copyErr)
    return tempPath
  }
}

export function buildFfmpegArgs(options: {
  encoder: EncoderId
  resolution: ResolutionId
  fps: number
  format: RecordingFormat
  tempPath: string
  ecoMode: boolean
}): string[] {
  const { encoder, resolution, fps, format, tempPath, ecoMode } = options
  const dims = RESOLUTION_DIMENSIONS[resolution]
  const targetBitrate = ecoMode
    ? Math.round(RESOLUTION_BITRATES[resolution] * 0.7)
    : RESOLUTION_BITRATES[resolution]

  const vf = `scale=${dims.width}:${dims.height}:force_original_aspect_ratio=decrease:flags=bilinear:out_color_matrix=bt709:out_range=tv,pad=ceil(iw/2)*2:ceil(ih/2)*2`
  const gop = fps * 2

  const args: string[] = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'webm',
    '-i',
    'pipe:0',
    '-map',
    '0:v:0',
    '-map',
    '0:a:0?',
    '-c:v',
    encoder,
    '-r',
    String(fps),
    '-fps_mode',
    'cfr',
    '-g',
    String(gop),
    '-pix_fmt',
    'yuv420p',
    '-color_primaries',
    'bt709',
    '-color_trc',
    'bt709',
    '-colorspace',
    'bt709',
    '-color_range',
    'tv',
    '-vf',
    vf,
    '-b:v',
    `${targetBitrate}k`,
    '-maxrate:v',
    `${Math.round(targetBitrate * 1.5)}k`,
    '-bufsize:v',
    `${Math.round(targetBitrate * 2)}k`,
    '-c:a',
    'aac',
    '-b:a',
    ecoMode ? '128k' : '192k',
    '-ar',
    '48000',
    '-ac',
    '2'
  ]

  if (encoder === 'libx264') {
    args.push('-preset', 'ultrafast', '-tune', 'zerolatency', '-threads', '0')
  } else if (encoder === 'h264_videotoolbox') {
    args.push('-allow_sw', '1', '-realtime', '1')
  } else if (encoder === 'h264_nvenc') {
    args.push('-preset', 'p1', '-tune', 'll')
  } else if (encoder === 'h264_qsv') {
    args.push('-preset', 'veryfast')
  } else if (encoder === 'h264_amf') {
    args.push('-quality', 'speed')
  }

  args.push('-f', format, '-movflags', '+faststart', '-y', tempPath)
  return args
}

function chunkToBuffer(chunk: unknown): Buffer | null {
  if (chunk instanceof ArrayBuffer) {
    return Buffer.from(chunk)
  }
  if (ArrayBuffer.isView(chunk)) {
    const view = chunk as ArrayBufferView
    return Buffer.from(view.buffer, view.byteOffset, view.byteLength)
  }
  if (Buffer.isBuffer(chunk)) {
    return chunk
  }
  return null
}

export function setupRecordingIPC(): void {
  app.on('before-quit', (event) => {
    if (!ffmpegChild || ffmpegChild.stdin.writableEnded) {
      isQuitting = true
      return
    }
    event.preventDefault()
    isQuitting = true
    isAborted = true
    try {
      ffmpegChild.stdin.end()
    } catch {
      /* ignore */
    }

    if (quitTimer) clearTimeout(quitTimer)
    quitTimer = setTimeout(() => {
      try {
        ffmpegChild?.kill('SIGKILL')
      } catch (err) {
        console.warn('Failed to kill ffmpeg during quit:', err)
      }
      cleanup()
      try {
        app.exit(0)
      } catch {
        /* app.exit unavailable in tests */
      }
    }, 5000)
    if (typeof quitTimer.unref === 'function') quitTimer.unref()
  })

  app.on('web-contents-created', (_event, contents) => {
    const maybeAbort = (): void => abortIfOrphaned(contents.id)
    contents.on('destroyed', maybeAbort)
    contents.on('render-process-gone', maybeAbort)
    contents.on('did-navigate', maybeAbort)
  })

  ipcMain.handle(
    'recording-start',
    (
      event,
      payload: {
        encoder?: unknown
        resolution?: unknown
        fps?: unknown
        format?: unknown
      } = {}
    ) => {
      if (ffmpegChild) {
        console.warn('recording-start ignored: a recording is already in progress')
        return false
      }

      const resolvedEncoder = resolveEncoder(payload?.encoder)
      const resolvedResolution = resolveResolution(payload?.resolution)
      const resolvedFps = resolveFps(payload?.fps)
      const resolvedFormat = resolveFormat(payload?.format ?? currentState.recordingFormat)
      const ecoMode = getSystemCapabilities().effectivePerformanceMode === 'eco'

      let videosFolder: string
      try {
        videosFolder = getRecordingTargetFolder()
      } catch (err) {
        console.error('Failed to resolve a writable recording folder:', err)
        cleanup()
        return false
      }

      const fileName = buildUniqueFileName(videosFolder, resolvedFormat)
      const filePath = path.join(videosFolder, fileName)
      const tempPath = `${filePath}.tmp`

      const args = buildFfmpegArgs({
        encoder: resolvedEncoder,
        resolution: resolvedResolution,
        fps: resolvedFps,
        format: resolvedFormat,
        tempPath,
        ecoMode
      })

      let stderrOutput = ''
      try {
        ffmpegChild = spawn(resolveFfmpegBinary(), args, { windowsHide: true })
      } catch (err) {
        console.error('Failed to spawn ffmpeg:', err)
        cleanup()
        return false
      }

      recordingOwnerContentsId = event.sender.id
      isAborted = false
      isQuitting = false

      ffmpegChild.stdin.on('error', (err) => {
        // EPIPE is expected if ffmpeg exits early; error handler below reports it
        if ((err as NodeJS.ErrnoException).code !== 'EPIPE') {
          console.error('Recording stdin error:', err)
        }
      })

      ffmpegChild.stderr.on('data', (chunk: Buffer) => {
        // Keep last 4KB of stderr to bound memory
        stderrOutput = (stderrOutput + chunk.toString('utf8')).slice(-4096)
      })

      const handleFailure = (err: Error): void => {
        console.error('FFmpeg encoding error:', err, stderrOutput)
        const code = classifyFfmpegError(stderrOutput)
        const wasAborted = isAborted
        const wasQuitting = isQuitting
        try {
          fs.rmSync(tempPath, { force: true })
        } catch (rmErr) {
          console.warn('Failed to remove temp recording file:', rmErr)
        }
        if (currentReject) currentReject(err)
        cleanup()
        if (wasAborted) {
          onRecordingAborted?.()
        } else {
          BrowserWindow.getAllWindows().forEach((w) => {
            if (!w.isDestroyed()) {
              w.webContents.send('stop-recording')
              w.webContents.send('recording-error', {
                code,
                message: err.message,
                stderr: stderrOutput
              })
            }
          })
        }
        if (wasQuitting) {
          try {
            app.quit()
          } catch {
            /* app.quit unavailable in tests */
          }
        }
      }

      ffmpegChild.on('error', (err) => handleFailure(err))

      ffmpegChild.on('close', (exitCode) => {
        if (exitCode === 0) {
          const wasAborted = isAborted
          const wasQuitting = isQuitting
          const finalPath = finalizeTempFile(tempPath, filePath)
          if (currentResolve) currentResolve({ success: true, filePath: finalPath })
          cleanup()
          if (wasAborted) onRecordingAborted?.()
          if (wasQuitting) {
            try {
              app.quit()
            } catch {
              /* app.quit unavailable in tests */
            }
          }
        } else {
          handleFailure(new Error(`ffmpeg exited with code ${exitCode ?? 'unknown'}`))
        }
      })

      return true
    }
  )

  // Backpressure-aware chunk write: resolves once stdin drains so memory stays
  // strictly bounded even on low-end CPUs ("modo ábaco").
  ipcMain.handle('recording-chunk-sync', async (_event, chunk: unknown) => {
    if (!ffmpegChild || ffmpegChild.stdin.writableEnded) return false
    const buffer = chunkToBuffer(chunk)
    if (!buffer || buffer.length === 0) return true
    try {
      const ok = ffmpegChild.stdin.write(buffer)
      if (!ok) {
        await new Promise<void>((resolve) => {
          const stdin = ffmpegChild?.stdin
          if (!stdin || stdin.writableEnded) return resolve()
          const onDone = (): void => {
            stdin.removeListener('drain', onDone)
            stdin.removeListener('close', onDone)
            stdin.removeListener('error', onDone)
            resolve()
          }
          stdin.once('drain', onDone)
          stdin.once('close', onDone)
          stdin.once('error', onDone)
        })
      }
      return true
    } catch (err) {
      console.error('Failed to write recording chunk:', err)
      return false
    }
  })

  // Legacy fire-and-forget channel kept for compatibility
  ipcMain.on('recording-chunk', (_event, chunk: unknown) => {
    if (!ffmpegChild || ffmpegChild.stdin.writableEnded) return
    try {
      const buffer = chunkToBuffer(chunk)
      if (!buffer || buffer.length === 0) return
      ffmpegChild.stdin.write(buffer)
    } catch (err) {
      console.error('Failed to write recording chunk:', err)
    }
  })

  ipcMain.handle('recording-stop', async () => {
    if (!ffmpegChild) {
      return { success: false, error: 'No recording in progress' }
    }

    return new Promise<RecordingResult>((resolve, reject) => {
      currentResolve = resolve
      currentReject = reject
      try {
        ffmpegChild!.stdin.end()
      } catch {
        /* ignore */
      }

      if (stopGuardTimer) clearTimeout(stopGuardTimer)
      stopGuardTimer = setTimeout(() => {
        if (currentResolve) {
          console.error('FFmpeg did not finish encoding; forcing stop')
          try {
            ffmpegChild?.kill('SIGKILL')
          } catch (err) {
            console.warn('Failed to kill ffmpeg after timeout:', err)
          }
          if (currentReject) currentReject(new Error('FFmpeg encoding timed out'))
          cleanup()
        }
      }, 30000)
      if (typeof stopGuardTimer.unref === 'function') stopGuardTimer.unref()
    })
  })
}
