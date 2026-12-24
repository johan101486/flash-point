import {
  ALLOWED_AMBULANCE_SPOTS,
  ALLOWED_ENGINE_SPOTS,
  ALLOWED_ROLES,
  AVATAR_OPTIONS,
  BOARD_SIZE,
  SCENARIO_OPTIONS,
} from './constants'
import type {
  AmbulanceSpotId,
  Difficulty,
  FireEngineSpotId,
  MapId,
  ScenarioId,
  SpecialistRoleId,
  VehicleState,
} from './types'

export const MAX_NAME_LENGTH = 28
export const MAX_ROOM_NAME_LENGTH = 48
export const MAX_CHAT_LENGTH = 240

const ALLOWED_MAPS = new Set<MapId>(['classic', 'beach', 'brownstone', 'highrise'])
const ALLOWED_RULESETS = new Set(['family', 'experienced'])
const ALLOWED_DIFFICULTIES = new Set<Difficulty>(['recruit', 'veteran', 'heroic'])
const ALLOWED_SCENARIOS = new Set<ScenarioId>(SCENARIO_OPTIONS.map((s) => s.id))
const ALLOWED_AVATARS = new Set<string>(AVATAR_OPTIONS.map((a) => a.src))

export function sanitizeText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return ''
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength)
}

export function sanitizeAvatar(value: unknown): string {
  if (typeof value === 'string' && ALLOWED_AVATARS.has(value)) return value
  return AVATAR_OPTIONS[0].src
}

export function sanitizeMapId(value: unknown): MapId {
  if (typeof value === 'string' && ALLOWED_MAPS.has(value as MapId)) return value as MapId
  return 'classic'
}

export function sanitizeRuleset(value: unknown): 'family' | 'experienced' {
  if (typeof value === 'string' && ALLOWED_RULESETS.has(value)) {
    return value as 'family' | 'experienced'
  }
  return 'experienced'
}

export function sanitizeDifficulty(value: unknown): Difficulty {
  if (typeof value === 'string' && ALLOWED_DIFFICULTIES.has(value as Difficulty)) {
    return value as Difficulty
  }
  return 'recruit'
}

export function sanitizeScenarios(value: unknown): ScenarioId[] {
  if (!Array.isArray(value)) return []
  const seen = new Set<ScenarioId>()
  for (const item of value) {
    if (typeof item === 'string' && ALLOWED_SCENARIOS.has(item as ScenarioId)) {
      seen.add(item as ScenarioId)
    }
  }
  return Array.from(seen)
}

export function sanitizeVehicles(value: unknown): VehicleState {
  if (!value || typeof value !== 'object') {
    return { engineSpot: null, ambulanceSpot: null }
  }
  const obj = value as Record<string, unknown>
  const engineSpot =
    typeof obj.engineSpot === 'string' && ALLOWED_ENGINE_SPOTS.has(obj.engineSpot)
      ? (obj.engineSpot as FireEngineSpotId)
      : null
  const ambulanceSpot =
    typeof obj.ambulanceSpot === 'string' && ALLOWED_AMBULANCE_SPOTS.has(obj.ambulanceSpot)
      ? (obj.ambulanceSpot as AmbulanceSpotId)
      : null
  return { engineSpot, ambulanceSpot }
}

export function isValidCell(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < BOARD_SIZE
}

export function isValidBoundaryKey(key: unknown): key is string {
  if (typeof key !== 'string') return false
  const match = /^(\d{1,2})-(\d{1,2})$/.exec(key)
  if (!match) return false
  const a = Number(match[1])
  const b = Number(match[2])
  return isValidCell(a) && isValidCell(b) && a < b
}

export function isValidRole(value: unknown): value is SpecialistRoleId {
  return typeof value === 'string' && ALLOWED_ROLES.has(value)
}

export function isValidRoomId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{3,40}$/.test(value)
}
