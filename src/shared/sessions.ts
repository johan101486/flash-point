import { getMapLabel } from './constants'
import { countLost, countRescued, countWallDamage } from './engine'
import type {
  Boundary,
  BoundaryStatus,
  ChatMessage,
  Difficulty,
  EventEntry,
  GameMode,
  GameOutcome,
  GamePhase,
  HazardKind,
  MapId,
  Player,
  RoomState,
  Ruleset,
  ScenarioId,
  TurnEffects,
  Victim,
} from './types'
import {
  isValidBoundaryKey,
  isValidCell,
  isValidRole,
  isValidRoomId,
  MAX_CHAT_LENGTH,
  MAX_NAME_LENGTH,
  MAX_ROOM_NAME_LENGTH,
  sanitizeAvatar,
  sanitizeDifficulty,
  sanitizeMapId,
  sanitizeRuleset,
  sanitizeScenarios,
  sanitizeText,
  sanitizeVehicles,
} from './validation'

export const MAX_SESSION_TITLE_LENGTH = 60
export const MAX_SAVED_EVENT_LOG = 80
export const MAX_SAVED_CHAT_MESSAGES = 60
export const MAX_SESSIONS_QUERY_LIMIT = 30

export interface GameSessionSummary {
  id: string
  ownerId: string
  title: string
  mode: GameMode
  mapId: MapId
  ruleset: Ruleset
  difficulty: Difficulty
  phase: GamePhase
  outcome: GameOutcome
  turnNumber: number
  playerCount: number
  rescuedCount: number
  lostCount: number
  damageCount: number
  sourceRoomId: string
  revision: number
  createdAtMs: number
  updatedAtMs: number
}

export interface CompactRoomState {
  id: string
  name: string
  mode: GameMode
  mapId: MapId
  ruleset: Ruleset
  difficulty: Difficulty
  phase: GamePhase
  revision: number
  players: Player[]
  boundaries: Record<string, Boundary>
  hazards: Record<string, HazardKind>
  hotSpots: number[]
  hotSpotCap: number
  hotSpotReserve: number
  hazmatCells: number[]
  vehicles: RoomState['vehicles']
  pendingDeckGun: RoomState['pendingDeckGun']
  victims: Victim[]
  currentPlayerIndex: number
  turnNumber: number
  turnActionTaken: boolean
  startedOnEngineBay: boolean
  commandApSpentOnCafs: number
  outcome: GameOutcome
  outcomeReason: string | null
  eventLog: EventEntry[]
  chatMessages: ChatMessage[]
  lastExplosionCell: number | null
  lastTurnEffects: TurnEffects
  scenarios: ScenarioId[]
  destroyedElevators: number[]
  ladders?: number[]
  hazmatsRetrieved: number
  clearedHotSpots: number
  updatedAt: number
}

const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  recruit: 'Recruit',
  veteran: 'Veteran',
  heroic: 'Heroic',
}

export function sanitizeSessionTitle(value: unknown, fallback = 'Rescue Session'): string {
  const cleaned = sanitizeText(value, MAX_SESSION_TITLE_LENGTH)
  if (cleaned.length > 0) return cleaned
  return sanitizeText(fallback, MAX_SESSION_TITLE_LENGTH) || 'Rescue Session'
}

export function buildDefaultSessionTitle(room: Pick<RoomState, 'name' | 'mode' | 'mapId' | 'ruleset' | 'difficulty'>): string {
  if (room.mode === 'multiplayer') {
    return sanitizeSessionTitle(room.name, 'Multiplayer Room')
  }
  const mapLabel = getMapLabel(room.mapId)
  if (room.ruleset === 'experienced') {
    return sanitizeSessionTitle(`${mapLabel} · ${DIFFICULTY_LABELS[room.difficulty]}`, mapLabel)
  }
  return sanitizeSessionTitle(`${mapLabel} · Family`, mapLabel)
}

function stripUndefinedDeep<T>(value: T): T {
  if (value === undefined) return null as T
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as T
  }
  const out: Record<string, unknown> = {}
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (val !== undefined) {
      out[key] = stripUndefinedDeep(val)
    }
  }
  return out as T
}

function sanitizeSessionSourceRoomId(id: string): string {
  const cleaned = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64)
  return cleaned || 'solo'
}

