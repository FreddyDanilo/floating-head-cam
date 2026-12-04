import { is } from '@electron-toolkit/utils'
import { app, BrowserWindow, Menu, screen, shell } from 'electron'
import { join } from 'path'
import winIcon from '../../../../build/icon.ico?asset'
import icon from '../../../../resources/icon.png?asset'
import { t } from '../../../shared/i18n'
import { getIsCameraOn } from '../camera/camera.service'
import { isSafeExternalUrl, isTrustedOrigin } from '../permissions/permissions.service'
import { currentState, saveSettings } from '../settings/settings.service'

let _cameraWindow: BrowserWindow | null = null
let _settingsWindow: BrowserWindow | null = null
let _permissionsWindow: BrowserWindow | null = null
let _recordingWorker: BrowserWindow | null = null
let positionSaveTimer: ReturnType<typeof setTimeout> | null = null

export const SECURE_WEB_PREFERENCES = {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
  allowRunningInsecureContent: false
} as const

export function attachWindowSecurityGuards(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler((details) => {
    if (isSafeExternalUrl(details.url)) {
      void shell.openExternal(details.url)
    } else {
      console.warn('[security] blocked unsafe external URL:', details.url)
    }
    return { action: 'deny' }
  })

  win.webContents.on('will-navigate', (event, url) => {
    if (!isTrustedOrigin(url)) {
      console.warn('[security] blocked navigation to untrusted origin:', url)
      event.preventDefault()
    }
  })
}

export function getCameraWindow(): BrowserWindow | null {
  return _cameraWindow && !_cameraWindow.isDestroyed() ? _cameraWindow : null
}

export function getSettingsWindow(): BrowserWindow | null {
  return _settingsWindow && !_settingsWindow.isDestroyed() ? _settingsWindow : null
}

export function getPermissionsWindow(): BrowserWindow | null {
  return _permissionsWindow && !_permissionsWindow.isDestroyed() ? _permissionsWindow : null
}

export function getRecordingWorker(): BrowserWindow | null {
  return _recordingWorker && !_recordingWorker.isDestroyed() ? _recordingWorker : null
}

type WindowCallbacks = {
  onFocus: (win: BrowserWindow) => void
  onBlur: () => void
}
export function createSettingsWindow(): void {
  if (_settingsWindow) {
    _settingsWindow.focus()
    return
  }
  const isMac = process.platform === 'darwin'
  const isWin = process.platform === 'win32'
  _settingsWindow = new BrowserWindow({
    width: 860,
    height: 640,
    minWidth: 640,
    minHeight: 520,
    title: t('tray.preferences', currentState.language || 'en').replace('...', ''),
    transparent: isMac,
    backgroundColor: isMac || isWin ? '#00000000' : '#0e0e12',
    ...(isMac
      ? { vibrancy: 'under-window', visualEffectState: 'active', titleBarStyle: 'hiddenInset' }
      : isWin
        ? {
            icon: winIcon,
            backgroundMaterial: 'acrylic',
            titleBarStyle: 'hidden',
            titleBarOverlay: { color: '#00000000', symbolColor: '#f5f5f7', height: 38 }
          }
        : {
            icon,
            titleBarStyle: 'hidden',
            titleBarOverlay: { color: '#0e0e12', symbolColor: '#f5f5f7', height: 38 }
          }),
    autoHideMenuBar: true,
    webPreferences: {
      ...SECURE_WEB_PREFERENCES,
      preload: join(__dirname, '../preload/index.js'),
      autoplayPolicy: 'no-user-gesture-required',
      devTools: is.dev
    }
  })
  attachWindowSecurityGuards(_settingsWindow)
  _settingsWindow.setMenu(null)
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    _settingsWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] + '#/settings')
  } else {
    _settingsWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: '/settings' })
  }
  _settingsWindow.on('closed', () => {
    _settingsWindow = null
  })
}

