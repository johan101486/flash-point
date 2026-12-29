import {
  ALLOWED_AMBULANCE_SPOTS,
  ALLOWED_AVATAR_SRCS,
  ALLOWED_DIFFICULTIES,
  ALLOWED_ENGINE_SPOTS,
  ALLOWED_MAP_IDS,
  ALLOWED_ROLES,
  ALLOWED_RULESETS,
  ALLOWED_SCENARIO_IDS,
  BOARD_SIZE,
  TWO_STORY_SIZE,
  DEFAULT_AVATAR,
  DEFAULT_DIFFICULTY,
  DEFAULT_MAP_ID,
  DEFAULT_RULESET,
} from './constants'
import type {
  AmbulanceSpotId,
  ClientMessage,
  Difficulty,
  FireEngineSpotId,
  GameAction,
  MapId,
  Ruleset,
  ScenarioId,
  SpecialistRoleId,
  VehicleRiderChoice,
  VehicleState,
} from './types'

export const MAX_NAME_LENGTH = 28
export const MAX_ROOM_NAME_LENGTH = 36
export const MAX_CHAT_LENGTH = 280
const ROOM_ID_PATTERN = /^[a-zA-Z0-9_-]{1,32}$/
const SEAT_TOKEN_PATTERN = /^[a-zA-Z0-9_-]{16,64}$/
const BOUNDARY_KEY_PATTERN = /^\d{1,2},\d{1,2}$/

export function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen)
}

export function sanitizeAvatar(value: unknown): string {
  if (typeof value === 'string' && ALLOWED_AVATAR_SRCS.has(value)) {
    return value
  }
  return DEFAULT_AVATAR
}

export function sanitizeMapId(value: unknown): MapId {
  if (typeof value === 'string' && ALLOWED_MAP_IDS.has(value)) {
    return value as MapId
  }
  return DEFAULT_MAP_ID
}

export function sanitizeRuleset(value: unknown): Ruleset {
  if (typeof value === 'string' && ALLOWED_RULESETS.has(value)) {
    return value as Ruleset
  }
  return DEFAULT_RULESET
}

export function sanitizeDifficulty(value: unknown): Difficulty {
  if (typeof value === 'string' && ALLOWED_DIFFICULTIES.has(value)) {
    return value as Difficulty
  }
  return DEFAULT_DIFFICULTY
}

export function sanitizeScenarios(value: unknown): ScenarioId[] {
  if (!Array.isArray(value)) return []
  const unique = new Set<ScenarioId>()
  for (const item of value) {
    if (typeof item === 'string' && ALLOWED_SCENARIO_IDS.has(item)) {
      unique.add(item as ScenarioId)
    }
    if (unique.size >= ALLOWED_SCENARIO_IDS.size) break
  }
  return Array.from(unique)
}

export function isValidCell(value: unknown): value is number {
  const max = Math.max(BOARD_SIZE, TWO_STORY_SIZE)
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < max
}

export function isValidRoomId(value: unknown): value is string {
  return typeof value === 'string' && ROOM_ID_PATTERN.test(value)
}

export function isValidBoundaryKey(value: unknown): value is string {
  return typeof value === 'string' && BOUNDARY_KEY_PATTERN.test(value)
}

export function isValidEngineSpot(value: unknown): value is FireEngineSpotId {
  return typeof value === 'string' && ALLOWED_ENGINE_SPOTS.has(value)
}

export function isValidAmbulanceSpot(value: unknown): value is AmbulanceSpotId {
  return typeof value === 'string' && ALLOWED_AMBULANCE_SPOTS.has(value)
}

export function sanitizeVehicles(value: unknown): VehicleState {
  if (!value || typeof value !== 'object') {
    return { engineSpot: null, ambulanceSpot: null }
  }
  const obj = value as Record<string, unknown>
  return {
    engineSpot: isValidEngineSpot(obj.engineSpot) ? obj.engineSpot : null,
    ambulanceSpot: isValidAmbulanceSpot(obj.ambulanceSpot) ? obj.ambulanceSpot : null,
  }
}

export function isValidRole(value: unknown): value is SpecialistRoleId {
  return typeof value === 'string' && ALLOWED_ROLES.has(value)
}

