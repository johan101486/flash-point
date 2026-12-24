import { useId, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { SCENARIO_OPTIONS } from '@/shared/constants'
import type { ScenarioId } from '@/shared/types'

interface ScenarioPickerProps {
  value: ScenarioId[]
  onChange: (scenarios: ScenarioId[]) => void
  compact?: boolean
  collapsible?: boolean
  defaultOpen?: boolean
}

export default function ScenarioPicker({
  value,
  onChange,
  compact = false,
  collapsible = false,
  defaultOpen = false,
}: ScenarioPickerProps) {
  const [isOpen, setIsOpen] = useState(!collapsible || defaultOpen)
  const panelId = useId()
  const selectedSet = new Set(value)

  function toggle(id: ScenarioId) {
    if (selectedSet.has(id)) {
      onChange(value.filter((s) => s !== id))
    } else {
      onChange([...value, id])
    }
  }

  const expanded = !collapsible || isOpen

  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between gap-2">
        {collapsible ? (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => setIsOpen((prev) => !prev)}
            className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left text-xs font-medium text-slate-300 transition-colors hover:text-slate-100"
          >
            <span className="flex min-w-0 items-center gap-1.5 truncate">
              <span>Optional Scenarios</span>
              {value.length > 0 ? (
                <span className="font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                  ({value.length} active)
                </span>
              ) : (
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  ({SCENARIO_OPTIONS.length})
                </span>
              )}
            </span>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform duration-150 ${
                expanded ? 'rotate-180 text-amber-400' : ''
              }`}
              aria-hidden="true"
            />
          </button>
        ) : (
          <span className="text-xs font-medium text-slate-300">
            Optional Scenarios
            {value.length > 0 && (
              <span className="ml-1.5 font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                ({value.length} active)
              </span>
            )}
          </span>
        )}
        {value.length > 0 && (
          <button
            type="button"
            onClick={() => onChange([])}
            className="shrink-0 text-[11px] font-medium text-slate-400 transition-colors hover:text-amber-300"
          >
            Clear all
          </button>
        )}
      </div>

      {expanded && (
        <div
          id={panelId}
          role="group"
          aria-label="Optional Urban Structures scenarios"
          className={`grid gap-1.5 ${collapsible ? 'mt-3 border-t border-slate-800/80 pt-3' : 'mt-2'} grid-cols-1 sm:grid-cols-2`}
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
      )}
    </div>
  )
}
