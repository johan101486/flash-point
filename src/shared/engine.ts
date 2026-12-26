import {
  AMBULANCE_CELLS,
  AP_COSTS,
  BOARD_COLS,
  BOARD_ROWS,
  BROWNSTONE_RESTRICTED_CELLS,
  DEFAULT_DIFFICULTY,
  DEFAULT_MAP_ID,
  DEFAULT_RULESET,
  UNPLACED_VEHICLES,
  FIRST_EXPLOSION_CELLS,
  getAmbulanceSpotConfig,
  getAvatarFromRole,
  getDifficultyConfig,
  getDriveApCost,
  getEngineSpotConfig,
  getEngineSpotsForMap,
  getRoleConfig,
  getRoleFromAvatar,
  getVehicleTrackDistance,
  HIGHRISE_ELEVATOR_CELLS,
  INITIAL_FIRE_CELLS,
  INITIAL_POI_CELLS,
  isCellInQuadrant,
  LOSE_DAMAGE,
  LOSE_LOST,
  MAP_LAYOUTS,
  mapDiceToQuadrantTarget,
  MAX_CAFS_COMMAND_AP,
  MAX_EVENT_LOG,
  MAX_SAVED_AP,
  MIN_MULTIPLAYER_PLAYERS,
  POI_REDIRECT_MAP,
  SPECIALIST_ROLES,
  STARTING_AP,
  TARGET_ACTIVE_POIS,
  TOTAL_THREAT_MARKERS,
  VICTIM_DECK,
  VICTIM_LABELS,
  WIN_HAZMATS_ARSONIST,
  WIN_RESCUED,
} from './constants'
import type {
  AmbulanceSpotId,
  ApplyActionResult,
  Boundary,
  BoundaryKind,
  BoundaryStatus,
  Difficulty,
  EventCategory,
  EventSeverity,
  FireEngineSpotId,
  GameAction,
  GameMode,
  HazardKind,
  MapId,
  Player,
  ResolutionSequence,
  ResolutionStepLink,
  RoomState,
  RoomSummary,
  Ruleset,
  ScenarioId,
  SpecialistRoleId,
  TurnEffects,
  UndoSnapshot,
  VehicleState,
  Victim,
  VictimKind,
  WallGrade,
} from './types'
import { createResolutionRecorder, type ResolutionRecorder } from './resolution'

export const MAX_UNDO_STEPS = 12
const MAX_FLARE_UPS_SAFETY = 32

export function createEmptyTurnEffects(): TurnEffects {
  return { smoke: [], ignited: [], flashover: [], explosion: null, flareUps: [], hazmatBlasts: [] }
}

export type RngFn = () => number

const CARDINAL_DIRS = [
  { dr: -1, dc: 0 },
  { dr: 1, dc: 0 },
  { dr: 0, dc: -1 },
  { dr: 0, dc: 1 },
] as const

export function toRowCol(loc: number): { row: number; col: number } {
  return { row: Math.floor(loc / BOARD_COLS), col: loc % BOARD_COLS }
}

export function fromRowCol(row: number, col: number): number | null {
  if (row < 0 || row >= BOARD_ROWS || col < 0 || col >= BOARD_COLS) return null
  return row * BOARD_COLS + col
}

export function isInsideBuilding(loc: number): boolean {
  if (loc < 0 || loc >= BOARD_ROWS * BOARD_COLS) return false
  const { row, col } = toRowCol(loc)
  return row >= 1 && row <= BOARD_ROWS - 2 && col >= 1 && col <= BOARD_COLS - 2
}

export function isOutsideBuilding(loc: number): boolean {
  if (loc < 0 || loc >= BOARD_ROWS * BOARD_COLS) return false
  return !isInsideBuilding(loc)
}

export function isAdjacent(a: number, b: number): boolean {
  if (a < 0 || b < 0 || a >= BOARD_ROWS * BOARD_COLS || b >= BOARD_ROWS * BOARD_COLS) {
    return false
  }
  const pa = toRowCol(a)
  const pb = toRowCol(b)
  return Math.abs(pa.row - pb.row) + Math.abs(pa.col - pb.col) === 1
}

export function getAdjacentCells(loc: number): number[] {
  const { row, col } = toRowCol(loc)
  const result: number[] = []
  for (const { dr, dc } of CARDINAL_DIRS) {
    const next = fromRowCol(row + dr, col + dc)
    if (next !== null) result.push(next)
  }
  return result
}

export function boundaryKey(a: number, b: number): string {
  return a < b ? `${a},${b}` : `${b},${a}`
}

export function getBoundary(state: Pick<RoomState, 'boundaries'>, a: number, b: number): Boundary | undefined {
  return state.boundaries[boundaryKey(a, b)]
}

export function hasScenario(
  state: Pick<RoomState, 'ruleset' | 'scenarios'>,
  scenarioId: ScenarioId,
): boolean {
  return state.ruleset === 'experienced' && Boolean(state.scenarios?.includes(scenarioId))
}

export function isRestrictedCell(mapId: MapId | undefined, loc: number): boolean {
  return mapId === 'brownstone' && (BROWNSTONE_RESTRICTED_CELLS as readonly number[]).includes(loc)
}

export function isElevatorCell(mapId: MapId | undefined, loc: number): boolean {
  return mapId === 'highrise' && (HIGHRISE_ELEVATOR_CELLS as readonly number[]).includes(loc)
}

export function isElevatorDestroyed(
  state: Pick<RoomState, 'destroyedElevators'>,
  shaftCell: number,
): boolean {
  return Boolean(state.destroyedElevators?.includes(shaftCell))
}

export function isElevatorInLobby(
  state: Pick<RoomState, 'mapId' | 'boundaries' | 'destroyedElevators'>,
  shaftCell: number,
): boolean {
  if (!isElevatorCell(state.mapId, shaftCell)) return false
  if (isElevatorDestroyed(state, shaftCell)) return false
  const door = state.boundaries[boundaryKey(shaftCell, shaftCell + 1)]
  return Boolean(door && door.isElevatorDoor && door.status === 0)
}

export function getAllHighRiseEngineCells(): number[] {
  return getEngineSpotsForMap('highrise').flatMap((s) => [...s.cells])
}

export function hasFireOnOrAdjacent(
  state: Pick<RoomState, 'hazards'>,
  cell: number,
): boolean {
  if (state.hazards[cell] === 'fire') return true
  return getAdjacentCells(cell).some((adj) => state.hazards[adj] === 'fire')
}

export function isPassable(boundary: Boundary | undefined): boolean {
  if (!boundary) return true
  if (boundary.wallType === 'shared' || boundary.wallType === 'reinforced') return false
  if (boundary.kind === 'door') return boundary.status === 1 || boundary.status === 2
  return boundary.status === 2
}

export function isBoundaryAdjacentToCell(boundary: Boundary, cell: number): boolean {
  return boundary.a === cell || boundary.b === cell
}

export function getPendingVehiclePlacement(
  state: Pick<RoomState, 'ruleset' | 'vehicles' | 'mapId'>,
): 'engine' | 'ambulance' | null {
  if (state.ruleset !== 'experienced') return null
  if (!state.vehicles.engineSpot) return 'engine'
  if (state.mapId !== 'highrise' && !state.vehicles.ambulanceSpot) return 'ambulance'
  return null
}

export function findClosestAmbulance(
  loc: number,
  state?: Pick<RoomState, 'ruleset' | 'vehicles' | 'mapId'>,
): number {
  if (state && state.mapId === 'highrise') {
    const spotId = state.vehicles.engineSpot ?? 'eng_br'
    return getEngineSpotConfig(spotId, 'highrise').cells[0]
  }
  const cells =
    state && state.ruleset === 'experienced' && state.vehicles.ambulanceSpot
      ? getAmbulanceSpotConfig(state.vehicles.ambulanceSpot, state.mapId).cells
      : AMBULANCE_CELLS
  const p = toRowCol(Math.max(0, Math.min(BOARD_ROWS * BOARD_COLS - 1, loc)))
  let best: number = cells[0]
  let bestDist = Infinity
  for (const amb of cells) {
    const pa = toRowCol(amb)
    const dist = Math.abs(p.row - pa.row) + Math.abs(p.col - pa.col)
    if (dist < bestDist) {
      bestDist = dist
      best = amb
    }
  }
  return best
}

export function isInAmbulanceBay(
  state: Pick<RoomState, 'ruleset' | 'vehicles' | 'mapId'>,
  cell: number,
): boolean {
  if (state.mapId === 'highrise') return false
  if (state.ruleset !== 'experienced') return isOutsideBuilding(cell)
  if (!state.vehicles.ambulanceSpot) return false
  return getAmbulanceSpotConfig(state.vehicles.ambulanceSpot, state.mapId).cells.includes(cell)
}

export function isInEngineBay(
  state: Pick<RoomState, 'ruleset' | 'vehicles' | 'mapId'>,
  cell: number,
): boolean {
  if (state.ruleset !== 'experienced' || !state.vehicles.engineSpot) return false
  return getEngineSpotConfig(state.vehicles.engineSpot, state.mapId).cells.includes(cell)
}

export function getInteriorCells(mapId?: MapId): number[] {
  const cells: number[] = []
  for (let row = 1; row <= BOARD_ROWS - 2; row++) {
    for (let col = 1; col <= BOARD_COLS - 2; col++) {
      const cell = row * BOARD_COLS + col
      if (mapId === 'highrise' && isElevatorCell(mapId, cell)) continue
      cells.push(cell)
    }
  }
  return cells
}

function makeBoundary(
  a: number,
  b: number,
  kind: BoundaryKind,
  status: BoundaryStatus,
  extra?: { wallType?: WallGrade; isElevatorDoor?: boolean },
): Boundary {
  const min = Math.min(a, b)
  const max = Math.max(a, b)
  const bnd: Boundary = { key: `${min},${max}`, a: min, b: max, kind, status }
  if (extra?.wallType) bnd.wallType = extra.wallType
  if (extra?.isElevatorDoor) bnd.isElevatorDoor = true
  return bnd
}

export function createInitialBoundaries(mapId: MapId = DEFAULT_MAP_ID): Record<string, Boundary> {
  const layout = MAP_LAYOUTS[mapId] ?? MAP_LAYOUTS[DEFAULT_MAP_ID]
  const boundaries: Record<string, Boundary> = {}
  const add = (
    a: number,
    b: number,
    kind: BoundaryKind,
    status: BoundaryStatus,
    extra?: { wallType?: WallGrade; isElevatorDoor?: boolean },
  ) => {
    const bnd = makeBoundary(a, b, kind, status, extra)
    boundaries[bnd.key] = bnd
  }

  for (const cell of layout.southWalls) add(cell, cell + BOARD_COLS, 'wall', 0)
  for (const cell of layout.eastWalls) add(cell, cell + 1, 'wall', 0)
  for (const cell of layout.southSharedWalls ?? []) add(cell, cell + BOARD_COLS, 'wall', 0, { wallType: 'shared' })
  for (const cell of layout.southLightWalls ?? []) add(cell, cell + BOARD_COLS, 'wall', 0, { wallType: 'light' })
  for (const cell of layout.eastLightWalls ?? []) add(cell, cell + 1, 'wall', 0, { wallType: 'light' })
  for (const cell of layout.southReinforcedWalls ?? []) add(cell, cell + BOARD_COLS, 'wall', 0, { wallType: 'reinforced' })
  for (const cell of layout.eastReinforcedWalls ?? []) add(cell, cell + 1, 'wall', 0, { wallType: 'reinforced' })
  for (const cell of layout.southClosedDoors) add(cell, cell + BOARD_COLS, 'door', 0)
  for (const cell of layout.eastClosedDoors) add(cell, cell + 1, 'door', 0)
  for (const cell of layout.eastElevatorDoors ?? []) add(cell, cell + 1, 'door', 0, { isElevatorDoor: true })
  for (const cell of layout.southOpenDoors) add(cell, cell + BOARD_COLS, 'door', 1)
  for (const cell of layout.eastOpenDoors) add(cell, cell + 1, 'door', 1)

  return boundaries
}

export function shuffleArray<T>(items: readonly T[], rng: RngFn = Math.random): T[] {
  const arr = items.slice()
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = arr[i]
    arr[i] = arr[j]
    arr[j] = tmp
  }
  return arr
}

function createInitialVictims(rng: RngFn): Victim[] {
  const shuffled = shuffleArray<VictimKind>(VICTIM_DECK, rng)
  return shuffled.map((kind, id) => {
    if (id < INITIAL_POI_CELLS.length) {
      return {
        id,
        kind,
        status: 'unrevealed',
        location: INITIAL_POI_CELLS[id],
        carriedBy: null,
        ledBy: null,
        treated: false,
      }
    }
    return {
      id,
      kind,
      status: 'hidden',
      location: null,
      carriedBy: null,
      ledBy: null,
      treated: false,
    }
  })
}

function createInitialHazards(): Record<number, HazardKind> {
  const hazards: Record<number, HazardKind> = {}
  for (const cell of INITIAL_FIRE_CELLS) {
    hazards[cell] = 'fire'
  }
  return hazards
}

let eventSeq = 0
function pushEvent(
  state: RoomState,
  text: string,
  severity: EventSeverity,
  meta?: {
    turnNumber?: number
    category?: EventCategory
    apCost?: number
    actorName?: string
  },
): void {
  state.eventLog.unshift({
    id: `evt-${state.revision}-${++eventSeq}`,
    text,
    severity,
    timestamp: Date.now(),
    turnNumber: meta?.turnNumber ?? (state.phase === 'waiting' ? 0 : state.turnNumber),
    category: meta?.category,
    apCost: meta?.apCost,
    actorName: meta?.actorName,
  })
  if (state.eventLog.length > MAX_EVENT_LOG) {
    state.eventLog.length = MAX_EVENT_LOG
  }
}

export function getPlayerRole(player: Player): SpecialistRoleId {
  return player.role ?? getRoleFromAvatar(player.avatar)
}

export function initializePlayerForRuleset(player: Player, ruleset: Ruleset): Player {
  const role = getPlayerRole(player)
  if (ruleset !== 'experienced') {
    return {
      ...player,
      role,
      location: -1,
      ap: STARTING_AP,
      bonusMoveAp: 0,
      bonusExtinguishAp: 0,
      bonusCommandAp: 0,
      carriedVictimId: null,
      ledVictimId: null,
      carriedHazmat: false,
      inLobby: false,
      knockedDown: false,
      knockedDownTreated: false,
    }
  }
  const cfg = getRoleConfig(role)
  return {
    ...player,
    role,
    location: -1,
    ap: cfg.baseAp,
    bonusMoveAp: cfg.bonusMoveAp,
    bonusExtinguishAp: cfg.bonusExtinguishAp,
    bonusCommandAp: cfg.bonusCommandAp,
    carriedVictimId: null,
    ledVictimId: null,
    carriedHazmat: false,
    inLobby: false,
    knockedDown: false,
    knockedDownTreated: false,
  }
}

export function refreshPlayerTurnAp(player: Player, ruleset: Ruleset): void {
  const savedAp = Math.min(MAX_SAVED_AP, Math.max(0, player.ap))
  if (ruleset !== 'experienced') {
    player.ap = savedAp + STARTING_AP
    player.bonusMoveAp = 0
    player.bonusExtinguishAp = 0
    player.bonusCommandAp = 0
    return
  }
  const cfg = getRoleConfig(getPlayerRole(player))
  player.ap = savedAp + cfg.baseAp
  player.bonusMoveAp = cfg.bonusMoveAp
  player.bonusExtinguishAp = cfg.bonusExtinguishAp
  player.bonusCommandAp = cfg.bonusCommandAp
}

export function getMoveBudget(state: Pick<RoomState, 'ruleset'>, player: Player): number {
  if (state.ruleset !== 'experienced') return player.ap
  return player.ap + (player.bonusMoveAp ?? 0)
}

export function getExtinguishBudget(state: Pick<RoomState, 'ruleset'>, player: Player): number {
  if (state.ruleset !== 'experienced') return player.ap
  return player.ap + (player.bonusExtinguishAp ?? 0)
}

export function getCommandBudget(state: Pick<RoomState, 'ruleset'>, player: Player): number {
  if (state.ruleset !== 'experienced') return 0
  if (getPlayerRole(player) !== 'captain') return 0
  return player.ap + (player.bonusCommandAp ?? 0)
}

function spendMoveBudget(state: Pick<RoomState, 'ruleset'>, player: Player, cost: number): void {
  if (state.ruleset !== 'experienced') {
    player.ap -= cost
    return
  }
  const bonus = player.bonusMoveAp ?? 0
  const fromBonus = Math.min(bonus, cost)
  player.bonusMoveAp = bonus - fromBonus
  player.ap -= cost - fromBonus
}

function spendExtinguishBudget(state: Pick<RoomState, 'ruleset'>, player: Player, cost: number): void {
  if (state.ruleset !== 'experienced') {
    player.ap -= cost
    return
  }
  const bonus = player.bonusExtinguishAp ?? 0
  const fromBonus = Math.min(bonus, cost)
  player.bonusExtinguishAp = bonus - fromBonus
  player.ap -= cost - fromBonus
}

function spendCommandBudget(player: Player, cost: number): void {
  const bonus = player.bonusCommandAp ?? 0
  const fromBonus = Math.min(bonus, cost)
  player.bonusCommandAp = bonus - fromBonus
  player.ap -= cost - fromBonus
}

export function getChopApCost(state: Pick<RoomState, 'ruleset'>, player: Player): number {
  if (state.ruleset !== 'experienced') return AP_COSTS.damageWall
  return getRoleConfig(getPlayerRole(player)).chopCost
}

export function getExtinguishCosts(
  state: Pick<RoomState, 'ruleset'>,
  player: Player,
): { smoke: number; fireToSmoke: number; removeFire: number } {
  const mult = state.ruleset === 'experienced' ? getRoleConfig(getPlayerRole(player)).extinguishMultiplier : 1
  return {
    smoke: AP_COSTS.removeSmoke * mult,
    fireToSmoke: AP_COSTS.fireToSmoke * mult,
    removeFire: AP_COSTS.removeFire * mult,
  }
}

export function getMoveApCost(
  stateOrPlayer: Pick<RoomState, 'ruleset' | 'victims'> | Player,
  playerOrHazard: Player | HazardKind | undefined,
  maybeHazard?: HazardKind | undefined,
): number {
  // Backwards-compatible overload: (player, hazard) OR (state, player, hazard)
  let state: Pick<RoomState, 'ruleset' | 'victims'> | null = null
  let player: Player
  let targetHazard: HazardKind | undefined
  if ('hazards' in stateOrPlayer || 'ruleset' in stateOrPlayer) {
    state = stateOrPlayer as Pick<RoomState, 'ruleset' | 'victims'>
    player = playerOrHazard as Player
    targetHazard = maybeHazard
  } else {
    player = stateOrPlayer as Player
    targetHazard = playerOrHazard as HazardKind | undefined
  }

  if (player.carriedHazmat) return AP_COSTS.moveWithHazmat
  if (player.carriedVictimId !== null) {
    if (state && state.ruleset === 'experienced') {
      const carried = state.victims.find((v) => v.id === player.carriedVictimId)
      if (carried?.treated) return AP_COSTS.moveWithTreatedVictim
    }
    return AP_COSTS.moveWithVictim
  }
  if (targetHazard === 'fire') return AP_COSTS.moveToFireCell
  return AP_COSTS.moveToEmptyCell
}

function removeExteriorFire(state: RoomState): number {
  let removed = 0
  for (const key of Object.keys(state.hazards)) {
    const cell = Number(key)
    if (isOutsideBuilding(cell) && state.hazards[cell] === 'fire') {
      delete state.hazards[cell]
      removed++
    }
  }
  return removed
}

function rollRedDie(rng: RngFn): number {
  return 1 + Math.floor(rng() * 6)
}

function rollBlackDie(rng: RngFn): number {
  return 1 + Math.floor(rng() * 8)
}

function assignRandomRolesForLoneEngine(players: Player[], rng: RngFn): Player[] {
  const roleKeys = shuffleArray(Object.keys(SPECIALIST_ROLES) as SpecialistRoleId[], rng)
  return players.map((p, idx) => {
    const role = roleKeys[idx % roleKeys.length]
    return initializePlayerForRuleset(
      {
        ...p,
        role,
        avatar: getAvatarFromRole(role),
      },
      'experienced',
    )
  })
}

