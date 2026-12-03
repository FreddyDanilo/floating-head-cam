import React, { useEffect, useState } from 'react'
import { Clapperboard, FolderOpen } from 'lucide-react'
import { t } from '../../../../../shared/i18n'
import {
  AudioLevelMeter,
  SegmentedControl,
  SettingRow,
  SettingsGroup,
  ShortcutRecorder,
  SliderControl
} from '../../../components/ui/settings-primitives'
import { useAudioDevices } from '../../camera/hooks/use-audio-devices'
import {
  getLinuxSystemAudioStream,
  getMacOSVirtualAudioStream,
  isLinuxPlatform
} from '../../camera/hooks/use-screen-recorder'
import { useAudioMeter } from '../hooks/use-audio-meter'
import type { RecordingFormat, VisualState } from '../hooks/use-shortcuts'

type DisplayInfo = { id: string; label: string }

const RESOLUTIONS = ['720p', '1080p', '1440p', '2160p'] as const
const FPS_OPTIONS = ['30', '60'] as const

const ENCODER_LABELS: Record<string, string> = {
  libx264: 'settings.encoder.cpu',
  h264_videotoolbox: 'settings.encoder.mac',
  h264_nvenc: 'settings.encoder.nvidia',
  h264_qsv: 'settings.encoder.intel',
  h264_amf: 'settings.encoder.amd',
  h264_vaapi: 'settings.encoder.vaapi'
}

function getFallbackEncoders(): string[] {
  const ua = navigator.userAgent
  if (ua.indexOf('Mac') !== -1) return ['h264_videotoolbox', 'libx264']
  if (ua.indexOf('Win') !== -1) return ['h264_nvenc', 'h264_qsv', 'h264_amf', 'libx264']
  return ['h264_vaapi', 'libx264']
}

