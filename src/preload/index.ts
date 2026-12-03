import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'

const SEND_CHANNELS = new Set([
  'sync-tray',
  'update-setting',
  'set-window-position',
  'recording-started',
  'recording-stopped',
  'recording-permission-denied',
  'recording-error-renderer',
  'recording-chunk',
  'update-shortcut',
  'reset-settings',
  'close-window',
  'resize-window',
  'set-ignore-mouse-events',
  'move-camera-window',
  'resize-camera-window',
  'countdown-ready',
  'open-recording-folder',
  'open-permissions-window',
  'relaunch-app'
])

const INVOKE_CHANNELS = new Set([
  'get-initial-state',
  'get-shortcuts',
  'get-available-encoders',
  'get-system-capabilities',
  'check-media-permission',
  'get-media-permission-status',
  'get-screen-permission-status',
  'check-screen-permission',
  'open-system-settings',
  'get-screen-sources',
  'get-displays',
  'choose-recording-folder',
  'recording-start',
  'recording-chunk-sync',
  'recording-stop',
  'update-shortcut-checked',
  'get-login-item-settings',
  'set-login-item-settings',
  'get-app-version'
])

const RECEIVE_CHANNELS = new Set([
  'tray-action',
  'settings-reset',
  'power-state',
  'sync-setting',
  'sync-language',
  'set-camera-position',
  'screen-changed',
  'start-recording',
  'stop-recording',
  'recording-permission-denied',
  'recording-error',
  'recording-started',
  'displays-changed',
  'shortcuts-updated'
])

type IpcListener = (event: IpcRendererEvent, ...args: unknown[]) => void

const safeIpcRenderer = {
  send(channel: string, ...args: unknown[]): void {
    if (!SEND_CHANNELS.has(channel)) {
      console.warn(`[preload] blocked ipcRenderer.send on unauthorized channel: ${channel}`)
      return
    }
    ipcRenderer.send(channel, ...args)
  },
  invoke(channel: string, ...args: unknown[]): Promise<unknown> {
    if (!INVOKE_CHANNELS.has(channel)) {
      return Promise.reject(
        new Error(`[preload] blocked ipcRenderer.invoke on unauthorized channel: ${channel}`)
      )
    }
    return ipcRenderer.invoke(channel, ...args)
  },
  on(channel: string, listener: IpcListener): () => void {
    if (!RECEIVE_CHANNELS.has(channel)) {
      console.warn(`[preload] blocked ipcRenderer.on on unauthorized channel: ${channel}`)
      return () => {}
    }
    const wrapped: IpcListener = (_event, ...args) => listener(_event, ...args)
    ipcRenderer.on(channel, wrapped)
    return () => {
      ipcRenderer.removeListener(channel, wrapped)
    }
  },
  removeAllListeners(channel: string): void {
    if (!RECEIVE_CHANNELS.has(channel)) {
      console.warn(
        `[preload] blocked ipcRenderer.removeAllListeners on unauthorized channel: ${channel}`
      )
      return
    }
    ipcRenderer.removeAllListeners(channel)
  }
}

const exposedElectron = {
  ipcRenderer: safeIpcRenderer,
  platform: process.platform
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', exposedElectron)
  } catch (error) {
    console.error('[preload] failed to expose safe electron bridge:', error)
  }
} else {
  const globalObj = globalThis as unknown as { electron: typeof exposedElectron }
  globalObj.electron = exposedElectron
}