export function getExteriorEdgeLabel(cell: number): string {
  const { row, col } = toRowCol(cell)
  const isNorth = row === 0
  const isSouth = row === BOARD_ROWS - 1
  const isWest = col === 0
  const isEast = col === BOARD_COLS - 1
  if (isNorth && isWest) return 'NW corner'
  if (isNorth && isEast) return 'NE corner'
  if (isSouth && isWest) return 'SW corner'
  if (isSouth && isEast) return 'SE corner'
  if (isNorth) return 'north edge'
  if (isSouth) return 'south edge'
  if (isWest) return 'west edge'
  if (isEast) return 'east edge'
  return 'outside'
}

export function formatCellCoords(cell: number): string {
  if (!isInsideBuilding(cell)) return getExteriorEdgeLabel(cell)
  const { row, col } = toRowCol(cell)
  return `Row ${row}, Col ${col}`
}

export function formatCellShort(cell: number): string {
  if (!isInsideBuilding(cell)) return 'outside'
  const { row, col } = toRowCol(cell)
  return `(${row},${col})`
}

function recordFamilySetupSteps(state: RoomState, recorder: ResolutionRecorder): void {
  const fireCells = Object.keys(state.hazards)
    .map(Number)
    .filter((c) => state.hazards[c] === 'fire')
  const poiCells = state.victims
    .filter((v) => v.status === 'unrevealed' && v.location !== null)
    .map((v) => v.location as number)

  // Temporarily rewind so each Family setup beat reveals incrementally
  const finalHazards = { ...state.hazards }
  const finalVictimState = state.victims.map((v) => ({ status: v.status, location: v.location }))
  state.hazards = {}
  for (const v of state.victims) {
    v.status = 'hidden'
    v.location = null
  }

  // Group initial fires into readable room-sized waves (4, 3, 3)
  const chunkSizes = [4, 3, 3]
  let cursor = 0
  let wave = 1
  for (const size of chunkSizes) {
    const batch = fireCells.slice(cursor, cursor + size)
    if (batch.length === 0) break
    cursor += batch.length
    for (const c of batch) state.hazards[c] = 'fire'
    recorder.push(state, {
      phase: 'setup_fire',
      title: 'Setup · Fire',
      narration: `Placed ${batch.length} starting fire marker${batch.length === 1 ? '' : 's'} (cluster ${wave++}).`,
      severity: 'danger',
      focusCells: batch,
      soundCue: wave === 2 ? 'explosion' : 'turn',
    })
  }
  if (cursor < fireCells.length) {
    const rest = fireCells.slice(cursor)
    for (const c of rest) state.hazards[c] = 'fire'
    recorder.push(state, {
      phase: 'setup_fire',
      title: 'Setup · Fire',
      narration: `Placed ${rest.length} remaining starting fire marker${rest.length === 1 ? '' : 's'}.`,
      severity: 'danger',
      focusCells: rest,
    })
  }

  // Restore final hazards & reveal initial POIs one clean beat
  state.hazards = finalHazards
  for (let i = 0; i < state.victims.length; i++) {
    state.victims[i].status = finalVictimState[i].status
    state.victims[i].location = finalVictimState[i].location
  }
  if (poiCells.length > 0) {
    recorder.push(state, {
      phase: 'setup_poi',
      title: 'Setup · POIs',
      narration: `Placed ${poiCells.length} starting Points of Interest (${poiCells.map(formatCellCoords).join('; ')}).`,
      severity: 'info',
      focusCells: poiCells,
      soundCue: 'pickup',
    })
  }
}

function setupExperiencedHazards(state: RoomState, rng: RngFn, recorder?: ResolutionRecorder): void {
  const effectiveDifficulty: Difficulty = hasScenario(state, 'original_hero') ? 'heroic' : state.difficulty
  const cfg = getDifficultyConfig(effectiveDifficulty)
  const isSaveStructure = hasScenario(state, 'save_structure')
  const isUnmarkedHazards = hasScenario(state, 'unmarked_hazards')
  const isOvertakingArsonist = hasScenario(state, 'overtaking_arsonist')
  const isOriginalHero = hasScenario(state, 'original_hero')
  const isHR = state.mapId === 'highrise'

  state.hazards = {}
  state.hotSpots = []
  state.hotSpotReserve = isSaveStructure ? 0 : cfg.hotSpotReserve
  state.hazmatCells = []
  state.destroyedElevators = []
  state.hazmatsRetrieved = 0
  state.clearedHotSpots = 0

  const interior = getInteriorCells(state.mapId)
  const canSpawnAt = (c: number) => interior.includes(c) && !isElevatorCell(state.mapId, c)

  const rollFirst = (): number => {
    if (isHR) {
      for (let i = 0; i < 24; i++) {
        const cand = rollRedDie(rng) * BOARD_COLS + 2
        if (canSpawnAt(cand)) return cand
      }
      return 22
    }
    return FIRST_EXPLOSION_CELLS[Math.floor(rng() * FIRST_EXPLOSION_CELLS.length)]
  }

  // Step 4: First Explosion
  const firstCell = rollFirst()
  state.hazards[firstCell] = 'fire'
  if (!isSaveStructure) state.hotSpots.push(firstCell)
  resolveExplosion(state, firstCell, undefined, recorder, {
    phase: 'setup_explosion',
    title: 'Setup · Blast 1',
    narrationPrefix: 'Initial explosion #1',
  })

  // Step 5: Second Explosion
  let lastBlack = 1
  for (let attempt = 0; attempt < 48; attempt++) {
    const r = rollRedDie(rng)
    const b = isHR ? 7 : rollBlackDie(rng)
    const candidate = r * BOARD_COLS + b
    if (canSpawnAt(candidate) && state.hazards[candidate] !== 'fire') {
      lastBlack = b
      state.hazards[candidate] = 'fire'
      if (!isSaveStructure) state.hotSpots.push(candidate)
      resolveExplosion(state, candidate, undefined, recorder, {
        phase: 'setup_explosion',
        title: 'Setup · Blast 2',
        narrationPrefix: 'Initial explosion #2',
      })
      break
    }
  }

  // Step 6: Third Explosion
  if (cfg.startExplosions >= 3) {
    const flippedBlack = 9 - lastBlack
    for (let attempt = 0; attempt < 48; attempt++) {
      const candidate = isHR
        ? 5 * BOARD_COLS + rollBlackDie(rng)
        : rollRedDie(rng) * BOARD_COLS + flippedBlack
      if (canSpawnAt(candidate) && state.hazards[candidate] !== 'fire') {
        state.hazards[candidate] = 'fire'
        if (!isSaveStructure) state.hotSpots.push(candidate)
        resolveExplosion(state, candidate, undefined, recorder, {
          phase: 'setup_explosion',
          title: 'Setup · Blast 3',
          narrationPrefix: 'Initial explosion #3',
        })
        break
      }
    }
  }

  // Step 7: Heroic 4th Explosion
  if (cfg.startExplosions >= 4) {
    for (let attempt = 0; attempt < 48; attempt++) {
      const candidate = isHR
        ? 1 * BOARD_COLS + rollBlackDie(rng)
        : rollRedDie(rng) * BOARD_COLS + rollBlackDie(rng)
      if (canSpawnAt(candidate) && state.hazards[candidate] !== 'fire') {
        state.hazards[candidate] = 'fire'
        if (!isSaveStructure) state.hotSpots.push(candidate)
        resolveExplosion(state, candidate, undefined, recorder, {
          phase: 'setup_explosion',
          title: 'Setup · Blast 4',
          narrationPrefix: 'Heroic explosion #4',
        })
        break
      }
    }
  }

  // Remove any exterior fire generated by setup explosions & guard against instant collapse
  const exteriorBefore = Object.keys(state.hazards)
    .map(Number)
    .filter((c) => isOutsideBuilding(c) && state.hazards[c] === 'fire')
  removeExteriorFire(state)
  const dmgWalls = Object.values(state.boundaries).filter((b) => b.kind === 'wall' && b.status > 0)
  let totalDamage = countWallDamage(state)
  let idx = 0
  while (totalDamage >= LOSE_DAMAGE - 4 && idx < dmgWalls.length) {
    dmgWalls[idx].status = 0
    totalDamage = countWallDamage(state)
    idx++
  }
  if (exteriorBefore.length > 0 && recorder) {
    recorder.push(state, {
      phase: 'exterior_cleanup',
      title: 'Setup · Cleanup',
      narration: `Cleared ${exteriorBefore.length} stray fire marker${exteriorBefore.length === 1 ? '' : 's'} blown outside the building.`,
      severity: 'info',
      focusCells: exteriorBefore,
    })
  }

  // Step 8: Hazmat barrels
  const hazmatTarget = isSaveStructure
    ? 0
    : isUnmarkedHazards
      ? 0
      : isOvertakingArsonist
        ? 6
        : cfg.hazmatCount
  const safeForHazmat = interior.filter((c) => state.hazards[c] !== 'fire')
  for (let i = 0; i < hazmatTarget; i++) {
    const available = safeForHazmat.filter((c) => !state.hazmatCells.includes(c))
    if (available.length === 0) break
    let chosen: number | null = null
    for (let attempt = 0; attempt < 32; attempt++) {
      const candidate = interior[Math.floor(rng() * interior.length)]
      if (state.hazards[candidate] !== 'fire' && !state.hazmatCells.includes(candidate)) {
        chosen = candidate
        break
      }
    }
    if (chosen === null) chosen = available[Math.floor(rng() * available.length)]
    state.hazmatCells.push(chosen)
  }
  if (state.hazmatCells.length > 0 && recorder) {
    recorder.push(state, {
      phase: 'setup_hazmat',
      title: 'Setup · Hazmat',
      narration: `Placed ${state.hazmatCells.length} hazmat barrel${state.hazmatCells.length === 1 ? '' : 's'}${isOvertakingArsonist ? ' (Overtaking Arsonist)' : ''}.`,
      severity: 'warning',
      focusCells: state.hazmatCells.slice(),
      soundCue: 'pickup',
    })
  }

  // Step 9: Starting POIs (skipped in Save the Structure)
  if (isSaveStructure) {
    for (const victim of state.victims) {
      victim.status = 'hidden'
      victim.location = null
    }
  } else {
    const placedPoiCells = new Set<number>()
    for (const victim of state.victims) {
      if (victim.status !== 'unrevealed') continue
      let chosen: number | null = null
      for (let attempt = 0; attempt < 32; attempt++) {
        const candidate = interior[Math.floor(rng() * interior.length)]
        if (state.hazards[candidate] !== 'fire' && !placedPoiCells.has(candidate)) {
          chosen = candidate
          break
        }
      }
      if (chosen === null) {
        const fallback = interior.filter((c) => state.hazards[c] !== 'fire' && !placedPoiCells.has(c))
        if (fallback.length > 0) chosen = fallback[0]
      }
      if (chosen !== null) {
        victim.location = chosen
        placedPoiCells.add(chosen)
      }
    }
    if (placedPoiCells.size > 0 && recorder) {
      const poiList = Array.from(placedPoiCells)
      recorder.push(state, {
        phase: 'setup_poi',
        title: 'Setup · POIs',
        narration: `Placed ${poiList.length} starting Points of Interest (${poiList.map(formatCellCoords).join('; ')}).`,
        severity: 'info',
        focusCells: poiList,
        soundCue: 'pickup',
      })
    }
  }

  // Step 11: Hot Spots
  const baseHotSpotCount = state.hotSpots.length
  if (isSaveStructure) {
    const targetHotSpots = effectiveDifficulty === 'heroic' ? 24 : 18
    const pool = shuffleArray(interior, rng)
    state.hotSpots = pool.slice(0, Math.min(targetHotSpots, pool.length))
    state.hotSpotCap = state.hotSpots.length
    state.hotSpotReserve = 0
    if (state.hotSpots.length > 0 && recorder) {
      recorder.push(state, {
        phase: 'setup_hotspot',
        title: 'Setup · Hot Spots',
        narration: `Placed ${state.hotSpots.length} structural hot spots for Save the Structure.`,
        severity: 'warning',
        focusCells: state.hotSpots.slice(),
        soundCue: 'turn',
      })
    }
  } else {
    const playerExtraHotSpots = state.players.length >= 4 ? 3 : state.players.length === 3 ? 2 : 0
    const scenarioExtraHotSpots = isOriginalHero ? 3 : 0
    const extraCount = cfg.extraHotSpots + playerExtraHotSpots + scenarioExtraHotSpots
    const addedHotSpots: number[] = []
    for (let i = 0; i < extraCount; i++) {
      const available = interior.filter((c) => !state.hotSpots.includes(c))
      if (available.length === 0) break
      let chosen: number | null = null
      for (let attempt = 0; attempt < 32; attempt++) {
        const candidate = interior[Math.floor(rng() * interior.length)]
        if (!state.hotSpots.includes(candidate)) {
          chosen = candidate
          break
        }
      }
      if (chosen === null) chosen = available[Math.floor(rng() * available.length)]
      state.hotSpots.push(chosen)
      addedHotSpots.push(chosen)
    }
    state.hotSpotCap = state.hotSpots.length + cfg.hotSpotReserve
    if ((addedHotSpots.length > 0 || baseHotSpotCount > 0) && recorder) {
      recorder.push(state, {
        phase: 'setup_hotspot',
        title: 'Setup · Hot Spots',
        narration: `Placed ${addedHotSpots.length} additional hot spot${addedHotSpots.length === 1 ? '' : 's'} (${state.hotSpots.length} active, ${state.hotSpotReserve ?? 0} in reserve).`,
        severity: 'warning',
        focusCells: addedHotSpots.length > 0 ? addedHotSpots : state.hotSpots.slice(),
        secondaryCells: state.hotSpots.slice(0, baseHotSpotCount),
        soundCue: 'turn',
      })
    }
  }
  state.lastExplosionCell = null
}

export function createInitialRoomState(
  id: string,
  name: string,
  mode: GameMode,
  players: Player[] = [],
  rng: RngFn = Math.random,
  mapId: MapId = DEFAULT_MAP_ID,
  ruleset: Ruleset = DEFAULT_RULESET,
  difficulty: Difficulty = DEFAULT_DIFFICULTY,
  vehicles?: VehicleState,
  scenarios: ScenarioId[] = [],
): RoomState {
  const now = Date.now()
  const activeScenarios = ruleset === 'experienced' ? scenarios.slice() : []
  const effectiveDifficulty: Difficulty =
    ruleset === 'experienced' && activeScenarios.includes('original_hero') ? 'heroic' : difficulty
  const diffCfg = getDifficultyConfig(effectiveDifficulty)
  const initializedPlayers =
    ruleset === 'experienced' && activeScenarios.includes('lone_engine') && players.length > 0
      ? assignRandomRolesForLoneEngine(players, rng)
      : players.map((p) => initializePlayerForRuleset(p, ruleset))

  const state: RoomState = {
    id,
    name,
    mode,
    mapId,
    ruleset,
    difficulty: effectiveDifficulty,
    phase: 'waiting',
    revision: 1,
    players: initializedPlayers,
    boundaries: createInitialBoundaries(mapId),
    hazards: ruleset === 'experienced' ? {} : createInitialHazards(),
    hotSpots: [],
    hotSpotCap: ruleset === 'experienced' ? diffCfg.hotSpotCap : 0,
    hotSpotReserve: ruleset === 'experienced' ? diffCfg.hotSpotReserve : 0,
    hazmatCells: [],
    vehicles: vehicles ? { ...vehicles } : { ...UNPLACED_VEHICLES },
    pendingDeckGun: null,
    victims: createInitialVictims(rng),
    currentPlayerIndex: 0,
    turnNumber: 1,
    turnActionTaken: false,
    startedOnEngineBay: false,
    commandApSpentOnCafs: 0,
    outcome: null,
    outcomeReason: null,
    eventLog: [],
    chatMessages: [],
    lastExplosionCell: null,
    lastTurnEffects: createEmptyTurnEffects(),
    undoStack: [],
    scenarios: activeScenarios,
    destroyedElevators: [],
    hazmatsRetrieved: 0,
    clearedHotSpots: 0,
    updatedAt: now,
  }
  const setupRecorder = createResolutionRecorder('setup', 0)
  if (ruleset === 'experienced') {
    setupExperiencedHazards(state, rng, setupRecorder)
    const vehicleMsg =
      mapId === 'highrise'
        ? 'Place the Fire Engine on the board (no Ambulance on High Rise).'
        : 'Place the Fire Engine, then the Ambulance on the board.'
    const scenarioNote =
      activeScenarios.length > 0 ? ` Scenarios: ${activeScenarios.length} active.` : ''
    pushEvent(
      state,
      `Experienced (${diffCfg.label}) initialized: ${state.hotSpots.length} hot spots (${state.hotSpotReserve ?? 0} reserve) and ${state.hazmatCells.length} hazmat barrels.${scenarioNote} ${vehicleMsg}`,
      'info',
      { turnNumber: 0, category: 'team' },
    )
  } else {
    recordFamilySetupSteps(state, setupRecorder)
    pushEvent(state, 'Board initialized. Place firefighters outside the building to begin.', 'info', {
      turnNumber: 0,
      category: 'team',
    })
  }
  state.setupSteps = setupRecorder.finalize()
  return state
}

export function rebuildBoardForSettings(state: RoomState, rng: RngFn = Math.random): void {
  const activeScenarios = state.ruleset === 'experienced' ? (state.scenarios ?? []).slice() : []
  state.scenarios = activeScenarios
  if (state.ruleset === 'experienced' && activeScenarios.includes('original_hero')) {
    state.difficulty = 'heroic'
  }
  state.boundaries = createInitialBoundaries(state.mapId)
  state.victims = createInitialVictims(rng)
  state.vehicles = { ...UNPLACED_VEHICLES }
  state.pendingDeckGun = null
  state.turnActionTaken = false
  state.startedOnEngineBay = false
  state.commandApSpentOnCafs = 0
  state.lastExplosionCell = null
  state.lastTurnEffects = createEmptyTurnEffects()
  state.undoStack = []
  state.destroyedElevators = []
  state.hazmatsRetrieved = 0
  state.clearedHotSpots = 0
  state.players =
    state.ruleset === 'experienced' && activeScenarios.includes('lone_engine') && state.players.length > 0
      ? assignRandomRolesForLoneEngine(state.players, rng)
      : state.players.map((p) => initializePlayerForRuleset(p, state.ruleset))
  const setupRecorder = createResolutionRecorder('setup', 0)
  if (state.ruleset === 'experienced') {
    setupExperiencedHazards(state, rng, setupRecorder)
  } else {
    state.hazards = createInitialHazards()
    state.hotSpots = []
    state.hotSpotCap = 0
    state.hotSpotReserve = 0
    state.hazmatCells = []
    recordFamilySetupSteps(state, setupRecorder)
  }
  state.setupSteps = setupRecorder.finalize()
  state.revision += 1
  state.updatedAt = Date.now()
}

export function resetRoomState(state: RoomState, rng: RngFn = Math.random): RoomState {
  const next = createInitialRoomState(
    state.id,
    state.name,
    state.mode,
    state.players,
    rng,
    state.mapId,
    state.ruleset,
    state.difficulty,
    undefined,
    state.scenarios ?? [],
  )
  next.revision = state.revision + 1
  next.chatMessages = state.chatMessages.slice(-20)
  next.phase = state.mode === 'solo' || state.players.length >= MIN_MULTIPLAYER_PLAYERS ? 'playing' : 'waiting'
  pushEvent(
    next,
    next.ruleset === 'experienced'
      ? next.mapId === 'highrise'
        ? 'Game reset. Place the Fire Engine on the board.'
        : 'Game reset. Place the Fire Engine, then the Ambulance on the board.'
      : 'Game reset. Choose starting exterior positions.',
    'info',
    { turnNumber: 0, category: 'team' },
  )
  return next
}

export function toRoomSummary(state: RoomState): RoomSummary {
  return {
    id: state.id,
    name: state.name,
    mapId: state.mapId,
    ruleset: state.ruleset,
    difficulty: state.difficulty,
    phase: state.phase,
    playerCount: state.players.length,
    maxPlayers: 6,
    turnNumber: state.turnNumber,
    updatedAt: state.updatedAt,
  }
}

export function countRescued(state: Pick<RoomState, 'victims'>): number {
  return state.victims.filter((v) => v.status === 'saved').length
}

export function countLost(state: Pick<RoomState, 'victims'>): number {
  return state.victims.filter((v) => v.status === 'lost').length
}

export function countWallDamage(state: Pick<RoomState, 'boundaries'>): number {
  let total = 0
  for (const key in state.boundaries) {
    const b = state.boundaries[key]
    if (b.kind === 'wall') total += b.status
  }
  return total
}