export function RecordingTab({
  language,
  visualState,
  updateVisualState,
  displays,
  shortcuts,
  listeningKey,
  setListeningKey,
  clearShortcut,
  formatShortcut,
  conflicts,
  shortcutErrors
}: {
  language: 'en' | 'pt'
  visualState: VisualState
  updateVisualState: (key: keyof VisualState, value: string | number | boolean) => void
  displays: DisplayInfo[]
  shortcuts: Record<string, string>
  listeningKey: string | null
  setListeningKey: (key: string | null) => void
  clearShortcut: (key: string) => void
  formatShortcut: (shortcut: string) => string
  conflicts: Record<string, string[]>
  shortcutErrors: Record<string, string>
}): React.JSX.Element {
  const { devices } = useAudioDevices()
  const [availableEncoders, setAvailableEncoders] = useState<string[]>(() => getFallbackEncoders())
  const [recommendedEncoder, setRecommendedEncoder] = useState<string>('')
  const [isTestingAudio, setIsTestingAudio] = useState(false)
  const [micStream, setMicStream] = useState<MediaStream | null>(null)
  const [sysStream, setSysStream] = useState<MediaStream | null>(null)

  useEffect(() => {
    let active = true
    window.electron?.ipcRenderer
      .invoke('get-available-encoders')
      .then((res: { available?: string[]; recommended?: string } | undefined) => {
        if (!active || !res?.available?.length) return
        setAvailableEncoders(res.available)
        if (res.recommended) setRecommendedEncoder(res.recommended)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  // Only open live mic/system audio streams when the user explicitly clicks
  // "Test Mic" so opening the Recording tab doesn't light up the OS mic LED.
  useEffect(() => {
    if (!isTestingAudio) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMicStream(null)
      setSysStream(null)
      return
    }
    let active = true
    let activeMic: MediaStream | null = null
    let activeSys: MediaStream | null = null

    const startMeters = async (): Promise<void> => {
      try {
        const constraints =
          visualState.selectedMicrophoneId && visualState.selectedMicrophoneId !== 'default'
            ? {
                deviceId: { exact: visualState.selectedMicrophoneId },
                echoCancellation: false,
                noiseSuppression: false
              }
            : true
        const stream = await navigator.mediaDevices.getUserMedia({ audio: constraints })
        if (!active) {
          stream.getTracks().forEach((tr) => tr.stop())
        } else {
          activeMic = stream
          setMicStream(stream)
        }
      } catch (e) {
        console.warn('Meter mic error:', e)
        if (active) setMicStream(null)
      }

      let sys: MediaStream | null = null
      if (isLinuxPlatform()) {
        sys = await getLinuxSystemAudioStream()
      } else if (navigator.userAgent.indexOf('Mac') !== -1) {
        sys = await getMacOSVirtualAudioStream()
      }
      if (!active && sys) {
        sys.getTracks().forEach((tr) => tr.stop())
      } else if (sys) {
        activeSys = sys
        setSysStream(sys)
      }
    }

    void startMeters()
    return () => {
      active = false
      activeMic?.getTracks().forEach((tr) => tr.stop())
      activeSys?.getTracks().forEach((tr) => tr.stop())
    }
  }, [isTestingAudio, visualState.selectedMicrophoneId])

  const micLevel = useAudioMeter(micStream, visualState.microphoneAudioVolume / 100)
  const sysLevel = useAudioMeter(sysStream, visualState.systemAudioVolume / 100)
  const isWindows = navigator.userAgent.indexOf('Win') !== -1

  return (
    <>
      <SettingsGroup title={t('settings.recording', language)}>
        {displays.length > 0 && (
          <SettingRow label={t('settings.recordingScreen', language)}>
            <select
              className="ui-select"
              aria-label={t('settings.recordingScreen', language)}
              value={visualState.recordingScreenId || ''}
              onChange={(e) => updateVisualState('recordingScreenId', e.target.value)}
            >
              <option value="">{t('settings.primaryDisplay', language)}</option>
              {displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </SettingRow>
        )}

        <SettingRow label={t('settings.recordingResolution', language)} stacked>
          <SegmentedControl
            value={visualState.recordingResolution}
            onChange={(r) => updateVisualState('recordingResolution', r)}
            options={RESOLUTIONS.map((r) => ({
              value: r,
              label: t(`settings.recording.${r}`, language)
            }))}
          />
        </SettingRow>

        <SettingRow label={t('settings.recordingFps', language)}>
          <div style={{ width: '210px' }}>
            <SegmentedControl
              value={visualState.recordingFps}
              onChange={(f) => updateVisualState('recordingFps', f)}
              options={FPS_OPTIONS.map((f) => ({
                value: f,
                label: t(`settings.recording.${f}fps`, language)
              }))}
            />
          </div>
        </SettingRow>

        <SettingRow label={t('settings.recordingFormat', language)}>
          <div style={{ width: '210px' }}>
            <SegmentedControl<RecordingFormat>
              value={(visualState.recordingFormat as RecordingFormat) || 'mp4'}
              onChange={(fmt) => updateVisualState('recordingFormat', fmt)}
              options={[
                { value: 'mp4', label: 'MP4 (H.264)' },
                { value: 'mov', label: 'MOV' }
              ]}
            />
          </div>
        </SettingRow>

        <SettingRow label={t('settings.recordingEncoder', language)} stacked>
          <SegmentedControl
            value={visualState.recordingEncoder}
            onChange={(enc) => updateVisualState('recordingEncoder', enc)}
            options={availableEncoders.map((enc) => ({
              value: enc,
              label: t(ENCODER_LABELS[enc] || 'settings.encoder.cpu', language),
              badge:
                recommendedEncoder === enc ? t('settings.encoder.recommended', language) : undefined
            }))}
          />
        </SettingRow>
      </SettingsGroup>

      <SettingsGroup title={t('settings.recordingAudio', language)}>
        <SettingRow label={t('settings.recordingMicrophone', language)}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <select
              className="ui-select"
              aria-label={t('settings.recordingMicrophone', language)}
              value={visualState.selectedMicrophoneId}
              onChange={(e) => updateVisualState('selectedMicrophoneId', e.target.value)}
            >
              <option value="default">{t('settings.recordingMicrophoneDefault', language)}</option>
              {devices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.label || d.deviceId.substring(0, 8)}
                </option>
              ))}
            </select>
            <button type="button" className="ui-btn" onClick={() => setIsTestingAudio((v) => !v)}>
              {isTestingAudio
                ? t('settings.stopTestMic', language)
                : t('settings.testMic', language)}
            </button>
          </div>
        </SettingRow>

        <div className="ui-row ui-row--stacked">
          <SliderControl
            label={t('settings.recordingMicAudio', language)}
            valueLabel={`${visualState.microphoneAudioVolume}%`}
            min={0}
            max={100}
            value={visualState.microphoneAudioVolume}
            onChange={(val) => updateVisualState('microphoneAudioVolume', val)}
          />
          {isTestingAudio && <AudioLevelMeter level={micLevel} />}
        </div>

        <div className="ui-row ui-row--stacked">
          <SliderControl
            label={t('settings.recordingSystemAudio', language)}
            valueLabel={`${visualState.systemAudioVolume}%`}
            min={0}
            max={100}
            value={visualState.systemAudioVolume}
            onChange={(val) => updateVisualState('systemAudioVolume', val)}
          />
          {isWindows ? (
            <span className="ui-row__desc">
              {t('settings.recordingSystemAudioWindowsWarning', language)}
            </span>
          ) : (
            isTestingAudio && <AudioLevelMeter level={sysLevel} />
          )}
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.recordingFolder', language)}>
        <div className="ui-row">
          <div className="ui-folder">
            <span className="ui-folder__path" title={visualState.recordingFolder}>
              {visualState.recordingFolder || t('settings.recordingFolderDefault', language)}
            </span>
            <div className="ui-folder__actions">
              <button
                type="button"
                className="ui-btn"
                onClick={() => window.electron?.ipcRenderer.send('open-recording-folder')}
              >
                {t('settings.recordingFolderOpen', language)}
              </button>
              <button
                type="button"
                className="ui-btn"
                onClick={async () => {
                  const ipc = window.electron?.ipcRenderer
                  if (!ipc) return
                  const folder = await ipc.invoke('choose-recording-folder')
                  if (folder) updateVisualState('recordingFolder', folder)
                }}
              >
                <FolderOpen size={14} />
                {t('settings.recordingFolderChoose', language)}
              </button>
              {visualState.recordingFolder && (
                <button
                  type="button"
                  className="ui-btn ui-btn--icon"
                  title={t('settings.recordingFolderDefault', language)}
                  aria-label={t('settings.recordingFolderDefault', language)}
                  onClick={() => updateVisualState('recordingFolder', '')}
                >
                  ✕
                </button>
              )}
            </div>
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup title={t('settings.shortcuts', language)}>
        <SettingRow
          label={t('settings.startRecording', language)}
          icon={<Clapperboard size={15} />}
          badge={
            <span className="ui-badge ui-badge--warning">
              {t('settings.shortcut.global', language)}
            </span>
          }
          description={t('settings.globalShortcutWarning', language)}
        >
          <ShortcutRecorder
            actionKey="startRecording"
            shortcut={shortcuts.startRecording || ''}
            formatted={formatShortcut(shortcuts.startRecording || '')}
            isListening={listeningKey === 'startRecording'}
            pressKeysLabel={t('settings.pressKeys', language)}
            unboundLabel={t('settings.unbound', language)}
            clearLabel={t('settings.shortcut.clear', language)}
            conflictMessage={
              conflicts.startRecording ? t('settings.shortcut.conflict', language) : undefined
            }
            errorMessage={
              shortcutErrors.startRecording ? t('settings.shortcut.failed', language) : undefined
            }
            onStartListen={() => setListeningKey('startRecording')}
            onClear={() => clearShortcut('startRecording')}
          />
        </SettingRow>
      </SettingsGroup>
    </>
  )
}
