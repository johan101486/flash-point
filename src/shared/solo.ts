import { AVATAR_OPTIONS, getRoleFromAvatar, MAX_PLAYERS, STARTING_AP } from './constants'
import { initializePlayerForRuleset } from './engine'
import type { Player, Ruleset, SpecialistRoleId } from './types'
import { MAX_NAME_LENGTH, sanitizeAvatar, sanitizeText } from './validation'

export function clampSoloSquadSize(size: number): number {
  if (!Number.isFinite(size)) return 1
  return Math.max(1, Math.min(MAX_PLAYERS, Math.round(size)))
}

function makeSoloSeat(
  seatIndex: number,
  name: string,
  avatar: string,
  ruleset: Ruleset,
): Player {
  const safeAvatar = sanitizeAvatar(avatar)
  return initializePlayerForRuleset(
    {
      id: `solo-${seatIndex + 1}`,
      name: sanitizeText(name, MAX_NAME_LENGTH) || (seatIndex === 0 ? 'Firefighter' : `Firefighter ${seatIndex + 1}`),
      avatar: safeAvatar,
      role: getRoleFromAvatar(safeAvatar),
      location: -1,
      ap: STARTING_AP,
      bonusMoveAp: 0,
      bonusExtinguishAp: 0,
      bonusCommandAp: 0,
      carriedVictimId: null,
      carriedHazmat: false,
      carryingLadder: false,
      connected: true,
    },
    ruleset,
  )
}

function pickNextUnusedAvatar(usedRoles: Set<SpecialistRoleId>): string {
  const unused = AVATAR_OPTIONS.find((opt) => !usedRoles.has(opt.id))
  return unused ? unused.src : AVATAR_OPTIONS[usedRoles.size % AVATAR_OPTIONS.length].src
}

export function deduplicatePlayersForExperienced(players: Player[]): Player[] {
  const usedRoles = new Set<SpecialistRoleId>()
  return players.map((p, idx) => {
    const currentRole = p.role ?? getRoleFromAvatar(p.avatar)
    let avatar = sanitizeAvatar(p.avatar)
    let role = getRoleFromAvatar(avatar)
    if (usedRoles.has(currentRole) || usedRoles.has(role)) {
      avatar = pickNextUnusedAvatar(usedRoles)
      role = getRoleFromAvatar(avatar)
    }
    usedRoles.add(role)
    return initializePlayerForRuleset(
      {
        ...p,
        id: p.id || `solo-${idx + 1}`,
        avatar,
        role,
      },
      'experienced',
    )
  })
}

export function buildSoloPlayers(
  existing: Player[],
  targetSize: number,
  ruleset: Ruleset,
  defaultProfile: { displayName: string; avatar: string },
): Player[] {
  const count = clampSoloSquadSize(targetSize)
  const next: Player[] = existing.slice(0, count).map((p, idx) =>
    initializePlayerForRuleset(
      {
        ...p,
        id: p.id || `solo-${idx + 1}`,
      },
      ruleset,
    ),
  )

  const usedRoles = new Set<SpecialistRoleId>(
    next.map((p) => p.role ?? getRoleFromAvatar(p.avatar)),
  )

  while (next.length < count) {
    const seatIdx = next.length
    if (seatIdx === 0) {
      const seat1Avatar = sanitizeAvatar(defaultProfile.avatar)
      next.push(
        makeSoloSeat(0, defaultProfile.displayName || 'Firefighter', seat1Avatar, ruleset),
      )
      usedRoles.add(getRoleFromAvatar(seat1Avatar))
    } else {
      const avatar = pickNextUnusedAvatar(usedRoles)
      usedRoles.add(getRoleFromAvatar(avatar))
      next.push(makeSoloSeat(seatIdx, `Firefighter ${seatIdx + 1}`, avatar, ruleset))
    }
  }

  return ruleset === 'experienced' ? deduplicatePlayersForExperienced(next) : next
}

export function updateSoloPlayerSeat(
  players: Player[],
  playerId: string,
  patch: { name?: string; avatar?: string },
  ruleset: Ruleset,
): { players: Player[]; rejectedDuplicate: boolean } {
  const targetIdx = players.findIndex((p) => p.id === playerId)
  if (targetIdx === -1) return { players, rejectedDuplicate: false }

  let rejectedDuplicate = false
  const updated = players.map((p, idx) => {
    if (idx !== targetIdx) return p
    let nextName = p.name
    let nextAvatar = p.avatar
    let nextRole = p.role ?? getRoleFromAvatar(p.avatar)

    if (typeof patch.name === 'string') {
      // Preserve internal spaces while typing; only enforce max length
      nextName = patch.name.slice(0, MAX_NAME_LENGTH)
    }

    if (typeof patch.avatar === 'string') {
      const safeAvatar = sanitizeAvatar(patch.avatar)
      const desiredRole = getRoleFromAvatar(safeAvatar)
      const takenByOther =
        ruleset === 'experienced' &&
        players.some(
          (other, otherIdx) =>
            otherIdx !== targetIdx && (other.role ?? getRoleFromAvatar(other.avatar)) === desiredRole,
        )
      if (takenByOther) {
        rejectedDuplicate = true
      } else {
        nextAvatar = safeAvatar
        nextRole = desiredRole
      }
    }

    return initializePlayerForRuleset(
      {
        ...p,
        name: nextName,
        avatar: nextAvatar,
        role: nextRole,
      },
      ruleset,
    )
  })

  return { players: updated, rejectedDuplicate }
}

export function getSoloSeatTakenRoles(players: Player[], seatPlayerId: string): Set<SpecialistRoleId> {
  const taken = new Set<SpecialistRoleId>()
  for (const p of players) {
    if (p.id === seatPlayerId) continue
    taken.add(p.role ?? getRoleFromAvatar(p.avatar))
  }
  return taken
}
