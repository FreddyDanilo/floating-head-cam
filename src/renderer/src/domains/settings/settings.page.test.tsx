import { describe, it, expect, beforeEach, vi } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
const mockInvoke = vi.fn()
const mockSend = vi.fn()
const mockOn = vi.fn()
const mockRemoveAllListeners = vi.fn()
vi.mock('lucide-react', () => ({
  Keyboard: () => <span data-testid="keyboard-icon" />,
  Clapperboard: () => <span data-testid="clapperboard-icon" />,
  RotateCcw: () => <span data-testid="rotate-icon" />,
  ArrowUpLeft: () => <span data-testid="arrow-up-left" />,
  ArrowUpRight: () => <span data-testid="arrow-up-right" />,
  ArrowLeft: () => <span data-testid="arrow-left" />,
  Target: () => <span data-testid="target" />,
  ArrowRight: () => <span data-testid="arrow-right" />,
  ArrowDownLeft: () => <span data-testid="arrow-down-left" />,
  ArrowDownRight: () => <span data-testid="arrow-down-right" />,
  PowerOff: () => <span data-testid="power-off" />,
  FlipHorizontal: () => <span data-testid="flip-horizontal" />,
  Pin: () => <span data-testid="pin" />,
  TriangleAlert: () => <span data-testid="triangle-alert" />,
  FolderOpen: () => <span data-testid="folder-open" />
}))
beforeEach(() => {
  vi.clearAllMocks()
  ;(window as unknown as { electron: unknown }).electron = {
    platform: 'darwin',
    ipcRenderer: {
      invoke: mockInvoke,
      send: mockSend,
      on: mockOn,
      removeAllListeners: mockRemoveAllListeners
    }
  }
  Object.defineProperty(window.navigator, 'mediaDevices', {
    writable: true,
    value: {
      getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }),
      enumerateDevices: vi.fn().mockResolvedValue([]),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn()
    }
  })
  mockInvoke.mockImplementation((channel: string) => {
    if (channel === 'get-shortcuts') {
      return Promise.resolve({
        topLeft: 'Alt+Q',
        topRight: 'Alt+E',
        leftMiddle: 'Alt+A',
        center: 'Alt+S',
        rightMiddle: 'Alt+D',
        bottomLeft: 'Alt+Z',
        bottomRight: 'Alt+C',
        mirror: 'Alt+M',
        alwaysOnTop: 'Alt+T',
        toggleCamera: 'F9',
        shapeCircle: '',
        shapeSquare: '',
        shapeVertical: '',
        shapeHorizontal: '',
        sizeSmall: '1',
        sizeMedium: '2',
        sizeLarge: '3',
        sizeSidebar: '4',
        sizeFullscreen: '5',
        startRecording: 'F10'
      })
    }
    if (channel === 'get-initial-state') {
      return Promise.resolve({
        shape: 'circle',
        rounding: 24,
        borderGradient: 'none',
        borderWidth: 4,
        isBorderAnimated: false,
        isMirrored: false,
        alwaysOnTop: true,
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
    }
    if (channel === 'get-screen-sources' || channel === 'get-displays') {
      return Promise.resolve([])
    }
    if (channel === 'get-available-encoders') {
      return Promise.resolve({
        available: ['h264_videotoolbox', 'libx264'],
        recommended: 'h264_videotoolbox'
      })
    }
    if (channel === 'get-system-capabilities') {
      return Promise.resolve({
        cpuCores: 8,
        totalMemoryGB: 16,
        effectivePerformanceMode: 'balanced'
      })
    }
    if (channel === 'get-login-item-settings') {
      return Promise.resolve({ openAtLogin: false })
    }
    if (channel === 'get-app-version') {
      return Promise.resolve('1.0.4')
    }
    return Promise.resolve(null)
  })
})
import { SettingsPage } from './settings.page'

/** Renders the page and flushes its async IPC state updates inside act(). */
async function renderSettingsPage(): Promise<ReturnType<typeof render>> {
  const result = render(<SettingsPage />)
  await act(async () => {
    await Promise.resolve()
  })
  return result
}

