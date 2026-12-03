import React, { useEffect, useState } from 'react'
import { t } from '../../../../../shared/i18n'
import {
  BentoGrid,
  BentoTile,
  SegmentedControl,
  ToggleSwitch
} from '../../../components/ui/settings-primitives'
import type { PerformanceMode, VisualState } from '../hooks/use-shortcuts'

type DisplayInfo = { id: string; label: string }
type SystemCapabilities = {
  cpuCores: number
  totalMemoryGB: number
  effectivePerformanceMode: 'balanced' | 'eco'
}

export function GeneralTab({
  language,
  setAppLanguage,
  visualState,
  updateVisualState,
  displays
}: {
  language: 'en' | 'pt'
  setAppLanguage: (lang: 'en' | 'pt') => void
  visualState: VisualState
  updateVisualState: (key: keyof VisualState, value: string | number | boolean) => void
  displays: DisplayInfo[]
}): React.JSX.Element {
  const [openAtLogin, setOpenAtLogin] = useState(false)
  const [capabilities, setCapabilities] = useState<SystemCapabilities | null>(null)
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([])

  useEffect(() => {
    let active = true
    const ipc = window.electron?.ipcRenderer
    if (ipc) {
      ipc
        .invoke('get-login-item-settings')
        .then((res: { openAtLogin?: boolean } | undefined) => {
          if (active && res) setOpenAtLogin(Boolean(res.openAtLogin))
        })
        .catch(() => {})
      ipc
        .invoke('get-system-capabilities')
        .then((res: SystemCapabilities | undefined) => {
          if (active && res) setCapabilities(res)
        })
        .catch(() => {})
    }
    if (navigator.mediaDevices?.enumerateDevices) {
      navigator.mediaDevices
        .enumerateDevices()
        .then((all) => {
          if (active) setCameras(all.filter((d) => d.kind === 'videoinput'))
        })
        .catch(() => {})
    }
    return () => {
      active = false
    }
  }, [visualState.performanceMode])

  const handleToggleLogin = (next: boolean): void => {
    setOpenAtLogin(next)
    window.electron?.ipcRenderer.invoke('set-login-item-settings', next).catch(() => {})
  }

  return (
    <BentoGrid>
      <BentoTile title={t('settings.language', language)} colSpan={6}>
        <SegmentedControl
          value={language}
          onChange={(lang) => setAppLanguage(lang)}
          options={[
            { value: 'en', label: 'English' },
            { value: 'pt', label: 'Português' }
          ]}
        />
      </BentoTile>

      <BentoTile
        title={t('settings.launchAtLogin', language)}
        description={t('settings.launchAtLoginDesc', language)}
        headerRight={
          <ToggleSwitch
            checked={openAtLogin}
            label={t('settings.launchAtLogin', language)}
            onChange={handleToggleLogin}
          />
        }
        colSpan={6}
      />

      <BentoTile title={t('settings.cameraDevice', language)} colSpan={6}>
        {cameras.length > 0 && (
          <select
            className="ui-select"
            aria-label={t('settings.cameraDevice', language)}
            value={visualState.selectedDeviceId || cameras[0]?.deviceId || ''}
            onChange={(e) => updateVisualState('selectedDeviceId', e.target.value)}
          >
            {cameras.map((cam, idx) => (
              <option key={cam.deviceId || idx} value={cam.deviceId}>
                {cam.label ||
                  t('tray.cameraFallback', language).replace(
                    '{id}',
                    cam.deviceId.substring(0, 5) || String(idx + 1)
                  )}
              </option>
            ))}
          </select>
        )}

        {displays.length > 0 && (
          <>
            <span className="ui-row__label">{t('settings.cameraScreen', language)}</span>
            <select
              className="ui-select"
              aria-label={t('settings.cameraScreen', language)}
              value={visualState.cameraScreenId || ''}
              onChange={(e) => updateVisualState('cameraScreenId', e.target.value)}
            >
              <option value="">{t('settings.primaryDisplay', language)}</option>
              {displays.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </>
        )}
      </BentoTile>

      <BentoTile title={t('settings.cameraControl', language)} colSpan={6}>
        <div className="bento-inline-row">
          <span className="bento-inline-row__label">{t('tray.mirror', language)}</span>
          <ToggleSwitch
            checked={Boolean(visualState.isMirrored)}
            label={t('tray.mirror', language)}
            onChange={(next) => updateVisualState('isMirrored', next)}
          />
        </div>
        <div className="bento-inline-row">
          <span className="bento-inline-row__label">{t('tray.alwaysOnTop', language)}</span>
          <ToggleSwitch
            checked={visualState.alwaysOnTop ?? true}
            label={t('tray.alwaysOnTop', language)}
            onChange={(next) => updateVisualState('alwaysOnTop', next)}
          />
        </div>
      </BentoTile>

      <BentoTile
        title={t('permissions.title', language)}
        description={t('permissions.subtitle', language)}
        headerRight={
          <button
            type="button"
            className="ui-btn"
            onClick={() => window.electron?.ipcRenderer.send('open-permissions-window')}
          >
            {t('permissions.configure', language)}
          </button>
        }
        colSpan={12}
      />

      <BentoTile
        title={t('settings.performanceMode', language)}
        description={t('settings.performanceModeDesc', language)}
        colSpan={12}
      >
        <SegmentedControl<PerformanceMode>
          value={(visualState.performanceMode as PerformanceMode) || 'auto'}
          onChange={(mode) => updateVisualState('performanceMode', mode)}
          options={[
            { value: 'auto', label: t('settings.performance.auto', language) },
            { value: 'balanced', label: t('settings.performance.balanced', language) },
            { value: 'eco', label: t('settings.performance.eco', language) }
          ]}
        />
        {capabilities && (
          <span className="ui-hardware-note">
            {t('settings.hardwareDetected', language)
              .replace('{cores}', String(capabilities.cpuCores))
              .replace('{ram}', String(capabilities.totalMemoryGB))
              .replace(
                '{mode}',
                capabilities.effectivePerformanceMode === 'eco'
                  ? t('settings.performance.eco', language)
                  : t('settings.performance.balanced', language)
              )}
          </span>
        )}
      </BentoTile>
    </BentoGrid>
  )
}
