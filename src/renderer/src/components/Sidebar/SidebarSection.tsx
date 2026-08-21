import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

interface SidebarSectionProps {
  title: string
  icon: ReactNode
  action?: ReactNode
  children: ReactNode
  defaultCollapsed?: boolean
  count?: number
}

export default function SidebarSection({
  title,
  icon,
  action,
  children,
  defaultCollapsed = false,
  count
}: SidebarSectionProps) {
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const reduceMotion = useReducedMotion()

  return (
    <div className="mb-0.5">
      {/* Header */}
      <div className="flex items-center justify-between px-2 py-1">
        <button
          className="no-drag flex items-center gap-2 btn-ghost rounded-md px-1.5 py-1"
          onClick={() => setCollapsed(!collapsed)}
          style={{ border: 'none' }}
          aria-expanded={!collapsed}
        >
          <span style={{ color: 'var(--color-text-muted)', opacity: 0.6, display: 'flex' }}>
            {icon}
          </span>
          <span
            style={{
              fontSize: 11,
              fontWeight: 500,
              color: 'var(--color-text-muted)',
              letterSpacing: '0.02em'
            }}
          >
            {title}
          </span>
          {count !== undefined && count > 0 && (
            <span
              style={{
                fontSize: 9,
                fontWeight: 600,
                color: 'var(--color-text-muted)',
                background: 'var(--color-bg-hover)',
                padding: '1px 5px',
                borderRadius: 8,
                lineHeight: '14px',
                minWidth: 16,
                textAlign: 'center'
              }}
            >
              {count}
            </span>
          )}
          <svg
            width="8"
            height="8"
            viewBox="0 0 8 8"
            fill="none"
            style={{
              transform: collapsed ? 'rotate(-90deg)' : 'rotate(0deg)',
              transition: 'transform 200ms cubic-bezier(0.4,0,0.2,1)',
              opacity: 0.4
            }}
          >
            <path
              d="M2 3l2 2 2-2"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        <AnimatePresence initial={false}>
          {action && !collapsed && (
            <motion.div
              className="no-drag"
              initial={reduceMotion ? false : { opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: reduceMotion ? 0 : 0.14 }}
            >
              {action}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Content */}
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            className="px-1.5 overflow-hidden"
            initial={reduceMotion ? false : { height: 0, opacity: 0, y: -4 }}
            animate={{ height: 'auto', opacity: 1, y: 0 }}
            exit={{ height: 0, opacity: 0, y: -4 }}
            transition={{ duration: reduceMotion ? 0 : 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
