import { AlertTriangle, DoorOpen, Flame, HelpCircle, ShieldAlert } from 'lucide-react'
import {
  BOARD_COLS,
  BOARD_ROWS,
  getAmbulanceSpotConfig,
  getAmbulanceSpotsForMap,
  getEngineSpotConfig,
  getEngineSpotsForMap,
  getRoleConfig,
  isCellInQuadrant,
} from '@/shared/constants'
import {
  boundaryKey,
  canPassBetween,
  cellCoords,
  getExteriorEdgeLabel,
  getMoveCost,
  getPlayerRole,
  isInsideBuilding,
  isOutsideBuilding,
} from '@/shared/engine'
import { getStepCellBadgeLabel, type StepHighlightOverlay } from '@/shared/resolution'
import type { GameAction, RoomState } from '@/shared/types'
import { AvatarImg } from './AvatarPicker'
import BoardRoomsLayer from './BoardRoomsLayer'

export type BoardMode = 'auto' | 'extinguish-1' | 'extinguish-2' | 'scan' | 'command'

interface GameBoardProps {
  room: RoomState
  isMyTurn: boolean
  mode: BoardMode
  pendingVehicle: 'engine' | 'ambulance' | null
  commandTargetId: string | null
  stepHighlight?: StepHighlightOverlay | null
  recapHighlightCells?: number[] | null
  onAction: (action: GameAction) => void
  onResetMode?: () => void
}

