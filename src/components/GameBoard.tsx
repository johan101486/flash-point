import { useEffect, useRef, useState } from 'react'
import {
  Ambulance,
  BellOff,
  Check,
  Cloud,
  DoorClosed,
  DoorOpen,
  Droplets,
  Flame,
  Footprints,
  HelpCircle,
  Radio,
  ScanEye,
  Siren,
  Waves,
} from 'lucide-react'
import {
  AMBULANCE_CELLS,
  AP_COSTS,
  getAmbulanceSpotConfig,
  getAmbulanceSpotsForMap,
  getBoardDims,
  getCellFloor,
  getEngineSpotConfig,
  getEngineSpotsForMap,
  getStaircaseLabel,
  getStaircasePair,
  isCellInQuadrant,
  isTwoStoryMap,
  TWO_STORY_FLOOR_SIZE,
  VICTIM_LABELS,
} from '@/shared/constants'
import {
  boundaryKey,
  canDamageWall,
  canExtinguishCell,
  canRepairWall,
  canToggleDoor,
  getCellActionPreview,
  getChopApCost,
  getCommandBudget,
  getDeckGunApCost,
  getDeckGunBlockReason,
  getExteriorEdgeLabel,
  getExtinguishBudget,
  getExtinguishCosts,
  getLadderMoveDestinations,
  getLobbyTransitDestinations,
  getMoveApCost,
  getMoveBudget,
  getPendingVehiclePlacement,
  getPlayerRole,
  hasPortableLadderAt,
  isAdjacent,
  isBoundaryAdjacentToCell,
  isElevatorCell,
  isElevatorDestroyed,
  isElevatorInLobby,
  isInsideBuilding,
  isLegalMoveCell,
  isPassable,
  isRestrictedCell,
  isValidStartingCell,
} from '@/shared/engine'
import {
  getStepCellBadgeLabel,
  isExplosivePhase,
  type StepHighlightOverlay,
} from '@/shared/resolution'
import { playSound } from '@/lib/audio'
import { loadMuted } from '@/lib/storage'
import type { Boundary, GameAction, RoomState, Victim } from '@/shared/types'
import { AvatarImg } from './AvatarPicker'
import BoardRoomsLayer, { getRoomLabelForCell } from './BoardRoomsLayer'
import TooltipWrapper from './TooltipWrapper'

export type InteractionMode = 'auto' | 'extinguish-1' | 'extinguish-2' | 'scan' | 'deckgun'

export interface GameBoardProps {
  room: RoomState
  isMyTurn: boolean
  onAction: (action: GameAction) => void
  mode?: InteractionMode
  onModeChange?: (mode: InteractionMode) => void
  commandTargetId?: string | null
  onCommandDone?: () => void
  onSwitchTo2D?: () => void
  stepHighlight?: StepHighlightOverlay | null
  recapFocusCells?: number[] | null
  interactionLocked?: boolean
  hideToolbar?: boolean
  hideLegend?: boolean
  fitViewport?: boolean
  reticleCell?: number | null
  reticleTone?: 'danger' | 'fire' | 'warning' | 'smoke' | null
  floor?: 0 | 1
}

function VictimToken({
  victim,
  clickable,
  extraCount = 0,
  onClick,
}: {
  victim: Victim
  clickable: boolean
  extraCount?: number
  onClick: () => void
}) {
  const [imgError, setImgError] = useState(false)
  const isUnrevealed = victim.status === 'unrevealed'
  const src = isUnrevealed ? '/images/victims/unrevealed.jpg' : `/images/victims/${victim.kind}.jpg`
  const label = isUnrevealed ? 'Unrevealed point of interest' : VICTIM_LABELS[victim.kind]
  const isCarried = victim.carriedBy !== null
  const isLed = (victim.ledBy ?? null) !== null

  useEffect(() => {
    setImgError(false)
  }, [src])

  if (isUnrevealed) {
    return (
      <div
        title={label}
        className="pointer-events-none absolute right-0.5 bottom-0.5 z-20 flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-amber-300/90 bg-slate-950 shadow-[0_3px_10px_rgba(0,0,0,0.75)] ring-1 ring-amber-500/40"
      >
        {imgError ? (
          <HelpCircle className="h-5 w-5 text-amber-300" aria-hidden="true" />
        ) : (
          <img
            src={src}
            alt={label}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full scale-[1.06] object-cover"
          />
        )}
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      title={
        isLed
          ? `Stop leading treated ${label}`
          : isCarried
            ? `Drop ${label}`
            : `Pick up ${label}`
      }
      aria-label={
        isLed
          ? `Stop leading treated ${label}`
          : isCarried
            ? `Drop ${label}`
            : `Pick up ${label}`
      }
      className={`absolute right-0.5 bottom-0.5 z-20 h-9 w-9 overflow-hidden rounded-full border-2 bg-slate-950 shadow-[0_3px_10px_rgba(0,0,0,0.78)] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-amber-300 ${
        isCarried
          ? 'border-emerald-400 ring-2 ring-emerald-400/55'
          : isLed
            ? 'border-teal-300 ring-2 ring-teal-300/60 border-dashed'
            : clickable
              ? 'border-amber-300 ring-1 ring-amber-400/55 hover:scale-110'
              : 'border-amber-200/75 hover:scale-105'
      }`}
    >
      {imgError ? (
        <span className="flex h-full w-full items-center justify-center bg-emerald-800 text-[10px] font-bold text-white">
          {label.slice(0, 2)}
        </span>
      ) : (
        <img
          src={src}
          alt={label}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full scale-[1.06] object-cover"
        />
      )}
      {victim.treated && (
        <span
          title={isLed ? 'Treated (being led)' : 'Treated (1 AP carry or lead free)'}
          className={`absolute right-0 bottom-0 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-slate-950 text-slate-950 shadow ${
            isLed ? 'bg-teal-300' : 'bg-emerald-400'
          }`}
        >
          <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
        </span>
      )}
      {extraCount > 0 && (
        <span
          title={`${extraCount + 1} victims on this square`}
          className="absolute top-0 left-0 flex h-3.5 min-w-3.5 items-center justify-center rounded-full border border-slate-950 bg-amber-300 px-0.5 text-[8px] font-black leading-none text-slate-950 shadow"
        >
          +{extraCount}
        </span>
      )}
    </button>
  )
}

function HotSpotMarker() {
  const [imgError, setImgError] = useState(false)
  return (
    <div
      title="Hot spot — triggers a bonus fire advance when rolled"
      aria-hidden="true"
      className="pointer-events-none absolute bottom-0.5 left-0.5 z-10 flex items-center gap-0.5"
    >
      <span className="flex h-5 w-5 items-center justify-center overflow-hidden rounded-full border border-orange-300/90 bg-slate-950/90 shadow-md">
        {imgError ? (
          <Flame className="h-3 w-3 text-orange-400" />
        ) : (
          <img
            src="/images/tokens/hotspot.jpg"
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full scale-[1.08] object-cover"
          />
        )}
      </span>
      <span className="rounded border border-orange-300/70 bg-slate-950/90 px-1 py-px text-[8px] font-bold uppercase leading-none tracking-wide text-orange-200 shadow">
        Hot
      </span>
    </div>
  )
}

function HazmatToken({ clickable, onClick }: { clickable: boolean; onClick: () => void }) {
  const [imgError, setImgError] = useState(false)
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      title={clickable ? 'Pick up Hazmat barrel (2 AP carry)' : 'Hazmat barrel — explodes if reached by fire'}
      aria-label={clickable ? 'Pick up Hazmat barrel' : 'Hazmat barrel'}
      className={`absolute top-0.5 left-0.5 z-20 h-7 w-7 overflow-hidden rounded-full border-2 bg-slate-950 shadow-[0_2px_8px_rgba(0,0,0,0.8)] transition-transform duration-150 focus-visible:outline-2 focus-visible:outline-amber-300 ${
        clickable
          ? 'border-amber-300 ring-1 ring-amber-400/70 hover:scale-110'
          : 'border-amber-500/80'
      }`}
    >
      {imgError ? (
        <span className="flex h-full w-full items-center justify-center bg-amber-900 text-[8px] font-bold text-amber-200">
          HZ
        </span>
      ) : (
        <img
          src="/images/tokens/hazmat_barrel.jpg"
          alt="Hazmat barrel"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="h-full w-full scale-[1.08] object-cover"
        />
      )}
    </button>
  )
}

function FalseAlarmRevealToken() {
  const [imgError, setImgError] = useState(false)
  return (
    <div
      aria-hidden="true"
      className="animate-false-alarm pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-0.5"
    >
      <div className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border-2 border-slate-300/90 bg-slate-950 shadow-[0_4px_14px_rgba(0,0,0,0.8)]">
        {imgError ? (
          <BellOff className="h-4 w-4 text-slate-200" />
        ) : (
          <img
            src="/images/victims/falseAlarm.jpg"
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full scale-[1.06] object-cover"
          />
        )}
      </div>
      <span className="rounded bg-slate-950/92 px-1 py-px text-[8px] font-semibold tracking-wide text-slate-100 shadow">
        False alarm
      </span>
    </div>
  )
}

function FireToken({ cellNum }: { cellNum: number }) {
  const [imgError, setImgError] = useState(false)
  const delay = -((cellNum * 0.73) % 3.8)
  const duration = 3.6 + ((cellNum * 7) % 5) * 0.2

  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {imgError ? (
        <span
          className="animate-flame flex h-8 w-8 items-center justify-center"
          style={{ animationDelay: `${delay.toFixed(2)}s`, animationDuration: `${duration.toFixed(2)}s` }}
        >
          <Flame className="h-7 w-7 text-orange-400 drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]" />
        </span>
      ) : (
        <img
          src="/images/hazards/fire.png"
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          style={{ animationDelay: `${delay.toFixed(2)}s`, animationDuration: `${duration.toFixed(2)}s` }}
          className="animate-flame h-[84%] w-[84%] select-none object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.45)]"
        />
      )}
    </span>
  )
}

function SmokeToken({ cellNum }: { cellNum: number }) {
  const [imgError, setImgError] = useState(false)
  const delay = -((cellNum * 0.43) % 3.2)
  const duration = 2.9 + ((cellNum * 11) % 7) * 0.14
  const wispDelay = -((cellNum * 0.67) % 4.1)

  if (imgError) {
    return (
      <span aria-hidden="true" className="pointer-events-none flex h-9 w-9 items-center justify-center">
        <Cloud className="animate-smoke h-7 w-7 text-slate-200 drop-shadow-sm" />
      </span>
    )
  }

  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 flex items-center justify-center">
      {/* Counter-drifting wispy secondary smoke layer */}
      <img
        src="/images/hazards/smoke.png"
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        style={{ animationDelay: `${wispDelay.toFixed(2)}s` }}
        className="animate-smoke-wisp absolute h-[92%] w-[92%] select-none object-contain"
      />
      {/* Primary oil-painted billowing smoke plume */}
      <img
        src="/images/hazards/smoke.png"
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        style={{ animationDelay: `${delay.toFixed(2)}s`, animationDuration: `${duration.toFixed(2)}s` }}
        className="animate-smoke relative h-[96%] w-[96%] select-none object-contain drop-shadow-[0_2px_6px_rgba(15,23,42,0.45)]"
      />
    </span>
  )
}

