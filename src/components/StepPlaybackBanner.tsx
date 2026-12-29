import {
  AlertTriangle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Flame,
  HelpCircle,
  Pause,
  Play,
  ShieldAlert,
  SkipForward,
  Sparkles,
  Timer,
  TimerOff,
  UserMinus,
  Zap,
} from 'lucide-react'
import type { PlaybackSpeed } from '@/lib/storage'
import { summarizeFirePhase } from '@/shared/resolution'
import type { ResolutionSequence, ResolutionStep, ResolutionStepPhase } from '@/shared/types'
import { FirePhaseChipBadge } from './FirePhaseRecapBanner'

interface StepPlaybackBannerProps {
  sequence: ResolutionSequence
  step: ResolutionStep
  stepIndex: number
  isPlaying: boolean
  speed: PlaybackSpeed
  autoPlayEnabled: boolean
  diceAutoDismiss: boolean
  hasQueuedSequence: boolean
  actorName?: string | null
  docked?: boolean
  onTogglePlay: () => void
  onPrev: () => void
  onNext: () => void
  onSkip: () => void
  onSpeedChange: (speed: PlaybackSpeed) => void
  onToggleAutoPlay: () => void
  onToggleDiceAutoDismiss: () => void
  onJumpToQueued: () => void
}

function getPhaseStyle(phase: ResolutionStepPhase): {
  tagClass: string
  barClass: string
  icon: typeof Flame
} {
  switch (phase) {
    case 'explosion':
    case 'setup_explosion':
    case 'elevator_destroyed':
      return {
        tagClass: 'border-red-400/75 bg-red-500/25 text-red-100',
        barClass: 'bg-red-500',
        icon: Zap,
      }
    case 'hazmat_blast':
      return {
        tagClass: 'border-amber-400/80 bg-amber-500/25 text-amber-50',
        barClass: 'bg-amber-500',
        icon: ShieldAlert,
      }
    case 'flashover':
    case 'ignite':
    case 'setup_fire':
      return {
        tagClass: 'border-orange-400/70 bg-orange-500/22 text-orange-100',
        barClass: 'bg-orange-500',
        icon: Flame,
      }
    case 'flare_up':
    case 'hotspot_placed':
    case 'setup_hotspot':
      return {
        tagClass: 'border-yellow-400/70 bg-yellow-500/22 text-yellow-50',
        barClass: 'bg-yellow-400',
        icon: Sparkles,
      }
    case 'smoke':
    case 'exterior_cleanup':
    case 'setup_hazmat':
      return {
        tagClass: 'border-slate-400/65 bg-slate-700/60 text-slate-100',
        barClass: 'bg-slate-400',
        icon: Cloud,
      }
    case 'knockdown':
    case 'victim_lost':
    case 'false_alarm':
      return {
        tagClass: 'border-rose-400/70 bg-rose-500/25 text-rose-100',
        barClass: 'bg-rose-500',
        icon: UserMinus,
      }
    case 'poi_spawn':
    case 'poi_redirect':
    case 'setup_poi':
      return {
        tagClass: 'border-cyan-400/70 bg-cyan-500/22 text-cyan-50',
        barClass: 'bg-cyan-400',
        icon: HelpCircle,
      }
    case 'fire_roll':
    default:
      return {
        tagClass: 'border-amber-400/65 bg-amber-500/22 text-amber-100',
        barClass: 'bg-amber-400',
        icon: AlertTriangle,
      }
  }
}

const SPEED_OPTIONS: PlaybackSpeed[] = [0.5, 1, 2]

