import { SCENARIO_OPTIONS } from '@/shared/constants'
import type { ScenarioId } from '@/shared/types'

interface ScenarioPickerProps {
  value: ScenarioId[]
  onChange: (scenarios: ScenarioId[]) => void
  compact?: boolean
}

export default function ScenarioPicker({ value, onChange, compact = false }: ScenarioPickerProps) {
  const selectedSet = new Set(value)

  function toggle(id: ScenarioId) {
    if (selectedSet.has(id)) {
      onChange(value.filter((s) => s !== id))
    } else {
      onChange([...value, id])
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-300">
          Optional Scenarios
          {value.length > 0 && (
            <span className="ml-1.5 font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
              ({value.length} active)
            </span>
          )}
        </span>
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] font-medium text-slate-400 transition-colors hover:text-amber-300"
          >
            Clear all
          </button>
        )}
      </div>

      <div
        role="group"
        aria-label="Optional Urban Structures scenarios"
        className={`grid gap-1.5 ${compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'}`}
      >
        {SCENARIO_OPTIONS.map((scenario) => {
          const checked = selectedSet.has(scenario.id)
          return (
            <label
              key={scenario.id}
              title={scenario.summary}
              className={`flex cursor-pointer items-start gap-2 rounded-md border px-2.5 py-2 text-left transition-colors ${
                checked
                  ? 'border-amber-400/80 bg-amber-500/12 text-slate-100'
                  : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600 hover:bg-slate-900/70'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggle(scenario.id)}
                className="mt-0.5 h-3.5 w-3.5 shrink-0 cursor-pointer accent-amber-500"
              />
              <span className="flex min-w-0 flex-col">
                <span className={`font-semibold leading-tight ${compact ? 'text-[11px]' : 'text-xs'} ${checked ? 'text-amber-200' : 'text-slate-100'}`}>
                  {scenario.label}
                </span>
                <span className={`mt-0.5 leading-snug text-slate-400 ${compact ? 'text-[10px]' : 'text-[11px]'}`}>
                  {scenario.summary}
                </span>
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}
