import {
  AlertTriangle,
  Cloud,
  Flame,
  HelpCircle,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  UserMinus,
  X,
  Zap,
} from 'lucide-react'
import {
  summarizeFirePhase,
  type FirePhaseChipKind,
  type FirePhaseEventChip,
} from '@/shared/resolution'
import type { ResolutionSequence } from '@/shared/types'

function getChipVisual(kind: FirePhaseChipKind): {
  baseClass: string
  activeClass: string
  icon: typeof Flame
} {
  switch (kind) {
    case 'explosion':
    case 'elevator_destroyed':
      return {
        baseClass: 'border-red-400/55 bg-red-500/15 text-red-200 hover:bg-red-500/25',
        activeClass: 'border-red-300 bg-red-500/35 text-red-50 ring-1 ring-red-300/70',
        icon: Zap,
      }
    case 'hazmat_blast':
      return {
        baseClass: 'border-amber-400/65 bg-red-500/18 text-amber-100 hover:bg-amber-500/25',
        activeClass: 'border-amber-300 bg-amber-500/35 text-amber-50 ring-1 ring-amber-300/75',
        icon: ShieldAlert,
      }
    case 'knockdown':
    case 'victim_lost':
      return {
        baseClass: 'border-rose-400/55 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25',
        activeClass: 'border-rose-300 bg-rose-500/35 text-rose-50 ring-1 ring-rose-300/70',
        icon: UserMinus,
      }
    case 'flashover':
    case 'ignite':
      return {
        baseClass: 'border-orange-400/55 bg-orange-500/15 text-orange-200 hover:bg-orange-500/25',
        activeClass: 'border-orange-300 bg-orange-500/35 text-orange-50 ring-1 ring-orange-300/70',
        icon: Flame,
      }
    case 'flare_up':
    case 'hotspot_placed':
      return {
        baseClass: 'border-yellow-400/55 bg-yellow-500/15 text-yellow-100 hover:bg-yellow-500/25',
        activeClass: 'border-yellow-300 bg-yellow-500/35 text-yellow-50 ring-1 ring-yellow-300/70',
        icon: Sparkles,
      }
    case 'false_alarm':
      return {
        baseClass: 'border-amber-400/50 bg-amber-500/12 text-amber-200 hover:bg-amber-500/22',
        activeClass: 'border-amber-300 bg-amber-500/30 text-amber-50 ring-1 ring-amber-300/70',
        icon: AlertTriangle,
      }
    case 'smoke':
      return {
        baseClass: 'border-slate-500/60 bg-slate-700/45 text-slate-200 hover:bg-slate-700/65',
        activeClass: 'border-slate-300 bg-slate-600/75 text-slate-50 ring-1 ring-slate-300/60',
        icon: Cloud,
      }
    case 'poi':
    default:
      return {
        baseClass: 'border-cyan-400/55 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25',
        activeClass: 'border-cyan-300 bg-cyan-500/30 text-cyan-50 ring-1 ring-cyan-300/70',
        icon: HelpCircle,
      }
  }
}

interface FirePhaseChipBadgeProps {
  chip: FirePhaseEventChip
  active?: boolean
  interactive?: boolean
  onHoverCells?: (cells: number[] | null) => void
}

export function FirePhaseChipBadge({
  chip,
  active = false,
  interactive = false,
  onHoverCells,
}: FirePhaseChipBadgeProps) {
  const { baseClass, activeClass, icon: Icon } = getChipVisual(chip.kind)
  const text = chip.count === 1 ? chip.label : chip.pluralLabel
  const classes = `inline-flex shrink-0 items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide whitespace-nowrap transition-colors ${
    active ? activeClass : baseClass
  }`

  if (interactive && chip.cells.length > 0 && onHoverCells) {
    return (
      <button
        type="button"
        onMouseEnter={() => onHoverCells(chip.cells)}
        onMouseLeave={() => onHoverCells(null)}
        onFocus={() => onHoverCells(chip.cells)}
        onBlur={() => onHoverCells(null)}
        title={`Highlight ${chip.cells.length} affected space${chip.cells.length === 1 ? '' : 's'} on the board`}
        className={`${classes} focus-visible:outline-2 focus-visible:outline-amber-300`}
      >
        <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
        <span className="font-mono tabular-nums">{chip.count}</span>
        <span>{text}</span>
      </button>
    )
  }

  return (
    <span className={classes}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span className="font-mono tabular-nums">{chip.count}</span>
      <span>{text}</span>
    </span>
  )
}

