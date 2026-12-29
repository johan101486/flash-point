import { describe, expect, it } from 'vitest'
import {
  AMBULANCE_CELLS,
  getAmbulanceSpotConfig,
  getAmbulanceSpotsForMap,
  getDriveApCost,
  getEngineSpotsForMap,
  getStaircasePair,
  getVehicleTrackDistance,
  INITIAL_FIRE_CELLS,
  LOSE_DAMAGE,
  LOSE_LOST,
  mapDiceToQuadrantTarget,
  MAX_EVENT_LOG,
  MAX_PORTABLE_LADDERS,
  MAX_SAVED_AP,
  TOTAL_THREAT_MARKERS,
  TWO_STORY_FLOOR_SIZE,
  TWO_STORY_SIZE,
  WIN_RESCUED,
} from './constants'
import {
  analyzeHazardRisk,
  applyGameAction,
  boundaryKey,
  countLost,
  countRescued,
  countWallDamage,
  createInitialRoomState,
  findClosestAmbulance,
  formatCellCoords,
  getAvailablePortableLadders,
  getCellActionPreview,
  getDeckGunBlockReason,
  getDeckGunSplashCells,
  getExtinguishBudget,
  getInteriorCells,
  getMoveApCost,
  getMoveBudget,
  getPendingVehiclePlacement,
  isAdjacent,
  isInsideBuilding,
  isOutsideBuilding,
  resolveExplosion,
  resolveFlashover,
  resolvePoiRedirect,
} from './engine'
import {
  buildSoloPlayers,
  clampSoloSquadSize,
  deduplicatePlayersForExperienced,
  getSoloSeatTakenRoles,
  updateSoloPlayerSeat,
} from './solo'
import {
  buildPoiPhaseAnnouncement,
  getStepCellBadgeLabel,
  isExplosivePhase,
  summarizeFirePhase,
} from './resolution'
import { loadStepPlaybackPrefs, saveStepPlaybackPrefs } from '../lib/storage'
import {
  buildDefaultSessionTitle,
  buildSessionSummaryPayload,
  compactRoomForStorage,
  hydrateRoomFromSnapshot,
  MAX_SAVED_CHAT_MESSAGES,
  MAX_SAVED_EVENT_LOG,
  sanitizeRestoredMultiplayerRoom,
  sanitizeSessionTitle,
} from './sessions'
import { AVATAR_OPTIONS } from './constants'
import type { Player, ResolutionSequence, ResolutionStep, RoomState } from './types'

function makePlayer(id: string, name: string, overrides: Partial<Player> = {}): Player {
  return {
    id,
    name,
    avatar: '/images/tokens/generalist.jpg',
    location: -1,
    ap: 4,
    carriedVictimId: null,
    connected: true,
    ...overrides,
  }
}

function makePlayingState(players: Player[], rng = () => 0.1, mapId: 'classic' | 'beach' = 'classic'): RoomState {
  const state = createInitialRoomState('test-room', 'Test Room', 'solo', players, rng, mapId)
  state.phase = 'playing'
  return state
}

describe('board geometry and adjacency', () => {
  it('prevents row-wrapping adjacency across left/right edges', () => {
    expect(isAdjacent(9, 10)).toBe(false)
    expect(isAdjacent(19, 20)).toBe(false)
    expect(isAdjacent(0, 1)).toBe(true)
    expect(isAdjacent(15, 25)).toBe(true)
    expect(isAdjacent(-1, 0)).toBe(false)
    expect(isAdjacent(79, 80)).toBe(false)
  })

  it('distinguishes interior building cells from exterior perimeter', () => {
    expect(isInsideBuilding(11)).toBe(true)
    expect(isInsideBuilding(68)).toBe(true)
    expect(isInsideBuilding(0)).toBe(false)
    expect(isInsideBuilding(6)).toBe(false)
    expect(isOutsideBuilding(6)).toBe(true)
    expect(isOutsideBuilding(73)).toBe(true)
    expect(isOutsideBuilding(34)).toBe(false)
  })

  it('returns the closest ambulance cell', () => {
    for (const amb of AMBULANCE_CELLS) {
      expect(findClosestAmbulance(amb)).toBe(amb)
    }
    expect(findClosestAmbulance(16)).toBe(6)
    expect(findClosestAmbulance(31)).toBe(30)
    expect(findClosestAmbulance(63)).toBe(73)
  })
})

describe('player actions and AP validation', () => {
  it('places players only on exterior perimeter cells', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])

    const invalid = applyGameAction(state, { type: 'PLACE_PLAYER', location: 24 }, 'p1')
    expect(invalid.error).toBeTruthy()
    expect(invalid.state.players[0].location).toBe(-1)

    const valid = applyGameAction(state, { type: 'PLACE_PLAYER', location: 6 }, 'p1')
    expect(valid.error).toBeNull()
    expect(valid.state.players[0].location).toBe(6)
  })

  it('moves through open doors, blocks closed doors, and toggles doors for 1 AP', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')], () => 0.1, 'beach')
    // Place next to closed door (13,14) on cell 13
    state.players[0].location = 13
    state.hazards = {}

    const blocked = applyGameAction(state, { type: 'MOVE_PLAYER', location: 14 }, 'p1')
    expect(blocked.error).toMatch(/door/i)

    const toggled = applyGameAction(state, { type: 'TOGGLE_DOOR', key: boundaryKey(13, 14) }, 'p1')
    expect(toggled.error).toBeNull()
    expect(toggled.state.players[0].ap).toBe(3)
    expect(toggled.state.boundaries[boundaryKey(13, 14)].status).toBe(1)

    const moved = applyGameAction(toggled.state, { type: 'MOVE_PLAYER', location: 14 }, 'p1')
    expect(moved.error).toBeNull()
    expect(moved.state.players[0].location).toBe(14)
    expect(moved.state.players[0].ap).toBe(2)
  })

  it('damages intact walls into damaged and destroyed states and tracks building damage', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.players[0].location = 1
    state.players[0].ap = 6

    const key = boundaryKey(1, 11)
    const firstChop = applyGameAction(state, { type: 'DAMAGE_WALL', key }, 'p1')
    expect(firstChop.error).toBeNull()
    expect(firstChop.state.boundaries[key].status).toBe(1)
    expect(countWallDamage(firstChop.state)).toBe(1)

    const blockedMove = applyGameAction(firstChop.state, { type: 'MOVE_PLAYER', location: 11 }, 'p1')
    expect(blockedMove.error).toMatch(/wall/i)

    const secondChop = applyGameAction(firstChop.state, { type: 'DAMAGE_WALL', key }, 'p1')
    expect(secondChop.error).toBeNull()
    expect(secondChop.state.boundaries[key].status).toBe(2)
    expect(countWallDamage(secondChop.state)).toBe(2)

    const passMove = applyGameAction(secondChop.state, { type: 'MOVE_PLAYER', location: 11 }, 'p1')
    expect(passMove.error).toBeNull()
    expect(passMove.state.players[0].location).toBe(11)
  })

  it('extinguishes smoke (1 AP), fire to smoke (1 AP), and full fire (2 AP)', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.players[0].location = 16
    state.hazards = { 17: 'fire', 26: 'smoke' }

    const toSmoke = applyGameAction(state, { type: 'EXTINGUISH', location: 17, full: false }, 'p1')
    expect(toSmoke.state.hazards[17]).toBe('smoke')
    expect(toSmoke.state.players[0].ap).toBe(3)

    const clearSmoke = applyGameAction(toSmoke.state, { type: 'EXTINGUISH', location: 26 }, 'p1')
    expect(clearSmoke.state.hazards[26]).toBeUndefined()
    expect(clearSmoke.state.players[0].ap).toBe(2)

    const fullExtinguish = applyGameAction(state, { type: 'EXTINGUISH', location: 17, full: true }, 'p1')
    expect(fullExtinguish.state.hazards[17]).toBeUndefined()
    expect(fullExtinguish.state.players[0].ap).toBe(2)
  })

  it('caps saved AP at 4 plus base AP (Family 8) and enforces multiplayer turn ownership', () => {
    const mp = createInitialRoomState('mp-1', 'MP Room', 'multiplayer', [
      makePlayer('p1', 'Alex'),
      makePlayer('p2', 'Blair'),
    ])
    mp.phase = 'playing'
    mp.players[0].location = 6
    mp.players[0].ap = 6

    const outOfTurn = applyGameAction(mp, { type: 'MOVE_PLAYER', location: 5 }, 'p2')
    expect(outOfTurn.error).toMatch(/Alex/)

    const ended = applyGameAction(mp, { type: 'END_TURN' }, 'p1', () => 0.99)
    expect(ended.error).toBeNull()
    expect(ended.state.players[0].ap).toBe(MAX_SAVED_AP + 4)
    expect(ended.state.currentPlayerIndex).toBe(1)
  })
})

describe('victims, rescue, and win/loss conditions', () => {
  it('picks up a revealed victim, rescues outside the building, and triggers victory at 7 rescued', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')], () => 0.1, 'beach')
    state.hazards = {}
    state.players[0].location = 16 // right inside open door (6, 16) on Beach House
    state.victims = state.victims.map((v, idx) => {
      if (idx === 0) return { ...v, kind: 'woman1', status: 'revealed', location: 16, carriedBy: null }
      if (idx < WIN_RESCUED) return { ...v, kind: 'man1', status: 'saved', location: null, carriedBy: null }
      return { ...v, status: 'hidden', location: null, carriedBy: null }
    })

    const picked = applyGameAction(state, { type: 'TOGGLE_CARRY_VICTIM', victimId: 0 }, 'p1')
    expect(picked.error).toBeNull()
    expect(picked.state.players[0].carriedVictimId).toBe(0)

    const rescued = applyGameAction(picked.state, { type: 'MOVE_PLAYER', location: 6 }, 'p1')
    expect(rescued.error).toBeNull()
    expect(countRescued(rescued.state)).toBe(WIN_RESCUED)
    expect(rescued.state.phase).toBe('finished')
    expect(rescued.state.outcome).toBe('won')
  })

  it('prevents carrying a victim into fire', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.players[0].location = 16
    state.players[0].carriedVictimId = 0
    state.hazards = { 17: 'fire' }
    state.victims[0] = { ...state.victims[0], kind: 'dog', status: 'revealed', location: 16, carriedBy: 'p1' }

    const res = applyGameAction(state, { type: 'MOVE_PLAYER', location: 17 }, 'p1')
    expect(res.error).toMatch(/fire/i)
  })

  it('triggers collapse defeat when wall damage reaches 24', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.players[0].location = 1
    state.players[0].ap = 4

    let damageSet = 0
    for (const bnd of Object.values(state.boundaries)) {
      if (bnd.kind === 'wall' && bnd.key !== boundaryKey(1, 11) && damageSet < LOSE_DAMAGE - 1) {
        const inc = Math.min(2, LOSE_DAMAGE - 1 - damageSet)
        bnd.status = inc as 0 | 1 | 2
        damageSet += inc
      }
    }

    const collapsed = applyGameAction(state, { type: 'DAMAGE_WALL', key: boundaryKey(1, 11) }, 'p1')
    expect(collapsed.state.phase).toBe('finished')
    expect(collapsed.state.outcome).toBe('lost')
    expect(countWallDamage(collapsed.state)).toBe(LOSE_DAMAGE)
  })
})

describe('explosions, flashover, and knockdowns', () => {
  it('propagates shockwaves through fire, damages walls, destroys doors, and fixes multi-door bug', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.boundaries = {}
    state.hazards = { 33: 'fire', 34: 'fire' }
    // Closed door north and closed door south of cell 33
    state.boundaries[boundaryKey(23, 33)] = { key: boundaryKey(23, 33), a: 23, b: 33, kind: 'door', status: 0 }
    state.boundaries[boundaryKey(33, 43)] = { key: boundaryKey(33, 43), a: 33, b: 43, kind: 'door', status: 0 }
    // Intact wall east of cell 34
    state.boundaries[boundaryKey(34, 35)] = { key: boundaryKey(34, 35), a: 34, b: 35, kind: 'wall', status: 0 }

    resolveExplosion(state, 33)

    // Both distinct doors must be destroyed (fixes legacy stale sortedCoord bug!)
    expect(state.boundaries[boundaryKey(23, 33)].status).toBe(2)
    expect(state.boundaries[boundaryKey(33, 43)].status).toBe(2)
    // Shockwave traveled east through fire cell 34 and damaged wall (34,35) without igniting 35
    expect(state.boundaries[boundaryKey(34, 35)].status).toBe(1)
    expect(state.hazards[35]).toBeUndefined()
    // West cell 32 ignited directly
    expect(state.hazards[32]).toBe('fire')
  })

  it('converts connected smoke chains to fire during flashover while respecting walls', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.boundaries = {
      [boundaryKey(23, 24)]: { key: boundaryKey(23, 24), a: 23, b: 24, kind: 'wall', status: 0 },
    }
    state.hazards = { 21: 'fire', 22: 'smoke', 23: 'smoke', 24: 'smoke' }

    const converted = resolveFlashover(state)
    expect(converted).toBe(2)
    expect(state.hazards[22]).toBe('fire')
    expect(state.hazards[23]).toBe('fire')
    // Blocked by intact wall between 23 and 24
    expect(state.hazards[24]).toBe('smoke')
  })

  it('knocks down firefighters caught in fire via flashover and counts lost victims toward defeat', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.players[0].location = 33
    state.players[0].ap = 4
    state.boundaries = {}
    state.hazards = { 33: 'smoke', 34: 'fire' }
    state.victims = state.victims.map((v, idx) => {
      if (idx === 0) return { ...v, kind: 'cat', status: 'revealed', location: 33, carriedBy: 'p1' }
      if (idx < LOSE_LOST) return { ...v, kind: 'man2', status: 'lost', location: null, carriedBy: null }
      return { ...v, status: 'hidden', location: null, carriedBy: null }
    })
    state.players[0].carriedVictimId = 0

    // Cell 33 is interior idx 18 (row 3, col 3). Advancing on cell 33 turns smoke into fire,
    // knocking Alex down to the closest ambulance and losing the carried victim.
    const interiorIdx = 18
    let call = 0
    const rng = () => (call++ === 0 ? interiorIdx / 48 + 0.001 : 0.01)
    const knocked = applyGameAction(state, { type: 'END_TURN' }, 'p1', rng)
    expect(knocked.error).toBeNull()
    expect(knocked.state.hazards[33]).toBe('fire')
    expect(knocked.state.players[0].location).toBe(findClosestAmbulance(33))
    expect(knocked.state.players[0].carriedVictimId).toBeNull()
    expect(countLost(knocked.state)).toBe(LOSE_LOST)
    expect(knocked.state.outcome).toBe('lost')
  })

  it('starts with the official 10 fire locations', () => {
    expect(INITIAL_FIRE_CELLS).toHaveLength(10)
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    for (const cell of INITIAL_FIRE_CELLS) {
      expect(state.hazards[cell]).toBe('fire')
    }
  })

  it('builds exact Ranch House photo layout (45 walls, 7 closed + 2 open doors) and preserves Beach House layout', () => {
    const ranch = createInitialRoomState('ranch', 'Ranch', 'solo', [], () => 0.1, 'classic')
    const ranchVals = Object.values(ranch.boundaries)
    expect(ranchVals.filter((b) => b.kind === 'wall')).toHaveLength(45)
    expect(ranchVals.filter((b) => b.kind === 'door' && b.status === 0)).toHaveLength(7)
    expect(ranchVals.filter((b) => b.kind === 'door' && b.status === 1)).toHaveLength(2)
    expect(ranch.boundaries[boundaryKey(30, 31)]?.status).toBe(1)
    expect(ranch.boundaries[boundaryKey(63, 73)]?.status).toBe(1)
    expect(ranch.boundaries[boundaryKey(6, 16)]?.kind).toBe('wall')
    expect(ranch.boundaries[boundaryKey(48, 49)]?.kind).toBe('wall')
    expect(ranch.boundaries[boundaryKey(23, 33)]).toBeUndefined() // open archway

    const beach = createInitialRoomState('beach', 'Beach', 'solo', [], () => 0.1, 'beach')
    const beachVals = Object.values(beach.boundaries)
    expect(beachVals.filter((b) => b.kind === 'door' && b.status === 0)).toHaveLength(8)
    expect(beachVals.filter((b) => b.kind === 'door' && b.status === 1)).toHaveLength(4)
  })
})