export function createPermissionsWindow(): void {
  if (_permissionsWindow && !_permissionsWindow.isDestroyed()) {
    _permissionsWindow.focus()
    return
  }
  const isMac = process.platform === 'darwin'
  const isWin = process.platform === 'win32'
  _permissionsWindow = new BrowserWindow({
    width: 480,
    height: 510,
    minWidth: 440,
    minHeight: 460,
    resizable: false,
    center: true,
    title: t('permissions.title', currentState.language || 'en'),
    transparent: isMac,
    backgroundColor: isMac || isWin ? '#00000000' : '#111113',
    ...(isMac
      ? { vibrancy: 'under-window', visualEffectState: 'active', titleBarStyle: 'hiddenInset' }
      : isWin
        ? {
            icon: winIcon,
            backgroundMaterial: 'acrylic',
            titleBarStyle: 'hidden',
            titleBarOverlay: { color: '#00000000', symbolColor: '#f5f5f7', height: 38 }
          }
        : {
            icon,
            titleBarStyle: 'hidden',
            titleBarOverlay: { color: '#111113', symbolColor: '#f5f5f7', height: 38 }
          }),
    autoHideMenuBar: true,
    webPreferences: {
      ...SECURE_WEB_PREFERENCES,
      preload: join(__dirname, '../preload/index.js'),
      autoplayPolicy: 'no-user-gesture-required',
      devTools: is.dev
    }
  })
  attachWindowSecurityGuards(_permissionsWindow)
  _permissionsWindow.setMenu(null)
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    _permissionsWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] + '#/permissions')
  } else {
    _permissionsWindow.loadFile(join(__dirname, '../renderer/index.html'), { hash: '/permissions' })
  }
  _permissionsWindow.on('closed', () => {
    _permissionsWindow = null
  })
}

export function createRecordingWorker(): BrowserWindow {
  if (_recordingWorker && !_recordingWorker.isDestroyed()) return _recordingWorker

  _recordingWorker = new BrowserWindow({
    show: false,
    webPreferences: {
      ...SECURE_WEB_PREFERENCES,
      preload: join(__dirname, '../preload/index.js'),
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false,
      devTools: is.dev
    }
  })
  attachWindowSecurityGuards(_recordingWorker)

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    _recordingWorker.loadURL(process.env['ELECTRON_RENDERER_URL'] + '#/worker')
  } else {
    _recordingWorker.loadFile(join(__dirname, '../renderer/index.html'), { hash: '/worker' })
  }

  _recordingWorker.on('closed', () => {
    _recordingWorker = null
  })
  return _recordingWorker
}

/**
 * Lazy-spawns the hidden recording worker on demand and waits until its
 * renderer has finished loading so IPC commands are never dropped.
 */
export async function ensureRecordingWorker(): Promise<BrowserWindow> {
  if (_recordingWorker && !_recordingWorker.isDestroyed()) {
    if (!_recordingWorker.webContents.isLoading()) return _recordingWorker
    return new Promise((resolve) => {
      _recordingWorker!.webContents.once('did-finish-load', () => resolve(_recordingWorker!))
    })
  }
  const worker = createRecordingWorker()
  return new Promise((resolve) => {
    worker.webContents.once('did-finish-load', () => resolve(worker))
  })
}

let workerDestroyTimer: ReturnType<typeof setTimeout> | null = null

export function scheduleDestroyRecordingWorker(delayMs = 5000): void {
  if (workerDestroyTimer) clearTimeout(workerDestroyTimer)
  workerDestroyTimer = setTimeout(() => {
    workerDestroyTimer = null
    if (_recordingWorker && !_recordingWorker.isDestroyed()) {
      _recordingWorker.close()
      _recordingWorker = null
    }
  }, delayMs)
}