export default function GameBoard({
  room,
  isMyTurn,
  mode,
  pendingVehicle,
  commandTargetId,
  stepHighlight = null,
  recapHighlightCells = null,
  onAction,
  onResetMode,
}: GameBoardProps) {
  const activePlayer = room.players[room.currentPlayerIndex] ?? null
  const isExperienced = room.ruleset === 'experienced'
  const engineSpots = isExperienced ? getEngineSpotsForMap(room.mapId) : []
  const ambulanceSpots = isExperienced ? getAmbulanceSpotsForMap(room.mapId) : []
  const placedEngine =
    isExperienced && room.vehicles.engineSpot
      ? getEngineSpotConfig(room.vehicles.engineSpot, room.mapId)
      : null
  const placedAmbulance =
    isExperienced && room.mapId !== 'highrise' && room.vehicles.ambulanceSpot
      ? getAmbulanceSpotConfig(room.vehicles.ambulanceSpot, room.mapId)
      : null

  const pendingShot = room.pendingDeckGun
  const stepFocusSet = new Set(stepHighlight?.focusCells ?? [])
  const stepSecondarySet = new Set(stepHighlight?.secondaryCells ?? [])
  const stepBoundarySet = new Set(stepHighlight?.focusBoundaries ?? [])
  const recapSet = new Set(recapHighlightCells ?? [])
  const stepBadge = stepHighlight ? getStepCellBadgeLabel(stepHighlight.phase) : null

  const commandTarget = commandTargetId
    ? room.players.find((p) => p.id === commandTargetId) ?? null
    : null

  const handleCellClick = (cell: number) => {
    if (!isMyTurn || !activePlayer || room.phase !== 'playing') return

    if (pendingVehicle === 'engine') {
      const spot = engineSpots.find((s) => s.cells.includes(cell))
      if (spot) onAction({ type: 'PLACE_VEHICLE', vehicle: 'engine', spot: spot.id })
      return
    }
    if (pendingVehicle === 'ambulance') {
      const spot = ambulanceSpots.find((s) => s.cells.includes(cell))
      if (spot) onAction({ type: 'PLACE_VEHICLE', vehicle: 'ambulance', spot: spot.id })
      return
    }

    if (activePlayer.location === -1) {
      if (isOutsideBuilding(cell)) onAction({ type: 'DEPLOY', cell })
      return
    }

    if (mode === 'scan') {
      onAction({ type: 'SCAN_POI', cell })
      onResetMode?.()
      return
    }

    if (mode === 'command' && commandTarget) {
      onAction({ type: 'COMMAND_MOVE', targetPlayerId: commandTarget.id, to: cell })
      return
    }

    if (mode === 'extinguish-1' || mode === 'extinguish-2') {
      onAction({
        type: 'EXTINGUISH',
        cell,
        amount: mode === 'extinguish-2' ? 2 : 1,
      })
      return
    }

    // Smart auto mode
    if (cell === activePlayer.location) {
      if (room.hazards[cell]) {
        onAction({ type: 'EXTINGUISH', cell, amount: room.hazards[cell] === 'fire' ? 2 : 1 })
        return
      }
      const victim = room.victims.find((v) => v.status === 'revealed' && v.location === cell)
      if (victim && activePlayer.carriedVictimId === null && !activePlayer.carriedHazmat) {
        onAction({ type: 'PICKUP_VICTIM', victimId: victim.id })
      }
      return
    }

    if (canPassBetween(room, activePlayer.location, cell)) {
      if (room.hazards[cell] === 'fire' && activePlayer.ap >= 2 && getMoveCost(room, activePlayer, cell) > activePlayer.ap) {
        onAction({ type: 'EXTINGUISH', cell, amount: 1 })
        return
      }
      onAction({ type: 'MOVE', to: cell })
    }
  }

  const handleBoundaryClick = (key: string) => {
    if (!isMyTurn || !activePlayer || room.phase !== 'playing' || activePlayer.location === -1) return
    const bnd = room.boundaries[key]
    if (!bnd) return
    if (bnd.kind === 'door') {
      onAction({ type: 'TOGGLE_DOOR', key })
    } else if (bnd.status > 0 && isExperienced && getPlayerRole(activePlayer) === 'engineer') {
      onAction({ type: 'REPAIR_WALL', key })
    } else if (bnd.status < 2) {
      onAction({ type: 'CHOP_WALL', key })
    }
  }

  const cellWidthPct = 100 / BOARD_COLS
  const cellHeightPct = 100 / BOARD_ROWS

  return (
    <div
      className="relative isolate z-0 w-full select-none overflow-hidden rounded-lg border border-[#2A323D] bg-[#0B0E13] shadow-[0_18px_48px_rgba(0,0,0,0.65)]"
      style={{ aspectRatio: `${BOARD_COLS} / ${BOARD_ROWS}` }}
    >
      {/* Painted exterior & rooms backdrop */}
      <BoardRoomsLayer mapId={room.mapId} />

      {/* 10x8 grid of playable cells */}
      <div
        className="relative z-10 grid h-full w-full"
        style={{
          gridTemplateColumns: `repeat(${BOARD_COLS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${BOARD_ROWS}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: BOARD_ROWS * BOARD_COLS }, (_, cell) => {
          const { row, col } = cellCoords(cell)
          const inside = isInsideBuilding(cell)
          const hazard = room.hazards[cell]
          const hasHotSpot = room.hotSpots.includes(cell)
          const hasHazmat = room.hazmatCells.includes(cell)
          const victimsHere = room.victims.filter(
            (v) => (v.status === 'unrevealed' || v.status === 'revealed') && v.location === cell,
          )
          const playersHere = room.players.filter((p) => p.location === cell)
          const vehicleCovers =
            Boolean(placedEngine?.cells.includes(cell)) ||
            Boolean(placedAmbulance?.cells.includes(cell))

          const isEnginePlacementSpot =
            pendingVehicle === 'engine' && engineSpots.some((s) => s.cells.includes(cell))
          const isAmbPlacementSpot =
            pendingVehicle === 'ambulance' && ambulanceSpots.some((s) => s.cells.includes(cell))
          const isDeployTarget =
            isMyTurn &&
            room.phase === 'playing' &&
            !pendingVehicle &&
            activePlayer?.location === -1 &&
            isOutsideBuilding(cell)
          const isMoveTarget =
            isMyTurn &&
            room.phase === 'playing' &&
            !pendingVehicle &&
            activePlayer &&
            activePlayer.location !== -1 &&
            mode === 'auto' &&
            canPassBetween(room, activePlayer.location, cell)
          const isCommandTarget =
            mode === 'command' &&
            commandTarget &&
            canPassBetween(room, commandTarget.location, cell)
          const isDeckGunTarget = pendingShot?.targetCell === cell
          const isDeckGunSplash = pendingShot?.splashCells.includes(cell) ?? false
          const isInEngineQuad =
            placedEngine && !pendingShot && isCellInQuadrant(cell, placedEngine.quadrant)
          const isStepFocus = stepFocusSet.has(cell)
          const isStepSecondary = stepSecondarySet.has(cell)
          const isRecap = recapSet.has(cell)

          const ruler = !inside && !vehicleCovers && playersHere.length === 0
            ? getExteriorEdgeLabel(row, col)
            : null

          const ariaLabel = inside
            ? `Row ${row}, Col ${col}${hazard ? `, ${hazard}` : ''}`
            : ruler
              ? `Exterior ${ruler.axis} ${ruler.text}`
              : 'Exterior yard'

          return (
            <button
              key={cell}
              type="button"
              onClick={() => handleCellClick(cell)}
              aria-label={ariaLabel}
              className={`group relative flex items-center justify-center border border-slate-950/20 text-left transition-colors focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-amber-400 ${
                isEnginePlacementSpot
                  ? 'bg-red-500/30 ring-2 ring-inset ring-red-400/90 hover:bg-red-500/45'
                  : isAmbPlacementSpot
                    ? 'bg-sky-500/30 ring-2 ring-inset ring-sky-400/90 hover:bg-sky-500/45'
                    : isDeployTarget
                      ? 'bg-amber-400/18 ring-1 ring-inset ring-amber-400/55 hover:bg-amber-400/35'
                      : isCommandTarget
                        ? 'bg-violet-500/25 ring-2 ring-inset ring-violet-400/75 hover:bg-violet-500/40'
                        : isDeckGunTarget
                          ? 'bg-cyan-500/40 ring-2 ring-inset ring-cyan-200'
                          : isDeckGunSplash
                            ? 'bg-cyan-400/25 ring-1 ring-inset ring-cyan-300/70'
                            : isStepFocus
                              ? 'bg-red-500/35 ring-2 ring-inset ring-red-300'
                              : isStepSecondary
                                ? 'bg-amber-500/28 ring-2 ring-inset ring-amber-300/85'
                                : isRecap
                                  ? 'bg-amber-400/25 ring-2 ring-inset ring-amber-300'
                                  : isMoveTarget
                                    ? 'hover:bg-amber-400/20 hover:ring-1 hover:ring-inset hover:ring-amber-300/70'
                                    : inside
                                      ? 'hover:bg-white/10'
                                      : ''
              }`}
            >
              {/* Subtle exterior 1-6 row / 1-8 col ruler tick */}
              {ruler && (
                <span
                  aria-hidden="true"
                  className={`pointer-events-none font-mono text-[10px] font-bold tracking-wider drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] sm:text-[11px] ${
                    ruler.axis === 'row' ? 'text-red-200/65' : 'text-amber-200/65'
                  }`}
                >
                  {ruler.text}
                </span>
              )}

              {/* Subtle target quadrant corner mark when hovering deck gun */}
              {isInEngineQuad && !hazard && !victimsHere.length && playersHere.length === 0 && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0.5 right-0.5 h-1.5 w-1.5 rounded-full bg-cyan-400/15"
                />
              )}

              {/* Fire / Smoke hazard */}
              {hazard === 'fire' && (
                <div className="pointer-events-none absolute inset-[8%] flex items-center justify-center rounded-md bg-red-600/25">
                  <img
                    src="/images/hazards/fire.png"
                    alt="Fire"
                    className="h-full w-full object-contain drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
                  />
                </div>
              )}
              {hazard === 'smoke' && (
                <div className="pointer-events-none absolute inset-[12%] flex items-center justify-center opacity-90">
                  <img
                    src="/images/hazards/smoke.png"
                    alt="Smoke"
                    className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)]"
                  />
                </div>
              )}

              {/* Hot Spot badge */}
              {hasHotSpot && (
                <span
                  title="Hot Spot"
                  className="pointer-events-none absolute bottom-0.5 left-0.5 inline-flex items-center gap-0.5 rounded bg-[#0F1319]/90 px-1 py-0.5 font-mono text-[8px] font-bold uppercase text-amber-300 ring-1 ring-amber-400/75"
                >
                  <Flame className="h-2.5 w-2.5 fill-amber-400/40" aria-hidden="true" />
                  HOT
                </span>
              )}

              {/* Hazmat barrel token */}
              {hasHazmat && (
                <span
                  title="Hazmat Barrel"
                  className="pointer-events-none absolute top-0.5 left-0.5 inline-flex h-5 w-5 items-center justify-center rounded border border-amber-400/80 bg-[#0F1319]/90 text-amber-300 shadow"
                >
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              )}

              {/* POI / Victim token */}
              {victimsHere.length > 0 && (
                <span
                  className={`pointer-events-none absolute top-0.5 right-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full border text-xs font-bold shadow-md ${
                    victimsHere[0].status === 'unrevealed'
                      ? 'border-amber-300 bg-slate-950/95 text-amber-300'
                      : 'border-emerald-300 bg-emerald-600/95 text-white'
                  }`}
                >
                  {victimsHere[0].status === 'unrevealed' ? (
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  )}
                </span>
              )}

              {/* Firefighters standing on this space */}
              {playersHere.length > 0 && (
                <div className="pointer-events-none relative z-20 flex flex-wrap items-center justify-center gap-0.5">
                  {playersHere.map((p) => {
                    const isTurn = activePlayer?.id === p.id
                    const rCfg = getRoleConfig(getPlayerRole(p))
                    return (
                      <div
                        key={p.id}
                        title={`${p.name} (${rCfg.shortLabel})`}
                        className={`relative rounded-full ${
                          isTurn
                            ? 'ring-2 ring-[#F59E0B] shadow-[0_0_12px_rgba(245,158,11,0.75)]'
                            : 'ring-1 ring-white/75'
                        } ${p.knockedDown ? 'opacity-65 grayscale' : ''}`}
                      >
                        <AvatarImg
                          src={p.avatar}
                          alt={p.name}
                          showRim={false}
                          className="h-7 w-7 sm:h-8 sm:w-8"
                        />
                      </div>
                    )
                  })}
                </div>
              )}

              {/* Resolution step badge */}
              {isStepFocus && stepBadge && (
                <span className="pointer-events-none absolute top-0.5 left-0.5 z-30 rounded bg-red-600 px-1 py-0.5 font-mono text-[8px] font-bold uppercase tracking-wider text-white shadow">
                  {stepBadge}
                </span>
              )}
              {isStepFocus && (
                <span
                  aria-hidden="true"
                  className="animate-reticle-pulse pointer-events-none absolute inset-[6%] z-20 rounded-md border-2 border-red-300/90 shadow-[0_0_18px_rgba(239,68,68,0.65)]"
                />
              )}
            </button>
          )
        })}
      </div>

      {/* Vehicle sprites positioned over their 2 parking bay cells */}
      {placedEngine && (
        <VehicleSprite
          src="/images/vehicles/fire_engine_top.png"
          alt="Fire Engine"
          cells={placedEngine.cells}
          rotationDeg={placedEngine.rotationDeg}
          tint="border-red-400/75"
        />
      )}
      {placedAmbulance && (
        <VehicleSprite
          src="/images/vehicles/ambulance_top.png"
          alt="Ambulance"
          cells={placedAmbulance.cells}
          rotationDeg={placedAmbulance.rotationDeg}
          tint="border-sky-400/75"
        />
      )}

      {/* Walls & Doors layer */}
      <div className="pointer-events-none absolute inset-0 z-20">
        {Object.values(room.boundaries).map((bnd) => {
          if (bnd.status === 2) return null
          const ca = cellCoords(bnd.a)
          const cb = cellCoords(bnd.b)
          const isHorizontal = ca.row !== cb.row
          const highlighted = stepBoundarySet.has(bnd.key)

          const style = isHorizontal
            ? {
                left: `${ca.col * cellWidthPct}%`,
                top: `${Math.max(ca.row, cb.row) * cellHeightPct}%`,
                width: `${cellWidthPct}%`,
                height: '6px',
                transform: 'translateY(-50%)',
              }
            : {
                left: `${Math.max(ca.col, cb.col) * cellWidthPct}%`,
                top: `${ca.row * cellHeightPct}%`,
                width: '6px',
                height: `${cellHeightPct}%`,
                transform: 'translateX(-50%)',
              }

          if (bnd.kind === 'door') {
            return (
              <button
                key={bnd.key}
                type="button"
                onClick={() => handleBoundaryClick(bnd.key)}
                title={bnd.status === 1 ? 'Open door (click to close)' : 'Closed door (click to open)'}
                style={style}
                className="pointer-events-auto absolute flex items-center justify-center rounded-sm focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <span
                  className={`flex h-4 w-4 items-center justify-center rounded-full border text-white shadow ${
                    bnd.status === 1
                      ? 'border-emerald-300 bg-emerald-600/95'
                      : 'border-amber-200 bg-amber-700/95'
                  }`}
                >
                  <DoorOpen className="h-2.5 w-2.5" aria-hidden="true" />
                </span>
              </button>
            )
          }

          return (
            <button
              key={bnd.key}
              type="button"
              onClick={() => handleBoundaryClick(bnd.key)}
              title={
                bnd.status === 1
                  ? 'Damaged wall (click to chop or repair)'
                  : 'Intact wall (click to chop)'
              }
              style={style}
              className={`pointer-events-auto absolute rounded-sm transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                highlighted
                  ? 'bg-red-400 shadow-[0_0_10px_rgba(248,113,113,0.9)]'
                  : bnd.status === 1
                    ? 'border border-dashed border-amber-300 bg-orange-500/85'
                    : bnd.wallType === 'shared'
                      ? 'bg-slate-200 ring-1 ring-slate-900'
                      : 'bg-white shadow-[0_0_2px_rgba(0,0,0,0.9)]'
              }`}
            />
          )
        })}
      </div>

      {/* Blast direction SVG arrows for active resolution step */}
      {stepHighlight && stepHighlight.links.length > 0 && (
        <svg
          className="pointer-events-none absolute inset-0 z-30 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {stepHighlight.links.map((link, idx) => {
            const from = cellCoords(link.from)
            const to = cellCoords(link.to)
            const x1 = (from.col + 0.5) * cellWidthPct
            const y1 = (from.row + 0.5) * cellHeightPct
            const x2 = (to.col + 0.5) * cellWidthPct
            const y2 = (to.row + 0.5) * cellHeightPct
            return (
              <line
                key={`${link.from}-${link.to}-${idx}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#f87171"
                strokeWidth="0.9"
                strokeLinecap="round"
                strokeDasharray="1.8 1.2"
              />
            )
          })}
        </svg>
      )}
    </div>
  )
}