describe('turn usability: undo, AP previews, and hazard highlights', () => {
  it('restores AP, location, boundaries, and hazards across multiple mid-turn undos', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')], () => 0.1, 'beach')
    state.players[0].location = 13
    state.players[0].ap = 4
    state.hazards = { 14: 'smoke' }

    const doorKey = boundaryKey(13, 14)
    const opened = applyGameAction(state, { type: 'TOGGLE_DOOR', key: doorKey }, 'p1')
    expect(opened.error).toBeNull()
    expect(opened.state.undoStack).toHaveLength(1)

    const moved = applyGameAction(opened.state, { type: 'MOVE_PLAYER', location: 14 }, 'p1')
    expect(moved.error).toBeNull()
    expect(moved.state.players[0].location).toBe(14)
    expect(moved.state.undoStack).toHaveLength(2)

    const doused = applyGameAction(moved.state, { type: 'EXTINGUISH', location: 14 }, 'p1')
    expect(doused.error).toBeNull()
    expect(doused.state.hazards[14]).toBeUndefined()
    expect(doused.state.players[0].ap).toBe(1)

    const u1 = applyGameAction(doused.state, { type: 'UNDO_ACTION' }, 'p1')
    expect(u1.error).toBeNull()
    expect(u1.soundCue).toBe('undo')
    expect(u1.state.hazards[14]).toBe('smoke')
    expect(u1.state.players[0].ap).toBe(2)

    const u2 = applyGameAction(u1.state, { type: 'UNDO_ACTION' }, 'p1')
    expect(u2.error).toBeNull()
    expect(u2.state.players[0].location).toBe(13)
    expect(u2.state.boundaries[doorKey].status).toBe(1)
    expect(u2.state.players[0].ap).toBe(3)

    const u3 = applyGameAction(u2.state, { type: 'UNDO_ACTION' }, 'p1')
    expect(u3.error).toBeNull()
    expect(u3.state.boundaries[doorKey].status).toBe(0)
    expect(u3.state.players[0].ap).toBe(4)
    expect(u3.state.undoStack).toHaveLength(0)

    const empty = applyGameAction(u3.state, { type: 'UNDO_ACTION' }, 'p1')
    expect(empty.error).toBeTruthy()
  })

  it('clears undo stack after END_TURN and after revealing an unrevealed POI', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')], () => 0.1, 'beach')
    state.players[0].location = 13
    state.hazards = {}
    state.boundaries[boundaryKey(13, 14)].status = 1
    state.victims[0] = { ...state.victims[0], kind: 'woman1', status: 'unrevealed', location: 14, carriedBy: null }

    const movedPrep = applyGameAction(state, { type: 'MOVE_PLAYER', location: 12 }, 'p1')
    expect(movedPrep.state.undoStack).toHaveLength(1)
    const back = applyGameAction(movedPrep.state, { type: 'MOVE_PLAYER', location: 13 }, 'p1')
    expect(back.state.undoStack).toHaveLength(2)

    // Stepping onto unrevealed POI must wipe undo history
    const reveal = applyGameAction(back.state, { type: 'MOVE_PLAYER', location: 14 }, 'p1')
    expect(reveal.error).toBeNull()
    expect(reveal.state.victims[0].status).toBe('revealed')
    expect(reveal.state.undoStack).toHaveLength(0)
    expect(applyGameAction(reveal.state, { type: 'UNDO_ACTION' }, 'p1').error).toBeTruthy()

    // Also cleared on END_TURN
    const movedAfter = applyGameAction(reveal.state, { type: 'MOVE_PLAYER', location: 13 }, 'p1')
    expect(movedAfter.state.undoStack).toHaveLength(1)
    const ended = applyGameAction(movedAfter.state, { type: 'END_TURN' }, 'p1', () => 0.99)
    expect(ended.state.undoStack).toHaveLength(0)
  })

  it('rejects out-of-turn UNDO_ACTION in multiplayer', () => {
    const mp = createInitialRoomState('mp-undo', 'MP Undo', 'multiplayer', [
      makePlayer('p1', 'Alex'),
      makePlayer('p2', 'Blair'),
    ])
    mp.phase = 'playing'
    const placed = applyGameAction(mp, { type: 'PLACE_PLAYER', location: 6 }, 'p1')
    expect(placed.state.undoStack).toHaveLength(1)

    const stolenUndo = applyGameAction(placed.state, { type: 'UNDO_ACTION' }, 'p2')
    expect(stolenUndo.error).toMatch(/Alex/)
    expect(stolenUndo.state.players[0].location).toBe(6)
  })

  it('records lastTurnEffects for new smoke, ignited fire, flashover, and explosion and clears on next action', () => {
    // New smoke case
    const smokeState = makePlayingState([makePlayer('p1', 'Alex')])
    smokeState.players[0].location = 6
    smokeState.boundaries = {}
    smokeState.hazards = {}
    // interior idx 0 -> cell 11
    const afterSmoke = applyGameAction(smokeState, { type: 'END_TURN' }, 'p1', () => 0.001)
    expect(afterSmoke.state.lastTurnEffects.smoke).toContain(11)
    expect(afterSmoke.state.lastTurnEffects.explosion).toBeNull()

    // Next player action clears lastTurnEffects
    const nextMove = applyGameAction(afterSmoke.state, { type: 'MOVE_PLAYER', location: 5 }, 'p1')
    expect(nextMove.state.lastTurnEffects.smoke).toHaveLength(0)
    expect(nextMove.state.lastTurnEffects.ignited).toHaveLength(0)
    expect(nextMove.state.lastTurnEffects.flashover).toHaveLength(0)
    expect(nextMove.state.lastTurnEffects.explosion).toBeNull()

    // Ignition + flashover case (cell 33 is interior idx 18)
    const flashState = makePlayingState([makePlayer('p1', 'Alex')])
    flashState.players[0].location = 6
    flashState.boundaries = {}
    flashState.hazards = { 33: 'smoke', 34: 'smoke' }
    let call = 0
    const afterFlash = applyGameAction(flashState, { type: 'END_TURN' }, 'p1', () =>
      call++ === 0 ? 18 / 48 + 0.001 : 0.01,
    )
    expect(afterFlash.state.lastTurnEffects.ignited).toContain(33)
    expect(afterFlash.state.lastTurnEffects.flashover).toContain(34)

    // Explosion origin case
    const boomState = makePlayingState([makePlayer('p1', 'Alex')])
    boomState.players[0].location = 6
    boomState.boundaries = {}
    boomState.hazards = { 33: 'fire' }
    let boomCall = 0
    const afterBoom = applyGameAction(boomState, { type: 'END_TURN' }, 'p1', () =>
      boomCall++ === 0 ? 18 / 48 + 0.001 : 0.01,
    )
    expect(afterBoom.state.lastTurnEffects.explosion).toBe(33)
    expect(afterBoom.state.lastTurnEffects.ignited).toContain(32)
    expect(afterBoom.state.lastTurnEffects.ignited).toContain(34)
  })

  it('previews accurate AP costs matching engine rules across modes', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')], () => 0.1, 'beach')
    expect(getCellActionPreview(state, state.players[0], 'auto', 6)?.label).toBe('Deploy')
    expect(getCellActionPreview(state, state.players[0], 'auto', 24)).toBeNull()

    state.players[0].location = 16
    state.players[0].ap = 4
    state.hazards = { 17: 'fire', 15: 'smoke' }
    state.boundaries = {}

    expect(getCellActionPreview(state, state.players[0], 'auto', 6)?.apCost).toBe(1)
    expect(getCellActionPreview(state, state.players[0], 'auto', 15)?.apCost).toBe(1)
    expect(getCellActionPreview(state, state.players[0], 'auto', 17)?.apCost).toBe(2)
    expect(getCellActionPreview(state, state.players[0], 'extinguish-1', 17)?.apCost).toBe(1)
    expect(getCellActionPreview(state, state.players[0], 'extinguish-2', 17)?.apCost).toBe(2)

    state.players[0].carriedVictimId = 0
    expect(getCellActionPreview(state, state.players[0], 'auto', 6)?.apCost).toBe(2)
    // Carrying victim cannot walk into fire, so auto mode previews extinguish 2 AP
    expect(getCellActionPreview(state, state.players[0], 'auto', 17)).toMatchObject({
      kind: 'extinguish',
      apCost: 2,
    })
  })
})

