import { ChevronLeft, ChevronRight, Flame, Pause, Play, SkipForward, Zap } from 'lucide-react'
import type { ResolutionSequence, ResolutionStep } from '@/shared/types'

interface SetupPhaseBannerProps {
  sequence: ResolutionSequence
  step: ResolutionStep
  stepIndex: number
  isPlaying: boolean
  docked?: boolean
  onPrev: () => void
  onTogglePlay: () => void
  onNext: () => void
  onSkip: () => void
}

export default function SetupPhaseBanner({
  sequence,
  step,
  stepIndex,
  isPlaying,
  docked = false,
  onPrev,
  onTogglePlay,
  onNext,
  onSkip,
}: SetupPhaseBannerProps) {
  const total = sequence.steps.length
  const isFirst = stepIndex <= 0
  const isLast = stepIndex >= total - 1

  const blastIndices = sequence.steps
    .map((s, idx) => (s.phase === 'setup_explosion' ? idx : -1))
    .filter((idx) => idx !== -1)
  const currentBlastPos = blastIndices.indexOf(stepIndex)
  const isBlastStep = currentBlastPos !== -1

  const labelText = isBlastStep
    ? `Setup Phase · Blast ${currentBlastPos + 1} of ${blastIndices.length}`
    : `Setup Phase · ${step.title} (${stepIndex + 1}/${total})`

  return (
    <div
      role="region"
      aria-label="Setup phase playback controls"
      className={
        docked
          ? 'flex flex-col gap-1.5 px-3 py-2.5 sm:px-3.5'
          : `overflow-hidden rounded-md border bg-[#161B22]/95 shadow-[0_14px_34px_rgba(0,0,0,0.78)] backdrop-blur-md ${
              isBlastStep ? 'border-red-500/70' : 'border-[#2A323D]'
            }`
      }
    >
      {!docked && <div className="cmd-hazard-stripe-h h-1 w-full opacity-90" aria-hidden="true" />}
      <div className={`flex flex-wrap items-center justify-between gap-3 ${docked ? '' : 'px-3 py-1.5'}`}>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {isBlastStep ? (
            <Zap className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
          ) : (
            <Flame className="h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <span className="block truncate font-display text-xs font-bold uppercase tracking-[0.09em] text-slate-100 tabular-nums sm:text-[13px]">
              {labelText}
            </span>
            {docked && (
              <p className="mt-0.5 truncate text-[11px] text-slate-300">
                {step.narration}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={isFirst}
            onClick={onPrev}
            title="Previous step (Left Arrow)"
            aria-label="Previous step"
            className="inline-flex h-6 items-center gap-0.5 rounded border border-[#2A323D] bg-[#0F1319] px-1.5 font-display text-[11px] font-bold uppercase tracking-wide text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E2530] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
          >
            <ChevronLeft className="h-3 w-3" aria-hidden="true" />
            Prev
          </button>
          <button
            type="button"
            onClick={onTogglePlay}
            title={isPlaying ? 'Pause playback (Space)' : 'Play steps (Space)'}
            aria-label={isPlaying ? 'Pause playback' : 'Play steps'}
            className={`inline-flex h-6 items-center gap-1 rounded border px-2 font-display text-[11px] font-bold uppercase tracking-wide transition-colors whitespace-nowrap ${
              isPlaying
                ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-amber-100 hover:bg-[#F59E0B]/30'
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
            title={isLast ? 'Finish replay (Right Arrow)' : 'Next step (Right Arrow)'}
            aria-label={isLast ? 'Finish replay' : 'Next step'}
            className="inline-flex h-6 items-center gap-0.5 rounded border border-[#F59E0B]/70 bg-[#F59E0B]/18 px-2 font-display text-[11px] font-bold uppercase tracking-wide text-amber-100 transition-colors hover:bg-[#F59E0B]/28 whitespace-nowrap"
          >
            {isLast ? 'Done' : 'Next'}
            <ChevronRight className="h-3 w-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onSkip}
            title="Skip setup replay (Esc)"
            className="ml-0.5 inline-flex h-6 items-center gap-1 rounded border border-[#2A323D] bg-[#0F1319] px-2 font-display text-[11px] font-bold uppercase tracking-wide text-slate-300 transition-colors hover:border-slate-500 hover:text-white whitespace-nowrap"
          >
            <SkipForward className="h-3 w-3" aria-hidden="true" />
            Skip
          </button>
        </div>
      </div>
    </div>
  )
}
