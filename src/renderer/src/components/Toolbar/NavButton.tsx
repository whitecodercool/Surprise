import { type ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'

interface NavButtonProps {
  onClick: () => void
  disabled?: boolean
  title?: string
  children: ReactNode
  className?: string
}

export default function NavButton({
  onClick,
  disabled = false,
  title,
  children,
  className = ''
}: NavButtonProps) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.button
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={title?.replace(/\s*\(.+\)$/, '')}
      className={`nav-btn ${className}`}
      whileHover={disabled || reduceMotion ? undefined : { y: -1, scale: 1.04 }}
      whileTap={disabled || reduceMotion ? undefined : { scale: 0.9 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
    >
      {children}
    </motion.button>
  )
}