export function isValidStartingCell(loc: number, mapId?: MapId): boolean {
  if (isRestrictedCell(mapId, loc)) return false
  if (mapId === 'highrise' && isElevatorCell(mapId, loc)) return true
  return isOutsideBuilding(loc)
}

export function getClearHotSpotBlockReason(state: RoomState, player: Player): string | null {
  if (state.ruleset !== 'experienced' || getPlayerRole(player) !== 'engineer') {
    return 'Only the Structural Engineer can clear Hot Spots.'
  }
  if (state.phase !== 'playing' || player.location === -1) return 'Deploy first.'
  if (!state.hotSpots.includes(player.location)) return 'Stand on a Hot Spot to clear it.'
  if (hasFireOnOrAdjacent(state, player.location)) {
    return 'Cannot clear while your space or any adjacent space has Fire.'
  }
  if (player.ap < AP_COSTS.clearHotSpot) return 'Need 1 AP to clear a Hot Spot.'
  return null
}

export function canClearHotSpot(state: RoomState, player: Player): boolean {
  return getClearHotSpotBlockReason(state, player) === null
}

export function getRepairWallBlockReason(state: RoomState, player: Player, key: string): string | null {
  if (state.ruleset !== 'experienced' || getPlayerRole(player) !== 'engineer') {
    return 'Only the Structural Engineer can repair walls.'
  }
  if (state.phase !== 'playing' || player.location === -1) return 'Deploy first.'
  const bnd = state.boundaries[key]
  if (!bnd || bnd.kind !== 'wall') return 'No wall at that edge.'
  if (bnd.wallType === 'reinforced') return 'Reinforced walls cannot be repaired or damaged.'
  if (bnd.status !== 1) return 'Only damaged (not destroyed) walls can be repaired.'
  if (!isBoundaryAdjacentToCell(bnd, player.location)) return 'Move next to the damaged wall to repair it.'
  if (hasFireOnOrAdjacent(state, player.location)) {
    return 'Cannot repair while your space or any adjacent space has Fire.'
  }
  if (player.ap < AP_COSTS.repairWall) return 'Need 2 AP to repair a wall.'
  return null
}

export function canRepairWall(state: RoomState, player: Player, key: string): boolean {
  return getRepairWallBlockReason(state, player, key) === null
}

export function getLobbyTransitDestinations(state: RoomState, player: Player): number[] {
  if (state.mapId !== 'highrise' || state.ruleset !== 'experienced') return []
  if (state.phase !== 'playing' || player.location === -1) return []
  if (player.ap < AP_COSTS.lobbyTransit) return []
  const lobbyShafts = HIGHRISE_ELEVATOR_CELLS.filter((c) => isElevatorInLobby(state, c))
  if (lobbyShafts.length === 0) return []
  const engineCells = getAllHighRiseEngineCells()
  if (lobbyShafts.includes(player.location as (typeof HIGHRISE_ELEVATOR_CELLS)[number])) {
    return engineCells
  }
  if (engineCells.includes(player.location)) {
    return [...lobbyShafts]
  }
  return []
}

export function getLadderMoveCost(_state: Pick<RoomState, 'ruleset' | 'victims'>, player: Player): number {
  if (player.carriedHazmat || player.carriedVictimId !== null) {
    return AP_COSTS.ladderMoveCarrying
  }
  return AP_COSTS.ladderMove
}

export function getLadderMoveDestinations(state: RoomState, player: Player): number[] {
  if (state.mapId !== 'highrise' || state.ruleset !== 'experienced') return []
  if (state.phase !== 'playing' || player.location === -1) return []
  if (!state.vehicles.engineSpot) return []
  const engineCells = getEngineSpotConfig(state.vehicles.engineSpot, 'highrise').cells
  const cost = getLadderMoveCost(state, player)
  if (player.ap < cost) return []

  const results: number[] = []
  if (engineCells.includes(player.location)) {
    for (const adj of getAdjacentCells(player.location)) {
      if (!isInsideBuilding(adj)) continue
      const bnd = getBoundary(state, player.location, adj)
      if (!bnd || bnd.kind !== 'wall' || bnd.status !== 2) continue
      if (state.hazards[adj] === 'fire' && (player.carriedHazmat || player.carriedVictimId !== null || (player.ledVictimId ?? null) !== null)) {
        continue
      }
      if (state.hazards[adj] === 'fire' && player.ap <= cost) continue
      results.push(adj)
    }
  } else if (isInsideBuilding(player.location)) {
    for (const adj of getAdjacentCells(player.location)) {
      if (!engineCells.includes(adj)) continue
      const bnd = getBoundary(state, player.location, adj)
      if (!bnd || bnd.kind !== 'wall' || bnd.status !== 2) continue
      results.push(adj)
    }
  }
  return results
}

export function canTreatKnockedDownPlayer(
  state: RoomState,
  actor: Player,
  targetPlayerId: string,
): boolean {
  if (state.ruleset !== 'experienced' || !hasScenario(state, 'friend_in_need')) return false
  if (state.phase !== 'playing' || actor.location === -1) return false
  const target = state.players.find((p) => p.id === targetPlayerId)
  if (!target || !target.knockedDown || target.location !== actor.location) return false
  const inRescueSpot =
    isInAmbulanceBay(state, target.location) ||
    (state.mapId === 'highrise' && (isElevatorInLobby(state, target.location) || isInEngineBay(state, target.location)))
  if (inRescueSpot) return true
  if (getPlayerRole(actor) !== 'paramedic') return false
  if (state.hazards[actor.location] === 'fire') return false
  return actor.ap >= AP_COSTS.treatPlayer
}

export function isLegalMoveCell(state: RoomState, player: Player, targetLoc: number): boolean {
  if (state.phase !== 'playing') return false
  if (player.knockedDown) return false
  if (player.location === -1) return isValidStartingCell(targetLoc, state.mapId)
  if (targetLoc === player.location) return false
  if (isRestrictedCell(state.mapId, targetLoc)) return false
  if (!isAdjacent(player.location, targetLoc)) return false

  const boundary = getBoundary(state, player.location, targetLoc)
  if (!isPassable(boundary)) return false
  // High Rise rule: exiting/entering an exterior wall requires Ladder Move (not normal 1 AP move)
  if (
    state.mapId === 'highrise' &&
    isOutsideBuilding(player.location) !== isOutsideBuilding(targetLoc)
  ) {
    return false
  }
  // High Rise rule: cannot walk out of an elevator that is in the Lobby unless using Lobby Transit
  if (
    state.mapId === 'highrise' &&
    (isElevatorInLobby(state, player.location) || isElevatorInLobby(state, targetLoc))
  ) {
    return false
  }

  const targetHazard = state.hazards[targetLoc]
  if (
    targetHazard === 'fire' &&
    (player.carriedVictimId !== null || (player.ledVictimId ?? null) !== null || player.carriedHazmat)
  ) {
    return false
  }

  const cost = getMoveApCost(state, player, targetHazard)
  const moveBudget = getMoveBudget(state, player)
  if (moveBudget < cost) return false
  // Cannot end turn standing in fire: must have at least 1 regular or move AP left to leave
  if (targetHazard === 'fire' && moveBudget <= AP_COSTS.moveToFireCell) return false

  return true
}

export function canExtinguishCell(state: RoomState, player: Player, targetLoc: number): boolean {
  if (state.phase !== 'playing' || player.location === -1 || player.knockedDown) return false
  if (state.ruleset === 'experienced' && getPlayerRole(player) === 'engineer') return false
  if (isElevatorDestroyed(state, targetLoc)) return false
  const hazard = state.hazards[targetLoc]
  if (!hazard) return false
  if (targetLoc !== player.location) {
    if (!isAdjacent(player.location, targetLoc)) return false
    if (!isPassable(getBoundary(state, player.location, targetLoc))) return false
  }
  const costs = getExtinguishCosts(state, player)
  return getExtinguishBudget(state, player) >= costs.smoke
}

export function canToggleDoor(state: RoomState, player: Player, key: string): boolean {
  if (state.phase !== 'playing' || player.location === -1 || player.knockedDown) return false
  const bnd = state.boundaries[key]
  if (!bnd || bnd.kind !== 'door' || bnd.status === 2) return false
  if (bnd.isElevatorDoor) {
    if (isElevatorDestroyed(state, bnd.a) || isElevatorDestroyed(state, bnd.b)) return false
    if (!isBoundaryAdjacentToCell(bnd, player.location)) return false
    return player.ap >= AP_COSTS.elevatorDoor
  }
  if (!isBoundaryAdjacentToCell(bnd, player.location)) return false
  return player.ap >= AP_COSTS.toggleDoor
}

export function canDamageWall(state: RoomState, player: Player, key: string): boolean {
  if (state.phase !== 'playing' || player.location === -1 || player.knockedDown) return false
  const bnd = state.boundaries[key]
  if (!bnd || bnd.kind !== 'wall' || bnd.status === 2) return false
  if (bnd.wallType === 'reinforced') return false
  if (!isBoundaryAdjacentToCell(bnd, player.location)) return false
  return player.ap >= getChopApCost(state, player)
}

/**
 * Returns orthogonally adjacent splash-over cells reached from `targetCell`.
 * Water is blocked by intact/damaged walls and closed doors, but may cross
 * quadrant boundaries and reach exterior border cells via open doors or destroyed walls.
 */
export function getDeckGunSplashCells(
  state: Pick<RoomState, 'boundaries'>,
  targetCell: number,
): number[] {
  const splash: number[] = []
  for (const adj of getAdjacentCells(targetCell)) {
    const bnd = state.boundaries[boundaryKey(targetCell, adj)]
    if (!bnd || (bnd.kind === 'door' && bnd.status >= 1) || (bnd.kind === 'wall' && bnd.status === 2 && bnd.wallType !== 'shared' && bnd.wallType !== 'reinforced')) {
      splash.push(adj)
    }
  }
  return splash
}

export function getDeckGunApCost(player: Player): number {
  return getPlayerRole(player) === 'driver' ? AP_COSTS.fireDeckGunDriver : AP_COSTS.fireDeckGun
}

export function getDeckGunBlockReason(state: RoomState, player: Player): string | null {
  if (state.ruleset !== 'experienced') return 'Deck Gun is only available in Experienced mode.'
  if (hasScenario(state, 'murphy_strikes')) return 'Deck Gun is disabled by Murphy Strikes.'
  if (state.phase !== 'playing') return 'Wait for the game to start.'
  if (player.knockedDown) return 'Cannot fire while knocked down.'
  if (state.pendingDeckGun) return 'Confirm the active Deck Gun shot first.'
  if (!state.vehicles.engineSpot || (state.mapId !== 'highrise' && !state.vehicles.ambulanceSpot)) {
    return 'Place required vehicles on the board first.'
  }
  if (player.location === -1 || !isInEngineBay(state, player.location)) {
    return 'Stand on one of the Fire Engine parking cells to fire the Deck Gun.'
  }
  const gunCost = getDeckGunApCost(player)
  if (player.ap < gunCost) {
    return `Need ${gunCost} AP to fire the Deck Gun.`
  }
  const eng = getEngineSpotConfig(state.vehicles.engineSpot, state.mapId)
  const blockingCrew = state.players.filter(
    (p) => p.location !== -1 && isCellInQuadrant(p.location, eng.quadrant),
  )
  if (blockingCrew.length > 0) {
    const names = blockingCrew.map((p) => p.name)
    const who =
      names.length === 1
        ? `${names[0]} is`
        : names.length === 2
          ? `${names[0]} and ${names[1]} are`
          : `${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]} are`
    return `Cannot fire while ${who} inside ${eng.quadrantLabel}.`
  }
  return null
}

export function canFireDeckGun(state: RoomState, player: Player): boolean {
  return getDeckGunBlockReason(state, player) === null
}

export function getDriveVehicleBlockReason(
  state: RoomState,
  player: Player,
  vehicle: 'engine' | 'ambulance',
): string | null {
  if (state.ruleset !== 'experienced') return 'Emergency vehicles are only available in Experienced mode.'
  if (state.phase !== 'playing') return 'Wait for the game to start.'
  if (player.knockedDown) return 'Cannot drive while knocked down.'
  if (getPendingVehiclePlacement(state)) return 'Place required vehicles on the board first.'
  if (state.pendingDeckGun) return 'Confirm the active Deck Gun shot before driving.'
  if (player.location === -1) return 'Deploy your firefighter first.'
  if (vehicle === 'engine') {
    if (!state.vehicles.engineSpot) return 'Place the Fire Engine first.'
    if (!isInEngineBay(state, player.location)) {
      return 'Stand on one of the Fire Engine spaces to drive it.'
    }
  } else {
    if (state.mapId === 'highrise') return 'There is no Ambulance on the High Rise board.'
    if (!state.vehicles.ambulanceSpot) return 'Place the Ambulance first.'
  }
  return null
}

export function getCrewChangeBlockReason(state: RoomState, player: Player): string | null {
  if (state.ruleset !== 'experienced') return 'Crew Change is only available in Experienced mode.'
  if (hasScenario(state, 'lone_engine')) return 'Crew Change is disabled in A Lone Engine Company.'
  if (state.phase !== 'playing') return 'Wait for the game to start.'
  if (player.knockedDown) return 'Cannot swap roles while knocked down.'
  if (getPendingVehiclePlacement(state)) return 'Place required vehicles on the board first.'
  if (state.pendingDeckGun) return 'Confirm the active Deck Gun shot first.'
  if (player.location === -1 || !isInEngineBay(state, player.location)) {
    return 'Stand on the Fire Engine bay to change roles.'
  }
  if (!state.startedOnEngineBay) {
    return 'You must start your turn on the Fire Engine bay to perform a Crew Change.'
  }
  if (state.turnActionTaken) {
    return 'Crew Change must be the first action of your turn.'
  }
  if (player.ap < AP_COSTS.swapRole) {
    return 'Need 2 AP to swap specialist roles.'
  }
  return null
}

export function canPerformCrewChange(state: RoomState, player: Player): boolean {
  return getCrewChangeBlockReason(state, player) === null
}

export function getCafsCommandRemaining(state: Pick<RoomState, 'commandApSpentOnCafs'>): number {
  return Math.max(0, MAX_CAFS_COMMAND_AP - (state.commandApSpentOnCafs ?? 0))
}

/**
 * Follows the official 48-cell POI Replenishment arrow map (PDF p.10) from `startCell`
 * until reaching an interior cell free of hazards, firefighters, and existing POIs.
 * Returns null if the inner 8-cell loop has no valid cell (caller must reroll).
 */
export function resolvePoiRedirect(
  state: Pick<RoomState, 'hazards' | 'players' | 'mapId'>,
  startCell: number,
  occupiedPoiCells: ReadonlySet<number>,
): number | null {
  const occupiedByPlayer = new Set<number>()
  for (const p of state.players) {
    if (p.location !== -1) occupiedByPlayer.add(p.location)
  }
  const visited = new Set<number>()
  let cur: number | undefined = startCell
  while (cur !== undefined && !visited.has(cur)) {
    visited.add(cur)
    if (
      !isElevatorCell(state.mapId, cur) &&
      !state.hazards[cur] &&
      !occupiedByPlayer.has(cur) &&
      !occupiedPoiCells.has(cur)
    ) {
      return cur
    }
    cur = POI_REDIRECT_MAP[cur]
  }
  return null
}

export interface CellActionPreview {
  label: string
  apCost: number
  kind: 'deploy' | 'move' | 'extinguish' | 'scan' | 'deckgun'
}

/** Shared preview helper so hover AP cost badges always match actual engine deductions. */
export function getCellActionPreview(
  state: RoomState,
  player: Player | undefined,
  mode: 'auto' | 'extinguish-1' | 'extinguish-2' | 'scan' | 'deckgun',
  cellNum: number,
): CellActionPreview | null {
  if (state.phase !== 'playing' || !player || player.knockedDown) return null
  if (getPendingVehiclePlacement(state)) return null
  if (player.location === -1) {
    return isValidStartingCell(cellNum, state.mapId) ? { label: 'Deploy', apCost: 0, kind: 'deploy' } : null
  }

  if (mode === 'scan') {
    if (state.ruleset !== 'experienced' || getPlayerRole(player) !== 'imaging') return null
    if (player.ap < AP_COSTS.thermalScan) return null
    const hasPoi = state.victims.some((v) => v.status === 'unrevealed' && v.location === cellNum)
    return hasPoi ? { label: 'Scan 1 AP', apCost: AP_COSTS.thermalScan, kind: 'scan' } : null
  }

  if (mode === 'deckgun') {
    return null
  }

  const hazard = state.hazards[cellNum]
  const extCosts = getExtinguishCosts(state, player)
  const extBudget = getExtinguishBudget(state, player)

  if (mode === 'extinguish-1') {
    if (!hazard || !canExtinguishCell(state, player, cellNum)) return null
    return { label: `${extCosts.smoke} AP`, apCost: extCosts.smoke, kind: 'extinguish' }
  }
  if (mode === 'extinguish-2') {
    if (!hazard || !canExtinguishCell(state, player, cellNum)) return null
    const apCost = hazard === 'fire' && extBudget >= extCosts.removeFire ? extCosts.removeFire : extCosts.fireToSmoke
    return { label: `${apCost} AP`, apCost, kind: 'extinguish' }
  }

  if (hazard && cellNum === player.location && canExtinguishCell(state, player, cellNum)) {
    const apCost = hazard === 'fire' && extBudget >= extCosts.removeFire ? extCosts.removeFire : extCosts.fireToSmoke
    return { label: `${apCost} AP`, apCost, kind: 'extinguish' }
  }
  if (hazard && !isLegalMoveCell(state, player, cellNum) && canExtinguishCell(state, player, cellNum)) {
    const apCost = hazard === 'fire' && extBudget >= extCosts.removeFire ? extCosts.removeFire : extCosts.fireToSmoke
    return { label: `${apCost} AP`, apCost, kind: 'extinguish' }
  }
  if (isLegalMoveCell(state, player, cellNum)) {
    const apCost = getMoveApCost(state, player, hazard)
    return { label: `${apCost} AP`, apCost, kind: 'move' }
  }
  if (getLadderMoveDestinations(state, player).includes(cellNum)) {
    const apCost = getLadderMoveCost(state, player)
    return { label: `Ladder ${apCost} AP`, apCost, kind: 'move' }
  }
  if (getLobbyTransitDestinations(state, player).includes(cellNum)) {
    return { label: `Lobby ${AP_COSTS.lobbyTransit} AP`, apCost: AP_COSTS.lobbyTransit, kind: 'move' }
  }
  return null
}

function cloneTurnEffects(effects: TurnEffects | undefined): TurnEffects {
  return {
    smoke: effects ? effects.smoke.slice() : [],
    ignited: effects ? effects.ignited.slice() : [],
    flashover: effects ? effects.flashover.slice() : [],
    explosion: effects ? effects.explosion : null,
    flareUps: effects?.flareUps ? effects.flareUps.slice() : [],
    hazmatBlasts: effects?.hazmatBlasts ? effects.hazmatBlasts.slice() : [],
  }
}

function snapshotForUndo(state: RoomState): UndoSnapshot {
  return {
    players: state.players.map((p) => ({ ...p })),
    boundaries: Object.fromEntries(
      Object.entries(state.boundaries).map(([k, v]) => [k, { ...v }]),
    ),
    hazards: { ...state.hazards },
    victims: state.victims.map((v) => ({ ...v })),
    hotSpots: state.hotSpots ? state.hotSpots.slice() : [],
    hotSpotReserve: state.hotSpotReserve ?? 0,
    hazmatCells: state.hazmatCells ? state.hazmatCells.slice() : [],
    vehicles: { ...state.vehicles },
    turnActionTaken: Boolean(state.turnActionTaken),
    startedOnEngineBay: Boolean(state.startedOnEngineBay),
    commandApSpentOnCafs: state.commandApSpentOnCafs ?? 0,
    lastTurnEffects: cloneTurnEffects(state.lastTurnEffects),
    lastExplosionCell: state.lastExplosionCell,
    destroyedElevators: state.destroyedElevators ? state.destroyedElevators.slice() : [],
    hazmatsRetrieved: state.hazmatsRetrieved ?? 0,
    clearedHotSpots: state.clearedHotSpots ?? 0,
  }
}

function pushUndoSnapshot(state: RoomState, snapshot: UndoSnapshot): void {
  const stack = state.undoStack ? state.undoStack.slice() : []
  stack.push(snapshot)
  if (stack.length > MAX_UNDO_STEPS) {
    stack.splice(0, stack.length - MAX_UNDO_STEPS)
  }
  state.undoStack = stack
}

