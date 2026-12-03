import React, { useState } from 'react'
import { getGradient, GRADIENTS, type GradientKey } from '../../../../../shared/colors'
import { t } from '../../../../../shared/i18n'
import {
  BentoGrid,
  BentoTile,
  ShortcutRecorder,
  SliderControl,
  ToggleSwitch
} from '../../../components/ui/settings-primitives'
import type { VisualState } from '../hooks/use-shortcuts'

const SHAPE_KEYS = [
  {
    key: 'circle',
    i18nKey: 'settings.shape.circle',
    shortcutKey: 'shapeCircle',
    svg: (
      <svg viewBox="0 0 40 40" width={24} height={24}>
        <circle cx="20" cy="20" r="18" />
      </svg>
    )
  },
  {
    key: 'square',
    i18nKey: 'settings.shape.square',
    shortcutKey: 'shapeSquare',
    svg: (
      <svg viewBox="0 0 40 40" width={24} height={24}>
        <rect x="3" y="3" width="34" height="34" rx="6" />
      </svg>
    )
  },
  {
    key: 'vertical-rect',
    i18nKey: 'settings.shape.portrait',
    shortcutKey: 'shapeVertical',
    svg: (
      <svg viewBox="0 0 40 40" width={24} height={24}>
        <rect x="9" y="2" width="22" height="36" rx="5" />
      </svg>
    )
  },
  {
    key: 'horizontal-rect',
    i18nKey: 'settings.shape.landscape',
    shortcutKey: 'shapeHorizontal',
    svg: (
      <svg viewBox="0 0 40 40" width={24} height={24}>
        <rect x="2" y="11" width="36" height="18" rx="5" />
      </svg>
    )
  }
]

const GRADIENT_ENTRIES = Object.entries(GRADIENTS).filter(([k]) => k !== 'none') as [
  GradientKey,
  string
][]
const PRESET_ANGLES = [0, 45, 90, 135]

function roundingToSlider(rounding: number): number {
  return rounding >= 9999 ? 100 : Math.min(rounding, 99)
}

function sliderToRounding(val: number): number {
  return val >= 100 ? 9999 : val
}

function parseCustomGradient(grad: string): { color1: string; color2: string; angle: number } {
  const match = grad.match(/linear-gradient\((\d+)deg,\s*([^,]+),\s*([^)]+)\)/)
  if (match) {
    return { angle: Number(match[1]), color1: match[2].trim(), color2: match[3].trim() }
  }
  return { angle: 45, color1: '#ff6b6b', color2: '#7c3aed' }
}

