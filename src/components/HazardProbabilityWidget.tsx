import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CloudFog,
  Flame,
  Repeat,
  ShieldCheck,
  Zap,
} from 'lucide-react'
import { analyzeHazardRisk, type HazardRiskLevel } from '@/shared/engine'
import type { RoomState } from '@/shared/types'

interface HazardProbabilityWidgetProps {
  room: RoomState
  defaultDetailsOpen?: boolean
  embedded?: boolean
}

export const RISK_META: Record<
  HazardRiskLevel,
  { label: string; color: string; Icon: typeof AlertTriangle }
> = {
  low: { label: 'Low', color: 'text-emerald-300', Icon: ShieldCheck },
  moderate: { label: 'Moderate', color: 'text-amber-300', Icon: AlertTriangle },
  high: { label: 'High', color: 'text-orange-300', Icon: Flame },
  critical: { label: 'Critical', color: 'text-red-300', Icon: Zap },
}

export default function HazardProbabilityWidget({
  room,
  defaultDetailsOpen = false,
  embedded = false,
}: HazardProbabilityWidgetProps) {
  const [detailsOpen, setDetailsOpen] = useState(defaultDetailsOpen)

  const analysis = useMemo(() => analyzeHazardRisk(room), [room])
  const { Icon: RiskIcon, label: riskLabel, color: riskColor } = RISK_META[analysis.riskLevel]

  const totalSupply = analysis.totalThreatTokens
  const fireSharePct = totalSupply > 0 ? Math.min(100, (analysis.activeFire / totalSupply) * 100) : 0
  const smokeSharePct =
    totalSupply > 0
      ? Math.min(100 - fireSharePct, (analysis.activeSmoke / totalSupply) * 100)
      : 0

  const topRiskCells = analysis.highRiskCells.slice(0, 5)
  const hasExposure =
    analysis.exposedVictimCount > 0 ||
    analysis.exposedFirefighters.length > 0 ||
    analysis.hazmatAtRiskCount > 0

  return (
    <section
      aria-label="Hazard probability tracker"
      className={
        embedded
          ? 'flex flex-col gap-4'
          : 'flex flex-col gap-3.5 rounded-xl border border-slate-800 bg-slate-900/75 p-4'
      }
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        {embedded ? (
          <span className="text-[11px] font-medium text-slate-400">Overall board risk</span>
        ) : (
          <h2 className="text-xs font-semibold tracking-wide text-slate-100">Hazard Tracker</h2>
        )}
        <span className={`inline-flex items-center gap-1 text-xs font-medium ${riskColor}`}>
          <RiskIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{riskLabel} risk</span>
        </span>
      </div>

      {/* Shared 33-token supply */}
      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] text-slate-400">Threat token supply</span>
          <span className="font-mono text-xs text-slate-200 tabular-nums">
            {analysis.remainingThreatTokens}/{totalSupply} left
          </span>
        </div>

        <div
          role="img"
          aria-label={`${analysis.activeFire} fire tokens, ${analysis.activeSmoke} smoke tokens, ${analysis.remainingThreatTokens} of ${totalSupply} shared tokens remaining`}
          className="flex h-2 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-inset ring-slate-800"
        >
          {fireSharePct > 0 && (
            <div className="h-full bg-red-500" style={{ width: `${fireSharePct}%` }} />
          )}
          {smokeSharePct > 0 && (
            <div className="h-full bg-slate-400" style={{ width: `${smokeSharePct}%` }} />
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 pt-0.5 text-center">
          <div>
            <div className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <Flame className="h-3 w-3 text-red-400" aria-hidden="true" />
              <span>Fire</span>
            </div>
            <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {analysis.activeFire}
            </div>
          </div>
          <div>
            <div className="inline-flex items-center gap-1 text-[11px] text-slate-400">
              <CloudFog className="h-3 w-3 text-slate-300" aria-hidden="true" />
              <span>Smoke</span>
            </div>
            <div className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
              {analysis.activeSmoke}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-400">Unused</div>
            <div
              className={`font-mono text-sm font-semibold tabular-nums ${
                analysis.supplyDepleted
                  ? 'text-red-300'
                  : analysis.supplyLow
                    ? 'text-amber-300'
                    : 'text-slate-100'
              }`}
            >
              {analysis.remainingThreatTokens}
            </div>
          </div>
        </div>

        {analysis.supplyDepleted ? (
          <p className="inline-flex items-center gap-1.5 text-[11px] text-red-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Supply depleted{analysis.supplyOverflow > 0 ? ` (+${analysis.supplyOverflow} over)` : ''} — explosions still damage walls.
            </span>
          </p>
        ) : analysis.supplyLow ? (
          <p className="inline-flex items-center gap-1.5 text-[11px] text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Low shared Fire/Smoke supply.</span>
          </p>
        ) : (
          <p className="text-[11px] text-slate-500">
            Fire and smoke share {totalSupply} double-sided tokens.
          </p>
        )}
      </div>

      {/* Next Advance Fire roll odds */}
      <div className="flex flex-col gap-2 border-t border-slate-800 pt-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-300">Next roll odds</span>
          <span className="font-mono text-[11px] text-slate-500 tabular-nums">
            {analysis.totalTargets} spaces
          </span>
        </div>

        <ProbRow
          label="Explosion"
          count={analysis.explosionCount}
          total={analysis.totalTargets}
          pct={analysis.explosionPct}
          barClass="bg-red-500"
          labelClass={analysis.explosionCount > 0 ? 'text-red-200' : 'text-slate-300'}
          detail={
            analysis.hazmatChainCount > 0
              ? `${analysis.directExplosionCount} direct · ${analysis.hazmatChainCount} hazmat chain`
              : undefined
          }
        />

        <ProbRow
          label="Ignite to fire"
          count={analysis.ignitionCount}
          total={analysis.totalTargets}
          pct={analysis.ignitionPct}
          barClass="bg-amber-400"
          labelClass="text-slate-300"
          detail={
            analysis.flashoverTriggerCount > 0
              ? `${analysis.flashoverTriggerCount} trigger flashover`
              : undefined
          }
        />

        <ProbRow
          label="New smoke"
          count={analysis.newSmokeCount}
          total={analysis.totalTargets}
          pct={analysis.newSmokePct}
          barClass="bg-slate-400"
          labelClass="text-slate-300"
        />
      </div>

      {/* Experienced extras */}
      {room.ruleset === 'experienced' && (
        <div className="flex flex-col gap-1.5 border-t border-slate-800 pt-3 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-slate-300">
              <Repeat className="h-3 w-3 text-amber-400" aria-hidden="true" />
              <span>Flare-up</span>
            </span>
            <span className="font-mono text-slate-200 tabular-nums">
              {analysis.flareUpPct}% ({analysis.hotSpotCount}/{analysis.totalTargets}) · {analysis.hotSpotReserve} reserve
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-400">Hazmat barrels</span>
            <span
              className={`font-mono tabular-nums ${
                analysis.hazmatAtRiskCount > 0 ? 'text-amber-300' : 'text-slate-200'
              }`}
            >
              {analysis.hazmatCount} active
              {analysis.hazmatAtRiskCount > 0 ? ` · ${analysis.hazmatAtRiskCount} at risk` : ''}
            </span>
          </div>
        </div>
      )}

      {/* Collapsible blast risk details */}
      <div className="border-t border-slate-800 pt-2.5">
        <button
          type="button"
          onClick={() => setDetailsOpen((prev) => !prev)}
          aria-expanded={detailsOpen}
          className="flex w-full items-center justify-between gap-2 py-1 text-left text-[11px] font-medium text-slate-300 transition-colors hover:text-slate-100"
        >
          <span>
            Explosion risk details
            {hasExposure ? ' · Exposure detected' : ''}
          </span>
          {detailsOpen ? (
            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          )}
        </button>

        {detailsOpen && (
          <div className="mt-2 flex flex-col gap-2 text-[11px]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-slate-400">
              <span>
                Walls left: <strong className="font-mono text-slate-200 tabular-nums">{analysis.remainingWallDamage}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Max blast: <strong className="font-mono text-slate-200 tabular-nums">{analysis.maxBlastWallDamage}</strong> dmg
              </span>
              {analysis.exposedVictimCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-red-300">
                    {analysis.exposedVictimCount} victim{analysis.exposedVictimCount === 1 ? '' : 's'}/POI threatened
                  </span>
                </>
              )}
              {analysis.exposedFirefighters.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-300">
                    Crew exposed: {analysis.exposedFirefighters.join(', ')}
                  </span>
                </>
              )}
            </div>

            {topRiskCells.length === 0 ? (
              <p className="text-slate-500">No explosion targets on the next roll.</p>
            ) : (
              <ul className="divide-y divide-slate-800/80 border-t border-slate-800/80">
                {topRiskCells.map((entry) => (
                  <li key={`${entry.kind}-${entry.cell}`} className="flex items-center justify-between gap-2 py-1.5">
                    <div className="min-w-0 truncate text-slate-200">
                      <span className="font-mono tabular-nums">
                        ({entry.row},{entry.col})
                      </span>
                      <span className="mx-1.5 text-slate-600" aria-hidden="true">
                        ·
                      </span>
                      <span className={entry.kind === 'hazmat-chain' ? 'text-amber-300' : 'text-red-300'}>
                        {entry.kind === 'hazmat-chain' ? 'Hazmat chain' : 'Direct blast'}
                      </span>
                      {entry.hasHotSpot && (
                        <span className="text-amber-300"> · Hot spot</span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums">
                      {entry.blastWallDamage > 0 ? `+${entry.blastWallDamage} dmg` : '0 dmg'}
                      {entry.doorsBlown > 0 ? ` · ${entry.doorsBlown} door` : ''}
                      {entry.exposesVictim ? ' · POI' : ''}
                      {entry.exposesFirefighter ? ' · Crew' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {analysis.highRiskCells.length > topRiskCells.length && (
              <p className="text-[10px] text-slate-500 tabular-nums">
                Showing top {topRiskCells.length} of {analysis.highRiskCells.length} blast-risk spaces.
              </p>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

interface ProbRowProps {
  label: string
  count: number
  total: number
  pct: number
  barClass: string
  labelClass: string
  detail?: string
}

function ProbRow({ label, count, total, pct, barClass, labelClass, detail }: ProbRowProps) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className={labelClass}>{label}</span>
        <span className="font-mono text-slate-200 tabular-nums">
          {pct}% <span className="text-slate-500">({count}/{total})</span>
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-950">
        {pct > 0 && (
          <div className={`h-full rounded-full ${barClass}`} style={{ width: `${Math.min(100, pct)}%` }} />
        )}
      </div>
      {detail && <p className="text-[10px] text-slate-500">{detail}</p>}
    </div>
  )
}