function cloneState(state: RoomState): RoomState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    boundaries: Object.fromEntries(
      Object.entries(state.boundaries).map(([k, v]) => [k, { ...v }]),
    ),
    hazards: { ...state.hazards },
    hotSpots: Array.isArray(state.hotSpots) ? state.hotSpots.slice() : [],
    hotSpotReserve: state.hotSpotReserve ?? (state.ruleset === 'experienced' ? getDifficultyConfig(state.difficulty).hotSpotReserve : 0),
    hazmatCells: Array.isArray(state.hazmatCells) ? state.hazmatCells.slice() : [],
    vehicles: state.vehicles ? { ...state.vehicles } : { ...UNPLACED_VEHICLES },
    pendingDeckGun: state.pendingDeckGun
      ? { ...state.pendingDeckGun, splashCells: state.pendingDeckGun.splashCells.slice() }
      : null,
    victims: state.victims.map((v) => ({ ...v })),
    turnActionTaken: Boolean(state.turnActionTaken),
    startedOnEngineBay: Boolean(state.startedOnEngineBay),
    commandApSpentOnCafs: state.commandApSpentOnCafs ?? 0,
    eventLog: state.eventLog.slice(),
    chatMessages: state.chatMessages.slice(),
    lastTurnEffects: cloneTurnEffects(state.lastTurnEffects),
    undoStack: Array.isArray(state.undoStack) ? state.undoStack.slice() : [],
    scenarios: Array.isArray(state.scenarios) ? state.scenarios.slice() : [],
    destroyedElevators: Array.isArray(state.destroyedElevators) ? state.destroyedElevators.slice() : [],
    hazmatsRetrieved: state.hazmatsRetrieved ?? 0,
    clearedHotSpots: state.clearedHotSpots ?? 0,
  }
}

function evaluateOutcome(state: RoomState): 'won' | 'lost' | null {
  const rescued = countRescued(state)
  const lost = countLost(state)
  const damage = countWallDamage(state)
  const isSaveStructure = hasScenario(state, 'save_structure')
  const isArsonist = hasScenario(state, 'overtaking_arsonist')
  const retrieved = state.hazmatsRetrieved ?? 0

  if (damage >= LOSE_DAMAGE) {
    state.phase = 'finished'
    state.outcome = 'lost'
    state.outcomeReason = `The building suffered ${damage} structural damage and collapsed.`
    pushEvent(state, state.outcomeReason, 'danger', { category: 'hazard' })
    return 'lost'
  }
  if (!isSaveStructure && lost >= LOSE_LOST) {
    state.phase = 'finished'
    state.outcome = 'lost'
    state.outcomeReason = `${lost} victims were lost in the fire.`
    pushEvent(state, state.outcomeReason, 'danger', { category: 'hazard' })
    return 'lost'
  }
  if (isSaveStructure && state.hotSpots.length === 0) {
    state.phase = 'finished'
    state.outcome = 'won'
    state.outcomeReason = 'All Hot Spots cleared! The structure has been saved.'
    pushEvent(state, state.outcomeReason, 'success', { category: 'rescue' })
    return 'won'
  }
  if (!isSaveStructure) {
    const victimsOk = rescued >= WIN_RESCUED
    const hazmatsOk = !isArsonist || retrieved >= WIN_HAZMATS_ARSONIST
    if (victimsOk && hazmatsOk) {
      state.phase = 'finished'
      state.outcome = 'won'
      state.outcomeReason = isArsonist
        ? `Great work! Your squad rescued ${rescued} victims and retrieved ${retrieved} hazmat evidence barrels.`
        : `Great work! Your squad rescued ${rescued} victims from the fire.`
      pushEvent(state, state.outcomeReason, 'success', { category: 'rescue' })
      return 'won'
    }
  }
  return null
}

function destroyElevatorShaft(
  state: RoomState,
  shaftCell: number,
  wasOpen: boolean,
  recorder?: ResolutionRecorder,
  doorKey?: string,
): { narration: string } {
  const destroyed = state.destroyedElevators ? state.destroyedElevators.slice() : []
  if (!destroyed.includes(shaftCell)) destroyed.push(shaftCell)
  state.destroyedElevators = destroyed
  state.hazards[shaftCell] = 'fire'
  const engineDest = state.vehicles.engineSpot
    ? getEngineSpotConfig(state.vehicles.engineSpot, state.mapId).cells[0]
    : HIGHRISE_ENGINE_FALLBACK

  // Remove any hazmat barrel sitting inside the destroyed elevator shaft
  let hazmatRemoved = false
  if (state.hazmatCells && state.hazmatCells.includes(shaftCell)) {
    state.hazmatCells = state.hazmatCells.filter((c) => c !== shaftCell)
    hazmatRemoved = true
    pushEvent(state, 'A hazmat barrel inside the destroyed elevator shaft was removed from the game.', 'warning', {
      category: 'hazard',
    })
  }

  // Any victim sitting inside the elevator shaft is lost
  let victimsLost = 0
  for (const victim of state.victims) {
    if (
      victim.location === shaftCell &&
      (victim.status === 'revealed' || victim.status === 'unrevealed') &&
      victim.carriedBy === null &&
      (victim.ledBy ?? null) === null
    ) {
      victim.status = 'lost'
      victim.location = null
      victim.carriedBy = null
      victim.ledBy = null
      victimsLost++
      pushEvent(state, `A ${VICTIM_LABELS[victim.kind].toLowerCase()} in the destroyed elevator was lost!`, 'danger', {
        category: 'hazard',
      })
    }
  }

  const affectedCells: number[] = []
  const affectedNames: string[] = []
  let knockedDownCount = 0
  for (const p of state.players) {
    if (p.location !== shaftCell) continue
    affectedCells.push(engineDest)
    affectedNames.push(p.name)
    if (wasOpen) {
      // Door open = cab on High Rise floor: firefighter is knocked down & returned to Fire Engine
      p.location = engineDest
      p.inLobby = false
      knockedDownCount++
      if (p.carriedVictimId !== null) {
        const carried = state.victims.find((v) => v.id === p.carriedVictimId)
        if (carried && (carried.status === 'revealed' || carried.status === 'unrevealed')) {
          carried.status = 'lost'
          carried.carriedBy = null
          carried.ledBy = null
          carried.location = null
          victimsLost++
        }
        p.carriedVictimId = null
      }
      if ((p.ledVictimId ?? null) !== null) {
        const led = state.victims.find((v) => v.id === p.ledVictimId)
        if (led && (led.status === 'revealed' || led.status === 'unrevealed')) {
          led.status = 'lost'
          led.carriedBy = null
          led.ledBy = null
          led.location = null
          victimsLost++
        }
        p.ledVictimId = null
      }
      if (p.carriedHazmat) {
        p.carriedHazmat = false
        hazmatRemoved = true
        pushEvent(state, `${p.name}'s hazmat barrel was destroyed with the open elevator shaft and removed.`, 'warning', {
          category: 'hazard',
          actorName: p.name,
        })
      }
      pushEvent(state, `${p.name} was knocked down in the open elevator when the door was destroyed and returned to the Fire Engine.`, 'danger', {
        category: 'hazard',
        actorName: p.name,
      })
    } else {
      // Door closed = waiting in Lobby: returned safely to Fire Engine without knock down
      p.location = engineDest
      p.inLobby = false
      pushEvent(state, `${p.name} was waiting in the Lobby and returned to the Fire Engine when the elevator shaft was destroyed (not a knock down).`, 'warning', {
        category: 'hazard',
        actorName: p.name,
      })
    }
  }

  pushEvent(state, 'An elevator door was destroyed! That elevator shaft is permanently out of service (2 permanent Fire markers).', 'danger', {
    category: 'hazard',
  })

  if (hasScenario(state, 'save_structure') && knockedDownCount > 0) {
    state.phase = 'finished'
    state.outcome = 'lost'
    state.outcomeReason = 'A firefighter was knocked down during Save the Structure!'
    pushEvent(state, state.outcomeReason, 'danger', { category: 'hazard' })
  }

  const extras: string[] = []
  if (affectedNames.length > 0) {
    extras.push(
      wasOpen
        ? `knocked down ${affectedNames.join(', ')} (returned to Fire Engine)`
        : `returned ${affectedNames.join(', ')} from Lobby to Fire Engine`,
    )
  }
  if (victimsLost > 0) extras.push(`${victimsLost} victim${victimsLost === 1 ? '' : 's'} lost`)
  if (hazmatRemoved) extras.push('hazmat removed')
  const narration =
    extras.length > 0
      ? `Elevator shaft destroyed at ${formatCellCoords(shaftCell)} — ${extras.join('; ')}.`
      : `Elevator door destroyed at ${formatCellCoords(shaftCell)} — shaft is permanently out of service.`

  if (recorder) {
    recorder.push(state, {
      phase: 'elevator_destroyed',
      title: 'Elevator Out',
      narration,
      severity: 'danger',
      focusCells: [shaftCell],
      secondaryCells: affectedCells,
      focusBoundaries: doorKey ? [doorKey] : undefined,
      links: affectedCells.length > 0 ? [{ from: shaftCell, to: engineDest, kind: 'redirect' }] : undefined,
      soundCue: 'explosion',
    })
  }
  return { narration }
}

const HIGHRISE_ENGINE_FALLBACK = 75

export function resolveExplosion(
  state: RoomState,
  origin: number,
  ignitedOut?: number[],
  recorder?: ResolutionRecorder,
  stepOpts?: { phase?: 'explosion' | 'setup_explosion'; title?: string; narrationPrefix?: string },
): void {
  state.lastExplosionCell = origin
  const { row: startRow, col: startCol } = toRowCol(origin)
  pushEvent(state, `Explosion at row ${startRow + 1}, col ${startCol + 1}!`, 'danger', {
    category: 'hazard',
  })

  const impactedBoundaries: string[] = []
  const newlyIgnited: number[] = []
  const links: ResolutionStepLink[] = []
  let wallsDamaged = 0
  let wallsDestroyed = 0
  let doorsBlown = 0
  const pendingDestroyedElevators: Array<{ shaft: number; doorKey: string; narration: string }> = []

  for (const { dr, dc } of CARDINAL_DIRS) {
    let curRow = startRow
    let curCol = startCol

    while (true) {
      const curCell = fromRowCol(curRow, curCol)
      const nextRow = curRow + dr
      const nextCol = curCol + dc
      const nextCell = fromRowCol(nextRow, nextCol)

      if (curCell === null || nextCell === null) break

      const bnd = getBoundary(state, curCell, nextCell)
      if (bnd) {
        if (bnd.kind === 'wall') {
          if (bnd.wallType === 'reinforced') {
            impactedBoundaries.push(bnd.key)
            break
          }
          if (bnd.wallType === 'light') {
            if (bnd.status < 2) {
              bnd.status = 2
              wallsDestroyed++
              impactedBoundaries.push(bnd.key)
              break
            }
          } else {
            if (bnd.status === 0) {
              bnd.status = 1
              wallsDamaged++
              impactedBoundaries.push(bnd.key)
              break
            }
            if (bnd.status === 1) {
              bnd.status = 2
              wallsDestroyed++
              impactedBoundaries.push(bnd.key)
              break
            }
          }
        } else if (bnd.kind === 'door') {
          if (bnd.status === 0) {
            const wasOpen = false
            bnd.status = 2
            doorsBlown++
            impactedBoundaries.push(bnd.key)
            if (bnd.isElevatorDoor) {
              const shaft = isElevatorCell(state.mapId, bnd.a) ? bnd.a : bnd.b
              const { narration } = destroyElevatorShaft(state, shaft, wasOpen, undefined, bnd.key)
              pendingDestroyedElevators.push({ shaft, doorKey: bnd.key, narration })
            }
            if (state.hazards[nextCell] === 'smoke') {
              state.hazards[nextCell] = 'fire'
              newlyIgnited.push(nextCell)
              links.push({ from: curCell, to: nextCell, kind: 'shockwave' })
              if (ignitedOut && !ignitedOut.includes(nextCell)) {
                ignitedOut.push(nextCell)
              }
            }
            break
          }
          if (bnd.status === 1) {
            const wasOpen = true
            bnd.status = 2
            doorsBlown++
            impactedBoundaries.push(bnd.key)
            if (bnd.isElevatorDoor) {
              const shaft = isElevatorCell(state.mapId, bnd.a) ? bnd.a : bnd.b
              const { narration } = destroyElevatorShaft(state, shaft, wasOpen, undefined, bnd.key)
              pendingDestroyedElevators.push({ shaft, doorKey: bnd.key, narration })
            }
          }
        }
      }

      if (state.hazards[nextCell] === 'fire') {
        links.push({ from: curCell, to: nextCell, kind: 'shockwave' })
        curRow = nextRow
        curCol = nextCol
        continue
      }

      state.hazards[nextCell] = 'fire'
      newlyIgnited.push(nextCell)
      links.push({ from: curCell, to: nextCell, kind: 'shockwave' })
      if (ignitedOut && !ignitedOut.includes(nextCell)) {
        ignitedOut.push(nextCell)
      }
      break
    }
  }

  if (recorder) {
    const parts: string[] = []
    if (newlyIgnited.length > 0) parts.push(`${newlyIgnited.length} cell${newlyIgnited.length === 1 ? '' : 's'} ignited`)
    if (wallsDamaged > 0) parts.push(`${wallsDamaged} wall${wallsDamaged === 1 ? '' : 's'} damaged`)
    if (wallsDestroyed > 0) parts.push(`${wallsDestroyed} wall${wallsDestroyed === 1 ? '' : 's'} destroyed`)
    if (doorsBlown > 0) parts.push(`${doorsBlown} door${doorsBlown === 1 ? '' : 's'} blown out`)
    const prefix = stepOpts?.narrationPrefix ?? 'Explosion'
    const summary = parts.length > 0 ? parts.join(', ') : 'shockwave contained'
    recorder.push(state, {
      phase: stepOpts?.phase ?? 'explosion',
      title: stepOpts?.title ?? 'Explosion',
      narration: `${prefix} at ${formatCellCoords(origin)} — ${summary}.`,
      severity: 'danger',
      focusCells: [origin],
      secondaryCells: newlyIgnited,
      focusBoundaries: impactedBoundaries,
      links,
      soundCue: 'explosion',
    })
    for (const el of pendingDestroyedElevators) {
      recorder.push(state, {
        phase: 'elevator_destroyed',
        title: 'Elevator Out',
        narration: el.narration,
        severity: 'danger',
        focusCells: [el.shaft],
        focusBoundaries: [el.doorKey],
        soundCue: 'explosion',
      })
    }
  }
}

export function resolveFlashover(
  state: RoomState,
  flashoverOut?: number[],
  recorder?: ResolutionRecorder,
  reasonLabel?: string,
): number {
  let converted = 0
  const allFlashed: number[] = []
  let changed = true
  while (changed) {
    changed = false
    const toIgnite: number[] = []
    for (const [cellStr, kind] of Object.entries(state.hazards)) {
      if (kind !== 'smoke') continue
      const cell = Number(cellStr)
      const neighbors = getAdjacentCells(cell)
      for (const adj of neighbors) {
        if (state.hazards[adj] === 'fire' && isPassable(getBoundary(state, cell, adj))) {
          toIgnite.push(cell)
          break
        }
      }
    }
    if (toIgnite.length > 0) {
      for (const cell of toIgnite) {
        state.hazards[cell] = 'fire'
        allFlashed.push(cell)
        if (flashoverOut && !flashoverOut.includes(cell)) {
          flashoverOut.push(cell)
        }
        converted++
      }
      changed = true
    }
  }
  if (converted > 0 && recorder) {
    recorder.push(state, {
      phase: 'flashover',
      title: 'Flashover',
      narration: `${reasonLabel ?? 'Flashover'} ignited ${converted} adjacent smoke space${converted === 1 ? '' : 's'}.`,
      severity: 'warning',
      focusCells: allFlashed,
      soundCue: 'explosion',
    })
  }
  return converted
}

function tryPlaceHotSpotFromReserve(
  state: RoomState,
  cell: number,
  reason: string,
  recorder?: ResolutionRecorder,
): boolean {
  if (state.ruleset !== 'experienced') return false
  if (hasScenario(state, 'save_structure')) return false
  if (isElevatorCell(state.mapId, cell)) return false
  if (state.hotSpots.includes(cell)) return false
  const reserve = state.hotSpotReserve ?? 0
  if (reserve <= 0) return false
  state.hotSpots.push(cell)
  state.hotSpotReserve = reserve - 1
  pushEvent(
    state,
    `New Hot Spot placed at ${formatCellCoords(cell)} (${reason}; ${state.hotSpotReserve} reserve left).`,
    'warning',
    { category: 'hazard' },
  )
  if (recorder) {
    recorder.push(state, {
      phase: 'hotspot_placed',
      title: 'Hot Spot',
      narration: `Added Hot Spot at ${formatCellCoords(cell)} (${reason}; ${state.hotSpotReserve} reserve left).`,
      severity: 'warning',
      focusCells: [cell],
      soundCue: 'turn',
    })
  }
  return true
}

function triggerHazmatDetonations(
  state: RoomState,
  effects: TurnEffects,
  recorder?: ResolutionRecorder,
): boolean {
  if (state.ruleset !== 'experienced' || state.hazmatCells.length === 0) return false
  let detonated = false
  let checked = true
  while (checked) {
    checked = false
    for (const cell of state.hazmatCells.slice()) {
      if (state.hazards[cell] === 'fire') {
        state.hazmatCells = state.hazmatCells.filter((c) => c !== cell)
        pushEvent(state, `Hazmat barrel detonated at ${formatCellCoords(cell)}!`, 'danger', {
          category: 'hazard',
        })
        effects.hazmatBlasts?.push(cell)
        if (recorder) {
          recorder.push(state, {
            phase: 'hazmat_blast',
            title: 'Hazmat Blast',
            narration: `Fire reached a hazmat barrel at ${formatCellCoords(cell)} — detonating!`,
            severity: 'danger',
            focusCells: [cell],
            soundCue: 'explosion',
          })
        }
        resolveExplosion(state, cell, effects.ignited, recorder, {
          phase: 'explosion',
          title: 'Chain Blast',
          narrationPrefix: 'Hazmat explosion',
        })
        tryPlaceHotSpotFromReserve(state, cell, 'hazmat blast', recorder)
        detonated = true
        checked = true
      }
    }
  }
  return detonated
}

