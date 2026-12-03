import React from 'react'
import { Keyboard, TriangleAlert } from 'lucide-react'

export function BentoGrid({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <div className="bento-grid">{children}</div>
}

export function BentoTile({
  title,
  description,
  icon,
  badge,
  headerRight,
  colSpan = 12,
  rowSpan = 1,
  disabled = false,
  children
}: {
  title?: React.ReactNode
  description?: React.ReactNode
  icon?: React.ReactNode
  badge?: React.ReactNode
  headerRight?: React.ReactNode
  colSpan?: 4 | 5 | 6 | 7 | 8 | 12
  rowSpan?: 1 | 2
  disabled?: boolean
  children?: React.ReactNode
}): React.JSX.Element {
  const classes = [
    'bento-tile',
    `bento-col-${colSpan}`,
    rowSpan === 2 ? 'bento-row-2' : '',
    disabled ? 'bento-tile--disabled' : ''
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <section className={classes}>
      {(title || headerRight) && (
        <div className="bento-tile__header">
          {title && (
            <h3 className="bento-tile__title">
              {icon}
              <span>{title}</span>
              {badge}
            </h3>
          )}
          {headerRight}
        </div>
      )}
      {description && <p className="bento-tile__desc">{description}</p>}
      {children && <div className="bento-tile__body">{children}</div>}
    </section>
  )
}

export function ToggleSwitch({
  checked,
  disabled = false,
  label,
  onChange
}: {
  checked: boolean
  disabled?: boolean
  label: string
  onChange: (next: boolean) => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      className={`ui-switch${checked ? ' ui-switch--on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="ui-switch__thumb" />
    </button>
  )
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  disabled = false
}: {
  options: { value: T; label: string; badge?: string }[]
  value: T
  onChange: (next: T) => void
  disabled?: boolean
}): React.JSX.Element {
  return (
    <div className="ui-segmented" role="radiogroup">
      {options.map((opt) => {
        const active = value === opt.value
        return (
          <button
            key={String(opt.value)}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            className={`ui-segmented__btn${active ? ' ui-segmented__btn--active' : ''}`}
            onClick={() => onChange(opt.value)}
          >
            <span>{opt.label}</span>
            {opt.badge && <span className="ui-badge ui-badge--neutral">{opt.badge}</span>}
          </button>
        )
      })}
    </div>
  )
}

export function SliderControl({
  label,
  valueLabel,
  min,
  max,
  step = 1,
  value,
  disabled = false,
  ticks,
  hideHeader = false,
  onChange
}: {
  label: string
  valueLabel: string
  min: number
  max: number
  step?: number
  value: number
  disabled?: boolean
  ticks?: { value: number; label: string }[]
  hideHeader?: boolean
  onChange: (next: number) => void
}): React.JSX.Element {
  return (
    <div className="ui-slider-wrap">
      {!hideHeader && (
        <div className="ui-row__header">
          <span className="ui-row__label">{label}</span>
          <span className="ui-value-badge">{valueLabel}</span>
        </div>
      )}
      <input
        type="range"
        aria-label={label}
        aria-valuetext={valueLabel}
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        className="ui-slider"
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {ticks && ticks.length > 0 && (
        <div className="ui-slider__ticks">
          {ticks.map((tick) => (
            <button
              key={tick.value}
              type="button"
              disabled={disabled}
              className={`ui-slider__tick${!disabled && value === tick.value ? ' ui-slider__tick--active' : ''}`}
              onClick={() => onChange(tick.value)}
            >
              {tick.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export function ShortcutRecorder({
  actionKey,
  shortcut,
  formatted,
  isListening,
  pressKeysLabel,
  unboundLabel,
  clearLabel,
  conflictMessage,
  errorMessage,
  onStartListen,
  onClear
}: {
  actionKey: string
  shortcut: string
  formatted: string
  isListening: boolean
  pressKeysLabel: string
  unboundLabel: string
  clearLabel: string
  conflictMessage?: string
  errorMessage?: string
  onStartListen: () => void
  onClear: () => void
}): React.JSX.Element {
  const isUnbound = !shortcut || formatted === 'Unbound'
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>
      <div className="ui-shortcut" data-shortcut-recorder={actionKey}>
        <div
          role="button"
          tabIndex={0}
          className={`settings-shortcut ui-shortcut__btn${isListening ? ' listening ui-shortcut__btn--listening' : ''}${isUnbound && !isListening ? ' ui-shortcut__btn--unbound' : ''}`}
          onClick={onStartListen}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              onStartListen()
            }
          }}
        >
          <span>{isListening ? pressKeysLabel : isUnbound ? unboundLabel : formatted}</span>
          <Keyboard size={13} className="shortcut-icon" />
        </div>
        {!isUnbound && !isListening && (
          <button
            type="button"
            className="ui-shortcut__clear"
            title={clearLabel}
            aria-label={clearLabel}
            onClick={onClear}
          >
            ✕
          </button>
        )}
      </div>
      {conflictMessage && (
        <span className="ui-inline-alert">
          <TriangleAlert size={12} />
          {conflictMessage}
        </span>
      )}
      {errorMessage && (
        <span className="ui-inline-alert ui-inline-alert--danger">
          <TriangleAlert size={12} />
          {errorMessage}
        </span>
      )}
    </div>
  )
}

export function AudioLevelMeter({
  level,
  disabled = false
}: {
  level: number
  disabled?: boolean
}): React.JSX.Element {
  const clamped = disabled ? 0 : Math.max(0, Math.min(100, level))
  const color = clamped > 85 ? '#ff453a' : clamped > 60 ? '#ffd60a' : '#30d158'
  return (
    <div
      className="ui-meter"
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={clamped}
    >
      <div
        className="ui-meter__bar"
        style={{
          transform: `scaleX(${clamped / 100})`,
          backgroundColor: color
        }}
      />
    </div>
  )
}