describe('experienced ruleset', () => {
  function makeExpState(
    players: Player[],
    difficulty: 'recruit' | 'veteran' | 'heroic' = 'veteran',
    rng = () => 0.15,
  ): RoomState {
    const state = createInitialRoomState(
      'exp-room',
      'Experienced Room',
      'solo',
      players,
      rng,
      'beach',
      'experienced',
      difficulty,
    )
    state.vehicles = { engineSpot: 'eng_br', ambulanceSpot: 'amb_top' }
    state.phase = 'playing'
    return state
  }

  it('starts Experienced matches with unplaced vehicles and enforces Engine -> Ambulance -> deploy order', () => {
    const family = createInitialRoomState('fam-v', 'Family', 'solo', [makePlayer('p1', 'Alex')], () => 0.1, 'classic', 'family')
    family.phase = 'playing'
    expect(getPendingVehiclePlacement(family)).toBeNull()
    expect(applyGameAction(family, { type: 'PLACE_PLAYER', location: 6 }, 'p1').error).toBeNull()

    const mp = createInitialRoomState(
      'exp-place',
      'Exp Place',
      'multiplayer',
      [makePlayer('p1', 'Alex'), makePlayer('p2', 'Blair')],
      () => 0.1,
      'beach',
      'experienced',
      'veteran',
    )
    mp.phase = 'playing'
    expect(mp.vehicles).toEqual({ engineSpot: null, ambulanceSpot: null })
    expect(getPendingVehiclePlacement(mp)).toBe('engine')

    // Blocks normal actions & out-of-order Ambulance placement before Engine is placed
    expect(applyGameAction(mp, { type: 'PLACE_PLAYER', location: 6 }, 'p1').error).toMatch(/Fire Engine/i)
    expect(applyGameAction(mp, { type: 'END_TURN' }, 'p1').error).toMatch(/Fire Engine/i)
    expect(applyGameAction(mp, { type: 'PLACE_VEHICLE', vehicle: 'ambulance', spot: 'amb_top' }, 'p1').error).toMatch(/Fire Engine/i)
    expect(applyGameAction(mp, { type: 'PLACE_VEHICLE', vehicle: 'engine', spot: 'eng_tl' }, 'p2').error).toMatch(/Alex/)

    // Player 1 places Fire Engine (0 AP; Generalist starts with 5 AP)
    const initialAp = mp.players[0].ap
    const eng = applyGameAction(mp, { type: 'PLACE_VEHICLE', vehicle: 'engine', spot: 'eng_tl' }, 'p1')
    expect(eng.error).toBeNull()
    expect(eng.soundCue).toBe('drive')
    expect(eng.state.vehicles).toEqual({ engineSpot: 'eng_tl', ambulanceSpot: null })
    expect(eng.state.players[0].ap).toBe(initialAp)
    expect(getPendingVehiclePlacement(eng.state)).toBe('ambulance')

    // Still blocks deploy/End Turn/duplicate Engine while Ambulance is unplaced
    expect(applyGameAction(eng.state, { type: 'PLACE_PLAYER', location: 6 }, 'p1').error).toMatch(/Ambulance/i)
    expect(applyGameAction(eng.state, { type: 'END_TURN' }, 'p1').error).toMatch(/Ambulance/i)
    expect(applyGameAction(eng.state, { type: 'PLACE_VEHICLE', vehicle: 'engine', spot: 'eng_br' }, 'p1').error).toMatch(/Ambulance/i)

    // Undo restores Engine to unplaced
    const undoneEng = applyGameAction(eng.state, { type: 'UNDO_ACTION' }, 'p1')
    expect(undoneEng.error).toBeNull()
    expect(undoneEng.state.vehicles).toEqual({ engineSpot: null, ambulanceSpot: null })
    expect(getPendingVehiclePlacement(undoneEng.state)).toBe('engine')

    // Re-place Engine, then Ambulance (0 AP), then deploy firefighter normally
    const eng2 = applyGameAction(undoneEng.state, { type: 'PLACE_VEHICLE', vehicle: 'engine', spot: 'eng_br' }, 'p1')
    const amb = applyGameAction(eng2.state, { type: 'PLACE_VEHICLE', vehicle: 'ambulance', spot: 'amb_top' }, 'p1')
    expect(amb.error).toBeNull()
    expect(amb.state.vehicles).toEqual({ engineSpot: 'eng_br', ambulanceSpot: 'amb_top' })
    expect(amb.state.players[0].ap).toBe(initialAp)
    expect(getPendingVehiclePlacement(amb.state)).toBeNull()

    const deployed = applyGameAction(amb.state, { type: 'PLACE_PLAYER', location: 6 }, 'p1')
    expect(deployed.error).toBeNull()
    expect(deployed.state.players[0].location).toBe(6)
  })

  it('initializes Recruit, Veteran, and Heroic hot spots with separate reserve and hazmat barrels', () => {
    const recruit = makeExpState([makePlayer('p1', 'Alex')], 'recruit', () => 0.12)
    expect(recruit.hotSpots.length).toBe(3)
    expect(recruit.hotSpotReserve).toBe(6)
    expect(recruit.hazmatCells.length).toBe(3)
    expect(countWallDamage(recruit)).toBeLessThan(LOSE_DAMAGE)

    const veteran = makeExpState([makePlayer('p1', 'Alex')], 'veteran', () => 0.27)
    expect(veteran.hotSpots.length).toBe(6)
    expect(veteran.hotSpotReserve).toBe(6)
    expect(veteran.hazmatCells.length).toBe(4)
    expect(countWallDamage(veteran)).toBeLessThan(LOSE_DAMAGE)

    let seed = 0.17
    const variedRng = () => {
      seed = (seed + 0.2931) % 1
      return seed
    }
    const heroic = makeExpState([makePlayer('p1', 'Alex')], 'heroic', variedRng)
    expect(heroic.hotSpots.length).toBe(7)
    expect(heroic.hotSpotReserve).toBe(12)
    expect(heroic.hazmatCells.length).toBe(5)
    expect(countWallDamage(heroic)).toBeLessThan(LOSE_DAMAGE)

    const fourP = makeExpState(
      [
        makePlayer('p1', 'A', { role: 'generalist' }),
        makePlayer('p2', 'B', { role: 'cafs' }),
        makePlayer('p3', 'C', { role: 'rescue' }),
        makePlayer('p4', 'D', { role: 'driver' }),
      ],
      'recruit',
      () => 0.31,
    )
    expect(fourP.hotSpots.length).toBe(6) // 3 blasts + 3 extra for 4+ players
    expect(fourP.hotSpotReserve).toBe(6)
  })

  it('triggers flare-up only on Hot Spots, chains only existing Hot Spots, and places one Hot Spot from reserve at the final target', () => {
    const state = makeExpState([makePlayer('p1', 'Alex')], 'veteran')
    state.players[0].location = 3 // north ambulance bay
    state.boundaries = {}
    state.hazards = { 12: 'fire' }
    state.hotSpots = [11] // interior idx 0
    state.hotSpotReserve = 4
    state.hazmatCells = []

    // First roll hits cell 11 (Hot Spot -> flare-up), second roll hits cell 12 (fire -> explosion, no Hot Spot so chain stops; 1 Hot Spot added at 12)
    let call = 0
    const seq = [0.001, 1 / 48 + 0.001, 5 / 48 + 0.001, 0.9]
    const rng = () => seq[Math.min(call++, seq.length - 1)]

    const res = applyGameAction(state, { type: 'END_TURN' }, 'p1', rng)
    expect(res.error).toBeNull()
    expect(res.state.lastTurnEffects.flareUps).toContain(11)
    expect(res.state.lastTurnEffects.explosion).toBe(12)
    expect(res.state.hotSpots).toContain(12)
    expect(res.state.hotSpotReserve).toBe(3)

    // Normal explosion on a non-Hot-Spot square does NOT trigger a flare-up or add a Hot Spot
    const noHot = makeExpState([makePlayer('p1', 'Alex')], 'veteran')
    noHot.players[0].location = 3
    noHot.boundaries = {}
    noHot.hazards = { 12: 'fire' }
    noHot.hotSpots = []
    noHot.hotSpotReserve = 4
    noHot.hazmatCells = []
    const resNoHot = applyGameAction(noHot, { type: 'END_TURN' }, 'p1', () => 1 / 48 + 0.001)
    expect(resNoHot.error).toBeNull()
    expect(resNoHot.state.lastTurnEffects.explosion).toBe(12)
    expect(resNoHot.state.lastTurnEffects.flareUps).toHaveLength(0)
    expect(resNoHot.state.hotSpots).toHaveLength(0)
    expect(resNoHot.state.hotSpotReserve).toBe(4)
  })

  it('detonates hazmat barrels reached by fire, lets firefighters carry them out, and lets Hazmat Tech defuse them', () => {
    // 1) Detonation on fire advance
    const boomState = makeExpState([makePlayer('p1', 'Alex')])
    boomState.players[0].location = 3
    boomState.boundaries = {}
    boomState.hazards = { 11: 'smoke' }
    boomState.hotSpots = []
    boomState.hotSpotReserve = 4
    boomState.hazmatCells = [11]
    const boomRes = applyGameAction(boomState, { type: 'END_TURN' }, 'p1', () => 0.001)
    expect(boomRes.error).toBeNull()
    expect(boomRes.state.hazmatCells).not.toContain(11)
    expect(boomRes.state.lastTurnEffects.hazmatBlasts).toContain(11)
    // Detonated Hazmat barrel places a Hot Spot from reserve
    expect(boomRes.state.hotSpots).toContain(11)
    expect(boomRes.state.hotSpotReserve).toBe(3)

    // 2) Carry outside safely
    const carryState = makeExpState([makePlayer('p1', 'Alex')])
    carryState.boundaries = {}
    carryState.hazards = {}
    carryState.hazmatCells = [13]
    carryState.players[0].location = 13
    carryState.players[0].ap = 4
    const picked = applyGameAction(carryState, { type: 'TOGGLE_CARRY_HAZMAT' }, 'p1')
    expect(picked.error).toBeNull()
    expect(picked.state.players[0].carriedHazmat).toBe(true)
    expect(picked.state.hazmatCells).not.toContain(13)
    const exited = applyGameAction(picked.state, { type: 'MOVE_PLAYER', location: 3 }, 'p1')
    expect(exited.error).toBeNull()
    expect(exited.state.players[0].carriedHazmat).toBe(false)
    expect(exited.state.players[0].ap).toBe(2)

    // 3) Hazmat Tech defuse (2 AP)
    const defuseState = makeExpState([makePlayer('p1', 'Tech', { role: 'hazmat' })])
    defuseState.hazards = {}
    defuseState.hazmatCells = [24]
    defuseState.players[0].location = 24
    defuseState.players[0].ap = 4
    const defused = applyGameAction(defuseState, { type: 'DEFUSE_HAZMAT', location: 24 }, 'p1')
    expect(defused.error).toBeNull()
    expect(defused.state.hazmatCells).not.toContain(24)
    expect(defused.state.players[0].ap).toBe(2)
  })

  it('enforces Ambulance-only rescue in Experienced mode on exact 2-cell spots', () => {
    const state = makeExpState([makePlayer('p1', 'Alex')])
    state.boundaries = {}
    state.hazards = {}
    state.vehicles = { engineSpot: 'eng_tr', ambulanceSpot: 'amb_top' } // eng [7,8], amb [5,6] (same top edge, zero overlap!)
    state.players[0].location = 16
    state.players[0].ap = 8
    state.players[0].carriedVictimId = 0
    state.victims[0] = { ...state.victims[0], kind: 'woman1', status: 'revealed', location: 16, carriedBy: 'p1', treated: false }

    // Stepping outside at cell 7 (Fire Engine bay, NOT ambulance [5,6]) must NOT save victim yet
    const stepRight = applyGameAction(state, { type: 'MOVE_PLAYER', location: 17 }, 'p1')
    const atEngine = applyGameAction(stepRight.state, { type: 'MOVE_PLAYER', location: 7 }, 'p1')
    expect(atEngine.error).toBeNull()
    expect(atEngine.state.players[0].carriedVictimId).toBe(0)
    expect(countRescued(atEngine.state)).toBe(0)

    // Moving into Ambulance bay (cell 6) saves victim immediately
    const saved = applyGameAction(atEngine.state, { type: 'MOVE_PLAYER', location: 6 }, 'p1')
    expect(saved.error).toBeNull()
    expect(saved.state.players[0].carriedVictimId).toBeNull()
    expect(countRescued(saved.state)).toBe(1)
  })

  it('applies specialist roles: Generalist, CAFS, Rescue, Imaging, Paramedic, Driver, Captain', () => {
    // Generalist: 5 AP
    const gen = makeExpState([makePlayer('p1', 'Gen', { role: 'generalist' })])
    expect(gen.players[0].ap).toBe(5)

    // CAFS: 3 AP + 3 Extinguish AP
    const cafs = makeExpState([makePlayer('p1', 'CAFS', { role: 'cafs' })])
    expect(cafs.players[0].ap).toBe(3)
    expect(cafs.players[0].bonusExtinguishAp).toBe(3)
    cafs.players[0].location = 16
    cafs.hazards = { 17: 'fire' }
    cafs.boundaries = {}
    const doused = applyGameAction(cafs, { type: 'EXTINGUISH', location: 17, full: true }, 'p1')
    expect(doused.state.hazards[17]).toBeUndefined()
    expect(doused.state.players[0].bonusExtinguishAp).toBe(1)
    expect(doused.state.players[0].ap).toBe(3)

    // Rescue: 4 AP + 3 Move AP, 1 AP chop, 2x extinguish
    const rescue = makeExpState([makePlayer('p1', 'Resc', { role: 'rescue' })])
    expect(rescue.players[0].bonusMoveAp).toBe(3)
    rescue.players[0].location = 1
    rescue.boundaries = {
      [boundaryKey(1, 11)]: { key: boundaryKey(1, 11), a: 1, b: 11, kind: 'wall', status: 0 },
    }
    rescue.hazards = { 2: 'smoke' }
    const chopped = applyGameAction(rescue, { type: 'DAMAGE_WALL', key: boundaryKey(1, 11) }, 'p1')
    expect(chopped.state.players[0].ap).toBe(3)
    const rescueDouse = applyGameAction(chopped.state, { type: 'EXTINGUISH', location: 2 }, 'p1')
    expect(rescueDouse.state.players[0].ap).toBe(1) // 2x cost

    // Imaging: remote Thermal Scan wipes undoStack
    const img = makeExpState([makePlayer('p1', 'Img', { role: 'imaging' })])
    img.players[0].location = 3
    img.victims[0] = { ...img.victims[0], kind: 'dog', status: 'unrevealed', location: 58, carriedBy: null }
    const prep = applyGameAction(img, { type: 'MOVE_PLAYER', location: 4 }, 'p1')
    expect(prep.state.undoStack.length).toBe(1)
    const scanned = applyGameAction(prep.state, { type: 'THERMAL_SCAN', location: 58 }, 'p1')
    expect(scanned.error).toBeNull()
    expect(scanned.state.victims[0].status).toBe('revealed')
    expect(scanned.state.undoStack.length).toBe(0)

    // Paramedic: Treat 1 AP -> 1 AP carry
    const medic = makeExpState([makePlayer('p1', 'Med', { role: 'paramedic' })])
    medic.boundaries = {}
    medic.hazards = {}
    medic.players[0].location = 13
    medic.players[0].ap = 4
    medic.victims[0] = { ...medic.victims[0], kind: 'child1', status: 'revealed', location: 13, carriedBy: null, treated: false }
    const treated = applyGameAction(medic, { type: 'TREAT_VICTIM', victimId: 0 }, 'p1')
    expect(treated.error).toBeNull()
    expect(treated.state.victims[0].treated).toBe(true)
    const carried = applyGameAction(treated.state, { type: 'TOGGLE_CARRY_VICTIM', victimId: 0 }, 'p1')
    const movedTreated = applyGameAction(carried.state, { type: 'MOVE_PLAYER', location: 14 }, 'p1')
    expect(movedTreated.state.players[0].ap).toBe(2) // 4 - 1 (treat) - 1 (treated move)

    // Driver: circular 2/4 AP driving, ride-along + Ambulance rescue, and Deck Gun dice roll/flip/reroll/splash
    expect(getDriveApCost(getVehicleTrackDistance('engine', 'eng_br', 'eng_tr'))).toBe(2)
    expect(getDriveApCost(getVehicleTrackDistance('engine', 'eng_br', 'eng_tl'))).toBe(4)

    const rideState = makeExpState([
      makePlayer('p1', 'Drv', { role: 'driver' }),
      makePlayer('p2', 'Mate', { role: 'generalist' }),
    ])
    rideState.vehicles = { engineSpot: 'eng_br', ambulanceSpot: 'amb_top' } // eng [59,69], amb [5,6]
    rideState.players[0].location = 59
    rideState.players[0].ap = 6
    rideState.players[1].location = 6 // slot 1 on Ambulance
    rideState.players[1].carriedVictimId = 0
    rideState.victims[0] = { ...rideState.victims[0], kind: 'dog', status: 'revealed', location: 6, carriedBy: 'p2' }

    // Drive Fire Engine opposite (eng_br -> eng_tl) costs 4 AP and carries Driver slot 0 (59 -> 10)
    const oppDrive = applyGameAction(rideState, { type: 'DRIVE_VEHICLE', vehicle: 'engine', spot: 'eng_tl' }, 'p1')
    expect(oppDrive.error).toBeNull()
    expect(oppDrive.state.vehicles.engineSpot).toBe('eng_tl')
    expect(oppDrive.state.players[0].location).toBe(10)
    expect(oppDrive.state.players[0].ap).toBe(2)

    // Drive Ambulance adjacent (amb_top -> amb_right) costs 2 AP, carries Mate slot 1 (6 -> 49), and rescues Victim
    const ambDrive = applyGameAction(oppDrive.state, { type: 'DRIVE_VEHICLE', vehicle: 'ambulance', spot: 'amb_right' }, 'p1')
    expect(ambDrive.error).toBeNull()
    expect(ambDrive.state.vehicles.ambulanceSpot).toBe('amb_right')
    expect(ambDrive.state.players[1].location).toBe(49)
    expect(ambDrive.state.players[1].carriedVictimId).toBeNull()
    expect(countRescued(ambDrive.state)).toBe(1)

    // Deck Gun flip math verification across quadrants
    expect(mapDiceToQuadrantTarget(6, 8, 0)).toEqual({
      targetRow: 1,
      targetCol: 1,
      targetCell: 11,
      redFlipped: true,
      blackFlipped: true,
    })
    expect(mapDiceToQuadrantTarget(1, 1, 2)).toEqual({
      targetRow: 6,
      targetCol: 8,
      targetCell: 68,
      redFlipped: true,
      blackFlipped: true,
    })

    // Deck Gun positioning, safety, AP, reroll, wall-blocked splash-over & collateral safety
    const gunState = makeExpState([
      makePlayer('p1', 'Drv', { role: 'driver' }),
      makePlayer('p2', 'Mate', { role: 'generalist' }),
    ])
    gunState.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' } // eng [2,3], quadrant 0 (rows 1-3, cols 1-4)
    gunState.boundaries = {
      [boundaryKey(22, 23)]: { key: boundaryKey(22, 23), a: 22, b: 23, kind: 'wall', status: 0 }, // blocks splash east
      [boundaryKey(22, 32)]: { key: boundaryKey(22, 32), a: 22, b: 32, kind: 'door', status: 0 }, // closed door blocks splash south
      [boundaryKey(22, 12)]: { key: boundaryKey(22, 12), a: 22, b: 12, kind: 'door', status: 1 }, // open door passes north
    }
    gunState.hazards = { 22: 'fire', 12: 'smoke', 21: 'fire', 23: 'fire', 32: 'fire' }
    gunState.hazmatCells = [22]
    gunState.victims[0] = { ...gunState.victims[0], status: 'unrevealed', location: 21, carriedBy: null }

    // Must stand on Fire Engine cell
    gunState.players[0].location = 1
    gunState.players[0].ap = 6
    gunState.players[1].location = 68 // safely in Q2
    expect(applyGameAction(gunState, { type: 'ROLL_DECK_GUN' }, 'p1').error).toMatch(/Fire Engine/i)

    // Safety check: firefighter inside target quadrant blocks shot and names who is blocking
    gunState.players[0].location = 10
    gunState.players[1].location = 11 // inside Q0
    const blockedErr = applyGameAction(gunState, { type: 'ROLL_DECK_GUN' }, 'p1').error
    expect(blockedErr).toMatch(/Q0/i)
    expect(blockedErr).toContain(gunState.players[1].name)

    // Valid Driver roll (2 AP): raw red=5 -> flip 2, raw black=7 -> flip 2 => cell 22
    gunState.players[1].location = 68
    let rollSeq = [4 / 6 + 0.01, 6 / 8 + 0.01]
    const rolled = applyGameAction(gunState, { type: 'ROLL_DECK_GUN' }, 'p1', () => rollSeq.shift() ?? 0.01)
    expect(rolled.error).toBeNull()
    expect(rolled.state.players[0].ap).toBe(4) // Driver pays 2 AP
    expect(rolled.state.undoStack.length).toBe(0) // cannot undo dice roll
    expect(rolled.state.pendingDeckGun?.targetCell).toBe(22)
    expect(rolled.state.pendingDeckGun?.redFlipped).toBe(true)
    expect(rolled.state.pendingDeckGun?.blackFlipped).toBe(true)
    expect(getDeckGunSplashCells(rolled.state, 22).sort((a, b) => a - b)).toEqual([12, 21])

    // Cannot end turn while pending Deck Gun is open
    expect(applyGameAction(rolled.state, { type: 'END_TURN' }, 'p1').error).toMatch(/Deck Gun/i)

    // Driver may reroll Red once, then cannot reroll Red again
    const rerolled = applyGameAction(rolled.state, { type: 'REROLL_DECK_GUN', die: 'red' }, 'p1', () => 1 / 6 + 0.01) // raw red=2 -> row 2 (no flip)
    expect(rerolled.error).toBeNull()
    expect(rerolled.state.pendingDeckGun?.redRerolled).toBe(true)
    expect(applyGameAction(rerolled.state, { type: 'REROLL_DECK_GUN', die: 'red' }, 'p1').error).toMatch(/already rerolled/i)

    // Confirm clears target + reachable splash (22, 12, 21), leaves wall/door-blocked (23, 32), Hazmat & POI intact
    const confirmed = applyGameAction(rerolled.state, { type: 'CONFIRM_DECK_GUN' }, 'p1')
    expect(confirmed.error).toBeNull()
    expect(confirmed.state.pendingDeckGun).toBeNull()
    expect(confirmed.state.hazards[22]).toBeUndefined()
    expect(confirmed.state.hazards[12]).toBeUndefined()
    expect(confirmed.state.hazards[21]).toBeUndefined()
    expect(confirmed.state.hazards[23]).toBe('fire')
    expect(confirmed.state.hazards[32]).toBe('fire')
    expect(confirmed.state.hazmatCells).toContain(22)
    expect(confirmed.state.victims[0].status).toBe('unrevealed')

    // Non-Driver firing Deck Gun costs 4 AP and cannot reroll
    const mateGun = makeExpState([
      makePlayer('p1', 'Gen', { role: 'generalist' }),
      makePlayer('p2', 'Mate', { role: 'cafs' }),
    ])
    mateGun.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    mateGun.players[0].location = 20
    mateGun.players[0].ap = 3
    mateGun.players[1].location = 68
    expect(applyGameAction(mateGun, { type: 'ROLL_DECK_GUN' }, 'p1').error).toMatch(/4 AP/i)
    mateGun.players[0].ap = 5
    const mateRolled = applyGameAction(mateGun, { type: 'ROLL_DECK_GUN' }, 'p1', () => 0.1)
    expect(mateRolled.error).toBeNull()
    expect(mateRolled.state.players[0].ap).toBe(1) // 5 - 4
    expect(applyGameAction(mateRolled.state, { type: 'REROLL_DECK_GUN', die: 'red' }, 'p1').error).toMatch(/Driver/i)
    expect(applyGameAction(mateRolled.state, { type: 'CONFIRM_DECK_GUN' }, 'p1').error).toBeNull()

    // Captain: Command move & door
    const cap = makeExpState([
      makePlayer('p1', 'Cap', { role: 'captain' }),
      makePlayer('p2', 'Mate', { role: 'generalist' }),
    ])
    cap.boundaries = {
      [boundaryKey(13, 14)]: { key: boundaryKey(13, 14), a: 13, b: 14, kind: 'door', status: 0 },
    }
    cap.hazards = {}
    cap.players[0].location = 3
    cap.players[1].location = 13
    const cmdDoor = applyGameAction(cap, { type: 'COMMAND_DOOR', targetPlayerId: 'p2', key: boundaryKey(13, 14) }, 'p1')
    expect(cmdDoor.error).toBeNull()
    expect(cmdDoor.state.boundaries[boundaryKey(13, 14)].status).toBe(1)
    expect(cmdDoor.state.players[0].bonusCommandAp).toBe(1)
    const cmdMove = applyGameAction(cmdDoor.state, { type: 'COMMAND_MOVE', targetPlayerId: 'p2', location: 14 }, 'p1')
    expect(cmdMove.error).toBeNull()
    expect(cmdMove.state.players[1].location).toBe(14)
    expect(cmdMove.state.players[0].bonusCommandAp).toBe(0)
  })

  it('enforces Crew Change as first action starting on Engine bay and recalculates AP from new role base AP', () => {
    const state = makeExpState([
      makePlayer('p1', 'Alex', { role: 'generalist' }),
      makePlayer('p2', 'Blair', { role: 'cafs' }),
    ])
    state.vehicles = { engineSpot: 'eng_br', ambulanceSpot: 'amb_top' }
    state.players[0].location = 59 // Fire Engine bay
    state.players[0].ap = 7 // Generalist (base 5) with 2 saved AP
    state.startedOnEngineBay = true
    state.turnActionTaken = false

    const taken = applyGameAction(state, { type: 'SWAP_ROLE', role: 'cafs' }, 'p1')
    expect(taken.error).toBeTruthy()

    // Mid-turn swap blocked once any action was taken
    const movedFirst = applyGameAction(state, { type: 'MOVE_PLAYER', location: 69 }, 'p1')
    expect(applyGameAction(movedFirst.state, { type: 'SWAP_ROLE', role: 'rescue' }, 'p1').error).toMatch(/first action/i)

    // Must start turn on Engine bay
    const notStarted = { ...state, startedOnEngineBay: false }
    expect(applyGameAction(notStarted, { type: 'SWAP_ROLE', role: 'rescue' }, 'p1').error).toMatch(/start your turn/i)

    // Valid swap: saved (7-5=2) + Rescue base (4) - 2 cost = 4 AP
    const swapped = applyGameAction(state, { type: 'SWAP_ROLE', role: 'rescue' }, 'p1')
    expect(swapped.error).toBeNull()
    expect(swapped.state.players[0].role).toBe('rescue')
    expect(swapped.state.players[0].ap).toBe(4)
    expect(swapped.state.players[0].bonusMoveAp).toBe(3)

    const undone = applyGameAction(swapped.state, { type: 'UNDO_ACTION' }, 'p1')
    expect(undone.error).toBeNull()
    expect(undone.state.players[0].role).toBe('generalist')
    expect(undone.state.players[0].ap).toBe(7)
    expect(undone.state.turnActionTaken).toBe(false)
  })

  it('allows any firefighter on Engine bay to drive it (must ride) and any firefighter anywhere to radio Ambulance with optional riders, slots, and ground rescue', () => {
    const state = makeExpState([
      makePlayer('p1', 'Gen', { role: 'generalist' }),
      makePlayer('p2', 'Med', { role: 'paramedic' }),
    ])
    state.vehicles = { engineSpot: 'eng_br', ambulanceSpot: 'amb_top' } // eng [59,69], amb [5,6]
    state.players[0].location = 59
    state.players[0].ap = 6
    state.players[1].location = 5 // slot 0 on Ambulance
    state.victims[0] = { ...state.victims[0], kind: 'woman1', status: 'revealed', location: 49, carriedBy: null }

    // Non-driver cannot skip riding when driving Engine
    const mustRide = applyGameAction(
      state,
      { type: 'DRIVE_VEHICLE', vehicle: 'engine', spot: 'eng_tr', riders: [] },
      'p1',
    )
    expect(mustRide.error).toMatch(/must ride/i)

    // Non-driver can drive Engine from its bay and choose destination slot 1
    const engDrive = applyGameAction(
      state,
      { type: 'DRIVE_VEHICLE', vehicle: 'engine', spot: 'eng_tr', riders: [{ playerId: 'p1', slot: 1 }] },
      'p1',
    )
    expect(engDrive.error).toBeNull()
    expect(engDrive.state.vehicles.engineSpot).toBe('eng_tr')
    expect(engDrive.state.players[0].ap).toBe(4)

    // Any firefighter anywhere can radio Ambulance remotely with Med opting OUT of riding,
    // and arriving on cell 49 rescues ground victim for 0 AP
    const remoteAmb = applyGameAction(
      engDrive.state,
      { type: 'DRIVE_VEHICLE', vehicle: 'ambulance', spot: 'amb_right', riders: [] },
      'p1',
    )
    expect(remoteAmb.error).toBeNull()
    expect(remoteAmb.state.vehicles.ambulanceSpot).toBe('amb_right')
    expect(remoteAmb.state.players[1].location).toBe(5) // stayed behind
    expect(countRescued(remoteAmb.state)).toBe(1) // rescued ground victim on cell 49
    expect(remoteAmb.state.players[0].ap).toBe(2)

    // Remote Engine drive from off-bay is blocked
    const farEng = applyGameAction(
      { ...state, players: [{ ...state.players[0], location: 12 }, state.players[1]] },
      { type: 'DRIVE_VEHICLE', vehicle: 'engine', spot: 'eng_tr' },
      'p1',
    )
    expect(farEng.error).toMatch(/Fire Engine/i)
  })

  it('lets a firefighter carry 1 untreated victim and lead 1 treated victim simultaneously for 2 AP, rescues both at Ambulance, and loses both on knockdown', () => {
    const state = makeExpState([makePlayer('p1', 'Alex', { role: 'generalist' })])
    state.boundaries = {}
    state.hazards = { 25: 'fire' }
    state.vehicles = { engineSpot: 'eng_br', ambulanceSpot: 'amb_top' } // amb [5,6]
    state.players[0].location = 15
    state.players[0].ap = 6
    state.victims[0] = { ...state.victims[0], kind: 'man1', status: 'revealed', location: 15, carriedBy: null, treated: false }
    state.victims[1] = { ...state.victims[1], kind: 'child1', status: 'revealed', location: 15, carriedBy: null, treated: true }

    const picked = applyGameAction(state, { type: 'TOGGLE_CARRY_VICTIM', victimId: 0 }, 'p1')
    expect(picked.error).toBeNull()
    const led = applyGameAction(picked.state, { type: 'TOGGLE_LEAD_VICTIM', victimId: 1 }, 'p1')
    expect(led.error).toBeNull()
    expect(led.state.players[0].carriedVictimId).toBe(0)
    expect(led.state.players[0].ledVictimId).toBe(1)

    // Cannot enter fire while leading treated victim
    expect(applyGameAction(led.state, { type: 'MOVE_PLAYER', location: 25 }, 'p1').error).toMatch(/fire/i)

    // Moving to Ambulance bay (cell 5) costs 2 AP (no penalty for led victim) and rescues BOTH
    const moved = applyGameAction(led.state, { type: 'MOVE_PLAYER', location: 5 }, 'p1')
    expect(moved.error).toBeNull()
    expect(moved.state.players[0].ap).toBe(4)
    expect(moved.state.players[0].carriedVictimId).toBeNull()
    expect(moved.state.players[0].ledVictimId).toBeNull()
    expect(countRescued(moved.state)).toBe(2)

    // Knockdown loses BOTH carried and led victims
    const kd = makeExpState([makePlayer('p1', 'Alex', { role: 'generalist' })])
    kd.boundaries = {}
    kd.hazards = { 33: 'smoke', 34: 'fire' }
    kd.players[0].location = 33
    kd.players[0].carriedVictimId = 0
    kd.players[0].ledVictimId = 1
    kd.victims[0] = { ...kd.victims[0], kind: 'man1', status: 'revealed', location: 33, carriedBy: 'p1', treated: false }
    kd.victims[1] = { ...kd.victims[1], kind: 'child1', status: 'revealed', location: 33, ledBy: 'p1', treated: true }
    const kdRes = applyGameAction(kd, { type: 'END_TURN' }, 'p1', () => 18 / 48 + 0.001)
    expect(kdRes.state.players[0].carriedVictimId).toBeNull()
    expect(kdRes.state.players[0].ledVictimId).toBeNull()
    expect(countLost(kdRes.state)).toBeGreaterThanOrEqual(2)
  })

  it('caps Captain Command AP spent on CAFS Firefighter to 1 per turn', () => {
    const cap = makeExpState([
      makePlayer('p1', 'Cap', { role: 'captain' }),
      makePlayer('p2', 'CAFS', { role: 'cafs' }),
    ])
    cap.boundaries = {}
    cap.hazards = {}
    cap.players[0].location = 3
    cap.players[1].location = 13

    const first = applyGameAction(cap, { type: 'COMMAND_MOVE', targetPlayerId: 'p2', location: 14 }, 'p1')
    expect(first.error).toBeNull()
    expect(first.state.commandApSpentOnCafs).toBe(1)

    const second = applyGameAction(first.state, { type: 'COMMAND_MOVE', targetPlayerId: 'p2', location: 15 }, 'p1')
    expect(second.error).toMatch(/CAFS/i)
  })

  it('removes exterior fire after explosions, immediately reveals Family POIs on firefighters, and redirects Experienced POIs without deleting hazards', () => {
    // Exterior fire removal
    const ext = makePlayingState([makePlayer('p1', 'Alex')])
    ext.players[0].location = 6
    ext.boundaries = {}
    ext.hazards = { 11: 'fire' }
    const afterExt = applyGameAction(ext, { type: 'END_TURN' }, 'p1', () => 0.001)
    expect(afterExt.state.hazards[1]).toBeUndefined()
    expect(afterExt.state.hazards[10]).toBeUndefined()

    // Family POI spawning on firefighter reveals immediately
    const fam = makePlayingState([makePlayer('p1', 'Alex')])
    fam.boundaries = {}
    fam.hazards = {}
    fam.players[0].location = 11
    fam.victims = fam.victims.map((v, idx) => {
      if (idx === 0) return { ...v, kind: 'woman1', status: 'saved', location: null, carriedBy: null }
      if (idx < 3) return { ...v, kind: 'man1', status: 'unrevealed', location: 44 + idx, carriedBy: null }
      if (idx === 3) return { ...v, kind: 'dog', status: 'hidden', location: null, carriedBy: null }
      return { ...v, status: 'hidden', location: null, carriedBy: null }
    })
    const famEnd = applyGameAction(fam, { type: 'END_TURN' }, 'p1', () => 0.001)
    const spawned = famEnd.state.victims.find((v) => v.location === 11)
    expect(spawned?.status).toBe('revealed')

    // Experienced POI redirect preserves fire & smoke
    const exp = makeExpState([makePlayer('p1', 'Alex')])
    exp.boundaries = {}
    exp.hazards = { 11: 'fire' }
    exp.victims = exp.victims.map((v) => ({ ...v, status: 'hidden', location: null, carriedBy: null }))
    expect(resolvePoiRedirect(exp, 11, new Set())).toBe(22) // 11 -> 22 per official PDF diagram
    expect(exp.hazards[11]).toBe('fire')
    // If all 8 inner blue loop cells are blocked, returns null so caller rerolls
    for (const c of [33, 34, 35, 36, 43, 44, 45, 46]) {
      exp.hazards[c] = 'smoke'
    }
    expect(resolvePoiRedirect(exp, 33, new Set())).toBeNull()
  })

  it('keeps Generalist saved AP up to 9 and CAFS up to 7', () => {
    const gen = makeExpState([makePlayer('p1', 'Gen', { role: 'generalist' })])
    gen.players[0].location = 3
    gen.players[0].ap = 6
    const genEnd = applyGameAction(gen, { type: 'END_TURN' }, 'p1', () => 0.99)
    expect(genEnd.state.players[0].ap).toBe(9)

    const cafs = makeExpState([makePlayer('p1', 'CAFS', { role: 'cafs' })])
    cafs.players[0].location = 3
    cafs.players[0].ap = 6
    const cafsEnd = applyGameAction(cafs, { type: 'END_TURN' }, 'p1', () => 0.99)
    expect(cafsEnd.state.players[0].ap).toBe(7)
  })
})

