import { FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronUp,
  Copy,
  DoorClosed,
  DoorOpen,
  Droplets,
  Flame,
  FolderOpen,
  Footprints,
  Hand,
  HeartHandshake,
  HeartPulse,
  Home,
  Info,
  ListVideo,
  Megaphone,
  Menu,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  RefreshCw,
  RotateCcw,
  BookOpen,
  ScanEye,
  Send,
  ShieldAlert,
  Siren,
  Skull,
  SkipForward,
  Truck,
  Undo2,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  Waves,
  WifiOff,
  Wrench,
  X,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ApPips from '@/components/ApPips'
import AvatarPicker, { AvatarImg } from '@/components/AvatarPicker'
import BrandWordmark from '@/components/BrandWordmark'
import DiceRollOverlay, { extractDiceRollInfo } from '@/components/DiceRollOverlay'
import FirePhaseRecapBanner from '@/components/FirePhaseRecapBanner'
import GameBoard, { type InteractionMode } from '@/components/GameBoard'
import { RISK_META } from '@/components/HazardProbabilityWidget'
import HazardTrackerDrawer from '@/components/HazardTrackerDrawer'
import MapPicker from '@/components/MapPicker'
import OutcomeModal from '@/components/OutcomeModal'
import PhaseAnnouncementOverlay, { type PhaseAnnouncement } from '@/components/PhaseAnnouncementOverlay'
import CrewChangeModal from '@/components/CrewChangeModal'
import { RoleCardModal } from '@/components/RoleCard'
import RulesetPicker from '@/components/RulesetPicker'
import ScenarioPicker from '@/components/ScenarioPicker'
import SessionsPanel from '@/components/SessionsPanel'
import SetupPhaseBanner from '@/components/SetupPhaseBanner'
import StepPlaybackBanner from '@/components/StepPlaybackBanner'
import TooltipWrapper from '@/components/TooltipWrapper'
import VehicleRideModal, { type PendingVehicleMove } from '@/components/VehicleRideModal'
import { TurnHistoryPanel } from '@/components/TurnHistoryDrawer'
import { useSessions } from '@/contexts/SessionsContext'
import { playSound } from '@/lib/audio'
import type { PlaybackSpeed } from '@/lib/storage'
import { realtimeClient } from '@/lib/wsClient'
import {
  AP_COSTS,
  getAmbulanceSpotConfig,
  getAmbulanceSpotsForMap,
  getCellFloor,
  getDifficultyConfig,
  getDriveApCost,
  getEngineSpotConfig,
  getEngineSpotsForMap,
  getMapLabel,
  getRoleConfig,
  getScenarioLabel,
  getVehicleTrackDistance,
  isTwoStoryMap,
  LOSE_DAMAGE,
  LOSE_LOST,
  MAX_PLAYERS,
  MAX_PORTABLE_LADDERS,
  MIN_MULTIPLAYER_PLAYERS,
  QUADRANT_BOUNDS,
  STARTING_AP,
  VICTIM_LABELS,
  WIN_HAZMATS_ARSONIST,
  WIN_RESCUED,
} from '@/shared/constants'
import {
  analyzeHazardRisk,
  canClearHotSpot,
  canTreatKnockedDownPlayer,
  countLost,
  countRescued,
  countWallDamage,
  formatCellCoords,
  getAvailablePortableLadders,
  getCafsCommandRemaining,
  getClearHotSpotBlockReason,
  getCommandBudget,
  getCrewChangeBlockReason,
  getDeckGunApCost,
  getDeckGunBlockReason,
  getDriveVehicleBlockReason,
  getExtinguishBudget,
  getExtinguishCosts,
  getMoveApCost,
  getMoveBudget,
  getPendingVehiclePlacement,
  getPlayerRole,
  getPortableLadderBlockReasons,
  hasPortableLadderAt,
  isInEngineBay,
} from '@/shared/engine'
import {
  applyResolutionSnapshot,
  buildPoiPhaseAnnouncement,
  isExplosivePhase,
  summarizeFirePhase,
  toStepHighlight,
} from '@/shared/resolution'
import { getSoloSeatTakenRoles } from '@/shared/solo'
import type { GameAction, ResolutionSequence, SpecialistRoleId } from '@/shared/types'
import { MAX_NAME_LENGTH } from '@/shared/validation'
import { store, useAppDispatch, useAppSelector } from '@/store'
import {
  clearPendingResolution,
  createSoloGame,
  dispatchSoloAction,
  pushToast,
  resetSoloGame,
  setProfile,
  setSoloMap,
  setSoloRuleset,
  setSoloScenarios,
  setSoloSquadSize,
  setStepPlaybackPrefs,
  startSoloGame,
  toggleMuted,
  updateSoloSeat,
} from '@/store/gameSlice'

interface GamePageProps {
  mode: 'solo' | 'multiplayer'
}

export default function GamePage({ mode }: GamePageProps) {
  const { roomId } = useParams<{ roomId: string }>()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()

  const profile = useAppSelector((s) => s.hotspot.profile)
  const muted = useAppSelector((s) => s.hotspot.muted)
  const connectionState = useAppSelector((s) => s.hotspot.connectionState)
  const soloRoom = useAppSelector((s) => s.hotspot.soloRoom)
  const multiplayerRoom = useAppSelector((s) => s.hotspot.multiplayerRoom)
  const myPlayerId = useAppSelector((s) => s.hotspot.myPlayerId)
  const pendingResolution = useAppSelector((s) => s.hotspot.pendingResolution)
  const stepPlaybackPrefs = useAppSelector((s) => s.hotspot.stepPlaybackPrefs)

  const [activeSequence, setActiveSequence] = useState<ResolutionSequence | null>(null)
  const [stepIndex, setStepIndex] = useState(0)
  const [isStepPlaying, setIsStepPlaying] = useState(false)
  const [queuedSequence, setQueuedSequence] = useState<ResolutionSequence | null>(null)
  const [lastFirePhase, setLastFirePhase] = useState<ResolutionSequence | null>(null)
  const [recapDismissedForId, setRecapDismissedForId] = useState<string | null>(null)
  const [recapFocusCells, setRecapFocusCells] = useState<number[] | null>(null)
  const [dismissedRollKey, setDismissedRollKey] = useState<string | null>(null)
  const [isShaking, setIsShaking] = useState(false)
  const [announcements, setAnnouncements] = useState<PhaseAnnouncement[]>([])
  const seenSeqIdsRef = useRef<Set<string>>(new Set())
  const lastPlayedStepIdRef = useRef<string | null>(null)
  const shakeTimerRef = useRef<number | null>(null)
  const announcementSeqRef = useRef(0)
  const fireAnnouncedSeqRef = useRef<Set<string>>(new Set())
  const poiAnnouncedSeqRef = useRef<Set<string>>(new Set())
  const lastAnnouncedTurnKeyRef = useRef<string | null>(null)
  const isReplayRef = useRef(false)

  const [chatInput, setChatInput] = useState('')
  const [hazardsOpen, setHazardsOpen] = useState(false)
  const [sessionsOpen, setSessionsOpen] = useState(false)
  const [outcomeDismissedKey, setOutcomeDismissedKey] = useState<string | null>(null)
  const {
    user: cloudUser,
    activeSoloSessionId,
    activeMpSessionId,
    startNewSoloSession,
    clearActiveSoloSession,
    flushActiveSave,
    syncStatus,
  } = useSessions()
  useEffect(() => {
    try {
      window.localStorage.removeItem('hotspot.boardView')
    } catch {
      // Ignore storage quota or private browsing restrictions
    }
  }, [])
  const [confirmReset, setConfirmReset] = useState(false)
  const [boardMode, setBoardMode] = useState<InteractionMode>('auto')
  const [showRoleSwap, setShowRoleSwap] = useState(false)
  const [commandTargetId, setCommandTargetId] = useState<string | null>(null)
  const [inspectRole, setInspectRole] = useState<SpecialistRoleId | null>(null)
  const [pendingVehicleMove, setPendingVehicleMove] = useState<PendingVehicleMove | null>(null)
  const [editingSeatId, setEditingSeatId] = useState<string | null>(null)
  const [rightTab, setRightTab] = useState<'history' | 'legend' | 'chat'>('legend')
  const [rightCollapsed, setRightCollapsed] = useState(false)
  const [mobileFloor, setMobileFloor] = useState<0 | 1>(0)
  const [menuOpen, setMenuOpen] = useState(false)
  const [turnBriefDismissed, setTurnBriefDismissed] = useState(false)
  const [endTurnArmed, setEndTurnArmed] = useState(false)
  const endTurnTimerRef = useRef<number | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    return () => {
      if (endTurnTimerRef.current !== null) window.clearTimeout(endTurnTimerRef.current)
    }
  }, [])

  useEffect(() => {
    if (mode !== 'multiplayer' && rightTab === 'chat') {
      setRightTab('legend')
    }
  }, [mode, rightTab])

  useEffect(() => {
    if (!menuOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    window.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      window.removeEventListener('keydown', handleEsc)
    }
  }, [menuOpen])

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
  useEffect(() => {
    setEndTurnArmed(false)
    if (endTurnTimerRef.current !== null) {
      window.clearTimeout(endTurnTimerRef.current)
      endTurnTimerRef.current = null
    }
  }, [room?.currentPlayerIndex, room?.turnNumber, room?.phase])
  const isExperienced = room?.ruleset === 'experienced'
  const pendingVehicle =
    room && isExperienced && room.phase === 'playing' ? getPendingVehiclePlacement(room) : null
  const activePlayer = room?.players[room.currentPlayerIndex] ?? null
  const activeRole = activePlayer ? getPlayerRole(activePlayer) : null
  const isMyTurn =
    mode === 'solo'
      ? true
      : Boolean(activePlayer && myPlayerId && activePlayer.id === myPlayerId)
  const undoCount = room?.undoStack?.length ?? 0
  const standingVictims =
    activePlayer && room
      ? room.victims.filter(
          (v) => v.location === activePlayer.location && v.status === 'revealed',
        )
      : []
  const carriedVictim =
    activePlayer && room && activePlayer.carriedVictimId !== null
      ? room.victims.find((v) => v.id === activePlayer.carriedVictimId) ?? null
      : null
  const ledVictim =
    activePlayer && room && (activePlayer.ledVictimId ?? null) !== null
      ? room.victims.find((v) => v.id === activePlayer.ledVictimId) ?? null
      : null
  const standingPickableVictim =
    activePlayer
      ? standingVictims.find(
          (v) => v.id !== carriedVictim?.id && v.carriedBy === null && (v.ledBy ?? null) === null,
        ) ?? null
      : null
  const standingTreatableVictim =
    standingVictims.find((v) => !v.treated) ?? null
  const standingLeadableVictim =
    isExperienced && activePlayer && !ledVictim
      ? standingVictims.find(
          (v) => v.treated && v.carriedBy === null && (v.ledBy ?? null) === null,
        ) ?? null
      : null
  const standingHazmat = Boolean(
    isExperienced && activePlayer && room && room.hazmatCells.includes(activePlayer.location),
  )
  const inEngineBay = Boolean(
    isExperienced && activePlayer && room && isInEngineBay(room, activePlayer.location),
  )
  const crewChangeBlockReason =
    isExperienced && activePlayer && room ? getCrewChangeBlockReason(room, activePlayer) : 'Unavailable'
  const takenRoles = new Set<SpecialistRoleId>(
    (room?.players ?? []).map((p) => getPlayerRole(p)),
  )
  useEffect(() => {
    if (
      showRoleSwap &&
      (!isExperienced || !isMyTurn || room?.phase !== 'playing' || !inEngineBay || Boolean(crewChangeBlockReason))
    ) {
      setShowRoleSwap(false)
    }
  }, [showRoleSwap, isExperienced, isMyTurn, room?.phase, inEngineBay, crewChangeBlockReason])
  const activeScenarios = isExperienced ? (room?.scenarios ?? []) : []
  const isHighRise = room?.mapId === 'highrise'
  const isTwoStory = Boolean(room && isTwoStoryMap(room.mapId))
  const preExtCosts =
    activePlayer && room
      ? getExtinguishCosts(room, activePlayer)
      : { smoke: 1, fireToSmoke: 1, removeFire: 2 }
  const preExtBudget = activePlayer && room ? getExtinguishBudget(room, activePlayer) : 0
  const preMoveCost = activePlayer && room ? getMoveApCost(room, activePlayer) : 1
  const preMoveBudget = activePlayer && room ? getMoveBudget(room, activePlayer) : 0
  const preScanCost = AP_COSTS.thermalScan
  const prePendingVehicle =
    isExperienced && room?.phase === 'playing' ? getPendingVehiclePlacement(room) : null
  const preCanCheckTurnAp = Boolean(
    isMyTurn && room?.phase === 'playing' && activePlayer && activePlayer.location !== -1 && !activePlayer.knockedDown,
  )
  const isPreEngineer = Boolean(isExperienced && activeRole === 'engineer')
  const isDouseBlockedByAp = Boolean(isPreEngineer || (preCanCheckTurnAp && preExtBudget < preExtCosts.smoke))
  const isClearFireBlockedByAp = Boolean(isPreEngineer || (preCanCheckTurnAp && preExtBudget < preExtCosts.removeFire))
  const isScanBlockedByAp = Boolean(preCanCheckTurnAp && activePlayer && activePlayer.ap < preScanCost)
  useEffect(() => {
    if (
      (boardMode === 'extinguish-1' && isDouseBlockedByAp) ||
      (boardMode === 'extinguish-2' && isClearFireBlockedByAp) ||
      (boardMode === 'scan' && isScanBlockedByAp)
    ) {
      setBoardMode('auto')
    }
  }, [boardMode, isDouseBlockedByAp, isClearFireBlockedByAp, isScanBlockedByAp])
  const standingOnHotSpot = Boolean(
    isExperienced && activePlayer && room && room.hotSpots.includes(activePlayer.location),
  )
  const clearHotSpotBlockReason =
    isExperienced && activeRole === 'engineer' && activePlayer && room
      ? getClearHotSpotBlockReason(room, activePlayer)
      : null
  const canClearHere = Boolean(
    isExperienced && activeRole === 'engineer' && activePlayer && room && canClearHotSpot(room, activePlayer),
  )
  const treatableTeammates =
    isExperienced && activePlayer && room && activeScenarios.includes('friend_in_need')
      ? room.players.filter(
          (p) => p.id !== activePlayer.id && p.knockedDown && canTreatKnockedDownPlayer(room, activePlayer, p.id),
        )
      : []
  const commandBudget = activePlayer && room ? getCommandBudget(room, activePlayer) : 0
  const cafsCmdRemaining = room ? getCafsCommandRemaining(room) : 0
  const commandableTeammates =
    isExperienced && activeRole === 'captain' && activePlayer && room
      ? room.players.filter((p) => p.id !== activePlayer.id && p.location !== -1)
      : []

  useEffect(() => {
    setCommandTargetId(null)
    setShowRoleSwap(false)
    setPendingVehicleMove(null)
    setBoardMode((prev) => (prev === 'scan' || prev === 'deckgun' ? 'auto' : prev))
  }, [room?.currentPlayerIndex, room?.phase, room?.vehicles.engineSpot, room?.vehicles.ambulanceSpot])

  useEffect(() => {
    if (!pendingVehicleMove) return
    if (
      !isMyTurn ||
      room?.phase !== 'playing' ||
      !activePlayer ||
      activePlayer.ap < pendingVehicleMove.cost
    ) {
      setPendingVehicleMove(null)
    }
  }, [pendingVehicleMove, isMyTurn, room?.phase, activePlayer])

  // Keep Setup Phase hidden by default on fresh games; players open it via Replay Setup
  useEffect(() => {
    if (!room || room.phase !== 'playing') return
    const setupSeq = room.setupSteps
    if (!setupSeq || setupSeq.steps.length === 0) return
    if (seenSeqIdsRef.current.has(setupSeq.id)) return
    seenSeqIdsRef.current.add(setupSeq.id)
  }, [room?.id, room?.phase, room?.setupSteps?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const activeAnnouncement = announcements[0] ?? null

  const makeTurnAnnouncement = (
    targetRoom: NonNullable<typeof room>,
    playerIdx: number,
  ): PhaseAnnouncement | null => {
    const p = targetRoom.players[playerIdx]
    if (!p) return null
    const roleLabel =
      targetRoom.ruleset === 'experienced'
        ? getRoleConfig(getPlayerRole(p)).shortLabel
        : null
    return {
      id: `ann-turn-${++announcementSeqRef.current}`,
      kind: 'turn',
      playerName: p.name,
      avatar: p.avatar,
      roleLabel,
      turnNumber: targetRoom.turnNumber,
      ap: p.ap,
    }
  }

  const makeFireAnnouncement = (
    seq: ResolutionSequence,
    actorName: string | null,
  ): PhaseAnnouncement => {
    const summary = summarizeFirePhase(seq)
    return {
      id: `ann-fire-${++announcementSeqRef.current}`,
      kind: 'fire',
      turnNumber: seq.turnNumber,
      actorName,
      hasExplosion: summary.hasExplosion,
      eventCount: summary.totalEvents,
    }
  }

  const makePoiAnnouncement = (
    seq: ResolutionSequence,
    targetRoom: NonNullable<typeof room>,
  ): PhaseAnnouncement => {
    const info = buildPoiPhaseAnnouncement(seq, targetRoom)
    return {
      id: `ann-poi-${++announcementSeqRef.current}`,
      kind: 'poi',
      subtitle: info.subtitle,
      spawnedCount: info.spawnedCount,
    }
  }

  const findEndedTurnActor = (seq: ResolutionSequence | null): string | null => {
    if (!room || !seq || seq.kind !== 'turn_resolution') return null
    for (let i = room.eventLog.length - 1; i >= 0; i--) {
      const evt = room.eventLog[i]
      if (evt.turnNumber === seq.turnNumber && evt.text.endsWith('ended their turn.') && evt.actorName) {
        return evt.actorName
      }
    }
    return null
  }

  const enqueueAnnouncements = (items: PhaseAnnouncement[]) => {
    if (items.length === 0) return
    setAnnouncements((prev) => [...prev, ...items])
  }

  const dismissActiveAnnouncement = () => {
    setAnnouncements((prev) => prev.slice(1))
  }

  // Auto-dismiss each centered phase banner after 3s
  useEffect(() => {
    if (!activeAnnouncement) return
    const timer = window.setTimeout(() => {
      setAnnouncements((prev) =>
        prev[0]?.id === activeAnnouncement.id ? prev.slice(1) : prev,
      )
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [activeAnnouncement?.id])

  // Trigger Turn Resolution playback & Fire -> POI -> Next Turn announcements
  useEffect(() => {
    if (!pendingResolution || pendingResolution.steps.length === 0) return
    const seq = pendingResolution
    dispatch(clearPendingResolution())
    if (seenSeqIdsRef.current.has(seq.id)) return
    seenSeqIdsRef.current.add(seq.id)

    if (seq.kind === 'turn_resolution') {
      setLastFirePhase(seq)
      setRecapDismissedForId(null)
      setRecapFocusCells(null)

      if (room) {
        const turnKey = `${room.id}:${room.turnNumber}:${room.currentPlayerIndex}`
        lastAnnouncedTurnKeyRef.current = turnKey
      }

      const fireAnn = makeFireAnnouncement(seq, findEndedTurnActor(seq))
      if (!activeSequence) {
        fireAnnouncedSeqRef.current.add(seq.id)
        setAnnouncements([fireAnn])
      }
    }

    if (activeSequence) {
      setQueuedSequence(seq)
    } else {
      isReplayRef.current = false
      setActiveSequence(seq)
      setStepIndex(0)
      setIsStepPlaying(stepPlaybackPrefs.autoPlay)
    }
  }, [pendingResolution, activeSequence, dispatch, room]) // eslint-disable-line react-hooks/exhaustive-deps

  // Clear local playback & announcement queue if switching rooms or leaving playing phase
  useEffect(() => {
    if (!room || room.phase === 'waiting') {
      setActiveSequence(null)
      setQueuedSequence(null)
      setLastFirePhase(null)
      setRecapDismissedForId(null)
      setRecapFocusCells(null)
      setDismissedRollKey(null)
      setAnnouncements([])
      fireAnnouncedSeqRef.current.clear()
      poiAnnouncedSeqRef.current.clear()
      lastAnnouncedTurnKeyRef.current = null
      isReplayRef.current = false
      setStepIndex(0)
      setIsStepPlaying(false)
    }
    if (room && room.phase !== 'waiting') {
      setEditingSeatId(null)
    }
  }, [room?.id, room?.phase])

  // Clear recap and re-arm Turn 1 announcement when game resets
  useEffect(() => {
    if (room && room.turnNumber === 1 && !room.turnActionTaken && room.eventLog.length <= 4) {
      setLastFirePhase(null)
      setRecapDismissedForId(null)
      setRecapFocusCells(null)
      if (!activeSequence && !pendingResolution) {
        fireAnnouncedSeqRef.current.clear()
        poiAnnouncedSeqRef.current.clear()
      }
    }
  }, [room?.id, room?.turnNumber, room?.turnActionTaken, room?.eventLog.length, activeSequence, pendingResolution])

  // Announce active firefighter's Turn 1 (or any direct turn entry without an active sequence)
  useEffect(() => {
    if (!room || room.phase !== 'playing') return
    if (activeSequence || pendingResolution) return
    if (room.setupSteps && room.setupSteps.steps.length > 0 && !seenSeqIdsRef.current.has(room.setupSteps.id)) {
      return
    }
    const turnKey = `${room.id}:${room.turnNumber}:${room.currentPlayerIndex}`
    if (lastAnnouncedTurnKeyRef.current === turnKey) return
    lastAnnouncedTurnKeyRef.current = turnKey
    const turnAnn = makeTurnAnnouncement(room, room.currentPlayerIndex)
    if (turnAnn) enqueueAnnouncements([turnAnn])
  }, [room?.id, room?.phase, room?.turnNumber, room?.currentPlayerIndex, room?.setupSteps?.id, activeSequence, pendingResolution]) // eslint-disable-line react-hooks/exhaustive-deps

  const activeStep =
    activeSequence && activeSequence.steps[stepIndex] ? activeSequence.steps[stepIndex] : null
  const isStepping = Boolean(activeStep)

  // Play subtle per-step sound cue, trigger shake on explosions, and announce POI Phase on first POI step
  useEffect(() => {
    if (!activeStep) {
      lastPlayedStepIdRef.current = null
      return
    }
    if (lastPlayedStepIdRef.current === activeStep.id) return
    lastPlayedStepIdRef.current = activeStep.id
    if (activeStep.soundCue) {
      playSound(activeStep.soundCue, muted)
    }
    if (
      activeSequence &&
      activeSequence.kind === 'turn_resolution' &&
      (activeStep.phase === 'poi_spawn' || activeStep.phase === 'poi_redirect') &&
      !poiAnnouncedSeqRef.current.has(activeSequence.id) &&
      room
    ) {
      poiAnnouncedSeqRef.current.add(activeSequence.id)
      enqueueAnnouncements([makePoiAnnouncement(activeSequence, room)])
    }
    if (isExplosivePhase(activeStep.phase)) {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current)
      }
      setIsShaking(false)
      window.requestAnimationFrame(() => {
        setIsShaking(true)
        shakeTimerRef.current = window.setTimeout(() => {
          setIsShaking(false)
          shakeTimerRef.current = null
        }, 420)
      })
    }
  }, [activeStep, muted, activeSequence, room]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current)
      }
    }
  }, [])

  const finishActiveSequence = () => {
    const completed = activeSequence
    const wasReplay = isReplayRef.current
    if (queuedSequence) {
      const nextSeq = queuedSequence
      isReplayRef.current = false
      setActiveSequence(nextSeq)
      setQueuedSequence(null)
      setStepIndex(0)
      setIsStepPlaying(stepPlaybackPrefs.autoPlay)
      if (nextSeq.kind === 'turn_resolution' && !fireAnnouncedSeqRef.current.has(nextSeq.id)) {
        fireAnnouncedSeqRef.current.add(nextSeq.id)
        setAnnouncements([makeFireAnnouncement(nextSeq, findEndedTurnActor(nextSeq))])
      }
      return
    }

    setActiveSequence(null)
    setStepIndex(0)
    setIsStepPlaying(false)
    isReplayRef.current = false

    if (completed && completed.kind === 'turn_resolution' && room) {
      const followUps: PhaseAnnouncement[] = []
      if (!poiAnnouncedSeqRef.current.has(completed.id)) {
        poiAnnouncedSeqRef.current.add(completed.id)
        followUps.push(makePoiAnnouncement(completed, room))
      }
      if (!wasReplay && room.phase === 'playing') {
        const turnKey = `${room.id}:${room.turnNumber}:${room.currentPlayerIndex}`
        lastAnnouncedTurnKeyRef.current = turnKey
        const turnAnn = makeTurnAnnouncement(room, room.currentPlayerIndex)
        if (turnAnn) followUps.push(turnAnn)
      }
      enqueueAnnouncements(followUps)
    }
  }

  const handleReplaySetup = () => {
    if (!room?.setupSteps || room.setupSteps.steps.length === 0) return
    isReplayRef.current = true
    setRecapFocusCells(null)
    setDismissedRollKey(null)
    setActiveSequence(room.setupSteps)
    setQueuedSequence(null)
    setStepIndex(0)
    setIsStepPlaying(stepPlaybackPrefs.autoPlay)
  }

  const handleReplayLastFirePhase = () => {
    if (!lastFirePhase || lastFirePhase.steps.length === 0) return
    isReplayRef.current = true
    fireAnnouncedSeqRef.current.delete(lastFirePhase.id)
    poiAnnouncedSeqRef.current.delete(lastFirePhase.id)
    fireAnnouncedSeqRef.current.add(lastFirePhase.id)
    setAnnouncements([makeFireAnnouncement(lastFirePhase, findEndedTurnActor(lastFirePhase))])
    setRecapFocusCells(null)
    setActiveSequence(lastFirePhase)
    setQueuedSequence(null)
    setStepIndex(0)
    setIsStepPlaying(stepPlaybackPrefs.autoPlay)
  }

  const getFirePhaseActor = (seq: ResolutionSequence | null): string | null => {
    if (!room || !seq || seq.kind !== 'turn_resolution') return null
    for (let i = room.eventLog.length - 1; i >= 0; i--) {
      const evt = room.eventLog[i]
      if (evt.turnNumber === seq.turnNumber && evt.text.endsWith('ended their turn.') && evt.actorName) {
        return evt.actorName
      }
    }
    return null
  }

  const handleStepSpeedChange = (speed: PlaybackSpeed) => {
    dispatch(setStepPlaybackPrefs({ ...stepPlaybackPrefs, speed }))
  }

  const handleToggleAutoPlay = () => {
    const nextAutoPlay = !stepPlaybackPrefs.autoPlay
    dispatch(setStepPlaybackPrefs({ ...stepPlaybackPrefs, autoPlay: nextAutoPlay }))
    if (activeSequence) {
      setIsStepPlaying(nextAutoPlay)
    }
  }

  const handleToggleDiceAutoDismiss = () => {
    dispatch(
      setStepPlaybackPrefs({
        ...stepPlaybackPrefs,
        diceAutoDismiss: !stepPlaybackPrefs.diceAutoDismiss,
      }),
    )
  }

  const handleJumpToQueued = () => {
    if (!queuedSequence) return
    const nextSeq = queuedSequence
    isReplayRef.current = false
    setRecapFocusCells(null)
    setActiveSequence(nextSeq)
    setQueuedSequence(null)
    setStepIndex(0)
    setIsStepPlaying(stepPlaybackPrefs.autoPlay)
    if (nextSeq.kind === 'turn_resolution' && !fireAnnouncedSeqRef.current.has(nextSeq.id)) {
      fireAnnouncedSeqRef.current.add(nextSeq.id)
      setAnnouncements([makeFireAnnouncement(nextSeq, findEndedTurnActor(nextSeq))])
    }
  }

  const displayRoom = useMemo(() => {
    if (!room || !activeStep) return room
    return applyResolutionSnapshot(room, activeStep.snapshot)
  }, [room, activeStep])

  const stepHighlight = useMemo(() => toStepHighlight(activeStep), [activeStep])
  const activeDiceRoll = useMemo(
    () => extractDiceRollInfo(activeStep, activeSequence?.id ?? null, room?.mapId),
    [activeStep, activeSequence?.id, room?.mapId],
  )
  const isDiceRollVisible = Boolean(activeDiceRoll && dismissedRollKey !== activeDiceRoll.key)
  useEffect(() => {
    setDismissedRollKey(null)
  }, [activeSequence?.id, stepIndex])

  // Auto-play timer for stepping through active sequence (pauses while waiting for manual dice click)
  useEffect(() => {
    if (!activeSequence || !isStepPlaying) return
    if (isDiceRollVisible && !stepPlaybackPrefs.diceAutoDismiss) return
    const delayMs =
      stepPlaybackPrefs.speed === 0.5 ? 2000 : stepPlaybackPrefs.speed === 2 ? 600 : 1200
    const timer = window.setTimeout(() => {
      if (stepIndex < activeSequence.steps.length - 1) {
        setStepIndex((idx) => idx + 1)
      } else {
        finishActiveSequence()
      }
    }, delayMs)
    return () => window.clearTimeout(timer)
  }, [
    activeSequence,
    isStepPlaying,
    stepIndex,
    stepPlaybackPrefs.speed,
    stepPlaybackPrefs.diceAutoDismiss,
    isDiceRollVisible,
    queuedSequence,
  ]) // eslint-disable-line react-hooks/exhaustive-deps
  const hazardRiskLevel = useMemo(
    () => (room ? analyzeHazardRisk(room).riskLevel : 'low'),
    [room],
  )
  const hazardRiskMeta = RISK_META[hazardRiskLevel]

  const handleAction = (action: GameAction) => {
    if (isStepping) return
    if (mode === 'solo') {
      dispatch(dispatchSoloAction(action))
    } else {
      realtimeClient.sendGameAction(action)
    }
  }

  useEffect(() => {
    if (!room || room.phase !== 'playing') return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }
      if (activeSequence) {
        if (e.key === ' ') {
          e.preventDefault()
          setIsStepPlaying((p) => !p)
          return
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          if (stepIndex < activeSequence.steps.length - 1) {
            setStepIndex((idx) => idx + 1)
          } else {
            finishActiveSequence()
          }
          return
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          setStepIndex((idx) => Math.max(0, idx - 1))
          return
        }
        if (e.key === 'Escape' && !hazardsOpen) {
          e.preventDefault()
          finishActiveSequence()
          return
        }
        if (e.key === '1' || e.key === '2' || e.key === '3') {
          return
        }
      }
      if (e.key === '1') {
        e.preventDefault()
        setBoardMode('auto')
      } else if (e.key === '2') {
        e.preventDefault()
        if (!isDouseBlockedByAp) setBoardMode('extinguish-1')
      } else if (e.key === '3') {
        e.preventDefault()
        if (!isClearFireBlockedByAp) setBoardMode('extinguish-2')
      } else if ((e.key === 'z' || e.key === 'Z') && isMyTurn && undoCount > 0 && !isStepping) {
        e.preventDefault()
        handleAction({ type: 'UNDO_ACTION' })
      } else if ((e.key === 'e' || e.key === 'E') && isMyTurn && !pendingVehicle && !isStepping) {
        e.preventDefault()
        const unspentAp = activePlayer && !activePlayer.knockedDown ? activePlayer.ap : 0
        if (unspentAp >= 1 && !endTurnArmed) {
          setEndTurnArmed(true)
          if (endTurnTimerRef.current !== null) window.clearTimeout(endTurnTimerRef.current)
          endTurnTimerRef.current = window.setTimeout(() => {
            setEndTurnArmed(false)
            endTurnTimerRef.current = null
          }, 3000)
          return
        }
        setEndTurnArmed(false)
        if (endTurnTimerRef.current !== null) {
          window.clearTimeout(endTurnTimerRef.current)
          endTurnTimerRef.current = null
        }
        handleAction({ type: 'END_TURN', expectedTurnNumber: room.turnNumber })
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault()
        setHazardsOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [room?.phase, room?.turnNumber, isMyTurn, undoCount, pendingVehicle, mode, activeSequence, stepIndex, isStepping, queuedSequence, hazardsOpen, endTurnArmed, activePlayer, isDouseBlockedByAp, isClearFireBlockedByAp]) // eslint-disable-line react-hooks/exhaustive-deps

  const handleStart = () => {
    if (mode === 'solo') {
      dispatch(startSoloGame())
      if (cloudUser && !activeSoloSessionId) {
        const nextRoom = store.getState().hotspot.soloRoom
        if (nextRoom) {
          void startNewSoloSession(nextRoom)
        }
      }
    } else {
      realtimeClient.startGame()
    }
  }

  const handleReset = () => {
    setConfirmReset(false)
    setOutcomeDismissedKey(null)
    if (mode === 'solo') {
      const wasFinished = room?.phase === 'finished'
      dispatch(resetSoloGame())
      if (cloudUser) {
        if (wasFinished || !activeSoloSessionId) {
          clearActiveSoloSession()
          const freshRoom = store.getState().hotspot.soloRoom
          if (freshRoom) {
            void startNewSoloSession(freshRoom)
          }
        }
      }
    } else {
      realtimeClient.resetGame()
    }
  }

  const handleReturnLobby = () => {
    if (mode === 'multiplayer') {
      realtimeClient.leaveRoom()
    }
    navigate('/lobby')
  }

  const handleSendChat = (e: FormEvent) => {
    e.preventDefault()
    const trimmed = chatInput.trim()
    if (!trimmed) return
    realtimeClient.sendChat(trimmed)
    setChatInput('')
  }

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href)
      dispatch(pushToast({ text: 'Room link copied to clipboard.', tone: 'success' }))
    } catch {
      dispatch(pushToast({ text: 'Copy the URL from your browser address bar to invite friends.', tone: 'info' }))
    }
  }

  if (!room) {
    return (
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 items-center justify-center px-4 py-16">
        <div className="text-center">
          <h1 className="font-display text-3xl font-bold text-slate-100">Connecting to Room...</h1>
          <p className="mt-2 text-sm text-slate-400">Syncing live board state over WebSockets.</p>
        </div>
      </main>
    )
  }

  const rescued = countRescued(room)
  const lost = countLost(room)
  const damage = countWallDamage(room)
  const canStart =
    mode === 'solo' ? room.players.length >= 1 : room.players.length >= MIN_MULTIPLAYER_PLAYERS
  const extCosts = activePlayer
    ? getExtinguishCosts(room, activePlayer)
    : { smoke: 1, fireToSmoke: 1, removeFire: 2 }
  const isEngineer = isExperienced && activeRole === 'engineer'
  const showScanBtn = isExperienced && activeRole === 'imaging'
  const deckGunCost = activePlayer ? getDeckGunApCost(activePlayer) : 4
  const deckGunBlockReason = activePlayer
    ? getDeckGunBlockReason(room, activePlayer)
    : 'Wait for your turn.'
  const canRollDeckGun = Boolean(
    isMyTurn && activePlayer && !pendingVehicle && !deckGunBlockReason && !isStepping,
  )
  const isBrownstone = room.mapId === 'brownstone'
  const activeEngineSpot = isExperienced ? room.vehicles.engineSpot : null
  const activeAmbulanceSpot = isExperienced && !isHighRise ? room.vehicles.ambulanceSpot : null
  const engineConfig =
    activeEngineSpot ? getEngineSpotConfig(activeEngineSpot, room.mapId) : null
  const canDriveEngineHere = Boolean(
    isExperienced &&
      isMyTurn &&
      room.phase === 'playing' &&
      activePlayer &&
      activePlayer.location !== -1 &&
      !activePlayer.knockedDown &&
      !pendingVehicle &&
      activeEngineSpot &&
      !room.pendingDeckGun &&
      getDriveVehicleBlockReason(room, activePlayer, 'engine') === null,
  )
  const canRadioAmbulanceHere = Boolean(
    isExperienced &&
      isMyTurn &&
      room.phase === 'playing' &&
      activePlayer &&
      activePlayer.location !== -1 &&
      !activePlayer.knockedDown &&
      !pendingVehicle &&
      activeEngineSpot &&
      !isHighRise &&
      activeAmbulanceSpot &&
      !room.pendingDeckGun,
  )
  const hasDeckGunBanner = Boolean(isExperienced && room.phase === 'playing' && room.pendingDeckGun)
  const hasCommandRow = Boolean(
    isExperienced &&
      isMyTurn &&
      room.phase === 'playing' &&
      activeRole === 'captain' &&
      commandableTeammates.length > 0,
  )
  const hasSwapPanel = Boolean(
    isExperienced &&
      isMyTurn &&
      room.phase === 'playing' &&
      showRoleSwap &&
      inEngineBay &&
      !crewChangeBlockReason,
  )
  const hasContextualRow = Boolean(
    hasDeckGunBanner ||
      canDriveEngineHere ||
      canRadioAmbulanceHere ||
      hasCommandRow,
  )

  const sharedOverlays = (
    <>
      <SessionsPanel
        variant="drawer"
        open={sessionsOpen}
        onClose={() => setSessionsOpen(false)}
        activeSessionId={mode === 'solo' ? activeSoloSessionId : activeMpSessionId}
        activeMode={mode}
        onBeforeSwitch={() => flushActiveSave(mode)}
      />

      <HazardTrackerDrawer
        open={hazardsOpen}
        onClose={() => setHazardsOpen(false)}
        room={room}
      />

      {outcomeDismissedKey !== `${room.id}:${room.revision}:${room.outcome}` && (
        <OutcomeModal
          room={room}
          onPlayAgain={handleReset}
          onReturnLobby={handleReturnLobby}
          onDismiss={() => setOutcomeDismissedKey(`${room.id}:${room.revision}:${room.outcome}`)}
        />
      )}

      <RoleCardModal role={inspectRole} onClose={() => setInspectRole(null)} />

      {activePlayer && (
        <CrewChangeModal
          open={hasSwapPanel}
          currentRole={getPlayerRole(activePlayer)}
          currentAp={activePlayer.ap}
          takenRoles={takenRoles}
          blockReason={crewChangeBlockReason}
          onSelect={(role) => {
            handleAction({ type: 'SWAP_ROLE', role })
            setShowRoleSwap(false)
          }}
          onClose={() => setShowRoleSwap(false)}
        />
      )}

      {activePlayer && (
        <VehicleRideModal
          pending={pendingVehicleMove}
          occupants={
            pendingVehicleMove
              ? room.players.filter((p) => pendingVehicleMove.cells.includes(p.location))
              : []
          }
          activePlayerId={activePlayer.id}
          victims={room.victims}
          onConfirm={(riders) => {
            if (!pendingVehicleMove) return
            handleAction({
              type: 'DRIVE_VEHICLE',
              vehicle: pendingVehicleMove.vehicle,
              spot: pendingVehicleMove.spot,
              riders,
            })
            setPendingVehicleMove(null)
          }}
          onCancel={() => setPendingVehicleMove(null)}
        />
      )}
    </>
  )

  if (room.phase === 'waiting') {
    return (
      <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col gap-5 px-4 py-5 sm:px-6">
        {/* Live reconnection banner */}
        {mode === 'multiplayer' && connectionState === 'reconnecting' && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-200"
          >
            <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
            Connection dropped — reconnecting to the room automatically.
          </div>
        )}

        {/* Room title strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="truncate font-display text-3xl font-bold tracking-wide text-slate-50 sm:text-4xl">
              {room.name}
            </h1>
            <span className="text-xs text-slate-400">
              {mode === 'solo' ? 'Solo mission' : 'Live multiplayer'}
              {' · '}
              {getMapLabel(room.mapId)}
              {isExperienced && (
                <>
                  {' · '}
                  <span className="text-amber-300/90">
                    Experienced ({getDifficultyConfig(room.difficulty).label})
                  </span>
                </>
              )}
              {' · '}
              Turn <span className="font-mono tabular-nums">{room.turnNumber}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSessionsOpen(true)}
            aria-expanded={sessionsOpen}
            aria-label="Open game sessions switcher"
            title="Switch or manage saved sessions"
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              sessionsOpen
                ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 text-slate-200 hover:border-slate-500 hover:bg-slate-800'
            }`}
          >
            <FolderOpen className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            <span>Sessions</span>
            {cloudUser && syncStatus === 'saving' && (
              <span className="text-[11px] text-amber-300">Saving…</span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setHazardsOpen((prev) => !prev)}
            aria-expanded={hazardsOpen}
            aria-label="Toggle hazard tracker"
            title="Hazard tracker (H)"
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              hazardsOpen
                ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                : 'border-slate-700 text-slate-200 hover:border-slate-500 hover:bg-slate-800'
            }`}
          >
            <hazardRiskMeta.Icon className={`h-3.5 w-3.5 ${hazardRiskMeta.color}`} aria-hidden="true" />
            <span>Hazards</span>
            <span className={`text-[11px] font-medium ${hazardRiskMeta.color}`}>
              {hazardRiskMeta.label}
            </span>
          </button>
          {mode === 'multiplayer' && (
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap"
            >
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              Copy Invite
            </button>
          )}
          <button
            type="button"
            onClick={() => dispatch(toggleMuted())}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap"
          >
            {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            {muted ? 'Muted' : 'Sound On'}
          </button>
          {confirmReset ? (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleReset}
                className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 whitespace-nowrap"
              >
                Confirm Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-red-400/60 hover:text-red-200 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset Room
            </button>
          )}
        </div>
      </div>

      {/* Pre-game staging phase */}
        <section
          className={`mx-auto grid w-full gap-6 py-4 md:grid-cols-12 ${
            mode === 'solo' ? 'max-w-6xl' : 'max-w-4xl'
          }`}
        >
          <div
            className={`rounded-xl border border-slate-800 bg-slate-900/75 p-6 ${
              mode === 'solo' ? 'md:col-span-6' : 'md:col-span-7'
            }`}
          >
            <h2 className="font-display text-2xl font-bold text-slate-100">
              {mode === 'solo' ? 'Configure Your Solo Squad' : 'Waiting for Firefighters'}
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {mode === 'solo'
                ? `Choose 1 to ${MAX_PLAYERS} firefighters to command locally, customize each seat, then start the mission.`
                : `Share the invite link so 2–${MAX_PLAYERS} players can join (${room.players.length}/${MAX_PLAYERS} seated).`}
            </p>

            {mode === 'solo' && (
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-xs font-medium text-slate-300">Squad Size</p>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {room.players.length} / {MAX_PLAYERS} firefighters
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Solo squad size"
                  className="grid grid-cols-6 gap-1.5"
                >
                  {Array.from({ length: MAX_PLAYERS }, (_, i) => i + 1).map((count) => {
                    const selected = room.players.length === count
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          if (editingSeatId) {
                            const kept = room.players.slice(0, count).some((p) => p.id === editingSeatId)
                            if (!kept) setEditingSeatId(null)
                          }
                          dispatch(setSoloSquadSize(count))
                        }}
                        className={`rounded-md border px-2 py-2 font-mono text-sm font-semibold tabular-nums transition-colors ${
                          selected
                            ? 'border-amber-400 bg-amber-500 text-slate-950'
                            : 'border-slate-700 bg-slate-950/60 text-slate-200 hover:border-slate-500 hover:bg-slate-800'
                        }`}
                      >
                        {count}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="mt-5">
              <p className="mb-2 text-xs font-medium text-slate-300">Ruleset</p>
              <RulesetPicker
                ruleset={room.ruleset}
                difficulty={room.difficulty}
                onChange={(nextRuleset, nextDifficulty) => {
                  if (mode === 'solo') {
                    dispatch(setSoloRuleset({ ruleset: nextRuleset, difficulty: nextDifficulty }))
                  } else {
                    realtimeClient.setRoomRuleset(nextRuleset, nextDifficulty)
                  }
                }}
              />
            </div>

            <div className="mt-5">
              <p className="mb-2 text-xs font-medium text-slate-300">Map</p>
              <MapPicker
                value={room.mapId}
                compact
                onChange={(mapId) => {
                  if (mode === 'solo') {
                    dispatch(setSoloMap(mapId))
                  } else {
                    realtimeClient.setRoomMap(mapId)
                  }
                }}
              />
            </div>

            {isExperienced && (
              <div className="mt-4 rounded-lg border border-slate-800/90 bg-slate-950/50 px-3.5 py-2.5">
                <ScenarioPicker
                  value={room.scenarios ?? []}
                  compact
                  collapsible
                  onChange={(nextScenarios) => {
                    if (mode === 'solo') {
                      dispatch(setSoloScenarios(nextScenarios))
                    } else {
                      realtimeClient.setRoomScenarios(nextScenarios)
                    }
                  }}
                />
              </div>
            )}

            {mode === 'multiplayer' && (
              <div className="mt-5">
                <p className="mb-2 text-xs font-medium text-slate-300">
                  {isExperienced ? 'Your Specialist' : 'Your Avatar'}
                </p>
                <AvatarPicker
                  value={profile.avatar}
                  showRoleInfo={isExperienced}
                  takenRoles={
                    isExperienced
                      ? new Set(
                          room.players
                            .filter((p) => p.id !== myPlayerId)
                            .map((p) => getPlayerRole(p)),
                        )
                      : undefined
                  }
                  onChange={(avatar) => {
                    dispatch(setProfile({ ...profile, avatar }))
                    realtimeClient.updateProfile(profile.displayName, avatar)
                  }}
                />
              </div>
            )}

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                disabled={!canStart}
                onClick={handleStart}
                className="rounded-md bg-amber-500 px-6 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:bg-slate-700 disabled:text-slate-400 whitespace-nowrap"
              >
                Start Game
              </button>
              {!canStart && (
                <span className="text-xs text-slate-400">
                  Waiting for at least {MIN_MULTIPLAYER_PLAYERS} players
                </span>
              )}
            </div>
          </div>

          <div
            className={`rounded-xl border border-slate-800 bg-slate-900/75 p-6 ${
              mode === 'solo' ? 'md:col-span-6' : 'md:col-span-5'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">
                {mode === 'solo' ? 'Solo Roster' : 'Current Squad'}{' '}
                <span className="font-mono text-slate-400 tabular-nums">
                  ({room.players.length}/{MAX_PLAYERS})
                </span>
              </h3>
              {mode === 'solo' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={room.players.length <= 1}
                    onClick={() => {
                      const nextSize = room.players.length - 1
                      const removed = room.players[nextSize]
                      if (removed && editingSeatId === removed.id) setEditingSeatId(null)
                      dispatch(setSoloSquadSize(nextSize))
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                    Remove
                  </button>
                  <button
                    type="button"
                    disabled={room.players.length >= MAX_PLAYERS}
                    onClick={() => dispatch(setSoloSquadSize(room.players.length + 1))}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-amber-400/60 hover:bg-slate-800 hover:text-amber-200 disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap"
                  >
                    <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add
                  </button>
                </div>
              )}
            </div>

            {mode === 'solo' && isExperienced && activeScenarios.includes('lone_engine') && (
              <p className="mt-3 rounded-md border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                A Lone Engine Company is active: specialist roles will be randomly dealt when the mission starts.
              </p>
            )}

            {mode === 'solo' ? (
              <ul className="mt-4 space-y-2.5">
                {room.players.map((p, idx) => {
                  const roleId = getPlayerRole(p)
                  const roleCfg = getRoleConfig(roleId)
                  const isEditing = editingSeatId === p.id
                  const seatTakenRoles = isExperienced
                    ? getSoloSeatTakenRoles(room.players, p.id)
                    : undefined

                  return (
                    <li
                      key={p.id}
                      className={`rounded-lg border transition-colors ${
                        isEditing
                          ? 'border-amber-400/60 bg-slate-950/80'
                          : 'border-slate-800 bg-slate-950/45'
                      }`}
                    >
                      <div className="flex items-center gap-3 p-3">
                        <button
                          type="button"
                          onClick={() => setEditingSeatId(isEditing ? null : p.id)}
                          aria-label={`Change ${isExperienced ? 'specialist role' : 'avatar'} for seat ${idx + 1}`}
                          className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                        >
                          <AvatarImg src={p.avatar} alt={p.name} className="h-11 w-11" />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="shrink-0 font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                              #{idx + 1}
                            </span>
                            <input
                              type="text"
                              value={p.name}
                              maxLength={MAX_NAME_LENGTH}
                              aria-label={`Seat ${idx + 1} firefighter name`}
                              onChange={(e) =>
                                dispatch(
                                  updateSoloSeat({
                                    playerId: p.id,
                                    name: e.target.value,
                                  }),
                                )
                              }
                              onBlur={(e) => {
                                if (!e.target.value.trim()) {
                                  dispatch(
                                    updateSoloSeat({
                                      playerId: p.id,
                                      name: idx === 0 ? 'Firefighter' : `Firefighter ${idx + 1}`,
                                    }),
                                  )
                                }
                              }}
                              className="w-full min-w-0 rounded border border-transparent bg-slate-900/70 px-2 py-1 text-sm font-medium text-slate-100 placeholder-slate-500 transition-colors hover:border-slate-700 focus:border-amber-400 focus:bg-slate-900 focus:outline-none"
                            />
                          </div>
                          <p className="mt-1 truncate px-1 text-xs text-slate-400">
                            {isExperienced ? (
                              <>
                                <span className="font-medium text-amber-200/90">
                                  {roleCfg.shortLabel}
                                </span>
                                <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">{roleCfg.baseAp} AP</span>
                                {roleCfg.bonusMoveAp > 0 && ` · +${roleCfg.bonusMoveAp} Move`}
                                {roleCfg.bonusExtinguishAp > 0 && ` · +${roleCfg.bonusExtinguishAp} Water`}
                                {roleCfg.bonusCommandAp > 0 && ` · +${roleCfg.bonusCommandAp} Cmd`}
                              </>
                            ) : (
                              `Seat ${idx + 1} · Ready`
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          aria-expanded={isEditing}
                          onClick={() => setEditingSeatId(isEditing ? null : p.id)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            isEditing
                              ? 'border-amber-400/70 bg-amber-500/15 text-amber-200'
                              : 'border-slate-700 text-slate-200 hover:border-slate-500 hover:bg-slate-800'
                          }`}
                        >
                          {isExperienced ? 'Role' : 'Avatar'}
                          {isEditing ? (
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      {isEditing && (
                        <div className="border-t border-slate-800/80 p-3">
                          <AvatarPicker
                            value={p.avatar}
                            showRoleInfo={isExperienced}
                            takenRoles={seatTakenRoles}
                            onChange={(avatar) => {
                              dispatch(updateSoloSeat({ playerId: p.id, avatar }))
                              setEditingSeatId(null)
                            }}
                          />
                        </div>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <ul className="mt-4 divide-y divide-slate-800">
                {room.players.map((p, idx) => (
                  <li key={p.id} className="flex items-center gap-3 py-3">
                    <AvatarImg src={p.avatar} alt={p.name} className="h-10 w-10" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {p.name}
                        {p.id === myPlayerId && (
                          <span className="ml-1.5 text-xs text-amber-400">(You)</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-400">
                        Seat {idx + 1} · {p.connected ? 'Ready' : 'Reconnecting'}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        {sharedOverlays}
      </main>
    )
  }

  const commandTarget = commandTargetId
    ? room.players.find((p) => p.id === commandTargetId && p.id !== activePlayer?.id) ?? null
    : null
  const commandModeLabel = !isMyTurn && activePlayer
    ? pendingVehicle === 'engine'
      ? `Waiting for ${activePlayer.name} to place Fire Engine`
      : pendingVehicle === 'ambulance'
        ? `Waiting for ${activePlayer.name} to place Ambulance`
        : `Waiting for ${activePlayer.name}`
    : pendingVehicle === 'engine'
      ? 'Place Fire Engine (0 AP)'
      : pendingVehicle === 'ambulance'
        ? 'Place Ambulance (0 AP)'
        : activePlayer?.knockedDown
          ? 'Knocked Down — End Turn only'
          : activePlayer?.location === -1
            ? isHighRise
              ? 'Click exterior square or Elevator to deploy'
              : isTwoStory
                ? 'Click a Ground Floor exterior square to deploy'
                : 'Click highlighted perimeter square to deploy'
            : commandTarget
              ? `Commanding ${commandTarget.name}: click adjacent square or door`
              : boardMode === 'scan'
                ? 'Click any unrevealed POI (?) to scan remotely'
                : room.pendingDeckGun
                  ? `Deck Gun aimed at ${formatCellCoords(room.pendingDeckGun.targetCell, room.mapId)}`
                  : activePlayer
                    ? `${activePlayer.ap} AP left · Up to 4 AP carry over`
                    : ''

  return (
    <main className="cmd-board-glow flex min-h-screen w-full flex-col text-slate-100 [@media(min-width:1280px)_and_(min-height:780px)]:h-screen [@media(min-width:1280px)_and_(min-height:780px)]:overflow-hidden">
      {/* Single Slim Tactical Command Top Bar */}
      <header className="relative z-40 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#2A323D] bg-[#161B22]/96 px-3 backdrop-blur-md sm:gap-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/"
            aria-label="Flash Point: Fire Rescue — Home"
            className="group shrink-0 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
          >
            <BrandWordmark />
          </Link>

          <span className="hidden h-5 w-px shrink-0 bg-[#2A323D] md:block" aria-hidden="true" />

          <p className="hidden min-w-0 truncate font-display text-xs font-semibold uppercase tracking-[0.08em] text-slate-300 md:block lg:text-[13px]">
            <span>{mode === 'solo' ? 'Solo Mission' : 'Multiplayer'}</span>
            <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
            <span>{getMapLabel(room.mapId)}</span>
            {isExperienced && (
              <>
                <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
                <span className="text-amber-300/95">
                  Experienced ({getDifficultyConfig(room.difficulty).label})
                </span>
              </>
            )}
            <span className="mx-1.5 text-slate-500" aria-hidden="true">·</span>
            <span className="font-mono text-slate-100 tabular-nums">Turn {room.turnNumber}</span>
          </p>
        </div>

        {/* Compact KPI Pills + Right Utility Controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div
            aria-label="Mission objectives"
            className="hidden items-center gap-1.5 sm:flex"
          >
            <span
              title="Victims saved"
              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wide text-emerald-300 tabular-nums whitespace-nowrap"
            >
              <HeartHandshake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {rescued}/{WIN_RESCUED}
              <span className="hidden font-display text-[11px] tracking-wider xl:inline">Saved</span>
            </span>
            <span
              title="Victims lost"
              className="inline-flex items-center gap-1 rounded-full border border-[#DC2626]/45 bg-[#DC2626]/14 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wide text-red-300 tabular-nums whitespace-nowrap"
            >
              <Skull className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {lost}/{LOSE_LOST}
              <span className="hidden font-display text-[11px] tracking-wider xl:inline">Lost</span>
            </span>
            <span
              title="Structural wall damage"
              className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/45 bg-[#F59E0B]/12 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wide text-amber-300 tabular-nums whitespace-nowrap"
            >
              <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {damage}/{LOSE_DAMAGE}
              <span className="hidden font-display text-[11px] tracking-wider xl:inline">Damage</span>
            </span>
          </div>

          <span className="hidden h-5 w-px shrink-0 bg-[#2A323D] lg:block" aria-hidden="true" />

          {room.phase === 'playing' && room.setupSteps && room.setupSteps.steps.length > 0 && (
            <button
              type="button"
              onClick={handleReplaySetup}
              title="Replay initial setup step by step"
              className={`inline-flex h-8 items-center gap-1.5 rounded border px-2.5 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                activeSequence?.kind === 'setup'
                  ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-amber-100'
                  : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-slate-500 hover:bg-[#1E2530]'
              }`}
            >
              <ListVideo className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <span className="hidden lg:inline">Replay Setup</span>
            </button>
          )}

          {confirmReset ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={handleReset}
                className="h-8 rounded border border-red-400 bg-[#DC2626] px-2.5 font-display text-xs font-bold uppercase tracking-wider text-white hover:bg-red-500 whitespace-nowrap shrink-0"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-8 rounded border border-[#2A323D] bg-[#0F1319] px-2 font-display text-xs font-semibold uppercase tracking-wider text-slate-300 hover:bg-[#1E2530] whitespace-nowrap shrink-0"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              title="Reset game"
              className="inline-flex h-8 items-center gap-1.5 rounded border border-[#2A323D] bg-[#0F1319] px-2.5 font-display text-xs font-bold uppercase tracking-wider text-slate-200 transition-colors hover:border-[#DC2626]/70 hover:text-red-200 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => dispatch(toggleMuted())}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={muted ? 'Sound Off' : 'Sound On'}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-[#2A323D] bg-[#0F1319] px-2.5 font-display text-xs font-bold uppercase tracking-wider text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E2530] whitespace-nowrap shrink-0"
          >
            {muted ? (
              <VolumeX className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
            )}
            <span className="hidden xl:inline">{muted ? 'Sound Off' : 'Sound On'}</span>
          </button>

          <button
            type="button"
            onClick={handleReturnLobby}
            title="Return to lobby"
            className="inline-flex h-8 items-center gap-1.5 rounded border border-[#2A323D] bg-[#0F1319] px-2.5 font-display text-xs font-bold uppercase tracking-wider text-slate-200 transition-colors hover:border-[#F59E0B]/70 hover:text-amber-200 whitespace-nowrap shrink-0"
          >
            <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Lobby</span>
          </button>

          {/* Hamburger Menu (Home, Rules, About, Sessions, Hazards, Copy Invite) */}
          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              aria-label="Open command menu"
              className={`inline-flex h-8 w-8 items-center justify-center rounded border transition-colors ${
                menuOpen
                  ? 'border-[#F59E0B] bg-[#F59E0B]/20 text-amber-200'
                  : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-slate-500 hover:bg-[#1E2530]'
              }`}
            >
              {menuOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Menu className="h-4 w-4" aria-hidden="true" />}
            </button>

            {menuOpen && (
              <div
                role="menu"
                aria-label="Command menu"
                className="absolute top-10 right-0 z-50 w-56 overflow-hidden rounded-lg border border-[#2A323D] bg-[#161B22] py-1.5 shadow-[0_18px_40px_rgba(0,0,0,0.65)]"
              >
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Navigation
                </div>
                <Link
                  role="menuitem"
                  to="/"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-[#1E2530] hover:text-amber-200"
                >
                  <Home className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Home
                </Link>
                <Link
                  role="menuitem"
                  to="/rules"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-[#1E2530] hover:text-amber-200"
                >
                  <BookOpen className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  Rules
                </Link>
                <Link
                  role="menuitem"
                  to="/about"
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-[#1E2530] hover:text-amber-200"
                >
                  <Info className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  About
                </Link>

                <div className="my-1.5 border-t border-[#2A323D]" />
                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                  Tools
                </div>

                <button
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setSessionsOpen(true)
                  }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1E2530] hover:text-amber-200"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <FolderOpen className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    Sessions
                  </span>
                  {cloudUser && syncStatus === 'saving' && (
                    <span className="text-[10px] text-amber-300">Saving…</span>
                  )}
                </button>

                <button
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    setHazardsOpen((prev) => !prev)
                  }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1E2530] hover:text-amber-200"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <hazardRiskMeta.Icon className={`h-3.5 w-3.5 ${hazardRiskMeta.color}`} aria-hidden="true" />
                    Hazards
                    <kbd className="rounded border border-[#2A323D] bg-[#0F1319] px-1 font-mono text-[10px] text-slate-300">
                      H
                    </kbd>
                  </span>
                  <span className={`text-[10px] font-semibold ${hazardRiskMeta.color}`}>
                    {hazardRiskMeta.label}
                  </span>
                </button>

                {mode === 'multiplayer' && (
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setMenuOpen(false)
                      void handleCopyInvite()
                    }}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs font-medium text-slate-200 transition-colors hover:bg-[#1E2530] hover:text-amber-200"
                  >
                    <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Copy Invite
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile KPI strip */}
      <div className="flex shrink-0 items-center justify-center gap-2 border-b border-[#2A323D] bg-[#161B22]/85 px-3 py-1.5 sm:hidden">
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/12 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
          <HeartHandshake className="h-3 w-3" aria-hidden="true" />
          {rescued}/{WIN_RESCUED}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#DC2626]/45 bg-[#DC2626]/14 px-2 py-0.5 font-mono text-[10px] font-bold text-red-300 tabular-nums">
          <Skull className="h-3 w-3" aria-hidden="true" />
          {lost}/{LOSE_LOST}
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B]/45 bg-[#F59E0B]/12 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300 tabular-nums">
          <Flame className="h-3 w-3" aria-hidden="true" />
          {damage}/{LOSE_DAMAGE}
        </span>
        <span className="ml-1 font-mono text-[10px] text-slate-400 tabular-nums">
          T{room.turnNumber}
        </span>
      </div>

      {/* Live reconnection banner */}
      {mode === 'multiplayer' && connectionState === 'reconnecting' && (
        <div
          role="status"
          className="flex shrink-0 items-center gap-2 border-b border-amber-500/40 bg-amber-500/12 px-4 py-1.5 text-xs text-amber-200"
        >
          <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Connection dropped — reconnecting to the room automatically.
        </div>
      )}

      {/* Zero-scroll Desktop 3-Column Command Center */}
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-2.5 sm:p-3 xl:flex-row [@media(min-width:1280px)_and_(min-height:780px)]:overflow-hidden">
        {/* Left Rail: SQUAD */}
        <aside className="flex w-full shrink-0 flex-col gap-2 xl:min-h-0 xl:w-[252px]">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-slate-200">
              Squad{' '}
              <span className="font-mono text-xs font-medium text-slate-400 tabular-nums">
                ({room.players.length})
              </span>
            </h2>
            {activePlayer && (
              <span className="inline-flex min-w-0 items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-[#F59E0B]">
                <span className="h-2 w-2 shrink-0 rounded-full bg-[#F59E0B]" aria-hidden="true" />
                <span className="truncate">{isMyTurn ? 'Your Turn' : activePlayer.name}</span>
              </span>
            )}
          </div>

          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:flex xl:min-h-0 xl:flex-1 xl:flex-col xl:overflow-y-auto xl:pr-0.5">
            {room.players.map((p, idx) => {
              const isActive = idx === room.currentPlayerIndex
              const carried = p.carriedVictimId !== null
                ? room.victims.find((v) => v.id === p.carriedVictimId)
                : null
              const led = (p.ledVictimId ?? null) !== null
                ? room.victims.find((v) => v.id === p.ledVictimId)
                : null
              const roleCfg = getRoleConfig(getPlayerRole(p))
              const baseAp = isExperienced ? roleCfg.baseAp : STARTING_AP
              const savedAp = Math.max(0, p.ap - baseAp)
              const apLabel =
                savedAp > 0
                  ? `${p.ap} AP remaining (base ${baseAp} + ${savedAp} saved)`
                  : `${p.ap} of ${baseAp} AP remaining`

              const cardBody = (
                <div className="flex items-start gap-2.5">
                  <AvatarImg
                    src={p.avatar}
                    alt={p.name}
                    showRim={!isActive}
                    className={`h-10 w-10 shrink-0 ${
                      isActive
                        ? 'border-2 border-[#F59E0B] ring-1 ring-[#F59E0B]/40'
                        : 'border border-[#2A323D]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`truncate font-display text-[15px] font-bold uppercase leading-tight tracking-wide ${
                          isActive ? 'text-slate-50' : 'text-slate-200'
                        }`}
                      >
                        {p.name}
                      </span>
                      <span
                        className={`flex shrink-0 flex-col items-end gap-1 rounded border px-1.5 py-1 ${
                          isActive
                            ? 'border-[#F59E0B]/55 bg-[#0E1116]/85'
                            : 'border-[#2A323D] bg-[#0F1319]'
                        }`}
                      >
                        <ApPips
                          filled={p.ap}
                          total={Math.max(baseAp, p.ap)}
                          tone={isActive ? 'amber' : 'amberMuted'}
                          size="xs"
                          label={apLabel}
                          className="max-w-[68px] flex-wrap justify-end"
                        />
                        {isExperienced && roleCfg.bonusExtinguishAp > 0 && (
                          <ApPips
                            filled={p.bonusExtinguishAp ?? 0}
                            total={Math.max(roleCfg.bonusExtinguishAp, p.bonusExtinguishAp ?? 0)}
                            tone={isActive ? 'cyan' : 'cyanMuted'}
                            size="xs"
                            label={`${p.bonusExtinguishAp ?? 0} of ${roleCfg.bonusExtinguishAp} bonus Water AP remaining`}
                            className="justify-end"
                          />
                        )}
                        {isExperienced && roleCfg.bonusMoveAp > 0 && (
                          <ApPips
                            filled={p.bonusMoveAp ?? 0}
                            total={Math.max(roleCfg.bonusMoveAp, p.bonusMoveAp ?? 0)}
                            tone={isActive ? 'emerald' : 'emeraldMuted'}
                            size="xs"
                            label={`${p.bonusMoveAp ?? 0} of ${roleCfg.bonusMoveAp} bonus Move AP remaining`}
                            className="justify-end"
                          />
                        )}
                        {isExperienced && roleCfg.bonusCommandAp > 0 && (
                          <ApPips
                            filled={p.bonusCommandAp ?? 0}
                            total={Math.max(roleCfg.bonusCommandAp, p.bonusCommandAp ?? 0)}
                            tone={isActive ? 'violet' : 'violetMuted'}
                            size="xs"
                            label={`${p.bonusCommandAp ?? 0} of ${roleCfg.bonusCommandAp} bonus Command AP remaining`}
                            className="justify-end"
                          />
                        )}
                      </span>
                    </div>

                    {isExperienced && (
                      <button
                        type="button"
                        onClick={() => setInspectRole(getPlayerRole(p))}
                        className={`mt-0.5 block truncate text-left text-[11px] font-medium underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-amber-400 ${
                          isActive ? 'text-amber-200' : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {roleCfg.shortLabel}
                      </button>
                    )}

                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      <span
                        className={`rounded border px-1.5 py-px text-[10px] font-semibold leading-tight ${
                          p.knockedDown
                            ? 'border-[#DC2626]/55 bg-[#DC2626]/18 text-red-200'
                            : isActive
                              ? 'border-emerald-500/45 bg-emerald-500/18 text-emerald-300'
                              : p.connected
                                ? 'border-[#2A323D] bg-[#0F1319] text-slate-400'
                                : 'border-[#333C4A] bg-[#0F1319] text-slate-300'
                        }`}
                      >
                        {p.knockedDown
                          ? 'Knocked down'
                          : isActive
                            ? 'Active'
                            : p.connected
                              ? 'Waiting'
                              : 'Offline'}
                      </span>
                      {p.location === -1 && (
                        <span className="rounded border border-[#2A323D] bg-[#0F1319] px-1.5 py-px text-[10px] font-medium leading-tight text-slate-300">
                          Deploy
                        </span>
                      )}
                      {carried && (
                        <span className="rounded border border-emerald-500/40 bg-emerald-500/12 px-1.5 py-px text-[10px] font-medium leading-tight text-emerald-200">
                          {VICTIM_LABELS[carried.kind]}{carried.treated ? ' ✓' : ''}
                        </span>
                      )}
                      {led && (
                        <span className="rounded border border-teal-400/40 bg-teal-500/12 px-1.5 py-px text-[10px] font-medium leading-tight text-teal-200">
                          Lead: {VICTIM_LABELS[led.kind]}
                        </span>
                      )}
                      {p.carriedHazmat && (
                        <span className="rounded border border-amber-400/45 bg-amber-500/14 px-1.5 py-px text-[10px] font-medium leading-tight text-amber-200">
                          Hazmat
                        </span>
                      )}
                      {p.carryingLadder && (
                        <span className="rounded border border-amber-300/60 bg-amber-400/20 px-1.5 py-px text-[10px] font-semibold leading-tight text-amber-100">
                          Ladder
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )

              if (isActive) {
                return (
                  <li
                    key={p.id}
                    className="cmd-hazard-stripe-frame rounded-lg p-[3px] shadow-[0_0_24px_rgba(245,158,11,0.2)]"
                  >
                    <div className="rounded-[5px] border border-[#F59E0B]/70 bg-[#1B1915] px-2.5 py-2.5">
                      {cardBody}
                    </div>
                  </li>
                )
              }

              return (
                <li
                  key={p.id}
                  className="rounded-lg border border-[#2A323D] bg-[#161B22]/92 px-3 py-2.5 opacity-85 transition-opacity hover:opacity-100"
                >
                  {cardBody}
                </li>
              )
            })}
          </ul>
        </aside>

        {/* Center: Board Stage + Floating Playback Overlays + Anchored Bottom Command Card */}
        <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5">
          {/* Interactive Board Stage — side-by-side floors on 2nd Story desktop, toggle on mobile */}
          <div className="relative isolate flex min-h-[340px] flex-1 flex-col items-center justify-center gap-2 xl:min-h-0">
            {isTwoStory && (() => {
              const boardRoom = displayRoom ?? room
              const prefix = room.mapId === 'villa' ? 'A' : 'B'
              const counts = ([0, 1] as const).map((fl) => {
                let fire = 0
                let pois = 0
                let crew = 0
                for (const [k, v] of Object.entries(boardRoom.hazards)) {
                  if (v === 'fire' && getCellFloor(boardRoom.mapId, Number(k)) === fl) fire += 1
                }
                for (const v of boardRoom.victims) {
                  if ((v.status === 'unrevealed' || v.status === 'revealed') && v.location !== null && getCellFloor(boardRoom.mapId, v.location) === fl) {
                    pois += 1
                  }
                }
                for (const p of boardRoom.players) {
                  if (p.location !== -1 && getCellFloor(boardRoom.mapId, p.location) === fl) crew += 1
                }
                return { fire, pois, crew }
              })
              return (
                <div
                  role="tablist"
                  aria-label="Select building floor"
                  className="flex w-full max-w-md items-center gap-1 rounded-md border border-[#2A323D] bg-[#0F1319] p-1 lg:hidden"
                >
                  {([0, 1] as const).map((fl) => {
                    const selected = mobileFloor === fl
                    const c = counts[fl]
                    return (
                      <button
                        key={fl}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => setMobileFloor(fl)}
                        className={`flex flex-1 items-center justify-center gap-1.5 rounded px-2.5 py-1.5 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap ${
                          selected
                            ? 'border border-[#F59E0B]/70 bg-[#1B1915] text-amber-200'
                            : 'border border-transparent text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        <span className="font-mono">{prefix}{fl + 1}</span>
                        <span>{fl === 0 ? 'Ground' : '2nd'}</span>
                        <span className="ml-0.5 inline-flex items-center gap-1 font-mono text-[10px] font-semibold tabular-nums">
                          {c.fire > 0 && <span className="text-orange-300">F:{c.fire}</span>}
                          {c.pois > 0 && <span className="text-amber-300">P:{c.pois}</span>}
                          {c.crew > 0 && <span className="text-sky-300">C:{c.crew}</span>}
                        </span>
                      </button>
                    )
                  })}
                </div>
              )
            })()}
            <div
              className={`relative z-0 flex h-full min-h-0 w-full items-center justify-center ${
                isShaking ? 'animate-board-shake' : ''
              }`}
            >
              {isTwoStory ? (
                <div className="grid h-full min-h-0 w-full grid-cols-1 items-center gap-2.5 lg:grid-cols-2">
                  <div
                    className={`${
                      mobileFloor === 0 ? 'flex' : 'hidden'
                    } h-full min-h-0 w-full items-center justify-center lg:flex`}
                  >
                    <GameBoard
                      room={displayRoom ?? room}
                      floor={0}
                      isMyTurn={isMyTurn && !isStepping}
                      onAction={handleAction}
                      mode={boardMode}
                      onModeChange={(next) => {
                        setBoardMode(next)
                        setCommandTargetId(null)
                      }}
                      commandTargetId={commandTargetId}
                      onCommandDone={() => setCommandTargetId(null)}
                      stepHighlight={stepHighlight}
                      recapFocusCells={recapFocusCells}
                      interactionLocked={isStepping}
                      hideToolbar
                      hideLegend
                      fitViewport
                      reticleCell={isDiceRollVisible && activeDiceRoll ? activeDiceRoll.cell : null}
                      reticleTone={isDiceRollVisible && activeDiceRoll ? activeDiceRoll.tone : null}
                    />
                  </div>
                  <div
                    className={`${
                      mobileFloor === 1 ? 'flex' : 'hidden'
                    } h-full min-h-0 w-full items-center justify-center lg:flex`}
                  >
                    <GameBoard
                      room={displayRoom ?? room}
                      floor={1}
                      isMyTurn={isMyTurn && !isStepping}
                      onAction={handleAction}
                      mode={boardMode}
                      onModeChange={(next) => {
                        setBoardMode(next)
                        setCommandTargetId(null)
                      }}
                      commandTargetId={commandTargetId}
                      onCommandDone={() => setCommandTargetId(null)}
                      stepHighlight={stepHighlight}
                      recapFocusCells={recapFocusCells}
                      interactionLocked={isStepping}
                      hideToolbar
                      hideLegend
                      fitViewport
                      reticleCell={isDiceRollVisible && activeDiceRoll ? activeDiceRoll.cell : null}
                      reticleTone={isDiceRollVisible && activeDiceRoll ? activeDiceRoll.tone : null}
                    />
                  </div>
                </div>
              ) : (
                <GameBoard
                  room={displayRoom ?? room}
                  isMyTurn={isMyTurn && !isStepping}
                  onAction={handleAction}
                  mode={boardMode}
                  onModeChange={(next) => {
                    setBoardMode(next)
                    setCommandTargetId(null)
                  }}
                  commandTargetId={commandTargetId}
                  onCommandDone={() => setCommandTargetId(null)}
                  stepHighlight={stepHighlight}
                  recapFocusCells={recapFocusCells}
                  interactionLocked={isStepping}
                  hideToolbar
                  hideLegend
                  fitViewport
                  reticleCell={isDiceRollVisible && activeDiceRoll ? activeDiceRoll.cell : null}
                  reticleTone={isDiceRollVisible && activeDiceRoll ? activeDiceRoll.tone : null}
                />
              )}
              {isDiceRollVisible && activeDiceRoll && (
                <DiceRollOverlay
                  key={activeDiceRoll.key}
                  info={activeDiceRoll}
                  autoDismiss={stepPlaybackPrefs.diceAutoDismiss}
                  onToggleAutoDismiss={handleToggleDiceAutoDismiss}
                  onDismiss={() => setDismissedRollKey(activeDiceRoll.key)}
                />
              )}
              <PhaseAnnouncementOverlay
                announcement={activeAnnouncement}
                onSkip={dismissActiveAnnouncement}
              />
            </div>
          </div>

          {/* Anchored Bottom Command Card (swaps cleanly to Playback Controls during Setup/Fire Phase) */}
          <div
            className={`shrink-0 overflow-hidden rounded-lg border bg-[#161B22]/96 shadow-[0_12px_32px_rgba(0,0,0,0.55)] transition-colors ${
              activeStep &&
              (activeStep.phase === 'explosion' ||
                activeStep.phase === 'setup_explosion' ||
                activeStep.phase === 'hazmat_blast' ||
                activeStep.phase === 'elevator_destroyed')
                ? 'border-red-500/75'
                : activeSequence && activeStep
                  ? 'border-[#F59E0B]/60'
                  : 'border-[#2A323D]'
            }`}
          >
            <div className="cmd-hazard-stripe-h h-1 w-full opacity-90" aria-hidden="true" />

            {activeSequence && activeStep ? (
              activeSequence.kind === 'setup' ? (
                <SetupPhaseBanner
                  docked
                  sequence={activeSequence}
                  step={activeStep}
                  stepIndex={stepIndex}
                  isPlaying={isStepPlaying}
                  onPrev={() => {
                    setDismissedRollKey(null)
                    setStepIndex((idx) => Math.max(0, idx - 1))
                  }}
                  onTogglePlay={() => setIsStepPlaying((p) => !p)}
                  onNext={() => {
                    setDismissedRollKey(null)
                    if (stepIndex < activeSequence.steps.length - 1) {
                      setStepIndex((idx) => idx + 1)
                    } else {
                      finishActiveSequence()
                    }
                  }}
                  onSkip={() => {
                    setDismissedRollKey(null)
                    finishActiveSequence()
                  }}
                />
              ) : (
                <StepPlaybackBanner
                  docked
                  sequence={activeSequence}
                  step={activeStep}
                  stepIndex={stepIndex}
                  isPlaying={isStepPlaying}
                  speed={stepPlaybackPrefs.speed}
                  autoPlayEnabled={stepPlaybackPrefs.autoPlay}
                  diceAutoDismiss={stepPlaybackPrefs.diceAutoDismiss}
                  hasQueuedSequence={Boolean(queuedSequence)}
                  actorName={getFirePhaseActor(activeSequence)}
                  onTogglePlay={() => setIsStepPlaying((p) => !p)}
                  onPrev={() => {
                    setDismissedRollKey(null)
                    setStepIndex((idx) => Math.max(0, idx - 1))
                  }}
                  onNext={() => {
                    setDismissedRollKey(null)
                    if (stepIndex < activeSequence.steps.length - 1) {
                      setStepIndex((idx) => idx + 1)
                    } else {
                      finishActiveSequence()
                    }
                  }}
                  onSkip={() => {
                    setDismissedRollKey(null)
                    finishActiveSequence()
                  }}
                  onSpeedChange={handleStepSpeedChange}
                  onToggleAutoPlay={handleToggleAutoPlay}
                  onToggleDiceAutoDismiss={handleToggleDiceAutoDismiss}
                  onJumpToQueued={handleJumpToQueued}
                />
              )
            ) : (
            <div className="flex flex-col gap-2 px-3 py-2.5 sm:px-3.5">
              {/* Turn status line (with docked compact Fire Phase Recap) */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  {activePlayer && (
                    <>
                      <AvatarImg
                        src={activePlayer.avatar}
                        alt={activePlayer.name}
                        className="h-5 w-5 shrink-0 border border-[#F59E0B]/70"
                      />
                      <span className="font-display text-sm font-bold uppercase tracking-wide text-slate-50">
                        {activePlayer.name}
                      </span>
                      {isExperienced && activeRole && (
                        <>
                          <span className="text-slate-500" aria-hidden="true">·</span>
                          <button
                            type="button"
                            onClick={() => setInspectRole(activeRole)}
                            className="font-display text-xs font-semibold uppercase tracking-wider text-slate-300 underline-offset-2 hover:text-amber-200 hover:underline"
                          >
                            {getRoleConfig(activeRole).shortLabel}
                          </button>
                        </>
                      )}
                      <span className="text-slate-500" aria-hidden="true">·</span>
                      <span
                        className={`font-display text-xs font-bold uppercase tracking-wider ${
                          pendingVehicle === 'engine'
                            ? 'text-[#F59E0B]'
                            : pendingVehicle === 'ambulance'
                              ? 'text-sky-300'
                              : activePlayer.knockedDown
                                ? 'text-red-300'
                                : 'text-amber-300/95'
                        }`}
                      >
                        {commandModeLabel}
                      </span>
                    </>
                  )}
                </div>

                {lastFirePhase && recapDismissedForId !== lastFirePhase.id ? (
                  <FirePhaseRecapBanner
                    compact
                    sequence={lastFirePhase}
                    actorName={getFirePhaseActor(lastFirePhase)}
                    onReplay={handleReplayLastFirePhase}
                    onDismiss={() => setRecapDismissedForId(lastFirePhase.id)}
                    onHoverCells={setRecapFocusCells}
                  />
                ) : (
                  !pendingVehicle && isMyTurn && !activePlayer?.knockedDown && !isEngineer && (
                    <span className="hidden text-[11px] text-slate-400 lg:inline">
                      Click walls to chop · doors to toggle · victims to carry
                    </span>
                  )
                )}
              </div>

              {!turnBriefDismissed &&
                room.phase === 'playing' &&
                room.turnNumber === 1 &&
                !room.turnActionTaken &&
                !pendingVehicle &&
                isMyTurn && (
                  <div
                    role="note"
                    className="flex items-center justify-between gap-2 rounded-md border border-[#F59E0B]/35 bg-[#F59E0B]/10 px-2.5 py-1.5 text-[11px] text-amber-100"
                  >
                    <span>
                      <strong className="font-semibold text-[#F59E0B]">Turn 1:</strong>{' '}
                      {activePlayer?.location === -1
                        ? 'Click a highlighted perimeter square to deploy your firefighter, then move, chop walls, or douse smoke.'
                        : 'Click adjacent squares to move, walls to chop, or smoke/fire to douse. Press E to end turn.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTurnBriefDismissed(true)}
                      aria-label="Dismiss Turn 1 tip"
                      className="shrink-0 rounded p-0.5 text-amber-200/80 hover:bg-[#F59E0B]/20 hover:text-amber-100"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

              {/* Compact Contextual Row directly above the main action buttons */}
              {hasContextualRow && (
                <div className="flex max-h-24 flex-wrap items-center gap-1.5 overflow-y-auto rounded-md border border-[#2A323D] bg-[#0F1319] px-2.5 py-1.5 text-xs">
                  {/* Deck Gun aimed dice & reroll/confirm */}
                  {hasDeckGunBanner && room.pendingDeckGun && (() => {
                    const shot = room.pendingDeckGun
                    const shooter = room.players.find((p) => p.id === shot.shooterId)
                    const isShooter = Boolean(isMyTurn && activePlayer && activePlayer.id === shot.shooterId)
                    const isDriverShooter = isShooter && activeRole === 'driver'
                    const hitCount = [shot.targetCell, ...shot.splashCells].filter((c) => Boolean(room.hazards[c])).length
                    return (
                      <div className="flex w-full flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-cyan-200">
                            Deck Gun ·{' '}
                            {isTwoStory
                              ? `${shot.quadrant === 0 ? 'Left Half' : 'Right Half'} (both floors)`
                              : QUADRANT_BOUNDS[shot.quadrant].label}
                          </span>
                          <span className="text-[11px] text-slate-300">
                            {shooter?.name ?? 'Firefighter'} → {formatCellCoords(shot.targetCell, room.mapId)} ({hitCount} hit{hitCount === 1 ? '' : 's'})
                          </span>
                          <span className="inline-flex items-center gap-1 rounded border border-red-400/70 bg-red-600/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white tabular-nums">
                            R:{shot.rawRedDie}{shot.redFlipped ? `→${shot.targetRow}` : ''}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded border border-slate-500 bg-slate-950 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-100 tabular-nums">
                            B:{shot.rawBlackDie}{shot.blackFlipped ? `→${shot.targetCol}` : ''}
                          </span>
                          {isTwoStory && (
                            <span className="text-[10px] text-amber-200/90">
                              Red die flips only
                            </span>
                          )}
                        </div>
                        {isShooter && (
                          <div className="flex flex-wrap items-center gap-1">
                            {isDriverShooter && (
                              <>
                                <button
                                  type="button"
                                  disabled={shot.redRerolled}
                                  onClick={() => handleAction({ type: 'REROLL_DECK_GUN', die: 'red' })}
                                  className="rounded border border-red-400/60 bg-red-500/20 px-2 py-1 text-[11px] font-medium text-red-100 hover:bg-red-500/30 disabled:opacity-35"
                                >
                                  Reroll R
                                </button>
                                <button
                                  type="button"
                                  disabled={shot.blackRerolled}
                                  onClick={() => handleAction({ type: 'REROLL_DECK_GUN', die: 'black' })}
                                  className="rounded border border-slate-500 bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-35"
                                >
                                  Reroll B
                                </button>
                                <button
                                  type="button"
                                  disabled={shot.redRerolled || shot.blackRerolled}
                                  onClick={() => handleAction({ type: 'REROLL_DECK_GUN', die: 'both' })}
                                  className="rounded border border-amber-400/60 bg-amber-500/15 px-2 py-1 text-[11px] font-medium text-amber-100 hover:bg-amber-500/25 disabled:opacity-35"
                                >
                                  Reroll Both
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => handleAction({ type: 'CONFIRM_DECK_GUN' })}
                              className="rounded bg-cyan-400 px-2.5 py-1 text-[11px] font-bold text-slate-950 transition-colors hover:bg-cyan-300"
                            >
                              Confirm Splash
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  })()}

                  {/* Drive Engine */}
                  {canDriveEngineHere && activePlayer && activeEngineSpot && (() => {
                    const mapEngineSpots = getEngineSpotsForMap(room.mapId)
                    const engCells = getEngineSpotConfig(activeEngineSpot, room.mapId).cells
                    const engOccupants = room.players.filter((p) => engCells.includes(p.location))
                    const hasOptionalPassenger = engOccupants.some((p) => p.id !== activePlayer.id)
                    return (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-300">
                          <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                          Engine:
                        </span>
                        {mapEngineSpots.filter((s) => s.id !== activeEngineSpot).map((spot) => {
                          const dist = getVehicleTrackDistance('engine', activeEngineSpot, spot.id, room.mapId)
                          const cost = getDriveApCost(dist)
                          return (
                            <button
                              key={spot.id}
                              type="button"
                              disabled={activePlayer.ap < cost}
                              onClick={() => {
                                if (hasOptionalPassenger) {
                                  setPendingVehicleMove({
                                    vehicle: 'engine',
                                    spot: spot.id,
                                    spotLabel: spot.shortLabel,
                                    cost,
                                    currentSpot: activeEngineSpot,
                                    cells: engCells,
                                  })
                                } else {
                                  const driverSlot = Math.max(0, engCells.indexOf(activePlayer.location)) as 0 | 1
                                  handleAction({
                                    type: 'DRIVE_VEHICLE',
                                    vehicle: 'engine',
                                    spot: spot.id,
                                    riders: [{ playerId: activePlayer.id, slot: driverSlot }],
                                  })
                                }
                              }}
                              className="rounded border border-red-400/50 bg-red-500/15 px-2 py-0.5 text-[11px] font-medium text-red-100 hover:bg-red-500/25 disabled:opacity-40 tabular-nums"
                            >
                              {spot.shortLabel} ({cost} AP)
                            </button>
                          )
                        })}
                        {hasOptionalPassenger && (
                          <span className="text-[10px] text-slate-400">
                            ({engOccupants.length} on bay)
                          </span>
                        )}
                      </div>
                    )
                  })()}

                  {/* Radio Ambulance */}
                  {canRadioAmbulanceHere && activePlayer && activeAmbulanceSpot && (() => {
                    const mapAmbulanceSpots = getAmbulanceSpotsForMap(room.mapId)
                    const ambCells = getAmbulanceSpotConfig(activeAmbulanceSpot, room.mapId).cells
                    const ambOccupants = room.players.filter((p) => ambCells.includes(p.location))
                    const hasOptionalRider = ambOccupants.length > 0
                    return (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300">
                          <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                          Ambulance:
                        </span>
                        {mapAmbulanceSpots.filter((s) => s.id !== activeAmbulanceSpot).map((spot) => {
                          const dist = getVehicleTrackDistance('ambulance', activeAmbulanceSpot, spot.id, room.mapId)
                          const cost = getDriveApCost(dist)
                          return (
                            <button
                              key={spot.id}
                              type="button"
                              disabled={activePlayer.ap < cost}
                              onClick={() => {
                                if (hasOptionalRider) {
                                  setPendingVehicleMove({
                                    vehicle: 'ambulance',
                                    spot: spot.id,
                                    spotLabel: spot.shortLabel,
                                    cost,
                                    currentSpot: activeAmbulanceSpot,
                                    cells: ambCells,
                                  })
                                } else {
                                  handleAction({
                                    type: 'DRIVE_VEHICLE',
                                    vehicle: 'ambulance',
                                    spot: spot.id,
                                    riders: [],
                                  })
                                }
                              }}
                              className="rounded border border-sky-400/50 bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-100 hover:bg-sky-500/25 disabled:opacity-40 tabular-nums"
                            >
                              {spot.shortLabel} ({cost} AP)
                            </button>
                          )
                        })}
                        {hasOptionalRider && (
                          <span className="text-[10px] text-slate-400">
                            ({ambOccupants.length} on bay)
                          </span>
                        )}
                      </div>
                    )
                  })()}

                  {/* Captain Command */}
                  {hasCommandRow && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300">
                        <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                        Cmd ({commandBudget}):
                      </span>
                      {commandableTeammates.map((mate) => {
                        const active = commandTargetId === mate.id
                        const isCafs = getPlayerRole(mate) === 'cafs'
                        const blockedByCafs = isCafs && cafsCmdRemaining < 1
                        return (
                          <button
                            key={mate.id}
                            type="button"
                            disabled={commandBudget < 1 || blockedByCafs}
                            title={isCafs ? 'CAFS Firefighter can use at most 1 Command AP per turn' : undefined}
                            onClick={() => {
                              setBoardMode('auto')
                              setCommandTargetId(active ? null : mate.id)
                            }}
                            className={`rounded border px-2 py-0.5 text-[11px] transition-colors disabled:opacity-40 ${
                              active
                                ? 'border-sky-300 bg-sky-500/30 font-semibold text-sky-50'
                                : 'border-[#2A323D] bg-[#161B22] text-slate-200 hover:border-sky-400/70'
                            }`}
                          >
                            {active ? `Cancel ${mate.name}` : mate.name}
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Primary Action Row */}
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Action buttons"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {(() => {
                    const isCarryingHeavy = Boolean(
                      activePlayer &&
                        (activePlayer.carriedHazmat || (activePlayer.carriedVictimId !== null && preMoveCost === 2)),
                    )
                    const moveBlockReason =
                      preCanCheckTurnAp && !prePendingVehicle && !room.pendingDeckGun && preMoveBudget < preMoveCost
                        ? isCarryingHeavy
                          ? `Need ${preMoveCost} AP to move while carrying (have ${preMoveBudget} AP).`
                          : `Need ${preMoveCost} AP to move (have ${preMoveBudget} AP).`
                        : null
                    const douseBlockReason = isEngineer
                      ? 'Structural Engineer may not extinguish Fire or Smoke.'
                      : preCanCheckTurnAp && preExtBudget < extCosts.smoke
                        ? `Need ${extCosts.smoke} AP to douse smoke (have ${preExtBudget} AP).`
                        : null
                    const clearFireBlockReason = isEngineer
                      ? 'Structural Engineer may not extinguish Fire or Smoke.'
                      : preCanCheckTurnAp && preExtBudget < extCosts.removeFire
                        ? `Need ${extCosts.removeFire} AP to clear fire (have ${preExtBudget} AP).`
                        : null
                    const scanBlockReason =
                      preCanCheckTurnAp && activePlayer && activePlayer.ap < preScanCost
                        ? `Need ${preScanCost} AP for Thermal Scan (have ${activePlayer.ap} AP).`
                        : null

                    return (
                      <>
                        <TooltipWrapper
                          id="action-move-tooltip"
                          tooltip={moveBlockReason}
                          active={Boolean(moveBlockReason)}
                          tone="amber"
                          title={
                            isCarryingHeavy
                              ? `Move while carrying (${preMoveCost} AP) / Smart mode (Key: 1)`
                              : `Move ${preMoveCost} AP / Smart mode (Key: 1)`
                          }
                          className="shrink-0"
                        >
                          <button
                            type="button"
                            disabled={Boolean(moveBlockReason)}
                            onClick={() => {
                              setBoardMode('auto')
                              setCommandTargetId(null)
                            }}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 ${
                              boardMode === 'auto' && !moveBlockReason
                                ? 'border-[#F59E0B] bg-[#F59E0B] text-slate-950 shadow-[0_0_16px_rgba(245,158,11,0.3)]'
                                : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-slate-500 hover:bg-[#1E2530]'
                            }`}
                          >
                            <Footprints className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span>Move</span>
                            <ApPips
                              filled={preMoveCost}
                              tone={boardMode === 'auto' && !moveBlockReason ? 'dark' : 'amber'}
                              size="xs"
                              label={`Cost: ${preMoveCost} AP${isCarryingHeavy ? ' (carrying)' : ''}`}
                              className="ml-0.5"
                            />
                          </button>
                        </TooltipWrapper>

                        <TooltipWrapper
                          id="action-douse-tooltip"
                          tooltip={douseBlockReason}
                          active={Boolean(douseBlockReason)}
                          tone={isEngineer ? 'danger' : 'amber'}
                          title={`Douse ${extCosts.smoke} AP mode (Key: 2)`}
                          className="shrink-0"
                        >
                          <button
                            type="button"
                            disabled={Boolean(douseBlockReason)}
                            onClick={() => {
                              setBoardMode('extinguish-1')
                              setCommandTargetId(null)
                            }}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 ${
                              boardMode === 'extinguish-1' && !douseBlockReason
                                ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                                : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-sky-400/60 hover:bg-[#1E2530]'
                            }`}
                          >
                            <Droplets className="h-3.5 w-3.5 shrink-0 text-sky-400" aria-hidden="true" />
                            <span>Douse</span>
                            <ApPips
                              filled={extCosts.smoke}
                              tone="amber"
                              size="xs"
                              label={`Cost: ${extCosts.smoke} AP`}
                              className="ml-0.5"
                            />
                          </button>
                        </TooltipWrapper>

                        <TooltipWrapper
                          id="action-clearfire-tooltip"
                          tooltip={clearFireBlockReason}
                          active={Boolean(clearFireBlockReason)}
                          tone={isEngineer ? 'danger' : 'amber'}
                          title={`Clear Fire ${extCosts.removeFire} AP mode (Key: 3)`}
                          className="shrink-0"
                        >
                          <button
                            type="button"
                            disabled={Boolean(clearFireBlockReason)}
                            onClick={() => {
                              setBoardMode('extinguish-2')
                              setCommandTargetId(null)
                            }}
                            className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 ${
                              boardMode === 'extinguish-2' && !clearFireBlockReason
                                ? 'border-orange-400 bg-orange-500/25 text-orange-100'
                                : 'border-[#2A323D] bg-[#0F1319] text-slate-200 hover:border-orange-400/60 hover:bg-[#1E2530]'
                            }`}
                          >
                            <Flame className="h-3.5 w-3.5 shrink-0 text-orange-400" aria-hidden="true" />
                            <span>Clear Fire</span>
                            <ApPips
                              filled={extCosts.removeFire}
                              tone="amber"
                              size="xs"
                              label={`Cost: ${extCosts.removeFire} AP`}
                              className="ml-0.5"
                            />
                          </button>
                        </TooltipWrapper>

                        {showScanBtn && (
                          <TooltipWrapper
                            id="action-scan-tooltip"
                            tooltip={scanBlockReason}
                            active={Boolean(scanBlockReason)}
                            tone="amber"
                            title={`Thermal Scan — reveal any unrevealed POI (${preScanCost} AP)`}
                            className="shrink-0"
                          >
                            <button
                              type="button"
                              disabled={Boolean(scanBlockReason)}
                              onClick={() => {
                                setBoardMode(boardMode === 'scan' ? 'auto' : 'scan')
                                setCommandTargetId(null)
                              }}
                              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40 ${
                                boardMode === 'scan' && !scanBlockReason
                                  ? 'border-violet-400 bg-violet-500/25 text-violet-100'
                                  : 'border-[#2A323D] bg-[#0F1319] text-violet-200 hover:border-violet-400/60 hover:bg-[#1E2530]'
                              }`}
                            >
                              <ScanEye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              Scan · {preScanCost} AP
                            </button>
                          </TooltipWrapper>
                        )}
                      </>
                    )
                  })()}

                  {isExperienced && (
                    <TooltipWrapper
                      id="action-deckgun-tooltip"
                      tooltip={deckGunBlockReason}
                      active={!canRollDeckGun && Boolean(deckGunBlockReason)}
                      tone="danger"
                      title={`Roll Deck Gun into ${engineConfig?.quadrantLabel ?? 'target quadrant'} (${deckGunCost} AP)`}
                      className="shrink-0"
                    >
                      <button
                        type="button"
                        disabled={!canRollDeckGun}
                        onClick={() => {
                          setBoardMode('auto')
                          handleAction({ type: 'ROLL_DECK_GUN' })
                        }}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 ${
                          room.pendingDeckGun
                            ? 'border-red-300 bg-[#DC2626] text-white'
                            : canRollDeckGun
                              ? 'border-[#DC2626]/85 bg-[#7F1D1D]/80 text-red-50 hover:bg-[#991B1B]'
                              : 'border-[#5C2323] bg-[#3B1818]/65 text-red-200/75'
                        }`}
                      >
                        <Waves className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Deck Gun</span>
                        <ApPips
                          filled={deckGunCost}
                          tone="amber"
                          size="xs"
                          label={`Cost: ${deckGunCost} AP`}
                          className="ml-0.5"
                        />
                      </button>
                    </TooltipWrapper>
                  )}

                  {/* Situational player unit actions unified in the main bar */}
                  {carriedVictim && activePlayer && (
                    <button
                      type="button"
                      disabled={!isMyTurn || room.phase !== 'playing'}
                      onClick={() => handleAction({ type: 'TOGGLE_CARRY_VICTIM', victimId: carriedVictim.id })}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-emerald-400/60 bg-emerald-500/20 px-3 font-display text-xs font-bold uppercase tracking-wider text-emerald-100 transition-colors hover:bg-emerald-500/30 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Hand className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Drop {VICTIM_LABELS[carriedVictim.kind]}
                    </button>
                  )}

                  {!carriedVictim && standingPickableVictim && activePlayer && !activePlayer.carriedHazmat && (
                    <button
                      type="button"
                      disabled={!isMyTurn || room.phase !== 'playing'}
                      onClick={() => handleAction({ type: 'TOGGLE_CARRY_VICTIM', victimId: standingPickableVictim.id })}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-emerald-400 bg-emerald-500 px-3 font-display text-xs font-bold uppercase tracking-wider text-slate-950 transition-colors hover:bg-emerald-400 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Hand className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Pick Up {VICTIM_LABELS[standingPickableVictim.kind]}
                    </button>
                  )}

                  {isExperienced && ledVictim && activePlayer && (
                    <button
                      type="button"
                      disabled={!isMyTurn || room.phase !== 'playing'}
                      onClick={() => handleAction({ type: 'TOGGLE_LEAD_VICTIM', victimId: ledVictim.id })}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-teal-300/60 bg-teal-500/20 px-3 font-display text-xs font-bold uppercase tracking-wider text-teal-100 transition-colors hover:bg-teal-500/30 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <HeartHandshake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Stop Leading {VICTIM_LABELS[ledVictim.kind]}
                    </button>
                  )}

                  {isExperienced && !ledVictim && standingLeadableVictim && activePlayer && (
                    <button
                      type="button"
                      disabled={!isMyTurn || room.phase !== 'playing'}
                      onClick={() => handleAction({ type: 'TOGGLE_LEAD_VICTIM', victimId: standingLeadableVictim.id })}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-teal-300/70 bg-teal-500/25 px-3 font-display text-xs font-bold uppercase tracking-wider text-teal-100 transition-colors hover:bg-teal-500/35 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <HeartHandshake className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Lead Treated
                    </button>
                  )}

                  {isExperienced && activeRole === 'paramedic' && standingTreatableVictim && activePlayer && (() => {
                    const treatBlocked =
                      !isMyTurn || room.phase !== 'playing'
                        ? null
                        : activePlayer.ap < AP_COSTS.treatVictim
                          ? `Need ${AP_COSTS.treatVictim} AP to treat victim (have ${activePlayer.ap} AP).`
                          : null
                    return (
                      <TooltipWrapper
                        id="action-treat-tooltip"
                        tooltip={treatBlocked}
                        active={Boolean(treatBlocked)}
                        tone="amber"
                        title={`Treat victim (${AP_COSTS.treatVictim} AP)`}
                        className="shrink-0"
                      >
                        <button
                          type="button"
                          disabled={!isMyTurn || room.phase !== 'playing' || activePlayer.ap < AP_COSTS.treatVictim}
                          onClick={() => handleAction({ type: 'TREAT_VICTIM', victimId: standingTreatableVictim.id })}
                          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-emerald-400/60 bg-emerald-500/20 px-3 font-display text-xs font-bold uppercase tracking-wider text-emerald-100 transition-colors hover:bg-emerald-500/30 whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <HeartPulse className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Treat</span>
                          <ApPips
                            filled={AP_COSTS.treatVictim}
                            tone="amber"
                            size="xs"
                            label={`Cost: ${AP_COSTS.treatVictim} AP`}
                            className="ml-0.5"
                          />
                        </button>
                      </TooltipWrapper>
                    )
                  })()}

                  {isExperienced && activePlayer && (standingHazmat || activePlayer.carriedHazmat) && (
                    <button
                      type="button"
                      disabled={!isMyTurn || room.phase !== 'playing'}
                      onClick={() => handleAction({ type: 'TOGGLE_CARRY_HAZMAT' })}
                      className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 font-display text-xs font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40 ${
                        activePlayer.carriedHazmat
                          ? 'border-amber-400/60 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                          : 'border-amber-400 bg-amber-500 text-slate-950 hover:bg-amber-400'
                      }`}
                    >
                      <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      {activePlayer.carriedHazmat ? 'Drop Hazmat' : 'Pick Up Hazmat'}
                    </button>
                  )}

                  {isExperienced && activeRole === 'hazmat' && standingHazmat && activePlayer && (() => {
                    const defuseBlocked =
                      !isMyTurn || room.phase !== 'playing'
                        ? null
                        : activePlayer.ap < AP_COSTS.defuseHazmat
                          ? `Need ${AP_COSTS.defuseHazmat} AP to defuse hazmat (have ${activePlayer.ap} AP).`
                          : null
                    return (
                      <TooltipWrapper
                        id="action-defuse-tooltip"
                        tooltip={defuseBlocked}
                        active={Boolean(defuseBlocked)}
                        tone="amber"
                        title={`Defuse hazmat (${AP_COSTS.defuseHazmat} AP)`}
                        className="shrink-0"
                      >
                        <button
                          type="button"
                          disabled={!isMyTurn || room.phase !== 'playing' || activePlayer.ap < AP_COSTS.defuseHazmat}
                          onClick={() => handleAction({ type: 'DEFUSE_HAZMAT', location: activePlayer.location })}
                          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-amber-300/70 bg-amber-500/25 px-3 font-display text-xs font-bold uppercase tracking-wider text-amber-100 transition-colors hover:bg-amber-500/35 whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>Defuse</span>
                          <ApPips
                            filled={AP_COSTS.defuseHazmat}
                            tone="amber"
                            size="xs"
                            label={`Cost: ${AP_COSTS.defuseHazmat} AP`}
                            className="ml-0.5"
                          />
                        </button>
                      </TooltipWrapper>
                    )
                  })()}

                  {isExperienced && activeRole === 'engineer' && standingOnHotSpot && activePlayer && (
                    <TooltipWrapper
                      id="action-hotspot-tooltip"
                      tooltip={clearHotSpotBlockReason}
                      active={(!canClearHere || !isMyTurn || room.phase !== 'playing') && Boolean(clearHotSpotBlockReason)}
                      tone="danger"
                      title={clearHotSpotBlockReason ?? `Return this Hot Spot marker to supply (${AP_COSTS.clearHotSpot} AP)`}
                      className="shrink-0"
                    >
                      <button
                        type="button"
                        disabled={!isMyTurn || room.phase !== 'playing' || !canClearHere}
                        onClick={() => handleAction({ type: 'CLEAR_HOT_SPOT' })}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-emerald-400/60 bg-emerald-500/20 px-3 font-display text-xs font-bold uppercase tracking-wider text-emerald-100 transition-colors hover:bg-emerald-500/30 whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Wrench className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Clear Hot Spot</span>
                        <ApPips
                          filled={AP_COSTS.clearHotSpot}
                          tone="amber"
                          size="xs"
                          label={`Cost: ${AP_COSTS.clearHotSpot} AP`}
                          className="ml-0.5"
                        />
                      </button>
                    </TooltipWrapper>
                  )}

                  {treatableTeammates.map((mate) => (
                    <button
                      key={`treat-${mate.id}`}
                      type="button"
                      disabled={!isMyTurn || room.phase !== 'playing'}
                      onClick={() => handleAction({ type: 'TREAT_PLAYER', targetPlayerId: mate.id })}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-emerald-300/70 bg-emerald-500/25 px-3 font-display text-xs font-bold uppercase tracking-wider text-emerald-100 transition-colors hover:bg-emerald-500/35 whitespace-nowrap shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <HeartPulse className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      Treat {mate.name}
                    </button>
                  ))}

                  {inEngineBay && activePlayer && (
                    <TooltipWrapper
                      id="action-swaprole-tooltip"
                      tooltip={crewChangeBlockReason}
                      active={Boolean(crewChangeBlockReason) && isMyTurn && room.phase === 'playing'}
                      tone="danger"
                      title={crewChangeBlockReason ?? `Crew Change: swap role as your first action of the turn (${AP_COSTS.swapRole} AP)`}
                      className="shrink-0"
                    >
                      <button
                        type="button"
                        disabled={!isMyTurn || room.phase !== 'playing' || Boolean(crewChangeBlockReason)}
                        onClick={() => setShowRoleSwap((v) => !v)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-md border border-red-400/60 bg-red-500/15 px-3 font-display text-xs font-bold uppercase tracking-wider text-red-100 transition-colors hover:bg-red-500/25 whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Swap Role</span>
                        <ApPips
                          filled={AP_COSTS.swapRole}
                          tone="amber"
                          size="xs"
                          label={`Cost: ${AP_COSTS.swapRole} AP`}
                          className="ml-0.5"
                        />
                      </button>
                    </TooltipWrapper>
                  )}

                  {isTwoStory && isExperienced && activePlayer && (() => {
                    const availableLadders = getAvailablePortableLadders(room)
                    const blocks = getPortableLadderBlockReasons(room, activePlayer)
                    const onGroundLadder =
                      activePlayer.location !== -1 &&
                      getCellFloor(room.mapId, activePlayer.location) === 0 &&
                      hasPortableLadderAt(room, activePlayer.location)
                    return (
                      <>
                        {inEngineBay && !activePlayer.carryingLadder && (
                          <TooltipWrapper
                            id="action-pickup-ladder-tooltip"
                            tooltip={blocks.pickup}
                            active={Boolean(blocks.pickup) && isMyTurn && room.phase === 'playing'}
                            tone="amber"
                            title={blocks.pickup ?? 'Pick up collapsed portable ladder from the Fire Engine (0 AP)'}
                            className="shrink-0"
                          >
                            <button
                              type="button"
                              disabled={!isMyTurn || room.phase !== 'playing' || Boolean(blocks.pickup)}
                              onClick={() => handleAction({ type: 'PICKUP_LADDER' })}
                              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-amber-300/70 bg-amber-500/20 px-3 font-display text-xs font-bold uppercase tracking-wider text-amber-100 transition-colors hover:bg-amber-500/30 whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <span>Pick Up Ladder</span>
                              <span className="rounded bg-slate-950/70 px-1 py-px font-mono text-[10px] font-bold text-amber-200 tabular-nums">
                                {availableLadders}/{MAX_PORTABLE_LADDERS}
                              </span>
                            </button>
                          </TooltipWrapper>
                        )}
                        {activePlayer.carryingLadder && (
                          <TooltipWrapper
                            id="action-erect-ladder-tooltip"
                            tooltip={blocks.erect}
                            active={Boolean(blocks.erect) && isMyTurn && room.phase === 'playing'}
                            tone="amber"
                            title={blocks.erect ?? `Erect portable ladder here (${AP_COSTS.erectLadder} AP)`}
                            className="shrink-0"
                          >
                            <button
                              type="button"
                              disabled={!isMyTurn || room.phase !== 'playing' || Boolean(blocks.erect)}
                              onClick={() => handleAction({ type: 'ERECT_LADDER' })}
                              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-amber-300 bg-amber-400 px-3 font-display text-xs font-bold uppercase tracking-wider text-slate-950 transition-colors hover:bg-amber-300 whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <span>Erect Ladder</span>
                              <ApPips
                                filled={AP_COSTS.erectLadder}
                                tone="dark"
                                size="xs"
                                label={`Cost: ${AP_COSTS.erectLadder} AP`}
                                className="ml-0.5"
                              />
                            </button>
                          </TooltipWrapper>
                        )}
                        {onGroundLadder && (
                          <TooltipWrapper
                            id="action-collapse-ladder-tooltip"
                            tooltip={blocks.collapse}
                            active={Boolean(blocks.collapse) && isMyTurn && room.phase === 'playing'}
                            tone="amber"
                            title={blocks.collapse ?? `Collapse portable ladder (${AP_COSTS.collapseLadder} AP)`}
                            className="shrink-0"
                          >
                            <button
                              type="button"
                              disabled={!isMyTurn || room.phase !== 'playing' || Boolean(blocks.collapse)}
                              onClick={() => handleAction({ type: 'COLLAPSE_LADDER' })}
                              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-amber-400/60 bg-amber-500/20 px-3 font-display text-xs font-bold uppercase tracking-wider text-amber-100 transition-colors hover:bg-amber-500/30 whitespace-nowrap shrink-0 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <span>Collapse Ladder</span>
                              <ApPips
                                filled={AP_COSTS.collapseLadder}
                                tone="amber"
                                size="xs"
                                label={`Cost: ${AP_COSTS.collapseLadder} AP`}
                                className="ml-0.5"
                              />
                            </button>
                          </TooltipWrapper>
                        )}
                      </>
                    )
                  })()}
                </div>

                <div className="flex items-center gap-2 sm:ml-auto">
                  <button
                    type="button"
                    disabled={!isMyTurn || room.phase !== 'playing' || undoCount === 0 || isStepping}
                    onClick={() => handleAction({ type: 'UNDO_ACTION' })}
                    title={isStepping ? 'Skip playback to undo' : 'Undo last action this turn (Key: Z)'}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-[#2A323D] bg-[#0F1319] px-3 font-display text-xs font-bold uppercase tracking-wider text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E2530] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Undo2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Undo{undoCount > 0 ? ` (${undoCount})` : ''}
                    <kbd className="rounded border border-[#2A323D] bg-[#161B22] px-1 font-mono text-[10px] text-slate-300">
                      Z
                    </kbd>
                  </button>

                  <button
                    type="button"
                    disabled={!isMyTurn || room.phase !== 'playing' || Boolean(pendingVehicle) || isStepping}
                    onClick={() => {
                      setEndTurnArmed(false)
                      if (endTurnTimerRef.current !== null) {
                        window.clearTimeout(endTurnTimerRef.current)
                        endTurnTimerRef.current = null
                      }
                      handleAction({ type: 'END_TURN', expectedTurnNumber: room.turnNumber })
                    }}
                    title={
                      isStepping
                        ? 'Skip playback to end your turn'
                        : pendingVehicle === 'engine'
                          ? 'Place the Fire Engine first'
                          : pendingVehicle === 'ambulance'
                            ? 'Place the Ambulance first'
                            : endTurnArmed
                              ? 'Press E again to end turn with unspent AP'
                              : 'End turn (Key: E)'
                    }
                    className={`cmd-hazard-endturn inline-flex h-9 items-center gap-2 rounded-md border px-4 font-display text-sm font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_20px_rgba(245,158,11,0.35)] transition-transform duration-150 hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:bg-slate-700 disabled:bg-none disabled:border-slate-600 disabled:text-slate-400 disabled:shadow-none whitespace-nowrap shrink-0 ${
                      endTurnArmed
                        ? 'border-white ring-2 ring-[#F59E0B] ring-offset-2 ring-offset-[#161B22]'
                        : 'border-[#F59E0B]/80'
                    }`}
                  >
                    <SkipForward className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {endTurnArmed ? 'Confirm?' : 'End Turn'}
                    <kbd className="rounded border border-slate-950/35 bg-slate-950/15 px-1 font-mono text-[10px] text-slate-950">
                      E
                    </kbd>
                  </button>
                </div>
              </div>
            </div>
            )}
          </div>
        </section>

        {/* Right Rail: Collapsible Tabbed Drawer (AP & Legend default | Turn History | Chat in multiplayer) */}
        <aside
          className={`flex shrink-0 flex-col transition-all duration-150 xl:min-h-0 ${
            rightCollapsed ? 'w-full xl:w-10' : 'w-full xl:w-[292px]'
          }`}
        >
          {rightCollapsed ? (
            <button
              type="button"
              onClick={() => setRightCollapsed(false)}
              aria-expanded={false}
              aria-label="Expand right drawer"
              title="Expand drawer"
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#2A323D] bg-[#161B22]/95 font-display text-xs font-bold uppercase tracking-wider text-slate-300 transition-colors hover:border-[#F59E0B]/70 hover:text-amber-200 xl:h-full xl:flex-col xl:gap-3"
            >
              <PanelRightOpen className="h-4 w-4 shrink-0 text-[#F59E0B]" aria-hidden="true" />
              <span className="xl:[writing-mode:vertical-rl] xl:rotate-180">
                Drawer
              </span>
            </button>
          ) : (
            <div className="flex max-h-[520px] flex-col overflow-hidden rounded-lg border border-[#2A323D] bg-[#161B22]/96 shadow-[0_12px_32px_rgba(0,0,0,0.45)] xl:h-full xl:max-h-none xl:min-h-0">
              {/* Collapse bar */}
              <div className="flex shrink-0 items-center justify-end border-b border-[#2A323D] px-2.5 py-2">
                <button
                  type="button"
                  onClick={() => setRightCollapsed(true)}
                  aria-expanded={true}
                  aria-label="Collapse right drawer"
                  className="inline-flex items-center gap-1.5 rounded border border-[#2A323D] bg-[#0F1319] px-2.5 py-1 font-display text-[11px] font-bold uppercase tracking-wider text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100 whitespace-nowrap"
                >
                  <PanelRightClose className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Collapse
                </button>
              </div>

              {/* Segmented Drawer Tabs */}
              <div className="shrink-0 border-b border-[#2A323D] px-2.5 py-2">
                <div
                  role="tablist"
                  aria-label="Right drawer sections"
                  className="flex items-center gap-1 rounded-md bg-[#0E1116] p-1"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === 'history'}
                    onClick={() => setRightTab('history')}
                    className={`flex-1 rounded px-2 py-1.5 font-display text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                      rightTab === 'history'
                        ? 'border border-[#F59E0B]/70 bg-[#1B1915] text-amber-200'
                        : 'border border-transparent text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    History ({room.eventLog.length})
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={rightTab === 'legend'}
                    onClick={() => setRightTab('legend')}
                    className={`flex-1 rounded px-2 py-1.5 font-display text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                      rightTab === 'legend'
                        ? 'border border-[#F59E0B]/70 bg-[#1B1915] text-amber-200'
                        : 'border border-transparent text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    AP &amp; Legend
                  </button>
                  {mode === 'multiplayer' && (
                    <button
                      type="button"
                      role="tab"
                      aria-selected={rightTab === 'chat'}
                      onClick={() => setRightTab('chat')}
                      className={`flex-1 rounded px-2 py-1.5 font-display text-[11px] font-bold uppercase tracking-wider transition-colors whitespace-nowrap shrink-0 ${
                        rightTab === 'chat'
                          ? 'border border-[#F59E0B]/70 bg-[#1B1915] text-amber-200'
                          : 'border border-transparent text-slate-400 hover:text-slate-100'
                      }`}
                    >
                      Chat ({room.chatMessages.length})
                    </button>
                  )}
                </div>
              </div>

              {/* Active Tab Body */}
              {rightTab === 'legend' && (
                <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-3.5 py-3.5 text-xs">
                  {activeScenarios.length > 0 && (
                    <section className="rounded-md border border-[#F59E0B]/35 bg-[#1B1915]/80 p-2.5">
                      <h3 className="font-display text-[11px] font-bold uppercase tracking-wider text-amber-300">
                        Active Scenarios ({activeScenarios.length})
                      </h3>
                      <ul className="mt-1.5 space-y-1 text-[11px] text-slate-300">
                        {activeScenarios.map((id) => (
                          <li key={id} className="flex items-center justify-between gap-2">
                            <span className="truncate">{getScenarioLabel(id)}</span>
                            {id === 'overtaking_arsonist' && (
                              <span className="shrink-0 font-mono text-[10px] font-semibold text-amber-200 tabular-nums">
                                {room.hazmatsRetrieved ?? 0}/{WIN_HAZMATS_ARSONIST} haz
                              </span>
                            )}
                            {id === 'save_structure' && (
                              <span className="shrink-0 font-mono text-[10px] font-semibold text-orange-200 tabular-nums">
                                {room.hotSpots.length} left
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  <section>
                    <h3 className="font-display text-xs font-bold uppercase tracking-[0.08em] text-slate-300">
                      Action Point Costs
                    </h3>
                    <dl className="mt-2.5 space-y-2 text-[11px]">
                      {(
                        [
                          ['Move (clear/smoke)', 1],
                          ['Move (fire/carrying)', 2],
                          ['Open / close door', 1],
                          ['Chop wall', 2],
                          ['Clear smoke / douse fire', 1],
                          ['Fully extinguish fire', 2],
                        ] as const
                      ).map(([label, cost]) => (
                        <div key={label} className="flex items-center gap-2">
                          <dt className="shrink-0 text-slate-300">{label}</dt>
                          <span className="cmd-dotted-leader h-2 min-w-[12px] flex-1" aria-hidden="true" />
                          <dd className="inline-flex shrink-0 items-center gap-1.5 font-mono font-bold text-[#F59E0B] tabular-nums">
                            <ApPips filled={cost} size="xs" label={`${cost} AP`} />
                            <span>{cost} AP</span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </section>

                  <div className="border-t border-[#2A323D]" />

                  <section>
                    <h3 className="font-display text-xs font-bold uppercase tracking-[0.08em] text-slate-300">
                      AP Dot Key
                    </h3>
                    <ul className="mt-2.5 grid grid-cols-1 gap-1.5 text-[11px] text-slate-300">
                      <li className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2">
                          <ApPips filled={1} tone="amber" size="sm" label="Base or saved AP" />
                          <span>Base / Saved AP</span>
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">All roles</span>
                      </li>
                      <li className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2">
                          <ApPips filled={1} tone="cyan" size="sm" label="Bonus Water AP" />
                          <span>Bonus Water (+3)</span>
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">CAFS</span>
                      </li>
                      <li className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2">
                          <ApPips filled={1} tone="emerald" size="sm" label="Bonus Move AP" />
                          <span>Bonus Move (+3)</span>
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">Rescue</span>
                      </li>
                      <li className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-2">
                          <ApPips filled={1} tone="violet" size="sm" label="Bonus Command AP" />
                          <span>Bonus Command (+2)</span>
                        </span>
                        <span className="font-mono text-[10px] text-slate-500">Captain</span>
                      </li>
                      <li className="flex items-center gap-2 pt-0.5 text-slate-400">
                        <ApPips filled={0} total={1} tone="amber" size="sm" label="Spent AP" />
                        <span>Hollow dot = spent this turn</span>
                      </li>
                    </ul>
                  </section>

                  <div className="border-t border-[#2A323D]" />

                  <section>
                    <h3 className="font-display text-xs font-bold uppercase tracking-[0.08em] text-slate-300">
                      Map Legend
                    </h3>
                    <ul className="mt-2.5 space-y-2 text-[11px] text-slate-300">
                      <li className="flex items-center gap-2.5">
                        <span className="h-2.5 w-4 shrink-0 rounded-[2px] border border-stone-400 bg-stone-100" aria-hidden="true" />
                        <span>Intact wall (2 AP)</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <span className="h-2.5 w-4 shrink-0 rounded-[2px] border border-amber-950 bg-amber-600" aria-hidden="true" />
                        <span>Damaged wall</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-stone-700 bg-stone-50 text-amber-800" aria-hidden="true">
                          <DoorClosed className="h-2.5 w-2.5" />
                        </span>
                        <span>Closed door (1 AP)</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-emerald-700 bg-emerald-50 text-emerald-700" aria-hidden="true">
                          <DoorOpen className="h-2.5 w-2.5" />
                        </span>
                        <span>Open door</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <img
                          src="/images/hazards/fire.png"
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-4 w-4 shrink-0 object-contain"
                          aria-hidden="true"
                        />
                        <span>Fire (2 AP)</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <img
                          src="/images/hazards/smoke.png"
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-4 w-4 shrink-0 object-contain"
                          aria-hidden="true"
                        />
                        <span>Smoke (1 AP)</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <img
                          src="/images/victims/unrevealed.jpg"
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-4 w-4 shrink-0 rounded-full border border-amber-300/80 object-cover"
                          aria-hidden="true"
                        />
                        <span>POI (Point of Interest)</span>
                      </li>
                      <li className="flex items-center gap-2.5">
                        <img
                          src="/images/victims/falseAlarm.jpg"
                          alt=""
                          referrerPolicy="no-referrer"
                          className="h-4 w-4 shrink-0 rounded-full border border-slate-400/80 object-cover"
                          aria-hidden="true"
                        />
                        <span>False alarm</span>
                      </li>
                      {isExperienced && (
                        <>
                          <li className="flex items-center gap-2.5">
                            <img
                              src="/images/tokens/hotspot.jpg"
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-4 w-4 shrink-0 rounded-full border border-orange-300/80 object-cover"
                              aria-hidden="true"
                            />
                            <span className="tabular-nums">
                              Hot spot ({room.hotSpots.length} · {room.hotSpotReserve ?? 0} reserve)
                            </span>
                          </li>
                          <li className="flex items-center gap-2.5">
                            <img
                              src="/images/tokens/hazmat_barrel.jpg"
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-4 w-4 shrink-0 rounded-full border border-amber-400/80 object-cover"
                              aria-hidden="true"
                            />
                            <span className="tabular-nums">Hazmat ({room.hazmatCells.length})</span>
                          </li>
                          <li className="flex items-center gap-2.5">
                            <Siren className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
                            <span>Engine bay</span>
                          </li>
                          {!isHighRise && (
                            <li className="flex items-center gap-2.5">
                              <Radio className="h-4 w-4 shrink-0 text-sky-400" aria-hidden="true" />
                              <span>Ambulance bay</span>
                            </li>
                          )}
                        </>
                      )}
                      {isBrownstone && (
                        <li className="flex items-center gap-2.5">
                          <span className="h-2.5 w-4 shrink-0 rounded-[2px] border border-amber-200/80 bg-slate-900" aria-hidden="true" />
                          <span>Shared wall (impassable)</span>
                        </li>
                      )}
                      {isHighRise && (
                        <>
                          <li className="flex items-center gap-2.5">
                            <span className="h-2.5 w-4 shrink-0 rounded-[2px] border border-cyan-600 bg-cyan-200" aria-hidden="true" />
                            <span>Light wall (1-hit)</span>
                          </li>
                          <li className="flex items-center gap-2.5">
                            <span className="h-2.5 w-4 shrink-0 rounded-[2px] border-2 border-slate-500 bg-slate-950" aria-hidden="true" />
                            <span>Reinforced wall</span>
                          </li>
                          <li className="flex items-center gap-2.5">
                            <span className="h-2.5 w-4 shrink-0 rounded-[2px] border border-cyan-200 bg-indigo-700" aria-hidden="true" />
                            <span>Elevator door (2 AP)</span>
                          </li>
                        </>
                      )}
                      {isTwoStory && (
                        <>
                          <li className="flex items-center gap-2.5">
                            <span
                              className="h-2.5 w-4 shrink-0 rounded-[2px] border border-sky-200"
                              style={{
                                backgroundImage:
                                  'repeating-linear-gradient(135deg, #38bdf8 0px, #38bdf8 2.5px, #1d4ed8 2.5px, #1d4ed8 5px)',
                              }}
                              aria-hidden="true"
                            />
                            <span>Window (1 AP open, 1-hit wall)</span>
                          </li>
                          <li className="flex items-center gap-2.5">
                            <span className="h-2.5 w-4 shrink-0 rounded-[2px] border border-cyan-600 bg-cyan-200" aria-hidden="true" />
                            <span>Light wall (1-hit)</span>
                          </li>
                          <li className="flex items-center gap-2.5">
                            <span className="shrink-0 rounded border border-amber-300/75 bg-[#0F1319] px-1 font-mono text-[10px] font-bold text-amber-200" aria-hidden="true">
                              ↑↓
                            </span>
                            <span>Staircase (links both floors)</span>
                          </li>
                          <li className="flex items-center gap-2.5">
                            <span className="shrink-0 rounded border border-amber-200 bg-amber-400 px-1 font-mono text-[10px] font-black text-slate-950" aria-hidden="true">
                              Ldr
                            </span>
                            <span>Portable ladder (2 AP erect, 1/2 AP climb)</span>
                          </li>
                        </>
                      )}
                    </ul>
                  </section>
                </div>
              )}

              {rightTab === 'history' && (
                <TurnHistoryPanel
                  entries={room.eventLog}
                  currentTurn={room.turnNumber}
                  embedded
                />
              )}

              {rightTab === 'chat' && mode === 'multiplayer' && (
                <div className="flex min-h-0 flex-1 flex-col">
                  <div className="flex-1 space-y-3 overflow-y-auto p-3">
                    {room.chatMessages.length === 0 ? (
                      <div className="flex flex-col items-center justify-center py-10 text-center">
                        <MessageSquare className="mb-2 h-5 w-5 text-slate-600" aria-hidden="true" />
                        <p className="text-xs text-slate-400">
                          No messages yet. Coordinate your next move here.
                        </p>
                      </div>
                    ) : (
                      room.chatMessages.map((msg) => (
                        <div key={msg.id} className="flex items-start gap-2.5">
                          <AvatarImg
                            src={msg.avatar}
                            alt={msg.senderName}
                            className="h-7 w-7 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-slate-200">
                              {msg.senderName}
                            </p>
                            <p className="break-words text-xs leading-relaxed text-slate-300">
                              {msg.text}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <form
                    onSubmit={handleSendChat}
                    className="flex shrink-0 gap-2 border-t border-[#2A323D] bg-[#0F1319] p-2.5"
                  >
                    <input
                      type="text"
                      maxLength={280}
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Send message..."
                      className="min-w-0 flex-1 rounded-md border border-[#2A323D] bg-[#161B22] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-[#F59E0B] focus:outline-none"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
                      className="rounded-md bg-[#F59E0B] p-2 text-slate-950 transition-colors hover:bg-amber-400"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {sharedOverlays}
    </main>
  )
}