function advanceFireAndHazards(
  state: RoomState,
  rng: RngFn,
  recorder?: ResolutionRecorder,
): { exploded: boolean; knockedDown: number } {
  state.lastExplosionCell = null
  const effects = createEmptyTurnEffects()
  const interior = getInteriorCells(state.mapId)
  const isHotterSpot = hasScenario(state, 'hotter_spot')
  const isSaveStructure = hasScenario(state, 'save_structure')
  const isFriendInNeed = hasScenario(state, 'friend_in_need')
  const isUnmarkedHazards = hasScenario(state, 'unmarked_hazards')
  let exploded = false
  let flareCount = 0
  let hadFlareUp = false
  let lastTarget: number | null = null
  let advanceAgain = true

  while (advanceAgain) {
    advanceAgain = false
    let target = interior[Math.floor(rng() * interior.length)]
    // Guard against landing on High Rise elevator shaft if interior ever included it
    if (isElevatorCell(state.mapId, target) && interior.length > 0) {
      target = interior[0]
    }
    lastTarget = target
    const hadHotSpot = state.ruleset === 'experienced' && state.hotSpots.includes(target)
    const existing = state.hazards[target]
    const rollPrefix = flareCount > 0 ? `Flare-up roll ${flareCount}` : 'Fire roll'

    if (!existing) {
      if (isHotterSpot && hadHotSpot) {
        state.hazards[target] = 'fire'
        effects.ignited.push(target)
        pushEvent(state, `Hotter Spot! Fire erupted directly at ${formatCellCoords(target)}!`, 'danger', {
          category: 'hazard',
        })
        recorder?.push(state, {
          phase: 'ignite',
          title: 'Hotter Spot',
          narration: `${rollPrefix} hit Hot Spot ${formatCellCoords(target)} — fire erupted directly!`,
          severity: 'danger',
          focusCells: [target],
          soundCue: 'explosion',
        })
      } else {
        state.hazards[target] = 'smoke'
        effects.smoke.push(target)
        pushEvent(state, `Smoke appeared at ${formatCellCoords(target)}.`, 'warning', {
          category: 'hazard',
        })
        recorder?.push(state, {
          phase: 'smoke',
          title: 'Smoke',
          narration: `${rollPrefix} hit clear space ${formatCellCoords(target)} — smoke placed.`,
          severity: 'warning',
          focusCells: [target],
          soundCue: 'turn',
        })
      }
    } else if (existing === 'smoke') {
      state.hazards[target] = 'fire'
      effects.ignited.push(target)
      pushEvent(state, `Smoke ignited into fire at ${formatCellCoords(target)}!`, 'danger', {
        category: 'hazard',
      })
      recorder?.push(state, {
        phase: 'ignite',
        title: 'Ignited',
        narration: `${rollPrefix} hit smoke at ${formatCellCoords(target)} — ignited into fire!`,
        severity: 'danger',
        focusCells: [target],
        soundCue: 'chop',
      })
    } else {
      exploded = true
      effects.explosion = target
      resolveExplosion(state, target, effects.ignited, recorder, {
        phase: 'explosion',
        title: 'Explosion',
        narrationPrefix: `${rollPrefix} hit fire`,
      })
    }

    const flashed = resolveFlashover(state, effects.flashover, recorder, 'Flashover')
    if (flashed > 0) {
      pushEvent(state, `Flashover ignited ${flashed} adjacent smoke space${flashed === 1 ? '' : 's'}.`, 'warning', {
        category: 'hazard',
      })
    }

    if (triggerHazmatDetonations(state, effects, recorder)) {
      exploded = true
      const chainFlash = resolveFlashover(state, effects.flashover, recorder, 'Hazmat blast flashover')
      if (chainFlash > 0) {
        pushEvent(state, `Hazmat blast triggered flashover on ${chainFlash} space${chainFlash === 1 ? '' : 's'}.`, 'danger', {
          category: 'hazard',
        })
      }
    }

    if (hadHotSpot && flareCount < MAX_FLARE_UPS_SAFETY) {
      hadFlareUp = true
      flareCount++
      effects.flareUps?.push(target)
      pushEvent(state, `Flare-up on Hot Spot (${formatCellCoords(target)}) — advancing fire again!`, 'danger', {
        category: 'hazard',
      })
      recorder?.push(state, {
        phase: 'flare_up',
        title: 'Flare-Up',
        narration: `Hot Spot triggered at ${formatCellCoords(target)} — rolling bonus fire advance #${flareCount}!`,
        severity: 'danger',
        focusCells: [target],
        soundCue: 'turn',
      })
      advanceAgain = true
    }
  }

  // Only one Hot Spot is added per turn from Flare-Ups, on the final rolled target space.
  if (state.ruleset === 'experienced' && hadFlareUp && lastTarget !== null) {
    tryPlaceHotSpotFromReserve(state, lastTarget, 'flare-up', recorder)
  }

  // Secondary Effects (PDF p.6): remove any Fire markers placed outside the building.
  const exteriorFireCells = Object.keys(state.hazards)
    .map(Number)
    .filter((c) => isOutsideBuilding(c) && state.hazards[c] === 'fire')
  const exteriorRemoved = removeExteriorFire(state)
  if (exteriorRemoved > 0) {
    pushEvent(
      state,
      `Extinguished ${exteriorRemoved} stray fire marker${exteriorRemoved === 1 ? '' : 's'} outside the building.`,
      'info',
      { category: 'hazard' },
    )
    recorder?.push(state, {
      phase: 'exterior_cleanup',
      title: 'Cleanup',
      narration: `Cleared ${exteriorRemoved} stray fire marker${exteriorRemoved === 1 ? '' : 's'} outside the building.`,
      severity: 'info',
      focusCells: exteriorFireCells,
    })
  }

  state.lastTurnEffects = effects

  // Step 6: Knock Downs (loses any carried OR led victim; drops carried hazmat onto the space)
  let knockedDown = 0
  for (const player of state.players) {
    if (player.location !== -1 && state.hazards[player.location] === 'fire') {
      if (player.knockedDown && isFriendInNeed) continue
      const originCell = player.location
      const ambulance = findClosestAmbulance(player.location, state)
      let lostAny = false
      let droppedHazmat = false
      if (player.carriedVictimId !== null) {
        const carried = state.victims.find((v) => v.id === player.carriedVictimId)
        if (carried && (carried.status === 'revealed' || carried.status === 'unrevealed')) {
          carried.status = 'lost'
          carried.carriedBy = null
          carried.ledBy = null
          carried.location = null
          lostAny = true
        }
        player.carriedVictimId = null
      }
      if ((player.ledVictimId ?? null) !== null) {
        const led = state.victims.find((v) => v.id === player.ledVictimId)
        if (led && (led.status === 'revealed' || led.status === 'unrevealed')) {
          led.status = 'lost'
          led.carriedBy = null
          led.ledBy = null
          led.location = null
          lostAny = true
        }
        player.ledVictimId = null
      }
      if (player.carriedHazmat) {
        player.carriedHazmat = false
        droppedHazmat = true
        if (!state.hazmatCells.includes(player.location)) state.hazmatCells.push(player.location)
        pushEvent(state, `${player.name} was knocked down and dropped the hazmat barrel.`, 'danger', {
          category: 'hazard',
          actorName: player.name,
        })
      } else if (isFriendInNeed) {
        player.knockedDown = true
        pushEvent(state, `${player.name} was knocked down! Treat them with the Paramedic or bring them to safety.`, 'danger', {
          category: 'hazard',
          actorName: player.name,
        })
      } else if (lostAny) {
        pushEvent(state, `${player.name} was knocked down and victim(s) were lost.`, 'danger', {
          category: 'hazard',
          actorName: player.name,
        })
      } else {
        pushEvent(
          state,
          state.mapId === 'highrise'
            ? `${player.name} was knocked down and returned to the Fire Engine.`
            : `${player.name} was knocked down and moved to the ambulance.`,
          'danger',
          { category: 'hazard', actorName: player.name },
        )
      }
      if (!isFriendInNeed) {
        player.location = ambulance
      }
      knockedDown++
      recorder?.push(state, {
        phase: 'knockdown',
        title: 'Knock Down',
        narration: isFriendInNeed
          ? `${player.name} was knocked down at ${formatCellCoords(originCell)} — needs rescue or treatment.`
          : droppedHazmat
            ? `${player.name} was knocked down at ${formatCellCoords(originCell)}, dropping the hazmat barrel.`
            : lostAny
              ? `${player.name} was knocked down at ${formatCellCoords(originCell)} and victim(s) were lost.`
              : `${player.name} was knocked down at ${formatCellCoords(originCell)} and moved to safety.`,
        severity: 'danger',
        focusCells: [originCell],
        secondaryCells: !isFriendInNeed ? [ambulance] : undefined,
        links: !isFriendInNeed ? [{ from: originCell, to: ambulance, kind: 'redirect' }] : undefined,
        soundCue: 'knockdown',
      })
    }
  }

  // Save the Structure: any knock down loses immediately!
  if (isSaveStructure && knockedDown > 0) {
    state.phase = 'finished'
    state.outcome = 'lost'
    state.outcomeReason = 'A firefighter was knocked down during Save the Structure!'
    pushEvent(state, state.outcomeReason, 'danger', { category: 'hazard' })
    return { exploded, knockedDown }
  }

  for (const victim of state.victims) {
    if (
      (victim.status === 'unrevealed' || victim.status === 'revealed') &&
      victim.location !== null &&
      state.hazards[victim.location] === 'fire'
    ) {
      const vLoc = victim.location
      if (victim.carriedBy) {
        const carrier = state.players.find((p) => p.id === victim.carriedBy)
        if (carrier) carrier.carriedVictimId = null
      }
      if (victim.ledBy) {
        const leader = state.players.find((p) => p.id === victim.ledBy)
        if (leader) leader.ledVictimId = null
      }
      victim.carriedBy = null
      victim.ledBy = null
      victim.location = null

      if (victim.kind === 'falseAlarm') {
        victim.status = 'falseAlarm'
        if (isUnmarkedHazards) {
          pushEvent(state, 'Unmarked Hazards! Fire exposed a False Alarm — triggering an explosion!', 'danger', {
            category: 'hazard',
          })
          if (!state.hazmatCells.includes(vLoc)) state.hazmatCells.push(vLoc)
          recorder?.push(state, {
            phase: 'false_alarm',
            title: 'False Alarm',
            narration: `Fire exposed a False Alarm at ${formatCellCoords(vLoc)} — Unmarked Hazards turned it into a hazmat blast!`,
            severity: 'danger',
            focusCells: [vLoc],
            soundCue: 'explosion',
          })
          resolveExplosion(state, vLoc, effects.ignited, recorder, {
            phase: 'explosion',
            title: 'Hazard Blast',
            narrationPrefix: 'Unmarked Hazards explosion',
          })
          exploded = true
        } else {
          pushEvent(state, 'A fire cleared a false alarm marker.', 'info', { category: 'hazard' })
          recorder?.push(state, {
            phase: 'false_alarm',
            title: 'False Alarm',
            narration: `Fire cleared a False Alarm marker at ${formatCellCoords(vLoc)}.`,
            severity: 'info',
            focusCells: [vLoc],
          })
        }
      } else {
        victim.status = 'lost'
        pushEvent(state, `${VICTIM_LABELS[victim.kind]} was lost in the fire.`, 'danger', {
          category: 'hazard',
        })
        recorder?.push(state, {
          phase: 'victim_lost',
          title: 'Victim Lost',
          narration: `${VICTIM_LABELS[victim.kind]} was lost in the fire at ${formatCellCoords(vLoc)}.`,
          severity: 'danger',
          focusCells: [vLoc],
          soundCue: 'knockdown',
        })
      }
    }
  }

  // Replenish active POIs back up to 3 (skipped in Save the Structure)
  if (!isSaveStructure) {
    const occupiedLocations = new Set<number>()
    let activeCount = 0
    for (const v of state.victims) {
      if ((v.status === 'unrevealed' || v.status === 'revealed') && v.location !== null) {
        activeCount++
        occupiedLocations.add(v.location)
      }
    }

    while (activeCount < TARGET_ACTIVE_POIS) {
      const nextHidden = state.victims.find((v) => v.status === 'hidden')
      if (!nextHidden) break

      if (state.ruleset === 'experienced') {
        let spawn: number | null = null
        let redirectedFrom: number | null = null
        for (let attempt = 0; attempt < 24; attempt++) {
          const rolled = interior[Math.floor(rng() * interior.length)]
          const resolved = resolvePoiRedirect(state, rolled, occupiedLocations)
          if (resolved !== null) {
            spawn = resolved
            if (resolved !== rolled) redirectedFrom = rolled
            break
          }
        }
        if (spawn === null) {
          const valid = interior.filter(
            (c) =>
              !state.hazards[c] &&
              !occupiedLocations.has(c) &&
              !state.players.some((p) => p.location === c),
          )
          if (valid.length === 0) break
          spawn = valid[0]
        }
        nextHidden.status = 'unrevealed'
        nextHidden.location = spawn
        occupiedLocations.add(spawn)
        activeCount++
        if (redirectedFrom !== null) {
          pushEvent(
            state,
            `New POI redirected from ${formatCellCoords(redirectedFrom)} → ${formatCellCoords(spawn)}.`,
            'info',
            { category: 'rescue' },
          )
          recorder?.push(state, {
            phase: 'poi_redirect',
            title: 'POI Redirect',
            narration: `Rolled ${formatCellCoords(redirectedFrom)} was blocked — new POI redirected to ${formatCellCoords(spawn)}.`,
            severity: 'info',
            focusCells: [spawn],
            secondaryCells: [redirectedFrom],
            links: [{ from: redirectedFrom, to: spawn, kind: 'redirect' }],
            soundCue: 'pickup',
          })
        } else {
          pushEvent(state, `New POI spotted at ${formatCellCoords(spawn)}.`, 'info', {
            category: 'rescue',
          })
          recorder?.push(state, {
            phase: 'poi_spawn',
            title: 'New POI',
            narration: `New Point of Interest placed at ${formatCellCoords(spawn)}.`,
            severity: 'info',
            focusCells: [spawn],
            soundCue: 'pickup',
          })
        }
      } else {
        const candidates = interior.filter((c) => !occupiedLocations.has(c))
        if (candidates.length === 0) break
        const spawn = candidates[Math.floor(rng() * candidates.length)]
        delete state.hazards[spawn]
        const onPlayer = state.players.find((p) => p.location === spawn)
        if (onPlayer) {
          if (nextHidden.kind === 'falseAlarm') {
            nextHidden.status = 'falseAlarm'
            nextHidden.location = null
            pushEvent(
              state,
              `POI spawned on ${onPlayer.name} (${formatCellCoords(spawn)}) — false alarm cleared!`,
              'info',
              { category: 'rescue', actorName: onPlayer.name },
            )
            recorder?.push(state, {
              phase: 'false_alarm',
              title: 'False Alarm',
              narration: `New POI landed on ${onPlayer.name} at ${formatCellCoords(spawn)} — False Alarm cleared!`,
              severity: 'info',
              focusCells: [spawn],
              soundCue: 'pickup',
            })
          } else {
            nextHidden.status = 'revealed'
            nextHidden.location = spawn
            occupiedLocations.add(spawn)
            activeCount++
            pushEvent(
              state,
              `POI spawned on ${onPlayer.name} (${formatCellCoords(spawn)}) — revealed ${VICTIM_LABELS[nextHidden.kind].toLowerCase()}!`,
              'success',
              { category: 'rescue', actorName: onPlayer.name },
            )
            recorder?.push(state, {
              phase: 'poi_spawn',
              title: 'POI Revealed',
              narration: `New POI landed on ${onPlayer.name} at ${formatCellCoords(spawn)} — revealed ${VICTIM_LABELS[nextHidden.kind]}!`,
              severity: 'success',
              focusCells: [spawn],
              soundCue: 'rescue',
            })
          }
        } else {
          nextHidden.status = 'unrevealed'
          nextHidden.location = spawn
          occupiedLocations.add(spawn)
          activeCount++
          pushEvent(state, `New POI spotted at ${formatCellCoords(spawn)}.`, 'info', {
            category: 'rescue',
          })
          recorder?.push(state, {
            phase: 'poi_spawn',
            title: 'New POI',
            narration: `New Point of Interest placed at ${formatCellCoords(spawn)}.`,
            severity: 'info',
            focusCells: [spawn],
            soundCue: 'pickup',
          })
        }
      }
    }
  }

  return { exploded, knockedDown }
}

