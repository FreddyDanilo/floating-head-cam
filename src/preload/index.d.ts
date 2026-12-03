import type { IpcRendererEvent } from 'electron'

export interface SafeIpcRenderer {
  send: (channel: string, ...args: unknown[]) => void
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  invoke: (channel: string, ...args: unknown[]) => Promise<any>
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  on: (channel: string, listener: (event: IpcRendererEvent, ...args: any[]) => void) => () => void
  removeAllListeners: (channel: string) => void
}

export interface SafeElectronBridge {
  ipcRenderer: SafeIpcRenderer
  platform?: NodeJS.Platform
}

declare global {
  interface Window {
    electron?: SafeElectronBridge
  }
}