describe('turn history event log', () => {
  function makeExpState(players: Player[]): RoomState {
    const state = createInitialRoomState(
      'exp-hist',
      'History Room',
      'solo',
      players,
      () => 0.15,
      'beach',
      'experienced',
      'veteran',
    )
    state.vehicles = { engineSpot: 'eng_br', ambulanceSpot: 'amb_top' }
    state.phase = 'playing'
    return state
  }

  it('records turnNumber, category, apCost, and actorName for moves, actions, rescues, and hazards', () => {
    const state = makeExpState([
      makePlayer('p1', 'Cap', { role: 'captain' }),
      makePlayer('p2', 'Mate', { role: 'generalist' }),
    ])
    state.turnNumber = 3
    state.boundaries = {}
    state.hazards = { 23: 'smoke' }
    state.vehicles = { engineSpot: 'eng_br', ambulanceSpot: 'amb_top' } // amb [4,5], eng [76,77]
    state.players[0].location = 13
    state.players[0].ap = 6
    state.players[1].location = 14
    state.victims = state.victims.map((v) => ({ ...v, status: 'hidden', location: null, carriedBy: null, ledBy: null }))
    state.victims[0] = { ...state.victims[0], kind: 'man1', status: 'revealed', location: 13, carriedBy: null, treated: false }

    // Routine MOVE_PLAYER logs coordinates and AP cost
    const moved = applyGameAction(state, { type: 'MOVE_PLAYER', location: 12 }, 'p1')
    expect(moved.error).toBeNull()
    const moveEntry = moved.state.eventLog[0]
    expect(moveEntry.category).toBe('move')
    expect(moveEntry.turnNumber).toBe(3)
    expect(moveEntry.apCost).toBe(1)
    expect(moveEntry.actorName).toBe('Cap')
    expect(moveEntry.text).toMatch(/\(1,3\).*\(1,2\)/)

    // EXTINGUISH logs cell coordinates and AP cost
    const movedBack = applyGameAction(moved.state, { type: 'MOVE_PLAYER', location: 13 }, 'p1')
    const ext = applyGameAction(movedBack.state, { type: 'EXTINGUISH', location: 23 }, 'p1')
    expect(ext.error).toBeNull()
    const extEntry = ext.state.eventLog[0]
    expect(extEntry.category).toBe('hazard')
    expect(extEntry.turnNumber).toBe(3)
    expect(extEntry.apCost).toBe(1)
    expect(extEntry.actorName).toBe('Cap')

    // Pick up victim logs rescue category
    const picked = applyGameAction(ext.state, { type: 'TOGGLE_CARRY_VICTIM', victimId: 0 }, 'p1')
    expect(picked.error).toBeNull()
    expect(picked.state.eventLog[0].category).toBe('rescue')
    expect(picked.state.eventLog[0].turnNumber).toBe(3)

    // COMMAND_MOVE logs move with AP cost and coordinates
    const cmdMove = applyGameAction(picked.state, { type: 'COMMAND_MOVE', targetPlayerId: 'p2', location: 15 }, 'p1')
    expect(cmdMove.error).toBeNull()
    const cmdEntry = cmdMove.state.eventLog[0]
    expect(cmdEntry.category).toBe('move')
    expect(cmdEntry.turnNumber).toBe(3)
    expect(cmdEntry.apCost).toBe(1)
    expect(cmdEntry.actorName).toBe('Cap')
    expect(cmdEntry.text).toMatch(/\(1,4\).*\(1,5\)/)

    // UNDO_ACTION cleanly restores prior eventLog without leaving phantom undo entries
    const logLenBeforeCmdMove = picked.state.eventLog.length
    const undone = applyGameAction(cmdMove.state, { type: 'UNDO_ACTION' }, 'p1')
    expect(undone.error).toBeNull()
    expect(undone.state.eventLog.length).toBe(logLenBeforeCmdMove)
    expect(undone.state.eventLog.some((e) => e.id === cmdEntry.id)).toBe(false)

    // END_TURN logs end-of-turn and hazard entries under the turn that just ended (3), then increments turnNumber to 4
    const ended = applyGameAction(undone.state, { type: 'END_TURN' }, 'p1', () => 0.001)
    expect(ended.error).toBeNull()
    expect(ended.state.turnNumber).toBe(4)
    const endedEntry = ended.state.eventLog.find((e) => /ended their turn/i.test(e.text))
    expect(endedEntry).toBeDefined()
    expect(endedEntry?.turnNumber).toBe(3)
    expect(endedEntry?.category).toBe('team')
    const hazardEntry = ended.state.eventLog.find((e) => e.category === 'hazard' && e.turnNumber === 3 && e.id !== extEntry.id)
    expect(hazardEntry).toBeDefined()
  })

  it('logs PLACE_VEHICLE under Setup (turn 0), SWAP_ROLE as team with 2 AP, and DRIVE_VEHICLE as move with AP cost', () => {
    const setupState = makeExpState([makePlayer('p1', 'Alex', { role: 'generalist' })])
    setupState.turnNumber = 1
    setupState.vehicles = { engineSpot: null, ambulanceSpot: null }
    const placedEng = applyGameAction(setupState, { type: 'PLACE_VEHICLE', vehicle: 'engine', spot: 'eng_br' }, 'p1')
    expect(placedEng.error).toBeNull()
    expect(placedEng.state.eventLog[0].turnNumber).toBe(0)
    expect(placedEng.state.eventLog[0].category).toBe('team')

    const placedAmb = applyGameAction(placedEng.state, { type: 'PLACE_VEHICLE', vehicle: 'ambulance', spot: 'amb_top' }, 'p1')
    expect(placedAmb.error).toBeNull()
    expect(placedAmb.state.eventLog[0].turnNumber).toBe(0)

    placedAmb.state.players[0].location = 59 // Engine bay (eng_br [59,69])
    placedAmb.state.players[0].ap = 6
    placedAmb.state.startedOnEngineBay = true
    placedAmb.state.turnActionTaken = false
    const swapped = applyGameAction(placedAmb.state, { type: 'SWAP_ROLE', role: 'driver' }, 'p1')
    expect(swapped.error).toBeNull()
    expect(swapped.state.eventLog[0].category).toBe('team')
    expect(swapped.state.eventLog[0].apCost).toBe(2)

    const driven = applyGameAction(swapped.state, { type: 'DRIVE_VEHICLE', vehicle: 'engine', spot: 'eng_tr' }, 'p1')
    expect(driven.error).toBeNull()
    expect(driven.state.eventLog[0].category).toBe('move')
    expect(driven.state.eventLog[0].apCost).toBe(2)
  })

  it('caps the event log at MAX_EVENT_LOG (250) keeping newest entries', () => {
    expect(MAX_EVENT_LOG).toBe(250)
    let state = makePlayingState([makePlayer('p1', 'Alex')])
    state.boundaries = {}
    state.hazards = {}
    state.players[0].location = 12
    for (let i = 0; i < 270; i++) {
      state.players[0].ap = 4
      const nextLoc = state.players[0].location === 12 ? 13 : 12
      const res = applyGameAction(state, { type: 'MOVE_PLAYER', location: nextLoc }, 'p1')
      expect(res.error).toBeNull()
      state = res.state
    }
    expect(state.eventLog.length).toBe(MAX_EVENT_LOG)
    expect(state.eventLog[0].category).toBe('move')
  })
})