export function applyGameAction(
  currentState: RoomState,
  action: GameAction,
  actorPlayerId: string | null,
  rng: RngFn = Math.random,
): ApplyActionResult {
  if (currentState.phase !== 'playing') {
    return { state: currentState, error: 'The game is not currently active.', soundCue: 'error' }
  }

  const activePlayer = currentState.players[currentState.currentPlayerIndex]
  if (!activePlayer) {
    return { state: currentState, error: 'No active player available.', soundCue: 'error' }
  }

  if (currentState.mode === 'multiplayer' && actorPlayerId && activePlayer.id !== actorPlayerId) {
    return { state: currentState, error: `It is ${activePlayer.name}'s turn.`, soundCue: 'error' }
  }

  const state = cloneState(currentState)
  const player = state.players[state.currentPlayerIndex]
  const role = getPlayerRole(player)
  const fail = (error: string): ApplyActionResult => ({ state: currentState, error, soundCue: 'error' })
  const clearHighlights = () => {
    state.lastExplosionCell = null
    state.lastTurnEffects = createEmptyTurnEffects()
  }

  const pendingVehicle = getPendingVehiclePlacement(state)
  if (pendingVehicle && action.type !== 'PLACE_VEHICLE' && action.type !== 'UNDO_ACTION') {
    return fail(
      pendingVehicle === 'engine'
        ? 'Place the Fire Engine on the board first.'
        : 'Place the Ambulance on the board before deploying firefighters.',
    )
  }

  // A Friend in Need: knocked-down firefighters may only End Turn (Advance Fire & Replenish POI)
  if (player.knockedDown && hasScenario(state, 'friend_in_need') && action.type !== 'END_TURN') {
    return fail('You are knocked down — only End Turn is available until a teammate treats or rescues you.')
  }

  switch (action.type) {
    case 'PLACE_VEHICLE': {
      if (state.ruleset !== 'experienced') {
        return fail('Vehicle placement is only used in Experienced mode.')
      }
      if (!pendingVehicle) {
        return fail('Both vehicles are already placed on the board.')
      }
      if (action.vehicle !== pendingVehicle) {
        return fail(
          pendingVehicle === 'engine'
            ? 'Place the Fire Engine first.'
            : 'Place the Ambulance next.',
        )
      }
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      if (action.vehicle === 'engine') {
        const spot = getEngineSpotConfig(action.spot as FireEngineSpotId, state.mapId)
        state.vehicles.engineSpot = spot.id
        const nextMsg =
          state.mapId === 'highrise'
            ? 'Deploy firefighters outside or in an Elevator space to begin!'
            : 'Now place the Ambulance.'
        pushEvent(
          state,
          `${player.name} placed the Fire Engine at ${spot.label} (${spot.quadrantLabel}). ${nextMsg}`,
          'info',
          { turnNumber: 0, category: 'team', apCost: 0, actorName: player.name },
        )
      } else {
        if (state.mapId === 'highrise') {
          return fail('There is no Ambulance on the High Rise board.')
        }
        const spot = getAmbulanceSpotConfig(action.spot as AmbulanceSpotId, state.mapId)
        state.vehicles.ambulanceSpot = spot.id
        pushEvent(
          state,
          `${player.name} placed the Ambulance at ${spot.label}. Deploy firefighters outside to begin!`,
          'info',
          { turnNumber: 0, category: 'team', apCost: 0, actorName: player.name },
        )
      }
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'drive' }
    }

    case 'UNDO_ACTION': {
      if (state.pendingDeckGun) {
        return fail('Confirm the active Deck Gun shot before undoing.')
      }
      if (!state.undoStack || state.undoStack.length === 0) {
        return fail('Nothing to undo on this turn.')
      }
      const prev = state.undoStack.pop()!
      state.players = prev.players.map((p) => ({ ...p }))
      state.boundaries = Object.fromEntries(
        Object.entries(prev.boundaries).map(([k, v]) => [k, { ...v }]),
      )
      state.hazards = { ...prev.hazards }
      state.victims = prev.victims.map((v) => ({ ...v }))
      state.hotSpots = prev.hotSpots ? prev.hotSpots.slice() : []
      state.hotSpotReserve = prev.hotSpotReserve ?? state.hotSpotReserve
      state.hazmatCells = prev.hazmatCells ? prev.hazmatCells.slice() : []
      state.vehicles = prev.vehicles ? { ...prev.vehicles } : { ...UNPLACED_VEHICLES }
      state.lastTurnEffects = cloneTurnEffects(prev.lastTurnEffects)
      state.lastExplosionCell = prev.lastExplosionCell
      if (Array.isArray(prev.destroyedElevators)) state.destroyedElevators = prev.destroyedElevators.slice()
      if (typeof prev.hazmatsRetrieved === 'number') state.hazmatsRetrieved = prev.hazmatsRetrieved
      if (typeof prev.clearedHotSpots === 'number') state.clearedHotSpots = prev.clearedHotSpots
      if (typeof prev.turnActionTaken === 'boolean') state.turnActionTaken = prev.turnActionTaken
      if (typeof prev.startedOnEngineBay === 'boolean') state.startedOnEngineBay = prev.startedOnEngineBay
      if (typeof prev.commandApSpentOnCafs === 'number') state.commandApSpentOnCafs = prev.commandApSpentOnCafs
      pushEvent(state, `${player.name} undid their last action.`, 'info', {
        category: 'team',
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'undo' }
    }

    case 'PLACE_PLAYER': {
      if (player.location !== -1) {
        return fail('Your firefighter is already on the board.')
      }
      if (!isValidStartingCell(action.location, state.mapId)) {
        return fail(
          state.mapId === 'highrise'
            ? 'Choose an exterior street space or an Elevator space.'
            : state.mapId === 'brownstone'
              ? 'Choose a valid side-street space (adjacent buildings are off-limits).'
              : 'Choose a starting square outside the building walls.',
        )
      }
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.location = action.location
      player.inLobby = isElevatorInLobby(state, action.location)
      state.turnActionTaken = true
      pushEvent(state, `${player.name} deployed at ${formatCellCoords(action.location)}.`, 'info', {
        category: 'move',
        apCost: 0,
        actorName: player.name,
      })
      break
    }

    case 'MOVE_PLAYER': {
      if (player.location === -1) {
        if (!isValidStartingCell(action.location, state.mapId)) {
          return fail('Choose a valid starting square.')
        }
        pushUndoSnapshot(state, snapshotForUndo(currentState))
        clearHighlights()
        player.location = action.location
        player.inLobby = isElevatorInLobby(state, action.location)
        state.turnActionTaken = true
        pushEvent(state, `${player.name} deployed at ${formatCellCoords(action.location)}.`, 'info', {
          category: 'move',
          apCost: 0,
          actorName: player.name,
        })
        break
      }

      if (action.location === player.location) {
        return fail('You are already on that square.')
      }
      if (isRestrictedCell(state.mapId, action.location)) {
        return fail('Firefighters cannot enter the neighboring buildings on Brownstone.')
      }
      if (!isAdjacent(player.location, action.location)) {
        return fail('You can only move to an adjacent square.')
      }
      const bnd = getBoundary(state, player.location, action.location)
      if (!isPassable(bnd)) {
        if (bnd?.wallType === 'shared') {
          return fail('Shared party walls cannot be passed even when destroyed.')
        }
        if (bnd?.wallType === 'reinforced') {
          return fail('Heavily reinforced elevator walls cannot be crossed.')
        }
        return fail(bnd?.kind === 'door' ? 'Open the door first.' : 'An intact wall blocks this path.')
      }
      if (state.mapId === 'highrise' && isOutsideBuilding(player.location) !== isOutsideBuilding(action.location)) {
        return fail('Use the Fire Engine Ladder (2 AP / 4 AP carrying) to climb through a destroyed exterior wall.')
      }
      if (state.mapId === 'highrise' && (isElevatorInLobby(state, player.location) || isElevatorInLobby(state, action.location))) {
        return fail('The elevator is in the Lobby — use Lobby Transit or open the elevator door (2 AP).')
      }
      const targetHazard = state.hazards[action.location]
      if (
        targetHazard === 'fire' &&
        (player.carriedVictimId !== null || (player.ledVictimId ?? null) !== null || player.carriedHazmat)
      ) {
        return fail('You cannot bring victims or hazmat into fire.')
      }
      const cost = getMoveApCost(state, player, targetHazard)
      const moveBudget = getMoveBudget(state, player)
      if (moveBudget < cost) {
        return fail(`Need ${cost} AP to move there (${moveBudget} move AP left).`)
      }
      if (targetHazard === 'fire' && moveBudget <= AP_COSTS.moveToFireCell) {
        return fail('You cannot end your turn on a fire square.')
      }

      const priorSnapshot = snapshotForUndo(currentState)
      const fromCell = player.location
      clearHighlights()
      spendMoveBudget(state, player, cost)
      player.location = action.location
      player.inLobby = isElevatorInLobby(state, action.location)
      state.turnActionTaken = true
      pushEvent(
        state,
        `${player.name} moved from ${formatCellShort(fromCell)} to ${formatCellShort(action.location)}${
          targetHazard === 'fire' ? ' (into fire)' : targetHazard === 'smoke' ? ' (through smoke)' : ''
        }.`,
        'info',
        { category: 'move', apCost: cost, actorName: player.name },
      )

      let rescued = false
      const poi = state.victims.find(
        (v) => v.location === action.location && v.status === 'unrevealed',
      )
      if (poi) {
        state.undoStack = []
        if (poi.kind === 'falseAlarm') {
          poi.status = 'falseAlarm'
          poi.location = null
          if (hasScenario(state, 'unmarked_hazards')) {
            if (!state.hazmatCells.includes(action.location)) state.hazmatCells.push(action.location)
            pushEvent(state, `${player.name} checked a POI — False Alarm revealed an unmarked Hazmat barrel!`, 'warning', {
              category: 'hazard',
              actorName: player.name,
            })
          } else {
            pushEvent(state, `${player.name} checked a POI — false alarm!`, 'info', {
              category: 'rescue',
              actorName: player.name,
            })
          }
        } else {
          poi.status = 'revealed'
          pushEvent(state, `${player.name} found a ${VICTIM_LABELS[poi.kind].toLowerCase()}!`, 'success', {
            category: 'rescue',
            actorName: player.name,
          })
        }
      } else {
        pushUndoSnapshot(state, priorSnapshot)
      }

      // Carried Hazmat barrel disposed safely when reaching outside
      if (player.carriedHazmat && isOutsideBuilding(action.location)) {
        player.carriedHazmat = false
        state.hazmatsRetrieved = (state.hazmatsRetrieved ?? 0) + 1
        pushEvent(state, `${player.name} carried a hazmat barrel safely outside!`, 'success', {
          category: 'hazard',
          actorName: player.name,
        })
      }

      // Move or rescue carried victim
      if (player.carriedVictimId !== null) {
        const carried = state.victims.find((v) => v.id === player.carriedVictimId)
        if (carried) {
          carried.location = action.location
          if (isInAmbulanceBay(state, action.location)) {
            carried.status = 'saved'
            carried.carriedBy = null
            carried.ledBy = null
            carried.location = null
            player.carriedVictimId = null
            rescued = true
            pushEvent(state, `${player.name} rescued a ${VICTIM_LABELS[carried.kind].toLowerCase()}!`, 'success', {
              category: 'rescue',
              actorName: player.name,
            })
          }
        }
      }

      // Move or rescue led treated victim (0 AP penalty)
      if ((player.ledVictimId ?? null) !== null) {
        const led = state.victims.find((v) => v.id === player.ledVictimId)
        if (led) {
          led.location = action.location
          if (isInAmbulanceBay(state, action.location)) {
            led.status = 'saved'
            led.carriedBy = null
            led.ledBy = null
            led.location = null
            player.ledVictimId = null
            rescued = true
            pushEvent(state, `${player.name} led a treated ${VICTIM_LABELS[led.kind].toLowerCase()} to safety!`, 'success', {
              category: 'rescue',
              actorName: player.name,
            })
          }
        }
      }

      const endOutcome = evaluateOutcome(state)
      state.revision += 1
      state.updatedAt = Date.now()
      return {
        state,
        error: null,
        soundCue: endOutcome === 'won' ? 'win' : endOutcome === 'lost' ? 'lose' : rescued ? 'rescue' : 'move',
      }
    }

    case 'TOGGLE_DOOR': {
      const bnd = state.boundaries[action.key]
      if (!bnd || bnd.kind !== 'door') {
        return fail('No door found at that edge.')
      }
      if (bnd.status === 2) {
        return fail(bnd.isElevatorDoor ? 'That elevator shaft has been permanently destroyed.' : 'That door has already been destroyed.')
      }
      if (player.location === -1 || !isBoundaryAdjacentToCell(bnd, player.location)) {
        return fail('Move next to the door to open or close it.')
      }
      const doorCost = bnd.isElevatorDoor ? AP_COSTS.elevatorDoor : AP_COSTS.toggleDoor
      if (player.ap < doorCost) {
        return fail(bnd.isElevatorDoor ? 'Need 2 AP to operate the elevator door.' : 'Need 1 AP to open or close a door.')
      }
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.ap -= doorCost
      bnd.status = bnd.status === 0 ? 1 : 0
      state.turnActionTaken = true
      let rescued = false
      if (bnd.isElevatorDoor) {
        const shaft = isElevatorCell(state.mapId, bnd.a) ? bnd.a : bnd.b
        const nowLobby = bnd.status === 0
        for (const p of state.players) {
          if (p.location === shaft) {
            p.inLobby = nowLobby
            // Instant rescue/removal when closing elevator door to descend to Lobby
            if (nowLobby && p.carriedHazmat) {
              p.carriedHazmat = false
              state.hazmatsRetrieved = (state.hazmatsRetrieved ?? 0) + 1
              pushEvent(state, `${p.name} sent a hazmat barrel down to the Lobby (removed from game)!`, 'success', {
                category: 'hazard',
                actorName: p.name,
              })
            }
            if (nowLobby && p.carriedVictimId !== null) {
              const carried = state.victims.find((v) => v.id === p.carriedVictimId)
              if (carried) {
                carried.status = 'saved'
                carried.carriedBy = null
                carried.ledBy = null
                carried.location = null
                p.carriedVictimId = null
                rescued = true
                pushEvent(state, `${p.name} rescued a ${VICTIM_LABELS[carried.kind].toLowerCase()} via the Lobby elevator!`, 'success', {
                  category: 'rescue',
                  actorName: p.name,
                })
              }
            }
            if (nowLobby && (p.ledVictimId ?? null) !== null) {
              const led = state.victims.find((v) => v.id === p.ledVictimId)
              if (led) {
                led.status = 'saved'
                led.carriedBy = null
                led.ledBy = null
                led.location = null
                p.ledVictimId = null
                rescued = true
                pushEvent(state, `${p.name} led a treated ${VICTIM_LABELS[led.kind].toLowerCase()} to safety via the Lobby!`, 'success', {
                  category: 'rescue',
                  actorName: p.name,
                })
              }
            }
          }
        }
        // Unattended revealed victims and floor hazmat barrels inside the cab also ride down to the Lobby
        if (nowLobby) {
          for (const v of state.victims) {
            if (
              v.location === shaft &&
              v.status === 'revealed' &&
              v.carriedBy === null &&
              (v.ledBy ?? null) === null
            ) {
              v.status = 'saved'
              v.carriedBy = null
              v.ledBy = null
              v.location = null
              rescued = true
              pushEvent(state, `A ${VICTIM_LABELS[v.kind].toLowerCase()} in the elevator was automatically rescued in the Lobby!`, 'success', {
                category: 'rescue',
              })
            }
          }
          if (state.hazmatCells && state.hazmatCells.includes(shaft)) {
            state.hazmatCells = state.hazmatCells.filter((c) => c !== shaft)
            state.hazmatsRetrieved = (state.hazmatsRetrieved ?? 0) + 1
            pushEvent(state, 'A hazmat barrel in the elevator descended to the Lobby and was removed from the game!', 'success', {
              category: 'hazard',
            })
          }
        }
        pushEvent(
          state,
          `${player.name} ${nowLobby ? 'closed the elevator door (sent to Lobby)' : 'opened the elevator door (arrived on floor)'}.`,
          'info',
          { category: 'move', apCost: doorCost, actorName: player.name },
        )
        const outcome = evaluateOutcome(state)
        state.revision += 1
        state.updatedAt = Date.now()
        return { state, error: null, soundCue: outcome === 'won' ? 'win' : rescued ? 'rescue' : 'door' }
      }
      pushEvent(state, `${player.name} ${bnd.status === 1 ? 'opened' : 'closed'} a door.`, 'info', {
        category: 'move',
        apCost: doorCost,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'door' }
    }

    case 'DAMAGE_WALL': {
      const bnd = state.boundaries[action.key]
      if (!bnd || bnd.kind !== 'wall') {
        return fail('No wall found at that edge.')
      }
      if (bnd.wallType === 'reinforced') {
        return fail('Heavily reinforced elevator walls cannot be damaged.')
      }
      if (bnd.status === 2) {
        return fail('That wall is already destroyed.')
      }
      if (player.location === -1 || !isBoundaryAdjacentToCell(bnd, player.location)) {
        return fail('Move next to the wall to chop it.')
      }
      const chopCost = getChopApCost(state, player)
      if (player.ap < chopCost) {
        return fail(`Need ${chopCost} AP to chop through a wall.`)
      }
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.ap -= chopCost
      bnd.status = bnd.wallType === 'light' ? 2 : ((bnd.status + 1) as BoundaryStatus)
      state.turnActionTaken = true
      pushEvent(
        state,
        `${player.name} ${
          bnd.status === 2
            ? bnd.wallType === 'light'
              ? 'broke through a light wall (1 hit)'
              : 'broke through a wall'
            : 'damaged a wall'
        } (${countWallDamage(state)}/${LOSE_DAMAGE} damage).`,
        'warning',
        { category: 'hazard', apCost: chopCost, actorName: player.name },
      )
      const outcome = evaluateOutcome(state)
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: outcome === 'lost' ? 'lose' : 'chop' }
    }

    case 'EXTINGUISH': {
      if (state.ruleset === 'experienced' && role === 'engineer') {
        return fail('The Structural Engineer may not Extinguish Fire or Smoke.')
      }
      if (isElevatorDestroyed(state, action.location)) {
        return fail('Fire markers in a destroyed elevator shaft cannot be extinguished.')
      }
      const hazard = state.hazards[action.location]
      if (!hazard) {
        return fail('There is no smoke or fire on that square.')
      }
      if (player.location === -1) {
        return fail('Deploy your firefighter first.')
      }
      if (action.location !== player.location) {
        if (!isAdjacent(player.location, action.location)) {
          return fail('You can only extinguish your square or an adjacent square.')
        }
        if (!isPassable(getBoundary(state, player.location, action.location))) {
          return fail('Open the door or breach the wall first.')
        }
      }

      const costs = getExtinguishCosts(state, player)
      const budget = getExtinguishBudget(state, player)
      const priorSnapshot = snapshotForUndo(currentState)
      if (hazard === 'smoke') {
        if (budget < costs.smoke) {
          return fail(`Need ${costs.smoke} AP to clear smoke.`)
        }
        spendExtinguishBudget(state, player, costs.smoke)
        delete state.hazards[action.location]
        pushEvent(state, `${player.name} cleared smoke at ${formatCellShort(action.location)}.`, 'success', {
          category: 'hazard',
          apCost: costs.smoke,
          actorName: player.name,
        })
      } else if (action.full && budget >= costs.removeFire) {
        spendExtinguishBudget(state, player, costs.removeFire)
        delete state.hazards[action.location]
        pushEvent(state, `${player.name} extinguished fire at ${formatCellShort(action.location)}.`, 'success', {
          category: 'hazard',
          apCost: costs.removeFire,
          actorName: player.name,
        })
      } else if (budget >= costs.fireToSmoke) {
        spendExtinguishBudget(state, player, costs.fireToSmoke)
        state.hazards[action.location] = 'smoke'
        pushEvent(state, `${player.name} knocked fire to smoke at ${formatCellShort(action.location)}.`, 'info', {
          category: 'hazard',
          apCost: costs.fireToSmoke,
          actorName: player.name,
        })
      } else {
        return fail(`Need at least ${costs.fireToSmoke} AP to fight fire.`)
      }

      pushUndoSnapshot(state, priorSnapshot)
      clearHighlights()
      state.turnActionTaken = true
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'extinguish' }
    }

    case 'TOGGLE_CARRY_VICTIM': {
      const victim = state.victims.find((v) => v.id === action.victimId)
      if (!victim || victim.status !== 'revealed') {
        return fail('Only revealed victims can be picked up.')
      }
      if (player.location === -1 || victim.location !== player.location) {
        return fail('Move onto the victim square to pick them up or set them down.')
      }
      if (victim.carriedBy === player.id) {
        pushUndoSnapshot(state, snapshotForUndo(currentState))
        clearHighlights()
        victim.carriedBy = null
        player.carriedVictimId = null
        state.turnActionTaken = true
        pushEvent(state, `${player.name} set down the ${VICTIM_LABELS[victim.kind].toLowerCase()}.`, 'info', {
          category: 'rescue',
          apCost: 0,
          actorName: player.name,
        })
      } else if (victim.carriedBy !== null) {
        return fail('Another firefighter is already carrying this victim.')
      } else if ((victim.ledBy ?? null) !== null) {
        return fail(
          victim.ledBy === player.id
            ? 'Stop leading this treated victim before carrying them.'
            : 'Another firefighter is already leading this treated victim.',
        )
      } else if (player.carriedVictimId !== null || player.carriedHazmat) {
        return fail('Drop what you are carrying first.')
      } else {
        pushUndoSnapshot(state, snapshotForUndo(currentState))
        clearHighlights()
        victim.carriedBy = player.id
        player.carriedVictimId = victim.id
        state.turnActionTaken = true
        if (isInAmbulanceBay(state, player.location)) {
          victim.status = 'saved'
          victim.carriedBy = null
          victim.ledBy = null
          victim.location = null
          player.carriedVictimId = null
          pushEvent(state, `${player.name} rescued a ${VICTIM_LABELS[victim.kind].toLowerCase()} at the Ambulance!`, 'success', {
            category: 'rescue',
            apCost: 0,
            actorName: player.name,
          })
          const outcome = evaluateOutcome(state)
          state.revision += 1
          state.updatedAt = Date.now()
          return { state, error: null, soundCue: outcome === 'won' ? 'win' : 'rescue' }
        }
        pushEvent(state, `${player.name} picked up the ${VICTIM_LABELS[victim.kind].toLowerCase()}.`, 'success', {
          category: 'rescue',
          apCost: 0,
          actorName: player.name,
        })
      }
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'TOGGLE_LEAD_VICTIM': {
      if (state.ruleset !== 'experienced') {
        return fail('Leading treated victims is available in Experienced mode.')
      }
      const victim = state.victims.find((v) => v.id === action.victimId)
      if (!victim || victim.status !== 'revealed') {
        return fail('Only revealed victims can be led.')
      }
      if (!victim.treated) {
        return fail('Only Paramedic-treated victims can be led alongside a carried victim.')
      }
      if (player.location === -1 || victim.location !== player.location) {
        return fail('Move onto the treated victim square to lead them.')
      }
      if (victim.ledBy === player.id) {
        pushUndoSnapshot(state, snapshotForUndo(currentState))
        clearHighlights()
        victim.ledBy = null
        player.ledVictimId = null
        state.turnActionTaken = true
        pushEvent(state, `${player.name} stopped leading the treated ${VICTIM_LABELS[victim.kind].toLowerCase()}.`, 'info', {
          category: 'rescue',
          apCost: 0,
          actorName: player.name,
        })
      } else if ((victim.ledBy ?? null) !== null) {
        return fail('Another firefighter is already leading this treated victim.')
      } else if (victim.carriedBy !== null) {
        return fail('This victim is already being carried.')
      } else if ((player.ledVictimId ?? null) !== null) {
        return fail('You can only lead one treated victim at a time.')
      } else {
        pushUndoSnapshot(state, snapshotForUndo(currentState))
        clearHighlights()
        victim.ledBy = player.id
        player.ledVictimId = victim.id
        state.turnActionTaken = true
        if (isInAmbulanceBay(state, player.location)) {
          victim.status = 'saved'
          victim.carriedBy = null
          victim.ledBy = null
          victim.location = null
          player.ledVictimId = null
          pushEvent(state, `${player.name} led a treated ${VICTIM_LABELS[victim.kind].toLowerCase()} to the Ambulance!`, 'success', {
            category: 'rescue',
            apCost: 0,
            actorName: player.name,
          })
          const outcome = evaluateOutcome(state)
          state.revision += 1
          state.updatedAt = Date.now()
          return { state, error: null, soundCue: outcome === 'won' ? 'win' : 'rescue' }
        }
        pushEvent(state, `${player.name} is now leading the treated ${VICTIM_LABELS[victim.kind].toLowerCase()} (0 AP move penalty).`, 'success', {
          category: 'rescue',
          apCost: 0,
          actorName: player.name,
        })
      }
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'TREAT_VICTIM': {
      if (state.ruleset !== 'experienced' || role !== 'paramedic') {
        return fail('Only the Paramedic can treat victims in Experienced mode.')
      }
      const victim = state.victims.find((v) => v.id === action.victimId)
      if (!victim || victim.status !== 'revealed' || victim.location !== player.location) {
        return fail('Stand on a revealed victim square to treat them.')
      }
      if (victim.treated) {
        return fail('This victim is already treated.')
      }
      if (player.ap < AP_COSTS.treatVictim) {
        return fail('Need 1 AP to treat a victim.')
      }
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.ap -= AP_COSTS.treatVictim
      victim.treated = true
      state.turnActionTaken = true
      pushEvent(state, `${player.name} treated the ${VICTIM_LABELS[victim.kind].toLowerCase()} (now 1 AP to carry or lead free).`, 'success', {
        category: 'rescue',
        apCost: AP_COSTS.treatVictim,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'defuse' }
    }

    case 'THERMAL_SCAN': {
      if (state.ruleset !== 'experienced' || role !== 'imaging') {
        return fail('Only the Imaging Tech can use Thermal Scan in Experienced mode.')
      }
      if (player.ap < AP_COSTS.thermalScan) {
        return fail('Need 1 AP to run a Thermal Scan.')
      }
      const poi = state.victims.find((v) => v.status === 'unrevealed' && v.location === action.location)
      if (!poi) {
        return fail('Select an unrevealed POI marker to scan.')
      }
      // Fair undo rule: revealing hidden information clears undo history
      state.undoStack = []
      clearHighlights()
      player.ap -= AP_COSTS.thermalScan
      state.turnActionTaken = true
      if (poi.kind === 'falseAlarm') {
        poi.status = 'falseAlarm'
        poi.location = null
        if (hasScenario(state, 'unmarked_hazards')) {
          if (!state.hazmatCells.includes(action.location)) state.hazmatCells.push(action.location)
          pushEvent(state, `${player.name} scanned a POI — False Alarm revealed an unmarked Hazmat barrel!`, 'warning', {
            category: 'hazard',
            apCost: AP_COSTS.thermalScan,
            actorName: player.name,
          })
        } else {
          pushEvent(state, `${player.name} scanned a POI — false alarm!`, 'info', {
            category: 'rescue',
            apCost: AP_COSTS.thermalScan,
            actorName: player.name,
          })
        }
      } else {
        poi.status = 'revealed'
        pushEvent(state, `${player.name} thermal-scanned a ${VICTIM_LABELS[poi.kind].toLowerCase()}!`, 'success', {
          category: 'rescue',
          apCost: AP_COSTS.thermalScan,
          actorName: player.name,
        })
      }
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'scan' }
    }

    case 'DEFUSE_HAZMAT': {
      if (state.ruleset !== 'experienced' || role !== 'hazmat') {
        return fail('Only the Hazmat Tech can defuse hazmat barrels in Experienced mode.')
      }
      if (player.location !== action.location || !state.hazmatCells.includes(action.location)) {
        return fail('Stand on a hazmat barrel to defuse it.')
      }
      if (player.ap < AP_COSTS.defuseHazmat) {
        return fail('Need 2 AP to defuse a hazmat barrel.')
      }
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.ap -= AP_COSTS.defuseHazmat
      state.hazmatCells = state.hazmatCells.filter((c) => c !== action.location)
      state.turnActionTaken = true
      pushEvent(state, `${player.name} safely defused a hazmat barrel!`, 'success', {
        category: 'hazard',
        apCost: AP_COSTS.defuseHazmat,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'defuse' }
    }

    case 'TOGGLE_CARRY_HAZMAT': {
      if (state.ruleset !== 'experienced' || player.location === -1) {
        return fail('No hazmat barrel available here.')
      }
      if (player.carriedHazmat) {
        pushUndoSnapshot(state, snapshotForUndo(currentState))
        clearHighlights()
        player.carriedHazmat = false
        state.turnActionTaken = true
        if (!state.hazmatCells.includes(player.location)) state.hazmatCells.push(player.location)
        pushEvent(state, `${player.name} set down the hazmat barrel.`, 'info', {
          category: 'hazard',
          apCost: 0,
          actorName: player.name,
        })
      } else {
        if (!state.hazmatCells.includes(player.location)) {
          return fail('Move onto a hazmat barrel to pick it up.')
        }
        if (player.carriedVictimId !== null) {
          return fail('Drop the victim you are carrying first.')
        }
        pushUndoSnapshot(state, snapshotForUndo(currentState))
        clearHighlights()
        state.hazmatCells = state.hazmatCells.filter((c) => c !== player.location)
        player.carriedHazmat = true
        state.turnActionTaken = true
        pushEvent(state, `${player.name} picked up a hazmat barrel (carry outside to remove).`, 'warning', {
          category: 'hazard',
          apCost: 0,
          actorName: player.name,
        })
      }
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'SWAP_ROLE': {
      const blockReason = getCrewChangeBlockReason(state, player)
      if (blockReason) return fail(blockReason)
      if (getPlayerRole(player) === action.role) {
        return fail('You are already assigned that specialist role.')
      }
      const taken = state.players.some((p) => p.id !== player.id && getPlayerRole(p) === action.role)
      if (taken) {
        return fail('Another squad member already holds that role.')
      }
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      const oldCfg = getRoleConfig(role)
      const newCfg = getRoleConfig(action.role)
      // Official PDF Crew Change: saved AP + new role's base AP - 2 AP cost
      const savedAp = Math.max(0, player.ap - oldCfg.baseAp)
      player.ap = Math.max(0, savedAp + newCfg.baseAp - AP_COSTS.swapRole)
      player.role = action.role
      player.avatar = getAvatarFromRole(action.role)
      player.bonusMoveAp = newCfg.bonusMoveAp
      player.bonusExtinguishAp = newCfg.bonusExtinguishAp
      player.bonusCommandAp = newCfg.bonusCommandAp
      state.turnActionTaken = true
      pushEvent(state, `${player.name} switched to ${newCfg.label} at the Fire Engine.`, 'info', {
        category: 'team',
        apCost: AP_COSTS.swapRole,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'swap' }
    }

    case 'DRIVE_VEHICLE': {
      const driveBlock = getDriveVehicleBlockReason(state, player, action.vehicle)
      if (driveBlock) return fail(driveBlock)
      const isEngine = action.vehicle === 'engine'
      const currentSpot = isEngine ? state.vehicles.engineSpot! : state.vehicles.ambulanceSpot!
      const distance = getVehicleTrackDistance(action.vehicle, currentSpot, action.spot, state.mapId)
      if (distance < 1 || distance > 2) {
        return fail('Choose a different parking spot on the track.')
      }
      const cost = getDriveApCost(distance)
      if (player.ap < cost) {
        return fail(`Need ${cost} AP to drive ${distance === 2 ? 'to the opposite edge' : 'to an adjacent spot'}.`)
      }
      const oldCells = isEngine
        ? getEngineSpotConfig(state.vehicles.engineSpot!, state.mapId).cells
        : getAmbulanceSpotConfig(state.vehicles.ambulanceSpot!, state.mapId).cells
      const newCells = isEngine
        ? getEngineSpotConfig(action.spot as FireEngineSpotId, state.mapId).cells
        : getAmbulanceSpotConfig(action.spot as AmbulanceSpotId, state.mapId).cells

      // Build validated rider plan: default to everyone on oldCells keeping their slot.
      const riderPlan = new Map<string, 0 | 1>()
      if (action.riders) {
        for (const entry of action.riders) {
          const occupant = state.players.find((p) => p.id === entry.playerId)
          if (!occupant || oldCells.indexOf(occupant.location) === -1) {
            return fail('Only firefighters standing on the vehicle may ride along.')
          }
          if (riderPlan.has(entry.playerId)) {
            return fail('Duplicate rider specified.')
          }
          riderPlan.set(entry.playerId, entry.slot)
        }
        if (isEngine && !riderPlan.has(player.id)) {
          return fail('You must ride with the Fire Engine when driving it.')
        }
      } else {
        for (const p of state.players) {
          const slot = oldCells.indexOf(p.location)
          if (slot !== -1) riderPlan.set(p.id, slot as 0 | 1)
        }
      }

      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.ap -= cost
      state.turnActionTaken = true

      if (isEngine) {
        state.vehicles.engineSpot = action.spot as FireEngineSpotId
      } else {
        state.vehicles.ambulanceSpot = action.spot as AmbulanceSpotId
      }

      const riderNames: string[] = []
      let rescuedCount = 0
      const rescueVictim = (v: Victim, reason: string) => {
        if (v.carriedBy) {
          const carrier = state.players.find((p) => p.id === v.carriedBy)
          if (carrier && carrier.carriedVictimId === v.id) carrier.carriedVictimId = null
        }
        if (v.ledBy) {
          const leader = state.players.find((p) => p.id === v.ledBy)
          if (leader && leader.ledVictimId === v.id) leader.ledVictimId = null
        }
        v.status = 'saved'
        v.carriedBy = null
        v.ledBy = null
        v.location = null
        rescuedCount += 1
        pushEvent(state, reason, 'success', { category: 'rescue', actorName: player.name })
      }

      for (const p of state.players) {
        const destSlot = riderPlan.get(p.id)
        if (destSlot === undefined) continue
        const dest = newCells[destSlot]
        p.location = dest
        riderNames.push(p.name)
        if (p.carriedVictimId !== null) {
          const carried = state.victims.find((v) => v.id === p.carriedVictimId)
          if (carried) {
            carried.location = dest
            if (!isEngine) {
              rescueVictim(
                carried,
                `${p.name} rode the Ambulance and rescued a ${VICTIM_LABELS[carried.kind].toLowerCase()}!`,
              )
            }
          }
        }
        if ((p.ledVictimId ?? null) !== null) {
          const led = state.victims.find((v) => v.id === p.ledVictimId)
          if (led) {
            led.location = dest
            if (!isEngine) {
              rescueVictim(
                led,
                `${p.name} rode the Ambulance and rescued a treated ${VICTIM_LABELS[led.kind].toLowerCase()}!`,
              )
            }
          }
        }
      }

      // Official PDF rule: if the Ambulance arrives on any ground victim, rescue them immediately for 0 AP.
      if (!isEngine) {
        for (const v of state.victims) {
          if (v.status === 'revealed' && v.location !== null && newCells.includes(v.location)) {
            rescueVictim(
              v,
              `The Ambulance arrived and rescued a ${VICTIM_LABELS[v.kind].toLowerCase()}!`,
            )
          }
        }
      }

      const destLabel = isEngine
        ? getEngineSpotConfig(action.spot as FireEngineSpotId, state.mapId).label
        : getAmbulanceSpotConfig(action.spot as AmbulanceSpotId, state.mapId).label
      const rideSuffix = riderNames.length > 0 ? ` (${riderNames.join(', ')} rode along)` : ''
      const verb = isEngine ? 'drove' : 'radioed'
      pushEvent(
        state,
        `${player.name} ${verb} the ${isEngine ? 'Fire Engine' : 'Ambulance'} to ${destLabel} for ${cost} AP${rideSuffix}.`,
        'info',
        { category: 'move', apCost: cost, actorName: player.name },
      )

      const endOutcome = evaluateOutcome(state)
      state.revision += 1
      state.updatedAt = Date.now()
      return {
        state,
        error: null,
        soundCue: endOutcome === 'won' ? 'win' : rescuedCount > 0 ? 'rescue' : 'drive',
      }
    }

    case 'ROLL_DECK_GUN': {
      const reason = getDeckGunBlockReason(state, player)
      if (reason) return fail(reason)

      const gunCost = getDeckGunApCost(player)
      const eng = getEngineSpotConfig(state.vehicles.engineSpot!, state.mapId)
      const rawRedDie = 1 + Math.floor(rng() * 6)
      const rawBlackDie = 1 + Math.floor(rng() * 8)
      const mapped = mapDiceToQuadrantTarget(rawRedDie, rawBlackDie, eng.quadrant)
      const splashCells = getDeckGunSplashCells(state, mapped.targetCell)

      // Clear undo stack once dice are rolled so players cannot undo bad rolls.
      state.undoStack = []
      clearHighlights()
      player.ap -= gunCost
      state.turnActionTaken = true
      state.pendingDeckGun = {
        shooterId: player.id,
        quadrant: eng.quadrant,
        redDie: mapped.targetRow,
        blackDie: mapped.targetCol,
        rawRedDie,
        rawBlackDie,
        redFlipped: mapped.redFlipped,
        blackFlipped: mapped.blackFlipped,
        redRerolled: false,
        blackRerolled: false,
        targetRow: mapped.targetRow,
        targetCol: mapped.targetCol,
        targetCell: mapped.targetCell,
        splashCells,
      }

      const flipNotes: string[] = []
      if (mapped.redFlipped) flipNotes.push(`Red ${rawRedDie}→${mapped.targetRow}`)
      if (mapped.blackFlipped) flipNotes.push(`Black ${rawBlackDie}→${mapped.targetCol}`)
      const flipStr = flipNotes.length > 0 ? ` (flipped ${flipNotes.join(', ')})` : ''
      pushEvent(
        state,
        `${player.name} aimed the Deck Gun at Row ${mapped.targetRow}, Col ${mapped.targetCol}${flipStr}.`,
        'info',
        { category: 'hazard', apCost: gunCost, actorName: player.name },
      )
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'turn' }
    }

    case 'REROLL_DECK_GUN': {
      const shot = state.pendingDeckGun
      if (!shot) return fail('No active Deck Gun roll to reroll.')
      if (state.ruleset !== 'experienced' || role !== 'driver' || shot.shooterId !== player.id) {
        return fail('Only the Driver / Operator can reroll their Deck Gun dice.')
      }
      const rerollRed = action.die === 'red' || action.die === 'both'
      const rerollBlack = action.die === 'black' || action.die === 'both'
      if (rerollRed && shot.redRerolled) return fail('The Red die was already rerolled.')
      if (rerollBlack && shot.blackRerolled) return fail('The Black die was already rerolled.')

      const rawRedDie = rerollRed ? 1 + Math.floor(rng() * 6) : shot.rawRedDie
      const rawBlackDie = rerollBlack ? 1 + Math.floor(rng() * 8) : shot.rawBlackDie
      const mapped = mapDiceToQuadrantTarget(rawRedDie, rawBlackDie, shot.quadrant)
      const splashCells = getDeckGunSplashCells(state, mapped.targetCell)

      state.pendingDeckGun = {
        ...shot,
        rawRedDie,
        rawBlackDie,
        redDie: mapped.targetRow,
        blackDie: mapped.targetCol,
        redFlipped: mapped.redFlipped,
        blackFlipped: mapped.blackFlipped,
        redRerolled: shot.redRerolled || rerollRed,
        blackRerolled: shot.blackRerolled || rerollBlack,
        targetRow: mapped.targetRow,
        targetCol: mapped.targetCol,
        targetCell: mapped.targetCell,
        splashCells,
      }

      pushEvent(
        state,
        `${player.name} rerolled ${action.die === 'both' ? 'both dice' : `the ${action.die} die`} → Row ${mapped.targetRow}, Col ${mapped.targetCol}.`,
        'info',
        { category: 'hazard', apCost: 0, actorName: player.name },
      )
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'turn' }
    }

    case 'CONFIRM_DECK_GUN': {
      const shot = state.pendingDeckGun
      if (!shot) return fail('No active Deck Gun shot to confirm.')
      if (shot.shooterId !== player.id) {
        return fail('Only the firefighter firing the Deck Gun can confirm the shot.')
      }

      let cleared = 0
      const allTargets = [shot.targetCell, ...shot.splashCells]
      for (const cell of allTargets) {
        if (state.hazards[cell]) {
          delete state.hazards[cell]
          cleared += 1
        }
      }
      state.pendingDeckGun = null
      pushEvent(
        state,
        `${player.name} fired the Deck Gun at Row ${shot.targetRow}, Col ${shot.targetCol} — cleared ${cleared} hazard${cleared === 1 ? '' : 's'} (splash-over reached ${shot.splashCells.length} neighbor${shot.splashCells.length === 1 ? '' : 's'}).`,
        'success',
        { category: 'hazard', apCost: 0, actorName: player.name },
      )
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'deckgun' }
    }

    case 'COMMAND_MOVE': {
      if (state.ruleset !== 'experienced' || role !== 'captain') {
        return fail('Only the Fire Captain can issue command moves.')
      }
      const target = state.players.find((p) => p.id === action.targetPlayerId)
      if (!target || target.id === player.id) {
        return fail('Select another squad member to command.')
      }
      if (target.location === -1) {
        return fail('That firefighter has not deployed yet.')
      }
      if (!isAdjacent(target.location, action.location)) {
        return fail('Command moves must be one adjacent square.')
      }
      const bnd = getBoundary(state, target.location, action.location)
      if (!isPassable(bnd)) {
        return fail('That path is blocked.')
      }
      if (state.hazards[action.location] === 'fire') {
        return fail('Cannot command a teammate into fire.')
      }
      const cost = getMoveApCost(state, target, state.hazards[action.location])
      if (getCommandBudget(state, player) < cost) {
        return fail(`Need ${cost} Command AP to move ${target.name}.`)
      }
      if (getPlayerRole(target) === 'cafs') {
        const spent = state.commandApSpentOnCafs ?? 0
        if (spent + cost > MAX_CAFS_COMMAND_AP) {
          return fail('CAFS Firefighter may only use 1 Command AP per turn.')
        }
      }
      const priorSnapshot = snapshotForUndo(currentState)
      const cmdFromCell = target.location
      clearHighlights()
      spendCommandBudget(player, cost)
      if (getPlayerRole(target) === 'cafs') {
        state.commandApSpentOnCafs = (state.commandApSpentOnCafs ?? 0) + cost
      }
      target.location = action.location
      state.turnActionTaken = true
      pushEvent(
        state,
        `${player.name} commanded ${target.name} from ${formatCellShort(cmdFromCell)} to ${formatCellShort(action.location)}.`,
        'info',
        { category: 'move', apCost: cost, actorName: player.name },
      )

      const poi = state.victims.find((v) => v.location === action.location && v.status === 'unrevealed')
      if (poi) {
        state.undoStack = []
        if (poi.kind === 'falseAlarm') {
          poi.status = 'falseAlarm'
          poi.location = null
          if (hasScenario(state, 'unmarked_hazards')) {
            if (!state.hazmatCells.includes(action.location)) state.hazmatCells.push(action.location)
            pushEvent(state, `${target.name} (commanded) revealed an unmarked Hazmat barrel!`, 'warning', {
              category: 'hazard',
              actorName: target.name,
            })
          } else {
            pushEvent(state, `${target.name} (commanded) checked a POI — false alarm!`, 'info', {
              category: 'rescue',
              actorName: target.name,
            })
          }
        } else {
          poi.status = 'revealed'
          pushEvent(state, `${target.name} (commanded) found a ${VICTIM_LABELS[poi.kind].toLowerCase()}!`, 'success', {
            category: 'rescue',
            actorName: target.name,
          })
        }
      } else {
        pushUndoSnapshot(state, priorSnapshot)
      }

      if (target.carriedHazmat && isOutsideBuilding(action.location)) {
        target.carriedHazmat = false
        state.hazmatsRetrieved = (state.hazmatsRetrieved ?? 0) + 1
        pushEvent(state, `${target.name} carried a hazmat barrel outside!`, 'success', {
          category: 'hazard',
          actorName: target.name,
        })
      }
      let rescued = false
      if (target.carriedVictimId !== null) {
        const carried = state.victims.find((v) => v.id === target.carriedVictimId)
        if (carried) {
          carried.location = action.location
          if (isInAmbulanceBay(state, action.location)) {
            carried.status = 'saved'
            carried.carriedBy = null
            carried.ledBy = null
            carried.location = null
            target.carriedVictimId = null
            rescued = true
            pushEvent(state, `${target.name} (commanded) rescued a ${VICTIM_LABELS[carried.kind].toLowerCase()}!`, 'success', {
              category: 'rescue',
              actorName: target.name,
            })
          }
        }
      }
      if ((target.ledVictimId ?? null) !== null) {
        const led = state.victims.find((v) => v.id === target.ledVictimId)
        if (led) {
          led.location = action.location
          if (isInAmbulanceBay(state, action.location)) {
            led.status = 'saved'
            led.carriedBy = null
            led.ledBy = null
            led.location = null
            target.ledVictimId = null
            rescued = true
            pushEvent(state, `${target.name} (commanded) led a treated ${VICTIM_LABELS[led.kind].toLowerCase()} to safety!`, 'success', {
              category: 'rescue',
              actorName: target.name,
            })
          }
        }
      }

      const endOutcome = evaluateOutcome(state)
      state.revision += 1
      state.updatedAt = Date.now()
      return {
        state,
        error: null,
        soundCue: endOutcome === 'won' ? 'win' : rescued ? 'rescue' : 'move',
      }
    }

    case 'COMMAND_DOOR': {
      if (state.ruleset !== 'experienced' || role !== 'captain') {
        return fail('Only the Fire Captain can command door actions.')
      }
      const target = state.players.find((p) => p.id === action.targetPlayerId)
      if (!target || target.id === player.id) {
        return fail('Select another squad member to command.')
      }
      const bnd = state.boundaries[action.key]
      if (!bnd || bnd.kind !== 'door' || bnd.status === 2) {
        return fail('No intact door at that edge.')
      }
      if (target.location === -1 || !isBoundaryAdjacentToCell(bnd, target.location)) {
        return fail(`${target.name} must stand next to that door.`)
      }
      if (getCommandBudget(state, player) < AP_COSTS.toggleDoor) {
        return fail('Need 1 Command AP to toggle a door.')
      }
      if (getPlayerRole(target) === 'cafs' && (state.commandApSpentOnCafs ?? 0) >= MAX_CAFS_COMMAND_AP) {
        return fail('CAFS Firefighter may only use 1 Command AP per turn.')
      }
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      spendCommandBudget(player, AP_COSTS.toggleDoor)
      if (getPlayerRole(target) === 'cafs') {
        state.commandApSpentOnCafs = (state.commandApSpentOnCafs ?? 0) + AP_COSTS.toggleDoor
      }
      bnd.status = bnd.status === 0 ? 1 : 0
      state.turnActionTaken = true
      pushEvent(state, `${player.name} commanded ${target.name} to ${bnd.status === 1 ? 'open' : 'close'} a door.`, 'info', {
        category: 'team',
        apCost: AP_COSTS.toggleDoor,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'door' }
    }

    case 'CLEAR_HOT_SPOT': {
      const block = getClearHotSpotBlockReason(state, player)
      if (block) return fail(block)
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.ap -= AP_COSTS.clearHotSpot
      state.hotSpots = state.hotSpots.filter((c) => c !== player.location)
      state.clearedHotSpots = (state.clearedHotSpots ?? 0) + 1
      if (!hasScenario(state, 'save_structure')) {
        state.hotSpotReserve = (state.hotSpotReserve ?? 0) + 1
      }
      state.turnActionTaken = true
      pushEvent(
        state,
        hasScenario(state, 'save_structure')
          ? `${player.name} permanently cleared a Hot Spot (${state.hotSpots.length} left).`
          : `${player.name} cleared a Hot Spot and returned it to the supply.`,
        'success',
        { category: 'hazard', apCost: AP_COSTS.clearHotSpot, actorName: player.name },
      )
      const outcome = evaluateOutcome(state)
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: outcome === 'won' ? 'win' : 'defuse' }
    }

    case 'REPAIR_WALL': {
      const block = getRepairWallBlockReason(state, player, action.key)
      if (block) return fail(block)
      const bnd = state.boundaries[action.key]
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.ap -= AP_COSTS.repairWall
      bnd.status = 0
      state.turnActionTaken = true
      pushEvent(
        state,
        `${player.name} repaired a damaged wall (${countWallDamage(state)}/${LOSE_DAMAGE} damage).`,
        'success',
        { category: 'hazard', apCost: AP_COSTS.repairWall, actorName: player.name },
      )
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'defuse' }
    }

    case 'LOBBY_TRANSIT': {
      const dests = getLobbyTransitDestinations(state, player)
      if (!dests.includes(action.location)) {
        return fail('Must stand in the Lobby or an Engine Parking Spot with an available Lobby elevator (2 AP).')
      }
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.ap -= AP_COSTS.lobbyTransit
      player.location = action.location
      player.inLobby = isElevatorInLobby(state, action.location)
      state.turnActionTaken = true
      let rescued = false
      if (player.carriedHazmat && isOutsideBuilding(action.location)) {
        player.carriedHazmat = false
        state.hazmatsRetrieved = (state.hazmatsRetrieved ?? 0) + 1
        pushEvent(state, `${player.name} brought a hazmat barrel outside via the Lobby!`, 'success', {
          category: 'hazard',
          actorName: player.name,
        })
      }
      if ((player.inLobby || isOutsideBuilding(action.location)) && player.carriedVictimId !== null) {
        const carried = state.victims.find((v) => v.id === player.carriedVictimId)
        if (carried) {
          carried.status = 'saved'
          carried.carriedBy = null
          carried.ledBy = null
          carried.location = null
          player.carriedVictimId = null
          rescued = true
          pushEvent(state, `${player.name} rescued a ${VICTIM_LABELS[carried.kind].toLowerCase()} via the Lobby!`, 'success', {
            category: 'rescue',
            actorName: player.name,
          })
        }
      }
      if ((player.inLobby || isOutsideBuilding(action.location)) && (player.ledVictimId ?? null) !== null) {
        const led = state.victims.find((v) => v.id === player.ledVictimId)
        if (led) {
          led.status = 'saved'
          led.carriedBy = null
          led.ledBy = null
          led.location = null
          player.ledVictimId = null
          rescued = true
          pushEvent(state, `${player.name} led a treated ${VICTIM_LABELS[led.kind].toLowerCase()} to safety via the Lobby!`, 'success', {
            category: 'rescue',
            actorName: player.name,
          })
        }
      }
      pushEvent(
        state,
        `${player.name} transited ${player.inLobby ? 'into the Lobby elevator' : 'out to an Engine bay'} via the Lobby (2 AP).`,
        'info',
        { category: 'move', apCost: AP_COSTS.lobbyTransit, actorName: player.name },
      )
      const outcome = evaluateOutcome(state)
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: outcome === 'won' ? 'win' : rescued ? 'rescue' : 'move' }
    }

    case 'LADDER_MOVE': {
      const dests = getLadderMoveDestinations(state, player)
      if (!dests.includes(action.location)) {
        return fail('Move on Ladder requires the Fire Engine on that side and a destroyed exterior wall.')
      }
      const cost = getLadderMoveCost(state, player)
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      player.ap -= cost
      player.location = action.location
      player.inLobby = false
      state.turnActionTaken = true
      let rescued = false
      if (player.carriedHazmat && isOutsideBuilding(action.location)) {
        player.carriedHazmat = false
        state.hazmatsRetrieved = (state.hazmatsRetrieved ?? 0) + 1
        pushEvent(state, `${player.name} carried a hazmat barrel down the ladder!`, 'success', {
          category: 'hazard',
          actorName: player.name,
        })
      }
      if (isOutsideBuilding(action.location) && player.carriedVictimId !== null) {
        const carried = state.victims.find((v) => v.id === player.carriedVictimId)
        if (carried) {
          carried.status = 'saved'
          carried.carriedBy = null
          carried.ledBy = null
          carried.location = null
          player.carriedVictimId = null
          rescued = true
          pushEvent(state, `${player.name} rescued a ${VICTIM_LABELS[carried.kind].toLowerCase()} down the ladder!`, 'success', {
            category: 'rescue',
            actorName: player.name,
          })
        }
      }
      if (isOutsideBuilding(action.location) && (player.ledVictimId ?? null) !== null) {
        const led = state.victims.find((v) => v.id === player.ledVictimId)
        if (led) {
          led.status = 'saved'
          led.carriedBy = null
          led.ledBy = null
          led.location = null
          player.ledVictimId = null
          rescued = true
          pushEvent(state, `${player.name} led a treated ${VICTIM_LABELS[led.kind].toLowerCase()} down the ladder!`, 'success', {
            category: 'rescue',
            actorName: player.name,
          })
        }
      }
      pushEvent(
        state,
        `${player.name} used the Fire Engine ladder (${cost} AP).`,
        'info',
        { category: 'move', apCost: cost, actorName: player.name },
      )
      const outcome = evaluateOutcome(state)
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: outcome === 'won' ? 'win' : rescued ? 'rescue' : 'move' }
    }

    case 'TREAT_PLAYER': {
      if (!canTreatKnockedDownPlayer(state, player, action.targetPlayerId)) {
        return fail('Cannot revive that teammate here (Paramedic requires 1 AP and no fire, or stand at the Ambulance/Lobby).')
      }
      const target = state.players.find((p) => p.id === action.targetPlayerId)!
      const inRescueSpot =
        isInAmbulanceBay(state, target.location) ||
        (state.mapId === 'highrise' && (isElevatorInLobby(state, target.location) || isInEngineBay(state, target.location)))
      pushUndoSnapshot(state, snapshotForUndo(currentState))
      clearHighlights()
      if (!inRescueSpot) {
        player.ap -= AP_COSTS.treatPlayer
      }
      target.knockedDown = false
      target.knockedDownTreated = true
      state.turnActionTaken = true
      pushEvent(
        state,
        `${player.name} ${inRescueSpot ? 'recovered' : 'treated'} ${target.name}! They can act again on their next turn.`,
        'success',
        { category: 'rescue', apCost: inRescueSpot ? 0 : AP_COSTS.treatPlayer, actorName: player.name },
      )
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'defuse' }
    }

    case 'END_TURN': {
      if (state.pendingDeckGun) {
        return fail('Confirm your active Deck Gun shot before ending your turn.')
      }
      if (player.location === -1) {
        return fail('Place your firefighter outside the building before ending your turn.')
      }
      if (!player.knockedDown && state.hazards[player.location] === 'fire') {
        return fail('You cannot end your turn while standing in fire.')
      }

      state.undoStack = []
      refreshPlayerTurnAp(player, state.ruleset)
      pushEvent(state, `${player.name} ended their turn.`, 'info', {
        category: 'team',
        actorName: player.name,
      })
      const turnRecorder = createResolutionRecorder('turn_resolution', state.turnNumber)
      const { exploded, knockedDown } = advanceFireAndHazards(state, rng, turnRecorder)
      const outcome = evaluateOutcome(state)

      if (!outcome) {
        state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length
        state.turnNumber += 1
      }
      state.turnActionTaken = false
      state.commandApSpentOnCafs = 0
      const nextPlayer = state.players[state.currentPlayerIndex]
      state.startedOnEngineBay = Boolean(
        state.ruleset === 'experienced' && nextPlayer && nextPlayer.location !== -1 && isInEngineBay(state, nextPlayer.location),
      )
      state.revision += 1
      state.updatedAt = Date.now()

      const soundCue =
        outcome === 'won'
          ? 'win'
          : outcome === 'lost'
            ? 'lose'
            : exploded
              ? 'explosion'
              : knockedDown > 0
                ? 'knockdown'
                : 'turn'

      const resolutionSteps: ResolutionSequence | null = turnRecorder.finalize()
      return { state, error: null, soundCue, resolutionSteps }
    }
  }

  state.revision += 1
  state.updatedAt = Date.now()
  return { state, error: null, soundCue: 'move' }
}

