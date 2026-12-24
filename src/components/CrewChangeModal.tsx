import { useEffect, useState } from 'react'
import { RefreshCw, X } from 'lucide-react'
import { AP_COSTS, getRoleConfig, SPECIALIST_ROLES } from '@/shared/constants'
import type { SpecialistRoleId } from '@/shared/types'

interface CrewChangeModalProps {
  open: boolean
  currentRole: SpecialistRoleId
  currentAp: number
  takenRoles: Set<SpecialistRoleId>
  blockReason: string | null
  onSelect: (role: SpecialistRoleId) => void
  onClose: () => void
}

function getBonusTags(roleId: SpecialistRoleId): Array<{ label: string; colorClass: string }> {
  const cfg = getRoleConfig(roleId)
  const tags: Array<{ label: string; colorClass: string }> = []
  if (cfg.bonusExtinguishAp > 0) {
    tags.push({
      label: `+${cfg.bonusExtinguishAp} Water`,
      colorClass: 'text-cyan-300',
    })
  }
  if (cfg.bonusMoveAp > 0) {
    tags.push({
      label: `+${cfg.bonusMoveAp} Move`,
      colorClass: 'text-emerald-300',
    })
  }
  if (cfg.bonusCommandAp > 0) {
    tags.push({
      label: `+${cfg.bonusCommandAp} Cmd`,
      colorClass: 'text-violet-300',
    })
  }
  return tags
}