export default function StepPlaybackBanner({
  sequence,
  step,
  stepIndex,
  isPlaying,
  speed,
  autoPlayEnabled,
  diceAutoDismiss,
  hasQueuedSequence,
  actorName = null,
  docked = false,
  onTogglePlay,
  onPrev,
  onNext,
  onSkip,
  onSpeedChange,
  onToggleAutoPlay,
  onToggleDiceAutoDismiss,
  onJumpToQueued,
}: StepPlaybackBannerProps) {
  const total = sequence.steps.length
  const progressPct = total > 0 ? Math.round(((stepIndex + 1) / total) * 100) : 100
  const { tagClass, barClass, icon: PhaseIcon } = getPhaseStyle(step.phase)
  const isFirst = stepIndex <= 0
  const isLast = stepIndex >= total - 1
  const isTurnResolution = sequence.kind === 'turn_resolution'
  const summary = summarizeFirePhase(sequence)
  const isExplosiveStep =
    step.phase === 'explosion' ||
    step.phase === 'setup_explosion' ||
    step.phase === 'hazmat_blast' ||
    step.phase === 'elevator_destroyed'

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(speed)
    onSpeedChange(SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length])
  }

  return (
    <div
      role="region"
      aria-label={isTurnResolution ? 'Fire phase announcement and step playback' : 'Setup phase step playback'}
      className={
        docked
          ? 'flex flex-col gap-2 px-3 py-2.5 sm:px-3.5'
          : `flex flex-col gap-2.5 rounded-lg border px-3.5 py-3 shadow-xl transition-colors ${
              isExplosiveStep
                ? 'border-red-400/80 bg-[#161B22]/96 shadow-red-950/40'
                : isTurnResolution && summary.hasExplosion
                  ? 'border-red-500/55 bg-[#161B22]/96'
                  : isTurnResolution
                    ? 'border-[#F59E0B]/60 bg-[#161B22]/96'
                    : 'border-[#2A323D] bg-[#161B22]/96'
            }`
      }
    >
      {/* Prominent Fire Phase / Setup Phase announcement header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A323D] pb-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-2 py-0.5 font-display text-sm font-bold uppercase tracking-wider whitespace-nowrap ${
              isTurnResolution && summary.hasExplosion
                ? 'border-red-400/80 bg-red-500/25 text-red-50'
                : isTurnResolution
                  ? 'border-[#F59E0B]/75 bg-[#F59E0B]/20 text-amber-100'
                  : 'border-[#2A323D] bg-[#0F1319] text-slate-100'
            }`}
          >
            {isTurnResolution && summary.hasExplosion ? (
              <Zap className="h-3.5 w-3.5 shrink-0 text-red-300" aria-hidden="true" />
            ) : (
              <Flame className="h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            )}
            {isTurnResolution ? `Fire Phase · Turn ${sequence.turnNumber}` : 'Setup Phase'}
          </span>
          {isTurnResolution && actorName && (
            <span className="text-xs font-medium text-slate-300">
              After {actorName}&apos;s turn
            </span>
          )}
          <span className="shrink-0 font-mono text-[11px] font-semibold text-slate-400 tabular-nums whitespace-nowrap">
            Step {stepIndex + 1} of {total}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {hasQueuedSequence && (
            <button
              type="button"
              onClick={onJumpToQueued}
              className="inline-flex items-center gap-1 rounded border border-[#F59E0B]/70 bg-[#F59E0B]/20 px-2 py-1 text-[11px] font-semibold text-amber-100 transition-colors hover:bg-[#F59E0B]/30 whitespace-nowrap"
            >
              New turn ready
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onSkip}
            title="Skip to live board (Esc)"
            className="inline-flex items-center gap-1 rounded border border-[#2A323D] bg-[#0F1319] px-2.5 py-1 text-[11px] font-semibold text-slate-100 transition-colors hover:border-[#F59E0B]/70 hover:bg-[#1E2530] whitespace-nowrap"
          >
            <SkipForward className="h-3 w-3" aria-hidden="true" />
            Skip
          </button>
        </div>
      </div>

      {/* Event summary chips for the entire phase */}
      {summary.chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {summary.chips.map((chip) => (
            <FirePhaseChipBadge
              key={chip.kind}
              chip={chip}
              active={chip.phases.includes(step.phase)}
            />
          ))}
        </div>
      )}

      {/* Active step callout row */}
      <div
        className={`flex flex-wrap items-center gap-2.5 rounded-md border px-2.5 py-2 ${
          isExplosiveStep
            ? 'border-red-400/50 bg-red-950/35'
            : 'border-[#2A323D] bg-[#0F1319]'
        }`}
      >
        <span
          className={`inline-flex shrink-0 items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide whitespace-nowrap ${tagClass}`}
        >
          <PhaseIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {step.title}
        </span>
        <p className="min-w-0 flex-1 text-xs font-semibold leading-snug text-slate-50 sm:text-[13px]">
          {step.narration}
        </p>
      </div>

      {/* Bottom row: Transport controls + compact progress bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1">
          <button
            type="button"
            disabled={isFirst}
            onClick={onPrev}
            title="Previous step (Left Arrow)"
            aria-label="Previous step"
            className="inline-flex h-6 items-center gap-0.5 rounded border border-[#2A323D] bg-[#0F1319] px-1.5 text-[11px] font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E2530] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Prev
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause auto-advance (Space)' : 'Auto-advance steps (Space)'}
            aria-label={isPlaying ? 'Pause auto-advance' : 'Auto-advance steps'}
            className={`inline-flex h-6 items-center gap-1 rounded border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              isPlaying
                ? 'border-[#F59E0B]/70 bg-[#F59E0B]/20 text-amber-100 hover:bg-[#F59E0B]/30'
                : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-slate-500 hover:bg-[#1E2530]'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3 w-3" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="h-3 w-3" aria-hidden="true" />
                Play
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onNext}
            title={isLast ? 'Finish playback (Right Arrow)' : 'Next step (Right Arrow)'}
            aria-label={isLast ? 'Finish playback' : 'Next step'}
            className={`inline-flex h-6 items-center gap-0.5 rounded border px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
              !isPlaying
                ? 'border-[#F59E0B]/70 bg-[#F59E0B]/20 text-amber-100 hover:bg-[#F59E0B]/30'
                : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-slate-500 hover:bg-[#1E2530]'
            }`}
          >
            {isLast ? 'Done' : 'Next'}
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        {/* Progress track */}
        <div
          aria-hidden="true"
          className="h-1.5 min-w-[60px] flex-1 overflow-hidden rounded-sm bg-[#0F1319]"
        >
          <div
            className={`h-full transition-all duration-200 ${barClass}`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        <div className="inline-flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleSpeed}
            title="Cycle playback speed"
            className="inline-flex h-6 items-center rounded border border-[#2A323D] bg-[#0F1319] px-1.5 font-mono text-[10px] font-semibold text-slate-200 tabular-nums transition-colors hover:border-slate-500 hover:bg-[#1E2530] whitespace-nowrap"
          >
            {speed}x
          </button>
          <button
            type="button"
            onClick={onToggleAutoPlay}
            aria-pressed={autoPlayEnabled}
            title="Auto-advance steps automatically (On) or wait for manual Next (Off)"
            className={`inline-flex h-6 items-center rounded border px-1.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
              autoPlayEnabled
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-[#2A323D] bg-[#0F1319] text-slate-300 hover:border-slate-500 hover:text-slate-100'
            }`}
          >
            Auto: {autoPlayEnabled ? 'On' : 'Off'}
          </button>
          <button
            type="button"
            onClick={onToggleDiceAutoDismiss}
            aria-pressed={diceAutoDismiss}
            title="Dice roll overlay: click to skip by default (Off) or auto-dismiss after 3s (On)"
            className={`inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-semibold transition-colors whitespace-nowrap ${
              diceAutoDismiss
                ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                : 'border-[#2A323D] bg-[#0F1319] text-slate-300 hover:border-slate-500 hover:text-slate-100'
            }`}
          >
            {diceAutoDismiss ? (
              <Timer className="h-3 w-3" aria-hidden="true" />
            ) : (
              <TimerOff className="h-3 w-3" aria-hidden="true" />
            )}
            Dice: {diceAutoDismiss ? '3s' : 'Click'}
          </button>
        </div>
      </div>
    </div>
  )
}
