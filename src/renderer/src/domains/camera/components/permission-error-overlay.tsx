import type { ReactElement } from 'react'
import { CameraOff } from 'lucide-react'
import { usePermissions } from '../hooks/use-permissions'
import { t } from '../../../../../shared/i18n'

const styles = {
  overlay: {
    position: 'absolute' as const,
    inset: 0,
    display: 'flex',
    flexDirection: 'column' as const,
    alignItems: 'center',
    justifyContent: 'center',
    textAlign: 'center' as const,
    padding: '20px',
    gap: '10px',
    background: 'rgba(14, 14, 18, 0.92)',
    borderRadius: 'inherit',
    color: '#f5f5f7'
  },
  iconWrap: {
    background: 'rgba(255, 69, 58, 0.16)',
    padding: '10px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    fontSize: '15px',
    fontWeight: 650,
    margin: 0,
    lineHeight: 1.25
  },
  actions: {
    display: 'flex',
    flexDirection: 'column' as const,
    gap: '6px',
    width: '100%',
    maxWidth: '176px'
  },
  primaryButton: {
    padding: '8px 14px',
    background: '#0a84ff',
    border: 'none',
    borderRadius: '8px',
    color: '#ffffff',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer'
  },
  secondaryButton: {
    padding: '6px 12px',
    background: 'rgba(255, 255, 255, 0.1)',
    border: 'none',
    borderRadius: '8px',
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: '11.5px',
    fontWeight: 500,
    cursor: 'pointer'
  },
  deniedStatus: {
    fontSize: '10px',
    color: 'rgba(255, 105, 97, 0.75)'
  }
}

export function PermissionErrorOverlay({
  language = 'en',
  onRetry
}: {
  language?: string
  onRetry?: () => void | Promise<void>
}): ReactElement {
  const lang = (language === 'pt' ? 'pt' : 'en') as 'en' | 'pt'
  const { cameraPermission, checkPermissions } = usePermissions()

  const handleOpenPermissions = (): void => {
    window.electron?.ipcRenderer.send('open-permissions-window')
  }

  const handleRetry = async (): Promise<void> => {
    await checkPermissions()
    if (onRetry) {
      await onRetry()
      return
    }
    window.location.reload()
  }

  return (
    <div style={styles.overlay}>
      <div style={styles.iconWrap}>
        <CameraOff size={24} color="#ff453a" />
      </div>
      <h2 style={styles.title}>{t('camera.error.title', lang)}</h2>

      <div style={styles.actions}>
        <button type="button" onClick={handleOpenPermissions} style={styles.primaryButton}>
          {t('permissions.configure', lang)}
        </button>
        <button type="button" onClick={handleRetry} style={styles.secondaryButton}>
          {t('camera.error.tryAgain', lang)}
        </button>
      </div>

      {(cameraPermission === 'denied' || cameraPermission === 'restricted') && (
        <div style={styles.deniedStatus}>
          {t(
            cameraPermission === 'restricted' ? 'camera.status.restricted' : 'camera.status.denied',
            lang
          )}
        </div>
      )}
    </div>
  )
}
