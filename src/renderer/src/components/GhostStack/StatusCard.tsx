/** GhostStack Status Card */
interface StatusCardProps {
  id: string
  title: string
  children: React.ReactNode
  accent?: string
}

export default function StatusCard({ id, title, children, accent }: StatusCardProps) {
  return (
    <div
      id={id}
      className="settings-card"
      style={{
        ...(accent ? { borderLeft: `3px solid ${accent}` } : {})
      }}
    >
      <h3 className="settings-card-title">{title}</h3>
      {children}
    </div>
  )
}