export function cancelDestroyRecordingWorker(): void {
  if (workerDestroyTimer) {
    clearTimeout(workerDestroyTimer)
    workerDestroyTimer = null
  }
}
export function setWindowPosition(pos: string): void {
  BrowserWindow.getAllWindows().forEach((win) => {
    if (
      win !== _settingsWindow &&
      win !== _permissionsWindow &&
      win !== _recordingWorker &&
      !win.isDestroyed()
    ) {
      win.webContents.send('set-camera-position', pos)
    }
  })
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function resizeWindow(_sizeObj: {
  width: number
  height: number
  position?: 'right' | 'fullscreen'
}): void {
  // Ignored in Full-Screen architecture
}

export function getCameraDimensions(): { width: number; height: number } {
  const SIZES = [300, 450, 600]
  const sizeIndex = (currentState.sizeIndex as number) ?? 0
  const shape = (currentState.shape as string) ?? 'circle'
  const borderWidth = (currentState.borderWidth as number) ?? 0
  const hasBorder = sizeIndex !== 4 && (currentState.borderGradient as string) !== 'none'

  if (sizeIndex === 4) {
    const displays = screen.getAllDisplays()
    const display =
      displays.find((d) => d.id.toString() === currentState.cameraScreenId) ??
      screen.getPrimaryDisplay()
    return { width: display.bounds.width, height: display.bounds.height }
  }
  if (sizeIndex === 3) {
    const displays = screen.getAllDisplays()
    const display =
      displays.find((d) => d.id.toString() === currentState.cameraScreenId) ??
      screen.getPrimaryDisplay()
    const pct = (currentState.sidebarWidthPercentage as number) ?? 35
    return { width: Math.round(display.bounds.width * (pct / 100)), height: display.bounds.height }
  }

  const size = SIZES[sizeIndex] || 300
  let w = size
  let h = size
  if (shape === 'vertical-rect') {
    w = Math.round(size * (3 / 4))
    h = size
  } else if (shape === 'horizontal-rect') {
    w = size
    h = Math.round(size * (9 / 16))
  }

  if (hasBorder) {
    w += borderWidth * 2
    h += borderWidth * 2
  }

  return { width: w, height: h }
}

export function moveCameraWindow(x: number, y: number): void {
  if (process.platform !== 'linux') return
  if (!Number.isFinite(x) || !Number.isFinite(y)) return
  const safeX = Math.max(-16384, Math.min(16384, Math.round(x)))
  const safeY = Math.max(-16384, Math.min(16384, Math.round(y)))
  BrowserWindow.getAllWindows().forEach((win) => {
    if (win !== _settingsWindow && win !== _recordingWorker && !win.isDestroyed()) {
      win.setPosition(safeX, safeY)
    }
  })
}

export function resizeCameraWindow(width: number, height: number, x?: number, y?: number): void {
  if (process.platform !== 'linux') return
  if (!Number.isFinite(width) || !Number.isFinite(height)) return
  const safeW = Math.max(64, Math.min(16384, Math.round(width)))
  const safeH = Math.max(64, Math.min(16384, Math.round(height)))
  BrowserWindow.getAllWindows().forEach((win) => {
    if (win !== _settingsWindow && win !== _recordingWorker && !win.isDestroyed()) {
      const [curX, curY] = win.getPosition()
      const safeX =
        typeof x === 'number' && Number.isFinite(x)
          ? Math.max(-16384, Math.min(16384, Math.round(x)))
          : curX
      const safeY =
        typeof y === 'number' && Number.isFinite(y)
          ? Math.max(-16384, Math.min(16384, Math.round(y)))
          : curY
      win.setBounds({
        x: safeX,
        y: safeY,
        width: safeW,
        height: safeH
      })
    }
  })
}

export function attachCameraContextMenu(mainWindow: BrowserWindow): void {
  mainWindow.webContents.on('context-menu', () => {
    const lang = currentState.language || 'en'
    const contextMenu = Menu.buildFromTemplate([
      {
        label: t('tray.preferences', lang),
        click: () => createSettingsWindow()
      },
      { type: 'separator' },
      {
        label: t('tray.quit', lang),
        click: () => app.quit()
      }
    ])
    if (process.platform !== 'linux') {
      mainWindow.setIgnoreMouseEvents(false)
    }
    const restore = (): void => {
      if (process.platform !== 'linux' && !mainWindow.isDestroyed()) {
        mainWindow.setIgnoreMouseEvents(true, { forward: true })
      }
    }
    contextMenu.popup({ window: mainWindow, callback: restore })
  })
}

export function createWindow(callbacks: WindowCallbacks): void {
  if (_cameraWindow && !_cameraWindow.isDestroyed()) {
    _cameraWindow.focus()
    return
  }

  const displays = screen.getAllDisplays()
  let selectedDisplay = displays.find((d) => d.id.toString() === currentState.cameraScreenId)
  if (!selectedDisplay) selectedDisplay = screen.getPrimaryDisplay()

  const { bounds } = selectedDisplay

  if (process.platform === 'linux') {
    const camDims = getCameraDimensions()
    const startX = (currentState.x as number) ?? bounds.x
    const startY = (currentState.y as number) ?? bounds.y

    const mainWindow = new BrowserWindow({
      width: camDims.width,
      height: camDims.height,
      x: startX,
      y: startY,
      show: false,
      autoHideMenuBar: true,
      alwaysOnTop: true,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      hasShadow: false,
      resizable: false,
      roundedCorners: false,
      icon,
      skipTaskbar: true,
      webPreferences: {
        ...SECURE_WEB_PREFERENCES,
        preload: join(__dirname, '../preload/index.js'),
        autoplayPolicy: 'no-user-gesture-required',
        backgroundThrottling: false,
        devTools: is.dev
      }
    })
    _cameraWindow = mainWindow
    attachWindowSecurityGuards(mainWindow)
    attachCameraContextMenu(mainWindow)
    mainWindow.setMenu(null)
    mainWindow.on('closed', () => {
      if (_cameraWindow === mainWindow) _cameraWindow = null
    })
    mainWindow.setAlwaysOnTop(true, 'screen-saver')
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    mainWindow.on('ready-to-show', () => {
      if (getIsCameraOn()) mainWindow.show()
    })
    mainWindow.on('focus', () => {
      callbacks.onFocus(mainWindow)
    })
    mainWindow.on('blur', () => {
      callbacks.onBlur()
    })
    mainWindow.on('moved', () => {
      const [x, y] = mainWindow.getPosition()
      currentState.x = x
      currentState.y = y
      if (positionSaveTimer) clearTimeout(positionSaveTimer)
      positionSaveTimer = setTimeout(() => {
        positionSaveTimer = null
        saveSettings()
      }, 300)
    })
    if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
      mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
    } else {
      mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
    }
    return
  }

  const mainWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    useContentSize: true,
    show: false,
    autoHideMenuBar: true,
    alwaysOnTop: true,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    roundedCorners: false,
    skipTaskbar: true,
    ...(process.platform === 'win32' ? { icon: winIcon } : {}),
    webPreferences: {
      ...SECURE_WEB_PREFERENCES,
      preload: join(__dirname, '../preload/index.js'),
      autoplayPolicy: 'no-user-gesture-required',
      backgroundThrottling: false,
      devTools: is.dev
    }
  })
  _cameraWindow = mainWindow
  attachWindowSecurityGuards(mainWindow)
  attachCameraContextMenu(mainWindow)
  mainWindow.setMenu(null)
  mainWindow.on('closed', () => {
    if (_cameraWindow === mainWindow) _cameraWindow = null
  })
  mainWindow.setIgnoreMouseEvents(true, { forward: true })
  mainWindow.setAlwaysOnTop(true, 'screen-saver')
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  mainWindow.on('ready-to-show', () => {
    if (getIsCameraOn()) mainWindow.show()
  })
  mainWindow.on('focus', () => {
    if (process.platform === 'darwin') app.focus({ steal: true })
    callbacks.onFocus(mainWindow)
  })
  mainWindow.on('blur', () => {
    callbacks.onBlur()
  })
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

export function moveCameraToScreen(screenId: string): void {
  const displays = screen.getAllDisplays()
  let selectedDisplay = displays.find((d) => d.id.toString() === screenId)
  if (!selectedDisplay) selectedDisplay = screen.getPrimaryDisplay()

  const { bounds } = selectedDisplay

  BrowserWindow.getAllWindows().forEach((win) => {
    if (win !== _settingsWindow && win !== _recordingWorker && !win.isDestroyed()) {
      if (process.platform === 'linux') {
        const camDims = getCameraDimensions()
        win.setBounds({
          x: bounds.x,
          y: bounds.y,
          width: camDims.width,
          height: camDims.height
        })
      } else {
        win.setBounds({
          x: bounds.x,
          y: bounds.y,
          width: bounds.width,
          height: bounds.height
        })
      }
      win.webContents.send('screen-changed', {
        width: bounds.width,
        height: bounds.height
      })
    }
  })
}
