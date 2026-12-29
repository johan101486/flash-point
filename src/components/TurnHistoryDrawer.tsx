import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  Flame,
  Footprints,
  HeartHandshake,
  History,
  Users,
  X,
} from 'lucide-react'
import type { EventCategory, EventEntry } from '@/shared/types'

type FilterId = 'all' | EventCategory

const FILTER_OPTIONS: { id: FilterId; label: string; shortLabel: string }[] = [
  { id: 'all', label: 'All', shortLabel: 'All' },
  { id: 'move', label: 'Moves', shortLabel: 'Move' },
  { id: 'hazard', label: 'Hazards', shortLabel: 'Haz' },
  { id: 'rescue', label: 'Rescues', shortLabel: 'Save' },
  { id: 'team', label: 'Team', shortLabel: 'Team' },
]

const CATEGORY_META: Record<EventCategory, { label: string; icon: typeof Flame }> = {
  move: { label: 'Move', icon: Footprints },
  hazard: { label: 'Hazard', icon: Flame },
  rescue: { label: 'Rescue', icon: HeartHandshake },
  team: { label: 'Team', icon: Users },
}

function inferCategory(evt: EventEntry): EventCategory {
  if (evt.category) return evt.category
  const lower = evt.text.toLowerCase()
  if (
    lower.includes('rescue') ||
    lower.includes('poi') ||
    lower.includes('picked up') ||
    lower.includes('leading') ||
    lower.includes('treated') ||
    lower.includes('found a') ||
    lower.includes('scanned')
  ) {
    return 'rescue'
  }
  if (
    lower.includes('fire') ||
    lower.includes('smoke') ||
    lower.includes('explosion') ||
    lower.includes('flashover') ||
    lower.includes('flare-up') ||
    lower.includes('hazmat') ||
    lower.includes('knocked down') ||
    lower.includes('wall') ||
    lower.includes('deck gun') ||
    lower.includes('hot spot') ||
    lower.includes('lost')
  ) {
    return 'hazard'
  }
  if (
    lower.includes('moved') ||
    lower.includes('deployed') ||
    lower.includes('drove') ||
    lower.includes('radioed') ||
    lower.includes('door') ||
    lower.includes('commanded')
  ) {
    return 'move'
  }
  return 'team'
}

interface TurnGroup {
  turnNumber: number
  entries: EventEntry[]
  hazardCount: number
}

interface TurnHistoryPanelProps {
  entries: EventEntry[]
  currentTurn: number
  compact?: boolean
  embedded?: boolean
  className?: string
}