describe('SettingsPage', () => {
  it('renders the app title and sidebar navigation', async () => {
    await renderSettingsPage()
    expect(screen.getByText('Floating Head Cam')).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'General' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Positioning' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Camera Control' })).toBeTruthy()
    expect(screen.getByRole('tab', { name: 'Sizing' })).toBeTruthy()
    expect(screen.getByText('Camera Shape')).toBeTruthy()
  })

  it('renders all shortcut labels across tabs', async () => {
    await renderSettingsPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Positioning' }))
    expect(await screen.findByText('Top Left')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Camera Control' }))
    expect(await screen.findByText('Toggle Mirror')).toBeTruthy()
    fireEvent.click(screen.getByRole('tab', { name: 'Sizing' }))
    expect((await screen.findAllByText('Small')).length).toBeGreaterThan(0)
  })

  it('shows macOS formatted shortcuts on darwin and standard labels on win32', async () => {
    const { container, unmount } = await renderSettingsPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Positioning' }))
    await waitFor(() => {
      expect(container.textContent).toContain('⌥ Q')
    })
    unmount()

    ;(window as unknown as { electron: { platform: string } }).electron.platform = 'win32'
    const winRender = await renderSettingsPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Positioning' }))
    await waitFor(() => {
      expect(winRender.container.textContent).toContain('Alt+Q')
    })
  })

  it('renders Restore button and sends reset-settings IPC for active tab', async () => {
    await renderSettingsPage()
    const restoreBtn = screen.getByText('Restore')
    expect(restoreBtn).toBeTruthy()
    fireEvent.click(restoreBtn)
    expect(mockSend).toHaveBeenCalledWith('reset-settings', 'visuals')
  })

  it('clicking a shortcut box enters listening mode showing Press Keys...', async () => {
    const { container } = await renderSettingsPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Positioning' }))
    const shortcutBoxes = container.querySelectorAll('div.settings-shortcut')
    expect(shortcutBoxes.length).toBeGreaterThan(0)
    fireEvent.click(shortcutBoxes[0])
    await waitFor(() => {
      expect(screen.getByText('Press Keys...')).toBeTruthy()
    })
  })

  it('allows clearing a bound shortcut via the clear button', async () => {
    await renderSettingsPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Positioning' }))
    const clearButtons = await screen.findAllByLabelText('Clear shortcut')
    expect(clearButtons.length).toBeGreaterThan(0)
    fireEvent.click(clearButtons[0])
    expect(mockSend).toHaveBeenCalledWith('update-shortcut', 'topLeft', '')
  })

  it('renders General tab controls (Language, Launch at Login, Performance Mode)', async () => {
    await renderSettingsPage()
    fireEvent.click(screen.getByRole('tab', { name: 'General' }))
    expect(await screen.findByText('Language')).toBeTruthy()
    expect(screen.getByText('Launch at Login')).toBeTruthy()
    expect(screen.getByText('Eco (Low-End)')).toBeTruthy()
  })

  it('shows Unbound for empty shortcut values', async () => {
    mockInvoke.mockImplementation((channel: string) => {
      if (channel === 'get-shortcuts') {
        return Promise.resolve({
          topLeft: '',
          shapeSquare: '',
          shapeVertical: '',
          shapeHorizontal: ''
        })
      }
      if (channel === 'get-initial-state') {
        return Promise.resolve({
          shape: 'circle',
          rounding: 24,
          borderGradient: 'none',
          borderWidth: 4,
          isBorderAnimated: false,
          recordingFolder: '',
          recordingResolution: '1080p',
          recordingFps: '60',
          recordingEncoder: 'libx264',
          systemAudioVolume: 50,
          microphoneAudioVolume: 100,
          selectedMicrophoneId: 'default',
          cameraScreenId: '',
          recordingScreenId: ''
        })
      }
      if (channel === 'get-screen-sources' || channel === 'get-displays') {
        return Promise.resolve([])
      }
      return Promise.resolve(null)
    })
    const { container } = await renderSettingsPage()
    fireEvent.click(screen.getByRole('tab', { name: 'Positioning' }))
    await waitFor(() => {
      expect(container.textContent).toContain('Unbound')
    })
  })
})