function VehicleSprite({
  src,
  alt,
  cells,
  rotationDeg,
  tint,
}: {
  src: string
  alt: string
  cells: [number, number]
  rotationDeg: number
  tint: string
}) {
  const c1 = cellCoords(cells[0])
  const c2 = cellCoords(cells[1])
  const minRow = Math.min(c1.row, c2.row)
  const maxRow = Math.max(c1.row, c2.row)
  const minCol = Math.min(c1.col, c2.col)
  const maxCol = Math.max(c1.col, c2.col)

  const left = (minCol / BOARD_COLS) * 100
  const top = (minRow / BOARD_ROWS) * 100
  const width = ((maxCol - minCol + 1) / BOARD_COLS) * 100
  const height = ((maxRow - minRow + 1) / BOARD_ROWS) * 100

  return (
    <div
      className={`pointer-events-none absolute z-15 flex items-center justify-center overflow-hidden rounded-sm border bg-slate-950/35 ${tint}`}
      style={{
        left: `${left}%`,
        top: `${top}%`,
        width: `${width}%`,
        height: `${height}%`,
      }}
    >
      <img
        src={src}
        alt={alt}
        className="h-full w-full object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.75)]"
        style={{
          transform: rotationDeg === 90 || rotationDeg === 270 ? `rotate(${rotationDeg - 90}deg)` : `rotate(${rotationDeg}deg)`,
        }}
      />
    </div>
  )
}

// Keep unused boundaryKey import clean for type usage
export { boundaryKey }
