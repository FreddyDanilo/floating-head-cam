import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BrowserWindow } from 'electron'
import {
  attachCameraContextMenu,
  getSettingsWindow,
  resizeWindow,
  setWindowPosition
} from './window.service'
const {
  mockSetContentBounds,
  mockGetContentBounds,
  mockGetDisplayMatching,
  mockSetSimpleFullScreen,
  mockSetFullScreen,
  mockIsFullScreen,
  mockIsSimpleFullScreen,
  mockWebContentsSend,
  mockMenuPopup,
  mockMenuBuildFromTemplate
} = vi.hoisted(() => ({
  mockSetContentBounds: vi.fn(),
  mockGetContentBounds: vi.fn(() => ({ x: 100, y: 100, width: 300, height: 300 })),
  mockGetDisplayMatching: vi.fn(() => ({
    workArea: { x: 0, y: 0, width: 1920, height: 1080 },
    bounds: { x: 0, y: 0, width: 1920, height: 1080 }
  })),
  mockSetSimpleFullScreen: vi.fn(),
  mockSetFullScreen: vi.fn(),
  mockIsFullScreen: vi.fn(() => false),
  mockIsSimpleFullScreen: vi.fn(() => false),
  mockWebContentsSend: vi.fn(),
  mockMenuPopup: vi.fn(),
  mockMenuBuildFromTemplate: vi.fn()
}))
vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/mock'),
    focus: vi.fn(),
    quit: vi.fn(),
    dock: { hide: vi.fn() },
    setLoginItemSettings: vi.fn()
  },
  Menu: {
    buildFromTemplate: mockMenuBuildFromTemplate.mockImplementation(() => ({
      popup: mockMenuPopup
    }))
  },
  BrowserWindow: {
    getAllWindows: vi.fn(() => [
      {
        getContentBounds: mockGetContentBounds,
        setContentBounds: mockSetContentBounds,
        isFullScreen: mockIsFullScreen,
        isSimpleFullScreen: mockIsSimpleFullScreen,
        setSimpleFullScreen: mockSetSimpleFullScreen,
        setFullScreen: mockSetFullScreen,
        getNormalBounds: mockGetContentBounds,
        isDestroyed: vi.fn(() => false),
        webContents: {
          send: mockWebContentsSend
        }
      }
    ])
  },
  screen: { getDisplayMatching: mockGetDisplayMatching },
  shell: { openExternal: vi.fn() }
}))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))
vi.mock('../../../../resources/icon.png?asset', () => ({ default: '/mock/icon.png' }))
vi.mock('../settings/settings.service', () => ({
  currentState: {
    x: undefined,
    y: undefined,
    shape: 'circle',
    sizeIndex: 0,
    alwaysOnTop: true,
    cameraScreenId: ''
  },
  saveSettings: vi.fn()
}))
vi.mock('../camera/camera.service', () => ({ getIsCameraOn: vi.fn(() => false) }))
describe('window.service', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockGetContentBounds.mockReturnValue({ x: 100, y: 100, width: 300, height: 300 })
    mockGetDisplayMatching.mockReturnValue({
      workArea: { x: 0, y: 0, width: 1920, height: 1080 },
      bounds: { x: 0, y: 0, width: 1920, height: 1080 }
    })
  })
  describe('getSettingsWindow', () => {
    it('returns null before any window is created', () => {
      expect(getSettingsWindow()).toBeNull()
    })
  })
  describe('setWindowPosition', () => {
    it('sends IPC message to renderer', () => {
      setWindowPosition('top-left')
      expect(mockWebContentsSend).toHaveBeenCalledWith('set-camera-position', 'top-left')
    })
  })
  describe('resizeWindow', () => {
    it('is ignored in full-screen architecture', () => {
      resizeWindow({ width: 450, height: 450 })
      expect(mockSetContentBounds).not.toHaveBeenCalled()
    })
  })
  describe('attachCameraContextMenu', () => {
    it('builds Preferences/Quit menu and restores ignoreMouseEvents via popup callback', () => {
      let contextMenuHandler: (() => void) | undefined
      const mockWin = {
        setIgnoreMouseEvents: vi.fn(),
        isDestroyed: vi.fn(() => false),
        webContents: {
          on: vi.fn((event: string, cb: () => void) => {
            if (event === 'context-menu') contextMenuHandler = cb
          })
        }
      } as unknown as BrowserWindow

      attachCameraContextMenu(mockWin)
      expect(contextMenuHandler).toBeDefined()
      contextMenuHandler!()

      expect(mockMenuBuildFromTemplate).toHaveBeenCalledTimes(1)
      const template = mockMenuBuildFromTemplate.mock.calls[0][0] as Array<{
        label?: string
        type?: string
      }>
      expect(template).toHaveLength(3)
      expect(template[1].type).toBe('separator')
      expect(mockMenuPopup).toHaveBeenCalledWith(
        expect.objectContaining({ window: mockWin, callback: expect.any(Function) })
      )

      if (process.platform !== 'linux') {
        expect(mockWin.setIgnoreMouseEvents).toHaveBeenCalledWith(false)
        const { callback } = mockMenuPopup.mock.calls[0][0] as { callback: () => void }
        callback()
        expect(mockWin.setIgnoreMouseEvents).toHaveBeenCalledWith(true, { forward: true })
      }
    })
  })
})