export function TurnHistoryPanel({
  entries,
  currentTurn,
  compact = false,
  embedded = false,
  className = '',
}: TurnHistoryPanelProps) {
  const [filter, setFilter] = useState<FilterId>('all')
  const [toggledTurns, setToggledTurns] = useState<Record<number, boolean>>({})

  const filteredEntries = useMemo(() => {
    if (filter === 'all') return entries
    return entries.filter((evt) => inferCategory(evt) === filter)
  }, [entries, filter])

  const groups = useMemo<TurnGroup[]>(() => {
    const bucket = new Map<number, EventEntry[]>()
    for (const evt of filteredEntries) {
      const turn = typeof evt.turnNumber === 'number' ? evt.turnNumber : 0
      const list = bucket.get(turn)
      if (list) {
        list.push(evt)
      } else {
        bucket.set(turn, [evt])
      }
    }
    return Array.from(bucket.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([turnNumber, list]) => ({
        turnNumber,
        entries: list,
        hazardCount: list.filter((e) => inferCategory(e) === 'hazard').length,
      }))
  }, [filteredEntries])

  const newestTurn = groups[0]?.turnNumber ?? currentTurn

  const isTurnExpanded = (turnNumber: number): boolean => {
    if (turnNumber in toggledTurns) return toggledTurns[turnNumber]
    if (filter !== 'all') return true
    return turnNumber === newestTurn
  }

  const allExpanded = groups.length > 0 && groups.every((g) => isTurnExpanded(g.turnNumber))

  const handleToggleAll = () => {
    const nextState = !allExpanded
    const updated: Record<number, boolean> = {}
    for (const g of groups) updated[g.turnNumber] = nextState
    setToggledTurns(updated)
  }

  const handleToggleTurn = (turnNumber: number) => {
    setToggledTurns((prev) => ({ ...prev, [turnNumber]: !isTurnExpanded(turnNumber) }))
  }

  const content = (
    <>
      {/* Segmented category filter bar */}
      <div className={compact ? 'border-b border-[#2A323D] px-3 py-2' : 'border-b border-[#2A323D] px-5 py-3'}>
        <div
          role="tablist"
          aria-label="Filter turn history by category"
          className={
            compact
              ? 'grid grid-cols-5 gap-0.5 rounded-lg bg-[#0E1116] p-0.5'
              : 'flex items-center gap-1 rounded-lg bg-[#0E1116] p-1'
          }
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={opt.label}
                title={opt.label}
                onClick={() => setFilter(opt.id)}
                className={`min-w-0 rounded-md text-center transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-[#F59E0B] ${
                  compact
                    ? 'px-1 py-1 text-[10px] font-semibold tracking-tight'
                    : 'flex-1 px-2 py-1.5 text-xs font-medium'
                } ${
                  active
                    ? 'bg-[#F59E0B] text-slate-950 font-bold'
                    : 'text-slate-400 hover:bg-[#1E2530] hover:text-slate-100'
                }`}
              >
                {compact ? opt.shortLabel : opt.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Scrollable turn accordion list */}
      <div className={compact ? 'flex-1 overflow-y-auto px-3 py-3' : 'flex-1 overflow-y-auto px-5 py-4'}>
        {groups.length === 0 ? (
          <div className={`flex flex-col items-center justify-center text-center ${compact ? 'py-10' : 'py-14'}`}>
            <p className="text-xs text-slate-400">
              {entries.length === 0
                ? 'No actions recorded yet. Make your first move to begin the log.'
                : 'No matching actions in this category.'}
            </p>
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="mt-3 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/70 hover:text-amber-200"
              >
                Show All
              </button>
            )}
          </div>
        ) : (
          <div className={compact ? 'space-y-2' : 'space-y-3'}>
            {groups.map((group) => {
              const expanded = isTurnExpanded(group.turnNumber)
              const label = group.turnNumber === 0 ? 'Setup' : `Turn ${group.turnNumber}`
              const isCurrent = group.turnNumber === currentTurn && group.turnNumber > 0
              return (
                <section
                  key={group.turnNumber}
                  className="overflow-hidden rounded-lg border border-[#2A323D] bg-[#0F1319]"
                >
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => handleToggleTurn(group.turnNumber)}
                    className={`flex w-full items-center justify-between gap-2 text-left transition-colors hover:bg-[#1B222C] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F59E0B] ${
                      compact ? 'px-2.5 py-2' : 'px-4 py-3'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      {expanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      )}
                      <span className="font-mono text-[11px] font-semibold text-slate-100 tabular-nums whitespace-nowrap">
                        {label}
                      </span>
                      {isCurrent && (
                        <span className="text-[10px] font-medium text-[#F59E0B] whitespace-nowrap">
                          · Now
                        </span>
                      )}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
                      {group.entries.length}
                      {group.hazardCount > 0 && ` · ${group.hazardCount} haz`}
                    </span>
                  </button>

                  {expanded && (
                    <ul className="divide-y divide-[#222933] border-t border-[#2A323D]">
                      {group.entries.map((evt) => {
                        const cat = inferCategory(evt)
                        const meta = CATEGORY_META[cat]
                        const Icon = meta.icon
                        const textTone =
                          evt.severity === 'danger'
                            ? 'text-red-300'
                            : evt.severity === 'warning'
                              ? 'text-amber-300'
                              : evt.severity === 'success'
                                ? 'text-emerald-300'
                                : 'text-slate-200'
                        return (
                          <li key={evt.id} className={compact ? 'px-2.5 py-2' : 'px-4 py-3'}>
                            <div className="flex items-start gap-2">
                              <Icon
                                className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                  evt.severity === 'danger'
                                    ? 'text-red-400'
                                    : evt.severity === 'warning'
                                      ? 'text-amber-400'
                                      : evt.severity === 'success'
                                        ? 'text-emerald-400'
                                        : 'text-slate-400'
                                }`}
                                aria-hidden="true"
                              />
                              <div className="min-w-0 flex-1">
                                <p className={`leading-snug ${compact ? 'text-[11px]' : 'text-xs leading-relaxed'} ${textTone}`}>
                                  {evt.text}
                                </p>
                                <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[10px] text-slate-400">
                                  <span>{meta.label}</span>
                                  {evt.actorName && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{evt.actorName}</span>
                                    </>
                                  )}
                                  {typeof evt.apCost === 'number' && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="font-mono text-amber-300/90 tabular-nums">
                                        {evt.apCost === 0 ? '0 AP' : `-${evt.apCost} AP`}
                                      </span>
                                    </>
                                  )}
                                </p>
                              </div>
                            </div>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                </section>
              )
            })}
          </div>
        )}
      </div>
    </>
  )

  if (embedded) {
    return (
      <div
        aria-label="Turn history log"
        className={`flex min-h-0 flex-1 flex-col ${className}`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#2A323D] px-3 py-2">
          <div
            role="tablist"
            aria-label="Filter turn history by category"
            className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto rounded-md bg-[#0E1116] p-0.5"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = filter === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(opt.id)}
                  className={`flex-1 rounded px-1.5 py-1 text-[10px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
                    active
                      ? 'bg-[#F59E0B] text-slate-950'
                      : 'text-slate-400 hover:bg-[#1E2530] hover:text-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
          {groups.length > 0 && (
            <button
              type="button"
              onClick={handleToggleAll}
              className="shrink-0 rounded px-1.5 py-1 text-[10px] font-medium text-slate-400 transition-colors hover:bg-[#1E2530] hover:text-slate-100 whitespace-nowrap"
            >
              {allExpanded ? 'Collapse' : 'Expand'}
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-2.5">
          {groups.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center">
              <p className="text-xs text-slate-400">
                {entries.length === 0
                  ? 'No actions recorded yet. Make your first move to begin the log.'
                  : 'No matching actions in this category.'}
              </p>
              {filter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className="mt-3 rounded-md border border-[#2A323D] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/70 hover:text-amber-200"
                >
                  Show All
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {groups.map((group) => {
                const expanded = isTurnExpanded(group.turnNumber)
                const label = group.turnNumber === 0 ? 'Setup' : `Turn ${group.turnNumber}`
                const isCurrent = group.turnNumber === currentTurn && group.turnNumber > 0
                return (
                  <section
                    key={group.turnNumber}
                    className="overflow-hidden rounded-md border border-[#2A323D] bg-[#0F1319]"
                  >
                    <button
                      type="button"
                      aria-expanded={expanded}
                      onClick={() => handleToggleTurn(group.turnNumber)}
                      className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left transition-colors hover:bg-[#1B222C] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-amber-400"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {expanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                        )}
                        <span className="font-mono text-[11px] font-semibold text-slate-100 tabular-nums whitespace-nowrap">
                          {label}
                        </span>
                        {isCurrent && (
                          <span className="text-[10px] font-medium text-amber-400 whitespace-nowrap">
                            · Now
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-slate-400 tabular-nums whitespace-nowrap">
                        {group.entries.length}
                        {group.hazardCount > 0 && ` · ${group.hazardCount} haz`}
                      </span>
                    </button>

                    {expanded && (
                      <ul className="divide-y divide-[#222933] border-t border-[#2A323D]">
                        {group.entries.map((evt) => {
                          const cat = inferCategory(evt)
                          const meta = CATEGORY_META[cat]
                          const Icon = meta.icon
                          const textTone =
                            evt.severity === 'danger'
                              ? 'text-red-300'
                              : evt.severity === 'warning'
                                ? 'text-amber-300'
                                : evt.severity === 'success'
                                  ? 'text-emerald-300'
                                  : 'text-slate-200'
                          return (
                            <li key={evt.id} className="px-2.5 py-2">
                              <div className="flex items-start gap-2">
                                <Icon
                                  className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                                    evt.severity === 'danger'
                                      ? 'text-red-400'
                                      : evt.severity === 'warning'
                                        ? 'text-amber-400'
                                        : evt.severity === 'success'
                                          ? 'text-emerald-400'
                                          : 'text-slate-400'
                                  }`}
                                  aria-hidden="true"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className={`text-[11px] leading-snug ${textTone}`}>
                                    {evt.text}
                                  </p>
                                  <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[10px] text-slate-400">
                                    <span>{meta.label}</span>
                                    {evt.actorName && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{evt.actorName}</span>
                                      </>
                                    )}
                                    {typeof evt.apCost === 'number' && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono text-amber-300/90 tabular-nums">
                                          {evt.apCost === 0 ? '0 AP' : `-${evt.apCost} AP`}
                                        </span>
                                      </>
                                    )}
                                  </p>
                                </div>
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </section>
                )
              })}
            </div>
          )}
        </div>
      </div>
    )
  }

  if (!compact) {
    return (
      <div className={`flex min-h-0 flex-1 flex-col ${className}`}>
        {groups.length > 0 && (
          <div className="flex items-center justify-between border-b border-[#2A323D] px-5 py-2 text-xs text-slate-400">
            <span className="font-mono tabular-nums">
              {filteredEntries.length} {filteredEntries.length === 1 ? 'action' : 'actions'}
              {' · '}
              {groups.length} {groups.length === 1 ? 'group' : 'groups'}
            </span>
            <button
              type="button"
              onClick={handleToggleAll}
              className="rounded-md px-2 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-[#1E2530] hover:text-slate-100 whitespace-nowrap"
            >
              {allExpanded ? 'Collapse All' : 'Expand All'}
            </button>
          </div>
        )}
        {content}
      </div>
    )
  }

  return (
    <section
      aria-label="Turn history log"
      className={`flex flex-col overflow-hidden rounded-xl border border-[#2A323D] bg-[#161B22]/96 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 border-b border-[#2A323D] px-3.5 py-2.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <History className="h-3.5 w-3.5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
          <h2 className="truncate text-xs font-semibold tracking-wide text-slate-100">
            Turn History
          </h2>
          {entries.length > 0 && (
            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
              ({entries.length})
            </span>
          )}
        </div>
        {groups.length > 0 && (
          <button
            type="button"
            onClick={handleToggleAll}
            className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-300 transition-colors hover:bg-[#1E2530] hover:text-slate-100 whitespace-nowrap"
          >
            {allExpanded ? 'Collapse' : 'Expand'}
          </button>
        )}
      </div>
      {content}
    </section>
  )
}

interface TurnHistoryDrawerProps {
  open: boolean
  onClose: () => void
  entries: EventEntry[]
  currentTurn: number
}

export default function TurnHistoryDrawer({
  open,
  onClose,
  entries,
  currentTurn,
}: TurnHistoryDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 60)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      <button
        type="button"
        tabIndex={open ? 0 : -1}
        aria-label="Close turn history drawer"
        onClick={onClose}
        className={`absolute inset-0 bg-slate-950/65 backdrop-blur-[2px] transition-opacity duration-200 ease-out motion-reduce:transition-none ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Turn history log"
        className={`fixed inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-[#2A323D] bg-[#161B22]/98 shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="cmd-hazard-stripe-h h-1 w-full shrink-0" aria-hidden="true" />
        <header className="flex items-start justify-between gap-3 border-b border-[#2A323D] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold uppercase tracking-wide text-slate-50">
                Turn History
              </h2>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close turn history"
            className="shrink-0 rounded-md border border-[#2A323D] bg-[#0F1319] p-1.5 text-slate-300 transition-colors hover:border-slate-500 hover:bg-[#1E2530] hover:text-slate-50 focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        <TurnHistoryPanel entries={entries} currentTurn={currentTurn} />

        <footer className="flex items-center justify-between border-t border-[#2A323D] bg-[#0F1319]/70 px-5 py-3 text-[11px] text-slate-400">
          <span>
            Press <kbd className="rounded border border-[#2A323D] bg-[#161B22] px-1 font-mono text-[10px] text-slate-300">H</kbd> to toggle
          </span>
          <span>
            <kbd className="rounded border border-[#2A323D] bg-[#161B22] px-1 font-mono text-[10px] text-slate-300">Esc</kbd> to close
          </span>
        </footer>
      </aside>
    </div>
  )
}