describe('hazard probability analysis', () => {
  it('computes exact Family Game threat token supply and 48-cell probability partition', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    const risk = analyzeHazardRisk(state)

    expect(risk.totalThreatTokens).toBe(TOTAL_THREAT_MARKERS)
    expect(TOTAL_THREAT_MARKERS).toBe(33)
    expect(risk.activeFire).toBe(INITIAL_FIRE_CELLS.length)
    expect(risk.activeSmoke).toBe(0)
    expect(risk.remainingThreatTokens).toBe(23)
    expect(risk.supplyLow).toBe(false)
    expect(risk.supplyDepleted).toBe(false)
    expect(risk.totalTargets).toBe(48)
    expect(risk.directExplosionCount).toBe(10)
    expect(risk.hazmatChainCount).toBe(0)
    expect(risk.explosionCount).toBe(10)
    expect(risk.explosionCount + risk.ignitionCount + risk.newSmokeCount).toBe(48)
    expect(risk.hotSpotCount).toBe(0)
    expect(risk.hazmatCount).toBe(0)
  })

  it('detects flashover triggers, hazmat chains, hot spot flare-ups, and shockwave exposure', () => {
    const state = createInitialRoomState(
      'risk-exp',
      'Risk Exp',
      'solo',
      [makePlayer('p1', 'Alex', { role: 'generalist' })],
      () => 0.15,
      'beach',
      'experienced',
      'veteran',
    )
    state.phase = 'playing'
    state.boundaries = {}
    state.hazards = {
      22: 'fire',
      13: 'smoke',
      23: 'smoke',
      24: 'smoke',
    }
    state.hotSpots = [22, 33, 44]
    state.hotSpotReserve = 4
    state.hazmatCells = [24]
    state.players[0].location = 12 // directly north of fire at 22 -> hit by shockwave
    state.victims = state.victims.map((v) => ({ ...v, status: 'hidden', location: null, carriedBy: null, ledBy: null }))
    state.victims[0] = { ...state.victims[0], kind: 'man1', status: 'revealed', location: 25, carriedBy: null }

    const risk = analyzeHazardRisk(state)
    expect(risk.activeFire).toBe(1)
    expect(risk.activeSmoke).toBe(3)
    expect(risk.remainingThreatTokens).toBe(29)
    expect(risk.directExplosionCount).toBe(1)
    // Rolling 12 (empty next to fire 22 -> flashes 13 -> 23 -> 24), 13, 23, or 24 all trigger hazmat at 24
    expect(risk.hazmatChainCount).toBe(4)
    expect(risk.explosionCount).toBe(risk.directExplosionCount + risk.hazmatChainCount)
    expect(risk.explosionCount + risk.ignitionCount + risk.newSmokeCount).toBe(48)
    expect(risk.flashoverTriggerCount).toBeGreaterThan(0)
    expect(risk.hotSpotCount).toBe(3)
    expect(risk.hotSpotReserve).toBe(4)
    expect(risk.flareUpPct).toBe(Math.round((3 / 48) * 100))
    expect(risk.hazmatCount).toBe(1)
    expect(risk.exposedFirefighters).toContain('Alex')
    expect(risk.exposedVictimCount).toBe(1)
    expect(risk.highRiskCells[0].kind).toBe('hazmat-chain')
  })

  it('flags low and depleted threat token supplies and escalates riskLevel to critical', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.boundaries = {}
    state.hazards = {}
    // Place 29 smoke tokens -> 4 left (supplyLow)
    for (let i = 0; i < 29; i++) {
      const r = 1 + Math.floor(i / 8)
      const c = 1 + (i % 8)
      state.hazards[r * 10 + c] = 'smoke'
    }
    const low = analyzeHazardRisk(state)
    expect(low.remainingThreatTokens).toBe(4)
    expect(low.supplyLow).toBe(true)
    expect(low.supplyDepleted).toBe(false)
    expect(low.riskLevel).toBe('high')

    // Place 35 total hazards -> depleted with overflow 2 (critical)
    for (let i = 29; i < 35; i++) {
      const r = 1 + Math.floor(i / 8)
      const c = 1 + (i % 8)
      state.hazards[r * 10 + c] = 'smoke'
    }
    const depleted = analyzeHazardRisk(state)
    expect(depleted.remainingThreatTokens).toBe(0)
    expect(depleted.supplyOverflow).toBe(2)
    expect(depleted.supplyDepleted).toBe(true)
    expect(depleted.riskLevel).toBe('critical')
  })
})

describe('Urban Structures expansion', () => {
  function makeUrbanState(
    mapId: 'brownstone' | 'highrise' | 'classic',
    players: Player[],
    scenarios: import('./types').ScenarioId[] = [],
    difficulty: import('./types').Difficulty = 'veteran',
  ): RoomState {
    const state = createInitialRoomState(
      `urban-${mapId}`,
      'Urban Test',
      'solo',
      players,
      () => 0.25,
      mapId,
      'experienced',
      difficulty,
      undefined,
      scenarios,
    )
    state.phase = 'playing'
    return state
  }

  it('supports Structural Engineer Clear Hot Spot, Repair damaged wall, fire-free rule, and extinguish ban', () => {
    const state = makeUrbanState('classic', [makePlayer('p1', 'Eng', { role: 'engineer' })])
    state.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    state.players[0].location = 22
    state.players[0].ap = 6
    state.hazards = {}
    state.hotSpots = [22]
    state.hotSpotReserve = 2
    state.boundaries[boundaryKey(22, 23)] = {
      key: boundaryKey(22, 23),
      a: 22,
      b: 23,
      kind: 'wall',
      status: 1,
    }

    // Cannot extinguish fire or smoke
    state.hazards[12] = 'smoke'
    expect(applyGameAction(state, { type: 'EXTINGUISH', location: 12, full: false }, 'p1').error).toMatch(/Engineer/i)
    delete state.hazards[12]

    // Blocked when adjacent space has Fire
    state.hazards[12] = 'fire'
    expect(applyGameAction(state, { type: 'CLEAR_HOT_SPOT' }, 'p1').error).toMatch(/Fire/i)
    expect(applyGameAction(state, { type: 'REPAIR_WALL', key: boundaryKey(22, 23) }, 'p1').error).toMatch(/Fire/i)
    delete state.hazards[12]

    // Valid Clear Hot Spot (1 AP, returns marker to reserve)
    const cleared = applyGameAction(state, { type: 'CLEAR_HOT_SPOT' }, 'p1')
    expect(cleared.error).toBeNull()
    expect(cleared.state.players[0].ap).toBe(5)
    expect(cleared.state.hotSpots).not.toContain(22)
    expect(cleared.state.hotSpotReserve).toBe(3)

    // Valid Repair Wall (2 AP, damaged -> intact)
    const repaired = applyGameAction(cleared.state, { type: 'REPAIR_WALL', key: boundaryKey(22, 23) }, 'p1')
    expect(repaired.error).toBeNull()
    expect(repaired.state.players[0].ap).toBe(3)
    expect(repaired.state.boundaries[boundaryKey(22, 23)].status).toBe(0)
  })

  it('enforces Brownstone restricted strips, impassable shared party wall, and 4 AP opposite-side drive', () => {
    const state = makeUrbanState('brownstone', [makePlayer('p1', 'Alex', { role: 'generalist' })])
    state.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_top' } // eng_tl edge W, eng_tr edge E
    state.hazards = {}

    // Neighbor building cells (row 0 cols 1-8, row 7 cols 1-8) cannot be deployed into
    expect(applyGameAction(state, { type: 'PLACE_PLAYER', location: 3 }, 'p1').error).toBeTruthy()
    expect(applyGameAction(state, { type: 'PLACE_PLAYER', location: 74 }, 'p1').error).toBeTruthy()
    expect(applyGameAction(state, { type: 'PLACE_PLAYER', location: 10 }, 'p1').error).toBeNull()

    // Shared wall (south of 1..8) stays impassable even when destroyed
    const sharedKey = boundaryKey(1, 11)
    expect(state.boundaries[sharedKey].wallType).toBe('shared')
    state.boundaries[sharedKey].status = 2
    state.players[0].location = 11
    expect(applyGameAction(state, { type: 'MOVE_PLAYER', location: 1 }, 'p1').error).toBeTruthy()

    // Opposite-side vehicle drive (W -> E) costs 4 AP (distance 2)
    expect(getVehicleTrackDistance('engine', 'eng_tl', 'eng_tr', 'brownstone')).toBe(2)
    expect(getVehicleTrackDistance('engine', 'eng_tl', 'eng_bl', 'brownstone')).toBe(1)
    state.players[0].location = 10
    state.players[0].ap = 5
    const driven = applyGameAction(state, { type: 'DRIVE_VEHICLE', vehicle: 'engine', spot: 'eng_tr' }, 'p1')
    expect(driven.error).toBeNull()
    expect(driven.state.players[0].ap).toBe(1)
  })

  it('enforces High Rise vehicle rules, light/reinforced walls, elevator 2 AP, lobby transit, ladder move, and destroyed shaft', () => {
    const state = makeUrbanState('highrise', [makePlayer('p1', 'Alex', { role: 'generalist' })])
    state.hazards = {}

    // Skips Ambulance placement after placing Engine
    const placed = applyGameAction(state, { type: 'PLACE_VEHICLE', vehicle: 'engine', spot: 'eng_tl' }, 'p1')
    expect(placed.error).toBeNull()
    expect(placed.state.vehicles.ambulanceSpot).toBeNull()

    // Reinforced wall cannot be damaged
    const reinfKey = boundaryKey(24, 25)
    expect(placed.state.boundaries[reinfKey].wallType).toBe('reinforced')
    placed.state.players[0].location = 24
    placed.state.players[0].ap = 6
    expect(applyGameAction(placed.state, { type: 'DAMAGE_WALL', key: reinfKey }, 'p1').error).toMatch(/Reinforced/i)

    // Light wall breaks in 1 hit
    const lightKey = boundaryKey(11, 21)
    expect(placed.state.boundaries[lightKey].wallType).toBe('light')
    placed.state.players[0].location = 11
    const brokeLight = applyGameAction(placed.state, { type: 'DAMAGE_WALL', key: lightKey }, 'p1')
    expect(brokeLight.error).toBeNull()
    expect(brokeLight.state.boundaries[lightKey].status).toBe(2)

    // Elevator door costs 2 AP; closing door while carrying victim rescues immediately
    const elevKey = boundaryKey(25, 26)
    brokeLight.state.boundaries[elevKey].status = 1 // open on floor
    brokeLight.state.players[0].location = 25
    brokeLight.state.players[0].ap = 6
    brokeLight.state.victims[0] = {
      ...brokeLight.state.victims[0],
      kind: 'woman1',
      status: 'revealed',
      location: 25,
      carriedBy: 'p1',
    }
    brokeLight.state.players[0].carriedVictimId = 0
    const closedElev = applyGameAction(brokeLight.state, { type: 'TOGGLE_DOOR', key: elevKey }, 'p1')
    expect(closedElev.error).toBeNull()
    expect(closedElev.state.players[0].ap).toBe(4)
    expect(closedElev.state.boundaries[elevKey].status).toBe(0)
    expect(countRescued(closedElev.state)).toBe(1)

    // Lobby Transit from closed Lobby elevator (25) to any Engine parking space costs 2 AP
    const transit = applyGameAction(closedElev.state, { type: 'LOBBY_TRANSIT', location: 3 }, 'p1')
    expect(transit.error).toBeNull()
    expect(transit.state.players[0].location).toBe(3)
    expect(transit.state.players[0].ap).toBe(2)

    // Ladder Move through breached exterior wall next to Engine bay (3 <-> 13)
    transit.state.boundaries[boundaryKey(3, 13)].status = 2
    const climbed = applyGameAction(transit.state, { type: 'LADDER_MOVE', location: 13 }, 'p1')
    expect(climbed.error).toBeNull()
    expect(climbed.state.players[0].location).toBe(13)
    expect(climbed.state.players[0].ap).toBe(0)
  })

  it('matches High Rise photo wall/door layout and Fire Engine-only bays', () => {
    const state = makeUrbanState('highrise', [makePlayer('p1', 'Alex', { role: 'generalist' })])
    state.hazards = {}

    // 4 Fire Engine bays, zero overlaps, NO Ambulance spots
    const engSpots = getEngineSpotsForMap('highrise')
    expect(engSpots.map((s) => ({ q: s.quadrant, cells: s.cells }))).toEqual([
      { q: 0, cells: [3, 4] },
      { q: 1, cells: [29, 39] },
      { q: 2, cells: [75, 76] },
      { q: 3, cells: [40, 50] },
    ])
    expect(getAmbulanceSpotsForMap('highrise')).toEqual([])
    const allCells = engSpots.flatMap((s) => s.cells)
    expect(new Set(allCells).size).toBe(8)

    // Photo-verified wall/door fixes:
    expect(state.boundaries[boundaryKey(36, 46)]).toBeUndefined() // open red lobby passage
    expect(state.boundaries[boundaryKey(31, 41)]?.kind).toBe('wall')
    expect(state.boundaries[boundaryKey(31, 41)]?.wallType).toBeUndefined() // standard, not light
    expect(state.boundaries[boundaryKey(53, 63)]?.kind).toBe('wall')
    expect(state.boundaries[boundaryKey(53, 63)]?.wallType).toBe('light') // added light wall
    expect(state.boundaries[boundaryKey(61, 62)]).toBeUndefined() // removed extra light wall
    expect(state.boundaries[boundaryKey(46, 47)]?.kind).toBe('door') // SE lobby doorway at 46
    expect(state.boundaries[boundaryKey(56, 57)]?.kind).toBe('wall') // regular wall at 56
  })

  it('rescues unattended victims and removes carried/floor hazmat when closing High Rise elevator', () => {
    const state = makeUrbanState('highrise', [makePlayer('p1', 'Alex', { role: 'generalist' })])
    state.hazards = {}
    state.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: null }
    const elevKey = boundaryKey(25, 26)
    state.boundaries[elevKey].status = 1 // open at High Rise floor
    state.players[0].location = 25
    state.players[0].ap = 6
    state.players[0].carriedHazmat = true
    state.hazmatCells = [25]
    state.victims[0] = {
      ...state.victims[0],
      kind: 'woman1',
      status: 'revealed',
      location: 25,
      carriedBy: null,
      ledBy: null,
    }
    const prevRetrieved = state.hazmatsRetrieved ?? 0

    const closed = applyGameAction(state, { type: 'TOGGLE_DOOR', key: elevKey }, 'p1')
    expect(closed.error).toBeNull()
    expect(countRescued(closed.state)).toBe(1)
    expect(closed.state.players[0].carriedHazmat).toBe(false)
    expect(closed.state.hazmatCells).not.toContain(25)
    expect(closed.state.hazmatsRetrieved).toBe(prevRetrieved + 2)
  })

  it('distinguishes open-cab knock down vs closed-lobby return when an elevator door is destroyed', () => {
    // Open elevator door: knocks down firefighter, loses carried victim & ground victim, removes hazmat
    const openState = makeUrbanState('highrise', [makePlayer('p1', 'Alex', { role: 'generalist' })])
    openState.hazards = {}
    openState.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: null }
    const elevKey = boundaryKey(25, 26)
    openState.boundaries[elevKey].status = 1 // open
    openState.players[0].location = 25
    openState.players[0].carriedVictimId = 0
    openState.players[0].carriedHazmat = true
    openState.hazmatCells = [25]
    openState.victims[0] = { ...openState.victims[0], kind: 'man1', status: 'revealed', location: 25, carriedBy: 'p1', ledBy: null }
    openState.victims[1] = { ...openState.victims[1], kind: 'woman1', status: 'revealed', location: 25, carriedBy: null, ledBy: null }

    resolveExplosion(openState, 26)
    expect(openState.destroyedElevators).toContain(25)
    expect(openState.players[0].location).toBe(3)
    expect(openState.players[0].carriedVictimId).toBeNull()
    expect(openState.players[0].carriedHazmat).toBe(false)
    expect(openState.hazmatCells).not.toContain(25)
    expect(countLost(openState)).toBe(2)

    // Closed elevator door (waiting in Lobby): firefighter returned safely to Engine without losing carried victim/hazmat
    const closedState = makeUrbanState('highrise', [makePlayer('p2', 'Bea', { role: 'generalist' })])
    closedState.hazards = {}
    closedState.vehicles = { engineSpot: 'eng_br', ambulanceSpot: null }
    closedState.boundaries[elevKey].status = 0 // closed -> in Lobby
    closedState.players[0].location = 25
    closedState.players[0].inLobby = true
    closedState.players[0].carriedVictimId = 0
    closedState.players[0].carriedHazmat = true
    closedState.victims[0] = { ...closedState.victims[0], kind: 'man1', status: 'revealed', location: 25, carriedBy: 'p2', ledBy: null }

    resolveExplosion(closedState, 26)
    expect(closedState.destroyedElevators).toContain(25)
    expect(closedState.players[0].location).toBe(75)
    expect(closedState.players[0].inLobby).toBe(false)
    expect(closedState.players[0].carriedVictimId).toBe(0)
    expect(closedState.players[0].carriedHazmat).toBe(true)
    expect(countLost(closedState)).toBe(0)
  })

  it('enforces all 8 optional Urban Structures scenarios', () => {
    // 1. A Lone Engine Company: Crew Change blocked
    const lone = makeUrbanState(
      'classic',
      [makePlayer('p1', 'A', { role: 'generalist' }), makePlayer('p2', 'B', { role: 'cafs' })],
      ['lone_engine'],
    )
    lone.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    lone.players[0].location = 2
    lone.startedOnEngineBay = true
    expect(applyGameAction(lone, { type: 'SWAP_ROLE', role: 'rescue' }, 'p1').error).toMatch(/Lone Engine/i)

    // 2. Unmarked Hazards: starts with 0 hazmats
    const unmarked = makeUrbanState('classic', [makePlayer('p1', 'A', { role: 'generalist' })], ['unmarked_hazards'])
    expect(unmarked.hazmatCells.length).toBe(0)

    // 3. Overtaking an Arsonist: starts with 6 hazmats; rescuing 7 victims requires 3 hazmats too
    const arsonist = makeUrbanState('classic', [makePlayer('p1', 'A', { role: 'generalist' })], ['overtaking_arsonist'])
    expect(arsonist.hazmatCells.length).toBe(6)
    arsonist.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    arsonist.victims = arsonist.victims.map((v, idx) =>
      idx < 7 ? { ...v, status: 'saved', location: null, carriedBy: null } : { ...v, status: 'hidden', location: null },
    )
    arsonist.hazmatsRetrieved = 2
    arsonist.boundaries = {}
    arsonist.hazards = {}
    arsonist.players[0].location = 14
    arsonist.players[0].carriedHazmat = true
    const movedOut = applyGameAction(arsonist, { type: 'MOVE_PLAYER', location: 4 }, 'p1')
    expect(movedOut.error).toBeNull()
    expect(movedOut.state.hazmatsRetrieved).toBe(3)
    expect(movedOut.state.outcome).toBe('won')

    // 4. Murphy Strikes: Deck Gun disabled
    const murphy = makeUrbanState('classic', [makePlayer('p1', 'A', { role: 'driver' })], ['murphy_strikes'])
    murphy.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    murphy.players[0].location = 2
    expect(applyGameAction(murphy, { type: 'ROLL_DECK_GUN' }, 'p1').error).toMatch(/Murphy Strikes/i)

    // 5. The Original Hero: forces Heroic difficulty
    const hero = makeUrbanState('classic', [makePlayer('p1', 'A', { role: 'generalist' })], ['original_hero'], 'recruit')
    expect(hero.difficulty).toBe('heroic')

    // 6. A Friend in Need: Medic can treat knocked-down teammate in smoke/clear space
    const fin = makeUrbanState(
      'classic',
      [makePlayer('p1', 'Med', { role: 'paramedic' }), makePlayer('p2', 'Down', { role: 'generalist' })],
      ['friend_in_need'],
    )
    fin.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    fin.hazards = {}
    fin.players[0].location = 22
    fin.players[1].location = 22
    fin.players[1].knockedDown = true
    const treated = applyGameAction(fin, { type: 'TREAT_PLAYER', targetPlayerId: 'p2' }, 'p1')
    expect(treated.error).toBeNull()
    expect(treated.state.players[1].knockedDown).toBe(false)

    // 7. A Hotter Spot: Advance Fire rolling onto a Hot Spot places Fire directly
    const hotter = makeUrbanState('classic', [makePlayer('p1', 'A', { role: 'generalist' })], ['hotter_spot'])
    hotter.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    hotter.boundaries = {}
    hotter.hazards = {}
    hotter.hotSpots = [11] // cell 11 = index 0 of 48 interior cells (rng = 0.001)
    hotter.players[0].location = 1
    let hotterRoll = 0
    const hotterEnd = applyGameAction(hotter, { type: 'END_TURN' }, 'p1', () => (hotterRoll++ === 0 ? 0.001 : 0.99))
    expect(hotterEnd.error).toBeNull()
    expect(hotterEnd.state.hazards[11]).toBe('fire')

    // 8. Save the Structure: 0 POIs, 0 hazmats, 18 hot spots (Veteran), clearing last hot spot wins
    const save = makeUrbanState('classic', [makePlayer('p1', 'Eng', { role: 'engineer' })], ['save_structure'], 'veteran')
    expect(save.hazmatCells.length).toBe(0)
    expect(save.hotSpots.length).toBe(18)
    expect(save.hotSpotReserve).toBe(0)
    save.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    save.hazards = {}
    save.hotSpots = [22]
    save.players[0].location = 22
    save.players[0].ap = 4
    const won = applyGameAction(save, { type: 'CLEAR_HOT_SPOT' }, 'p1')
    expect(won.error).toBeNull()
    expect(won.state.outcome).toBe('won')
  })
})

