import { AVATAR_OPTIONS } from '@/shared/constants'
import { compactRoomForStorage, hydrateRoomFromSnapshot } from '@/shared/sessions'
import type { RoomState } from '@/shared/types'
import { MAX_NAME_LENGTH, sanitizeAvatar, sanitizeText } from '@/shared/validation'

export type PlaybackSpeed = 0.5 | 1 | 2

export interface PlayerProfile {
  displayName: string
  avatar: string
}

const KEYS = {
  profile: 'hotspot.profile',
  soloRoom: 'hotspot.soloRoom',
  soundEnabled: 'hotspot.soundEnabled',
  playbackSpeed: 'hotspot.playbackSpeed',
  autoPlaySteps: 'hotspot.autoPlaySteps',
} as const

export function getDefaultProfile(): PlayerProfile {
  return {
    displayName: 'Firefighter',
    avatar: AVATAR_OPTIONS[0].src,
  }
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(KEYS.profile)
    if (!raw) return getDefaultProfile()
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>
    return {
      displayName: sanitizeText(parsed.displayName, MAX_NAME_LENGTH) || 'Firefighter',
      avatar: sanitizeAvatar(parsed.avatar),
    }
  } catch {
    return getDefaultProfile()
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(KEYS.profile, JSON.stringify(profile))
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSoloRoom(): RoomState | null {
  try {
    const raw = localStorage.getItem(KEYS.soloRoom)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return hydrateRoomFromSnapshot(parsed)
  } catch {
    return null
  }
}

export function saveSoloRoom(room: RoomState | null): void {
  try {
    if (!room) {
      localStorage.removeItem(KEYS.soloRoom)
      return
    }
    localStorage.setItem(KEYS.soloRoom, JSON.stringify(compactRoomForStorage(room)))
  } catch {
    // Ignore storage quota errors
  }
}

export function loadSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(KEYS.soundEnabled)
    return raw === null ? true : raw === 'true'
  } catch {
    return true
  }
}

export function saveSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(KEYS.soundEnabled, String(enabled))
  } catch {
    // Ignore
  }
}

export function loadPlaybackSpeed(): PlaybackSpeed {
  try {
    const raw = Number(localStorage.getItem(KEYS.playbackSpeed))
    if (raw === 0.5 || raw === 1 || raw === 2) return raw
    return 1
  } catch {
    return 1
  }
}

export function savePlaybackSpeed(speed: PlaybackSpeed): void {
  try {
    localStorage.setItem(KEYS.playbackSpeed, String(speed))
  } catch {
    // Ignore
  }
}

export function loadAutoPlaySteps(): boolean {
  try {
    const raw = localStorage.getItem(KEYS.autoPlaySteps)
    return raw === null ? false : raw === 'true'
  } catch {
    return false
  }
}

export function saveAutoPlaySteps(enabled: boolean): void {
  try {
    localStorage.setItem(KEYS.autoPlaySteps, String(enabled))
  } catch {
    // Ignore
  }
}
