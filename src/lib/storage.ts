import {
  DEFAULT_AVATAR,
  DEFAULT_DIFFICULTY,
  DEFAULT_RULESET,
  getRoleFromAvatar,
} from '@/shared/constants'
import type { RoomState } from '@/shared/types'
import {
  sanitizeAvatar,
  sanitizeDifficulty,
  sanitizeMapId,
  sanitizeRuleset,
  sanitizeText,
  sanitizeVehicles,
  MAX_NAME_LENGTH,
} from '@/shared/validation'

const PROFILE_KEY = 'hotspot.profile.v2'
const SOLO_KEY = 'hotspot.solo.v2'
const MUTE_KEY = 'hotspot.muted.v2'

export interface SavedProfile {
  displayName: string
  avatar: string
}

export function loadProfile(): SavedProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY)
    if (!raw) return { displayName: 'Firefighter', avatar: DEFAULT_AVATAR }
    const parsed = JSON.parse(raw) as Partial<SavedProfile>
    return {
      displayName: sanitizeText(parsed.displayName, MAX_NAME_LENGTH) || 'Firefighter',
      avatar: sanitizeAvatar(parsed.avatar),
    }
  } catch {
    return { displayName: 'Firefighter', avatar: DEFAULT_AVATAR }
  }
}

export function saveProfile(profile: SavedProfile): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile))
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function loadMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === 'true'
  } catch {
    return false
  }
}

export function saveMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, String(muted))
  } catch {
    // Ignore storage errors
  }
}

const LEGACY_STEP_PLAYBACK_KEY = 'hotspot.stepPlayback.v1'
const STEP_PLAYBACK_KEY = 'hotspot.stepPlayback.v2'

export type PlaybackSpeed = 0.5 | 1 | 2

export interface StepPlaybackPrefs {
  autoPlay: boolean
  speed: PlaybackSpeed
  diceAutoDismiss: boolean
}

export function loadStepPlaybackPrefs(): StepPlaybackPrefs {
  try {
    if (localStorage.getItem(LEGACY_STEP_PLAYBACK_KEY) !== null) {
      localStorage.removeItem(LEGACY_STEP_PLAYBACK_KEY)
    }
    const raw = localStorage.getItem(STEP_PLAYBACK_KEY)
    if (!raw) return { autoPlay: false, speed: 1, diceAutoDismiss: false }
    const parsed = JSON.parse(raw) as Partial<StepPlaybackPrefs>
    const speed: PlaybackSpeed = parsed.speed === 0.5 || parsed.speed === 2 ? parsed.speed : 1
    return {
      autoPlay: parsed.autoPlay === true,
      speed,
      diceAutoDismiss: parsed.diceAutoDismiss === true,
    }
  } catch {
    return { autoPlay: false, speed: 1, diceAutoDismiss: false }
  }
}

export function saveStepPlaybackPrefs(prefs: StepPlaybackPrefs): void {
  try {
    localStorage.setItem(STEP_PLAYBACK_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore storage errors
  }
}

export function loadSoloRoom(): RoomState | null {
  try {
    const raw = localStorage.getItem(SOLO_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<RoomState>
    if (!parsed || parsed.mode !== 'solo' || !Array.isArray(parsed.players)) return null
    const rawEffects = parsed.lastTurnEffects as Partial<RoomState['lastTurnEffects']> | undefined
    const rawVehicles = parsed.vehicles as Partial<RoomState['vehicles']> | undefined
    const ruleset = parsed.ruleset ? sanitizeRuleset(parsed.ruleset) : DEFAULT_RULESET
    const difficulty = parsed.difficulty ? sanitizeDifficulty(parsed.difficulty) : DEFAULT_DIFFICULTY
    return {
      ...(parsed as RoomState),
      mapId: sanitizeMapId(parsed.mapId),
      ruleset,
      difficulty,
      hotSpots: Array.isArray(parsed.hotSpots) ? parsed.hotSpots : [],
      hotSpotCap: typeof parsed.hotSpotCap === 'number' ? parsed.hotSpotCap : 0,
      hotSpotReserve: typeof parsed.hotSpotReserve === 'number' ? parsed.hotSpotReserve : undefined,
      hazmatCells: Array.isArray(parsed.hazmatCells) ? parsed.hazmatCells : [],
      vehicles: sanitizeVehicles(rawVehicles),
      pendingDeckGun: parsed.pendingDeckGun ?? null,
      turnActionTaken: Boolean(parsed.turnActionTaken),
      startedOnEngineBay: Boolean(parsed.startedOnEngineBay),
      commandApSpentOnCafs: typeof parsed.commandApSpentOnCafs === 'number' ? parsed.commandApSpentOnCafs : 0,
      lastTurnEffects: {
        smoke: Array.isArray(rawEffects?.smoke) ? rawEffects.smoke : [],
        ignited: Array.isArray(rawEffects?.ignited) ? rawEffects.ignited : [],
        flashover: Array.isArray(rawEffects?.flashover) ? rawEffects.flashover : [],
        explosion: typeof rawEffects?.explosion === 'number' ? rawEffects.explosion : null,
        flareUps: Array.isArray(rawEffects?.flareUps) ? rawEffects.flareUps : [],
        hazmatBlasts: Array.isArray(rawEffects?.hazmatBlasts) ? rawEffects.hazmatBlasts : [],
      },
      undoStack: Array.isArray(parsed.undoStack) ? parsed.undoStack : [],
      ladders: Array.isArray(parsed.ladders) ? parsed.ladders : [],
      eventLog: Array.isArray(parsed.eventLog)
        ? parsed.eventLog.map((evt) => ({
            ...evt,
            turnNumber: typeof evt.turnNumber === 'number' ? evt.turnNumber : 0,
            category:
              evt.category === 'move' ||
              evt.category === 'hazard' ||
              evt.category === 'rescue' ||
              evt.category === 'team'
                ? evt.category
                : undefined,
            apCost: typeof evt.apCost === 'number' ? evt.apCost : undefined,
            actorName: typeof evt.actorName === 'string' ? evt.actorName : undefined,
          }))
        : [],
      victims: Array.isArray(parsed.victims)
        ? parsed.victims.map((v) => ({ ...v, treated: Boolean(v.treated), ledBy: v.ledBy ?? null }))
        : [],
      players: parsed.players.map((p) => {
        const avatar = sanitizeAvatar(p.avatar)
        return {
          ...p,
          avatar,
          role: p.role ?? getRoleFromAvatar(avatar),
          bonusMoveAp: typeof p.bonusMoveAp === 'number' ? p.bonusMoveAp : 0,
          bonusExtinguishAp: typeof p.bonusExtinguishAp === 'number' ? p.bonusExtinguishAp : 0,
          bonusCommandAp: typeof p.bonusCommandAp === 'number' ? p.bonusCommandAp : 0,
          ledVictimId: p.ledVictimId ?? null,
          carriedHazmat: Boolean(p.carriedHazmat),
          carryingLadder: Boolean(p.carryingLadder),
        }
      }),
    }
  } catch {
    return null
  }
}

export function saveSoloRoom(room: RoomState | null): boolean {
  try {
    if (!room) {
      localStorage.removeItem(SOLO_KEY)
      return true
    }
    const { undoStack: _omitUndo, ...compact } = room
    void _omitUndo
    localStorage.setItem(SOLO_KEY, JSON.stringify({ ...compact, undoStack: [] }))
    return true
  } catch (err) {
    console.warn('Could not persist solo game to local storage (quota may be full):', err)
    return false
  }
}