describe('step-by-step resolution playback', () => {
  it('records Family setup steps whose final snapshot matches authoritative initial state', () => {
    const state = createInitialRoomState(
      'steps-fam',
      'Steps Fam',
      'solo',
      [makePlayer('p1', 'Alex')],
      () => 0.3,
      'classic',
      'family',
      'veteran',
    )
    expect(state.setupSteps).toBeTruthy()
    const steps = state.setupSteps!.steps
    expect(steps.some((s) => s.phase === 'setup_fire')).toBe(true)
    expect(steps.some((s) => s.phase === 'setup_poi')).toBe(true)
    const last = steps[steps.length - 1]
    expect(last.snapshot.hazards).toEqual(state.hazards)
    const activePois = state.victims.filter((v) => v.status === 'unrevealed').map((v) => v.location)
    const snapPois = last.snapshot.victims.filter((v) => v.status === 'unrevealed').map((v) => v.location)
    expect(snapPois).toEqual(activePois)
  })

  it('records Experienced setup explosions, hazmats, POIs, and hot spots matching final state', () => {
    const state = createInitialRoomState(
      'steps-exp',
      'Steps Exp',
      'solo',
      [makePlayer('p1', 'Alex', { role: 'generalist' })],
      () => 0.2,
      'classic',
      'experienced',
      'veteran',
    )
    expect(state.setupSteps).toBeTruthy()
    const steps = state.setupSteps!.steps
    expect(steps.some((s) => s.phase === 'setup_explosion')).toBe(true)
    expect(steps.some((s) => s.phase === 'setup_hazmat')).toBe(true)
    expect(steps.some((s) => s.phase === 'setup_poi')).toBe(true)
    expect(steps.some((s) => s.phase === 'setup_hotspot')).toBe(true)
    const last = steps[steps.length - 1]
    expect(last.snapshot.hazards).toEqual(state.hazards)
    expect(last.snapshot.hotSpots).toEqual(state.hotSpots)
    expect(last.snapshot.hazmatCells).toEqual(state.hazmatCells)
    expect(last.snapshot.hotSpotReserve).toBe(state.hotSpotReserve)
  })

  it('records END_TURN explosion, flashover, hazmat chain, knockdown, and POI replenish steps', () => {
    const state = createInitialRoomState(
      'steps-turn',
      'Steps Turn',
      'solo',
      [makePlayer('p1', 'Alex', { role: 'generalist' })],
      () => 0.25,
      'classic',
      'experienced',
      'veteran',
    )
    state.phase = 'playing'
    state.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    state.boundaries = {}
    state.hazards = {
      11: 'fire', // index 0 -> rolls explosion
      12: 'smoke', // flashover adjacent to 11
    }
    state.hazmatCells = [12] // detonates when flashover ignites 12
    state.hotSpots = []
    state.hotSpotReserve = 3
    state.players[0].location = 1 // safe exterior start
    state.victims = state.victims.map((v, idx) =>
      idx < 2 ? { ...v, status: 'unrevealed', location: 33 + idx, carriedBy: null } : { ...v, status: 'hidden', location: null },
    )

    const result = applyGameAction(state, { type: 'END_TURN' }, 'p1', () => 0.001)
    expect(result.error).toBeNull()
    expect(result.resolutionSteps).toBeTruthy()
    const steps = result.resolutionSteps!.steps
    const phases = steps.map((s) => s.phase)
    expect(phases).toContain('explosion')
    expect(phases).toContain('hazmat_blast')
    expect(phases.some((p) => p === 'poi_spawn' || p === 'poi_redirect')).toBe(true)

    const last = steps[steps.length - 1]
    expect(last.snapshot.hazards).toEqual(result.state.hazards)
    expect(last.snapshot.hazmatCells).toEqual(result.state.hazmatCells)
    expect(last.snapshot.hotSpots).toEqual(result.state.hotSpots)
    expect(last.snapshot.hotSpotReserve).toBe(result.state.hotSpotReserve)
  })
})

describe('solo squad management (1 to 6 firefighters)', () => {
  const defaultProfile = { displayName: 'Captain Sam', avatar: AVATAR_OPTIONS[0].src }

  it('clamps squad size between 1 and 6', () => {
    expect(clampSoloSquadSize(0)).toBe(1)
    expect(clampSoloSquadSize(-5)).toBe(1)
    expect(clampSoloSquadSize(Number.NaN)).toBe(1)
    expect(clampSoloSquadSize(3)).toBe(3)
    expect(clampSoloSquadSize(6)).toBe(6)
    expect(clampSoloSquadSize(9)).toBe(6)
  })

  it('scales squad up to 6 preserving custom names/roles and down to 3 cleanly', () => {
    const start = buildSoloPlayers([], 2, 'experienced', defaultProfile)
    expect(start).toHaveLength(2)
    expect(start[0].name).toBe('Captain Sam')
    expect(start[0].role).toBe(AVATAR_OPTIONS[0].id)

    const renamed = updateSoloPlayerSeat(
      start,
      start[1].id,
      { name: 'Elena Vance', avatar: AVATAR_OPTIONS[3].src },
      'experienced',
    )
    expect(renamed.rejectedDuplicate).toBe(false)

    const six = buildSoloPlayers(renamed.players, 6, 'experienced', defaultProfile)
    expect(six).toHaveLength(6)
    expect(six[0].name).toBe('Captain Sam')
    expect(six[1].name).toBe('Elena Vance')
    expect(six[1].role).toBe(AVATAR_OPTIONS[3].id)
    const uniqueRoles = new Set(six.map((p) => p.role))
    expect(uniqueRoles.size).toBe(6)

    const three = buildSoloPlayers(six, 3, 'experienced', defaultProfile)
    expect(three).toHaveLength(3)
    expect(three[1].name).toBe('Elena Vance')
    expect(three[2].id).toBe('solo-3')
  })

  it('deduplicates roles when switching to Experienced mode while keeping first seat role', () => {
    const fam = [
      makePlayer('solo-1', 'Lead', { avatar: AVATAR_OPTIONS[1].src, role: AVATAR_OPTIONS[1].id }),
      makePlayer('solo-2', 'Backup', { avatar: AVATAR_OPTIONS[1].src, role: AVATAR_OPTIONS[1].id }),
      makePlayer('solo-3', 'Third', { avatar: AVATAR_OPTIONS[1].src, role: AVATAR_OPTIONS[1].id }),
    ]
    const deduped = deduplicatePlayersForExperienced(fam)
    expect(deduped[0].role).toBe(AVATAR_OPTIONS[1].id)
    expect(new Set(deduped.map((p) => p.role)).size).toBe(3)
  })

  it('rejects duplicate roles in Experienced mode and allows them in Family mode', () => {
    const exp = buildSoloPlayers([], 3, 'experienced', defaultProfile)
    const takenForSeat2 = getSoloSeatTakenRoles(exp, exp[1].id)
    expect(takenForSeat2.has(exp[0].role!)).toBe(true)
    expect(takenForSeat2.has(exp[2].role!)).toBe(true)
    expect(takenForSeat2.has(exp[1].role!)).toBe(false)

    const rejected = updateSoloPlayerSeat(
      exp,
      exp[1].id,
      { avatar: exp[0].avatar },
      'experienced',
    )
    expect(rejected.rejectedDuplicate).toBe(true)
    expect(rejected.players[1].role).toBe(exp[1].role)

    const fam = buildSoloPlayers([], 2, 'family', defaultProfile)
    const allowed = updateSoloPlayerSeat(
      fam,
      fam[1].id,
      { avatar: fam[0].avatar },
      'family',
    )
    expect(allowed.rejectedDuplicate).toBe(false)
    expect(allowed.players[1].avatar).toBe(fam[0].avatar)
  })

  it('scales Experienced Hot Spots across 1–2, 3, and 6 solo players', () => {
    const two = createInitialRoomState(
      'hs-2',
      'HS 2',
      'solo',
      buildSoloPlayers([], 2, 'experienced', defaultProfile),
      () => 0.31,
      'classic',
      'experienced',
      'recruit',
    )
    const three = createInitialRoomState(
      'hs-3',
      'HS 3',
      'solo',
      buildSoloPlayers([], 3, 'experienced', defaultProfile),
      () => 0.31,
      'classic',
      'experienced',
      'recruit',
    )
    const six = createInitialRoomState(
      'hs-6',
      'HS 6',
      'solo',
      buildSoloPlayers([], 6, 'experienced', defaultProfile),
      () => 0.31,
      'classic',
      'experienced',
      'recruit',
    )
    expect(three.hotSpots.length + (three.hotSpotReserve ?? 0)).toBeGreaterThanOrEqual(
      two.hotSpots.length + (two.hotSpotReserve ?? 0),
    )
    expect(six.hotSpots.length + (six.hotSpotReserve ?? 0)).toBeGreaterThanOrEqual(
      three.hotSpots.length + (three.hotSpotReserve ?? 0),
    )
    // Recruit starts with 3 initial explosion Hot Spots + 0 extra + 6 reserve (+0 for 1–2, +2 for 3, +3 for 4–6)
    expect(two.hotSpots.length).toBe(3)
    expect(three.hotSpots.length).toBe(5)
    expect(six.hotSpots.length).toBe(6)
    const totalPlacedAndReserve = (r: RoomState) => r.hotSpots.length + (r.hotSpotReserve ?? 0)
    expect(totalPlacedAndReserve(two)).toBe(9)
    expect(totalPlacedAndReserve(three)).toBe(11)
    expect(totalPlacedAndReserve(six)).toBe(12)
  })

  it('cycles turns cleanly across all 6 solo seats', () => {
    const players = buildSoloPlayers([], 6, 'family', defaultProfile)
    const state = makePlayingState(players, () => 0.99, 'classic')
    state.hazards = {}
    state.boundaries = {}
    state.victims = state.victims.map((v) => ({ ...v, status: 'hidden', location: null, carriedBy: null }))
    for (let i = 0; i < 6; i++) {
      state.players[i].location = 1 + i
    }

    let current = state
    for (let step = 1; step <= 6; step++) {
      const activeId = current.players[current.currentPlayerIndex].id
      const roll = ((step - 1) * 0.14 + 0.05) % 1
      const res = applyGameAction(current, { type: 'END_TURN' }, activeId, () => roll)
      expect(res.error).toBeNull()
      current = res.state
      expect(current.outcome).toBeNull()
      expect(current.currentPlayerIndex).toBe(step % 6)
    }
  })
})

describe('Fire Phase announcement summary and cell labels', () => {
  it('identifies explosive phases and maps crisp cell badges', () => {
    expect(isExplosivePhase('explosion')).toBe(true)
    expect(isExplosivePhase('hazmat_blast')).toBe(true)
    expect(isExplosivePhase('elevator_destroyed')).toBe(true)
    expect(isExplosivePhase('setup_explosion')).toBe(true)
    expect(isExplosivePhase('smoke')).toBe(false)
    expect(isExplosivePhase('flashover')).toBe(false)

    expect(getStepCellBadgeLabel('explosion')).toBe('BLAST')
    expect(getStepCellBadgeLabel('hazmat_blast')).toBe('HAZMAT')
    expect(getStepCellBadgeLabel('flashover')).toBe('FLASH')
    expect(getStepCellBadgeLabel('knockdown')).toBe('DOWN')
    expect(getStepCellBadgeLabel('smoke')).toBe('SMOKE')
    expect(getStepCellBadgeLabel('poi_spawn')).toBe('POI')
  })

  it('orders event chips by severity and aggregates affected cells from END_TURN', () => {
    const state = createInitialRoomState(
      'fp-sum',
      'FP Summary',
      'solo',
      [makePlayer('p1', 'Alex', { role: 'generalist' })],
      () => 0.25,
      'classic',
      'experienced',
      'veteran',
    )
    state.phase = 'playing'
    state.vehicles = { engineSpot: 'eng_tl', ambulanceSpot: 'amb_bottom' }
    state.boundaries = {}
    state.hazards = { 11: 'fire', 12: 'smoke' }
    state.hazmatCells = [12]
    state.hotSpots = []
    state.hotSpotReserve = 3
    state.players[0].location = 1
    state.victims = state.victims.map((v, idx) =>
      idx < 2 ? { ...v, status: 'unrevealed', location: 33 + idx, carriedBy: null } : { ...v, status: 'hidden', location: null },
    )

    const result = applyGameAction(state, { type: 'END_TURN' }, 'p1', () => 0.001)
    expect(result.error).toBeNull()
    const summary = summarizeFirePhase(result.resolutionSteps)
    expect(summary.hasExplosion).toBe(true)
    expect(summary.totalEvents).toBeGreaterThan(0)
    expect(summary.chips[0].kind).toBe('explosion')
    expect(summary.chips.some((c) => c.kind === 'hazmat_blast')).toBe(true)
    expect(summary.chips.every((c) => c.count > 0)).toBe(true)
    expect(summary.headline).toMatch(/Explosion/i)
  })

  it('returns a quiet summary when no hazard steps occur', () => {
    const quiet = summarizeFirePhase(null)
    expect(quiet.totalEvents).toBe(0)
    expect(quiet.hasExplosion).toBe(false)
    expect(quiet.chips).toEqual([])
  })
})