export type HazardRiskLevel = 'low' | 'moderate' | 'high' | 'critical'

export interface HazardRiskCell {
  cell: number
  row: number
  col: number
  kind: 'explosion' | 'hazmat-chain'
  blastWallDamage: number
  doorsBlown: number
  exposesFirefighter: boolean
  exposesVictim: boolean
  hasHotSpot: boolean
}

export interface HazardRiskAnalysis {
  activeFire: number
  activeSmoke: number
  totalActiveHazards: number
  totalThreatTokens: number
  remainingThreatTokens: number
  supplyOverflow: number
  supplyLow: boolean
  supplyDepleted: boolean
  totalTargets: number
  interiorFire: number
  interiorSmoke: number
  directExplosionCount: number
  hazmatChainCount: number
  explosionCount: number
  ignitionCount: number
  newSmokeCount: number
  flashoverTriggerCount: number
  explosionPct: number
  ignitionPct: number
  newSmokePct: number
  hotSpotCount: number
  hotSpotReserve: number
  flareUpPct: number
  hazmatCount: number
  hazmatAtRiskCount: number
  maxBlastWallDamage: number
  remainingWallDamage: number
  exposedFirefighters: string[]
  exposedVictimCount: number
  highRiskCells: HazardRiskCell[]
  riskLevel: HazardRiskLevel
}

