import { DIFFICULTY_OPTIONS } from '@/shared/constants'
import type { Difficulty, Ruleset } from '@/shared/types'

interface RulesetPickerProps {
  ruleset: Ruleset
  difficulty: Difficulty
  onChange: (ruleset: Ruleset, difficulty: Difficulty) => void
  compact?: boolean
}

export default function RulesetPicker({
  ruleset,
  difficulty,
  onChange,
  compact = false,
}: RulesetPickerProps) {
  return (
    <div className="flex flex-col gap-3">
      <div
        role="radiogroup"
        aria-label="Choose ruleset"
        className="grid grid-cols-2 gap-1.5 rounded-lg border border-slate-800 bg-slate-950/80 p-1"
      >
        {(
          [
            { id: 'family', label: 'Family', sub: 'Classic 4 AP' },
            { id: 'experienced', label: 'Experienced', sub: 'Specialists & Hazards' },
          ] as const
        ).map((option) => {
          const active = ruleset === option.id
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(option.id, difficulty)}
              className={`rounded-md px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                active
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-slate-100'
              }`}
            >
              <div className={`text-sm font-semibold leading-tight ${active ? 'text-slate-950' : 'text-slate-100'}`}>
                {option.label}
              </div>
              {!compact && (
                <div className={`mt-0.5 text-[11px] leading-tight ${active ? 'text-slate-900/85' : 'text-slate-400'}`}>
                  {option.sub}
                </div>
              )}
            </button>
          )
        })}
      </div>

      {ruleset === 'experienced' && (
        <div role="radiogroup" aria-label="Choose difficulty" className="flex flex-col gap-1.5">
          <div className="grid grid-cols-3 gap-1.5">
            {DIFFICULTY_OPTIONS.map((opt) => {
              const active = difficulty === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChange('experienced', opt.id)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                    active
                      ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                      : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600 hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
          <p className="text-[11px] text-slate-400">
            {DIFFICULTY_OPTIONS.find((d) => d.id === difficulty)?.summary}
          </p>
        </div>
      )}
    </div>
  )
}