describe('POI Phase announcement helper', () => {
  function makePoiStep(
    id: string,
    phase: ResolutionStep['phase'],
    focusCell: number,
  ): ResolutionStep {
    return {
      id,
      phase,
      title: phase,
      narration: phase,
      severity: 'info',
      focusCells: [focusCell],
      snapshot: {
        hazards: {},
        boundaries: {},
        hotSpots: [],
        hotSpotReserve: 0,
        hazmatCells: [],
        victims: [],
        players: [],
        destroyedElevators: [],
      },
    }
  }

  function makeSequence(steps: ResolutionStep[]): ResolutionSequence {
    return {
      id: 'poi-seq',
      kind: 'turn_resolution',
      turnNumber: 2,
      steps,
    }
  }

  it('reports POIs disabled in Save the Structure scenario', () => {
    const room = makePlayingState([makePlayer('p1', 'Alex')])
    room.scenarios = ['save_structure']
    const info = buildPoiPhaseAnnouncement(makeSequence([makePoiStep('s1', 'poi_spawn', 22)]), room)
    expect(info.subtitle).toBe('POIs disabled in Save the Structure')
    expect(info.spawnedCount).toBe(0)
    expect(info.redirectedCount).toBe(0)
  })

  it('counts spawned and redirected POIs cleanly', () => {
    const room = makePlayingState([makePlayer('p1', 'Alex')])
    const single = buildPoiPhaseAnnouncement(makeSequence([makePoiStep('s1', 'poi_spawn', 22)]), room)
    expect(single.subtitle).toBe('1 new POI placed')
    expect(single.spawnedCount).toBe(1)
    expect(single.redirectedCount).toBe(0)

    const mixed = buildPoiPhaseAnnouncement(
      makeSequence([
        makePoiStep('s1', 'poi_spawn', 22),
        makePoiStep('s2', 'poi_redirect', 34),
      ]),
      room,
    )
    expect(mixed.subtitle).toBe('2 new POIs placed (1 redirected away from hazard)')
    expect(mixed.spawnedCount).toBe(2)
    expect(mixed.redirectedCount).toBe(1)
  })

  it('notes when all 3 POIs are already active', () => {
    const room = makePlayingState([makePlayer('p1', 'Alex')])
    room.victims = room.victims.map((v, idx) =>
      idx < 3
        ? { ...v, status: 'unrevealed', location: 21 + idx, carriedBy: null }
        : { ...v, status: 'hidden', location: null, carriedBy: null },
    )
    const info = buildPoiPhaseAnnouncement(makeSequence([]), room)
    expect(info.subtitle).toBe('All 3 POIs active — none needed')
    expect(info.spawnedCount).toBe(0)
  })

  it('notes when no unrevealed POIs remain in supply', () => {
    const room = makePlayingState([makePlayer('p1', 'Alex')])
    room.victims = room.victims.map((v, idx) =>
      idx < 2
        ? { ...v, status: 'unrevealed', location: 21 + idx, carriedBy: null }
        : { ...v, status: 'saved', location: null, carriedBy: null },
    )
    const info = buildPoiPhaseAnnouncement(makeSequence([]), room)
    expect(info.subtitle).toBe('No unrevealed POIs left in supply')
    expect(info.spawnedCount).toBe(0)
  })

  it('falls back to a neutral note when fewer than 3 are active and no spawn occurred', () => {
    const room = makePlayingState([makePlayer('p1', 'Alex')])
    room.victims = room.victims.map((v, idx) =>
      idx < 2
        ? { ...v, status: 'unrevealed', location: 21 + idx, carriedBy: null }
        : { ...v, status: 'hidden', location: null, carriedBy: null },
    )
    const info = buildPoiPhaseAnnouncement(makeSequence([]), room)
    expect(info.subtitle).toBe('No new POIs needed')
    expect(info.spawnedCount).toBe(0)
  })
})

describe('step playback preference defaults and migration', () => {
  function withMockLocalStorage(run: (store: Map<string, string>) => void): void {
    const store = new Map<string, string>()
    const prev = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, String(value))
        },
        removeItem: (key: string) => {
          store.delete(key)
        },
      },
    })
    try {
      run(store)
    } finally {
      if (prev) {
        Object.defineProperty(globalThis, 'localStorage', prev)
      } else {
        delete (globalThis as { localStorage?: unknown }).localStorage
      }
    }
  }

  it('defaults to manual stepping ({ autoPlay: false, speed: 1, diceAutoDismiss: false }) when unset', () => {
    withMockLocalStorage(() => {
      expect(loadStepPlaybackPrefs()).toEqual({ autoPlay: false, speed: 1, diceAutoDismiss: false })
    })
  })

  it('removes legacy v1 preference once and resets to manual mode', () => {
    withMockLocalStorage((store) => {
      store.set('hotspot.stepPlayback.v1', JSON.stringify({ autoPlay: true, speed: 2 }))
      expect(loadStepPlaybackPrefs()).toEqual({ autoPlay: false, speed: 1, diceAutoDismiss: false })
      expect(store.has('hotspot.stepPlayback.v1')).toBe(false)
    })
  })

  it('persists explicit v2 preference updates cleanly', () => {
    withMockLocalStorage((store) => {
      saveStepPlaybackPrefs({ autoPlay: true, speed: 0.5, diceAutoDismiss: true })
      expect(store.has('hotspot.stepPlayback.v2')).toBe(true)
      expect(loadStepPlaybackPrefs()).toEqual({ autoPlay: true, speed: 0.5, diceAutoDismiss: true })

      saveStepPlaybackPrefs({ autoPlay: false, speed: 2, diceAutoDismiss: false })
      expect(loadStepPlaybackPrefs()).toEqual({ autoPlay: false, speed: 2, diceAutoDismiss: false })
    })
  })
})

describe('game sessions compaction, summaries, and multiplayer restore', () => {
  it('sanitizes session titles and builds sensible defaults', () => {
    expect(sanitizeSessionTitle('   ', 'Fallback Title')).toBe('Fallback Title')
    expect(sanitizeSessionTitle('A'.repeat(90))).toHaveLength(60)

    const soloFam = makePlayingState([makePlayer('p1', 'Alex')], () => 0.1, 'classic')
    expect(buildDefaultSessionTitle(soloFam)).toMatch(/Family/)

    const soloExp = createInitialRoomState(
      'solo-exp',
      'Solo Mission',
      'solo',
      [makePlayer('p1', 'Alex')],
      () => 0.1,
      'beach',
      'experienced',
      'heroic',
    )
    expect(buildDefaultSessionTitle(soloExp)).toMatch(/Heroic/)

    const mp = createInitialRoomState('mp-9', 'Friday Squad', 'multiplayer', [])
    expect(buildDefaultSessionTitle(mp)).toBe('Friday Squad')
  })

  it('compacts rooms without undefined values or transient blobs and rehydrates numeric hazard keys', () => {
    const room = makePlayingState([makePlayer('p1', 'Alex')])
    room.hazards = { 11: 'fire', 22: 'smoke' }
    room.undoStack = [
      {
        players: room.players,
        boundaries: {},
        hazards: {},
        victims: [],
        lastTurnEffects: { smoke: [], ignited: [], flashover: [], explosion: null },
        lastExplosionCell: null,
      },
    ]
    room.eventLog = Array.from({ length: 120 }, (_, i) => ({
      id: `evt-${i}`,
      text: `Event ${i}`,
      severity: 'info',
      timestamp: 1000 + i,
    }))
    room.chatMessages = Array.from({ length: 90 }, (_, i) => ({
      id: `msg-${i}`,
      playerId: 'p1',
      senderName: 'Alex',
      avatar: '/images/tokens/generalist.jpg',
      text: `Chat ${i}`,
      timestamp: 2000 + i,
    }))

    const compact = compactRoomForStorage(room)
    expect('undoStack' in compact).toBe(false)
    expect('setupSteps' in compact).toBe(false)
    expect(compact.eventLog).toHaveLength(MAX_SAVED_EVENT_LOG)
    expect(compact.chatMessages).toHaveLength(MAX_SAVED_CHAT_MESSAGES)
    expect(JSON.stringify(compact)).not.toContain('undefined')

    const hydrated = hydrateRoomFromSnapshot(compact)
    expect(hydrated.hazards[11]).toBe('fire')
    expect(hydrated.hazards[22]).toBe('smoke')
    expect(hydrated.undoStack).toEqual([])
    expect(hydrated.setupSteps).toBeNull()
  })

  it('builds accurate session summary payloads including win/loss outcomes', () => {
    const room = makePlayingState([makePlayer('p1', 'Alex')])
    room.turnNumber = 7
    room.phase = 'finished'
    room.outcome = 'won'
    const summary = buildSessionSummaryPayload(room, 'uid-123', 'Big Rescue')
    expect(summary.ownerId).toBe('uid-123')
    expect(summary.title).toBe('Big Rescue')
    expect(summary.phase).toBe('finished')
    expect(summary.outcome).toBe('won')
    expect(summary.turnNumber).toBe(7)
    expect(summary.playerCount).toBe(1)
  })

  it('validates restored multiplayer rooms strictly and resets player connections to false', () => {
    const mp = createInitialRoomState('room-abc', 'Harbor Night', 'multiplayer', [
      makePlayer('p-1', 'Alex', { connected: true }),
      makePlayer('p-2', 'Blair', { connected: true }),
    ])
    mp.phase = 'playing'
    const compact = compactRoomForStorage(mp)

    expect(sanitizeRestoredMultiplayerRoom('bad room id!', compact)).toBeNull()
    expect(sanitizeRestoredMultiplayerRoom('room-abc', { ...compact, mode: 'solo' })).toBeNull()
    expect(
      sanitizeRestoredMultiplayerRoom('room-abc', {
        ...compact,
        players: Array.from({ length: 7 }, (_, i) => makePlayer(`p-${i}`, `P${i}`)),
      }),
    ).toBeNull()

    const restored = sanitizeRestoredMultiplayerRoom('room-abc', compact)
    expect(restored).not.toBeNull()
    expect(restored?.id).toBe('room-abc')
    expect(restored?.phase).toBe('playing')
    expect(restored?.players.every((p) => p.connected === false)).toBe(true)
  })

  it('computes carry move AP costs and bonus AP budgets accurately', () => {
    const room = createInitialRoomState('ap-check', 'AP Check', 'solo', [
      makePlayer('p1', 'Alex', { role: 'rescue' }),
      makePlayer('p2', 'Blair', { role: 'cafs' }),
    ])
    room.ruleset = 'experienced'
    room.phase = 'playing'
    const p1 = room.players[0]
    const p2 = room.players[1]
    p1.ap = 0
    p1.bonusMoveAp = 3
    p2.ap = 0
    p2.bonusExtinguishAp = 3

    expect(getMoveApCost(room, p1)).toBe(1)
    expect(getMoveBudget(room, p1)).toBe(3)
    expect(getExtinguishBudget(room, p2)).toBe(3)

    // Untreated victim costs 2 AP to move
    room.victims.push({
      id: 901,
      kind: 'man1',
      location: 11,
      status: 'revealed',
      treated: false,
      carriedBy: p1.id,
      ledBy: null,
    })
    p1.carriedVictimId = 901
    expect(getMoveApCost(room, p1)).toBe(2)

    // Treated victim in Experienced mode costs 1 AP to move
    room.victims[room.victims.length - 1].treated = true
    expect(getMoveApCost(room, p1)).toBe(1)

    // Hazmat always costs 2 AP to move
    p1.carriedVictimId = null
    p1.carriedHazmat = true
    expect(getMoveApCost(room, p1)).toBe(2)
  })

  it('allows an Ambulance radio caller standing on the Ambulance bay to stay behind', () => {
    const room = createInitialRoomState('amb-stay', 'Ambulance Stay Test', 'solo', [
      makePlayer('p1', 'Alex', { role: 'paramedic' }),
      makePlayer('p2', 'Blair', { role: 'driver' }),
    ])
    room.ruleset = 'experienced'
    room.phase = 'playing'
    room.vehicles.engineSpot = 'eng_tl'
    room.vehicles.ambulanceSpot = 'amb_top'
    const startAmbCell = getAmbulanceSpotConfig('amb_top', room.mapId).cells[0]
    room.players[0].location = startAmbCell
    room.players[0].ap = 4
    room.victims.push({
      id: 777,
      kind: 'woman1',
      location: startAmbCell,
      status: 'revealed',
      treated: false,
      carriedBy: 'p1',
      ledBy: null,
    })
    room.players[0].carriedVictimId = 777

    const res = applyGameAction(
      room,
      { type: 'DRIVE_VEHICLE', vehicle: 'ambulance', spot: 'amb_right', riders: [] },
      'p1',
    )
    expect(res.error).toBeNull()
    expect(res.state.vehicles.ambulanceSpot).toBe('amb_right')
    expect(res.state.players[0].location).toBe(startAmbCell)
    expect(res.state.players[0].ap).toBe(2)
    const carried = res.state.victims.find((v) => v.id === 777)
    expect(carried?.status).toBe('revealed')
    expect(carried?.carriedBy).toBe('p1')
  })

  it('matches Brownstone PDF door-blast smoke ignition, shared party wall damage, and first explosion table', () => {
    const state = createInitialRoomState(
      'brownstone-pdf',
      'Brownstone PDF',
      'solo',
      [makePlayer('p1', 'Alex', { role: 'generalist' })],
      () => 0.1,
      'brownstone',
      'experienced',
      'recruit',
      { engineSpot: 'eng_tl', ambulanceSpot: 'amb_top' },
      [],
    )
    state.phase = 'playing'
    state.hazards = { 33: 'fire', 34: 'smoke' }
    state.boundaries['33,34'].status = 0 // closed interior door between kitchen (33) and hallway (34)

    // Explosion on 33 hits closed door 33,34
    resolveExplosion(state, 33)
    expect(state.boundaries['33,34'].status).toBe(2) // closed door destroyed
    expect(state.hazards[34]).toBe('fire') // smoke immediately behind destroyed door flips to fire

    // Shared party wall (1,11) takes damage cubes yet stays impassable even at status 2
    state.boundaries['1,11'].status = 0
    state.players[0].location = 11
    state.players[0].ap = 4
    const dmgBefore = countWallDamage(state)
    const chop1 = applyGameAction(state, { type: 'DAMAGE_WALL', key: '1,11' }, 'p1')
    expect(chop1.error).toBeNull()
    expect(chop1.state.boundaries['1,11'].status).toBe(1)
    const chop2 = applyGameAction(chop1.state, { type: 'DAMAGE_WALL', key: '1,11' }, 'p1')
    expect(chop2.error).toBeNull()
    expect(chop2.state.boundaries['1,11'].status).toBe(2)
    expect(countWallDamage(chop2.state)).toBe(dmgBefore + 2)
    const enterAttempt = applyGameAction(chop2.state, { type: 'MOVE_PLAYER', location: 1 }, 'p1')
    expect(enterAttempt.error).toBeTruthy()
  })

  it('matches Ranch House and Beach House photo parking bays with zero overlap and clockwise Q0-Q3 pairing', () => {
    for (const mapId of ['classic', 'beach'] as const) {
      const eng = getEngineSpotsForMap(mapId)
      const amb = getAmbulanceSpotsForMap(mapId)
      expect(amb.map((s) => s.cells)).toEqual([
        [5, 6],
        [39, 49],
        [73, 74],
        [30, 40],
      ])
      expect(eng.map((s) => ({ q: s.quadrant, cells: s.cells }))).toEqual([
        { q: 0, cells: [10, 20] },
        { q: 1, cells: [7, 8] },
        { q: 2, cells: [59, 69] },
        { q: 3, cells: [71, 72] },
      ])
      const allCells = [...amb.flatMap((s) => [...s.cells]), ...eng.flatMap((s) => [...s.cells])]
      expect(new Set(allCells).size).toBe(16)
    }
  })

  it('matches Brownstone photo parking bays with zero overlap and corner Q0-Q3 pairing', () => {
    const eng = getEngineSpotsForMap('brownstone')
    const amb = getAmbulanceSpotsForMap('brownstone')
    expect(amb.map((s) => s.cells)).toEqual([
      [20, 30],
      [29, 39],
      [49, 59],
      [40, 50],
    ])
    expect(eng.map((s) => ({ q: s.quadrant, cells: s.cells }))).toEqual([
      { q: 0, cells: [0, 10] },
      { q: 1, cells: [9, 19] },
      { q: 2, cells: [69, 79] },
      { q: 3, cells: [60, 70] },
    ])
    const allCells = [...amb.flatMap((s) => [...s.cells]), ...eng.flatMap((s) => [...s.cells])]
    expect(new Set(allCells).size).toBe(16)
  })
})

