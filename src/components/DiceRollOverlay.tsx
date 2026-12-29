import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Cloud, Flame, ShieldAlert, Sparkles, Timer, TimerOff, X, Zap } from 'lucide-react'
import { BOARD_COLS, isTwoStoryMap, toFloorRowCol } from '@/shared/constants'
import { getFloorBoardCode, isInsideBuilding } from '@/shared/engine'
import type { MapId, ResolutionStep } from '@/shared/types'

export type DiceRollTone = 'danger' | 'fire' | 'warning' | 'smoke'

export interface DiceRollInfo {
  key: string
  cell: number
  rowDie: number
  colDie: number
  floorLabel?: string
  side: 'left' | 'right'
  headerLabel: string
  outcome: string
  tone: DiceRollTone
}

const TUMBLE_MS = 750
const TICK_MS = 65
const AUTO_DISMISS_MS = 3000

const ELIGIBLE_PHASES = new Set([
  'setup_explosion',
  'explosion',
  'hazmat_blast',
  'smoke',
  'ignite',
  'flare_up',
  'fire_roll',
])

export function extractDiceRollInfo(
  step: ResolutionStep | null,
  sequenceId: string | null,
  mapId: MapId = 'classic',
): DiceRollInfo | null {
  if (!step || !ELIGIBLE_PHASES.has(step.phase)) return null
  const cell = step.focusCells[0]
  if (cell === undefined || !isInsideBuilding(cell, mapId)) return null

  let rowDie: number
  let colDie: number
  let floorLabel: string | undefined
  let side: 'left' | 'right'

  if (isTwoStoryMap(mapId)) {
    const { floor, row, col } = toFloorRowCol(mapId, cell)
    floorLabel = getFloorBoardCode(mapId, floor)
    rowDie = floor === 1 ? row + 4 : row
    colDie = col
    if (rowDie < 1 || rowDie > 8 || colDie < 1 || colDie > 6) return null
    side = colDie <= 3 ? 'right' : 'left'
  } else {
    rowDie = Math.floor(cell / BOARD_COLS)
    colDie = cell % BOARD_COLS
    // Double-check die range matches the 6x8 interior grid (Red d6 ROW 1-6, Black d8 COL 1-8)
    if (rowDie < 1 || rowDie > 6 || colDie < 1 || colDie > 8) return null
    side = colDie <= 4 ? 'right' : 'left'
  }

  const headerLabel = step.phase === 'setup_explosion' ? 'Setup Blast Roll' : 'Advance Fire Roll'

  let outcome = 'FIRE ROLL'
  let tone: DiceRollTone = 'warning'

  switch (step.phase) {
    case 'setup_explosion':
    case 'explosion':
      outcome = 'EXPLOSION!'
      tone = 'danger'
      break
    case 'hazmat_blast':
      outcome = 'HAZMAT BLAST!'
      tone = 'danger'
      break
    case 'flare_up':
      outcome = 'FLARE-UP!'
      tone = 'warning'
      break
    case 'ignite':
      outcome = step.title.toLowerCase().includes('hotter') ? 'HOTTER SPOT!' : 'FIRE'
      tone = 'fire'
      break
    case 'smoke':
      outcome = 'SMOKE'
      tone = 'smoke'
      break
    default:
      outcome = 'FIRE ROLL'
      tone = 'warning'
  }

  return {
    key: `${sequenceId ?? 'live'}:${step.id}`,
    cell,
    rowDie,
    colDie,
    floorLabel,
    side,
    headerLabel,
    outcome,
    tone,
  }
}

function getToneVisuals(tone: DiceRollTone) {
  switch (tone) {
    case 'danger':
      return {
        border: 'border-red-500/80',
        glow: 'shadow-[0_0_32px_rgba(220,38,38,0.42),0_18px_40px_rgba(0,0,0,0.82)]',
        badge: 'border-red-400/75 bg-red-600/25 text-red-100',
        headerText: 'text-red-300',
        countdown: 'bg-red-500',
        Icon: Zap,
      }
    case 'fire':
      return {
        border: 'border-orange-400/80',
        glow: 'shadow-[0_0_28px_rgba(249,115,22,0.34),0_18px_40px_rgba(0,0,0,0.82)]',
        badge: 'border-orange-400/75 bg-orange-500/22 text-orange-100',
        headerText: 'text-orange-300',
        countdown: 'bg-orange-400',
        Icon: Flame,
      }
    case 'smoke':
      return {
        border: 'border-amber-400/60',
        glow: 'shadow-[0_0_24px_rgba(245,158,11,0.22),0_18px_40px_rgba(0,0,0,0.82)]',
        badge: 'border-slate-400/65 bg-slate-700/70 text-slate-100',
        headerText: 'text-amber-300',
        countdown: 'bg-amber-400',
        Icon: Cloud,
      }
    case 'warning':
    default:
      return {
        border: 'border-amber-400/80',
        glow: 'shadow-[0_0_28px_rgba(245,158,11,0.32),0_18px_40px_rgba(0,0,0,0.82)]',
        badge: 'border-amber-400/75 bg-amber-500/22 text-amber-100',
        headerText: 'text-amber-300',
        countdown: 'bg-amber-400',
        Icon: AlertTriangle,
      }
  }
}