export function AppearanceTab({
  language,
  visualState,
  updateVisualState,
  shortcuts,
  listeningKey,
  setListeningKey,
  clearShortcut,
  formatShortcut,
  conflicts
}: {
  language: 'en' | 'pt'
  visualState: VisualState
  updateVisualState: (key: keyof VisualState, value: string | number | boolean) => void
  shortcuts: Record<string, string>
  listeningKey: string | null
  setListeningKey: (key: string | null) => void
  clearShortcut: (key: string) => void
  formatShortcut: (shortcut: string) => string
  conflicts: Record<string, string[]>
}): React.JSX.Element {
  const [showGradientEditor, setShowGradientEditor] = useState(false)
  const [gradColor1, setGradColor1] = useState('#ff6b6b')
  const [gradColor2, setGradColor2] = useState('#7c3aed')
  const [gradAngle, setGradAngle] = useState(45)

  const customGradientValue = `linear-gradient(${gradAngle}deg, ${gradColor1}, ${gradColor2})`
  const isCustom = visualState.borderGradient.startsWith('linear-gradient')
  const isCircle = visualState.shape === 'circle'
  const sliderVal = roundingToSlider(visualState.rounding)
  const hasBorder = visualState.borderGradient !== 'none'

  const applyCustomGradient = (c1: string, c2: string, angle: number): void => {
    updateVisualState('borderGradient', `linear-gradient(${angle}deg, ${c1}, ${c2})`)
  }

  const handleOpenGradientEditor = (): void => {
    if (isCustom) {
      const parsed = parseCustomGradient(visualState.borderGradient)
      setGradColor1(parsed.color1)
      setGradColor2(parsed.color2)
      setGradAngle(parsed.angle)
    } else if (!showGradientEditor) {
      applyCustomGradient(gradColor1, gradColor2, gradAngle)
    }
    setShowGradientEditor((v) => !v)
  }

  const previewDims =
    visualState.shape === 'vertical-rect'
      ? { width: 82, height: 108 }
      : visualState.shape === 'horizontal-rect'
        ? { width: 132, height: 74 }
        : { width: 104, height: 104 }

  const previewRadius = isCircle
    ? '50%'
    : `${Math.min(48, visualState.rounding >= 9999 ? 48 : visualState.rounding)}px`

  const roundingLabel = isCircle
    ? '—'
    : visualState.rounding >= 9999
      ? '∞'
      : `${visualState.rounding}px`

  return (
    <BentoGrid>
      <BentoTile title={t('settings.livePreview', language)} colSpan={5} rowSpan={2}>
        <div className="ui-preview-wrap" aria-label={t('settings.livePreview', language)}>
          <div
            className="ui-preview-cam"
            style={{
              width: `${previewDims.width}px`,
              height: `${previewDims.height}px`,
              borderRadius: previewRadius,
              padding: hasBorder ? `${Math.min(10, visualState.borderWidth)}px` : '0px',
              background: hasBorder ? getGradient(visualState.borderGradient, false) : 'transparent'
            }}
          >
            <div
              className="ui-preview-cam__inner"
              style={{
                borderRadius: isCircle
                  ? '50%'
                  : `${Math.max(0, (visualState.rounding >= 9999 ? 48 : Math.min(48, visualState.rounding)) - (hasBorder ? Math.min(10, visualState.borderWidth) : 0))}px`
              }}
            >
              {t('settings.livePreview', language)}
            </div>
          </div>
        </div>
      </BentoTile>

      <BentoTile title={t('settings.cameraShape', language)} colSpan={7}>
        <div className="ui-shape-grid">
          {SHAPE_KEYS.map((s) => (
            <button
              key={s.key}
              type="button"
              className={`ui-shape-btn${visualState.shape === s.key ? ' ui-shape-btn--active' : ''}`}
              onClick={() => updateVisualState('shape', s.key)}
              title={t(s.i18nKey, language)}
            >
              {s.svg}
              <span className="ui-shape-btn__label">{t(s.i18nKey, language)}</span>
            </button>
          ))}
        </div>
      </BentoTile>

      <BentoTile
        title={t('settings.rounding', language)}
        headerRight={<span className="bento-tile__metric">{roundingLabel}</span>}
        description={isCircle ? t('settings.circleRoundingHint', language) : undefined}
        colSpan={7}
        disabled={isCircle}
      >
        <SliderControl
          label={t('settings.rounding', language)}
          valueLabel={roundingLabel}
          min={0}
          max={100}
          value={sliderVal}
          disabled={isCircle}
          hideHeader
          onChange={(val) => updateVisualState('rounding', sliderToRounding(val))}
          ticks={[
            { value: 0, label: t('settings.rounding.sharp', language) },
            { value: 12, label: t('settings.rounding.subtle', language) },
            { value: 24, label: t('settings.rounding.round', language) },
            { value: 100, label: t('settings.rounding.max', language) }
          ]}
        />
      </BentoTile>

      <BentoTile
        title={`${t('settings.border', language)} · ${t('settings.borderColor', language)}`}
        colSpan={8}
      >
        <div className="gradient-picker">
          <button
            type="button"
            className={`gradient-swatch gradient-swatch--none${!hasBorder ? ' gradient-swatch--active' : ''}`}
            onClick={() => {
              updateVisualState('borderGradient', 'none')
              setShowGradientEditor(false)
            }}
            aria-label={t('settings.gradient.none', language)}
            title={t('settings.gradient.none', language)}
          >
            <span className="gradient-swatch__x">✕</span>
          </button>

          {GRADIENT_ENTRIES.map(([key, grad]) => (
            <button
              key={key}
              type="button"
              className={`gradient-swatch${visualState.borderGradient === key ? ' gradient-swatch--active' : ''}`}
              style={{ background: grad }}
              onClick={() => {
                updateVisualState('borderGradient', key)
                setShowGradientEditor(false)
              }}
              aria-label={t(`settings.border.${key}`, language)}
              title={t(`settings.border.${key}`, language)}
            />
          ))}

          <button
            type="button"
            className={`gradient-swatch gradient-swatch--custom${isCustom ? ' gradient-swatch--active' : ''}`}
            style={isCustom ? { background: visualState.borderGradient } : undefined}
            onClick={handleOpenGradientEditor}
            aria-label={t('settings.gradient.custom', language)}
            title={t('settings.gradient.custom', language)}
          >
            {!isCustom && <span className="gradient-swatch__plus">+</span>}
          </button>
        </div>

        {showGradientEditor && (
          <div className="gradient-editor">
            <div className="gradient-editor__preview" style={{ background: customGradientValue }} />
            <div className="gradient-editor__colors">
              <label className="gradient-editor__color-label">
                <span>{t('settings.gradient.colorA', language)}</span>
                <div className="gradient-editor__color-wrap" style={{ background: gradColor1 }}>
                  <input
                    type="color"
                    value={gradColor1}
                    onChange={(e) => {
                      setGradColor1(e.target.value)
                      applyCustomGradient(e.target.value, gradColor2, gradAngle)
                    }}
                    className="gradient-editor__color-input"
                  />
                </div>
              </label>

              <div className="gradient-editor__arrow">→</div>

              <label className="gradient-editor__color-label">
                <span>{t('settings.gradient.colorB', language)}</span>
                <div className="gradient-editor__color-wrap" style={{ background: gradColor2 }}>
                  <input
                    type="color"
                    value={gradColor2}
                    onChange={(e) => {
                      setGradColor2(e.target.value)
                      applyCustomGradient(gradColor1, e.target.value, gradAngle)
                    }}
                    className="gradient-editor__color-input"
                  />
                </div>
              </label>
            </div>

            <div className="gradient-editor__angle-row">
              <div className="gradient-editor__angle-header">
                <span className="gradient-editor__angle-label">
                  {t('settings.gradient.angle', language)}
                </span>
                <span className="gradient-editor__angle-value">{gradAngle}°</span>
              </div>
              <div className="gradient-editor__angle-presets">
                {PRESET_ANGLES.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`gradient-editor__angle-btn${gradAngle === a ? ' gradient-editor__angle-btn--active' : ''}`}
                    onClick={() => {
                      setGradAngle(a)
                      applyCustomGradient(gradColor1, gradColor2, a)
                    }}
                  >
                    {a}°
                  </button>
                ))}
              </div>
              <input
                type="range"
                aria-label={t('settings.gradient.angle', language)}
                min={0}
                max={360}
                step={1}
                value={gradAngle}
                className="ui-slider"
                onChange={(e) => {
                  const nextAngle = Number(e.target.value)
                  setGradAngle(nextAngle)
                  applyCustomGradient(gradColor1, gradColor2, nextAngle)
                }}
              />
            </div>
          </div>
        )}
      </BentoTile>

      <BentoTile
        title={t('settings.borderWidth', language)}
        headerRight={<span className="bento-tile__metric">{visualState.borderWidth}px</span>}
        colSpan={4}
        disabled={!hasBorder}
      >
        <SliderControl
          label={t('settings.borderWidth', language)}
          valueLabel={`${visualState.borderWidth}px`}
          min={1}
          max={20}
          value={visualState.borderWidth}
          disabled={!hasBorder}
          hideHeader
          onChange={(val) => updateVisualState('borderWidth', val)}
          ticks={[
            { value: 1, label: t('settings.borderWidth.thin', language) },
            { value: 4, label: t('settings.borderWidth.default', language) },
            { value: 20, label: t('settings.borderWidth.thick', language) }
          ]}
        />
        <div className="bento-inline-row" style={{ marginTop: 'auto', paddingTop: '6px' }}>
          <span className="bento-inline-row__label">{t('settings.animation', language)}</span>
          <ToggleSwitch
            checked={visualState.isBorderAnimated}
            disabled={!hasBorder}
            label={t('settings.borderAnimated', language)}
            onChange={(next) => updateVisualState('isBorderAnimated', next)}
          />
        </div>
      </BentoTile>

      <BentoTile title={t('settings.shapeShortcuts', language)} colSpan={12}>
        <div className="bento-subgrid-2">
          {SHAPE_KEYS.map((s) => (
            <div key={s.shortcutKey} className="bento-inline-row">
              <span className="bento-inline-row__label">
                {t(`settings.${s.shortcutKey}`, language)}
              </span>
              <ShortcutRecorder
                actionKey={s.shortcutKey}
                shortcut={shortcuts[s.shortcutKey] || ''}
                formatted={formatShortcut(shortcuts[s.shortcutKey] || '')}
                isListening={listeningKey === s.shortcutKey}
                pressKeysLabel={t('settings.pressKeys', language)}
                unboundLabel={t('settings.unbound', language)}
                clearLabel={t('settings.shortcut.clear', language)}
                conflictMessage={
                  conflicts[s.shortcutKey] ? t('settings.shortcut.conflict', language) : undefined
                }
                onStartListen={() => setListeningKey(s.shortcutKey)}
                onClear={() => clearShortcut(s.shortcutKey)}
              />
            </div>
          ))}
        </div>
      </BentoTile>
    </BentoGrid>
  )
}