describe('2nd Story expansion (Villa & Hotel)', () => {
  function makeTwoStoryState(
    mapId: 'villa' | 'hotel',
    ruleset: 'family' | 'experienced' = 'experienced',
    rng: () => number = () => 0.25,
    players: Player[] = [makePlayer('p1', 'Alex', { role: 'generalist' })],
  ): RoomState {
    const state = createInitialRoomState(
      `2s-${mapId}-${ruleset}`,
      `2nd Story ${mapId}`,
      'solo',
      players,
      rng,
      mapId,
      ruleset,
      'recruit',
      ruleset === 'experienced' ? { engineSpot: 'eng_tl', ambulanceSpot: 'amb_top' } : undefined,
      [],
    )
    state.phase = 'playing'
    return state
  }

  it('uses 6x8 two-floor geometry (96 total, 48 interior), verified parking bays, and 2 AP Drive anywhere', () => {
    for (const mapId of ['villa', 'hotel'] as const) {
      const interior = getInteriorCells(mapId)
      expect(interior.length).toBe(48)
      expect(interior.filter((c) => c < TWO_STORY_FLOOR_SIZE).length).toBe(24)
      expect(interior.filter((c) => c >= TWO_STORY_FLOOR_SIZE && c < TWO_STORY_SIZE).length).toBe(24)
      expect(isInsideBuilding(9, mapId)).toBe(true)
      expect(isInsideBuilding(57, mapId)).toBe(true)
      expect(isOutsideBuilding(0, mapId)).toBe(true)
      expect(isOutsideBuilding(48, mapId)).toBe(true)

      const eng = getEngineSpotsForMap(mapId)
      const amb = getAmbulanceSpotsForMap(mapId)
      expect(eng.map((s) => ({ id: s.id, cells: s.cells }))).toEqual([
        { id: 'eng_tl', cells: [8, 16] },
        { id: 'eng_tr', cells: [4, 5] },
      ])
      expect(amb.map((s) => ({ id: s.id, cells: s.cells }))).toEqual([
        { id: 'amb_top', cells: [2, 3] },
        { id: 'amb_right', cells: [6, 7] },
        { id: 'amb_left', cells: [24, 32] },
      ])
      expect(getDriveApCost(getVehicleTrackDistance('engine', 'eng_tl', 'eng_tr', mapId))).toBe(2)
      expect(getDriveApCost(getVehicleTrackDistance('ambulance', 'amb_top', 'amb_left', mapId))).toBe(2)
      expect(getDriveApCost(getVehicleTrackDistance('ambulance', 'amb_right', 'amb_left', mapId))).toBe(2)
    }
  })

  it('links staircases across floors and resolves 5-way explosions (plus overflow out open side)', () => {
    // Villa: 18 (open east to 19) <-> 65 (open south to 73)
    expect(getStaircasePair('villa', 18)).toBe(65)
    expect(isAdjacent(18, 65, 'villa')).toBe(true)
    expect(getStaircasePair('hotel', 37)).toBe(84)
    expect(isAdjacent(37, 84, 'hotel')).toBe(true)

    const villa = makeTwoStoryState('villa')
    villa.hazards = { 18: 'fire' }
    // Ensure surrounding walls are intact before blast
    villa.boundaries[boundaryKey(10, 18)].status = 0
    villa.boundaries[boundaryKey(17, 18)].status = 0
    villa.boundaries[boundaryKey(18, 26)].status = 0

    resolveExplosion(villa, 18)
    expect(villa.boundaries[boundaryKey(10, 18)].status).toBe(1) // north wall damaged
    expect(villa.boundaries[boundaryKey(17, 18)].status).toBe(1) // west wall damaged
    expect(villa.boundaries[boundaryKey(18, 26)].status).toBe(1) // south wall damaged
    expect(villa.hazards[19]).toBe('fire') // east open side ignited
    expect(villa.hazards[65]).toBe('fire') // paired upper stair ignited

    // Second explosion on 18 when paired stair 65 is already burning exits 65's open south direction (73)
    resolveExplosion(villa, 18)
    expect(villa.hazards[73]).toBe('fire')
  })

  it('routes shockwave entering a burning staircase along the path of least resistance', () => {
    const villa = makeTwoStoryState('villa')
    villa.hazards = { 19: 'fire', 18: 'fire' }
    // Case A: behind wall (17,18) is intact -> shockwave climbs to upper stair 65
    villa.boundaries[boundaryKey(17, 18)].status = 0
    resolveExplosion(villa, 19)
    expect(villa.hazards[65]).toBe('fire')
    expect(villa.hazards[17]).toBeUndefined()

    // Case B: behind wall (17,18) is destroyed -> shockwave stays on Ground Floor into 17
    const villa2 = makeTwoStoryState('villa')
    villa2.hazards = { 19: 'fire', 18: 'fire' }
    villa2.boundaries[boundaryKey(17, 18)].status = 2
    resolveExplosion(villa2, 19)
    expect(villa2.hazards[17]).toBe('fire')
    expect(villa2.hazards[65]).toBeUndefined()
  })

  it('opens/closes windows for 1 AP and destroys window walls in 1 hit even when open', () => {
    const villa = makeTwoStoryState('villa')
    const winKey = Object.keys(villa.boundaries).find((k) => villa.boundaries[k].isWindow)
    expect(winKey).toBeTruthy()
    const bnd = villa.boundaries[winKey!]
    expect(bnd.status).toBe(0)

    villa.players[0].location = bnd.a
    villa.players[0].ap = 4
    const opened = applyGameAction(villa, { type: 'TOGGLE_DOOR', key: winKey! }, 'p1')
    expect(opened.error).toBeNull()
    expect(opened.state.boundaries[winKey!].status).toBe(1)
    expect(opened.state.players[0].ap).toBe(3)

    // Blast originating on inside cell next to the open window destroys it in 1 hit
    const dmgBefore = countWallDamage(opened.state)
    const originCell = isInsideBuilding(bnd.a, 'villa') ? bnd.a : bnd.b
    opened.state.hazards = { [originCell]: 'fire' }
    resolveExplosion(opened.state, originCell)
    expect(opened.state.boundaries[winKey!].status).toBe(2)
    expect(countWallDamage(opened.state)).toBeGreaterThan(dmgBefore)
  })

  it('enforces full portable ladder lifecycle including carry blocks, climb costs, occupancy, drop blocks, and auto-collapse', () => {
    const state = makeTwoStoryState('villa', 'experienced', () => 0.25, [
      makePlayer('p1', 'Alex', { role: 'generalist' }),
      makePlayer('p2', 'Bo', { role: 'generalist' }),
    ])
    state.players[0].location = 8
    state.players[0].ap = 6
    state.players[1].location = 16
    state.players[1].ap = 6
    state.hazards = {}
    expect(getAvailablePortableLadders(state)).toBe(MAX_PORTABLE_LADDERS)

    // 0 AP pickup at Fire Engine bay
    const picked = applyGameAction(state, { type: 'PICKUP_LADDER' }, 'p1')
    expect(picked.error).toBeNull()
    expect(picked.state.players[0].carryingLadder).toBe(true)
    expect(picked.state.players[0].ap).toBe(6)
    expect(getAvailablePortableLadders(picked.state)).toBe(3)

    // Carrying ladder blocks picking up a victim or hazmat
    picked.state.victims.push({
      id: 901,
      kind: 'man1',
      status: 'revealed',
      location: 8,
      carriedBy: null,
      ledBy: null,
      treated: false,
    })
    expect(applyGameAction(picked.state, { type: 'TOGGLE_CARRY_VICTIM', victimId: 901 }, 'p1').error).toBeTruthy()
    picked.state.hazmatCells.push(8)
    expect(applyGameAction(picked.state, { type: 'TOGGLE_CARRY_HAZMAT' }, 'p1').error).toBeTruthy()

    // 2 AP erect on Ground Floor exterior cell 8 -> upper segment at 56 (8 + 48)
    const erected = applyGameAction(picked.state, { type: 'ERECT_LADDER' }, 'p1')
    expect(erected.error).toBeNull()
    expect(erected.state.players[0].carryingLadder).toBe(false)
    expect(erected.state.players[0].ap).toBe(4)
    expect(erected.state.ladders).toEqual([8])

    // Empty climb costs 1 AP
    const climbed = applyGameAction(erected.state, { type: 'MOVE_PLAYER', location: 56 }, 'p1')
    expect(climbed.error).toBeNull()
    expect(climbed.state.players[0].location).toBe(56)
    expect(climbed.state.players[0].ap).toBe(3)

    // Max 1 firefighter on upper segment
    climbed.state.players[1].location = 8
    climbed.state.currentPlayerIndex = 1
    expect(applyGameAction(climbed.state, { type: 'MOVE_PLAYER', location: 56 }, 'p2').error).toBeTruthy()

    // Climb carrying a treated victim costs 2 AP (even though leading normally costs 1 AP)
    climbed.state.players[0].location = 8
    climbed.state.players[0].ap = 4
    climbed.state.currentPlayerIndex = 0
    climbed.state.victims.push({
      id: 902,
      kind: 'woman1',
      status: 'revealed',
      location: 8,
      carriedBy: null,
      ledBy: 'p1',
      treated: true,
    })
    climbed.state.players[0].ledVictimId = 902
    const carriedClimb = applyGameAction(climbed.state, { type: 'MOVE_PLAYER', location: 56 }, 'p1')
    expect(carriedClimb.error).toBeNull()
    expect(carriedClimb.state.players[0].ap).toBe(2)

    // Cannot drop victim on Upper segment / 2nd floor exterior
    carriedClimb.state.players[0].ledVictimId = null
    carriedClimb.state.players[0].carriedVictimId = 902
    const vic = carriedClimb.state.victims.find((v) => v.id === 902)!
    vic.ledBy = null
    vic.carriedBy = 'p1'
    vic.location = 56
    expect(applyGameAction(carriedClimb.state, { type: 'TOGGLE_CARRY_VICTIM', victimId: 902 }, 'p1').error).toBeTruthy()

    // Collapse for 1 AP once clear
    carriedClimb.state.players[0].carriedVictimId = null
    carriedClimb.state.players[0].location = 8
    carriedClimb.state.players[0].ap = 4
    carriedClimb.state.players[1].location = 16
    vic.carriedBy = null
    vic.location = 19
    const collapsed = applyGameAction(carriedClimb.state, { type: 'COLLAPSE_LADDER' }, 'p1')
    expect(collapsed.error).toBeNull()
    expect(collapsed.state.ladders).toEqual([])
    expect(collapsed.state.players[0].carryingLadder).toBe(true)
    expect(collapsed.state.players[0].ap).toBe(3)

    // Auto-collapse when fire spreads to ladder segment
    const reErected = applyGameAction(collapsed.state, { type: 'ERECT_LADDER' }, 'p1')
    expect(reErected.state.ladders).toEqual([8])
    reErected.state.hazards = { 8: 'smoke', 9: 'fire' }
    reErected.state.boundaries[boundaryKey(8, 9)].status = 2
    resolveFlashover(reErected.state)
    expect(reErected.state.hazards[8]).toBe('fire')
    expect(reErected.state.ladders).toEqual([])
  })

  it('flips only the red die for Deck Gun on 2nd Story and blocks shots when a firefighter is on either floor', () => {
    // eng_tl -> Q0 (cols 1-3, rows 1-4): red die 5 (col 5 > 3) flips to 2; black die 5 (row 5, 2nd floor) NEVER flips
    const mapped = mapDiceToQuadrantTarget(5, 5, 0, 'villa')
    expect(mapped.redFlipped).toBe(true)
    expect(mapped.targetCol).toBe(2)
    expect(mapped.blackFlipped).toBe(false)
    expect(mapped.targetRow).toBe(5)

    // Block Deck Gun if firefighter is on 2nd Floor inside the target half
    const villa = makeTwoStoryState('villa')
    villa.vehicles.engineSpot = 'eng_tl' // half 0 = cols 1..3
    villa.players[0].location = 57 // A2 r1c1 (2nd floor, inside left half!)
    villa.players[0].ap = 4
    expect(getDeckGunBlockReason(villa, villa.players[0])).toBeTruthy()
  })

  it('applies 2nd Story Family setup (0 wall damage, max 2 POIs/floor) and Experienced setup (fire on both floors, max 2 POIs/floor)', () => {
    let seed = 17
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0
      return seed / 0x100000000
    }
    const fam = makeTwoStoryState('villa', 'family', rng)
    expect(countWallDamage(fam)).toBe(0)
    const famPois = fam.victims.filter((v) => v.status === 'unrevealed')
    expect(famPois.length).toBe(3)
    expect(famPois.filter((v) => v.location! < TWO_STORY_FLOOR_SIZE).length).toBeLessThanOrEqual(2)
    expect(famPois.filter((v) => v.location! >= TWO_STORY_FLOOR_SIZE).length).toBeLessThanOrEqual(2)

    const exp = makeTwoStoryState('hotel', 'experienced', rng)
    const fireCells = Object.entries(exp.hazards)
      .filter(([, kind]) => kind === 'fire')
      .map(([cell]) => Number(cell))
    expect(fireCells.some((c) => c < TWO_STORY_FLOOR_SIZE)).toBe(true)
    expect(fireCells.some((c) => c >= TWO_STORY_FLOOR_SIZE)).toBe(true)
    const expPois = exp.victims.filter((v) => v.status === 'unrevealed')
    expect(expPois.filter((v) => v.location! < TWO_STORY_FLOOR_SIZE).length).toBeLessThanOrEqual(2)
    expect(expPois.filter((v) => v.location! >= TWO_STORY_FLOOR_SIZE).length).toBeLessThanOrEqual(2)
  })
})

describe('audit hardening regressions', () => {
  it('formats 2nd Story coordinates with floor board code (A1/A2/B1/B2)', () => {
    expect(formatCellCoords(9, 'villa')).toBe('A1 Row 1, Col 1')
    expect(formatCellCoords(57, 'villa')).toBe('A2 Row 5, Col 1')
    expect(formatCellCoords(9, 'hotel')).toBe('B1 Row 1, Col 1')
    expect(formatCellCoords(57, 'hotel')).toBe('B2 Row 5, Col 1')
    expect(formatCellCoords(11, 'classic')).toBe('Row 1, Col 1')
  })

  it('restores eventLog cleanly on UNDO_ACTION without leaving phantom entries', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.players[0].location = 1
    state.players[0].ap = 4
    state.boundaries = {}
    state.hazards = {}
    const logLenBefore = state.eventLog.length

    const moved = applyGameAction(state, { type: 'MOVE_PLAYER', location: 2 }, 'p1')
    expect(moved.error).toBeNull()
    expect(moved.state.eventLog.length).toBeGreaterThan(logLenBefore)

    const undone = applyGameAction(moved.state, { type: 'UNDO_ACTION' }, 'p1')
    expect(undone.error).toBeNull()
    expect(undone.state.players[0].location).toBe(1)
    expect(undone.state.eventLog.length).toBe(logLenBefore)
  })

  it('ignores duplicate END_TURN idempotently when expectedTurnNumber does not match current turn', () => {
    const state = makePlayingState([makePlayer('p1', 'Alex')])
    state.players[0].location = 1
    state.turnNumber = 2

    const stale = applyGameAction(state, { type: 'END_TURN', expectedTurnNumber: 1 }, 'p1', () => 0.99)
    expect(stale.error).toBeNull()
    expect(stale.state.turnNumber).toBe(2)

    const valid = applyGameAction(state, { type: 'END_TURN', expectedTurnNumber: 2 }, 'p1', () => 0.99)
    expect(valid.error).toBeNull()
    expect(valid.state.turnNumber).toBe(3)
  })

  it('sanitizes eventLog and chatMessages item-by-item on multiplayer room restore', () => {
    const mp = createInitialRoomState('room-san', 'Sanitize Test', 'multiplayer', [
      makePlayer('p-1', 'Alex', { connected: true }),
    ])
    const compact = compactRoomForStorage(mp)
    const dirty = {
      ...compact,
      eventLog: [
        'not-an-object',
        { id: 'e1', text: '  Hello   World  ', severity: 'bogus', timestamp: 123, turnNumber: -5, apCost: 999 },
      ],
      chatMessages: [
        null,
        { id: 'c1', playerId: 'p-1', senderName: 'X'.repeat(80), avatar: 'javascript:alert(1)', text: 'Yo', timestamp: 456 },
      ],
    }

    const restored = sanitizeRestoredMultiplayerRoom('room-san', dirty)
    expect(restored).not.toBeNull()
    expect(restored!.eventLog).toHaveLength(1)
    expect(restored!.eventLog[0].text).toBe('Hello World')
    expect(restored!.eventLog[0].severity).toBe('info')
    expect(restored!.eventLog[0].turnNumber).toBe(0)
    expect(restored!.eventLog[0].apCost).toBe(20)

    expect(restored!.chatMessages).toHaveLength(1)
    expect(restored!.chatMessages[0].senderName.length).toBeLessThanOrEqual(28)
    expect(restored!.chatMessages[0].avatar.startsWith('/images/')).toBe(true)
  })
})