export default function CrewChangeModal({
  open,
  currentRole,
  currentAp,
  takenRoles,
  blockReason,
  onSelect,
  onClose,
}: CrewChangeModalProps) {
  const [hoveredRole, setHoveredRole] = useState<SpecialistRoleId | null>(null)

  useEffect(() => {
    if (!open) {
      setHoveredRole(null)
      return
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [open, onClose])

  if (!open) return null

  const oldCfg = getRoleConfig(currentRole)
  const savedAp = Math.max(0, currentAp - oldCfg.baseAp)
  const getPostSwapAp = (roleId: SpecialistRoleId) => {
    const nextCfg = getRoleConfig(roleId)
    return Math.max(0, savedAp + nextCfg.baseAp - AP_COSTS.swapRole)
  }

  const allRoles = Object.values(SPECIALIST_ROLES)
  const previewRole =
    hoveredRole && hoveredRole !== currentRole && !takenRoles.has(hoveredRole)
      ? hoveredRole
      : null
  const previewCfg = previewRole ? getRoleConfig(previewRole) : null
  const previewAp = previewRole ? getPostSwapAp(previewRole) : null
  const previewBonus = previewRole ? getBonusTags(previewRole) : []

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="crew-change-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1116]/80 p-3 backdrop-blur-sm sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-[760px] flex-col overflow-hidden rounded-xl border border-[#2A323D] bg-[#161B22] shadow-2xl shadow-black/70"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#2A323D] bg-[#0F1319] px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
              <h2
                id="crew-change-title"
                className="font-display text-base font-bold uppercase tracking-wider text-slate-50"
              >
                Crew Change at Fire Engine
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Cost: <span className="font-mono font-semibold text-amber-300 tabular-nums">{AP_COSTS.swapRole} AP</span>
              {' · '}First action of your turn
              {' · '}Current: <span className="text-slate-200">{oldCfg.label}</span>
              {' '}
              <span className="font-mono text-slate-300 tabular-nums">({currentAp} AP)</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close crew change overlay"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-transparent text-slate-300 transition-colors hover:border-[#2A323D] hover:bg-[#1E2530] hover:text-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Non-scrolling 3x3 grid on tablet/desktop */}
        <div className="grid flex-1 grid-cols-2 gap-2.5 overflow-y-auto p-3 sm:grid-cols-3 sm:overflow-visible sm:p-3.5">
          {allRoles.map((cfg) => {
            const isCurrent = cfg.id === currentRole
            const isTaken = !isCurrent && takenRoles.has(cfg.id)
            const cannotAfford = currentAp < AP_COSTS.swapRole
            const isDisabled = isCurrent || isTaken || cannotAfford || Boolean(blockReason)
            const postSwapAp = getPostSwapAp(cfg.id)
            const bonusTags = getBonusTags(cfg.id)

            return (
              <RoleTile
                key={cfg.id}
                role={cfg.id}
                label={cfg.label}
                baseAp={cfg.baseAp}
                cardImage={cfg.cardImage}
                shortLabel={cfg.shortLabel}
                summary={cfg.summary}
                bonusTags={bonusTags}
                isCurrent={isCurrent}
                isTaken={isTaken}
                disabled={isDisabled}
                postSwapAp={postSwapAp}
                onHover={(active) => setHoveredRole(active ? cfg.id : null)}
                onClick={() => onSelect(cfg.id)}
              />
            )
          })}
        </div>

        {/* Footer with live AP preview and explicit Cancel */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-[#2A323D] bg-[#0F1319] px-4 py-2.5">
          <div className="min-w-0 text-xs text-slate-300">
            {previewCfg && previewAp !== null ? (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-semibold text-slate-100">{previewCfg.label}</span>
                <span className="font-mono text-amber-300 tabular-nums">
                  {currentAp} AP → {previewAp} AP remaining
                </span>
                {previewBonus.length > 0 && (
                  <span className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
                    {previewBonus.map((b) => (
                      <span key={b.label} className={b.colorClass}>
                        {b.label}
                      </span>
                    ))}
                  </span>
                )}
              </span>
            ) : (
              <span className="text-slate-400">
                {blockReason ?? 'Hover any open role to preview remaining AP after swapping.'}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 shrink-0 items-center justify-center rounded-md border border-[#2A323D] bg-[#161B22] px-3.5 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E2530] hover:text-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}

interface RoleTileProps {
  role: SpecialistRoleId
  label: string
  baseAp: number
  cardImage: string
  shortLabel: string
  summary: string
  bonusTags: Array<{ label: string; colorClass: string }>
  isCurrent: boolean
  isTaken: boolean
  disabled: boolean
  postSwapAp: number
  onHover: (active: boolean) => void
  onClick: () => void
}

function RoleTile({
  label,
  baseAp,
  cardImage,
  shortLabel,
  summary,
  bonusTags,
  isCurrent,
  isTaken,
  disabled,
  postSwapAp,
  onHover,
  onClick,
}: RoleTileProps) {
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [cardImage])

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      onMouseEnter={() => {
        if (!disabled) onHover(true)
      }}
      onMouseLeave={() => onHover(false)}
      onFocus={() => {
        if (!disabled) onHover(true)
      }}
      onBlur={() => onHover(false)}
      className={`group relative h-[clamp(112px,19.5vh,166px)] w-full overflow-hidden rounded-lg border bg-[#0F1319] text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
        isCurrent
          ? 'border-[#F59E0B] ring-1 ring-[#F59E0B]/50 cursor-default'
          : isTaken
            ? 'border-[#2A323D]/80 opacity-50 cursor-not-allowed'
            : disabled
              ? 'border-[#2A323D]/80 opacity-55 cursor-not-allowed'
              : 'border-[#2A323D] hover:border-[#F59E0B] hover:shadow-lg hover:shadow-black/50 hover:ring-1 hover:ring-[#F59E0B]/40'
      }`}
    >
      {imgFailed ? (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-slate-800 to-[#0E1116] font-display text-2xl font-bold text-amber-300/80">
          {shortLabel.slice(0, 2).toUpperCase()}
        </div>
      ) : (
        <img
          src={cardImage}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className={`h-full w-full object-cover object-[center_20%] transition-transform duration-200 ${
            disabled ? 'grayscale-[45%]' : 'group-hover:scale-[1.04]'
          }`}
        />
      )}

      {/* Top scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/85 via-black/45 to-transparent"
      />
      <div className="pointer-events-none absolute inset-x-2 top-1.5 flex items-center justify-between gap-1.5">
        <span className="font-mono text-[11px] font-bold text-slate-100 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] tabular-nums">
          {baseAp} AP
        </span>
        {isCurrent ? (
          <span className="rounded bg-[#F59E0B] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-950 shadow-sm">
            Current
          </span>
        ) : isTaken ? (
          <span className="rounded border border-slate-600/80 bg-[#0E1116]/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">
            In use
          </span>
        ) : (
          <span className="rounded border border-amber-400/50 bg-[#0E1116]/90 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-300 tabular-nums shadow-sm">
            → {postSwapAp} AP
          </span>
        )}
      </div>

      {/* Bottom contrast scrim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-black/95 via-black/75 to-transparent"
      />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-2">
        <div className="truncate font-display text-xs font-bold tracking-wide text-slate-50 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)] sm:text-[13px]">
          {label}
        </div>
        {bonusTags.length > 0 && (
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[10px] font-semibold tabular-nums">
            {bonusTags.map((b) => (
              <span key={b.label} className={b.colorClass}>
                {b.label}
              </span>
            ))}
          </div>
        )}
        <p className="mt-0.5 line-clamp-2 text-[10px] leading-tight text-slate-200/95">
          {summary}
        </p>
      </div>
    </button>
  )
}
