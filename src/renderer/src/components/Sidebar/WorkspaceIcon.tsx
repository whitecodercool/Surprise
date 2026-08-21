export default function WorkspaceIcon({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <div className="no-drag flex items-center gap-3 cursor-default select-none">
      <div
        style={{
          width: collapsed ? 32 : 30,
          height: collapsed ? 32 : 30,
          borderRadius: 9,
          background: 'linear-gradient(145deg, #171c31 0%, #0b0e19 100%)',
          border: '1px solid color-mix(in srgb, var(--color-accent) 28%, transparent)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          boxShadow:
            '0 2px 8px rgba(0,0,0,0.3), 0 0 16px color-mix(in srgb, var(--color-accent) 16%, transparent), inset 0 1px 0 rgba(255,255,255,0.06)'
        }}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
          <path
            d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"
            stroke="var(--color-accent)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="3.2" fill="var(--color-accent)" />
        </svg>
      </div>
      {!collapsed && (
        <div className="flex flex-col">
          <span
            style={{
              fontSize: 13,
              fontWeight: 600,
              color: 'var(--color-accent)',
              letterSpacing: '0.01em',
              lineHeight: 1.2
            }}
          >
            Ghost
          </span>
          <span
            style={{
              fontSize: 10,
              fontWeight: 400,
              color: 'var(--color-text-muted)',
              letterSpacing: '0.02em',
              lineHeight: 1.2
            }}
          >
            Personal
          </span>
        </div>
      )}
    </div>
  )
}