function BoundaryEdge({
  boundary,
  orientation,
  interactive,
  chopCost = 2,
  isCommandDoor = false,
  isRepairWall = false,
  isDestroyedElevator = false,
  elevatorInLobby = false,
  stepHighlighted = false,
  onClick,
}: {
  boundary: Boundary
  orientation: 'east' | 'south'
  interactive: boolean
  chopCost?: number
  isCommandDoor?: boolean
  isRepairWall?: boolean
  isDestroyedElevator?: boolean
  elevatorInLobby?: boolean
  stepHighlighted?: boolean
  onClick: () => void
}) {
  const isEast = orientation === 'east'

  if (boundary.kind === 'wall' && boundary.isWindow) {
    const basePos = isEast
      ? 'top-[6%] bottom-[6%] -right-[9px] w-[18px]'
      : 'left-[6%] right-[6%] -bottom-[9px] h-[18px]'
    const visual =
      boundary.status === 0
        ? 'border border-sky-200/95 shadow-[0_1px_5px_rgba(2,132,199,0.55)]'
        : boundary.status === 1
          ? 'bg-sky-950/30 border border-dashed border-sky-300/90'
          : 'bg-stone-900/25 border border-dashed border-sky-400/55'
    const label =
      boundary.status === 0
        ? 'Closed window (1-hit wall) — click to open (1 AP)'
        : boundary.status === 1
          ? 'Open window (1-hit wall) — click to close (1 AP)'
          : 'Destroyed window'

    return (
      <button
        type="button"
        disabled={boundary.status === 2}
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
        title={label}
        aria-label={label}
        className={`group/edge absolute z-30 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-sky-300 ${basePos} ${
          interactive ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <span
          className={`relative block rounded-[2px] transition-all ${
            isEast ? 'h-full w-[8px]' : 'h-[8px] w-full'
          } ${visual} ${
            stepHighlighted
              ? 'ring-[3px] ring-red-400 shadow-[0_0_12px_rgba(248,113,113,0.95)]'
              : interactive
                ? 'ring-2 ring-sky-300'
                : ''
          }`}
          style={
            boundary.status === 0
              ? {
                  backgroundImage:
                    'repeating-linear-gradient(135deg, #38bdf8 0px, #38bdf8 3px, #1d4ed8 3px, #1d4ed8 6px)',
                }
              : undefined
          }
        />
        {interactive && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 rounded border bg-slate-950/95 px-1.5 py-px font-mono text-[10px] font-semibold leading-tight whitespace-nowrap opacity-0 shadow transition-opacity group-hover/edge:opacity-100 group-focus-visible/edge:opacity-100 ${
              isCommandDoor
                ? 'border-sky-300/80 text-sky-100'
                : 'border-sky-400/80 text-sky-200'
            }`}
          >
            {isCommandDoor ? 'Cmd 1' : boundary.status === 0 ? 'Open 1' : 'Close 1'}
          </span>
        )}
      </button>
    )
  }

  if (boundary.kind === 'wall') {
    const wallType = boundary.wallType ?? 'standard'
    const isReinforced = wallType === 'reinforced'
    const isLight = wallType === 'light'
    const isShared = wallType === 'shared'
    const basePos = isEast
      ? 'top-0 bottom-0 -right-[7px] w-[14px]'
      : 'left-0 right-0 -bottom-[7px] h-[14px]'

    const visual = isReinforced
      ? 'bg-slate-950 border-2 border-slate-500 shadow-[0_1px_4px_rgba(0,0,0,0.85)]'
      : isShared
        ? boundary.status === 0
          ? 'bg-slate-900 border border-amber-200/75 shadow-[0_1px_4px_rgba(0,0,0,0.7)]'
          : boundary.status === 1
            ? 'bg-stone-800 border border-amber-500/85 shadow-[0_1px_3px_rgba(0,0,0,0.65)]'
            : 'bg-slate-950/85 border border-dashed border-amber-300/70'
        : isLight
          ? boundary.status === 0
            ? 'bg-cyan-200 border border-cyan-600 shadow-[0_1px_4px_rgba(0,0,0,0.5)]'
            : 'bg-cyan-900/25 border border-dashed border-cyan-300/65'
          : boundary.status === 0
            ? 'bg-stone-100 border border-stone-400/90 shadow-[0_1px_4px_rgba(0,0,0,0.55)]'
            : boundary.status === 1
              ? 'bg-amber-600 border border-amber-950/90 shadow-[0_1px_3px_rgba(0,0,0,0.55)]'
              : 'bg-stone-900/25 border border-dashed border-stone-300/65'

    const label = isReinforced
      ? 'Reinforced wall — cannot be damaged or destroyed'
      : isRepairWall
        ? 'Damaged wall — click to repair (2 AP)'
        : isShared
          ? boundary.status === 0
            ? `Shared party wall (impassable even if destroyed) — click to damage (${chopCost} AP)`
            : boundary.status === 1
              ? `Damaged shared wall (impassable) — click to breach (${chopCost} AP)`
              : 'Destroyed shared wall (still impassable)'
          : isLight
            ? boundary.status === 0
              ? `Light wall (1-hit breach) — click to destroy (${chopCost} AP)`
              : 'Destroyed light wall'
            : boundary.status === 0
              ? `Intact wall — click to damage (${chopCost} AP)`
              : boundary.status === 1
                ? `Damaged wall — click to breach (${chopCost} AP)`
                : 'Destroyed wall'

    return (
      <button
        type="button"
        disabled={isReinforced || (boundary.status === 2 && !isRepairWall)}
        onClick={(e) => {
          e.stopPropagation()
          onClick()
        }}
        title={label}
        aria-label={label}
        className={`group/edge absolute z-30 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-amber-300 ${basePos} ${
          interactive ? 'cursor-pointer' : 'cursor-default'
        }`}
      >
        <span
          className={`relative block rounded-[2px] transition-all ${
            isEast
              ? isReinforced
                ? 'h-full w-[9px]'
                : 'h-full w-[7px]'
              : isReinforced
                ? 'h-[9px] w-full'
                : 'h-[7px] w-full'
          } ${visual} ${
            stepHighlighted
              ? 'ring-[3px] ring-red-400 shadow-[0_0_12px_rgba(248,113,113,0.95)]'
              : interactive
                ? isRepairWall
                  ? 'ring-2 ring-emerald-400 group-hover/edge:bg-emerald-300'
                  : 'ring-2 ring-amber-400 group-hover/edge:bg-amber-200'
                : ''
          }`}
        >
          {boundary.status === 1 && !isReinforced && (
            <span
              aria-hidden="true"
              className={`absolute inset-0 ${
                isEast
                  ? 'bg-[repeating-linear-gradient(180deg,transparent_0px,transparent_7px,rgba(28,25,23,0.78)_7px,rgba(28,25,23,0.78)_10px)]'
                  : 'bg-[repeating-linear-gradient(90deg,transparent_0px,transparent_7px,rgba(28,25,23,0.78)_7px,rgba(28,25,23,0.78)_10px)]'
              }`}
            />
          )}
          {isShared && boundary.status === 2 && (
            <span
              aria-hidden="true"
              className={`absolute inset-0 ${
                isEast
                  ? 'bg-[repeating-linear-gradient(180deg,rgba(251,191,36,0.45)_0px,rgba(251,191,36,0.45)_3px,transparent_3px,transparent_7px)]'
                  : 'bg-[repeating-linear-gradient(90deg,rgba(251,191,36,0.45)_0px,rgba(251,191,36,0.45)_3px,transparent_3px,transparent_7px)]'
              }`}
            />
          )}
        </span>
        {interactive && (
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded border bg-slate-950/95 px-1.5 py-px font-mono text-[10px] font-semibold leading-tight whitespace-nowrap opacity-0 shadow transition-opacity group-hover/edge:opacity-100 group-focus-visible/edge:opacity-100 ${
              isRepairWall
                ? 'border-emerald-400/80 text-emerald-200'
                : 'border-amber-400/80 text-amber-200'
            }`}
          >
            {isRepairWall ? 'Repair 2' : `${chopCost} AP`}
          </span>
        )}
      </button>
    )
  }

  // Board-game style doorway & circular hinge badge (plus High Rise Elevator door support)
  const isElevatorDoor = Boolean(boundary.isElevatorDoor)
  const doorCostLabel = isElevatorDoor ? '2 AP' : '1 AP'
  const basePos = isEast
    ? 'top-[12%] bottom-[12%] -right-[11px] w-[22px]'
    : 'left-[12%] right-[12%] -bottom-[11px] h-[22px]'
  const thresholdBar = isDestroyedElevator
    ? 'bg-red-950/90 border border-red-400/80'
    : boundary.status === 0
      ? isElevatorDoor
        ? 'bg-indigo-700 border border-cyan-200 shadow-sm'
        : 'bg-amber-800 border border-stone-100 shadow-sm'
      : boundary.status === 1
        ? isElevatorDoor
          ? 'bg-cyan-100/90 border border-dashed border-indigo-700/85'
          : 'bg-stone-100/85 border border-dashed border-emerald-700/80'
        : 'bg-stone-900/25 border border-dotted border-stone-400/70'

  const label = isDestroyedElevator
    ? 'Destroyed elevator door — shaft permanently on fire'
    : isElevatorDoor
      ? boundary.status === 0
        ? `Closed elevator door (in Lobby) — click to call car to floor (${doorCostLabel})`
        : boundary.status === 1
          ? `Open elevator door (on floor) — click to close & send to Lobby (${doorCostLabel})`
          : 'Destroyed elevator door'
      : boundary.status === 0
        ? 'Closed door — click to open (1 AP)'
        : boundary.status === 1
          ? 'Open door — click to close (1 AP)'
          : 'Destroyed door'

  return (
    <button
      type="button"
      disabled={boundary.status === 2 || isDestroyedElevator}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
      title={label}
      aria-label={label}
      className={`group/edge absolute z-30 flex items-center justify-center focus-visible:outline-2 focus-visible:outline-amber-300 ${basePos} ${
        interactive ? 'cursor-pointer' : 'cursor-default'
      }`}
    >
      <span
        className={`block rounded-[2px] transition-all ${
          isEast ? 'h-full w-[7px]' : 'h-[7px] w-full'
        } ${thresholdBar} ${
          stepHighlighted
            ? 'ring-[3px] ring-red-400 shadow-[0_0_12px_rgba(248,113,113,0.95)]'
            : interactive
              ? isElevatorDoor
                ? 'ring-2 ring-cyan-300'
                : 'ring-2 ring-emerald-400'
              : ''
        }`}
      />
      <span
        aria-hidden="true"
        className={`absolute flex h-5 w-5 items-center justify-center rounded-full border shadow-md transition-transform ${
          isDestroyedElevator
            ? 'border-red-300 bg-red-950 text-red-200'
            : isElevatorDoor
              ? elevatorInLobby
                ? 'border-cyan-200 bg-indigo-900 text-cyan-100'
                : 'border-indigo-700 bg-cyan-50 text-indigo-800'
              : boundary.status === 0
                ? 'border-stone-700 bg-stone-50 text-amber-800'
                : boundary.status === 1
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-700'
                  : 'border-stone-600 bg-stone-800/80 text-stone-400'
        } ${
          interactive
            ? isElevatorDoor
              ? 'ring-2 ring-cyan-300/90 group-hover/edge:scale-110'
              : 'ring-2 ring-emerald-400/90 group-hover/edge:scale-110'
            : ''
        }`}
      >
        {boundary.status === 0 ? (
          <DoorClosed className="h-3 w-3" />
        ) : (
          <DoorOpen className="h-3 w-3" />
        )}
      </span>
      {interactive && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 rounded border bg-slate-950/95 px-1.5 py-px font-mono text-[10px] font-semibold leading-tight whitespace-nowrap opacity-0 shadow transition-opacity group-hover/edge:opacity-100 group-focus-visible/edge:opacity-100 ${
            isCommandDoor
              ? 'border-sky-300/80 text-sky-100'
              : isElevatorDoor
                ? 'border-cyan-300/80 text-cyan-100'
                : 'border-emerald-400/80 text-emerald-200'
          }`}
        >
          {isCommandDoor ? 'Cmd 1' : isElevatorDoor ? `Elev ${doorCostLabel}` : doorCostLabel}
        </span>
      )}
    </button>
  )
}