export function compactRoomForStorage(room: RoomState): CompactRoomState {
  const hazards: Record<string, HazardKind> = {}
  for (const [key, val] of Object.entries(room.hazards ?? {})) {
    if (val === 'smoke' || val === 'fire') {
      hazards[String(key)] = val
    }
  }

  const boundaries: Record<string, Boundary> = {}
  for (const [key, bnd] of Object.entries(room.boundaries ?? {})) {
    boundaries[key] = stripUndefinedDeep(bnd)
  }

  const players: Player[] = (room.players ?? []).slice(0, 6).map((p) =>
    stripUndefinedDeep({
      ...p,
      name: sanitizeText(p.name, MAX_NAME_LENGTH) || 'Firefighter',
      avatar: sanitizeAvatar(p.avatar),
      ledVictimId: p.ledVictimId ?? null,
      carriedVictimId: p.carriedVictimId ?? null,
      bonusMoveAp: typeof p.bonusMoveAp === 'number' ? p.bonusMoveAp : 0,
      bonusExtinguishAp: typeof p.bonusExtinguishAp === 'number' ? p.bonusExtinguishAp : 0,
      bonusCommandAp: typeof p.bonusCommandAp === 'number' ? p.bonusCommandAp : 0,
      carriedHazmat: Boolean(p.carriedHazmat),
      carryingLadder: Boolean(p.carryingLadder),
      inLobby: Boolean(p.inLobby),
      knockedDown: Boolean(p.knockedDown),
      knockedDownTreated: Boolean(p.knockedDownTreated),
      connected: Boolean(p.connected),
    }),
  )

  const victims: Victim[] = (room.victims ?? []).slice(0, 40).map((v) =>
    stripUndefinedDeep({
      ...v,
      location: v.location ?? null,
      carriedBy: v.carriedBy ?? null,
      ledBy: v.ledBy ?? null,
      treated: Boolean(v.treated),
    }),
  )

  const eventLog: EventEntry[] = (room.eventLog ?? []).slice(-MAX_SAVED_EVENT_LOG).map((evt) =>
    stripUndefinedDeep({
      id: sanitizeText(evt.id, 64) || 'evt',
      text: sanitizeText(evt.text, 240) || 'Action recorded.',
      severity:
        evt.severity === 'success' || evt.severity === 'warning' || evt.severity === 'danger'
          ? evt.severity
          : 'info',
      timestamp: typeof evt.timestamp === 'number' ? Math.round(evt.timestamp) : Date.now(),
      ...(typeof evt.turnNumber === 'number' ? { turnNumber: Math.max(0, Math.round(evt.turnNumber)) } : {}),
      ...(evt.category === 'move' || evt.category === 'hazard' || evt.category === 'rescue' || evt.category === 'team'
        ? { category: evt.category }
        : {}),
      ...(typeof evt.apCost === 'number' ? { apCost: Math.max(0, Math.round(evt.apCost)) } : {}),
      ...(typeof evt.actorName === 'string' && evt.actorName.trim()
        ? { actorName: sanitizeText(evt.actorName, MAX_NAME_LENGTH) }
        : {}),
    }),
  )

  const chatMessages: ChatMessage[] = (room.chatMessages ?? []).slice(-MAX_SAVED_CHAT_MESSAGES).map((msg) =>
    stripUndefinedDeep({
      id: sanitizeText(msg.id, 64) || 'msg',
      playerId: sanitizeText(msg.playerId, 64) || 'p',
      senderName: sanitizeText(msg.senderName, MAX_NAME_LENGTH) || 'Firefighter',
      avatar: sanitizeAvatar(msg.avatar),
      text: sanitizeText(msg.text, MAX_CHAT_LENGTH) || ' ',
      timestamp: typeof msg.timestamp === 'number' ? Math.round(msg.timestamp) : Date.now(),
    }),
  )

  const rawEffects = room.lastTurnEffects ?? { smoke: [], ignited: [], flashover: [], explosion: null }
  const lastTurnEffects: TurnEffects = {
    smoke: Array.isArray(rawEffects.smoke) ? rawEffects.smoke.slice(0, 60) : [],
    ignited: Array.isArray(rawEffects.ignited) ? rawEffects.ignited.slice(0, 60) : [],
    flashover: Array.isArray(rawEffects.flashover) ? rawEffects.flashover.slice(0, 60) : [],
    explosion: typeof rawEffects.explosion === 'number' ? rawEffects.explosion : null,
    flareUps: Array.isArray(rawEffects.flareUps) ? rawEffects.flareUps.slice(0, 40) : [],
    hazmatBlasts: Array.isArray(rawEffects.hazmatBlasts) ? rawEffects.hazmatBlasts.slice(0, 40) : [],
  }

  return {
    id: sanitizeSessionSourceRoomId(room.id),
    name: sanitizeText(room.name, MAX_ROOM_NAME_LENGTH) || 'Rescue Session',
    mode: room.mode === 'multiplayer' ? 'multiplayer' : 'solo',
    mapId: sanitizeMapId(room.mapId),
    ruleset: sanitizeRuleset(room.ruleset),
    difficulty: sanitizeDifficulty(room.difficulty),
    phase: room.phase === 'waiting' || room.phase === 'finished' ? room.phase : 'playing',
    revision: Math.max(0, Math.min(1_000_000, Math.round(room.revision ?? 0))),
    players,
    boundaries,
    hazards,
    hotSpots: Array.isArray(room.hotSpots) ? room.hotSpots.slice(0, 60) : [],
    hotSpotCap: Math.max(0, Math.min(60, Math.round(room.hotSpotCap ?? 0))),
    hotSpotReserve: Math.max(0, Math.min(60, Math.round(room.hotSpotReserve ?? 0))),
    hazmatCells: Array.isArray(room.hazmatCells) ? room.hazmatCells.slice(0, 30) : [],
    vehicles: sanitizeVehicles(room.vehicles),
    pendingDeckGun: room.pendingDeckGun ? stripUndefinedDeep(room.pendingDeckGun) : null,
    victims,
    currentPlayerIndex:
      players.length > 0
        ? Math.max(0, Math.min(Math.min(5, players.length - 1), Math.round(room.currentPlayerIndex ?? 0)))
        : 0,
    turnNumber: Math.max(1, Math.min(9999, Math.round(room.turnNumber ?? 1))),
    turnActionTaken: Boolean(room.turnActionTaken),
    startedOnEngineBay: Boolean(room.startedOnEngineBay),
    commandApSpentOnCafs: Math.max(0, Math.min(20, Math.round(room.commandApSpentOnCafs ?? 0))),
    outcome: room.outcome === 'won' || room.outcome === 'lost' ? room.outcome : null,
    outcomeReason:
      typeof room.outcomeReason === 'string' && room.outcomeReason.trim()
        ? sanitizeText(room.outcomeReason, 240)
        : null,
    eventLog,
    chatMessages,
    lastExplosionCell: typeof room.lastExplosionCell === 'number' ? room.lastExplosionCell : null,
    lastTurnEffects,
    scenarios: sanitizeScenarios(room.scenarios).slice(0, 12),
    destroyedElevators: Array.isArray(room.destroyedElevators) ? room.destroyedElevators.slice(0, 12) : [],
    ladders: Array.isArray(room.ladders) ? room.ladders.slice(0, 4) : [],
    hazmatsRetrieved: Math.max(0, Math.min(30, Math.round(room.hazmatsRetrieved ?? 0))),
    clearedHotSpots: Math.max(0, Math.min(60, Math.round(room.clearedHotSpots ?? 0))),
    updatedAt: typeof room.updatedAt === 'number' ? Math.round(room.updatedAt) : Date.now(),
  }
}