export function parseGameAction(raw: unknown): GameAction | null {
  if (!raw || typeof raw !== 'object') return null
  const obj = raw as Record<string, unknown>

  switch (obj.type) {
    case 'PLACE_PLAYER':
      if (!isValidCell(obj.location)) return null
      return { type: 'PLACE_PLAYER', location: obj.location }

    case 'MOVE_PLAYER':
      if (!isValidCell(obj.location)) return null
      return { type: 'MOVE_PLAYER', location: obj.location }

    case 'TOGGLE_DOOR':
      if (!isValidBoundaryKey(obj.key)) return null
      return { type: 'TOGGLE_DOOR', key: obj.key }

    case 'DAMAGE_WALL':
      if (!isValidBoundaryKey(obj.key)) return null
      return { type: 'DAMAGE_WALL', key: obj.key }

    case 'EXTINGUISH':
      if (!isValidCell(obj.location)) return null
      if (obj.full !== undefined && typeof obj.full !== 'boolean') return null
      return { type: 'EXTINGUISH', location: obj.location, full: Boolean(obj.full) }

    case 'TOGGLE_CARRY_VICTIM':
      if (typeof obj.victimId !== 'number' || !Number.isInteger(obj.victimId) || obj.victimId < 0 || obj.victimId > 100) {
        return null
      }
      return { type: 'TOGGLE_CARRY_VICTIM', victimId: obj.victimId }

    case 'TOGGLE_LEAD_VICTIM':
      if (typeof obj.victimId !== 'number' || !Number.isInteger(obj.victimId) || obj.victimId < 0 || obj.victimId > 100) {
        return null
      }
      return { type: 'TOGGLE_LEAD_VICTIM', victimId: obj.victimId }

    case 'TREAT_VICTIM':
      if (typeof obj.victimId !== 'number' || !Number.isInteger(obj.victimId) || obj.victimId < 0 || obj.victimId > 100) {
        return null
      }
      return { type: 'TREAT_VICTIM', victimId: obj.victimId }

    case 'THERMAL_SCAN':
      if (!isValidCell(obj.location)) return null
      return { type: 'THERMAL_SCAN', location: obj.location }

    case 'DEFUSE_HAZMAT':
      if (!isValidCell(obj.location)) return null
      return { type: 'DEFUSE_HAZMAT', location: obj.location }

    case 'TOGGLE_CARRY_HAZMAT':
      return { type: 'TOGGLE_CARRY_HAZMAT' }

    case 'SWAP_ROLE':
      if (!isValidRole(obj.role)) return null
      return { type: 'SWAP_ROLE', role: obj.role }

    case 'PLACE_VEHICLE':
      if (obj.vehicle === 'engine' && isValidEngineSpot(obj.spot)) {
        return { type: 'PLACE_VEHICLE', vehicle: 'engine', spot: obj.spot }
      }
      if (obj.vehicle === 'ambulance' && isValidAmbulanceSpot(obj.spot)) {
        return { type: 'PLACE_VEHICLE', vehicle: 'ambulance', spot: obj.spot }
      }
      return null

    case 'DRIVE_VEHICLE': {
      let riders: VehicleRiderChoice[] | undefined
      if (obj.riders !== undefined) {
        if (!Array.isArray(obj.riders) || obj.riders.length > 6) return null
        riders = []
        for (const entry of obj.riders) {
          if (!entry || typeof entry !== 'object') return null
          const r = entry as Record<string, unknown>
          if (typeof r.playerId !== 'string' || !ROOM_ID_PATTERN.test(r.playerId)) return null
          if (r.slot !== 0 && r.slot !== 1) return null
          riders.push({ playerId: r.playerId, slot: r.slot })
        }
      }
      if (obj.vehicle === 'engine' && isValidEngineSpot(obj.spot)) {
        return riders !== undefined
          ? { type: 'DRIVE_VEHICLE', vehicle: 'engine', spot: obj.spot, riders }
          : { type: 'DRIVE_VEHICLE', vehicle: 'engine', spot: obj.spot }
      }
      if (obj.vehicle === 'ambulance' && isValidAmbulanceSpot(obj.spot)) {
        return riders !== undefined
          ? { type: 'DRIVE_VEHICLE', vehicle: 'ambulance', spot: obj.spot, riders }
          : { type: 'DRIVE_VEHICLE', vehicle: 'ambulance', spot: obj.spot }
      }
      return null
    }

    case 'ROLL_DECK_GUN':
      return { type: 'ROLL_DECK_GUN' }

    case 'REROLL_DECK_GUN':
      if (obj.die !== 'red' && obj.die !== 'black' && obj.die !== 'both') return null
      return { type: 'REROLL_DECK_GUN', die: obj.die }

    case 'CONFIRM_DECK_GUN':
      return { type: 'CONFIRM_DECK_GUN' }

    case 'COMMAND_MOVE':
      if (typeof obj.targetPlayerId !== 'string' || !ROOM_ID_PATTERN.test(obj.targetPlayerId)) return null
      if (!isValidCell(obj.location)) return null
      return { type: 'COMMAND_MOVE', targetPlayerId: obj.targetPlayerId, location: obj.location }

    case 'COMMAND_DOOR':
      if (typeof obj.targetPlayerId !== 'string' || !ROOM_ID_PATTERN.test(obj.targetPlayerId)) return null
      if (!isValidBoundaryKey(obj.key)) return null
      return { type: 'COMMAND_DOOR', targetPlayerId: obj.targetPlayerId, key: obj.key }

    case 'CLEAR_HOT_SPOT':
      return { type: 'CLEAR_HOT_SPOT' }

    case 'REPAIR_WALL':
      if (!isValidBoundaryKey(obj.key)) return null
      return { type: 'REPAIR_WALL', key: obj.key }

    case 'LOBBY_TRANSIT':
      if (!isValidCell(obj.location)) return null
      return { type: 'LOBBY_TRANSIT', location: obj.location }

    case 'LADDER_MOVE':
      if (!isValidCell(obj.location)) return null
      return { type: 'LADDER_MOVE', location: obj.location }

    case 'PICKUP_LADDER':
      return { type: 'PICKUP_LADDER' }

    case 'ERECT_LADDER':
      return { type: 'ERECT_LADDER' }

    case 'COLLAPSE_LADDER':
      return { type: 'COLLAPSE_LADDER' }

    case 'TREAT_PLAYER':
      if (typeof obj.targetPlayerId !== 'string' || !ROOM_ID_PATTERN.test(obj.targetPlayerId)) return null
      return { type: 'TREAT_PLAYER', targetPlayerId: obj.targetPlayerId }

    case 'UNDO_ACTION':
      return { type: 'UNDO_ACTION' }

    case 'END_TURN': {
      if (obj.expectedTurnNumber !== undefined) {
        if (
          typeof obj.expectedTurnNumber !== 'number' ||
          !Number.isInteger(obj.expectedTurnNumber) ||
          obj.expectedTurnNumber < 1 ||
          obj.expectedTurnNumber > 9999
        ) {
          return null
        }
        return { type: 'END_TURN', expectedTurnNumber: obj.expectedTurnNumber }
      }
      return { type: 'END_TURN' }
    }

    default:
      return null
  }
}

