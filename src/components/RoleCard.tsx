import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { getRoleConfig } from '@/shared/constants'
import type { SpecialistRoleId } from '@/shared/types'

interface RoleCardProps {
  role: SpecialistRoleId
  selected?: boolean
  disabled?: boolean
  badgeText?: string
  compact?: boolean
  onClick?: () => void
  className?: string
}

export default function RoleCard({
  role,
  selected = false,
  disabled = false,
  badgeText,
  compact = false,
  onClick,
  className = '',
}: RoleCardProps) {
  const cfg = getRoleConfig(role)
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [cfg.cardImage])

  const bonusLabel = [
    cfg.bonusMoveAp > 0 ? `+${cfg.bonusMoveAp} Move` : null,
    cfg.bonusExtinguishAp > 0 ? `+${cfg.bonusExtinguishAp} Water` : null,
    cfg.bonusCommandAp > 0 ? `+${cfg.bonusCommandAp} Cmd` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  const cardInner = (
    <div
      className={`group relative overflow-hidden rounded-lg border bg-slate-950 text-left transition-all duration-150 ${
        selected
          ? 'border-amber-400 shadow-lg shadow-amber-500/20 ring-1 ring-amber-400/60'
          : disabled
            ? 'border-slate-800/70 opacity-50'
            : 'border-slate-700/80 hover:border-amber-300/80 hover:shadow-lg hover:shadow-black/40'
      } ${compact ? 'aspect-[3/4]' : 'aspect-[624/848]'} ${className}`}
    >
      {imgFailed ? (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-slate-800 to-slate-950 font-display text-3xl font-bold text-amber-300/80">
          {cfg.shortLabel.slice(0, 2).toUpperCase()}
        </div>
      ) : (
        <img
          src={cfg.cardImage}
          alt={cfg.label}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover object-top transition-transform duration-200 ${
            disabled ? 'grayscale-[40%]' : 'group-hover:scale-[1.03]'
          }`}
        />
      )}

      {/* Subtle top scrim for AP emblem */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/80 via-black/35 to-transparent"
      />
      <div className="pointer-events-none absolute top-2 left-2.5 right-2.5 flex items-baseline justify-between gap-1">
        <span className="font-mono text-sm font-bold text-slate-50 drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] tabular-nums">
          {cfg.baseAp} AP
        </span>
        {badgeText && (
          <span className="text-[10px] font-semibold text-amber-200 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]">
            {badgeText}
          </span>
        )}
      </div>

      {/* Measured bottom contrast scrim for live HTML typography */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] bg-gradient-to-t from-black/95 via-black/72 to-transparent"
      />
      <div className={`pointer-events-none absolute inset-x-0 bottom-0 ${compact ? 'p-2' : 'p-3'}`}>
        <div
          className={`font-display font-bold tracking-wide text-slate-50 leading-tight drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${
            compact ? 'text-[13px] truncate' : 'text-lg'
          }`}
        >
          {cfg.label}
        </div>
        {bonusLabel && (
          <div className={`mt-0.5 font-mono font-semibold text-amber-300 tabular-nums ${compact ? 'text-[9px]' : 'text-[11px]'}`}>
            {bonusLabel}
          </div>
        )}
        <p className={`mt-0.5 text-slate-200/95 leading-snug ${compact ? 'text-[9px] line-clamp-2' : 'text-xs'}`}>
          {cfg.summary}
        </p>
      </div>
    </div>
  )

  if (!onClick) return cardInner

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-pressed={selected}
      className="block w-full rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 disabled:cursor-not-allowed"
    >
      {cardInner}
    </button>
  )
}

interface RoleCardModalProps {
  role: SpecialistRoleId | null
  onClose: () => void
}

export function RoleCardModal({ role, onClose }: RoleCardModalProps) {
  useEffect(() => {
    if (!role) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [role, onClose])

  if (!role) return null
  const cfg = getRoleConfig(role)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${cfg.label} role card`}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex w-full max-w-sm flex-col gap-3 rounded-xl border border-slate-700/90 bg-slate-900 p-3 shadow-2xl"
      >
        <div className="flex items-center justify-between px-1">
          <span className="text-xs font-medium text-slate-400">Specialist Role Card</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close role card"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <RoleCard role={role} />
        <p className="px-1 text-center text-xs text-slate-400">
          May swap to another open specialist inside the Fire Engine bay (2 AP).
        </p>
      </div>
    </div>
  )
}