interface FirePhaseRecapBannerProps {
  sequence: ResolutionSequence
  actorName?: string | null
  compact?: boolean
  onReplay: () => void
  onDismiss: () => void
  onHoverCells: (cells: number[] | null) => void
}

export default function FirePhaseRecapBanner({
  sequence,
  actorName = null,
  compact = false,
  onReplay,
  onDismiss,
  onHoverCells,
}: FirePhaseRecapBannerProps) {
  const summary = summarizeFirePhase(sequence)

  if (compact) {
    return (
      <div
        role="region"
        aria-label="Last fire phase summary"
        className={`flex max-w-full flex-wrap items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] ${
          summary.hasExplosion
            ? 'border-red-500/45 bg-red-950/35'
            : 'border-[#2A323D] bg-[#0F1319]/90'
        }`}
      >
        <span
          title={actorName ? `After ${actorName}: ${summary.headline}` : summary.headline}
          className={`inline-flex shrink-0 items-center gap-1 font-display text-[11px] font-bold uppercase tracking-wider whitespace-nowrap ${
            summary.hasExplosion ? 'text-red-200' : 'text-amber-300'
          }`}
        >
          {summary.hasExplosion ? (
            <Zap className="h-3 w-3 shrink-0" aria-hidden="true" />
          ) : (
            <Flame className="h-3 w-3 shrink-0" aria-hidden="true" />
          )}
          <span className="tabular-nums">Last Fire · T{summary.turnNumber}</span>
        </span>

        {summary.chips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1">
            {summary.chips.map((chip) => (
              <FirePhaseChipBadge
                key={chip.kind}
                chip={chip}
                interactive
                onHoverCells={onHoverCells}
              />
            ))}
          </div>
        ) : (
          <span className="truncate text-[10px] text-slate-400">{summary.headline}</span>
        )}

        <div className="flex shrink-0 items-center gap-1 pl-0.5">
          <button
            type="button"
            onClick={() => {
              onHoverCells(null)
              onReplay()
            }}
            title="Replay last Fire Phase"
            className="inline-flex h-5 items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 text-[10px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
          >
            <RotateCcw className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            Replay
          </button>
          <button
            type="button"
            onClick={() => {
              onHoverCells(null)
              onDismiss()
            }}
            title="Dismiss recap"
            aria-label="Dismiss last fire phase recap"
            className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#2A323D] text-slate-400 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      role="region"
      aria-label="Last fire phase summary"
      className={`flex flex-col gap-2 rounded-lg border px-3 py-2.5 shadow-md ${
        summary.hasExplosion
          ? 'border-red-500/50 bg-slate-900/92'
          : 'border-slate-700/85 bg-slate-900/88'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-2 py-0.5 font-display text-xs font-bold uppercase tracking-wider whitespace-nowrap ${
              summary.hasExplosion
                ? 'border-red-400/70 bg-red-500/20 text-red-100'
                : 'border-amber-400/55 bg-amber-500/15 text-amber-200'
            }`}
          >
            {summary.hasExplosion ? (
              <Zap className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            Last Fire Phase
            <span className="font-mono text-[11px] tabular-nums">
              · Turn {summary.turnNumber}
            </span>
          </span>
          <p className="text-xs font-medium text-slate-200">
            {actorName ? `After ${actorName}: ` : ''}
            {summary.headline}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              onHoverCells(null)
              onReplay()
            }}
            className="inline-flex items-center gap-1.5 rounded border border-amber-400/60 bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
            Replay Last Turn
          </button>
          <button
            type="button"
            onClick={() => {
              onHoverCells(null)
              onDismiss()
            }}
            aria-label="Dismiss last fire phase recap"
            className="rounded border border-slate-700 p-1 text-slate-400 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {summary.chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {summary.chips.map((chip) => (
            <FirePhaseChipBadge
              key={chip.kind}
              chip={chip}
              interactive
              onHoverCells={onHoverCells}
            />
          ))}
          <span className="pl-1 text-[10px] text-slate-400">
            Hover a tag to highlight spaces
          </span>
        </div>
      )}
    </div>
  )
}
