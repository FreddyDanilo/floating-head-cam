import { app, desktopCapturer, shell, systemPreferences } from 'electron'
import { execFile } from 'child_process'

export type PermissionState = 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown'
export type MediaType = 'camera' | 'microphone'
export type SystemSettingsTarget = MediaType | 'screen'

/**
 * Validates that an external URL uses a safe protocol (`https:`) before handing
 * it to `shell.openExternal`, preventing OS-level command/file execution.
 */
export function isSafeExternalUrl(rawUrl: string): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Origins allowed to consume camera / microphone / screen access. The app only
 * ever loads its own bundled renderer (`file://` in production, a local dev
 * server while developing), so anything else is rejected as defence in depth.
 */
export function isTrustedOrigin(originOrUrl: string, options?: { isPackaged?: boolean }): boolean {
  const packaged =
    options?.isPackaged !== undefined
      ? options.isPackaged
      : typeof app?.isPackaged === 'boolean'
        ? app.isPackaged
        : false

  if (!originOrUrl) {
    // Reject empty/null origins in packaged builds; in dev/tests an uncommitted
    // navigation can momentarily report an empty string.
    return !packaged
  }

  if (originOrUrl.startsWith('file://')) return true

  if (!packaged) {
    if (originOrUrl.startsWith('devtools://')) return true
    if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/.test(originOrUrl)) {
      return true
    }
  }

  return false
}

/**
 * Reads the OS-level access status for a camera/microphone.
 */
export function getMediaPermissionStatus(mediaType: MediaType): PermissionState {
  if (process.platform === 'darwin' || process.platform === 'win32') {
    try {
      return systemPreferences.getMediaAccessStatus(mediaType)
    } catch (err) {
      console.warn('[permissions] getMediaAccessStatus failed:', err)
      return 'unknown'
    }
  }
  return 'granted'
}

/**
 * Requests access to a camera/microphone at the OS level.
 */
export async function requestMediaAccess(mediaType: MediaType): Promise<PermissionState> {
  const status = getMediaPermissionStatus(mediaType)

  if (process.platform === 'darwin') {
    if (status === 'granted' || status === 'restricted' || status === 'denied') return status
    try {
      const granted = await systemPreferences.askForMediaAccess(mediaType)
      return granted ? 'granted' : 'denied'
    } catch (err) {
      console.warn('[permissions] askForMediaAccess failed:', err)
      return 'denied'
    }
  }

  if (process.platform === 'win32') {
    return status === 'denied' ? 'denied' : 'granted'
  }

  return 'granted'
}

/**
 * Reads the screen-capture permission without ever prompting.
 */
export function readScreenPermissionStatus(): PermissionState {
  if (process.platform !== 'darwin') return 'granted'
  try {
    return systemPreferences.getMediaAccessStatus('screen')
  } catch (err) {
    console.warn('[permissions] readScreenPermissionStatus failed:', err)
    return 'unknown'
  }
}

/**
 * Reads the screen-capture permission, nudging the macOS consent dialog once
 * when it has not been answered yet.
 */
export async function requestScreenPermission(): Promise<PermissionState> {
  if (process.platform !== 'darwin') return 'granted'
  try {
    let status = systemPreferences.getMediaAccessStatus('screen')
    if (status === 'not-determined' || status === 'unknown') {
      await desktopCapturer.getSources({ types: ['screen'] }).catch(() => [])
      status = systemPreferences.getMediaAccessStatus('screen')
    }
    return status
  } catch (err) {
    console.warn('[permissions] requestScreenPermission failed:', err)
    return 'unknown'
  }
}

/**
 * Opens the relevant OS privacy pane for the given permission.
 */
export async function openSystemSettings(target: SystemSettingsTarget): Promise<boolean> {
  try {
    if (process.platform === 'darwin') {
      const panes: Record<SystemSettingsTarget, string> = {
        camera: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Camera',
        microphone: 'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
        screen: 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'
      }
      const uri = panes[target]
      try {
        await shell.openExternal(uri)
        return true
      } catch {
        // Fallback to native macOS `open` command when System Settings is
        // already open on a different pane or shell.openExternal rejects.
        await new Promise<void>((resolve, reject) => {
          execFile('open', [uri], (err) => (err ? reject(err) : resolve()))
        })
        return true
      }
    }

    if (process.platform === 'win32') {
      const panes: Partial<Record<SystemSettingsTarget, string>> = {
        camera: 'ms-settings:privacy-webcam',
        microphone: 'ms-settings:privacy-microphone'
      }
      const uri = panes[target]
      if (!uri) return false
      await shell.openExternal(uri)
      return true
    }

    return false
  } catch (err) {
    console.error('[permissions] failed to open system settings:', err)
    return false
  }
}
