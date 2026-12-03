import React, { useCallback, useEffect, useState } from 'react'
import { Camera, Check, ExternalLink, Mic, Monitor, RotateCw, Shield } from 'lucide-react'
import { t, type Language } from '../../../../shared/i18n'
import type { PermissionStatus } from '../camera/hooks/use-permissions'

type PermissionTarget = 'camera' | 'microphone' | 'screen'

function normalizeStatus(value: unknown): PermissionStatus {
  if (
    value === 'granted' ||
    value === 'denied' ||
    value === 'restricted' ||
    value === 'not-determined' ||
    value === 'unknown'
  ) {
    return value
  }
  return 'unknown'
}

export function PermissionsPage(): React.JSX.Element {
  const [language, setLanguage] = useState<Language>('en')
  const [camera, setCamera] = useState<PermissionStatus>('unknown')
  const [microphone, setMicrophone] = useState<PermissionStatus>('unknown')
  const [screenPerm, setScreenPerm] = useState<PermissionStatus>('unknown')
  const [needsRelaunchHint, setNeedsRelaunchHint] = useState(false)

  const platform =
    window.electron?.platform ||
    (navigator.userAgent.includes('Mac')
      ? 'darwin'
      : navigator.userAgent.includes('Win')
        ? 'win32'
        : 'linux')

  const refreshStatuses = useCallback(async (): Promise<void> => {
    const ipc = window.electron?.ipcRenderer
    if (!ipc) return
    try {
      const [cam, mic, scr] = await Promise.all([
        ipc.invoke('get-media-permission-status', 'camera'),
        ipc.invoke('get-media-permission-status', 'microphone'),
        ipc.invoke('get-screen-permission-status')
      ])
      setCamera(normalizeStatus(cam))
      setMicrophone(normalizeStatus(mic))
      setScreenPerm(normalizeStatus(scr))
    } catch (err) {
      console.error('Failed to read permission statuses:', err)
    }
  }, [])

  useEffect(() => {
    const ipc = window.electron?.ipcRenderer
    if (!ipc) return
    ipc
      .invoke('get-initial-state')
      .then((state: { language?: Language } | undefined) => {
        if (state?.language === 'pt' || state?.language === 'en') {
          setLanguage(state.language)
        }
      })
      .catch(() => {})
    const initialTimer = setTimeout(() => {
      void refreshStatuses()
    }, 0)

    const onFocus = (): void => {
      void refreshStatuses()
    }
    window.addEventListener('focus', onFocus)
    const poll = setInterval(() => {
      void refreshStatuses()
    }, 1500)

    return () => {
      clearTimeout(initialTimer)
      window.removeEventListener('focus', onFocus)
      clearInterval(poll)
    }
  }, [refreshStatuses])

  const handleAction = async (
    target: PermissionTarget,
    status: PermissionStatus
  ): Promise<void> => {
    const ipc = window.electron?.ipcRenderer
    if (!ipc) return

    if (status === 'not-determined' || status === 'unknown') {
      if (target === 'screen') {
        await ipc.invoke('check-screen-permission')
        await ipc.invoke('open-system-settings', 'screen')
        if (platform === 'darwin') setNeedsRelaunchHint(true)
      } else {
        const result = normalizeStatus(await ipc.invoke('check-media-permission', target))
        if (result !== 'granted') {
          await ipc.invoke('open-system-settings', target)
        }
      }
      await refreshStatuses()
      return
    }

    await ipc.invoke('open-system-settings', target)
    if (target === 'screen' && platform === 'darwin') {
      setNeedsRelaunchHint(true)
    }
  }

  const renderStatusBadge = (status: PermissionStatus): React.JSX.Element => {
    if (status === 'granted') {
      return (
        <span className="perm-badge perm-badge--granted">
          <Check size={12} />
          {t('permissions.status.granted', language)}
        </span>
      )
    }
    if (status === 'denied' || status === 'restricted') {
      return (
        <span className="perm-badge perm-badge--denied">
          {t('permissions.status.denied', language)}
        </span>
      )
    }
    return (
      <span className="perm-badge perm-badge--pending">
        {t('permissions.status.pending', language)}
      </span>
    )
  }

  const rows: {
    target: PermissionTarget
    title: string
    desc: string
    required: boolean
    status: PermissionStatus
    icon: React.ReactNode
  }[] = [
    {
      target: 'camera',
      title: t('permissions.camera.title', language),
      desc: t('permissions.camera.desc', language),
      required: true,
      status: camera,
      icon: <Camera size={18} />
    },
    {
      target: 'microphone',
      title: t('permissions.microphone.title', language),
      desc: t('permissions.microphone.desc', language),
      required: false,
      status: microphone,
      icon: <Mic size={18} />
    },
    {
      target: 'screen',
      title: t('permissions.screen.title', language),
      desc: t('permissions.screen.desc', language),
      required: false,
      status: screenPerm,
      icon: <Monitor size={18} />
    }
  ]

  const canOpenSettings = (target: PermissionTarget): boolean => {
    if (platform === 'darwin') return true
    if (platform === 'win32') return target !== 'screen'
    return false
  }

  return (
    <div className="perm-shell">
      <header className="perm-header">
        <div className="perm-header__icon">
          <Shield size={20} />
        </div>
        <div>
          <h1 className="perm-header__title">{t('permissions.title', language)}</h1>
          <p className="perm-header__subtitle">{t('permissions.subtitle', language)}</p>
        </div>
      </header>

      <div className="perm-list">
        {rows.map((row) => {
          const isGranted = row.status === 'granted'
          const isPending = row.status === 'not-determined' || row.status === 'unknown'
          return (
            <section key={row.target} className="bento-tile perm-card">
              <div className="perm-card__top">
                <div className="perm-card__icon">{row.icon}</div>
                <div className="perm-card__info">
                  <div className="perm-card__title-row">
                    <h2 className="perm-card__title">{row.title}</h2>
                    {row.required && (
                      <span className="ui-badge ui-badge--neutral">
                        {t('permissions.required', language)}
                      </span>
                    )}
                  </div>
                  <p className="perm-card__desc">{row.desc}</p>
                </div>
                {renderStatusBadge(row.status)}
              </div>

              {!isGranted && (
                <div className="perm-card__actions">
                  {isPending ? (
                    <button
                      type="button"
                      className="ui-btn perm-btn--primary"
                      onClick={() => void handleAction(row.target, row.status)}
                    >
                      {t('permissions.allow', language)}
                    </button>
                  ) : canOpenSettings(row.target) ? (
                    <button
                      type="button"
                      className="ui-btn perm-btn--primary"
                      onClick={() => void handleAction(row.target, row.status)}
                    >
                      <ExternalLink size={13} />
                      {t('permissions.openSettings', language)}
                    </button>
                  ) : (
                    <span className="bento-tile__desc">{t('permissions.linuxNote', language)}</span>
                  )}
                </div>
              )}
            </section>
          )
        })}
      </div>

      <footer className="perm-footer">
        {platform === 'darwin' && (needsRelaunchHint || screenPerm !== 'granted') && (
          <button
            type="button"
            className="ui-btn"
            onClick={() => window.electron?.ipcRenderer.send('relaunch-app')}
          >
            <RotateCw size={13} />
            {t('permissions.relaunch', language)}
          </button>
        )}
        <button
          type="button"
          className={`ui-btn${camera === 'granted' ? ' perm-btn--primary' : ''}`}
          onClick={() => window.close()}
        >
          {t('permissions.done', language)}
        </button>
      </footer>
    </div>
  )
}