export function hydrateRoomFromSnapshot(compact: CompactRoomState | RoomState): RoomState {
  const hazards: Record<number, HazardKind> = {}
  for (const [key, val] of Object.entries(compact.hazards ?? {})) {
    const cell = Number(key)
    if (Number.isInteger(cell) && (val === 'smoke' || val === 'fire')) {
      hazards[cell] = val
    }
  }

  return {
    ...(compact as RoomState),
    hazards,
    undoStack: [],
    setupSteps: null,
    hotSpots: Array.isArray(compact.hotSpots) ? compact.hotSpots.slice() : [],
    hazmatCells: Array.isArray(compact.hazmatCells) ? compact.hazmatCells.slice() : [],
    scenarios: Array.isArray(compact.scenarios) ? compact.scenarios.slice() : [],
    destroyedElevators: Array.isArray(compact.destroyedElevators) ? compact.destroyedElevators.slice() : [],
    ladders: Array.isArray(compact.ladders) ? compact.ladders.slice() : [],
    eventLog: Array.isArray(compact.eventLog) ? compact.eventLog.slice() : [],
    chatMessages: Array.isArray(compact.chatMessages) ? compact.chatMessages.slice() : [],
  }
}

export function buildSessionSummaryPayload(
  room: RoomState,
  ownerId: string,
  title?: string,
): Omit<GameSessionSummary, 'id' | 'createdAtMs' | 'updatedAtMs'> {
  return {
    ownerId,
    title: sanitizeSessionTitle(title, buildDefaultSessionTitle(room)),
    mode: room.mode === 'multiplayer' ? 'multiplayer' : 'solo',
    mapId: sanitizeMapId(room.mapId),
    ruleset: sanitizeRuleset(room.ruleset),
    difficulty: sanitizeDifficulty(room.difficulty),
    phase: room.phase === 'waiting' || room.phase === 'finished' ? room.phase : 'playing',
    outcome: room.outcome === 'won' || room.outcome === 'lost' ? room.outcome : null,
    turnNumber: Math.max(1, Math.min(9999, Math.round(room.turnNumber ?? 1))),
    playerCount: Math.max(0, Math.min(6, room.players.length)),
    rescuedCount: Math.max(0, Math.min(50, countRescued(room))),
    lostCount: Math.max(0, Math.min(50, countLost(room))),
    damageCount: Math.max(0, Math.min(999, countWallDamage(room))),
    sourceRoomId: sanitizeSessionSourceRoomId(room.id),
    revision: Math.max(0, Math.min(1_000_000, Math.round(room.revision ?? 0))),
  }
}

