import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Droplets,
  Flame,
  FolderOpen,
  Footprints,
  HeartPulse,
  RefreshCw,
  RotateCcw,
  ScanEye,
  ShieldAlert,
  Undo2,
  Waves,
  Wrench,
  X,
} from 'lucide-react'
import ApPips from '@/components/ApPips'
import { AvatarImg } from '@/components/AvatarPicker'
import BrandWordmark from '@/components/BrandWordmark'
import DiceRollOverlay, { extractDiceRollInfo } from '@/components/DiceRollOverlay'
import FirePhaseRecapBanner from '@/components/FirePhaseRecapBanner'
import GameBoard, { type BoardMode } from '@/components/GameBoard'
import HazardProbabilityWidget from '@/components/HazardProbabilityWidget'
import MapPicker from '@/components/MapPicker'
import OutcomeModal from '@/components/OutcomeModal'
import RoleCard, { RoleCardModal } from '@/components/RoleCard'
import RulesetPicker from '@/components/RulesetPicker'
import ScenarioPicker from '@/components/ScenarioPicker'
import SessionsPanel from '@/components/SessionsPanel'
import SetupPhaseBanner from '@/components/SetupPhaseBanner'
import StepPlaybackBanner from '@/components/StepPlaybackBanner'
import { TurnHistoryPanel } from '@/components/TurnHistoryDrawer'
import { useSessions } from '@/contexts/SessionsContext'
import {
  loadAutoPlaySteps,
  loadPlaybackSpeed,
  saveAutoPlaySteps,
  savePlaybackSpeed,
  type PlaybackSpeed,
} from '@/lib/storage'
import { realtimeClient } from '@/lib/wsClient'
import {
  AP_COSTS,
  getEngineSpotConfig,
  getMapLabel,
  getRoleConfig,
  LOSE_VICTIMS_LOST,
  MAX_WALL_DAMAGE,
  QUADRANT_BOUNDS,
  SPECIALIST_ROLES,
  WIN_RESCUED,
} from '@/shared/constants'
import {
  canClearHotSpot,
  countLost,
  countRescued,
  countWallDamage,
  getCrewChangeBlockReason,
  getDeckGunApCost,
  getDeckGunBlockReason,
  getDriveVehicleBlockReason,
  getExtinguishCosts,
  getPendingVehiclePlacement,
  getPlayerRole,
  isInEngineBay,
} from '@/shared/engine'
import { applyResolutionSnapshot, toStepHighlight } from '@/shared/resolution'
import type { GameAction, ResolutionSequence, SpecialistRoleId } from '@/shared/types'
import { useAppDispatch, useAppSelector } from '@/store'
import {
  applySoloAction,
  createSoloGame,
  setSoloSquadSize,
  updateSoloSeat,
} from '@/store/gameSlice'

type SideTab = 'history' | 'hazards' | 'legend'

interface GamePageProps {
  mode: 'solo' | 'multiplayer'
}

