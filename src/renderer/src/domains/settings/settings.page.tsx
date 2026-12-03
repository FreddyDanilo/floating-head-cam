import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpLeft,
  ArrowUpRight,
  Clapperboard,
  FlipHorizontal,
  Pin,
  PowerOff,
  RotateCcw,
  Target
} from 'lucide-react'
import { t } from '../../../../shared/i18n'
import {
  BentoGrid,
  BentoTile,
  SegmentedControl,
  ShortcutRecorder,
  SliderControl,
  ToggleSwitch
} from '../../components/ui/settings-primitives'
import { findShortcutConflicts, useShortcuts } from './hooks/use-shortcuts'
import { AppearanceTab } from './tabs/appearance.tab'
import { GeneralTab } from './tabs/general.tab'
import { RecordingTab } from './tabs/recording.tab'

type SettingsTabId =
  'visuals' | 'general' | 'sizing' | 'positioning' | 'cameraControl' | 'recording'
type DisplayInfo = { id: string; label: string }

export function SettingsPage(): React.JSX.Element {
  const {
    shortcuts,
    listeningKey,
    setListeningKey,
    clearShortcut,
    shortcutErrors,
    resetSettings,
    formatShortcut,
    language,
    setAppLanguage,
    visualState,
    updateVisualState
  } = useShortcuts()

  const [activeTab, setActiveTab] = useState<SettingsTabId>('visuals')
  const [displays, setDisplays] = useState<DisplayInfo[]>([])
  const [appVersion, setAppVersion] = useState<string>('')

  useEffect(() => {
    let active = true
    const ipc = window.electron?.ipcRenderer
    if (!ipc) return
    ipc
      .invoke('get-displays')
      .then((list: DisplayInfo[] | undefined) => {
        if (active && Array.isArray(list)) setDisplays(list)
      })
      .catch(() => {})
    ipc
      .invoke('get-app-version')
      .then((ver: string | undefined) => {
        if (active && typeof ver === 'string') setAppVersion(ver)
      })
      .catch(() => {})
    const handleDisplaysChanged = (_e: unknown, list: DisplayInfo[]): void => {
      if (Array.isArray(list)) setDisplays(list)
    }
    ipc.on('displays-changed', handleDisplaysChanged)
    return () => {
      active = false
      ipc.removeAllListeners('displays-changed')
    }
  }, [])

  useEffect(() => {
    const mode = visualState.performanceMode || 'auto'
    if (mode === 'eco') {
      document.documentElement.dataset.eco = 'true'
      return
    }
    if (mode === 'balanced') {
      delete document.documentElement.dataset.eco
      return
    }
    let active = true
    window.electron?.ipcRenderer
      .invoke('get-system-capabilities')
      .then((caps: { effectivePerformanceMode?: string } | undefined) => {
        if (!active) return
        if (caps?.effectivePerformanceMode === 'eco') {
          document.documentElement.dataset.eco = 'true'
        } else {
          delete document.documentElement.dataset.eco
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [visualState.performanceMode])

  const conflicts = useMemo(() => findShortcutConflicts(shortcuts), [shortcuts])

  const navItems: { id: SettingsTabId; label: string }[] = [
    { id: 'visuals', label: t('settings.visuals', language) },
    { id: 'general', label: t('settings.general', language) },
    { id: 'sizing', label: t('settings.sizing', language) },
    { id: 'positioning', label: t('settings.positioning', language) },
    { id: 'cameraControl', label: t('settings.cameraControl', language) },
    { id: 'recording', label: t('settings.recording', language) }
  ]

  // 3x3 spatial Bento grid mirroring actual screen corners & edges
  const positioningGrid: (null | { key: string; label: string; icon: React.ReactNode })[] = [
    { key: 'topLeft', label: t('settings.topLeft', language), icon: <ArrowUpLeft size={14} /> },
    null,
    { key: 'topRight', label: t('settings.topRight', language), icon: <ArrowUpRight size={14} /> },
    { key: 'leftMiddle', label: t('settings.leftMiddle', language), icon: <ArrowLeft size={14} /> },
    { key: 'center', label: t('settings.center', language), icon: <Target size={14} /> },
    {
      key: 'rightMiddle',
      label: t('settings.rightMiddle', language),
      icon: <ArrowRight size={14} />
    },
    {
      key: 'bottomLeft',
      label: t('settings.bottomLeft', language),
      icon: <ArrowDownLeft size={14} />
    },
    null,
    {
      key: 'bottomRight',
      label: t('settings.bottomRight', language),
      icon: <ArrowDownRight size={14} />
    }
  ]

  const sizingActions = [
    { key: 'sizeSmall', label: t('settings.sizeSmall', language) },
    { key: 'sizeMedium', label: t('settings.sizeMedium', language) },
    { key: 'sizeLarge', label: t('settings.sizeLarge', language) },
    { key: 'sizeSidebar', label: t('settings.sizeSidebar', language) },
    { key: 'sizeFullscreen', label: t('settings.sizeFullscreen', language) }
  ]

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? ''

  return (
    <div className="settings-shell">
      <aside className="settings-sidebar">
        <div className="settings-brand">
          <Clapperboard size={20} className="settings-brand__icon" />
          <h1 className="settings-brand__title">{t('settings.title', language)}</h1>
        </div>

        <nav className="settings-nav" role="tablist" aria-orientation="vertical">
          {navItems.map((item) => {
            const active = activeTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={`settings-nav__item${active ? ' settings-nav__item--active' : ''}`}
                onClick={() => setActiveTab(item.id)}
              >
                {item.label}
              </button>
            )
          })}
        </nav>

        {appVersion && (
          <div className="settings-sidebar__footer">
            <span>{t('settings.version', language)}</span>
            <span>v{appVersion}</span>
          </div>
        )}
      </aside>

      <main className="settings-main">
        <header className="settings-main__header">
          <div>
            <h2 className="settings-main__heading">{activeNavLabel}</h2>
            <p className="settings-main__subtitle">{t('settings.description', language)}</p>
          </div>
        </header>

        <div className="settings-scroll">
          {activeTab === 'visuals' && (
            <AppearanceTab
              language={language}
              visualState={visualState}
              updateVisualState={updateVisualState}
              shortcuts={shortcuts}
              listeningKey={listeningKey}
              setListeningKey={setListeningKey}
              clearShortcut={clearShortcut}
              formatShortcut={formatShortcut}
              conflicts={conflicts}
            />
          )}

          {activeTab === 'general' && (
            <GeneralTab
              language={language}
              setAppLanguage={setAppLanguage}
              visualState={visualState}
              updateVisualState={updateVisualState}
              displays={displays}
            />
          )}

          {activeTab === 'sizing' && (
            <BentoGrid>
              <BentoTile title={t('settings.activeSize', language)} colSpan={12}>
                <SegmentedControl<number>
                  value={visualState.sizeIndex ?? 0}
                  onChange={(idx) => updateVisualState('sizeIndex', idx)}
                  options={[
                    { value: 0, label: t('settings.sizeSmall', language) },
                    { value: 1, label: t('settings.sizeMedium', language) },
                    { value: 2, label: t('settings.sizeLarge', language) },
                    { value: 3, label: t('settings.sizeSidebar', language) },
                    { value: 4, label: t('settings.sizeFullscreen', language) }
                  ]}
                />
              </BentoTile>

              <BentoTile
                title={`${t('settings.sidebarSettings', language)} · ${t('settings.width', language)}`}
                headerRight={
                  <span className="bento-tile__metric">
                    {visualState.sidebarWidthPercentage || 35}%
                  </span>
                }
                colSpan={7}
              >
                <SliderControl
                  label={t('settings.width', language)}
                  valueLabel={`${visualState.sidebarWidthPercentage || 35}%`}
                  min={20}
                  max={50}
                  step={5}
                  value={visualState.sidebarWidthPercentage || 35}
                  hideHeader
                  onChange={(val) => updateVisualState('sidebarWidthPercentage', val)}
                  ticks={[20, 25, 30, 35, 40, 45, 50].map((v) => ({
                    value: v,
                    label: `${v}%`
                  }))}
                />
              </BentoTile>

              <BentoTile title={t('settings.position', language)} colSpan={5}>
                <SegmentedControl
                  value={visualState.sidebarPosition || 'right'}
                  onChange={(pos) => updateVisualState('sidebarPosition', pos)}
                  options={[
                    { value: 'left', label: t('settings.sidebarLeft', language) },
                    { value: 'right', label: t('settings.sidebarRight', language) }
                  ]}
                />
              </BentoTile>

              <BentoTile title={t('settings.shortcuts', language)} colSpan={12}>
                <div className="bento-subgrid-2">
                  {sizingActions.map((action) => (
                    <div key={action.key} className="bento-inline-row">
                      <span className="bento-inline-row__label">{action.label}</span>
                      <ShortcutRecorder
                        actionKey={action.key}
                        shortcut={shortcuts[action.key] || ''}
                        formatted={formatShortcut(shortcuts[action.key] || '')}
                        isListening={listeningKey === action.key}
                        pressKeysLabel={t('settings.pressKeys', language)}
                        unboundLabel={t('settings.unbound', language)}
                        clearLabel={t('settings.shortcut.clear', language)}
                        conflictMessage={
                          conflicts[action.key]
                            ? t('settings.shortcut.conflict', language)
                            : undefined
                        }
                        onStartListen={() => setListeningKey(action.key)}
                        onClear={() => clearShortcut(action.key)}
                      />
                    </div>
                  ))}
                </div>
              </BentoTile>
            </BentoGrid>
          )}

          {activeTab === 'positioning' && (
            <div className="bento-pos-grid">
              {positioningGrid.map((cell, idx) =>
                cell === null ? (
                  <div key={`empty-${idx}`} className="bento-pos-cell bento-pos-cell--empty" />
                ) : (
                  <div key={cell.key} className="bento-pos-cell">
                    <div className="bento-pos-cell__head">
                      {cell.icon}
                      <span>{cell.label}</span>
                    </div>
                    <ShortcutRecorder
                      actionKey={cell.key}
                      shortcut={shortcuts[cell.key] || ''}
                      formatted={formatShortcut(shortcuts[cell.key] || '')}
                      isListening={listeningKey === cell.key}
                      pressKeysLabel={t('settings.pressKeys', language)}
                      unboundLabel={t('settings.unbound', language)}
                      clearLabel={t('settings.shortcut.clear', language)}
                      conflictMessage={
                        conflicts[cell.key] ? t('settings.shortcut.conflict', language) : undefined
                      }
                      onStartListen={() => setListeningKey(cell.key)}
                      onClear={() => clearShortcut(cell.key)}
                    />
                  </div>
                )
              )}
            </div>
          )}

          {activeTab === 'cameraControl' && (
            <BentoGrid>
              <BentoTile
                title={t('tray.mirror', language)}
                icon={<FlipHorizontal size={14} />}
                headerRight={
                  <ToggleSwitch
                    checked={Boolean(visualState.isMirrored)}
                    label={t('tray.mirror', language)}
                    onChange={(next) => updateVisualState('isMirrored', next)}
                  />
                }
                colSpan={6}
              >
                <div className="bento-inline-row">
                  <span className="bento-inline-row__label">{t('settings.mirror', language)}</span>
                  <ShortcutRecorder
                    actionKey="mirror"
                    shortcut={shortcuts.mirror || ''}
                    formatted={formatShortcut(shortcuts.mirror || '')}
                    isListening={listeningKey === 'mirror'}
                    pressKeysLabel={t('settings.pressKeys', language)}
                    unboundLabel={t('settings.unbound', language)}
                    clearLabel={t('settings.shortcut.clear', language)}
                    conflictMessage={
                      conflicts.mirror ? t('settings.shortcut.conflict', language) : undefined
                    }
                    onStartListen={() => setListeningKey('mirror')}
                    onClear={() => clearShortcut('mirror')}
                  />
                </div>
              </BentoTile>

              <BentoTile
                title={t('tray.alwaysOnTop', language)}
                icon={<Pin size={14} />}
                headerRight={
                  <ToggleSwitch
                    checked={visualState.alwaysOnTop ?? true}
                    label={t('tray.alwaysOnTop', language)}
                    onChange={(next) => updateVisualState('alwaysOnTop', next)}
                  />
                }
                colSpan={6}
              >
                <div className="bento-inline-row">
                  <span className="bento-inline-row__label">
                    {t('settings.alwaysOnTop', language)}
                  </span>
                  <ShortcutRecorder
                    actionKey="alwaysOnTop"
                    shortcut={shortcuts.alwaysOnTop || ''}
                    formatted={formatShortcut(shortcuts.alwaysOnTop || '')}
                    isListening={listeningKey === 'alwaysOnTop'}
                    pressKeysLabel={t('settings.pressKeys', language)}
                    unboundLabel={t('settings.unbound', language)}
                    clearLabel={t('settings.shortcut.clear', language)}
                    conflictMessage={
                      conflicts.alwaysOnTop ? t('settings.shortcut.conflict', language) : undefined
                    }
                    onStartListen={() => setListeningKey('alwaysOnTop')}
                    onClear={() => clearShortcut('alwaysOnTop')}
                  />
                </div>
              </BentoTile>

              <BentoTile
                title={t('settings.toggleCamera', language)}
                icon={<PowerOff size={14} />}
                badge={
                  <span className="ui-badge ui-badge--warning">
                    {t('settings.shortcut.global', language)}
                  </span>
                }
                description={t('settings.globalShortcutWarning', language)}
                headerRight={
                  <ShortcutRecorder
                    actionKey="toggleCamera"
                    shortcut={shortcuts.toggleCamera || ''}
                    formatted={formatShortcut(shortcuts.toggleCamera || '')}
                    isListening={listeningKey === 'toggleCamera'}
                    pressKeysLabel={t('settings.pressKeys', language)}
                    unboundLabel={t('settings.unbound', language)}
                    clearLabel={t('settings.shortcut.clear', language)}
                    conflictMessage={
                      conflicts.toggleCamera ? t('settings.shortcut.conflict', language) : undefined
                    }
                    errorMessage={
                      shortcutErrors.toggleCamera
                        ? t('settings.shortcut.failed', language)
                        : undefined
                    }
                    onStartListen={() => setListeningKey('toggleCamera')}
                    onClear={() => clearShortcut('toggleCamera')}
                  />
                }
                colSpan={12}
              />
            </BentoGrid>
          )}

          {activeTab === 'recording' && (
            <RecordingTab
              language={language}
              visualState={visualState}
              updateVisualState={updateVisualState}
              displays={displays}
              shortcuts={shortcuts}
              listeningKey={listeningKey}
              setListeningKey={setListeningKey}
              clearShortcut={clearShortcut}
              formatShortcut={formatShortcut}
              conflicts={conflicts}
              shortcutErrors={shortcutErrors}
            />
          )}
        </div>

        <footer className="settings-main__footer">
          <button
            type="button"
            className="ui-btn ui-btn--danger"
            onClick={() => resetSettings(activeTab)}
          >
            <RotateCcw size={14} />
            {t('settings.reset', language)}
          </button>
        </footer>
      </main>
    </div>
  )
}
