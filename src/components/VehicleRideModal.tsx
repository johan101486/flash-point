import { useEffect, useState } from 'react'
import { Ambulance, HeartHandshake, ShieldAlert, Truck, X } from 'lucide-react'
import { getRoleConfig, VICTIM_LABELS } from '@/shared/constants'
import { getPlayerRole } from '@/shared/engine'
import type {
  AmbulanceSpotId,
  FireEngineSpotId,
  Player,
  VehicleRiderChoice,
  Victim,
} from '@/shared/types'
import { AvatarImg } from './AvatarPicker'

export interface PendingVehicleMove {
  vehicle: 'engine' | 'ambulance'
  spot: FireEngineSpotId | AmbulanceSpotId
  spotLabel: string
  cost: number
  currentSpot: FireEngineSpotId | AmbulanceSpotId
  cells: readonly [number, number]
}

interface VehicleRideModalProps {
  pending: PendingVehicleMove | null
  occupants: Player[]
  activePlayerId: string
  victims: Victim[]
  onConfirm: (riders: VehicleRiderChoice[]) => void
  onCancel: () => void
}

export default function VehicleRideModal({
  pending,
  occupants,
  activePlayerId,
  victims,
  onConfirm,
  onCancel,
}: VehicleRideModalProps) {
  const [choices, setChoices] = useState<Record<string, { riding: boolean; slot: 0 | 1 }>>({})

  useEffect(() => {
    if (!pending) {
      setChoices({})
      return
    }
    const next: Record<string, { riding: boolean; slot: 0 | 1 }> = {}
    for (const occ of occupants) {
      const idx = pending.cells.indexOf(occ.location)
      next[occ.id] = {
        riding: true,
        slot: idx === 1 ? 1 : 0,
      }
    }
    setChoices(next)
  }, [pending?.vehicle, pending?.spot, pending?.currentSpot]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!pending) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        onCancel()
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [pending, onCancel])

  if (!pending) return null

  const isEngine = pending.vehicle === 'engine'
  const Icon = isEngine ? Truck : Ambulance

  const getOccupantChoice = (occ: Player, lockedOn: boolean) => {
    const idx = pending.cells.indexOf(occ.location)
    const fallbackSlot: 0 | 1 = idx === 1 ? 1 : 0
    const saved = choices[occ.id]
    return {
      riding: lockedOn ? true : (saved?.riding ?? true),
      slot: saved?.slot ?? fallbackSlot,
    }
  }

  let ridingCount = 0
  let stayingCount = 0
  for (const occ of occupants) {
    const lockedOn = isEngine && occ.id === activePlayerId
    if (getOccupantChoice(occ, lockedOn).riding) ridingCount += 1
    else stayingCount += 1
  }

  const handleConfirm = () => {
    const riders: VehicleRiderChoice[] = []
    for (const occ of occupants) {
      const lockedOn = isEngine && occ.id === activePlayerId
      const choice = getOccupantChoice(occ, lockedOn)
      if (choice.riding) {
        riders.push({ playerId: occ.id, slot: choice.slot })
      }
    }
    onConfirm(riders)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vehicle-ride-title"
      onClick={onCancel}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1116]/80 p-3 backdrop-blur-sm sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-xl border bg-[#161B22] shadow-2xl shadow-black/70 ${
          isEngine ? 'border-red-500/55' : 'border-sky-400/55'
        }`}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#2A323D] bg-[#0F1319] px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Icon
                className={`h-4 w-4 shrink-0 ${isEngine ? 'text-red-400' : 'text-sky-400'}`}
                aria-hidden="true"
              />
              <h2
                id="vehicle-ride-title"
                className="font-display text-base font-bold uppercase tracking-wider text-slate-50"
              >
                {isEngine ? 'Drive Fire Engine' : 'Radio Ambulance'} → {pending.spotLabel}
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Cost:{' '}
              <span className="font-mono font-semibold text-amber-300 tabular-nums">
                {pending.cost} AP
              </span>
              {' · '}
              {isEngine
                ? 'Choose which passengers ride along or stay behind.'
                : 'Anyone on the Ambulance (including the radio caller) may stay behind.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel vehicle move"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-transparent text-slate-300 transition-colors hover:border-[#2A323D] hover:bg-[#1E2530] hover:text-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Occupant list */}
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3.5">
          {occupants.map((occ) => {
            const isActive = occ.id === activePlayerId
            const lockedOn = isEngine && isActive
            const roleLabel = getRoleConfig(getPlayerRole(occ)).shortLabel
            const choice = getOccupantChoice(occ, lockedOn)
            const carriedVictim =
              occ.carriedVictimId !== null
                ? victims.find((v) => v.id === occ.carriedVictimId) ?? null
                : null
            const ledVictim =
              (occ.ledVictimId ?? null) !== null
                ? victims.find((v) => v.id === occ.ledVictimId) ?? null
                : null
            const hasVictim = Boolean(carriedVictim || ledVictim)

            return (
              <div
                key={occ.id}
                className={`flex flex-col gap-2 rounded-lg border px-3 py-2.5 transition-colors ${
                  choice.riding
                    ? isEngine
                      ? 'border-red-400/45 bg-[#0F1319]'
                      : 'border-sky-400/45 bg-[#0F1319]'
                    : 'border-[#2A323D] bg-[#0F1319]/60 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <AvatarImg
                      src={occ.avatar}
                      alt={occ.name}
                      showRim={false}
                      className={`h-8 w-8 shrink-0 border ${
                        choice.riding
                          ? isEngine
                            ? 'border-red-400/80'
                            : 'border-sky-400/80'
                          : 'border-[#2A323D] grayscale-[30%]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate font-display text-sm font-bold text-slate-50">
                          {occ.name}
                        </span>
                        <span className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
                          {lockedOn
                            ? 'Driver'
                            : isActive && !isEngine
                              ? 'You · Radio Caller'
                              : roleLabel}
                        </span>
                      </div>

                      {(hasVictim || occ.carriedHazmat) && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {carriedVictim && (
                            <span className="inline-flex items-center gap-1 rounded border border-emerald-400/50 bg-emerald-500/15 px-1.5 py-px text-[10px] font-medium text-emerald-200">
                              <HeartHandshake className="h-3 w-3" aria-hidden="true" />
                              Carrying {VICTIM_LABELS[carriedVictim.kind]}
                            </span>
                          )}
                          {ledVictim && (
                            <span className="inline-flex items-center gap-1 rounded border border-teal-400/50 bg-teal-500/15 px-1.5 py-px text-[10px] font-medium text-teal-200">
                              <HeartHandshake className="h-3 w-3" aria-hidden="true" />
                              Leading {VICTIM_LABELS[ledVictim.kind]}
                            </span>
                          )}
                          {occ.carriedHazmat && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-px text-[10px] font-medium text-amber-200">
                              <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                              Hazmat
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {lockedOn ? (
                    <span className="shrink-0 rounded border border-red-400/60 bg-red-500/20 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-red-100">
                      Must ride
                    </span>
                  ) : (
                    <div
                      role="group"
                      aria-label={`Ride or stay choice for ${occ.name}`}
                      className="inline-flex shrink-0 overflow-hidden rounded-md border border-[#2A323D] bg-[#161B22]"
                    >
                      <button
                        type="button"
                        aria-pressed={choice.riding}
                        onClick={() =>
                          setChoices((prev) => ({
                            ...prev,
                            [occ.id]: { ...choice, riding: true },
                          }))
                        }
                        className={`px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition-colors ${
                          choice.riding
                            ? isEngine
                              ? 'bg-red-500/30 text-red-50'
                              : 'bg-sky-500/30 text-sky-50'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Ride
                      </button>
                      <button
                        type="button"
                        aria-pressed={!choice.riding}
                        onClick={() =>
                          setChoices((prev) => ({
                            ...prev,
                            [occ.id]: { ...choice, riding: false },
                          }))
                        }
                        className={`border-l border-[#2A323D] px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition-colors ${
                          !choice.riding
                            ? 'bg-amber-500/25 text-amber-100'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        Stay
                      </button>
                    </div>
                  )}
                </div>

                {choice.riding && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2A323D]/70 pt-2">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-300">
                      <span>Landing bay:</span>
                      <div
                        role="group"
                        aria-label={`Destination bay for ${occ.name}`}
                        className="inline-flex overflow-hidden rounded border border-[#2A323D] bg-[#161B22]"
                      >
                        {([0, 1] as const).map((slot) => (
                          <button
                            key={slot}
                            type="button"
                            aria-pressed={choice.slot === slot}
                            onClick={() =>
                              setChoices((prev) => ({
                                ...prev,
                                [occ.id]: { riding: true, slot },
                              }))
                            }
                            className={`px-2 py-0.5 font-mono text-[10px] font-bold transition-colors ${
                              slot === 1 ? 'border-l border-[#2A323D]' : ''
                            } ${
                              choice.slot === slot
                                ? isEngine
                                  ? 'bg-red-500/30 text-red-50'
                                  : 'bg-sky-500/30 text-sky-50'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {slot === 0 ? 'A' : 'B'}
                          </button>
                        ))}
                      </div>
                    </div>

                    {!isEngine && hasVictim && (
                      <span className="text-[10px] font-semibold text-emerald-300">
                        Rescues victim on arrival
                      </span>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2A323D] bg-[#0F1319] px-4 py-2.5">
          <span className="text-xs text-slate-400 tabular-nums">
            {ridingCount} riding · {stayingCount} staying
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="inline-flex h-8 items-center justify-center rounded-md border border-[#2A323D] bg-[#161B22] px-3 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E2530] hover:text-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className={`inline-flex h-8 items-center justify-center rounded-md px-3.5 font-display text-xs font-bold uppercase tracking-wider text-slate-950 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 tabular-nums ${
                isEngine
                  ? 'bg-red-400 hover:bg-red-300'
                  : 'bg-sky-400 hover:bg-sky-300'
              }`}
            >
              {isEngine ? 'Drive Engine' : 'Move Ambulance'} ({pending.cost} AP)
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