export default function GameBoard({
  room,
  isMyTurn,
  onAction,
  mode: controlledMode,
  onModeChange,
  commandTargetId = null,
  onCommandDone,
  stepHighlight = null,
  recapFocusCells = null,
  interactionLocked = false,
  hideToolbar = false,
  hideLegend = false,
  fitViewport = false,
  reticleCell = null,
  reticleTone = null,
  floor = 0,
}: GameBoardProps) {
  const [internalMode, setInternalMode] = useState<InteractionMode>('auto')
  const [hoveredPlaceSpot, setHoveredPlaceSpot] = useState<string | null>(null)
  const [falseAlarmFlashes, setFalseAlarmFlashes] = useState<Record<number, number>>({})
  const [fittedWidth, setFittedWidth] = useState<number | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const prevVictimsRef = useRef<Map<number, { status: Victim['status']; location: number | null }>>(new Map())
  const flashTimersRef = useRef<number[]>([])

  const isTwoStory = isTwoStoryMap(room.mapId)
  const dims = getBoardDims(room.mapId)
  const boardCols = dims.cols
  const boardRows = dims.rows
  const floorIndex: 0 | 1 = isTwoStory ? floor : 0
  const cellOffset = isTwoStory ? floorIndex * TWO_STORY_FLOOR_SIZE : 0
  const floorCellCount = boardCols * boardRows
  const cellW = 100 / boardCols
  const cellH = 100 / boardRows
  const floorBadge = isTwoStory
    ? `${room.mapId === 'villa' ? 'A' : 'B'}${floorIndex + 1}`
    : null

  useEffect(() => {
    if (!fitViewport) {
      setFittedWidth(null)
      return
    }
    const el = stageRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const aspect = boardCols / boardRows
    const updateSize = () => {
      const availW = el.clientWidth
      const availH = el.clientHeight
      if (availW <= 0 || availH <= 0) return
      // Reserve frame padding + border (16px) so the board never clips
      const pad = 16
      const maxW = Math.max(240, availW - pad)
      const maxH = Math.max(180, availH - pad)
      const w = Math.floor(Math.min(maxW, maxH * aspect))
      setFittedWidth(w)
    }
    updateSize()
    const observer = new ResizeObserver(updateSize)
    observer.observe(el)
    return () => observer.disconnect()
  }, [fitViewport, boardCols, boardRows])

  useEffect(() => {
    return () => {
      for (const id of flashTimersRef.current) window.clearTimeout(id)
      flashTimersRef.current = []
    }
  }, [])

  useEffect(() => {
    const prev = prevVictimsRef.current
    const newlyRevealed: number[] = []

    if (room.phase === 'waiting' || room.revision <= 1) {
      for (const id of flashTimersRef.current) window.clearTimeout(id)
      flashTimersRef.current = []
      setFalseAlarmFlashes({})
    } else {
      for (const victim of room.victims) {
        const old = prev.get(victim.id)
        if (old && old.status === 'unrevealed' && victim.status === 'falseAlarm' && old.location !== null) {
          newlyRevealed.push(old.location)
        }
      }
    }

    const nextMap = new Map<number, { status: Victim['status']; location: number | null }>()
    for (const victim of room.victims) {
      nextMap.set(victim.id, { status: victim.status, location: victim.location })
    }
    prevVictimsRef.current = nextMap

    if (newlyRevealed.length === 0) return
    const stamp = Date.now()
    setFalseAlarmFlashes((curr) => {
      const updated = { ...curr }
      for (const cell of newlyRevealed) updated[cell] = stamp
      return updated
    })
    const timer = window.setTimeout(() => {
      flashTimersRef.current = flashTimersRef.current.filter((id) => id !== timer)
      setFalseAlarmFlashes((curr) => {
        const updated = { ...curr }
        for (const cell of newlyRevealed) {
          if (updated[cell] === stamp) delete updated[cell]
        }
        return updated
      })
    }, 2250)
    flashTimersRef.current.push(timer)
  }, [room.victims, room.phase, room.revision])

  const [rejectedCell, setRejectedCell] = useState<number | null>(null)
  const rejectTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (rejectTimerRef.current !== null) window.clearTimeout(rejectTimerRef.current)
    }
  }, [])

  const triggerReject = (cellNum: number) => {
    playSound('error', loadMuted())
    setRejectedCell(cellNum)
    if (rejectTimerRef.current !== null) window.clearTimeout(rejectTimerRef.current)
    rejectTimerRef.current = window.setTimeout(() => {
      setRejectedCell(null)
      rejectTimerRef.current = null
    }, 260)
  }

  const mode = controlledMode ?? internalMode
  const setMode = (next: InteractionMode) => {
    setInternalMode(next)
    onModeChange?.(next)
  }
  const activePlayer = room.players[room.currentPlayerIndex]
  const activeRole = activePlayer ? getPlayerRole(activePlayer) : null
  const isExperienced = room.ruleset === 'experienced'
  const pendingVehicle =
    isExperienced && room.phase === 'playing' ? getPendingVehiclePlacement(room) : null
  const needsPlacement = Boolean(!pendingVehicle && activePlayer && activePlayer.location === -1)
  const chopCost = activePlayer ? getChopApCost(room, activePlayer) : 2
  const extCosts = activePlayer ? getExtinguishCosts(room, activePlayer) : { smoke: 1, fireToSmoke: 1, removeFire: 2 }
  const commandTarget =
    isExperienced && activeRole === 'captain' && commandTargetId
      ? room.players.find((p) => p.id === commandTargetId && p.id !== activePlayer?.id) ?? null
      : null
  const commandBudget = activePlayer ? getCommandBudget(room, activePlayer) : 0

  const isHighRise = room.mapId === 'highrise'
  const isBrownstone = room.mapId === 'brownstone'
  const isEngineer = isExperienced && activeRole === 'engineer'
  const isKnockedDown = Boolean(activePlayer?.knockedDown)
  const mapEngineSpots = getEngineSpotsForMap(room.mapId)
  const mapAmbulanceSpots = getAmbulanceSpotsForMap(room.mapId)
  const engineConfig =
    isExperienced && room.vehicles.engineSpot
      ? getEngineSpotConfig(room.vehicles.engineSpot, room.mapId)
      : null
  const ambulanceConfig =
    isExperienced && room.vehicles.ambulanceSpot && !isHighRise
      ? getAmbulanceSpotConfig(room.vehicles.ambulanceSpot, room.mapId)
      : null
  const engineCells: readonly number[] = engineConfig ? engineConfig.cells : []
  const ambulanceCells: readonly number[] = ambulanceConfig
    ? ambulanceConfig.cells
    : isExperienced
      ? []
      : AMBULANCE_CELLS
  const hoveredEngineSpotCfg =
    pendingVehicle === 'engine' && isMyTurn && hoveredPlaceSpot
      ? mapEngineSpots.find((s) => s.id === hoveredPlaceSpot) ?? null
      : null
  const pendingShot = isExperienced ? room.pendingDeckGun ?? null : null
  const lobbyDestinations = new Set(
    isHighRise && isMyTurn && activePlayer && !pendingVehicle && !commandTarget
      ? getLobbyTransitDestinations(room, activePlayer)
      : [],
  )
  const ladderDestinations = new Set(
    isHighRise && isMyTurn && activePlayer && !pendingVehicle && !commandTarget
      ? getLadderMoveDestinations(room, activePlayer)
      : [],
  )

  const showScanBtn = isExperienced && activeRole === 'imaging'
  const showDeckGunBtn = isExperienced
  const moveCost = activePlayer ? getMoveApCost(room, activePlayer) : 1
  const isCarryingHeavy = Boolean(
    activePlayer && (activePlayer.carriedHazmat || (activePlayer.carriedVictimId !== null && moveCost === 2)),
  )
  const moveBudget = activePlayer ? getMoveBudget(room, activePlayer) : 0
  const extBudget = activePlayer ? getExtinguishBudget(room, activePlayer) : 0
  const scanCost = AP_COSTS.thermalScan
  const canCheckTurnAp = Boolean(
    isMyTurn && room.phase === 'playing' && activePlayer && activePlayer.location !== -1 && !activePlayer.knockedDown,
  )
  const moveBlockReason =
    canCheckTurnAp && !pendingVehicle && !room.pendingDeckGun && moveBudget < moveCost
      ? isCarryingHeavy
        ? `Need ${moveCost} AP to move while carrying (have ${moveBudget} AP).`
        : `Need ${moveCost} AP to move (have ${moveBudget} AP).`
      : null
  const douseBlockReason = isEngineer
    ? 'Structural Engineer may not extinguish Fire or Smoke.'
    : canCheckTurnAp && extBudget < extCosts.smoke
      ? `Need ${extCosts.smoke} AP to douse smoke (have ${extBudget} AP).`
      : null
  const clearFireBlockReason = isEngineer
    ? 'Structural Engineer may not extinguish Fire or Smoke.'
    : canCheckTurnAp && extBudget < extCosts.removeFire
      ? `Need ${extCosts.removeFire} AP to clear fire (have ${extBudget} AP).`
      : null
  const scanBlockReason =
    canCheckTurnAp && activePlayer && activePlayer.ap < scanCost
      ? `Need ${scanCost} AP for Thermal Scan (have ${activePlayer.ap} AP).`
      : null
  const deckGunCost = activePlayer ? getDeckGunApCost(activePlayer) : 4
  const deckGunBlockReason = activePlayer ? getDeckGunBlockReason(room, activePlayer) : 'Wait for your turn.'
  const canRollDeckGun = Boolean(isMyTurn && activePlayer && !pendingVehicle && !deckGunBlockReason)

  const focusCellSet = new Set(stepHighlight?.focusCells ?? [])
  const secondaryCellSet = new Set(stepHighlight?.secondaryCells ?? [])
  const focusBoundarySet = new Set(stepHighlight?.focusBoundaries ?? [])
  const recapFocusSet = new Set(stepHighlight ? [] : (recapFocusCells ?? []))

  const handleCellClick = (cellNum: number) => {
    if (interactionLocked) return
    if (!activePlayer || !isMyTurn || room.phase !== 'playing') return
    if (pendingVehicle || isKnockedDown) return
    if (isRestrictedCell(room.mapId, cellNum)) {
      triggerReject(cellNum)
      return
    }

    if (needsPlacement) {
      if (!isValidStartingCell(cellNum, room.mapId)) {
        triggerReject(cellNum)
        return
      }
      onAction({ type: 'PLACE_PLAYER', location: cellNum })
      return
    }

    if (commandTarget) {
      const isVerticalCross =
        isTwoStory &&
        (getStaircasePair(room.mapId, commandTarget.location) === cellNum ||
          (Math.abs(commandTarget.location - cellNum) === TWO_STORY_FLOOR_SIZE &&
            hasPortableLadderAt(room, commandTarget.location)))
      if (
        commandTarget.location !== -1 &&
        isAdjacent(commandTarget.location, cellNum, room.mapId, room.ladders) &&
        (isVerticalCross || isPassable(room.boundaries[boundaryKey(commandTarget.location, cellNum)])) &&
        room.hazards[cellNum] !== 'fire'
      ) {
        onAction({ type: 'COMMAND_MOVE', targetPlayerId: commandTarget.id, location: cellNum })
        if (commandBudget <= 1) onCommandDone?.()
      } else {
        triggerReject(cellNum)
      }
      return
    }

    if (mode === 'scan') {
      onAction({ type: 'THERMAL_SCAN', location: cellNum })
      return
    }

    if (mode === 'auto' && ladderDestinations.has(cellNum)) {
      onAction({ type: 'LADDER_MOVE', location: cellNum })
      return
    }
    if (mode === 'auto' && lobbyDestinations.has(cellNum) && !isLegalMoveCell(room, activePlayer, cellNum)) {
      onAction({ type: 'LOBBY_TRANSIT', location: cellNum })
      return
    }

    const hazard = room.hazards[cellNum]
    if (mode === 'extinguish-1' && hazard) {
      onAction({ type: 'EXTINGUISH', location: cellNum, full: false })
      return
    }
    if (mode === 'extinguish-2' && hazard) {
      onAction({ type: 'EXTINGUISH', location: cellNum, full: true })
      return
    }

    // Auto mode: prioritize fighting fire/smoke when on own cell or when cell cannot be legally entered
    if (hazard && cellNum === activePlayer.location && canExtinguishCell(room, activePlayer, cellNum)) {
      onAction({
        type: 'EXTINGUISH',
        location: cellNum,
        full: hazard === 'fire' && extBudget >= extCosts.removeFire,
      })
      return
    }
    if (hazard && !isLegalMoveCell(room, activePlayer, cellNum) && canExtinguishCell(room, activePlayer, cellNum)) {
      onAction({
        type: 'EXTINGUISH',
        location: cellNum,
        full: hazard === 'fire' && extBudget >= extCosts.removeFire,
      })
      return
    }

    onAction({ type: 'MOVE_PLAYER', location: cellNum })
  }

  return (
    <div
      className={
        fitViewport
          ? 'flex h-full min-h-0 w-full flex-col items-center justify-center'
          : 'flex flex-col gap-3'
      }
    >
      {/* Compact board interaction mode toolbar */}
      {!hideToolbar && (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Click action mode"
          className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-800 bg-slate-900 p-1"
        >
          <TooltipWrapper
            id="toolbar-move-tooltip"
            tooltip={moveBlockReason}
            active={Boolean(moveBlockReason)}
            tone="amber"
            title={
              isCarryingHeavy
                ? `Move while carrying (${moveCost} AP) / Smart mode (Key: 1)`
                : `Move ${moveCost} AP / Smart mode (Key: 1)`
            }
          >
            <button
              type="button"
              disabled={Boolean(moveBlockReason)}
              onClick={() => setMode('auto')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 ${
                mode === 'auto' && !moveBlockReason
                  ? 'bg-slate-700 text-slate-50 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="tabular-nums">Move {moveCost} AP</span>
              <kbd className="hidden rounded border border-slate-500/80 px-1 font-mono text-[10px] text-slate-200 sm:inline">
                1
              </kbd>
            </button>
          </TooltipWrapper>
          <TooltipWrapper
            id="toolbar-douse-tooltip"
            tooltip={douseBlockReason}
            active={Boolean(douseBlockReason)}
            tone={isEngineer ? 'danger' : 'amber'}
            title={`Douse ${extCosts.smoke} AP mode (Key: 2)`}
          >
            <button
              type="button"
              disabled={Boolean(douseBlockReason)}
              onClick={() => setMode('extinguish-1')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 ${
                mode === 'extinguish-1' && !douseBlockReason
                  ? 'bg-sky-500/20 text-sky-200 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
              Douse {extCosts.smoke} AP
              <kbd className="hidden rounded border border-slate-500/80 px-1 font-mono text-[10px] text-slate-200 sm:inline">
                2
              </kbd>
            </button>
          </TooltipWrapper>
          <TooltipWrapper
            id="toolbar-clearfire-tooltip"
            tooltip={clearFireBlockReason}
            active={Boolean(clearFireBlockReason)}
            tone={isEngineer ? 'danger' : 'amber'}
            title={`Clear Fire ${extCosts.removeFire} AP mode (Key: 3)`}
          >
            <button
              type="button"
              disabled={Boolean(clearFireBlockReason)}
              onClick={() => setMode('extinguish-2')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 ${
                mode === 'extinguish-2' && !clearFireBlockReason
                  ? 'bg-sky-500/30 text-sky-100 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <Droplets className="h-3.5 w-3.5" aria-hidden="true" />
              Clear Fire {extCosts.removeFire} AP
              <kbd className="hidden rounded border border-slate-500/80 px-1 font-mono text-[10px] text-slate-200 sm:inline">
                3
              </kbd>
            </button>
          </TooltipWrapper>
          {showScanBtn && (
            <TooltipWrapper
              id="toolbar-scan-tooltip"
              tooltip={scanBlockReason}
              active={Boolean(scanBlockReason)}
              tone="amber"
              title={`Thermal Scan — reveal any unrevealed POI (${scanCost} AP)`}
            >
              <button
                type="button"
                disabled={Boolean(scanBlockReason)}
                onClick={() => setMode(mode === 'scan' ? 'auto' : 'scan')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 ${
                  mode === 'scan' && !scanBlockReason
                    ? 'bg-violet-500/25 text-violet-100 shadow-sm'
                    : 'text-slate-300 hover:text-violet-200'
                }`}
              >
                <ScanEye className="h-3.5 w-3.5" aria-hidden="true" />
                Scan {scanCost} AP
              </button>
            </TooltipWrapper>
          )}
          {showDeckGunBtn && (
            <TooltipWrapper
              id="toolbar-deckgun-tooltip"
              tooltip={deckGunBlockReason}
              active={!canRollDeckGun && Boolean(deckGunBlockReason)}
              tone="danger"
              title={`Roll Deck Gun into ${engineConfig?.quadrantLabel ?? 'target quadrant'} (${deckGunCost} AP)`}
            >
              <button
                type="button"
                disabled={!canRollDeckGun}
                onClick={() => {
                  setMode('auto')
                  onAction({ type: 'ROLL_DECK_GUN' })
                }}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 ${
                  pendingShot
                    ? 'bg-cyan-500/25 text-cyan-100 shadow-sm'
                    : canRollDeckGun
                      ? 'text-cyan-200 hover:bg-cyan-500/20 hover:text-cyan-50'
                      : 'text-slate-400'
                }`}
              >
                <Waves className="h-3.5 w-3.5" aria-hidden="true" />
                Deck Gun {deckGunCost} AP
              </button>
            </TooltipWrapper>
          )}
        </div>

        <p className="text-xs text-slate-400">
          {!isMyTurn && activePlayer
            ? pendingVehicle === 'engine'
              ? `Waiting for ${activePlayer.name} to place the Fire Engine`
              : pendingVehicle === 'ambulance'
                ? `Waiting for ${activePlayer.name} to place the Ambulance`
                : `Waiting for ${activePlayer.name}`
            : pendingVehicle === 'engine'
              ? 'Place the Fire Engine — click one of the 4 glowing perimeter spots'
              : pendingVehicle === 'ambulance'
                ? 'Place the Ambulance — click one of the 4 glowing center spots'
                : isKnockedDown
                  ? 'Knocked down — end your turn (teammate must rescue or treat you)'
                  : needsPlacement
                    ? isHighRise
                      ? 'Click any exterior square or Elevator shaft to deploy'
                      : 'Click any highlighted perimeter square to deploy'
                    : commandTarget
                      ? `Commanding ${commandTarget.name}: click an adjacent square or door`
                      : mode === 'scan'
                        ? 'Click any unrevealed POI (?) to scan remotely'
                        : pendingShot
                          ? `Deck Gun aimed at Row ${pendingShot.targetRow}, Col ${pendingShot.targetCol} — reroll or confirm below`
                          : isEngineer
                            ? 'Click damaged walls to repair (2 AP) · Clear Hot Spots (1 AP)'
                            : 'Click walls to chop · doors to toggle · victims to carry'}
        </p>
      </div>
      )}

      {/* 8x10 interactive burning house board */}
      <div
        ref={stageRef}
        className={
          fitViewport
            ? 'flex h-full min-h-0 w-full items-center justify-center overflow-x-auto xl:overflow-visible'
            : 'w-full overflow-x-auto rounded-xl border border-slate-700/90 bg-slate-950 p-2 sm:p-3 shadow-2xl'
        }
      >
        <div
          className={`relative isolate z-0 mx-auto grid overflow-hidden rounded-lg border-2 shadow-[0_18px_50px_rgba(0,0,0,0.72),0_0_0_1px_rgba(245,158,11,0.16)] ${
            isTwoStory ? 'aspect-[8/6]' : 'aspect-[10/8]'
          } ${
            fitViewport
              ? isTwoStory
                ? 'w-full min-w-[320px] xl:min-w-0 border-[#4A3B2B]'
                : 'w-full min-w-[520px] xl:min-w-0 border-[#4A3B2B]'
              : isTwoStory
                ? 'w-full min-w-[340px] max-w-[680px] border-stone-600/80 shadow-inner'
                : 'w-full min-w-[540px] max-w-[780px] border-stone-600/80 shadow-inner'
          }`}
          style={{
            ...(fitViewport && fittedWidth
              ? { width: `${fittedWidth}px`, maxWidth: '100%' }
              : {}),
            gridTemplateColumns: `repeat(${boardCols}, minmax(0, 1fr))`,
            backgroundColor:
              room.mapId === 'beach'
                ? '#dbc69f'
                : isBrownstone
                  ? '#475569'
                  : isHighRise
                    ? '#1e293b'
                    : isTwoStory
                      ? floorIndex === 1
                        ? '#8fa8c2'
                        : '#334155'
                      : '#5f7f48',
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0.045) 10%, rgba(0,0,0,0.04) 10%, rgba(0,0,0,0.04) 20%)',
          }}
        >
          {/* Layer 1: Modular realistic room interiors & map-themed exterior */}
          <BoardRoomsLayer mapId={room.mapId} floor={floorIndex} />

          {/* Floor code badge (A1/A2/B1/B2) for 2nd Story expansion boards */}
          {floorBadge && (
            <div
              aria-label={`Floor ${floorBadge} — ${floorIndex === 0 ? 'Ground Floor' : 'Second Floor'}`}
              className="pointer-events-none absolute top-1.5 right-1.5 z-[6] inline-flex items-center gap-1 rounded border border-sky-200/60 bg-slate-950/88 px-1.5 py-0.5 shadow-md"
            >
              <span className="font-mono text-[10px] font-black tracking-wider text-sky-200">
                {floorBadge}
              </span>
              <span className="hidden text-[10px] font-semibold uppercase tracking-wide text-slate-300 sm:inline">
                {floorIndex === 0 ? 'Ground' : '2nd'}
              </span>
            </div>
          )}

          {/* Layer 1.25: Red dashed Deck Gun outlines (half-boards on 2nd Story; Q0–Q3 on single-floor maps) */}
          {isExperienced && isTwoStory && (
            <svg
              viewBox="0 0 80 60"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[4] h-full w-full"
            >
              {[
                { q: 0 as const, points: '0,10 40,10 40,50 10,50 10,30 0,30', labelX: 12.2, labelY: 13.8 },
                { q: 1 as const, points: '40,0 60,0 60,10 70,10 70,50 40,50', labelX: 42.2, labelY: 13.8 },
              ].map(({ q, points, labelX, labelY }) => {
                const isActive =
                  hoveredEngineSpotCfg?.quadrant === q ||
                  pendingShot?.quadrant === q
                return (
                  <g key={q}>
                    <polygon
                      points={points}
                      fill={isActive ? 'rgba(220,38,38,0.09)' : 'none'}
                      stroke={isActive ? 'rgba(248,113,113,0.95)' : 'rgba(220,38,38,0.62)'}
                      strokeWidth={isActive ? 0.56 : 0.36}
                      strokeDasharray="1.8 1.2"
                      strokeLinejoin="round"
                    />
                    {isActive && (
                      <text
                        x={labelX}
                        y={labelY}
                        fill="rgba(254,202,202,0.95)"
                        fontSize="2.7"
                        fontWeight="800"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        {q === 0 ? 'Left' : 'Right'}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          )}
          {isExperienced && !isTwoStory && (room.mapId === 'classic' || room.mapId === 'beach' || room.mapId === 'brownstone' || room.mapId === 'highrise') && (
            <svg
              viewBox="0 0 100 80"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-[4] h-full w-full"
            >
              {(room.mapId === 'brownstone'
                ? [
                    { q: 0 as const, points: '0,0 10,0 10,10 50,10 50,40 10,40 10,20 0,20', labelX: 12.2, labelY: 13.2 },
                    { q: 1 as const, points: '90,0 100,0 100,20 90,20 90,40 50,40 50,10 90,10', labelX: 52.2, labelY: 13.2 },
                    { q: 2 as const, points: '50,40 90,40 90,60 100,60 100,80 90,80 90,70 50,70', labelX: 52.2, labelY: 43.2 },
                    { q: 3 as const, points: '10,40 50,40 50,70 10,70 10,80 0,80 0,60 10,60', labelX: 12.2, labelY: 43.2 },
                  ]
                : room.mapId === 'highrise'
                  ? [
                      { q: 0 as const, points: '30,0 50,0 50,40 10,40 10,10 30,10', labelX: 12.2, labelY: 13.2 },
                      { q: 1 as const, points: '50,10 90,10 90,20 100,20 100,40 50,40', labelX: 52.2, labelY: 13.2 },
                      { q: 2 as const, points: '50,40 90,40 90,70 70,70 70,80 50,80', labelX: 52.2, labelY: 43.2 },
                      { q: 3 as const, points: '0,40 50,40 50,70 10,70 10,60 0,60', labelX: 12.2, labelY: 43.2 },
                    ]
                  : [
                      { q: 0 as const, points: '0,10 50,10 50,40 10,40 10,30 0,30', labelX: 12.2, labelY: 13.2 },
                      { q: 1 as const, points: '70,0 90,0 90,40 50,40 50,10 70,10', labelX: 52.2, labelY: 13.2 },
                      { q: 2 as const, points: '50,40 90,40 90,50 100,50 100,70 50,70', labelX: 52.2, labelY: 43.2 },
                      { q: 3 as const, points: '10,40 50,40 50,70 30,70 30,80 10,80', labelX: 12.2, labelY: 43.2 },
                    ]
              ).map(({ q, points, labelX, labelY }) => {
                const isActive =
                  hoveredEngineSpotCfg?.quadrant === q ||
                  pendingShot?.quadrant === q
                return (
                  <g key={q}>
                    <polygon
                      points={points}
                      fill={isActive ? 'rgba(220,38,38,0.08)' : 'none'}
                      stroke={isActive ? 'rgba(248,113,113,0.95)' : 'rgba(220,38,38,0.58)'}
                      strokeWidth={isActive ? 0.58 : 0.36}
                      strokeDasharray="1.8 1.2"
                      strokeLinejoin="round"
                    />
                    {isActive && (
                      <text
                        x={labelX}
                        y={labelY}
                        fill="rgba(254,202,202,0.95)"
                        fontSize="2.7"
                        fontWeight="800"
                        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                      >
                        Q{q}
                      </text>
                    )}
                  </g>
                )
              })}
            </svg>
          )}

          {/* Layer 1.5: Exact Emergency Vehicles overlay (Ground Floor only on 2nd Story maps) */}
          {floorIndex === 0 && isExperienced && engineConfig && (
            (() => {
              const r = Math.floor(engineConfig.cells[0] / boardCols)
              const c = engineConfig.cells[0] % boardCols
              const isHoriz = engineConfig.orientation === 'horizontal'
              const span = engineConfig.cells.length
              return (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute z-[5] flex items-center justify-center transition-all duration-200"
                  style={{
                    left: `${c * cellW}%`,
                    top: `${r * cellH}%`,
                    width: `${(isHoriz ? span : 1) * cellW}%`,
                    height: `${(isHoriz ? 1 : span) * cellH}%`,
                  }}
                >
                  <img
                    src="/images/vehicles/fire_engine_top.png"
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`pointer-events-none object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)] transition-transform duration-200 ${
                      isHoriz ? 'h-[96%] w-[98%]' : 'absolute top-1/2 left-1/2 h-[48%] w-[196%] max-w-none'
                    }`}
                    style={{
                      transform: isHoriz
                        ? `rotate(${engineConfig.rotationDeg}deg)`
                        : `translate(-50%, -50%) rotate(${engineConfig.rotationDeg}deg)`,
                    }}
                  />
                </div>
              )
            })()
          )}
          {floorIndex === 0 && isExperienced && ambulanceConfig && (
            (() => {
              const r = Math.floor(ambulanceConfig.cells[0] / boardCols)
              const c = ambulanceConfig.cells[0] % boardCols
              const isHoriz = ambulanceConfig.orientation === 'horizontal'
              const span = ambulanceConfig.cells.length
              const isSingleCell = span === 1
              return (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute z-[5] flex items-center justify-center transition-all duration-200"
                  style={{
                    left: `${c * cellW}%`,
                    top: `${r * cellH}%`,
                    width: `${(isHoriz ? span : 1) * cellW}%`,
                    height: `${(isHoriz ? 1 : span) * cellH}%`,
                  }}
                >
                  <img
                    src="/images/vehicles/ambulance_top.png"
                    alt=""
                    referrerPolicy="no-referrer"
                    className={`pointer-events-none object-contain drop-shadow-[0_4px_8px_rgba(0,0,0,0.75)] transition-transform duration-200 ${
                      isSingleCell
                        ? 'h-[88%] w-[88%]'
                        : isHoriz
                          ? 'h-[94%] w-[94%]'
                          : 'absolute top-1/2 left-1/2 h-[47%] w-[188%] max-w-none'
                    }`}
                    style={{
                      transform:
                        isSingleCell || isHoriz
                          ? `rotate(${ambulanceConfig.rotationDeg}deg)`
                          : `translate(-50%, -50%) rotate(${ambulanceConfig.rotationDeg}deg)`,
                    }}
                  />
                </div>
              )
            })()
          )}

          {/* Layer 1.6: Interactive on-board dashed glowing vehicle placement bays (Ground Floor only) */}
          {floorIndex === 0 &&
            pendingVehicle === 'engine' &&
            mapEngineSpots.map((spot) => {
              const r = Math.floor(spot.cells[0] / boardCols)
              const c = spot.cells[0] % boardCols
              const isHoriz = spot.orientation === 'horizontal'
              const span = spot.cells.length
              const isHovered = isMyTurn && hoveredPlaceSpot === spot.id
              const style = {
                left: `${c * cellW}%`,
                top: `${r * cellH}%`,
                width: `${(isHoriz ? span : 1) * cellW}%`,
                height: `${(isHoriz ? 1 : span) * cellH}%`,
              }
              if (!isMyTurn) {
                return (
                  <div
                    key={spot.id}
                    aria-hidden="true"
                    style={style}
                    className="pointer-events-none absolute z-[25] flex items-center justify-center rounded-md border-2 border-dashed border-orange-300/45 bg-orange-500/12"
                  >
                    <span className="rounded bg-slate-950/75 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-orange-200/80 whitespace-nowrap">
                      {isTwoStory ? spot.shortLabel : `Engine · Q${spot.quadrant}`}
                    </span>
                  </div>
                )
              }
              return (
                <button
                  key={spot.id}
                  type="button"
                  style={style}
                  title={`Place Fire Engine at ${spot.label} (${spot.quadrantLabel})`}
                  aria-label={`Place Fire Engine at ${spot.label}, covers ${spot.quadrantLabel}`}
                  onMouseEnter={() => setHoveredPlaceSpot(spot.id)}
                  onMouseLeave={() => setHoveredPlaceSpot((curr) => (curr === spot.id ? null : curr))}
                  onFocus={() => setHoveredPlaceSpot(spot.id)}
                  onBlur={() => setHoveredPlaceSpot((curr) => (curr === spot.id ? null : curr))}
                  onClick={() => {
                    setHoveredPlaceSpot(null)
                    onAction({ type: 'PLACE_VEHICLE', vehicle: 'engine', spot: spot.id })
                  }}
                  className={`absolute z-[25] flex cursor-pointer items-center justify-center rounded-md border-2 border-dashed transition-all duration-150 focus-visible:outline-2 focus-visible:outline-orange-200 ${
                    isHovered
                      ? 'border-orange-100 bg-orange-500/35 shadow-[0_0_24px_rgba(249,115,22,0.75)]'
                      : 'border-orange-300 bg-orange-500/22 shadow-[0_0_16px_rgba(249,115,22,0.45)]'
                  }`}
                >
                  {isHovered ? (
                    <img
                      src="/images/vehicles/fire_engine_top.png"
                      alt=""
                      referrerPolicy="no-referrer"
                      className={`pointer-events-none object-contain opacity-70 drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)] ${
                        isHoriz ? 'h-[96%] w-[98%]' : 'absolute top-1/2 left-1/2 h-[48%] w-[196%] max-w-none'
                      }`}
                      style={{
                        transform: isHoriz
                          ? `rotate(${spot.rotationDeg}deg)`
                          : `translate(-50%, -50%) rotate(${spot.rotationDeg}deg)`,
                      }}
                    />
                  ) : (
                    <span className="pointer-events-none rounded border border-orange-300/65 bg-slate-950/88 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-orange-100 shadow whitespace-nowrap">
                      {isTwoStory ? spot.shortLabel : isHoriz ? `Engine · Q${spot.quadrant}` : `Q${spot.quadrant}`}
                    </span>
                  )}
                </button>
              )
            })}
          {floorIndex === 0 &&
            pendingVehicle === 'ambulance' &&
            !isHighRise &&
            mapAmbulanceSpots.map((spot) => {
              const r = Math.floor(spot.cells[0] / boardCols)
              const c = spot.cells[0] % boardCols
              const isHoriz = spot.orientation === 'horizontal'
              const span = spot.cells.length
              const isSingleCell = span === 1
              const isHovered = isMyTurn && hoveredPlaceSpot === spot.id
              const style = {
                left: `${c * cellW}%`,
                top: `${r * cellH}%`,
                width: `${(isHoriz ? span : 1) * cellW}%`,
                height: `${(isHoriz ? 1 : span) * cellH}%`,
              }
              if (!isMyTurn) {
                return (
                  <div
                    key={spot.id}
                    aria-hidden="true"
                    style={style}
                    className="pointer-events-none absolute z-[25] flex items-center justify-center rounded-md border-2 border-dashed border-sky-300/45 bg-sky-500/10"
                  >
                    <span className="rounded bg-slate-950/75 px-1.5 py-0.5 text-[9px] font-semibold tracking-wide text-sky-200/75 whitespace-nowrap">
                      {isSingleCell ? spot.shortLabel : `Amb · ${spot.shortLabel}`}
                    </span>
                  </div>
                )
              }
              return (
                <button
                  key={spot.id}
                  type="button"
                  style={style}
                  title={`Place Ambulance at ${spot.label}`}
                  aria-label={`Place Ambulance at ${spot.label}`}
                  onMouseEnter={() => setHoveredPlaceSpot(spot.id)}
                  onMouseLeave={() => setHoveredPlaceSpot((curr) => (curr === spot.id ? null : curr))}
                  onFocus={() => setHoveredPlaceSpot(spot.id)}
                  onBlur={() => setHoveredPlaceSpot((curr) => (curr === spot.id ? null : curr))}
                  onClick={() => {
                    setHoveredPlaceSpot(null)
                    onAction({ type: 'PLACE_VEHICLE', vehicle: 'ambulance', spot: spot.id })
                  }}
                  className={`absolute z-[25] flex cursor-pointer items-center justify-center rounded-md border-2 border-dashed transition-all duration-150 focus-visible:outline-2 focus-visible:outline-sky-200 ${
                    isHovered
                      ? 'border-sky-100 bg-sky-500/32 shadow-[0_0_24px_rgba(56,189,248,0.75)]'
                      : 'border-sky-300 bg-sky-500/20 shadow-[0_0_16px_rgba(56,189,248,0.45)]'
                  }`}
                >
                  {isHovered ? (
                    <img
                      src="/images/vehicles/ambulance_top.png"
                      alt=""
                      referrerPolicy="no-referrer"
                      className={`pointer-events-none object-contain opacity-70 drop-shadow-[0_4px_10px_rgba(0,0,0,0.8)] ${
                        isSingleCell
                          ? 'h-[88%] w-[88%]'
                          : isHoriz
                            ? 'h-[94%] w-[94%]'
                            : 'absolute top-1/2 left-1/2 h-[47%] w-[188%] max-w-none'
                      }`}
                      style={{
                        transform:
                          isSingleCell || isHoriz
                            ? `rotate(${spot.rotationDeg}deg)`
                            : `translate(-50%, -50%) rotate(${spot.rotationDeg}deg)`,
                      }}
                    />
                  ) : (
                    <span className="pointer-events-none rounded border border-sky-300/60 bg-slate-950/88 px-1.5 py-0.5 text-[9px] font-bold tracking-wide text-sky-100 shadow whitespace-nowrap">
                      {isSingleCell ? spot.shortLabel : isHoriz ? `Amb · ${spot.shortLabel}` : spot.shortLabel}
                    </span>
                  )}
                </button>
              )
            })}

          {/* Layer 2 & 3: Interactive floor cells */}
          {Array.from({ length: floorCellCount }, (_, idx) => {
            const cellNum = cellOffset + idx
            const inside = isInsideBuilding(cellNum, room.mapId)
            const outside = !inside && !isRestrictedCell(room.mapId, cellNum)
            const restricted = isRestrictedCell(room.mapId, cellNum)
            const isElevator = isElevatorCell(room.mapId, cellNum)
            const elevatorDestroyed = isElevator && isElevatorDestroyed(room, cellNum)
            const elevatorInLobby = isElevator && isElevatorInLobby(room, cellNum)
            const stairLabel = isTwoStory ? getStaircaseLabel(room.mapId, cellNum) : null
            const hasPortableLadder = isTwoStory && outside && hasPortableLadderAt(room, cellNum)
            const hazard = room.hazards[cellNum]
            const isAmbulance = floorIndex === 0 && ambulanceCells.includes(cellNum)
            const isEngine = floorIndex === 0 && engineCells.includes(cellNum)
            const isHotSpot = isExperienced && room.hotSpots.includes(cellNum)
            const isHazmat = isExperienced && room.hazmatCells.includes(cellNum)
            const col = idx % boardCols
            const row = Math.floor(idx / boardCols)
            const roomLabel = inside ? getRoomLabelForCell(row, col, room.mapId, floorIndex) : undefined

            const eastBnd = col < boardCols - 1 ? room.boundaries[boundaryKey(cellNum, cellNum + 1)] : undefined
            const southBnd = row < boardRows - 1 ? room.boundaries[boundaryKey(cellNum, cellNum + boardCols)] : undefined

            const occupants = room.players.filter((p) => p.location === cellNum)
            const cellVictims = room.victims.filter(
              (v) => v.location === cellNum && (v.status === 'unrevealed' || v.status === 'revealed'),
            )
            const victim = cellVictims[0]

            const isCmdVerticalCross = Boolean(
              commandTarget &&
                isTwoStory &&
                (getStaircasePair(room.mapId, commandTarget.location) === cellNum ||
                  (Math.abs(commandTarget.location - cellNum) === TWO_STORY_FLOOR_SIZE &&
                    hasPortableLadderAt(room, commandTarget.location))),
            )
            const isCommandMoveCell = Boolean(
              commandTarget &&
                commandTarget.location !== -1 &&
                commandBudget >= 1 &&
                isAdjacent(commandTarget.location, cellNum, room.mapId, room.ladders) &&
                (isCmdVerticalCross || isPassable(room.boundaries[boundaryKey(commandTarget.location, cellNum)])) &&
                room.hazards[cellNum] !== 'fire',
            )
            const isLobbyDest = lobbyDestinations.has(cellNum)
            const isLadderDest = ladderDestinations.has(cellNum)
            const legalMove = Boolean(
              !commandTarget &&
                isMyTurn &&
                activePlayer &&
                mode === 'auto' &&
                (isLegalMoveCell(room, activePlayer, cellNum) || isLobbyDest || isLadderDest),
            )
            const legalPlacement = Boolean(
              isMyTurn && needsPlacement && isValidStartingCell(cellNum, room.mapId),
            )
            const legalExtinguish = Boolean(
              !commandTarget &&
                isMyTurn &&
                activePlayer &&
                (mode === 'extinguish-1' || mode === 'extinguish-2') &&
                hazard &&
                canExtinguishCell(room, activePlayer, cellNum),
            )
            const legalScan = Boolean(
              !commandTarget &&
                isMyTurn &&
                activePlayer &&
                mode === 'scan' &&
                victim?.status === 'unrevealed' &&
                activePlayer.ap >= 1,
            )
            const isDeckGunTarget = Boolean(pendingShot && pendingShot.targetCell === cellNum)
            const isDeckGunSplash = Boolean(pendingShot && pendingShot.splashCells.includes(cellNum))
            const inEngineZone = Boolean(
              isExperienced &&
                (hoveredEngineSpotCfg
                  ? isCellInQuadrant(cellNum, hoveredEngineSpotCfg.quadrant, room.mapId)
                  : engineConfig &&
                    (pendingShot
                      ? isCellInQuadrant(cellNum, pendingShot.quadrant, room.mapId)
                      : canRollDeckGun && isCellInQuadrant(cellNum, engineConfig.quadrant, room.mapId))),
            )

            const eastCommandDoor = Boolean(
              commandTarget &&
                commandBudget >= 1 &&
                eastBnd &&
                (eastBnd.kind === 'door' || eastBnd.isWindow) &&
                eastBnd.status !== 2 &&
                commandTarget.location !== -1 &&
                isBoundaryAdjacentToCell(eastBnd, commandTarget.location),
            )
            const southCommandDoor = Boolean(
              commandTarget &&
                commandBudget >= 1 &&
                southBnd &&
                (southBnd.kind === 'door' || southBnd.isWindow) &&
                southBnd.status !== 2 &&
                commandTarget.location !== -1 &&
                isBoundaryAdjacentToCell(southBnd, commandTarget.location),
            )

            const eastRepairWall = Boolean(
              isMyTurn &&
                activePlayer &&
                !commandTarget &&
                eastBnd?.kind === 'wall' &&
                !eastBnd.isWindow &&
                canRepairWall(room, activePlayer, eastBnd.key),
            )
            const southRepairWall = Boolean(
              isMyTurn &&
                activePlayer &&
                !commandTarget &&
                southBnd?.kind === 'wall' &&
                !southBnd.isWindow &&
                canRepairWall(room, activePlayer, southBnd.key),
            )

            const eastInteractive = Boolean(
              isMyTurn &&
                activePlayer &&
                !isKnockedDown &&
                eastBnd &&
                (eastCommandDoor ||
                  eastRepairWall ||
                  (!commandTarget &&
                    (eastBnd.kind === 'door' || eastBnd.isWindow
                      ? canToggleDoor(room, activePlayer, eastBnd.key)
                      : canDamageWall(room, activePlayer, eastBnd.key)))),
            )
            const southInteractive = Boolean(
              isMyTurn &&
                activePlayer &&
                !isKnockedDown &&
                southBnd &&
                (southCommandDoor ||
                  southRepairWall ||
                  (!commandTarget &&
                    (southBnd.kind === 'door' || southBnd.isWindow
                      ? canToggleDoor(room, activePlayer, southBnd.key)
                      : canDamageWall(room, activePlayer, southBnd.key)))),
            )

            const eastElevatorDestroyed = Boolean(eastBnd?.isElevatorDoor && isElevatorDestroyed(room, cellNum))
            const eastElevatorInLobby = Boolean(eastBnd?.isElevatorDoor && isElevatorInLobby(room, cellNum))

            const actionPreview = isMyTurn && activePlayer && !commandTarget
              ? getCellActionPreview(room, activePlayer, mode, cellNum)
              : null

            const effects = stepHighlight ? null : room.lastTurnEffects
            const isHazmatBlast = Boolean(effects?.hazmatBlasts?.includes(cellNum))
            const isExplosionOrigin =
              !stepHighlight && (room.lastExplosionCell === cellNum || effects?.explosion === cellNum)
            const isFlareUp = Boolean(effects?.flareUps?.includes(cellNum))
            const isFlashover = Boolean(effects?.flashover.includes(cellNum))
            const isIgnited = !isFlashover && Boolean(effects?.ignited.includes(cellNum))
            const isNewSmoke = !isFlashover && !isIgnited && Boolean(effects?.smoke.includes(cellNum))
            const isStepFocus = focusCellSet.has(cellNum)
            const isStepSecondary = !isStepFocus && secondaryCellSet.has(cellNum)
            const isRecapFocus = !stepHighlight && recapFocusSet.has(cellNum)

            const stepPhase = stepHighlight?.phase ?? null
            const isStepExplosive = Boolean(stepPhase && isExplosivePhase(stepPhase))
            const stepBadgeLabel = isStepFocus && stepPhase ? getStepCellBadgeLabel(stepPhase) : null
            const stepFocusRingClass =
              stepPhase === 'explosion' || stepPhase === 'setup_explosion' || stepPhase === 'elevator_destroyed'
                ? 'ring-[3px] ring-inset ring-red-400 bg-red-500/28 shadow-[inset_0_0_24px_rgba(248,113,113,0.65)]'
                : stepPhase === 'hazmat_blast'
                  ? 'ring-[3px] ring-inset ring-amber-400 bg-red-500/24 shadow-[inset_0_0_24px_rgba(245,158,11,0.65)]'
                  : stepPhase === 'flashover' || stepPhase === 'ignite' || stepPhase === 'setup_fire'
                    ? 'ring-[3px] ring-inset ring-orange-400 bg-orange-500/24 shadow-[inset_0_0_18px_rgba(251,146,60,0.5)]'
                    : stepPhase === 'flare_up' || stepPhase === 'hotspot_placed' || stepPhase === 'setup_hotspot'
                      ? 'ring-[3px] ring-inset ring-yellow-300 bg-yellow-400/22 shadow-[inset_0_0_18px_rgba(253,224,71,0.5)]'
                      : stepPhase === 'knockdown' || stepPhase === 'victim_lost' || stepPhase === 'false_alarm'
                        ? 'ring-[3px] ring-inset ring-rose-400 bg-rose-500/25'
                        : stepPhase === 'poi_spawn' || stepPhase === 'poi_redirect' || stepPhase === 'setup_poi'
                          ? 'ring-[3px] ring-inset ring-cyan-300 bg-cyan-400/24 shadow-[inset_0_0_18px_rgba(34,211,238,0.5)]'
                          : 'ring-[3px] ring-inset ring-sky-300 bg-sky-400/20'

            const hazardHighlightLabel = isHazmatBlast
              ? 'Hazmat'
              : isExplosionOrigin
                ? 'Blast'
                : isFlareUp
                  ? 'Flare'
                  : isFlashover
                    ? 'Flash'
                    : isIgnited
                      ? 'Ignited'
                      : isNewSmoke
                        ? 'New'
                        : null

            const cellBg = inside
              ? hazard === 'fire'
                ? 'bg-orange-950/24 shadow-[inset_0_0_22px_rgba(234,88,12,0.42)]'
                : hazard === 'smoke'
                  ? 'bg-slate-900/28 shadow-[inset_0_0_16px_rgba(15,23,42,0.38)]'
                  : 'bg-transparent'
              : isAmbulance
                ? isExperienced
                  ? 'bg-sky-900/25 shadow-[inset_0_0_0_1px_rgba(56,189,248,0.55)]'
                  : 'bg-sky-900/72 shadow-[inset_0_0_0_2px_rgba(56,189,248,0.85)]'
                : isEngine
                  ? 'bg-red-950/25 shadow-[inset_0_0_0_1px_rgba(248,113,113,0.55)]'
                  : 'bg-transparent'

            const highlightRing =
              restricted
                ? 'cursor-not-allowed'
                : isLadderDest || isLobbyDest
                  ? 'ring-2 ring-inset ring-teal-300 bg-teal-400/20 hover:bg-teal-400/32'
                  : legalPlacement || legalMove
                    ? 'ring-2 ring-inset ring-amber-300 bg-amber-300/14 hover:bg-amber-300/26'
                : isCommandMoveCell
                  ? 'ring-2 ring-inset ring-sky-300 bg-sky-400/22 hover:bg-sky-400/35'
                  : legalScan
                    ? 'ring-2 ring-inset ring-violet-300 bg-violet-500/25 hover:bg-violet-400/35'
                    : isDeckGunTarget
                      ? 'ring-2 ring-inset ring-cyan-200 bg-cyan-400/35 shadow-[inset_0_0_18px_rgba(34,211,238,0.5)]'
                      : isDeckGunSplash
                        ? 'ring-2 ring-inset ring-sky-300/90 bg-sky-400/22'
                        : legalExtinguish
                          ? 'ring-2 ring-inset ring-sky-300 bg-sky-500/20 hover:bg-sky-400/32'
                          : inEngineZone
                            ? hoveredEngineSpotCfg
                              ? 'bg-amber-400/20 ring-1 ring-inset ring-amber-300/45'
                              : 'bg-cyan-500/10'
                            : 'hover:bg-white/10'

            const displayRow = isTwoStory ? (floorIndex === 1 ? row + 4 : row) : row
            const ariaLabel = `${
              inside ? `Row ${displayRow} Column ${col}` : `Exterior (${getExteriorEdgeLabel(cellNum, room.mapId)})`
            }${floorBadge ? `, Floor ${floorBadge}` : ''}${roomLabel ? ` — ${roomLabel}` : ''}${
              stairLabel ? `, staircase ${stairLabel}` : ''
            }${hasPortableLadder ? `, portable ladder ${floorIndex === 0 ? 'lower' : 'upper'} segment` : ''}${
              hazard ? `, ${hazard}` : ''
            }${isHotSpot ? ', hot spot' : ''}${isHazmat ? ', hazmat barrel' : ''}${
              hazardHighlightLabel ? `, ${hazardHighlightLabel.toLowerCase()} last turn` : ''
            }${actionPreview ? `, ${actionPreview.label}` : ''}${isAmbulance ? ', ambulance bay' : ''}${
              isEngine ? ', fire engine bay' : ''
            }`

            const previewClass =
              actionPreview?.kind === 'extinguish'
                ? 'border-sky-300/80 text-sky-100'
                : actionPreview?.kind === 'scan'
                  ? 'border-violet-300/80 text-violet-100'
                  : actionPreview?.kind === 'deckgun'
                    ? 'border-cyan-300/80 text-cyan-100'
                    : actionPreview?.kind === 'deploy'
                      ? 'border-emerald-300/80 text-emerald-100'
                      : 'border-amber-300/80 text-amber-100'

            return (
              <div
                key={cellNum}
                role="button"
                tabIndex={0}
                onClick={() => handleCellClick(cellNum)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    handleCellClick(cellNum)
                  }
                }}
                title={
                  roomLabel
                    ? `${roomLabel}${hazard ? ` · ${hazard}` : ''}${isHotSpot ? ' · Hot Spot' : ''}${isHazmat ? ' · Hazmat' : ''}`
                    : restricted
                      ? 'Restricted neighboring unit — firefighters cannot enter, though the shared party wall can take damage.'
                      : isAmbulance
                        ? 'Ambulance bay'
                        : isEngine
                          ? 'Fire Engine bay (2 AP swap role)'
                          : undefined
                }
                aria-label={ariaLabel}
                className={`group/cell relative flex items-center justify-center border transition-colors focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-amber-300 ${
                  rejectedCell === cellNum ? 'animate-illegal-shake z-30 ring-2 ring-inset ring-red-400' : ''
                } ${
                  isTwoStory ? 'min-h-[38px]' : 'min-h-[44px]'
                } ${inside ? 'border-stone-950/20' : 'border-stone-950/22'} ${cellBg} ${highlightRing}`}
              >
                {/* Step-by-step playback cell focus, pulse, blast ring, and text badge */}
                {isStepFocus && (
                  <>
                    <span
                      aria-hidden="true"
                      className={`animate-step-cell-pulse pointer-events-none absolute inset-0 z-10 rounded-[2px] ${stepFocusRingClass}`}
                    />
                    {isStepExplosive && (
                      <span
                        aria-hidden="true"
                        className="animate-blast pointer-events-none absolute inset-0.5 z-20 rounded-full border-2 border-amber-300 bg-orange-500/45"
                      />
                    )}
                    {stepBadgeLabel && (
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none absolute top-0.5 left-0.5 z-30 rounded border px-1 py-px text-[8px] font-bold uppercase leading-none tracking-wide shadow ${
                          stepPhase === 'explosion' || stepPhase === 'setup_explosion' || stepPhase === 'elevator_destroyed'
                            ? 'border-red-300/90 bg-red-950/95 text-red-100'
                            : stepPhase === 'hazmat_blast'
                              ? 'border-amber-300/90 bg-red-950/95 text-amber-100'
                              : stepPhase === 'flashover' || stepPhase === 'ignite' || stepPhase === 'setup_fire'
                                ? 'border-orange-300/90 bg-orange-950/95 text-orange-100'
                                : stepPhase === 'flare_up' || stepPhase === 'hotspot_placed' || stepPhase === 'setup_hotspot'
                                  ? 'border-yellow-200/90 bg-yellow-950/95 text-yellow-100'
                                  : stepPhase === 'knockdown' || stepPhase === 'victim_lost' || stepPhase === 'false_alarm'
                                    ? 'border-rose-300/90 bg-rose-950/95 text-rose-100'
                                    : stepPhase === 'poi_spawn' || stepPhase === 'poi_redirect' || stepPhase === 'setup_poi'
                                      ? 'border-cyan-300/90 bg-cyan-950/95 text-cyan-100'
                                      : 'border-sky-300/90 bg-slate-950/95 text-sky-100'
                        }`}
                      >
                        {stepBadgeLabel}
                      </span>
                    )}
                  </>
                )}
                {isStepSecondary && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0.5 z-10 rounded-[2px] border-2 border-dashed border-amber-200/85 bg-amber-400/10"
                  />
                )}
                {isRecapFocus && (
                  <span
                    aria-hidden="true"
                    className="animate-step-cell-pulse pointer-events-none absolute inset-0 z-20 rounded-[2px] bg-amber-400/20 ring-[3px] ring-inset ring-amber-300 shadow-[inset_0_0_18px_rgba(251,191,36,0.5)]"
                  />
                )}

                {/* Last-turn hazard highlight rings (distinct pattern + non-hue label) */}
                {(isExplosionOrigin || isHazmatBlast) && (
                  <>
                    <span
                      aria-hidden="true"
                      className="animate-blast pointer-events-none absolute inset-1 z-20 rounded-full border-2 border-amber-300 bg-orange-500/45"
                    />
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0.5 z-10 rounded-[2px] ring-2 ring-inset ring-red-300"
                    />
                  </>
                )}
                {!isExplosionOrigin && !isHazmatBlast && (isFlashover || isFlareUp) && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-0.5 z-10 rounded-[2px] border-2 border-dashed ${
                      isFlareUp ? 'border-amber-200' : 'border-orange-300'
                    }`}
                  />
                )}
                {!isExplosionOrigin && !isHazmatBlast && isIgnited && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0.5 z-10 rounded-[2px] ring-2 ring-inset ring-amber-300"
                  />
                )}
                {!isExplosionOrigin && !isHazmatBlast && isNewSmoke && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0.5 z-10 rounded-[2px] border-2 border-dashed border-sky-300/90"
                  />
                )}
                {hazardHighlightLabel && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0.5 left-0.5 z-20 rounded px-1 py-px text-[8px] font-bold uppercase leading-none tracking-wide shadow ${
                      isExplosionOrigin || isHazmatBlast
                        ? 'border border-red-300/70 bg-red-950/90 text-red-100'
                        : isFlareUp
                          ? 'border border-amber-200/80 bg-orange-950/95 text-amber-100'
                          : isFlashover
                            ? 'border border-orange-300/70 bg-orange-950/90 text-orange-100'
                            : isIgnited
                              ? 'border border-amber-300/70 bg-amber-950/90 text-amber-100'
                              : 'border border-sky-300/70 bg-slate-950/90 text-sky-100'
                    }`}
                  >
                    {hazardHighlightLabel}
                  </span>
                )}

                {/* Hover / focus AP-cost preview badge */}
                {actionPreview && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-0.5 right-0.5 z-20 rounded border bg-slate-950/95 px-1.5 py-px font-mono text-[10px] font-semibold leading-tight tabular-nums whitespace-nowrap opacity-0 shadow transition-opacity group-hover/cell:opacity-100 group-focus-visible/cell:opacity-100 ${previewClass}`}
                  >
                    {actionPreview.label}
                  </span>
                )}

                {/* Deck Gun target & wall-aware splash-over markers */}
                {isDeckGunTarget && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0.5 inset-x-0.5 z-20 rounded border border-cyan-200 bg-cyan-950/90 px-1 py-px text-center text-[8px] font-bold uppercase tracking-wider text-cyan-100 shadow"
                  >
                    Target
                  </span>
                )}
                {!isDeckGunTarget && isDeckGunSplash && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0.5 z-10 rounded-[2px] border-2 border-dashed border-sky-200/90"
                  />
                )}
                {!isDeckGunTarget && isDeckGunSplash && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute bottom-0.5 inset-x-0.5 z-20 rounded bg-sky-950/85 px-1 py-px text-center text-[7px] font-bold uppercase tracking-wider text-sky-100"
                  >
                    Splash
                  </span>
                )}

                {/* Vehicle bay marker (Family mode only; Experienced uses 2-cell overlay layer) */}
                {!isExperienced && isAmbulance && occupants.length === 0 && !hazard && (
                  <span className="pointer-events-none flex flex-col items-center gap-0.5 rounded-md border border-dashed border-amber-300/80 bg-emerald-900/75 px-1.5 py-0.5 text-emerald-100 shadow-sm">
                    <Ambulance className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="text-[9px] font-semibold tracking-wide">Safe</span>
                  </span>
                )}

                {/* High Rise Elevator shaft state badge */}
                {isElevator && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute bottom-0.5 inset-x-0.5 z-10 rounded px-1 py-px text-center text-[7px] font-bold uppercase leading-tight tracking-wide shadow ${
                      elevatorDestroyed
                        ? 'border border-red-400/75 bg-red-950/90 text-red-100'
                        : elevatorInLobby
                          ? 'border border-cyan-300/70 bg-indigo-950/90 text-cyan-100'
                          : 'border border-indigo-300/70 bg-cyan-950/85 text-cyan-50'
                    }`}
                  >
                    {elevatorDestroyed ? 'Shaft Dead' : elevatorInLobby ? 'Lobby' : 'On Floor'}
                  </span>
                )}

                {/* 2nd Story Staircase floor-link badge */}
                {stairLabel && (
                  <span
                    aria-hidden="true"
                    title={`Staircase — adjacent to ${stairLabel}`}
                    className="pointer-events-none absolute bottom-0.5 left-0.5 z-10 inline-flex items-center gap-0.5 rounded border border-amber-300/75 bg-slate-950/90 px-1 py-px font-mono text-[8px] font-bold leading-none text-amber-200 shadow"
                  >
                    {stairLabel}
                  </span>
                )}

                {/* 2nd Story Erected Portable Ladder segment marker */}
                {hasPortableLadder && (
                  <span
                    aria-hidden="true"
                    title={`Portable ladder (${floorIndex === 0 ? 'Lower segment — 1 AP climb, 2 AP carrying' : 'Upper segment — max 1 firefighter'})`}
                    className="pointer-events-none absolute inset-x-1 bottom-0.5 z-10 flex items-center justify-center gap-1 rounded border border-amber-200/90 bg-amber-400/95 px-1 py-px text-[8px] font-black uppercase leading-none text-slate-950 shadow-md"
                  >
                    <span
                      className="inline-block h-2.5 w-3 rounded-[1px] border-x-[1.5px] border-slate-950"
                      style={{
                        backgroundImage:
                          'repeating-linear-gradient(180deg, transparent 0px, transparent 2px, #0f172a 2px, #0f172a 3.2px)',
                      }}
                    />
                    {floorIndex === 0 ? '↑' : '↓'}
                  </span>
                )}

                {/* Hot Spot marker (tucked under hazards/tokens) */}
                {isHotSpot && <HotSpotMarker />}

                {/* Organic oil-painted animated hazard tokens */}
                {hazard === 'fire' && <FireToken cellNum={cellNum} />}
                {hazard === 'smoke' && <SmokeToken cellNum={cellNum} />}

                {/* Brief painted False Alarm medallion reveal */}
                {falseAlarmFlashes[cellNum] !== undefined && (
                  <FalseAlarmRevealToken key={falseAlarmFlashes[cellNum]} />
                )}

                {/* Hazmat barrel token */}
                {isHazmat && (
                  <HazmatToken
                    clickable={Boolean(isMyTurn && activePlayer && activePlayer.location === cellNum)}
                    onClick={() => onAction({ type: 'TOGGLE_CARRY_HAZMAT' })}
                  />
                )}

                {/* Firefighter tokens */}
                {occupants.length > 0 && (
                  <div className="pointer-events-none absolute inset-1 z-20 flex flex-wrap items-center justify-center gap-0.5">
                    {occupants.map((p) => {
                      const isActive = activePlayer?.id === p.id
                      return (
                        <div key={p.id} className="relative">
                          <AvatarImg
                            src={p.avatar}
                            alt={p.name}
                            showRim={!isActive && !p.knockedDown}
                            className={`${
                              occupants.length === 1 ? 'h-10 w-10' : 'h-7 w-7'
                            } shadow-[0_3px_10px_rgba(0,0,0,0.75)] transition-transform duration-150 ${
                              p.knockedDown
                                ? 'opacity-70 -rotate-90 border-2 border-red-400 ring-2 ring-red-500/50'
                                : isActive
                                  ? 'scale-105 border-2 border-amber-300 ring-2 ring-amber-300/65'
                                  : commandTarget?.id === p.id
                                    ? 'border-2 border-sky-300 ring-2 ring-sky-300/70'
                                    : ''
                            }`}
                          />
                          {p.knockedDown && (
                            <span
                              title="Knocked Down — needs Medic treatment or rescue to Ambulance"
                              className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded border border-red-300 bg-red-950/95 px-1 text-[7px] font-bold uppercase text-red-100 shadow whitespace-nowrap"
                            >
                              Down
                            </span>
                          )}
                          {p.carriedHazmat && (
                            <span
                              title="Carrying Hazmat barrel"
                              className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full border border-slate-950 bg-amber-400 text-[8px] font-black text-slate-950 shadow"
                            >
                              H
                            </span>
                          )}
                          {(p.ledVictimId ?? null) !== null && (
                            <span
                              title="Leading a treated victim"
                              className="absolute -bottom-1 -left-1 flex h-4 w-4 items-center justify-center rounded-full border border-slate-950 bg-teal-300 text-[9px] font-black text-slate-950 shadow"
                            >
                              +
                            </span>
                          )}
                          {p.carryingLadder && (
                            <span
                              title="Carrying collapsed portable ladder"
                              className="absolute -top-1 -left-1 rounded border border-slate-950 bg-amber-300 px-0.5 font-mono text-[7px] font-black leading-tight text-slate-950 shadow"
                            >
                              Ldr
                            </span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* POI / Victim token */}
                {victim && (
                  <VictimToken
                    victim={victim}
                    extraCount={Math.max(0, cellVictims.length - 1)}
                    clickable={Boolean(
                      isMyTurn &&
                        activePlayer &&
                        victim.status === 'revealed' &&
                        activePlayer.location === cellNum,
                    )}
                    onClick={() =>
                      onAction(
                        (victim.ledBy ?? null) !== null && victim.ledBy === activePlayer?.id
                          ? { type: 'TOGGLE_LEAD_VICTIM', victimId: victim.id }
                          : { type: 'TOGGLE_CARRY_VICTIM', victimId: victim.id },
                      )
                    }
                  />
                )}

                {/* Subtle exterior dice rulers */}
                {(outside || restricted) && occupants.length === 0 && !isAmbulance && !isEngine && !hasPortableLadder && (() => {
                  const isRowRuler = (col === 0 || col === boardCols - 1) && row >= 1 && row <= boardRows - 2
                  const isColRuler = (row === 0 || row === boardRows - 1) && col >= 1 && col <= boardCols - 2
                  if (!isRowRuler && !isColRuler) return null
                  const isBeach = room.mapId === 'beach'
                  const label = isRowRuler ? (isTwoStory && floorIndex === 1 ? row + 4 : row) : col
                  const toneClass = isRowRuler
                    ? isBeach
                      ? 'text-red-900/75'
                      : isTwoStory && floorIndex === 1
                        ? 'text-slate-950/85'
                        : 'text-red-200/70 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]'
                    : isBeach
                      ? 'text-stone-900/75'
                      : isTwoStory && floorIndex === 1
                        ? 'text-red-900/85'
                        : 'text-amber-100/65 drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]'
                  return (
                    <span
                      aria-hidden="true"
                      className={`pointer-events-none font-mono text-[10px] font-semibold tabular-nums ${toneClass}`}
                    >
                      {label}
                    </span>
                  )
                })()}

                {/* Layer 4: Shared thick white walls & circular door hinge badges */}
                {eastBnd && (
                  <BoundaryEdge
                    boundary={eastBnd}
                    orientation="east"
                    interactive={eastInteractive && !interactionLocked}
                    chopCost={chopCost}
                    isCommandDoor={eastCommandDoor}
                    isRepairWall={eastRepairWall}
                    isDestroyedElevator={eastElevatorDestroyed}
                    elevatorInLobby={eastElevatorInLobby}
                    stepHighlighted={focusBoundarySet.has(eastBnd.key)}
                    onClick={() => {
                      if (interactionLocked) return
                      if (eastCommandDoor && commandTarget) {
                        onAction({ type: 'COMMAND_DOOR', targetPlayerId: commandTarget.id, key: eastBnd.key })
                        if (commandBudget <= 1) onCommandDone?.()
                        return
                      }
                      if (eastRepairWall) {
                        onAction({ type: 'REPAIR_WALL', key: eastBnd.key })
                        return
                      }
                      onAction(
                        eastBnd.kind === 'door' || eastBnd.isWindow
                          ? { type: 'TOGGLE_DOOR', key: eastBnd.key }
                          : { type: 'DAMAGE_WALL', key: eastBnd.key },
                      )
                    }}
                  />
                )}
                {southBnd && (
                  <BoundaryEdge
                    boundary={southBnd}
                    orientation="south"
                    interactive={southInteractive && !interactionLocked}
                    chopCost={chopCost}
                    isCommandDoor={southCommandDoor}
                    isRepairWall={southRepairWall}
                    stepHighlighted={focusBoundarySet.has(southBnd.key)}
                    onClick={() => {
                      if (interactionLocked) return
                      if (southCommandDoor && commandTarget) {
                        onAction({ type: 'COMMAND_DOOR', targetPlayerId: commandTarget.id, key: southBnd.key })
                        if (commandBudget <= 1) onCommandDone?.()
                        return
                      }
                      if (southRepairWall) {
                        onAction({ type: 'REPAIR_WALL', key: southBnd.key })
                        return
                      }
                      onAction(
                        southBnd.kind === 'door' || southBnd.isWindow
                          ? { type: 'TOGGLE_DOOR', key: southBnd.key }
                          : { type: 'DAMAGE_WALL', key: southBnd.key },
                      )
                    }}
                  />
                )}
              </div>
            )
          })}

          {/* Layer 5: SVG directional blast arrows & pulsing Target Reticle */}
          {((stepHighlight && stepHighlight.links.length > 0) ||
            (reticleCell !== null && getCellFloor(room.mapId, reticleCell) === floorIndex)) && (
            <svg
              aria-hidden="true"
              viewBox={`0 0 ${boardCols * 10} ${boardRows * 10}`}
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 z-30 h-full w-full overflow-visible"
            >
              <defs>
                <filter id={`cmd-blast-glow-${floorIndex}`} x="-30%" y="-30%" width="160%" height="160%">
                  <feGaussianBlur stdDeviation="0.65" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
                <marker
                  id={`step-arrow-shock-${floorIndex}`}
                  viewBox="0 0 10 10"
                  refX="7"
                  refY="5"
                  markerWidth="4.2"
                  markerHeight="4.2"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#ff6b4a" />
                </marker>
                <marker
                  id={`step-arrow-redirect-${floorIndex}`}
                  viewBox="0 0 10 10"
                  refX="7"
                  refY="5"
                  markerWidth="4"
                  markerHeight="4"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#22d3ee" />
                </marker>
              </defs>

              {stepHighlight &&
                stepHighlight.links
                  .filter(
                    (link) =>
                      getCellFloor(room.mapId, link.from) === floorIndex &&
                      getCellFloor(room.mapId, link.to) === floorIndex,
                  )
                  .map((link, idx) => {
                    const fLocal = link.from - cellOffset
                    const tLocal = link.to - cellOffset
                    const fr = Math.floor(fLocal / boardCols)
                    const fc = fLocal % boardCols
                    const tr = Math.floor(tLocal / boardCols)
                    const tc = tLocal % boardCols
                    const x1 = fc * 10 + 5
                    const y1 = fr * 10 + 5
                    const x2 = tc * 10 + 5
                    const y2 = tr * 10 + 5
                    const isRedirect = link.kind === 'redirect'
                    if (isRedirect) {
                      return (
                        <line
                          key={`${link.from}-${link.to}-${idx}`}
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#22d3ee"
                          strokeWidth="0.95"
                          strokeDasharray="2.2 1.6"
                          strokeLinecap="round"
                          markerEnd={`url(#step-arrow-redirect-${floorIndex})`}
                          opacity={0.95}
                        />
                      )
                    }
                    return (
                      <g key={`${link.from}-${link.to}-${idx}`} filter={`url(#cmd-blast-glow-${floorIndex})`}>
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#ef4444"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          opacity={0.5}
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#fb923c"
                          strokeWidth="1.25"
                          strokeLinecap="round"
                          markerEnd={`url(#step-arrow-shock-${floorIndex})`}
                          opacity={0.98}
                        />
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke="#fef3c7"
                          strokeWidth="0.5"
                          strokeDasharray="1.8 4.2"
                          strokeLinecap="round"
                          className="animate-blast-arrow-dash"
                          opacity={0.9}
                        />
                      </g>
                    )
                  })}

              {/* Pulsing orange/red crosshair Target Reticle on rolled cell */}
              {reticleCell !== null &&
                getCellFloor(room.mapId, reticleCell) === floorIndex &&
                (() => {
                  const rLocal = reticleCell - cellOffset
                  const rr = Math.floor(rLocal / boardCols)
                  const rc = rLocal % boardCols
                  const x = rc * 10
                  const y = rr * 10
                  const cx = x + 5
                  const cy = y + 5
                  const primary =
                    reticleTone === 'danger'
                      ? '#ef4444'
                      : reticleTone === 'smoke'
                        ? '#f59e0b'
                        : '#fb923c'
                  const highlight =
                    reticleTone === 'danger' ? '#fca5a5' : '#fde68a'
                  return (
                    <g className="animate-reticle-lock" filter={`url(#cmd-blast-glow-${floorIndex})`}>
                      {/* Outer lock-on corner brackets */}
                      <path
                        d={`M ${x + 0.6} ${y + 2.6} L ${x + 0.6} ${y + 0.6} L ${x + 2.6} ${y + 0.6}
                            M ${x + 7.4} ${y + 0.6} L ${x + 9.4} ${y + 0.6} L ${x + 9.4} ${y + 2.6}
                            M ${x + 9.4} ${y + 7.4} L ${x + 9.4} ${y + 9.4} L ${x + 7.4} ${y + 9.4}
                            M ${x + 2.6} ${y + 9.4} L ${x + 0.6} ${y + 9.4} L ${x + 0.6} ${y + 7.4}`}
                        fill="none"
                        stroke={highlight}
                        strokeWidth="0.7"
                        strokeLinecap="square"
                      />
                      {/* Pulsing crosshair ring & cardinal ticks */}
                      <g className="animate-reticle-pulse">
                        <circle
                          cx={cx}
                          cy={cy}
                          r="3.8"
                          fill={primary}
                          fillOpacity="0.14"
                          stroke={primary}
                          strokeWidth="0.7"
                        />
                        <circle
                          cx={cx}
                          cy={cy}
                          r="2.1"
                          fill="none"
                          stroke={highlight}
                          strokeWidth="0.35"
                          strokeDasharray="1.1 1.1"
                        />
                        <line x1={cx} y1={y - 0.8} x2={cx} y2={cy - 2.2} stroke={highlight} strokeWidth="0.55" />
                        <line x1={cx} y1={cy + 2.2} x2={cx} y2={y + 10.8} stroke={highlight} strokeWidth="0.55" />
                        <line x1={x - 0.8} y1={cy} x2={cx - 2.2} y2={cy} stroke={highlight} strokeWidth="0.55" />
                        <line x1={cx + 2.2} y1={cy} x2={x + 10.8} y2={cy} stroke={highlight} strokeWidth="0.55" />
                      </g>
                    </g>
                  )
                })()}
            </svg>
          )}
        </div>
      </div>

      {/* Unboxed compact legend */}
      {!hideLegend && (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-400">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-[2px] border border-stone-400 bg-stone-100" aria-hidden="true" />
          Intact wall (2 AP)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-[2px] border border-amber-950 bg-amber-600" aria-hidden="true" />
          Damaged wall
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="flex h-4 w-4 items-center justify-center rounded-full border border-stone-700 bg-stone-50 text-amber-800" aria-hidden="true">
            <DoorClosed className="h-2.5 w-2.5" />
          </span>
          Closed door (1 AP)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="flex h-4 w-4 items-center justify-center rounded-full border border-emerald-700 bg-emerald-50 text-emerald-700" aria-hidden="true">
            <DoorOpen className="h-2.5 w-2.5" />
          </span>
          Open door
        </span>
        <span className="inline-flex items-center gap-1.5">
          <img
            src="/images/hazards/fire.png"
            alt=""
            referrerPolicy="no-referrer"
            className="h-4 w-4 object-contain"
            aria-hidden="true"
          />
          Fire (2 AP)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <img
            src="/images/hazards/smoke.png"
            alt=""
            referrerPolicy="no-referrer"
            className="h-4 w-4 object-contain"
            aria-hidden="true"
          />
          Smoke (1 AP)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <img
            src="/images/victims/unrevealed.jpg"
            alt=""
            referrerPolicy="no-referrer"
            className="h-4 w-4 rounded-full border border-amber-300/80 object-cover"
            aria-hidden="true"
          />
          POI
        </span>
        <span className="inline-flex items-center gap-1.5">
          <img
            src="/images/victims/falseAlarm.jpg"
            alt=""
            referrerPolicy="no-referrer"
            className="h-4 w-4 rounded-full border border-slate-400/80 object-cover"
            aria-hidden="true"
          />
          False alarm
        </span>
        {isExperienced && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <img
                src="/images/tokens/hotspot.jpg"
                alt=""
                referrerPolicy="no-referrer"
                className="h-4 w-4 rounded-full border border-orange-300/80 object-cover"
                aria-hidden="true"
              />
              Hot spot ({room.hotSpots.length} · {room.hotSpotReserve ?? 0} reserve)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <img
                src="/images/tokens/hazmat_barrel.jpg"
                alt=""
                referrerPolicy="no-referrer"
                className="h-4 w-4 rounded-full border border-amber-400/80 object-cover"
                aria-hidden="true"
              />
              Hazmat ({room.hazmatCells.length})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Siren className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
              Engine bay
            </span>
            {!isHighRise && (
              <span className="inline-flex items-center gap-1.5">
                <Radio className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                Ambulance bay
              </span>
            )}
          </>
        )}
        {isBrownstone && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-4 rounded-[2px] border border-amber-200/80 bg-slate-900" aria-hidden="true" />
            Shared wall (impassable)
          </span>
        )}
        {isHighRise && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[2px] border border-cyan-600 bg-cyan-200" aria-hidden="true" />
              Light wall (1-hit)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[2px] border-2 border-slate-500 bg-slate-950" aria-hidden="true" />
              Reinforced wall
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[2px] border border-cyan-200 bg-indigo-700" aria-hidden="true" />
              Elevator door (2 AP)
            </span>
          </>
        )}
        {isTwoStory && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-4 rounded-[2px] border border-sky-200"
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(135deg, #38bdf8 0px, #38bdf8 2.5px, #1d4ed8 2.5px, #1d4ed8 5px)',
                }}
                aria-hidden="true"
              />
              Window (1 AP open, 1-hit wall)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[2px] border border-cyan-600 bg-cyan-200" aria-hidden="true" />
              Light wall (1-hit)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="rounded border border-amber-300/75 bg-[#0F1319] px-1 font-mono text-[10px] font-bold text-amber-200" aria-hidden="true">
                ↑↓
              </span>
              Staircase (connects floors)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="rounded border border-amber-200 bg-amber-400 px-1 font-mono text-[10px] font-black text-slate-950" aria-hidden="true">
                Ldr
              </span>
              Portable ladder (2 AP erect, 1/2 AP climb)
            </span>
          </>
        )}
      </div>
      )}
    </div>
  )
}
