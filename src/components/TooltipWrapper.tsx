import type { ReactNode } from 'react'

interface TooltipWrapperProps {
  id: string
  tooltip?: string | null
  active?: boolean
  tone?: 'amber' | 'danger'
  title?: string
  className?: string
  children: ReactNode
}

export default function TooltipWrapper({
  id,
  tooltip,
  active = false,
  tone = 'amber',
  title,
  className = '',
  children,
}: TooltipWrapperProps) {
  const showTooltip = Boolean(active && tooltip)
  const borderClass = tone === 'danger' ? 'border-[#DC2626]/60' : 'border-amber-400/55'

  return (
    <span
      tabIndex={showTooltip ? 0 : undefined}
      aria-describedby={showTooltip ? id : undefined}
      title={tooltip ?? title}
      className={`group relative inline-flex rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
        showTooltip ? 'cursor-not-allowed' : ''
      } ${className}`}
    >
      {children}
      {showTooltip && (
        <span
          id={id}
          role="tooltip"
          className={`pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[260px] -translate-x-1/2 translate-y-1 rounded-md border bg-[#0F1319] px-2.5 py-1.5 text-center text-[11px] font-medium leading-snug text-slate-100 opacity-0 shadow-xl shadow-black/70 transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 ${borderClass}`}
        >
          {tooltip}
          <span
            aria-hidden="true"
            className={`absolute top-full left-1/2 -mt-px h-2 w-2 -translate-x-1/2 rotate-45 border-r border-b bg-[#0F1319] ${borderClass}`}
          />
        </span>
      )}
    </span>
  )
}