function traceBlastPreview(
  state: Pick<RoomState, 'boundaries' | 'hazards'>,
  origin: number,
  extraFireCells?: ReadonlySet<number>,
): { wallDamage: number; doorsBlown: number; hitCells: Set<number> } {
  const { row: startRow, col: startCol } = toRowCol(origin)
  let wallDamage = 0
  let doorsBlown = 0
  const hitCells = new Set<number>([origin])

  for (const { dr, dc } of CARDINAL_DIRS) {
    let curRow = startRow
    let curCol = startCol

    while (true) {
      const curCell = fromRowCol(curRow, curCol)
      const nextRow = curRow + dr
      const nextCol = curCol + dc
      const nextCell = fromRowCol(nextRow, nextCol)
      if (curCell === null || nextCell === null) break

      const bnd = getBoundary(state, curCell, nextCell)
      if (bnd) {
        if (bnd.kind === 'wall') {
          if (bnd.status === 0 || bnd.status === 1) {
            wallDamage += 1
            break
          }
        } else if (bnd.kind === 'door') {
          if (bnd.status === 0) {
            doorsBlown += 1
            break
          }
        }
      }

      hitCells.add(nextCell)
      const isFire = state.hazards[nextCell] === 'fire' || Boolean(extraFireCells?.has(nextCell))
      if (isFire) {
        curRow = nextRow
        curCol = nextCol
        continue
      }
      break
    }
  }

  return { wallDamage, doorsBlown, hitCells }
}

function collectFlashoverCells(
  state: Pick<RoomState, 'boundaries' | 'hazards'>,
  startCell: number,
): Set<number> {
  const ignited = new Set<number>([startCell])
  const queue: number[] = [startCell]
  while (queue.length > 0) {
    const cur = queue.shift()!
    for (const adj of getAdjacentCells(cur)) {
      if (ignited.has(adj)) continue
      if (state.hazards[adj] === 'smoke' && isPassable(getBoundary(state, cur, adj))) {
        ignited.add(adj)
        queue.push(adj)
      }
    }
  }
  return ignited
}

export function analyzeHazardRisk(
  state: Pick<
    RoomState,
    'ruleset' | 'mapId' | 'boundaries' | 'hazards' | 'hotSpots' | 'hotSpotReserve' | 'hazmatCells' | 'players' | 'victims'
  >,
): HazardRiskAnalysis {
  let activeFire = 0
  let activeSmoke = 0
  for (const kind of Object.values(state.hazards)) {
    if (kind === 'fire') activeFire += 1
    else if (kind === 'smoke') activeSmoke += 1
  }

  const totalActiveHazards = activeFire + activeSmoke
  const totalThreatTokens = TOTAL_THREAT_MARKERS
  const remainingThreatTokens = Math.max(0, totalThreatTokens - totalActiveHazards)
  const supplyOverflow = Math.max(0, totalActiveHazards - totalThreatTokens)
  const supplyDepleted = remainingThreatTokens === 0
  const supplyLow = remainingThreatTokens <= 5

  const interior = getInteriorCells(state.mapId)
  const totalTargets = interior.length
  const hotSpotSet = new Set(state.ruleset === 'experienced' ? state.hotSpots : [])
  const hazmatSet = new Set(state.ruleset === 'experienced' ? state.hazmatCells : [])

  const activeVictims = state.victims.filter(
    (v) => (v.status === 'revealed' || v.status === 'unrevealed') && v.location !== null,
  )
  const placedPlayers = state.players.filter((p) => p.location !== -1)

  const exposedFirefighterSet = new Set<string>()
  const threatenedVictimIds = new Set<number>()
  const highRiskCells: HazardRiskCell[] = []

  let interiorFire = 0
  let interiorSmoke = 0
  let directExplosionCount = 0
  let hazmatChainCount = 0
  let ignitionCount = 0
  let newSmokeCount = 0
  let flashoverTriggerCount = 0
  let maxBlastWallDamage = 0

  for (const cell of interior) {
    const existing = state.hazards[cell]
    const { row, col } = toRowCol(cell)
    const hasHotSpot = hotSpotSet.has(cell)

    if (existing === 'fire') {
      interiorFire += 1
      directExplosionCount += 1
      const blast = traceBlastPreview(state, cell)
      if (blast.wallDamage > maxBlastWallDamage) maxBlastWallDamage = blast.wallDamage

      let exposesFirefighter = false
      for (const p of placedPlayers) {
        if (blast.hitCells.has(p.location)) {
          exposesFirefighter = true
          exposedFirefighterSet.add(p.name)
        }
      }

      let exposesVictim = false
      for (const v of activeVictims) {
        if (v.location !== null && blast.hitCells.has(v.location)) {
          exposesVictim = true
          threatenedVictimIds.add(v.id)
        }
      }

      highRiskCells.push({
        cell,
        row,
        col,
        kind: 'explosion',
        blastWallDamage: blast.wallDamage,
        doorsBlown: blast.doorsBlown,
        exposesFirefighter,
        exposesVictim,
        hasHotSpot,
      })
      continue
    }

    if (existing === 'smoke') {
      interiorSmoke += 1
    }

    const ignitesDirectly =
      existing === 'smoke' ||
      getAdjacentCells(cell).some(
        (adj) => state.hazards[adj] === 'fire' && isPassable(getBoundary(state, cell, adj)),
      )

    if (!ignitesDirectly) {
      newSmokeCount += 1
      continue
    }

    const ignitedCells = collectFlashoverCells(state, cell)
    if (ignitedCells.size > 1) {
      flashoverTriggerCount += 1
    }

    const triggeredHazmat: number[] = []
    for (const c of ignitedCells) {
      if (hazmatSet.has(c)) triggeredHazmat.push(c)
    }

    let exposesFirefighter = false
    let exposesVictim = false
    for (const p of placedPlayers) {
      if (ignitedCells.has(p.location)) {
        exposesFirefighter = true
        exposedFirefighterSet.add(p.name)
      }
    }
    for (const v of activeVictims) {
      if (v.location !== null && ignitedCells.has(v.location)) {
        exposesVictim = true
        threatenedVictimIds.add(v.id)
      }
    }

    if (triggeredHazmat.length > 0) {
      hazmatChainCount += 1
      let chainWallDamage = 0
      let chainDoorsBlown = 0
      for (const hc of triggeredHazmat) {
        const blast = traceBlastPreview(state, hc, ignitedCells)
        chainWallDamage += blast.wallDamage
        chainDoorsBlown += blast.doorsBlown
        for (const p of placedPlayers) {
          if (blast.hitCells.has(p.location)) {
            exposesFirefighter = true
            exposedFirefighterSet.add(p.name)
          }
        }
        for (const v of activeVictims) {
          if (v.location !== null && blast.hitCells.has(v.location)) {
            exposesVictim = true
            threatenedVictimIds.add(v.id)
          }
        }
      }
      if (chainWallDamage > maxBlastWallDamage) maxBlastWallDamage = chainWallDamage

      highRiskCells.push({
        cell,
        row,
        col,
        kind: 'hazmat-chain',
        blastWallDamage: chainWallDamage,
        doorsBlown: chainDoorsBlown,
        exposesFirefighter,
        exposesVictim,
        hasHotSpot,
      })
    } else {
      ignitionCount += 1
    }
  }

  let hazmatAtRiskCount = 0
  for (const hc of hazmatSet) {
    if (
      state.hazards[hc] === 'smoke' ||
      getAdjacentCells(hc).some((adj) => state.hazards[adj] === 'fire' && isPassable(getBoundary(state, hc, adj)))
    ) {
      hazmatAtRiskCount += 1
    }
  }

  const explosionCount = directExplosionCount + hazmatChainCount
  const explosionPct = totalTargets > 0 ? Math.round((explosionCount / totalTargets) * 100) : 0
  const ignitionPct = totalTargets > 0 ? Math.round((ignitionCount / totalTargets) * 100) : 0
  const newSmokePct = totalTargets > 0 ? Math.round((newSmokeCount / totalTargets) * 100) : 0
  const hotSpotCount = hotSpotSet.size
  const flareUpPct = totalTargets > 0 ? Math.round((hotSpotCount / totalTargets) * 100) : 0
  const remainingWallDamage = Math.max(0, LOSE_DAMAGE - countWallDamage(state))

  highRiskCells.sort((a, b) => {
    const score = (c: HazardRiskCell) =>
      (c.kind === 'hazmat-chain' ? 100 : 0) +
      (c.exposesVictim ? 40 : 0) +
      (c.exposesFirefighter ? 30 : 0) +
      (c.hasHotSpot ? 15 : 0) +
      c.blastWallDamage * 4 +
      c.doorsBlown * 2
    return score(b) - score(a) || a.cell - b.cell
  })

  let riskLevel: HazardRiskLevel = 'low'
  if (explosionPct >= 30 || hazmatChainCount >= 2 || remainingWallDamage <= 4 || supplyDepleted) {
    riskLevel = 'critical'
  } else if (explosionPct >= 20 || hazmatChainCount >= 1 || remainingWallDamage <= 8 || supplyLow) {
    riskLevel = 'high'
  } else if (explosionPct >= 10 || flashoverTriggerCount >= 2) {
    riskLevel = 'moderate'
  }

  return {
    activeFire,
    activeSmoke,
    totalActiveHazards,
    totalThreatTokens,
    remainingThreatTokens,
    supplyOverflow,
    supplyLow,
    supplyDepleted,
    totalTargets,
    interiorFire,
    interiorSmoke,
    directExplosionCount,
    hazmatChainCount,
    explosionCount,
    ignitionCount,
    newSmokeCount,
    flashoverTriggerCount,
    explosionPct,
    ignitionPct,
    newSmokePct,
    hotSpotCount,
    hotSpotReserve: state.ruleset === 'experienced' ? (state.hotSpotReserve ?? 0) : 0,
    flareUpPct,
    hazmatCount: hazmatSet.size,
    hazmatAtRiskCount,
    maxBlastWallDamage,
    remainingWallDamage,
    exposedFirefighters: Array.from(exposedFirefighterSet),
    exposedVictimCount: threatenedVictimIds.size,
    highRiskCells,
    riskLevel,
  }
}