export default function GamePage({ mode }: GamePageProps) {
  const { roomId } = useParams()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { activeSoloSessionId, activeMpSessionId, flushActiveSave } = useSessions()

  const profile = useAppSelector((s) => s.hotspot.profile)
  const soloRoom = useAppSelector((s) => s.hotspot.soloRoom)
  const multiplayerRoom = useAppSelector((s) => s.hotspot.multiplayerRoom)
  const myPlayerId = useAppSelector((s) => s.hotspot.myPlayerId)

  const [boardMode, setBoardMode] = useState<BoardMode>('auto')
  const [commandTargetId, setCommandTargetId] = useState<string | null>(null)
  const [sideTab, setSideTab] = useState<SideTab>('history')
  const [sessionsOpen, setSessionsOpen] = useState(false)
  const [showRoleSwap, setShowRoleSwap] = useState(false)
  const [inspectRole, setInspectRole] = useState<SpecialistRoleId | null>(null)
  const [hoveredSwapRole, setHoveredSwapRole] = useState<SpecialistRoleId | null>(null)
  const [recapHighlightCells, setRecapHighlightCells] = useState<number[] | null>(null)
  const [showRecap, setShowRecap] = useState(false)

  // Step playback state
  const [activeSequence, setActiveSequence] = useState<ResolutionSequence | null>(null)
  const [stepIndex, setStepIndex] = useState(0)
  const [isPlayingSteps, setIsPlayingSteps] = useState(false)
  const [speed, setSpeed] = useState<PlaybackSpeed>(() => loadPlaybackSpeed())
  const [autoPlayEnabled, setAutoPlayEnabled] = useState<boolean>(() => loadAutoPlaySteps())
  const [dismissedRollKey, setDismissedRollKey] = useState<string | null>(null)
  const [seenResolutionId, setSeenResolutionId] = useState<string | null>(null)

  useEffect(() => {
    if (mode === 'solo') {
      if (!soloRoom) {
        dispatch(createSoloGame({ squadSize: 2, startImmediately: false }))
      }
      return
    }
    if (!roomId) {
      navigate('/lobby')
      return
    }
    realtimeClient.joinRoom(roomId, profile.displayName, profile.avatar)
  }, [mode, roomId]) // eslint-disable-line react-hooks/exhaustive-deps

  const room = mode === 'solo' ? soloRoom : multiplayerRoom
  const isExperienced = room?.ruleset === 'experienced'
  const activePlayer = room?.players[room.currentPlayerIndex] ?? null
  const activeRole = activePlayer ? getPlayerRole(activePlayer) : null
  const isMyTurn =
    mode === 'solo'
      ? true
      : Boolean(activePlayer && myPlayerId && activePlayer.id === myPlayerId)

  const pendingVehicle =
    room && isExperienced && room.phase === 'playing' ? getPendingVehiclePlacement(room) : null

  const handleAction = useCallback(
    (action: GameAction) => {
      if (mode === 'solo') {
        dispatch(applySoloAction(action))
      } else if (roomId) {
        realtimeClient.sendAction(roomId, action)
      }
    },
    [mode, roomId, dispatch],
  )

  // Trigger resolution step playback when a new turn resolution arrives
  useEffect(() => {
    const seq = room?.lastResolution
    if (!seq || seq.id === seenResolutionId) return
    setSeenResolutionId(seq.id)
    setActiveSequence(seq)
    setStepIndex(0)
    setIsPlayingSteps(autoPlayEnabled)
    setShowRecap(true)
  }, [room?.lastResolution?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setDismissedRollKey(null)
  }, [activeSequence?.id, stepIndex])

  useEffect(() => {
    if (!activeSequence || !isPlayingSteps) return
    const delay = Math.round(1400 / speed)
    const timer = window.setTimeout(() => {
      if (stepIndex < activeSequence.steps.length - 1) {
        setStepIndex((i) => i + 1)
      } else {
        setIsPlayingSteps(false)
        setActiveSequence(null)
      }
    }, delay)
    return () => window.clearTimeout(timer)
  }, [activeSequence, isPlayingSteps, stepIndex, speed])

  // Escape closes Crew Change role overlay
  useEffect(() => {
    if (!showRoleSwap) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        setShowRoleSwap(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showRoleSwap])

  // Auto-close overlay if Crew Change is no longer valid
  const crewChangeBlockReason =
    room && activePlayer && isExperienced ? getCrewChangeBlockReason(room, activePlayer) : 'Unavailable'
  useEffect(() => {
    if (showRoleSwap && crewChangeBlockReason) {
      setShowRoleSwap(false)
    }
  }, [showRoleSwap, crewChangeBlockReason])

  const takenRoles = useMemo(() => {
    const set = new Set<SpecialistRoleId>()
    if (!room || !activePlayer) return set
    for (const p of room.players) {
      if (p.id !== activePlayer.id) set.add(getPlayerRole(p))
    }
    return set
  }, [room, activePlayer])

  if (!room) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0E1116] p-6 text-slate-300">
        Loading mission control…
      </div>
    )
  }

  // Waiting / Pre-mission staging view
  if (room.phase === 'waiting') {
    return (
      <div className="min-h-screen bg-[#0E1116] text-slate-100">
        <header className="border-b border-[#2A323D] bg-[#0F1319] px-4 py-3">
          <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
            <Link to="/" className="group">
              <BrandWordmark />
            </Link>
            <button
              type="button"
              onClick={() => setSessionsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#2A323D] bg-[#161B22] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400/70"
            >
              <FolderOpen className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              Sessions
            </button>
          </div>
        </header>

        <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="flex flex-col gap-5 rounded-xl border border-[#2A323D] bg-[#161B22] p-5">
            <div>
              <h1 className="font-display text-3xl font-bold uppercase tracking-wide text-slate-50">
                {room.name}
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                Configure your map, ruleset, and squad before deployment.
              </p>
            </div>
            <MapPicker
              value={room.mapId}
              onChange={(mapId) => handleAction({ type: 'SET_MAP', mapId })}
              compact
            />
            <RulesetPicker
              ruleset={room.ruleset}
              difficulty={room.difficulty}
              onChange={(ruleset, difficulty) =>
                handleAction({ type: 'SET_RULESET', ruleset, difficulty })
              }
              compact
            />
            {isExperienced && (
              <ScenarioPicker
                value={room.scenarios}
                onChange={(scenarios) => handleAction({ type: 'SET_SCENARIOS', scenarios })}
                compact
              />
            )}
          </section>

          <section className="flex flex-col gap-4 rounded-xl border border-[#2A323D] bg-[#161B22] p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold uppercase text-slate-100">
                Squad Roster ({room.players.length})
              </h2>
              {mode === 'solo' && (
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => dispatch(setSoloSquadSize(n))}
                      className={`h-6 w-6 rounded border font-mono text-[11px] font-bold ${
                        room.players.length === n
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-[#2A323D] bg-[#0F1319] text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {room.players.map((p) => {
                const role = getPlayerRole(p)
                const cfg = getRoleConfig(role)
                return (
                  <div
                    key={p.id}
                    className="flex items-center gap-3 rounded-lg border border-[#2A323D] bg-[#0F1319] px-3 py-2.5"
                  >
                    <AvatarImg src={p.avatar} alt={p.name} className="h-9 w-9" />
                    <div className="min-w-0 flex-1">
                      {mode === 'solo' ? (
                        <input
                          type="text"
                          value={p.name}
                          onChange={(e) =>
                            dispatch(updateSoloSeat({ playerId: p.id, name: e.target.value }))
                          }
                          aria-label={`Firefighter ${p.id} name`}
                          className="w-full rounded bg-transparent text-sm font-semibold text-slate-100 focus:bg-[#161B22] focus:px-1.5 focus:outline-none"
                        />
                      ) : (
                        <div className="text-sm font-semibold text-slate-100">{p.name}</div>
                      )}
                      <div className="text-[11px] text-amber-300">{cfg.label}</div>
                    </div>
                    {mode === 'solo' && isExperienced && (
                      <select
                        value={role}
                        onChange={(e) => {
                          const next = e.target.value as SpecialistRoleId
                          dispatch(
                            updateSoloSeat({
                              playerId: p.id,
                              avatar: SPECIALIST_ROLES[next].cardImage,
                            }),
                          )
                        }}
                        aria-label={`Role for ${p.name}`}
                        className="rounded border border-[#2A323D] bg-[#161B22] px-2 py-1 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                      >
                        {Object.values(SPECIALIST_ROLES).map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.shortLabel}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )
              })}
            </div>

            <button
              type="button"
              onClick={() => handleAction({ type: 'START_GAME' })}
              className="mt-auto inline-flex w-full items-center justify-center gap-2 rounded-md bg-[#F59E0B] px-5 py-3 font-display text-base font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.3)] hover:bg-amber-400"
            >
              Start Rescue Mission
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </section>
        </main>

        <SessionsPanel
          variant="drawer"
          open={sessionsOpen}
          onClose={() => setSessionsOpen(false)}
          activeSessionId={mode === 'solo' ? activeSoloSessionId : activeMpSessionId}
          activeMode={mode}
          onBeforeSwitch={() => flushActiveSave(mode)}
        />
      </div>
    )
  }

  // Active gameplay calculations
  const activeStep = activeSequence?.steps[stepIndex] ?? null
  const displayedRoom = activeStep ? applyResolutionSnapshot(room, activeStep.snapshot) : room
  const stepHighlight = toStepHighlight(activeStep)
  const diceRollInfo = activeStep
    ? extractDiceRollInfo(activeStep, activeSequence?.id ?? null)
    : null
  const showDiceOverlay = Boolean(diceRollInfo && diceRollInfo.key !== dismissedRollKey)

  const inEngineBay = Boolean(
    isExperienced && activePlayer && activePlayer.location !== -1 && isInEngineBay(room, activePlayer.location),
  )
  const isEngineer = isExperienced && activeRole === 'engineer'
  const showScanBtn = isExperienced && activeRole === 'imaging'
  const deckGunCost = activePlayer ? getDeckGunApCost(activePlayer) : 4
  const deckGunBlockReason = activePlayer
    ? getDeckGunBlockReason(room, activePlayer)
    : 'Wait for your turn.'
  const canRollDeckGun = Boolean(
    isMyTurn && activePlayer && !pendingVehicle && !deckGunBlockReason && !activeSequence,
  )
  const engineConfig =
    isExperienced && room.vehicles.engineSpot
      ? getEngineSpotConfig(room.vehicles.engineSpot, room.mapId)
      : null
  const extCosts = activePlayer
    ? getExtinguishCosts(room, activePlayer)
    : { smoke: 1, fireToSmoke: 1, removeFire: 2 }

  const standingVictims =
    activePlayer && activePlayer.location !== -1
      ? room.victims.filter((v) => v.status === 'revealed' && v.location === activePlayer.location)
      : []
  const standingHazmat = Boolean(
    isExperienced && activePlayer && room.hazmatCells.includes(activePlayer.location),
  )
  const standingOnHotSpot = Boolean(
    isExperienced && activePlayer && canClearHotSpot(room, activePlayer),
  )
  const treatableTeammates =
    activePlayer && activePlayer.location !== -1
      ? room.players.filter(
          (p) => p.id !== activePlayer.id && p.knockedDown && p.location === activePlayer.location,
        )
      : []

  const savedCount = countRescued(room)
  const lostCount = countLost(room)
  const damageCount = countWallDamage(room)
  const undoCount = room.undoStack?.length ?? 0

  const previewRoleCfg = hoveredSwapRole ? getRoleConfig(hoveredSwapRole) : null
  const computeSwapRemainingAp = (targetRole: SpecialistRoleId): number => {
    if (!activePlayer || !activeRole) return 0
    const oldCfg = getRoleConfig(activeRole)
    const newCfg = getRoleConfig(targetRole)
    const savedAp = Math.max(0, activePlayer.ap - oldCfg.baseAp)
    return Math.max(0, savedAp + newCfg.baseAp - AP_COSTS.swapRole)
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[#0E1116] text-slate-100">
      {/* Top tactical header */}
      <header className="z-40 flex h-12 shrink-0 items-center justify-between gap-3 border-b border-[#2A323D] bg-[#0F1319] px-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/" className="group shrink-0">
            <BrandWordmark />
          </Link>
          <div className="hidden items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-slate-400 md:flex">
            <span>{mode === 'solo' ? 'Solo Mission' : room.name}</span>
            <span aria-hidden="true">·</span>
            <span>{getMapLabel(room.mapId)}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300">
              {isExperienced ? `Experienced (${room.difficulty})` : 'Family'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-100 tabular-nums">Turn {room.turnNumber}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-1.5 font-mono text-[11px] font-bold tabular-nums">
            <span className="rounded border border-emerald-500/50 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
              {savedCount}/{WIN_RESCUED} Saved
            </span>
            <span className="rounded border border-rose-500/50 bg-rose-500/15 px-2 py-0.5 text-rose-200">
              {lostCount}/{LOSE_VICTIMS_LOST} Lost
            </span>
            <span className="rounded border border-amber-500/50 bg-amber-500/15 px-2 py-0.5 text-amber-200">
              {damageCount}/{MAX_WALL_DAMAGE} Dmg
            </span>
          </div>

          {room.setupSteps && (
            <button
              type="button"
              onClick={() => {
                setActiveSequence(room.setupSteps!)
                setStepIndex(0)
                setIsPlayingSteps(false)
              }}
              className="hidden items-center gap-1 rounded border border-[#2A323D] bg-[#161B22] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-amber-400/70 sm:inline-flex"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Replay Setup
            </button>
          )}

          <button
            type="button"
            onClick={() => setSessionsOpen(true)}
            aria-label="Open sessions"
            className="inline-flex items-center gap-1 rounded border border-[#2A323D] bg-[#161B22] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-400/70"
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* Main 3-column tactical stage */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[248px_minmax(0,1fr)_292px]">
        {/* Left Squad Rail */}
        <aside className="hidden min-h-0 flex-col gap-2 overflow-y-auto border-r border-[#2A323D] bg-[#0F1319] p-3 lg:flex">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            <span>Squad ({room.players.length})</span>
            {isMyTurn && <span className="text-amber-300">● Your Turn</span>}
          </div>

          <div className="flex flex-col gap-2">
            {room.players.map((p, idx) => {
              const isTurn = idx === room.currentPlayerIndex
              const pRole = getPlayerRole(p)
              const cfg = getRoleConfig(pRole)
              const baseTotal = Math.max(isExperienced ? cfg.baseAp : 4, p.ap)
              return (
                <div
                  key={p.id}
                  className={`flex flex-col gap-2 rounded-lg border p-2.5 transition-colors ${
                    isTurn
                      ? 'border-[#F59E0B] bg-[#161B22] shadow-[0_0_16px_rgba(245,158,11,0.18)]'
                      : 'border-[#2A323D] bg-[#161B22]/60'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <AvatarImg src={p.avatar} alt={p.name} className="h-9 w-9" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-sm font-bold uppercase tracking-wide text-slate-50">
                        {p.name}
                      </div>
                      <button
                        type="button"
                        onClick={() => setInspectRole(pRole)}
                        className="text-[11px] font-medium text-amber-300/90 hover:underline"
                      >
                        {cfg.shortLabel}
                      </button>
                    </div>

                    {/* Stacked AP badge: Amber base AP + colored specialist bonus pools */}
                    <div className="flex shrink-0 flex-col items-end gap-1 rounded border border-[#2A323D] bg-[#0F1319] px-2 py-1.5">
                      <ApPips
                        filled={p.ap}
                        total={baseTotal}
                        tone={isTurn ? 'amber' : 'amberMuted'}
                        size="xs"
                        label={`${p.ap} base AP remaining`}
                      />
                      {isExperienced && cfg.bonusExtinguishAp > 0 && (
                        <ApPips
                          filled={p.bonusExtinguishAp}
                          total={cfg.bonusExtinguishAp}
                          tone={isTurn ? 'cyan' : 'cyanMuted'}
                          size="xs"
                          label={`${p.bonusExtinguishAp}/${cfg.bonusExtinguishAp} Water AP`}
                        />
                      )}
                      {isExperienced && cfg.bonusMoveAp > 0 && (
                        <ApPips
                          filled={p.bonusMoveAp}
                          total={cfg.bonusMoveAp}
                          tone={isTurn ? 'emerald' : 'emeraldMuted'}
                          size="xs"
                          label={`${p.bonusMoveAp}/${cfg.bonusMoveAp} Move AP`}
                        />
                      )}
                      {isExperienced && cfg.bonusCommandAp > 0 && (
                        <ApPips
                          filled={p.bonusCommandAp}
                          total={cfg.bonusCommandAp}
                          tone={isTurn ? 'violet' : 'violetMuted'}
                          size="xs"
                          label={`${p.bonusCommandAp}/${cfg.bonusCommandAp} Command AP`}
                        />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide">
                    <span
                      className={`rounded px-1.5 py-0.5 ${
                        isTurn
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {isTurn ? 'Active' : 'Waiting'}
                    </span>
                    {p.location === -1 && (
                      <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-amber-200">
                        Deploy
                      </span>
                    )}
                    {p.knockedDown && (
                      <span className="rounded bg-red-600/30 px-1.5 py-0.5 text-red-200">
                        Down
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </aside>

        {/* Center Board Stage + Bottom Action Console */}
        <main className="flex min-h-0 flex-1 flex-col bg-[#0E1116]">
          <div className="relative isolate flex min-h-0 flex-1 items-center justify-center overflow-hidden p-3 sm:p-4">
            {/* Board wrapper inside z-0 stacking context so walls never escape */}
            <div className="relative z-0 w-full max-w-[820px]">
              <GameBoard
                room={displayedRoom}
                isMyTurn={isMyTurn && !activeSequence}
                mode={boardMode}
                pendingVehicle={pendingVehicle}
                commandTargetId={commandTargetId}
                stepHighlight={stepHighlight}
                recapHighlightCells={recapHighlightCells}
                onAction={handleAction}
                onResetMode={() => setBoardMode('auto')}
              />
            </div>

            {/* Resolution / Setup banners pinned above board (z-50) */}
            {activeSequence && activeStep && (
              <div className="pointer-events-auto absolute top-3 left-1/2 z-50 w-[94%] max-w-2xl -translate-x-1/2">
                {activeSequence.kind === 'setup' ? (
                  <SetupPhaseBanner
                    sequence={activeSequence}
                    step={activeStep}
                    stepIndex={stepIndex}
                    isPlaying={isPlayingSteps}
                    onPrev={() => {
                      setIsPlayingSteps(false)
                      setStepIndex((i) => Math.max(0, i - 1))
                    }}
                    onTogglePlay={() => setIsPlayingSteps((p) => !p)}
                    onNext={() => {
                      if (stepIndex < activeSequence.steps.length - 1) {
                        setStepIndex((i) => i + 1)
                      } else {
                        setActiveSequence(null)
                      }
                    }}
                    onSkip={() => {
                      setIsPlayingSteps(false)
                      setActiveSequence(null)
                    }}
                  />
                ) : (
                  <StepPlaybackBanner
                    sequence={activeSequence}
                    step={activeStep}
                    stepIndex={stepIndex}
                    isPlaying={isPlayingSteps}
                    speed={speed}
                    autoPlayEnabled={autoPlayEnabled}
                    hasQueuedSequence={false}
                    onTogglePlay={() => setIsPlayingSteps((p) => !p)}
                    onPrev={() => {
                      setIsPlayingSteps(false)
                      setStepIndex((i) => Math.max(0, i - 1))
                    }}
                    onNext={() => {
                      if (stepIndex < activeSequence.steps.length - 1) {
                        setStepIndex((i) => i + 1)
                      } else {
                        setActiveSequence(null)
                      }
                    }}
                    onSkip={() => {
                      setIsPlayingSteps(false)
                      setActiveSequence(null)
                    }}
                    onSpeedChange={(next) => {
                      setSpeed(next)
                      savePlaybackSpeed(next)
                    }}
                    onToggleAutoPlay={() => {
                      setAutoPlayEnabled((prev) => {
                        saveAutoPlaySteps(!prev)
                        return !prev
                      })
                    }}
                    onJumpToQueued={() => {}}
                  />
                )}
              </div>
            )}

            {/* Fire Phase recap banner when playback finishes */}
            {!activeSequence && showRecap && room.lastResolution && (
              <div className="pointer-events-auto absolute top-3 left-1/2 z-50 w-[94%] max-w-2xl -translate-x-1/2">
                <FirePhaseRecapBanner
                  sequence={room.lastResolution}
                  onReplay={() => {
                    setActiveSequence(room.lastResolution!)
                    setStepIndex(0)
                    setIsPlayingSteps(false)
                  }}
                  onDismiss={() => setShowRecap(false)}
                  onHoverCells={setRecapHighlightCells}
                />
              </div>
            )}

            {/* Floating animated dice roll HUD */}
            {showDiceOverlay && diceRollInfo && (
              <DiceRollOverlay
                info={diceRollInfo}
                onDismiss={() => setDismissedRollKey(diceRollInfo.key)}
              />
            )}

            {/* Centered 3x3 Crew Change Role Picker Overlay over dimmed board */}
            {showRoleSwap && activePlayer && activeRole && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Crew Change specialist role picker"
                onClick={() => setShowRoleSwap(false)}
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/78 p-4 backdrop-blur-sm"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#2A323D] bg-[#161B22] shadow-[0_24px_64px_rgba(0,0,0,0.85)]"
                >
                  <div className="cmd-hazard-stripe-h h-1.5 w-full shrink-0" aria-hidden="true" />

                  <div className="flex items-start justify-between gap-3 border-b border-[#2A323D] px-4 py-3">
                    <div>
                      <h2 className="font-display text-xl font-bold uppercase tracking-wide text-amber-300">
                        Crew Change · Fire Engine Bay
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Select a specialist role (2 AP · 1st action of turn).
                        {previewRoleCfg && previewRoleCfg.id !== activeRole && !takenRoles.has(previewRoleCfg.id) && (
                          <span className="ml-2 font-mono font-semibold text-amber-200 tabular-nums">
                            Swap to {previewRoleCfg.shortLabel} → {computeSwapRemainingAp(previewRoleCfg.id)} AP left
                          </span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowRoleSwap(false)}
                      aria-label="Close Crew Change overlay"
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[#2A323D] bg-[#0F1319] text-slate-300 transition-colors hover:border-slate-500 hover:text-white"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  {/* 3x3 non-scrolling role card grid with art */}
                  <div className="grid grid-cols-3 gap-2.5 p-3 sm:p-4">
                    {Object.values(SPECIALIST_ROLES).map((cfg) => {
                      const isCurrent = activeRole === cfg.id
                      const isTaken = takenRoles.has(cfg.id)
                      const apAfter = computeSwapRemainingAp(cfg.id)
                      const disabled = isCurrent || isTaken || activePlayer.ap < AP_COSTS.swapRole
                      return (
                        <div
                          key={cfg.id}
                          onMouseEnter={() => setHoveredSwapRole(cfg.id)}
                          onMouseLeave={() => setHoveredSwapRole(null)}
                          className="relative"
                        >
                          <RoleCard
                            role={cfg.id}
                            compact
                            selected={isCurrent}
                            disabled={disabled}
                            badgeText={
                              isCurrent
                                ? 'Current'
                                : isTaken
                                  ? 'In use'
                                  : `→ ${apAfter} AP`
                            }
                            onClick={() => {
                              handleAction({ type: 'SWAP_ROLE', role: cfg.id })
                              setShowRoleSwap(false)
                            }}
                          />
                        </div>
                      )
                    })}
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-[#2A323D] bg-[#0F1319] px-4 py-2.5">
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Current: {getRoleConfig(activeRole).shortLabel} · {activePlayer.ap} AP · Press Esc to cancel
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowRoleSwap(false)}
                      className="rounded-md border border-[#2A323D] bg-[#161B22] px-3.5 py-1.5 font-display text-xs font-bold uppercase tracking-wider text-slate-200 transition-colors hover:border-slate-500 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bottom Action Bar */}
          <footer className="shrink-0 border-t border-[#2A323D] bg-[#161B22] px-3 py-2.5 sm:px-4">
            <div className="mx-auto flex max-w-[920px] flex-col gap-2">
              {/* Status banner row */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  {activePlayer && (
                    <span className="font-display text-sm font-bold uppercase tracking-wide text-amber-300">
                      {activePlayer.name}
                    </span>
                  )}
                  {pendingVehicle ? (
                    <span className="font-semibold text-amber-100">
                      Place the {pendingVehicle === 'engine' ? 'Fire Engine' : 'Ambulance'} on a highlighted perimeter bay
                    </span>
                  ) : activePlayer?.location === -1 ? (
                    <span className="font-semibold text-amber-100">
                      Click any highlighted perimeter square to deploy
                    </span>
                  ) : (
                    <span className="text-slate-400">
                      Click walls to chop · doors to toggle · victims to carry
                    </span>
                  )}
                </div>

                {/* Contextual inline actions */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {standingVictims.map((v) => (
                    <button
                      key={`pick-${v.id}`}
                      type="button"
                      onClick={() => handleAction({ type: 'PICKUP_VICTIM', victimId: v.id })}
                      className="inline-flex items-center gap-1 rounded border border-emerald-400/70 bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-100 hover:bg-emerald-500/30"
                    >
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      Carry Victim
                    </button>
                  ))}
                  {activePlayer?.carriedVictimId !== null && (
                    <button
                      type="button"
                      onClick={() => handleAction({ type: 'DROP_VICTIM' })}
                      className="rounded border border-slate-500 bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-100 hover:bg-slate-700"
                    >
                      Drop Victim
                    </button>
                  )}
                  {standingHazmat && activePlayer && !activePlayer.carriedHazmat && (
                    <button
                      type="button"
                      onClick={() =>
                        handleAction({
                          type: activeRole === 'hazmat' ? 'DISPOSE_HAZMAT' : 'PICKUP_HAZMAT',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
                    >
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      {activeRole === 'hazmat' ? 'Dispose Hazmat (2 AP)' : 'Pick up Hazmat'}
                    </button>
                  )}
                  {activePlayer?.carriedHazmat && (
                    <button
                      type="button"
                      onClick={() => handleAction({ type: 'DROP_HAZMAT' })}
                      className="rounded border border-amber-500/60 bg-amber-950/60 px-2 py-0.5 text-[11px] font-semibold text-amber-100"
                    >
                      Drop Hazmat
                    </button>
                  )}
                  {standingOnHotSpot && (
                    <button
                      type="button"
                      onClick={() => handleAction({ type: 'CLEAR_HOTSPOT' })}
                      className="inline-flex items-center gap-1 rounded border border-amber-400/70 bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-100"
                    >
                      <Wrench className="h-3 w-3" aria-hidden="true" />
                      Clear Hot Spot (1 AP)
                    </button>
                  )}
                  {treatableTeammates.map((m) => (
                    <button
                      key={`treat-${m.id}`}
                      type="button"
                      onClick={() => handleAction({ type: 'TREAT_PLAYER', targetPlayerId: m.id })}
                      className="inline-flex items-center gap-1 rounded border border-emerald-400/70 bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-100"
                    >
                      <HeartPulse className="h-3 w-3" aria-hidden="true" />
                      Revive {m.name}
                    </button>
                  ))}
                  {inEngineBay && activePlayer && (
                    <span
                      title={crewChangeBlockReason ?? 'Open Crew Change role picker (2 AP)'}
                      className="inline-flex"
                    >
                      <button
                        type="button"
                        disabled={!isMyTurn || Boolean(crewChangeBlockReason)}
                        onClick={() => setShowRoleSwap(true)}
                        className="inline-flex items-center gap-1 rounded border border-red-400/60 bg-red-500/15 px-2.5 py-0.5 text-[11px] font-medium text-red-100 transition-colors hover:bg-red-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        Swap Role (2 AP)
                      </button>
                    </span>
                  )}
                </div>
              </div>

              {/* Active Deck Gun confirm / reroll strip */}
              {room.pendingDeckGun && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-cyan-400/65 bg-cyan-950/45 px-3 py-1.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-cyan-200">
                      Deck Gun · {QUADRANT_BOUNDS[room.pendingDeckGun.quadrant].label}
                    </span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      Row {room.pendingDeckGun.targetRow}, Col {room.pendingDeckGun.targetCol}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeRole === 'driver' && (
                      <>
                        <button
                          type="button"
                          disabled={room.pendingDeckGun.redRerolled}
                          onClick={() => handleAction({ type: 'REROLL_DECK_GUN', die: 'red' })}
                          className="rounded border border-red-400/60 bg-red-500/20 px-2 py-0.5 text-[11px] font-semibold text-red-100 disabled:opacity-40"
                        >
                          Reroll Red
                        </button>
                        <button
                          type="button"
                          disabled={room.pendingDeckGun.blackRerolled}
                          onClick={() => handleAction({ type: 'REROLL_DECK_GUN', die: 'black' })}
                          className="rounded border border-slate-500 bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-slate-100 disabled:opacity-40"
                        >
                          Reroll Black
                        </button>
                        <button
                          type="button"
                          disabled={room.pendingDeckGun.redRerolled || room.pendingDeckGun.blackRerolled}
                          onClick={() => handleAction({ type: 'REROLL_DECK_GUN', die: 'both' })}
                          className="rounded border border-amber-400/60 bg-amber-500/20 px-2 py-0.5 text-[11px] font-semibold text-amber-100 disabled:opacity-40"
                        >
                          Reroll Both
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => handleAction({ type: 'CONFIRM_DECK_GUN' })}
                      className="inline-flex items-center gap-1 rounded bg-cyan-500 px-2.5 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-cyan-400"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      Fire Shot
                    </button>
                  </div>
                </div>
              )}

              {/* Primary action buttons */}
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setBoardMode('auto')
                    setCommandTargetId(null)
                  }}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors ${
                    boardMode === 'auto'
                      ? 'border-[#F59E0B] bg-[#F59E0B] text-slate-950'
                      : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <Footprints className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Move</span>
                  <ApPips filled={1} tone={boardMode === 'auto' ? 'dark' : 'amber'} size="xs" label="1 AP" />
                </button>

                <button
                  type="button"
                  disabled={isEngineer}
                  onClick={() => setBoardMode('extinguish-1')}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    boardMode === 'extinguish-1'
                      ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                      : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-sky-400/60'
                  }`}
                >
                  <Droplets className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                  <span>Douse</span>
                  <ApPips filled={extCosts.smoke} tone="amber" size="xs" label={`${extCosts.smoke} AP`} />
                </button>

                <button
                  type="button"
                  disabled={isEngineer}
                  onClick={() => setBoardMode('extinguish-2')}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    boardMode === 'extinguish-2'
                      ? 'border-orange-400 bg-orange-500/25 text-orange-100'
                      : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-orange-400/60'
                  }`}
                >
                  <Flame className="h-3.5 w-3.5 text-orange-400" aria-hidden="true" />
                  <span>Clear Fire</span>
                  <ApPips filled={extCosts.removeFire} tone="amber" size="xs" label={`${extCosts.removeFire} AP`} />
                </button>

                {showScanBtn && (
                  <button
                    type="button"
                    onClick={() => setBoardMode(boardMode === 'scan' ? 'auto' : 'scan')}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors ${
                      boardMode === 'scan'
                        ? 'border-violet-400 bg-violet-500/25 text-violet-100'
                        : 'border-[#2A323D] bg-[#0F1319] text-violet-200 hover:border-violet-400/60'
                    }`}
                  >
                    <ScanEye className="h-3.5 w-3.5" aria-hidden="true" />
                    Scan · 1 AP
                  </button>
                )}

                {/* Deck Gun wrapped in a visible hover tooltip wrapper when disabled */}
                {isExperienced && (
                  <span
                    tabIndex={!canRollDeckGun ? 0 : undefined}
                    title={
                      deckGunBlockReason ??
                      `Roll Deck Gun into ${engineConfig?.quadrantLabel ?? 'target quadrant'} (${deckGunCost} AP)`
                    }
                    className="group relative inline-flex focus:outline-none"
                  >
                    <button
                      type="button"
                      disabled={!canRollDeckGun}
                      onClick={() => {
                        setBoardMode('auto')
                        handleAction({ type: 'ROLL_DECK_GUN' })
                      }}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-45 ${
                        room.pendingDeckGun
                          ? 'border-red-300 bg-[#DC2626] text-white'
                          : canRollDeckGun
                            ? 'border-[#DC2626]/85 bg-[#7F1D1D]/80 text-red-50 hover:bg-[#991B1B]'
                            : 'pointer-events-none border-[#5C2323] bg-[#3B1818]/65 text-red-200/75'
                      }`}
                    >
                      <Waves className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Deck Gun</span>
                      <ApPips
                        filled={deckGunCost}
                        tone="amber"
                        size="xs"
                        label={`Cost: ${deckGunCost} AP`}
                      />
                    </button>

                    {!canRollDeckGun && deckGunBlockReason && (
                      <span
                        role="tooltip"
                        className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden w-64 -translate-x-1/2 rounded-md border border-red-400/65 bg-[#0F1319]/98 px-2.5 py-2 text-center text-[11px] font-medium leading-snug text-red-100 shadow-2xl group-hover:block group-focus-visible:block"
                      >
                        {deckGunBlockReason}
                      </span>
                    )}
                  </span>
                )}

                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isMyTurn || undoCount === 0 || Boolean(activeSequence)}
                    onClick={() => handleAction({ type: 'UNDO_ACTION' })}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#2A323D] bg-[#0F1319] px-3 font-display text-xs font-bold uppercase tracking-wider text-slate-200 hover:border-slate-500 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Undo{undoCount > 0 ? ` (${undoCount})` : ''}
                  </button>
                  <button
                    type="button"
                    disabled={!isMyTurn || Boolean(pendingVehicle) || Boolean(room.pendingDeckGun)}
                    onClick={() => {
                      setBoardMode('auto')
                      setShowRoleSwap(false)
                      handleAction({ type: 'END_TURN' })
                    }}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#DC2626] px-4 font-display text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    End Turn
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </footer>
        </main>

        {/* Right Tabbed Intel Panel */}
        <aside className="hidden min-h-0 flex-col border-l border-[#2A323D] bg-[#161B22] lg:flex">
          <div className="grid grid-cols-3 border-b border-[#2A323D] bg-[#0F1319] p-1">
            {(
              [
                { id: 'history', label: 'History' },
                { id: 'hazards', label: 'Hazards' },
                { id: 'legend', label: 'AP & Key' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSideTab(tab.id)}
                className={`rounded px-2 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition-colors ${
                  sideTab === tab.id
                    ? 'bg-[#161B22] text-amber-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {sideTab === 'history' && (
            <TurnHistoryPanel
              entries={room.eventLog}
              currentTurn={room.turnNumber}
              embedded
            />
          )}

          {sideTab === 'hazards' && (
            <div className="flex-1 overflow-y-auto p-3.5">
              <HazardProbabilityWidget room={room} defaultDetailsOpen embedded />
            </div>
          )}

          {sideTab === 'legend' && (
            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 text-xs">
              <div>
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-amber-300">
                  AP Dot Key
                </h3>
                <ul className="mt-2.5 flex flex-col gap-2 text-slate-300">
                  <li className="flex items-center justify-between">
                    <span>Base Action Points</span>
                    <ApPips filled={3} total={4} tone="amber" size="sm" label="Base AP" />
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Bonus Water / CAFS</span>
                    <ApPips filled={2} total={3} tone="cyan" size="sm" label="Water AP" />
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Bonus Move / Rescue</span>
                    <ApPips filled={2} total={3} tone="emerald" size="sm" label="Move AP" />
                  </li>
                  <li className="flex items-center justify-between">
                    <span>Bonus Command / Captain</span>
                    <ApPips filled={1} total={2} tone="violet" size="sm" label="Command AP" />
                  </li>
                </ul>
                <p className="mt-2 text-[11px] text-slate-400">
                  Solid dots are available AP; hollow rings show spent points for the turn.
                </p>
              </div>

              <div className="border-t border-[#2A323D] pt-3">
                <h3 className="font-display text-sm font-bold uppercase tracking-wider text-slate-200">
                  Action Costs
                </h3>
                <ul className="mt-2 space-y-1.5 font-mono text-[11px] text-slate-300 tabular-nums">
                  <li className="flex justify-between"><span>Move / Door</span><span className="text-amber-300">1 AP</span></li>
                  <li className="flex justify-between"><span>Move into Fire / Carry</span><span className="text-amber-300">2 AP</span></li>
                  <li className="flex justify-between"><span>Douse Smoke / Fire→Smoke</span><span className="text-amber-300">1 AP</span></li>
                  <li className="flex justify-between"><span>Clear Fire / Chop Wall</span><span className="text-amber-300">2 AP</span></li>
                  <li className="flex justify-between"><span>Crew Change (1st action)</span><span className="text-amber-300">2 AP</span></li>
                  <li className="flex justify-between"><span>Deck Gun (Driver)</span><span className="text-amber-300">2 AP</span></li>
                  <li className="flex justify-between"><span>Deck Gun (Other roles)</span><span className="text-amber-300">4 AP</span></li>
                </ul>
              </div>
            </div>
          )}
        </aside>
      </div>

      <RoleCardModal role={inspectRole} onClose={() => setInspectRole(null)} />
      <OutcomeModal
        room={room}
        onPlayAgain={() => handleAction({ type: 'RESET_GAME' })}
      />
      <SessionsPanel
        variant="drawer"
        open={sessionsOpen}
        onClose={() => setSessionsOpen(false)}
        activeSessionId={mode === 'solo' ? activeSoloSessionId : activeMpSessionId}
        activeMode={mode}
        onBeforeSwitch={() => flushActiveSave(mode)}
      />
    </div>
  )
}
