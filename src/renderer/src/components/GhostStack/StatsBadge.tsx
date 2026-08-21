interface StatsBadgeProps {
  label: string
  value: string | number
  color?: string
}

export default function StatsBadge({
  label,
  value,
  color = 'var(--color-accent, #6366f1)'
}: StatsBadgeProps) {
  return (
    <div className="settings-stat" style={{ '--stat-color': color } as React.CSSProperties}>
      <span>{value}</span>
      <small>{label}</small>
    </div>
  )
}