export function parseClientMessage(rawText: string): ClientMessage | null {
  if (rawText.length > 4096) return null
  let data: unknown
  try {
    data = JSON.parse(rawText)
  } catch {
    return null
  }
  if (!data || typeof data !== 'object') return null
  const msg = data as Record<string, unknown>

  switch (msg.type) {
    case 'lobby:subscribe':
    case 'room:leave':
    case 'room:start':
    case 'room:reset':
    case 'ping':
      return { type: msg.type }

    case 'lobby:create': {
      const name = sanitizeText(msg.name, MAX_ROOM_NAME_LENGTH) || 'Rescue Squad'
      const playerName = sanitizeText(msg.playerName, MAX_NAME_LENGTH) || 'Firefighter'
      const ruleset = sanitizeRuleset(msg.ruleset)
      return {
        type: 'lobby:create',
        name,
        playerName,
        avatar: sanitizeAvatar(msg.avatar),
        mapId: sanitizeMapId(msg.mapId),
        ruleset,
        difficulty: sanitizeDifficulty(msg.difficulty),
        scenarios: ruleset === 'experienced' ? sanitizeScenarios(msg.scenarios) : [],
      }
    }

    case 'room:join': {
      if (!isValidRoomId(msg.roomId)) return null
      const playerName = sanitizeText(msg.playerName, MAX_NAME_LENGTH) || 'Firefighter'
      const playerId = typeof msg.playerId === 'string' && ROOM_ID_PATTERN.test(msg.playerId)
        ? msg.playerId
        : undefined
      const seatToken = typeof msg.seatToken === 'string' && SEAT_TOKEN_PATTERN.test(msg.seatToken)
        ? msg.seatToken
        : undefined
      return {
        type: 'room:join',
        roomId: msg.roomId,
        playerId,
        ...(seatToken ? { seatToken } : {}),
        playerName,
        avatar: sanitizeAvatar(msg.avatar),
      }
    }

    case 'room:updateProfile': {
      const playerName = sanitizeText(msg.playerName, MAX_NAME_LENGTH) || 'Firefighter'
      return { type: 'room:updateProfile', playerName, avatar: sanitizeAvatar(msg.avatar) }
    }

    case 'room:setMap': {
      if (typeof msg.mapId !== 'string' || !ALLOWED_MAP_IDS.has(msg.mapId)) return null
      return { type: 'room:setMap', mapId: msg.mapId as MapId }
    }

    case 'room:setRuleset': {
      if (typeof msg.ruleset !== 'string' || !ALLOWED_RULESETS.has(msg.ruleset)) return null
      if (typeof msg.difficulty !== 'string' || !ALLOWED_DIFFICULTIES.has(msg.difficulty)) return null
      return {
        type: 'room:setRuleset',
        ruleset: msg.ruleset as Ruleset,
        difficulty: msg.difficulty as Difficulty,
      }
    }

    case 'room:setScenarios': {
      return {
        type: 'room:setScenarios',
        scenarios: sanitizeScenarios(msg.scenarios),
      }
    }

    case 'game:action': {
      const action = parseGameAction(msg.action)
      if (!action) return null
      return { type: 'game:action', action }
    }

    case 'chat:send': {
      const text = sanitizeText(msg.text, MAX_CHAT_LENGTH)
      if (!text) return null
      return { type: 'chat:send', text }
    }

    default:
      return null
  }
}