interface DiceRollOverlayProps {
  info: DiceRollInfo
  autoDismiss: boolean
  onToggleAutoDismiss: () => void
  onDismiss: () => void
}

export default function DiceRollOverlay({
  info,
  autoDismiss,
  onToggleAutoDismiss,
  onDismiss,
}: DiceRollOverlayProps) {
  const [phase, setPhase] = useState<'tumbling' | 'settled'>('tumbling')
  const [displayRow, setDisplayRow] = useState<number>(info.rowDie)
  const [displayCol, setDisplayCol] = useState<number>(info.colDie)
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  const rowMax = info.floorLabel ? 8 : 6
  const colMax = info.floorLabel ? 6 : 8

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    if (prefersReduced) {
      setDisplayRow(info.rowDie)
      setDisplayCol(info.colDie)
      setPhase('settled')
      return
    }

    setPhase('tumbling')
    setDisplayRow(1 + ((info.rowDie + 2) % rowMax))
    setDisplayCol(1 + ((info.colDie + 3) % colMax))

    const tickTimer = window.setInterval(() => {
      setDisplayRow(1 + Math.floor(Math.random() * rowMax))
      setDisplayCol(1 + Math.floor(Math.random() * colMax))
    }, TICK_MS)

    const settleTimer = window.setTimeout(() => {
      window.clearInterval(tickTimer)
      setDisplayRow(info.rowDie)
      setDisplayCol(info.colDie)
      setPhase('settled')
    }, TUMBLE_MS)

    return () => {
      window.clearInterval(tickTimer)
      window.clearTimeout(settleTimer)
    }
  }, [info.key, info.rowDie, info.colDie, rowMax, colMax])

  useEffect(() => {
    if (!autoDismiss || phase !== 'settled') return
    const dismissTimer = window.setTimeout(() => onDismissRef.current(), AUTO_DISMISS_MS)
    return () => window.clearTimeout(dismissTimer)
  }, [autoDismiss, phase, info.key])

  const visuals = getToneVisuals(info.tone)
  const OutcomeIcon =
    info.outcome === 'HAZMAT BLAST!'
      ? ShieldAlert
      : info.outcome === 'FLARE-UP!'
        ? Sparkles
        : visuals.Icon

  const sideClass =
    info.side === 'right'
      ? 'right-3 sm:right-5'
      : 'left-3 sm:left-5'

  return (
    <div
      className={`pointer-events-none absolute top-1/2 z-40 -translate-y-1/2 ${sideClass}`}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={onDismiss}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
            e.preventDefault()
            onDismiss()
          }
        }}
        aria-label={`${info.headerLabel}: row ${info.rowDie}, column ${info.colDie}, ${info.outcome}. Click to skip.`}
        className={`animate-dice-card-in pointer-events-auto relative w-[220px] cursor-pointer overflow-hidden rounded-lg border bg-[#161B22]/94 text-left backdrop-blur-md transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 sm:w-[240px] ${visuals.border} ${visuals.glow}`}
      >
        {/* Top hazard stripe accent */}
        <div className="cmd-hazard-stripe-h h-1.5 w-full opacity-90" aria-hidden="true" />

        <div className="px-3 py-2.5">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-display text-xs font-bold uppercase tracking-[0.1em] ${visuals.headerText}`}
            >
              {info.headerLabel}
              {info.floorLabel && (
                <span className="ml-1.5 font-mono text-[10px] font-bold text-slate-200">
                  · {info.floorLabel}
                </span>
              )}
            </span>
            <span
              className="inline-flex h-5 w-5 items-center justify-center rounded border border-[#2A323D] bg-[#0F1319] text-slate-400 hover:text-slate-100"
              aria-hidden="true"
            >
              <X className="h-3 w-3" />
            </span>
          </div>

          {/* Two animated dice: Red d6 (ROW) + Obsidian d8 (COL) */}
          <div className="mt-2.5 flex items-center justify-center gap-4">
            {/* Red d6 — ROW (1-6) */}
            <div className="flex flex-col items-center gap-1">
              <div
                className={`relative flex h-14 w-14 items-center justify-center rounded-xl border border-red-300/75 bg-gradient-to-br from-red-500 via-[#DC2626] to-red-950 shadow-[inset_0_2px_4px_rgba(255,255,255,0.28),0_6px_16px_rgba(220,38,38,0.45)] ${
                  phase === 'tumbling' ? 'animate-dice-tumble-red' : 'animate-dice-settle'
                }`}
              >
                <span className="font-mono text-2xl font-bold leading-none text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)] tabular-nums">
                  {displayRow}
                </span>
                <span
                  aria-hidden="true"
                  className="absolute right-1 bottom-0.5 font-mono text-[10px] font-bold uppercase text-red-100/90"
                >
                  {info.floorLabel ? 'd8' : 'd6'}
                </span>
              </div>
              <span className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-red-300">
                Row
              </span>
            </div>

            <span
              aria-hidden="true"
              className="mb-4 font-mono text-base font-bold text-slate-300"
            >
              ×
            </span>

            {/* Obsidian / Black d8 — COL (1-8) */}
            <div className="flex flex-col items-center gap-1">
              <div
                className={`relative flex h-14 w-14 items-center justify-center ${
                  phase === 'tumbling' ? 'animate-dice-tumble-black' : 'animate-dice-settle'
                }`}
              >
                <svg
                  viewBox="0 0 64 64"
                  aria-hidden="true"
                  className="h-full w-full drop-shadow-[0_6px_14px_rgba(0,0,0,0.85)]"
                >
                  <defs>
                    <linearGradient id="cmd-d8-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#3B4554" />
                      <stop offset="48%" stopColor="#171C24" />
                      <stop offset="100%" stopColor="#090C10" />
                    </linearGradient>
                  </defs>
                  {/* Faceted d8 diamond/octahedral silhouette */}
                  <polygon
                    points="32,3 59,24 49,59 15,59 5,24"
                    fill="url(#cmd-d8-grad)"
                    stroke="#94A3B8"
                    strokeOpacity="0.65"
                    strokeWidth="2"
                  />
                  <polygon
                    points="32,10 52,25 32,52 12,25"
                    fill="#11161D"
                    stroke="#475569"
                    strokeOpacity="0.5"
                    strokeWidth="1"
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center font-mono text-2xl font-bold leading-none text-amber-200 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] tabular-nums">
                  {displayCol}
                </span>
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 bottom-0.5 font-mono text-[10px] font-bold uppercase text-slate-300"
                >
                  {info.floorLabel ? 'd6' : 'd8'}
                </span>
              </div>
              <span className="font-display text-[11px] font-bold uppercase tracking-[0.14em] text-slate-300">
                Col
              </span>
            </div>
          </div>

          {/* Target coordinate & outcome badge */}
          <div
            className={`mt-2.5 flex items-center justify-center gap-1.5 rounded border px-2 py-1.5 font-display text-xs font-bold uppercase tracking-wider whitespace-nowrap ${
              phase === 'tumbling'
                ? 'border-[#2A323D] bg-[#0F1319] text-slate-400'
                : visuals.badge
            }`}
          >
            {phase === 'tumbling' ? (
              <span>Rolling Target…</span>
            ) : (
              <>
                <OutcomeIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">
                  {info.floorLabel ? `${info.floorLabel} ` : ''}({info.rowDie}, {info.colDie}) · {info.outcome}
                </span>
              </>
            )}
          </div>
          {/* Footer prompt + optional auto-timer toggle */}
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#2A323D]/80 pt-1.5">
            <span className="text-[10px] font-medium text-slate-400">
              {autoDismiss ? 'Auto-dismissing…' : 'Click to skip'}
            </span>
            <button
              type="button"
              aria-pressed={autoDismiss}
              title={
                autoDismiss
                  ? 'Auto-timer On (3s) — click to switch to manual click-to-skip'
                  : 'Auto-timer Off (wait for click) — click to enable 3s auto-dismiss'
              }
              onClick={(e) => {
                e.stopPropagation()
                onToggleAutoDismiss()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation()
                }
              }}
              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-400 ${
                autoDismiss
                  ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25'
                  : 'border-[#2A323D] bg-[#0F1319] text-slate-300 hover:border-slate-500 hover:text-slate-100'
              }`}
            >
              {autoDismiss ? (
                <Timer className="h-3 w-3" aria-hidden="true" />
              ) : (
                <TimerOff className="h-3 w-3" aria-hidden="true" />
              )}
              <span>Timer: {autoDismiss ? 'On' : 'Off'}</span>
            </button>
          </div>
        </div>

        {/* Optional 3s auto-dismiss countdown strip */}
        <div aria-hidden="true" className="h-1 w-full bg-[#0F1319]">
          {phase === 'settled' && autoDismiss && (
            <div
              key={`${info.key}:timer`}
              className={`animate-dice-countdown h-full w-full ${visuals.countdown}`}
            />
          )}
        </div>
      </div>
    </div>
  )
}