export function sanitizeRestoredMultiplayerRoom(roomId: string, raw: unknown): RoomState | null {
  if (!isValidRoomId(roomId) || !raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>
  if (obj.mode !== 'multiplayer') return null
  if (!Array.isArray(obj.players) || obj.players.length > 6) return null
  if (!obj.boundaries || typeof obj.boundaries !== 'object') return null
  if (!obj.hazards || typeof obj.hazards !== 'object') return null
  if (!Array.isArray(obj.victims) || obj.victims.length > 40) return null

  const boundaries: Record<string, Boundary> = {}
  const boundaryEntries = Object.entries(obj.boundaries as Record<string, unknown>)
  if (boundaryEntries.length > 200) return null
  for (const [key, val] of boundaryEntries) {
    if (!isValidBoundaryKey(key) || !val || typeof val !== 'object') continue
    const b = val as Record<string, unknown>
    if (!isValidCell(b.a) || !isValidCell(b.b)) continue
    if (b.kind !== 'wall' && b.kind !== 'door') continue
    const status: BoundaryStatus = b.status === 1 || b.status === 2 ? b.status : 0
    boundaries[key] = {
      key,
      a: b.a,
      b: b.b,
      kind: b.kind,
      status,
      ...(b.wallType === 'standard' || b.wallType === 'light' || b.wallType === 'reinforced' || b.wallType === 'shared'
        ? { wallType: b.wallType }
        : {}),
      ...(typeof b.isElevatorDoor === 'boolean' ? { isElevatorDoor: b.isElevatorDoor } : {}),
      ...(typeof b.isWindow === 'boolean' ? { isWindow: b.isWindow } : {}),
    }
  }

  const hazards: Record<number, HazardKind> = {}
  for (const [key, val] of Object.entries(obj.hazards as Record<string, unknown>)) {
    const cell = Number(key)
    if (isValidCell(cell) && (val === 'smoke' || val === 'fire')) {
      hazards[cell] = val
    }
  }

  const players: Player[] = []
  for (const entry of obj.players) {
    if (!entry || typeof entry !== 'object') return null
    const p = entry as Record<string, unknown>
    const id = typeof p.id === 'string' && /^[a-zA-Z0-9_-]{1,32}$/.test(p.id) ? p.id : null
    if (!id) return null
    players.push({
      id,
      name: sanitizeText(p.name, MAX_NAME_LENGTH) || 'Firefighter',
      avatar: sanitizeAvatar(p.avatar),
      ...(isValidRole(p.role) ? { role: p.role } : {}),
      location: typeof p.location === 'number' && (p.location === -1 || isValidCell(p.location)) ? p.location : -1,
      ap: typeof p.ap === 'number' && Number.isInteger(p.ap) ? Math.max(0, Math.min(20, p.ap)) : 4,
      bonusMoveAp: typeof p.bonusMoveAp === 'number' ? Math.max(0, Math.min(10, Math.round(p.bonusMoveAp))) : 0,
      bonusExtinguishAp: typeof p.bonusExtinguishAp === 'number' ? Math.max(0, Math.min(10, Math.round(p.bonusExtinguishAp))) : 0,
      bonusCommandAp: typeof p.bonusCommandAp === 'number' ? Math.max(0, Math.min(10, Math.round(p.bonusCommandAp))) : 0,
      carriedVictimId: typeof p.carriedVictimId === 'number' && Number.isInteger(p.carriedVictimId) ? p.carriedVictimId : null,
      ledVictimId: typeof p.ledVictimId === 'number' && Number.isInteger(p.ledVictimId) ? p.ledVictimId : null,
      carriedHazmat: Boolean(p.carriedHazmat),
      carryingLadder: Boolean(p.carryingLadder),
      inLobby: Boolean(p.inLobby),
      knockedDown: Boolean(p.knockedDown),
      knockedDownTreated: Boolean(p.knockedDownTreated),
      connected: false,
    })
  }

  const victims: Victim[] = []
  for (const entry of obj.victims) {
    if (!entry || typeof entry !== 'object') return null
    const v = entry as Record<string, unknown>
    if (typeof v.id !== 'number' || !Number.isInteger(v.id)) return null
    const status = v.status
    if (
      status !== 'hidden' &&
      status !== 'unrevealed' &&
      status !== 'revealed' &&
      status !== 'saved' &&
      status !== 'lost' &&
      status !== 'falseAlarm'
    ) {
      return null
    }
    victims.push({
      id: v.id,
      kind: typeof v.kind === 'string' ? (v.kind as Victim['kind']) : 'man1',
      status,
      location: typeof v.location === 'number' && isValidCell(v.location) ? v.location : null,
      carriedBy: typeof v.carriedBy === 'string' ? sanitizeText(v.carriedBy, 32) || null : null,
      ledBy: typeof v.ledBy === 'string' ? sanitizeText(v.ledBy, 32) || null : null,
      treated: Boolean(v.treated),
    })
  }

  const phase: GamePhase =
    obj.phase === 'waiting' || obj.phase === 'finished' ? obj.phase : 'playing'
  const outcome: GameOutcome =
    obj.outcome === 'won' || obj.outcome === 'lost' ? obj.outcome : null

  return hydrateRoomFromSnapshot({
    id: roomId,
    name: sanitizeText(obj.name, MAX_ROOM_NAME_LENGTH) || `Room ${roomId}`,
    mode: 'multiplayer',
    mapId: sanitizeMapId(obj.mapId),
    ruleset: sanitizeRuleset(obj.ruleset),
    difficulty: sanitizeDifficulty(obj.difficulty),
    phase,
    revision: typeof obj.revision === 'number' && Number.isFinite(obj.revision) ? Math.max(0, Math.round(obj.revision)) : 1,
    players,
    boundaries,
    hazards: hazards as Record<string, HazardKind>,
    hotSpots: Array.isArray(obj.hotSpots) ? obj.hotSpots.filter(isValidCell).slice(0, 60) : [],
    hotSpotCap: typeof obj.hotSpotCap === 'number' ? Math.max(0, Math.min(60, Math.round(obj.hotSpotCap))) : 0,
    hotSpotReserve: typeof obj.hotSpotReserve === 'number' ? Math.max(0, Math.min(60, Math.round(obj.hotSpotReserve))) : 0,
    hazmatCells: Array.isArray(obj.hazmatCells) ? obj.hazmatCells.filter(isValidCell).slice(0, 30) : [],
    vehicles: sanitizeVehicles(obj.vehicles),
    pendingDeckGun: null,
    victims,
    currentPlayerIndex:
      players.length > 0 && typeof obj.currentPlayerIndex === 'number'
        ? Math.max(0, Math.min(players.length - 1, Math.round(obj.currentPlayerIndex)))
        : 0,
    turnNumber: typeof obj.turnNumber === 'number' ? Math.max(1, Math.min(9999, Math.round(obj.turnNumber))) : 1,
    turnActionTaken: Boolean(obj.turnActionTaken),
    startedOnEngineBay: Boolean(obj.startedOnEngineBay),
    commandApSpentOnCafs: typeof obj.commandApSpentOnCafs === 'number' ? Math.max(0, Math.min(20, Math.round(obj.commandApSpentOnCafs))) : 0,
    outcome,
    outcomeReason: typeof obj.outcomeReason === 'string' ? sanitizeText(obj.outcomeReason, 240) : null,
    eventLog: Array.isArray(obj.eventLog)
      ? obj.eventLog
          .slice(-MAX_SAVED_EVENT_LOG)
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((evt, idx) => ({
            id: sanitizeText(evt.id, 64) || `evt-${idx}`,
            text: sanitizeText(evt.text, 240) || 'Action recorded.',
            severity: (
              evt.severity === 'success' || evt.severity === 'warning' || evt.severity === 'danger'
                ? evt.severity
                : 'info'
            ) as EventEntry['severity'],
            timestamp: typeof evt.timestamp === 'number' && Number.isFinite(evt.timestamp)
              ? Math.round(evt.timestamp)
              : Date.now(),
            ...(typeof evt.turnNumber === 'number' && Number.isFinite(evt.turnNumber)
              ? { turnNumber: Math.max(0, Math.min(9999, Math.round(evt.turnNumber))) }
              : {}),
            ...(evt.category === 'move' || evt.category === 'hazard' || evt.category === 'rescue' || evt.category === 'team'
              ? { category: evt.category }
              : {}),
            ...(typeof evt.apCost === 'number' && Number.isFinite(evt.apCost)
              ? { apCost: Math.max(0, Math.min(20, Math.round(evt.apCost))) }
              : {}),
            ...(typeof evt.actorName === 'string' && evt.actorName.trim()
              ? { actorName: sanitizeText(evt.actorName, MAX_NAME_LENGTH) }
              : {}),
          }))
      : [],
    chatMessages: Array.isArray(obj.chatMessages)
      ? obj.chatMessages
          .slice(-MAX_SAVED_CHAT_MESSAGES)
          .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
          .map((msg, idx) => ({
            id: sanitizeText(msg.id, 64) || `msg-${idx}`,
            playerId: sanitizeText(msg.playerId, 64) || 'p',
            senderName: sanitizeText(msg.senderName, MAX_NAME_LENGTH) || 'Firefighter',
            avatar: sanitizeAvatar(msg.avatar),
            text: sanitizeText(msg.text, MAX_CHAT_LENGTH) || ' ',
            timestamp: typeof msg.timestamp === 'number' && Number.isFinite(msg.timestamp)
              ? Math.round(msg.timestamp)
              : Date.now(),
          }))
      : [],
    lastExplosionCell: typeof obj.lastExplosionCell === 'number' && isValidCell(obj.lastExplosionCell) ? obj.lastExplosionCell : null,
    lastTurnEffects:
      obj.lastTurnEffects && typeof obj.lastTurnEffects === 'object'
        ? {
            smoke: Array.isArray((obj.lastTurnEffects as TurnEffects).smoke)
              ? (obj.lastTurnEffects as TurnEffects).smoke.filter(isValidCell)
              : [],
            ignited: Array.isArray((obj.lastTurnEffects as TurnEffects).ignited)
              ? (obj.lastTurnEffects as TurnEffects).ignited.filter(isValidCell)
              : [],
            flashover: Array.isArray((obj.lastTurnEffects as TurnEffects).flashover)
              ? (obj.lastTurnEffects as TurnEffects).flashover.filter(isValidCell)
              : [],
            explosion:
              typeof (obj.lastTurnEffects as TurnEffects).explosion === 'number' &&
              isValidCell((obj.lastTurnEffects as TurnEffects).explosion)
                ? (obj.lastTurnEffects as TurnEffects).explosion
                : null,
          }
        : { smoke: [], ignited: [], flashover: [], explosion: null },
    scenarios: sanitizeScenarios(obj.scenarios),
    destroyedElevators: Array.isArray(obj.destroyedElevators) ? obj.destroyedElevators.filter(isValidCell).slice(0, 12) : [],
    ladders: Array.isArray(obj.ladders) ? obj.ladders.filter(isValidCell).slice(0, 4) : [],
    hazmatsRetrieved: typeof obj.hazmatsRetrieved === 'number' ? Math.max(0, Math.min(30, Math.round(obj.hazmatsRetrieved))) : 0,
    clearedHotSpots: typeof obj.clearedHotSpots === 'number' ? Math.max(0, Math.min(60, Math.round(obj.clearedHotSpots))) : 0,
    updatedAt: Date.now(),
  })
}
