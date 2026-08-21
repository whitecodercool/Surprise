/** GhostStack Toggle Row — reusable settings toggle */
import { useCallback } from 'react'

interface ToggleRowProps {
  id: string
  label: string
  description?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}

export default function ToggleRow({
  id,
  label,
  description,
  checked,
  onChange,
  disabled
}: ToggleRowProps) {
  const toggle = useCallback(() => {
    if (!disabled) onChange(!checked)
  }, [checked, disabled, onChange])

  return (
    <div id={id} className="settings-toggle-row" style={{ opacity: disabled ? 0.5 : 1 }}>
      <div className="settings-toggle-copy">
        <span>{label}</span>
        {description && <small>{description}</small>}
      </div>
      <button
        onClick={toggle}
        disabled={disabled}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`settings-switch ${checked ? 'active' : ''}`}
        style={{ cursor: disabled ? 'not-allowed' : 'pointer' }}
      >
        <span />
      </button>
    </div>
  )
}
