import {
  AP_COSTS,
  BOARD_COLS,
  BOARD_ROWS,
  BOARD_SIZE,
  getAmbulanceSpotConfig,
  getAvatarFromRole,
  getDifficultyConfig,
  getDriveApCost,
  getEngineSpotConfig,
  getRoleConfig,
  getRoleFromAvatar,
  getVehicleTrackDistance,
  INITIAL_FIRE_CELLS,
  INITIAL_POI_CELLS,
  isCellInQuadrant,
  isElevatorCell,
  LOSE_VICTIMS_LOST,
  mapDiceToQuadrantTarget,
  MAX_CAFS_COMMAND_AP,
  MAX_EVENT_LOG,
  MAX_SAVED_AP,
  MAX_WALL_DAMAGE,
  STARTING_AP,
  TOTAL_THREAT_TOKENS,
  UNPLACED_VEHICLES,
  VICTIM_DECK_KINDS,
  WIN_RESCUED,
} from './constants'
import { createResolutionRecorder } from './resolution'
import type {
  AmbulanceSpotId,
  Boundary,
  BoundaryKind,
  BoundaryStatus,
  Difficulty,
  EventCategory,
  EventSeverity,
  FireEngineSpotId,
  GameAction,
  GameMode,
  MapId,
  Player,
  RoomState,
  Ruleset,
  ScenarioId,
  SoundCue,
  SpecialistRoleId,
  UndoSnapshot,
  Victim,
  VictimKind,
  WallGrade,
} from './types'

export type HazardRiskLevel = 'low' | 'moderate' | 'high' | 'critical'

export interface HighRiskCellEntry {
  cell: number
  row: number
  col: number
  kind: 'direct' | 'hazmat-chain'
  hasHotSpot: boolean
  blastWallDamage: number
  doorsBlown: number
  exposesVictim: boolean
  exposesFirefighter: boolean
}

export interface HazardAnalysis {
  totalThreatTokens: number
  activeFire: number
  activeSmoke: number
  remainingThreatTokens: number
  supplyLow: boolean
  supplyDepleted: boolean
  supplyOverflow: number
  totalTargets: number
  explosionCount: number
  directExplosionCount: number
  hazmatChainCount: number
  explosionPct: number
  ignitionCount: number
  flashoverTriggerCount: number
  ignitionPct: number
  newSmokeCount: number
  newSmokePct: number
  hotSpotCount: number
  hotSpotReserve: number
  flareUpPct: number
  hazmatCount: number
  hazmatAtRiskCount: number
  remainingWallDamage: number
  maxBlastWallDamage: number
  exposedVictimCount: number
  exposedFirefighters: string[]
  riskLevel: HazardRiskLevel
  highRiskCells: HighRiskCellEntry[]
}

export interface ActionResult {
  state: RoomState
  error: string | null
  soundCue: SoundCue | null
}

let eventCounter = 0

export function boundaryKey(a: number, b: number): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`
}

export function cellCoords(cell: number): { row: number; col: number } {
  return { row: Math.floor(cell / BOARD_COLS), col: cell % BOARD_COLS }
}

export function isInsideBuilding(cell: number): boolean {
  if (cell < 0 || cell >= BOARD_SIZE) return false
  const row = Math.floor(cell / BOARD_COLS)
  const col = cell % BOARD_COLS
  return row >= 1 && row <= BOARD_ROWS - 2 && col >= 1 && col <= BOARD_COLS - 2
}

export function isOutsideBuilding(cell: number): boolean {
  return cell >= 0 && cell < BOARD_SIZE && !isInsideBuilding(cell)
}

export function getExteriorEdgeLabel(row: number, col: number): {
  text: string
  axis: 'row' | 'col'
} | null {
  if (row === 0 && col >= 1 && col <= BOARD_COLS - 2) {
    return { text: String(col), axis: 'col' }
  }
  if (row === BOARD_ROWS - 1 && col >= 1 && col <= BOARD_COLS - 2) {
    return { text: String(col), axis: 'col' }
  }
  if (col === 0 && row >= 1 && row <= BOARD_ROWS - 2) {
    return { text: String(row), axis: 'row' }
  }
  if (col === BOARD_COLS - 1 && row >= 1 && row <= BOARD_ROWS - 2) {
    return { text: String(row), axis: 'row' }
  }
  return null
}

export function formatCellCoords(cell: number): string {
  if (cell < 0 || cell >= BOARD_SIZE) return 'Outside'
  const { row, col } = cellCoords(cell)
  if (isInsideBuilding(cell)) return `Row ${row}, Col ${col}`
  if (row === 0) return `North Curb · Col ${col}`
  if (row === BOARD_ROWS - 1) return `South Curb · Col ${col}`
  if (col === 0) return `West Curb · Row ${row}`
  if (col === BOARD_COLS - 1) return `East Curb · Row ${row}`
  return 'Exterior Corner'
}

export function formatCellShort(cell: number): string {
  if (cell < 0 || cell >= BOARD_SIZE) return 'Out'
  const { row, col } = cellCoords(cell)
  if (isInsideBuilding(cell)) return `(${row},${col})`
  return 'Yard'
}

export function getNeighbors(cell: number): number[] {
  const { row, col } = cellCoords(cell)
  const out: number[] = []
  if (row > 0) out.push((row - 1) * BOARD_COLS + col)
  if (row < BOARD_ROWS - 1) out.push((row + 1) * BOARD_COLS + col)
  if (col > 0) out.push(row * BOARD_COLS + (col - 1))
  if (col < BOARD_COLS - 1) out.push(row * BOARD_COLS + (col + 1))
  return out
}

export function areAdjacent(a: number, b: number): boolean {
  if (a < 0 || b < 0 || a >= BOARD_SIZE || b >= BOARD_SIZE) return false
  const ca = cellCoords(a)
  const cb = cellCoords(b)
  return Math.abs(ca.row - cb.row) + Math.abs(ca.col - cb.col) === 1
}

export function hasScenario(
  state: Pick<RoomState, 'scenarios'>,
  id: ScenarioId,
): boolean {
  return (state.scenarios ?? []).includes(id)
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

export function getPendingVehiclePlacement(
  state: Pick<RoomState, 'ruleset' | 'vehicles' | 'mapId'>,
): 'engine' | 'ambulance' | null {
  if (state.ruleset !== 'experienced') return null
  if (!state.vehicles.engineSpot) return 'engine'
  if (state.mapId !== 'highrise' && !state.vehicles.ambulanceSpot) return 'ambulance'
  return null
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

function makeBoundary(
  a: number,
  b: number,
  kind: BoundaryKind,
  status: BoundaryStatus,
  extra?: { wallType?: WallGrade; isElevatorDoor?: boolean },
): Boundary {
  const min = Math.min(a, b)
  const max = Math.max(a, b)
  return {
    key: boundaryKey(min, max),
    a: min,
    b: max,
    kind,
    status,
    ...(extra?.wallType ? { wallType: extra.wallType } : {}),
    ...(extra?.isElevatorDoor ? { isElevatorDoor: true } : {}),
  }
}

function setWall(
  map: Record<string, Boundary>,
  a: number,
  b: number,
  wallType?: WallGrade,
) {
  const bnd = makeBoundary(a, b, 'wall', 0, wallType ? { wallType } : undefined)
  map[bnd.key] = bnd
}

function setDoor(
  map: Record<string, Boundary>,
  a: number,
  b: number,
  open = false,
  isElevatorDoor = false,
) {
  const bnd = makeBoundary(a, b, 'door', open ? 1 : 0, { isElevatorDoor })
  map[bnd.key] = bnd
}

function buildExteriorShell(
  map: Record<string, Boundary>,
  doors: Array<[number, number]>,
  wallType: WallGrade = 'standard',
) {
  for (let col = 1; col <= 8; col++) {
    setWall(map, col, 10 + col, wallType)
    setWall(map, 60 + col, 70 + col, wallType)
  }
  for (let row = 1; row <= 6; row++) {
    setWall(map, row * 10, row * 10 + 1, wallType)
    setWall(map, row * 10 + 8, row * 10 + 9, wallType)
  }
  for (const [a, b] of doors) {
    setDoor(map, a, b, true)
  }
}

export function buildBoundariesForMap(mapId: MapId = 'classic'): Record<string, Boundary> {
  const b: Record<string, Boundary> = {}

  if (mapId === 'beach') {
    buildExteriorShell(b, [
      [6, 16],
      [30, 31],
      [48, 49],
      [63, 73],
    ])
    // Vertical room dividers
    setWall(b, 13, 14)
    setDoor(b, 23, 24)
    setWall(b, 15, 16)
    setWall(b, 25, 26)
    setWall(b, 32, 33)
    setDoor(b, 42, 43)
    setWall(b, 36, 37)
    setDoor(b, 46, 47)
    setWall(b, 55, 56)
    setDoor(b, 65, 66)
    setWall(b, 57, 58)
    setDoor(b, 67, 68)
    // Horizontal room dividers
    for (const c of [1, 2, 3, 4, 5, 6, 7, 8]) {
      setWall(b, 20 + c, 30 + c)
      setWall(b, 40 + c, 50 + c)
    }
    setDoor(b, 22, 32)
    setDoor(b, 24, 34)
    setDoor(b, 27, 37)
    setDoor(b, 43, 53)
    setDoor(b, 46, 56)
    return b
  }

  if (mapId === 'brownstone') {
    buildExteriorShell(
      b,
      [
        [20, 21],
        [28, 29],
        [50, 51],
        [58, 59],
      ],
      'standard',
    )
    // Shared center firewall between north (rows 1-3) and south (rows 4-6)
    for (let col = 1; col <= 8; col++) {
      setWall(b, 30 + col, 40 + col, 'shared')
    }
    // Interior partitions
    setWall(b, 13, 14)
    setDoor(b, 23, 24)
    setWall(b, 15, 16)
    setDoor(b, 25, 26)
    setWall(b, 33, 34)
    setWall(b, 35, 36)
    setDoor(b, 24, 34)
    setWall(b, 25, 35)
    setWall(b, 43, 44)
    setWall(b, 45, 46)
    setDoor(b, 44, 54)
    setWall(b, 45, 55)
    setWall(b, 53, 54)
    setDoor(b, 63, 64)
    setWall(b, 55, 56)
    setDoor(b, 65, 66)
    return b
  }

  if (mapId === 'highrise') {
    buildExteriorShell(b, [
      [3, 13],
      [38, 39],
      [65, 75],
      [40, 41],
    ])
    // Elevator shaft doors & reinforced walls around (25, 35)
    setWall(b, 15, 25, 'reinforced')
    setWall(b, 35, 45, 'reinforced')
    setWall(b, 24, 25, 'reinforced')
    setWall(b, 34, 35, 'reinforced')
    setDoor(b, 25, 26, false, true)
    setDoor(b, 35, 36, false, true)
    // Office walls
    setWall(b, 13, 14)
    setDoor(b, 23, 24)
    setWall(b, 33, 34)
    setWall(b, 16, 17)
    setDoor(b, 26, 27)
    setWall(b, 36, 37)
    for (const c of [1, 2, 3, 4, 5, 6, 7, 8]) {
      setWall(b, 30 + c, 40 + c)
    }
    setDoor(b, 32, 42)
    setDoor(b, 36, 46)
    setDoor(b, 37, 47)
    setWall(b, 53, 54)
    setDoor(b, 63, 64)
    setWall(b, 56, 57)
    setDoor(b, 66, 67)
    return b
  }

  // Classic Ranch House
  buildExteriorShell(b, [
    [30, 31],
    [63, 73],
  ])
  // Living / Utility / Bath / Master
  setWall(b, 13, 14)
  setWall(b, 23, 24)
  setWall(b, 15, 16)
  setDoor(b, 25, 26)
  setWall(b, 33, 34)
  setDoor(b, 35, 36)
  setWall(b, 14, 24)
  setDoor(b, 15, 25)
  // Row 2 -> 3
  setWall(b, 21, 31)
  setDoor(b, 22, 32)
  setWall(b, 23, 33)
  // Row 3 -> 4
  setWall(b, 34, 44)
  setDoor(b, 35, 45)
  setWall(b, 36, 46)
  setDoor(b, 37, 47)
  setWall(b, 38, 48)
  // Row 4 -> 5
  setWall(b, 41, 51)
  setDoor(b, 42, 52)
  setWall(b, 43, 53)
  setWall(b, 44, 54)
  setDoor(b, 45, 55)
  setWall(b, 46, 56)
  // Dining / Kitchen / Child / Youth
  setWall(b, 32, 33)
  setDoor(b, 42, 43)
  setWall(b, 53, 54)
  setDoor(b, 63, 64)
  setWall(b, 56, 57)
  setDoor(b, 66, 67)
  return b
}

export function buildVictimDeck(rng: () => number = Math.random): Victim[] {
  const kinds: VictimKind[] = [...VICTIM_DECK_KINDS]
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[kinds[i], kinds[j]] = [kinds[j], kinds[i]]
  }
  return kinds.map((kind, idx) => ({
    id: idx + 1,
    kind,
    status: 'hidden',
    location: null,
    carriedBy: null,
    ledBy: null,
    treated: false,
  }))
}

export function countWallDamage(state: Pick<RoomState, 'boundaries'>): number {
  let total = 0
  for (const bnd of Object.values(state.boundaries)) {
    if (bnd.kind === 'wall') {
      total += bnd.status
    }
  }
  return total
}

export function countRescued(state: Pick<RoomState, 'victims'>): number {
  return state.victims.filter((v) => v.status === 'saved').length
}

export function countLost(state: Pick<RoomState, 'victims'>): number {
  return state.victims.filter((v) => v.status === 'lost').length
}

function pushEvent(
  state: RoomState,
  text: string,
  severity: EventSeverity,
  meta?: { category?: EventCategory; apCost?: number; actorName?: string; turnNumber?: number },
) {
  state.eventLog.push({
    id: `evt-${Date.now()}-${++eventCounter}`,
    text,
    severity,
    timestamp: Date.now(),
    turnNumber: meta?.turnNumber ?? state.turnNumber,
    category: meta?.category,
    apCost: meta?.apCost,
    actorName: meta?.actorName,
  })
  if (state.eventLog.length > MAX_EVENT_LOG) {
    state.eventLog.splice(0, state.eventLog.length - MAX_EVENT_LOG)
  }
}

export function isBoundaryBlocked(bnd: Boundary | undefined): boolean {
  if (!bnd) return false
  if (bnd.kind === 'wall') return bnd.status < 2
  return bnd.status === 0
}

export function canPassBetween(
  state: Pick<RoomState, 'boundaries' | 'mapId' | 'destroyedElevators'>,
  a: number,
  b: number,
): boolean {
  if (!areAdjacent(a, b)) return false
  if (state.mapId === 'highrise' && isElevatorCell(state.mapId, b)) {
    if ((state.destroyedElevators ?? []).includes(b)) return false
  }
  const bnd = state.boundaries[boundaryKey(a, b)]
  return !isBoundaryBlocked(bnd)
}

function getDeckGunApCostForRole(role: SpecialistRoleId): number {
  return role === 'driver' ? AP_COSTS.fireDeckGunDriver : AP_COSTS.fireDeckGun
}

export function getDeckGunApCost(player: Player): number {
  return getDeckGunApCostForRole(getPlayerRole(player))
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
  const blocker = state.players.find((p) => p.location !== -1 && isCellInQuadrant(p.location, eng.quadrant))
  if (blocker) {
    return `Cannot fire while ${blocker.name} is inside ${eng.quadrantLabel}.`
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

export function getExtinguishCosts(
  _state: RoomState,
  player: Player,
): { smoke: number; fireToSmoke: number; removeFire: number } {
  const role = getPlayerRole(player)
  const mult = getRoleConfig(role).extinguishMultiplier
  return {
    smoke: 1 * mult,
    fireToSmoke: 1 * mult,
    removeFire: 2 * mult,
  }
}

export function getMoveCost(state: RoomState, player: Player, to: number): number {
  const base = state.hazards[to] === 'fire' ? AP_COSTS.moveIntoFire : AP_COSTS.move
  if (player.carriedVictimId !== null) {
    const v = state.victims.find((x) => x.id === player.carriedVictimId)
    if (v?.treated) return base
    return base + 1
  }
  if (player.carriedHazmat) return base + 1
  return base
}

export function getDeckGunSplashCells(state: RoomState, targetCell: number): number[] {
  const splash: number[] = []
  for (const n of getNeighbors(targetCell)) {
    if (!isInsideBuilding(n)) continue
    const bnd = state.boundaries[boundaryKey(targetCell, n)]
    if (!isBoundaryBlocked(bnd)) {
      splash.push(n)
    }
  }
  return splash
}

export function canClearHotSpot(state: RoomState, player: Player): boolean {
  return (
    state.ruleset === 'experienced' &&
    getPlayerRole(player) === 'engineer' &&
    state.phase === 'playing' &&
    !player.knockedDown &&
    player.location !== -1 &&
    state.hotSpots.includes(player.location) &&
    player.ap >= AP_COSTS.clearHotSpot
  )
}

export function canRepairWall(state: RoomState, player: Player, key: string): boolean {
  const bnd = state.boundaries[key]
  if (!bnd || bnd.kind !== 'wall' || bnd.status === 0) return false
  if (state.ruleset !== 'experienced' || getPlayerRole(player) !== 'engineer') return false
  if (player.location !== bnd.a && player.location !== bnd.b) return false
  return player.ap >= AP_COSTS.repairWall
}

export function canCommandTeammate(state: RoomState, player: Player, targetId: string): boolean {
  if (state.ruleset !== 'experienced' || getPlayerRole(player) !== 'captain') return false
  if (player.id === targetId || player.knockedDown) return false
  const target = state.players.find((p) => p.id === targetId)
  if (!target || target.location === -1 || target.knockedDown) return false
  if (getPlayerRole(target) === 'cafs' && state.commandApSpentOnCafs >= MAX_CAFS_COMMAND_AP) {
    return false
  }
  return player.bonusCommandAp > 0 || player.ap > 0
}

function getAvailableMoveAp(player: Player): number {
  return player.ap + (player.bonusMoveAp ?? 0)
}

function getAvailableExtinguishAp(player: Player): number {
  return player.ap + (player.bonusExtinguishAp ?? 0)
}

function spendMoveAp(player: Player, cost: number): boolean {
  if (getAvailableMoveAp(player) < cost) return false
  const fromBonus = Math.min(player.bonusMoveAp ?? 0, cost)
  player.bonusMoveAp = (player.bonusMoveAp ?? 0) - fromBonus
  player.ap -= cost - fromBonus
  return true
}

function spendExtinguishAp(player: Player, cost: number): boolean {
  if (getAvailableExtinguishAp(player) < cost) return false
  const fromBonus = Math.min(player.bonusExtinguishAp ?? 0, cost)
  player.bonusExtinguishAp = (player.bonusExtinguishAp ?? 0) - fromBonus
  player.ap -= cost - fromBonus
  return true
}

function spendCommandAp(player: Player, cost = 1): boolean {
  if (player.bonusCommandAp + player.ap < cost) return false
  const fromBonus = Math.min(player.bonusCommandAp, cost)
  player.bonusCommandAp -= fromBonus
  player.ap -= cost - fromBonus
  return true
}

function snapshotForUndo(state: RoomState): UndoSnapshot {
  return {
    players: state.players.map((p) => ({ ...p })),
    boundaries: Object.fromEntries(
      Object.entries(state.boundaries).map(([k, v]) => [k, { ...v }]),
    ),
    hazards: { ...state.hazards },
    hotSpots: state.hotSpots.slice(),
    hotSpotReserve: state.hotSpotReserve,
    hazmatCells: state.hazmatCells.slice(),
    victims: state.victims.map((v) => ({ ...v })),
    vehicles: { ...state.vehicles },
    turnActionTaken: state.turnActionTaken,
    commandApSpentOnCafs: state.commandApSpentOnCafs,
    hazmatsRetrieved: state.hazmatsRetrieved,
    clearedHotSpots: state.clearedHotSpots,
    eventLogLen: state.eventLog.length,
  }
}

function pushUndo(state: RoomState, snap: UndoSnapshot) {
  if (!state.undoStack) state.undoStack = []
  state.undoStack.push(snap)
  if (state.undoStack.length > 25) state.undoStack.shift()
}

function cloneRoom(state: RoomState): RoomState {
  return {
    ...state,
    players: state.players.map((p) => ({ ...p })),
    boundaries: Object.fromEntries(
      Object.entries(state.boundaries).map(([k, v]) => [k, { ...v }]),
    ),
    hazards: { ...state.hazards },
    hotSpots: state.hotSpots.slice(),
    hazmatCells: state.hazmatCells.slice(),
    vehicles: { ...state.vehicles },
    pendingDeckGun: state.pendingDeckGun
      ? { ...state.pendingDeckGun, splashCells: state.pendingDeckGun.splashCells.slice() }
      : null,
    victims: state.victims.map((v) => ({ ...v })),
    eventLog: state.eventLog.slice(),
    chatMessages: state.chatMessages.slice(),
    lastTurnEffects: {
      smoke: (state.lastTurnEffects?.smoke ?? []).slice(),
      ignited: (state.lastTurnEffects?.ignited ?? []).slice(),
      flashover: (state.lastTurnEffects?.flashover ?? []).slice(),
      explosion: state.lastTurnEffects?.explosion ?? null,
      flareUps: (state.lastTurnEffects?.flareUps ?? []).slice(),
      hazmatBlasts: (state.lastTurnEffects?.hazmatBlasts ?? []).slice(),
    },
    scenarios: (state.scenarios ?? []).slice(),
    destroyedElevators: (state.destroyedElevators ?? []).slice(),
    undoStack: (state.undoStack ?? []).slice(),
  }
}

function damageBoundary(state: RoomState, key: string): { damaged: boolean; destroyed: boolean; kind: BoundaryKind | null } {
  const bnd = state.boundaries[key]
  if (!bnd) return { damaged: false, destroyed: false, kind: null }
  if (bnd.kind === 'door') {
    if (bnd.status < 2) {
      bnd.status = 2
      return { damaged: true, destroyed: true, kind: 'door' }
    }
    return { damaged: false, destroyed: false, kind: 'door' }
  }
  if (bnd.status < 2) {
    bnd.status = (bnd.status + 1) as BoundaryStatus
    return { damaged: true, destroyed: bnd.status === 2, kind: 'wall' }
  }
  return { damaged: false, destroyed: false, kind: 'wall' }
}

function pickRandomInteriorCell(
  state: RoomState,
  rng: () => number,
  predicate?: (cell: number) => boolean,
): number | null {
  const candidates = getInteriorCells(state.mapId).filter((c) => (predicate ? predicate(c) : true))
  if (candidates.length === 0) return null
  return candidates[Math.floor(rng() * candidates.length)]
}

function rollInteriorCell(rng: () => number): number {
  const row = 1 + Math.floor(rng() * 6)
  const col = 1 + Math.floor(rng() * 8)
  return row * BOARD_COLS + col
}

function applyExplosion(
  state: RoomState,
  originCell: number,
  recorder?: ReturnType<typeof createResolutionRecorder>,
  isSetup = false,
): { ignited: number[]; wallsDamaged: number; wallsDestroyed: number } {
  const ignited: number[] = []
  let wallsDamaged = 0
  let wallsDestroyed = 0
  const focusBoundaries: string[] = []
  const links: Array<{ from: number; to: number; kind: 'blast' }> = []
  const dirs: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ]
  const origin = cellCoords(originCell)
  state.hazards[originCell] = 'fire'
  state.lastExplosionCell = originCell
  state.lastTurnEffects.explosion = originCell

  for (const [dr, dc] of dirs) {
    let cur = originCell
    for (let step = 0; step < 6; step++) {
      const cc = cellCoords(cur)
      const nr = cc.row + dr
      const nc = cc.col + dc
      if (nr < 0 || nr >= BOARD_ROWS || nc < 0 || nc >= BOARD_COLS) break
      const next = nr * BOARD_COLS + nc
      const key = boundaryKey(cur, next)
      const bnd = state.boundaries[key]
      if (bnd && bnd.status < 2) {
        if (bnd.kind === 'wall') {
          const res = damageBoundary(state, key)
          if (res.damaged) wallsDamaged++
          if (res.destroyed) wallsDestroyed++
          focusBoundaries.push(key)
          break
        }
        if (bnd.kind === 'door') {
          damageBoundary(state, key)
          focusBoundaries.push(key)
        }
      }
      if (!isInsideBuilding(next)) break
      if (state.hazards[next] !== 'fire') {
        state.hazards[next] = 'fire'
        ignited.push(next)
        state.lastTurnEffects.ignited.push(next)
        links.push({ from: originCell, to: next, kind: 'blast' })
        break
      }
      cur = next
    }
  }

  if (state.ruleset === 'experienced' && !state.hotSpots.includes(originCell) && state.hotSpotReserve > 0) {
    state.hotSpots.push(originCell)
    state.hotSpotReserve = Math.max(0, state.hotSpotReserve - 1)
  }

  // Trigger hazmat chain blasts at origin or newly ignited cells
  if (state.ruleset === 'experienced') {
    const affected = [originCell, ...ignited]
    for (const c of affected) {
      const idx = state.hazmatCells.indexOf(c)
      if (idx !== -1) {
        state.hazmatCells.splice(idx, 1)
        state.lastTurnEffects.hazmatBlasts = state.lastTurnEffects.hazmatBlasts ?? []
        state.lastTurnEffects.hazmatBlasts.push(c)
        pushEvent(state, `Hazmat barrel detonated at ${formatCellCoords(c)}!`, 'danger', {
          category: 'hazard',
        })
      }
    }
  }

  // Knock down players or lose victims in fire
  for (const p of state.players) {
    if (p.location !== -1 && (p.location === originCell || ignited.includes(p.location))) {
      p.knockedDown = true
      pushEvent(state, `${p.name} was knocked down by the blast at ${formatCellCoords(originCell)}!`, 'danger', {
        category: 'hazard',
        actorName: p.name,
      })
    }
  }
  for (const v of state.victims) {
    if (v.status !== 'unrevealed' && v.status !== 'revealed') continue
    if (v.location !== null && (v.location === originCell || ignited.includes(v.location))) {
      if (v.kind === 'falseAlarm') {
        v.status = 'falseAlarm'
        v.location = null
      } else {
        v.status = 'lost'
        v.location = null
        pushEvent(state, `A victim at ${formatCellCoords(originCell)} was lost in the blast!`, 'danger', {
          category: 'hazard',
        })
      }
    }
  }

  recorder?.push(state, {
    phase: isSetup ? 'setup_explosion' : 'explosion',
    title: isSetup ? 'Setup Blast' : 'Explosion',
    narration: `Fire roll hit fire at ${formatCellCoords(originCell)} — ${ignited.length} cell${ignited.length === 1 ? '' : 's'} ignited, ${wallsDamaged} wall${wallsDamaged === 1 ? '' : 's'} damaged${wallsDestroyed > 0 ? `, ${wallsDestroyed} destroyed` : ''}.`,
    severity: 'danger',
    focusCells: [originCell],
    secondaryCells: ignited,
    focusBoundaries,
    links,
    soundCue: 'explosion',
  })

  return { ignited, wallsDamaged, wallsDestroyed }
}

function runFlashover(
  state: RoomState,
  recorder?: ReturnType<typeof createResolutionRecorder>,
) {
  let changed = true
  const flashed: number[] = []
  let guard = 0
  while (changed && guard < 40) {
    changed = false
    guard++
    for (const cellStr of Object.keys(state.hazards)) {
      const c = Number(cellStr)
      if (state.hazards[c] !== 'smoke') continue
      const touchesFire = getNeighbors(c).some(
        (n) => state.hazards[n] === 'fire' && canPassBetween(state, c, n),
      )
      if (touchesFire) {
        state.hazards[c] = 'fire'
        flashed.push(c)
        state.lastTurnEffects.flashover.push(c)
        changed = true
      }
    }
  }
  if (flashed.length > 0) {
    pushEvent(
      state,
      `Flashover ignited ${flashed.length} smoke space${flashed.length === 1 ? '' : 's'}.`,
      'warning',
      { category: 'hazard' },
    )
    recorder?.push(state, {
      phase: 'flashover',
      title: 'Flashover',
      narration: `Smoke flashed into fire across ${flashed.length} connected space${flashed.length === 1 ? '' : 's'}.`,
      severity: 'warning',
      focusCells: flashed,
      soundCue: 'flashover',
    })
  }
}

function replenishPois(
  state: RoomState,
  rng: () => number,
  recorder?: ReturnType<typeof createResolutionRecorder>,
) {
  if (hasScenario(state, 'save_structure')) return
  let active = state.victims.filter((v) => v.status === 'unrevealed' || v.status === 'revealed').length
  while (active < 3) {
    const nextHidden = state.victims.find((v) => v.status === 'hidden')
    if (!nextHidden) break
    const cell = pickRandomInteriorCell(
      state,
      rng,
      (c) =>
        !state.hazards[c] &&
        !state.players.some((p) => p.location === c) &&
        !state.victims.some((v) => v.location === c && (v.status === 'unrevealed' || v.status === 'revealed')),
    )
    if (cell === null) break
    nextHidden.status = 'unrevealed'
    nextHidden.location = cell
    active++
    pushEvent(state, `New POI spotted at ${formatCellCoords(cell)}.`, 'info', {
      category: 'rescue',
    })
    recorder?.push(state, {
      phase: 'poi_spawn',
      title: 'New POI',
      narration: `A new Point of Interest appeared at ${formatCellCoords(cell)}.`,
      severity: 'info',
      focusCells: [cell],
    })
  }
}

function checkGameOutcome(state: RoomState) {
  if (state.phase === 'finished') return
  const saved = countRescued(state)
  const lost = countLost(state)
  const dmg = countWallDamage(state)

  if (dmg >= MAX_WALL_DAMAGE) {
    state.phase = 'finished'
    state.outcome = 'lost'
    state.outcomeReason = 'The building suffered 24 structural damage and collapsed.'
    pushEvent(state, state.outcomeReason, 'danger', { category: 'hazard' })
    return
  }
  if (lost >= LOSE_VICTIMS_LOST) {
    state.phase = 'finished'
    state.outcome = 'lost'
    state.outcomeReason = `${lost} victims were lost to the fire.`
    pushEvent(state, state.outcomeReason, 'danger', { category: 'hazard' })
    return
  }
  if (saved >= WIN_RESCUED) {
    state.phase = 'finished'
    state.outcome = 'won'
    state.outcomeReason = `All ${saved} required victims were rescued!`
    pushEvent(state, state.outcomeReason, 'success', { category: 'rescue' })
  }
}

function setupBoardHazards(state: RoomState, rng: () => number) {
  state.boundaries = buildBoundariesForMap(state.mapId)
  state.hazards = {}
  state.hotSpots = []
  state.hazmatCells = []
  state.victims = buildVictimDeck(rng)
  state.destroyedElevators = []
  state.lastExplosionCell = null
  state.lastTurnEffects = { smoke: [], ignited: [], flashover: [], explosion: null, flareUps: [], hazmatBlasts: [] }
  state.pendingDeckGun = null
  state.undoStack = []

  const recorder = createResolutionRecorder('setup', 0)

  if (state.ruleset === 'family') {
    state.hotSpotCap = 0
    state.hotSpotReserve = 0
    for (const c of INITIAL_FIRE_CELLS) {
      state.hazards[c] = 'fire'
    }
    for (let i = 0; i < INITIAL_POI_CELLS.length && i < state.victims.length; i++) {
      state.victims[i].status = 'unrevealed'
      state.victims[i].location = INITIAL_POI_CELLS[i]
    }
    state.setupSteps = null
    return
  }

  const diff = getDifficultyConfig(state.difficulty)
  state.hotSpotCap = diff.hotSpotCap
  state.hotSpotReserve = diff.hotSpotReserve

  // Starting explosions
  for (let i = 0; i < diff.startExplosions; i++) {
    const cell = rollInteriorCell(rng)
    applyExplosion(state, cell, recorder, true)
    pushEvent(state, `Setup blast ${i + 1} struck ${formatCellCoords(cell)}.`, 'danger', {
      turnNumber: 0,
      category: 'hazard',
    })
  }

  // Extra hot spots
  const hotSpotTargets = diff.extraHotSpots + (hasScenario(state, 'extra_hot_spots') ? 2 : 0)
  for (let i = 0; i < hotSpotTargets; i++) {
    const c = pickRandomInteriorCell(state, rng, (x) => !state.hotSpots.includes(x))
    if (c !== null) state.hotSpots.push(c)
  }

  // Hazmat barrels
  const hazmatTarget = diff.hazmatCount + (hasScenario(state, 'hazmat_emergency') ? 2 : 0)
  for (let i = 0; i < hazmatTarget; i++) {
    const c = pickRandomInteriorCell(
      state,
      rng,
      (x) => !state.hazmatCells.includes(x) && state.hazards[x] !== 'fire',
    )
    if (c !== null) state.hazmatCells.push(c)
  }

  // Starting POIs
  if (!hasScenario(state, 'save_structure')) {
    replenishPois(state, rng, recorder)
  }

  state.setupSteps = recorder.finalize()
}

export function createRoomState(options: {
  id: string
  name: string
  mode: GameMode
  mapId?: MapId
  ruleset?: Ruleset
  difficulty?: Difficulty
  scenarios?: ScenarioId[]
  players?: Player[]
  startImmediately?: boolean
  rng?: () => number
}): RoomState {
  const rng = options.rng ?? Math.random
  const ruleset = options.ruleset ?? 'experienced'
  const difficulty = options.difficulty ?? 'recruit'
  const mapId = options.mapId ?? 'classic'

  const state: RoomState = {
    id: options.id,
    name: options.name,
    mode: options.mode,
    mapId,
    ruleset,
    difficulty,
    phase: options.startImmediately ? 'playing' : 'waiting',
    revision: 1,
    players: (options.players ?? []).map((p) => initializePlayerForRuleset(p, ruleset)),
    boundaries: buildBoundariesForMap(mapId),
    hazards: {},
    hotSpots: [],
    hotSpotCap: ruleset === 'experienced' ? getDifficultyConfig(difficulty).hotSpotCap : 0,
    hotSpotReserve: ruleset === 'experienced' ? getDifficultyConfig(difficulty).hotSpotReserve : 0,
    hazmatCells: [],
    vehicles: ruleset === 'experienced' ? { ...UNPLACED_VEHICLES } : { engineSpot: null, ambulanceSpot: null },
    pendingDeckGun: null,
    victims: [],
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
    lastTurnEffects: { smoke: [], ignited: [], flashover: [], explosion: null, flareUps: [], hazmatBlasts: [] },
    scenarios: options.scenarios ?? [],
    destroyedElevators: [],
    hazmatsRetrieved: 0,
    clearedHotSpots: 0,
    undoStack: [],
    setupSteps: null,
    lastResolution: null,
    updatedAt: Date.now(),
  }

  setupBoardHazards(state, rng)
  return state
}

function advanceFirePhase(state: RoomState, rng: () => number, actorName: string) {
  const recorder = createResolutionRecorder('turn_resolution', state.turnNumber)
  state.lastTurnEffects = { smoke: [], ignited: [], flashover: [], explosion: null, flareUps: [], hazmatBlasts: [] }

  let rollCount = 0
  let keepRolling = true
  while (keepRolling && rollCount < 4) {
    rollCount++
    const target = rollInteriorCell(rng)
    const cur = state.hazards[target]
    keepRolling = state.ruleset === 'experienced' && state.hotSpots.includes(target)

    if (!cur) {
      state.hazards[target] = 'smoke'
      state.lastTurnEffects.smoke.push(target)
      pushEvent(state, `Smoke appeared at ${formatCellCoords(target)}.`, 'info', {
        category: 'hazard',
        actorName,
      })
      recorder.push(state, {
        phase: 'smoke',
        title: 'Smoke',
        narration: `Fire roll placed smoke at ${formatCellCoords(target)}.`,
        severity: 'info',
        focusCells: [target],
        soundCue: 'smoke',
      })
    } else if (cur === 'smoke') {
      state.hazards[target] = 'fire'
      state.lastTurnEffects.ignited.push(target)
      pushEvent(state, `Smoke ignited into fire at ${formatCellCoords(target)}!`, 'warning', {
        category: 'hazard',
        actorName,
      })
      recorder.push(state, {
        phase: 'ignite',
        title: 'Fire Ignited',
        narration: `Fire roll turned smoke into fire at ${formatCellCoords(target)}.`,
        severity: 'warning',
        focusCells: [target],
        soundCue: 'fire',
      })
    } else {
      applyExplosion(state, target, recorder, false)
      pushEvent(state, `Explosion at ${formatCellCoords(target)}!`, 'danger', {
        category: 'hazard',
        actorName,
      })
    }

    if (keepRolling) {
      state.lastTurnEffects.flareUps = state.lastTurnEffects.flareUps ?? []
      state.lastTurnEffects.flareUps.push(target)
      recorder.push(state, {
        phase: 'flare_up',
        title: 'Flare-Up',
        narration: `Hot spot at ${formatCellCoords(target)} triggered a bonus fire roll!`,
        severity: 'warning',
        focusCells: [target],
      })
    }
  }

  runFlashover(state, recorder)
  replenishPois(state, rng, recorder)
  checkGameOutcome(state)
  state.lastResolution = recorder.finalize()
}

export function applyGameAction(
  currentState: RoomState,
  action: GameAction,
  actorId: string,
  rng: () => number = Math.random,
): ActionResult {
  const state = cloneRoom(currentState)
  const fail = (error: string): ActionResult => ({ state: currentState, error, soundCue: 'error' })

  if (action.type === 'RESET_GAME') {
    state.phase = 'waiting'
    state.outcome = null
    state.outcomeReason = null
    state.turnNumber = 1
    state.currentPlayerIndex = 0
    state.turnActionTaken = false
    state.startedOnEngineBay = false
    state.commandApSpentOnCafs = 0
    state.eventLog = []
    state.vehicles =
      state.ruleset === 'experienced'
        ? { ...UNPLACED_VEHICLES }
        : { engineSpot: null, ambulanceSpot: null }
    state.players = state.players.map((p) => initializePlayerForRuleset(p, state.ruleset))
    setupBoardHazards(state, rng)
    state.revision += 1
    state.updatedAt = Date.now()
    return { state, error: null, soundCue: 'turn' }
  }

  if (action.type === 'SET_MAP') {
    if (state.phase !== 'waiting') return fail('Change map before starting the game.')
    state.mapId = action.mapId
    state.vehicles =
      state.ruleset === 'experienced'
        ? { ...UNPLACED_VEHICLES }
        : { engineSpot: null, ambulanceSpot: null }
    setupBoardHazards(state, rng)
    state.revision += 1
    state.updatedAt = Date.now()
    return { state, error: null, soundCue: 'turn' }
  }

  if (action.type === 'SET_RULESET') {
    if (state.phase !== 'waiting') return fail('Change ruleset before starting the game.')
    state.ruleset = action.ruleset
    if (action.difficulty) state.difficulty = action.difficulty
    state.vehicles =
      state.ruleset === 'experienced'
        ? { ...UNPLACED_VEHICLES }
        : { engineSpot: null, ambulanceSpot: null }
    state.players = state.players.map((p) => initializePlayerForRuleset(p, state.ruleset))
    setupBoardHazards(state, rng)
    state.revision += 1
    state.updatedAt = Date.now()
    return { state, error: null, soundCue: 'turn' }
  }

  if (action.type === 'SET_SCENARIOS') {
    if (state.phase !== 'waiting') return fail('Change scenarios before starting the game.')
    state.scenarios = action.scenarios.slice()
    setupBoardHazards(state, rng)
    state.revision += 1
    state.updatedAt = Date.now()
    return { state, error: null, soundCue: 'turn' }
  }

  if (action.type === 'START_GAME') {
    if (state.players.length === 0) return fail('Need at least one firefighter to start.')
    state.phase = 'playing'
    state.outcome = null
    state.outcomeReason = null
    state.turnNumber = 1
    state.currentPlayerIndex = 0
    state.turnActionTaken = false
    state.startedOnEngineBay = false
    state.commandApSpentOnCafs = 0
    state.players = state.players.map((p) => initializePlayerForRuleset(p, state.ruleset))
    setupBoardHazards(state, rng)
    pushEvent(state, 'Mission started! Deploy firefighters on the perimeter.', 'info', {
      category: 'team',
    })
    state.revision += 1
    state.updatedAt = Date.now()
    return { state, error: null, soundCue: 'turn' }
  }

  if (state.phase !== 'playing') return fail('The game is not currently active.')
  const player = state.players[state.currentPlayerIndex]
  if (!player) return fail('No active player found.')
  if (player.id !== actorId) return fail(`It is ${player.name}'s turn.`)

  const role = getPlayerRole(player)

  switch (action.type) {
    case 'UNDO_ACTION': {
      if (!state.undoStack || state.undoStack.length === 0) {
        return fail('Nothing to undo this turn.')
      }
      const snap = state.undoStack.pop()!
      state.players = snap.players
      state.boundaries = snap.boundaries
      state.hazards = snap.hazards
      state.hotSpots = snap.hotSpots
      state.hotSpotReserve = snap.hotSpotReserve
      state.hazmatCells = snap.hazmatCells
      state.victims = snap.victims
      state.vehicles = snap.vehicles
      state.turnActionTaken = snap.turnActionTaken
      state.commandApSpentOnCafs = snap.commandApSpentOnCafs
      state.hazmatsRetrieved = snap.hazmatsRetrieved
      state.clearedHotSpots = snap.clearedHotSpots
      state.eventLog.length = Math.min(state.eventLog.length, snap.eventLogLen)
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'turn' }
    }

    case 'PLACE_VEHICLE': {
      if (state.ruleset !== 'experienced') return fail('Vehicles are only in Experienced mode.')
      if (action.vehicle === 'engine') {
        state.vehicles.engineSpot = action.spot as FireEngineSpotId
        pushEvent(state, `Fire Engine staged at ${getEngineSpotConfig(action.spot as FireEngineSpotId, state.mapId).label}.`, 'info', {
          turnNumber: 0,
          category: 'team',
          actorName: player.name,
        })
      } else {
        if (state.mapId === 'highrise') return fail('No Ambulance on High Rise.')
        state.vehicles.ambulanceSpot = action.spot as AmbulanceSpotId
        pushEvent(state, `Ambulance staged at ${getAmbulanceSpotConfig(action.spot as AmbulanceSpotId, state.mapId).label}.`, 'info', {
          turnNumber: 0,
          category: 'team',
          actorName: player.name,
        })
      }
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'drive' }
    }

    case 'DEPLOY': {
      if (getPendingVehiclePlacement(state)) return fail('Place required vehicles on the board first.')
      if (player.location !== -1) return fail('Already deployed.')
      if (!isOutsideBuilding(action.cell)) return fail('Deploy on an exterior perimeter square.')
      pushUndo(state, snapshotForUndo(currentState))
      player.location = action.cell
      state.startedOnEngineBay = isInEngineBay(state, action.cell)
      pushEvent(state, `${player.name} deployed at ${formatCellCoords(action.cell)}.`, 'info', {
        category: 'move',
        apCost: 0,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'move' }
    }

    case 'MOVE': {
      if (player.location === -1) return fail('Deploy first.')
      if (player.knockedDown) return fail('Knocked down firefighters cannot move.')
      if (!areAdjacent(player.location, action.to)) return fail('Move to an adjacent space.')
      if (!canPassBetween(state, player.location, action.to)) return fail('That path is blocked.')
      const cost = getMoveCost(state, player, action.to)
      if (getAvailableMoveAp(player) < cost) return fail(`Need ${cost} AP to move there.`)
      pushUndo(state, snapshotForUndo(currentState))
      spendMoveAp(player, cost)
      player.location = action.to
      state.turnActionTaken = true

      // Carry / lead victims follow
      if (player.carriedVictimId !== null) {
        const v = state.victims.find((x) => x.id === player.carriedVictimId)
        if (v) {
          v.location = action.to
          if (isInAmbulanceBay(state, action.to) || (state.ruleset === 'family' && isOutsideBuilding(action.to))) {
            v.status = 'saved'
            v.carriedBy = null
            v.location = null
            player.carriedVictimId = null
            pushEvent(state, `${player.name} rescued a victim!`, 'success', {
              category: 'rescue',
              actorName: player.name,
            })
            checkGameOutcome(state)
          }
        }
      }
      if (player.ledVictimId !== null && player.ledVictimId !== undefined) {
        const lv = state.victims.find((x) => x.id === player.ledVictimId)
        if (lv) {
          lv.location = action.to
          if (isInAmbulanceBay(state, action.to)) {
            lv.status = 'saved'
            lv.ledBy = null
            lv.location = null
            player.ledVictimId = null
            pushEvent(state, `${player.name} escorted a victim to safety!`, 'success', {
              category: 'rescue',
              actorName: player.name,
            })
            checkGameOutcome(state)
          }
        }
      }

      // Reveal unrevealed POI on entry
      const unrev = state.victims.find(
        (v) => v.status === 'unrevealed' && v.location === action.to,
      )
      if (unrev) {
        if (unrev.kind === 'falseAlarm') {
          unrev.status = 'falseAlarm'
          unrev.location = null
          pushEvent(state, `${player.name} found a false alarm at ${formatCellCoords(action.to)}.`, 'info', {
            category: 'rescue',
            actorName: player.name,
          })
        } else {
          unrev.status = 'revealed'
          pushEvent(state, `${player.name} found a victim at ${formatCellCoords(action.to)}!`, 'success', {
            category: 'rescue',
            actorName: player.name,
          })
        }
      }

      pushEvent(state, `${player.name} moved to ${formatCellCoords(action.to)}.`, 'info', {
        category: 'move',
        apCost: cost,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: state.outcome === 'won' ? 'win' : 'move' }
    }

    case 'EXTINGUISH': {
      if (player.location === -1) return fail('Deploy first.')
      if (role === 'engineer' && state.ruleset === 'experienced') {
        return fail('Structural Engineer may not extinguish Fire or Smoke.')
      }
      if (action.cell !== player.location && !canPassBetween(state, player.location, action.cell)) {
        return fail('Can only extinguish your space or an adjacent reachable space.')
      }
      const haz = state.hazards[action.cell]
      if (!haz) return fail('No smoke or fire there.')
      const costs = getExtinguishCosts(state, player)
      const cost =
        haz === 'smoke'
          ? costs.smoke
          : action.amount === 2
            ? costs.removeFire
            : costs.fireToSmoke
      if (getAvailableExtinguishAp(player) < cost) return fail(`Need ${cost} AP to extinguish.`)
      pushUndo(state, snapshotForUndo(currentState))
      spendExtinguishAp(player, cost)
      if (haz === 'smoke' || action.amount === 2) {
        delete state.hazards[action.cell]
      } else {
        state.hazards[action.cell] = 'smoke'
      }
      state.turnActionTaken = true
      pushEvent(state, `${player.name} extinguished hazard at ${formatCellCoords(action.cell)}.`, 'success', {
        category: 'hazard',
        apCost: cost,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'extinguish' }
    }

    case 'TOGGLE_DOOR': {
      const bnd = state.boundaries[action.key]
      if (!bnd || bnd.kind !== 'door' || bnd.status === 2) return fail('No intact door there.')
      if (player.location !== bnd.a && player.location !== bnd.b) {
        return fail('Stand next to the door to open or close it.')
      }
      if (getAvailableMoveAp(player) < AP_COSTS.door) return fail('Need 1 AP to toggle a door.')
      pushUndo(state, snapshotForUndo(currentState))
      spendMoveAp(player, AP_COSTS.door)
      bnd.status = bnd.status === 0 ? 1 : 0
      state.turnActionTaken = true
      pushEvent(state, `${player.name} ${bnd.status === 1 ? 'opened' : 'closed'} a door.`, 'info', {
        category: 'move',
        apCost: AP_COSTS.door,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'door' }
    }

    case 'CHOP_WALL': {
      const bnd = state.boundaries[action.key]
      if (!bnd || bnd.kind !== 'wall' || bnd.status >= 2) return fail('No intact or damaged wall there.')
      if (player.location !== bnd.a && player.location !== bnd.b) {
        return fail('Stand next to the wall to chop it.')
      }
      const cost =
        state.ruleset === 'experienced' && role === 'rescue'
          ? AP_COSTS.chopWallRescue
          : AP_COSTS.chopWall
      if (player.ap < cost) return fail(`Need ${cost} AP to chop a wall.`)
      pushUndo(state, snapshotForUndo(currentState))
      player.ap -= cost
      bnd.status = (bnd.status + 1) as BoundaryStatus
      state.turnActionTaken = true
      pushEvent(
        state,
        `${player.name} chopped a wall (${bnd.status === 2 ? 'destroyed' : 'damaged'}).`,
        'warning',
        { category: 'hazard', apCost: cost, actorName: player.name },
      )
      checkGameOutcome(state)
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: state.outcome === 'lost' ? 'lose' : 'chop' }
    }

    case 'REPAIR_WALL': {
      if (!canRepairWall(state, player, action.key)) return fail('Cannot repair that wall.')
      const bnd = state.boundaries[action.key]
      pushUndo(state, snapshotForUndo(currentState))
      player.ap -= AP_COSTS.repairWall
      bnd.status = (bnd.status - 1) as BoundaryStatus
      state.turnActionTaken = true
      pushEvent(state, `${player.name} reinforced a damaged wall.`, 'success', {
        category: 'team',
        apCost: AP_COSTS.repairWall,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'chop' }
    }

    case 'CLEAR_HOTSPOT': {
      if (!canClearHotSpot(state, player)) return fail('Cannot clear a hot spot here.')
      pushUndo(state, snapshotForUndo(currentState))
      player.ap -= AP_COSTS.clearHotSpot
      state.hotSpots = state.hotSpots.filter((c) => c !== player.location)
      state.clearedHotSpots += 1
      state.turnActionTaken = true
      pushEvent(state, `${player.name} cleared a Hot Spot at ${formatCellCoords(player.location)}.`, 'success', {
        category: 'hazard',
        apCost: AP_COSTS.clearHotSpot,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'extinguish' }
    }

    case 'PICKUP_VICTIM': {
      if (player.carriedVictimId !== null) return fail('Already carrying a victim.')
      if (player.carriedHazmat) return fail('Drop Hazmat before carrying a victim.')
      const v = state.victims.find(
        (x) => x.id === action.victimId && x.status === 'revealed' && x.location === player.location,
      )
      if (!v) return fail('No revealed victim on your space.')
      pushUndo(state, snapshotForUndo(currentState))
      v.carriedBy = player.id
      v.ledBy = null
      player.carriedVictimId = v.id
      state.turnActionTaken = true
      pushEvent(state, `${player.name} picked up a victim.`, 'success', {
        category: 'rescue',
        apCost: 0,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'DROP_VICTIM': {
      if (player.carriedVictimId === null) return fail('Not carrying a victim.')
      const v = state.victims.find((x) => x.id === player.carriedVictimId)
      pushUndo(state, snapshotForUndo(currentState))
      if (v) {
        v.carriedBy = null
        v.location = player.location
      }
      player.carriedVictimId = null
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'LEAD_VICTIM': {
      if (state.ruleset !== 'experienced') return fail('Leading victims is Experienced mode only.')
      if (player.ledVictimId) return fail('Already leading a victim.')
      const v = state.victims.find(
        (x) => x.id === action.victimId && x.status === 'revealed' && x.location === player.location,
      )
      if (!v) return fail('No revealed victim on your space.')
      pushUndo(state, snapshotForUndo(currentState))
      v.ledBy = player.id
      player.ledVictimId = v.id
      state.turnActionTaken = true
      pushEvent(state, `${player.name} began leading a victim.`, 'info', {
        category: 'rescue',
        apCost: 0,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'STOP_LEADING': {
      if (player.ledVictimId === null || player.ledVictimId === undefined) return fail('Not leading a victim.')
      const v = state.victims.find((x) => x.id === player.ledVictimId)
      pushUndo(state, snapshotForUndo(currentState))
      if (v) v.ledBy = null
      player.ledVictimId = null
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'TREAT_VICTIM': {
      if (role !== 'paramedic') return fail('Only the Paramedic can treat victims.')
      if (player.ap < AP_COSTS.treatVictim) return fail('Need 1 AP to treat a victim.')
      const v = state.victims.find(
        (x) => x.id === action.victimId && x.status === 'revealed' && x.location === player.location,
      )
      if (!v || v.treated) return fail('No untreated victim here.')
      pushUndo(state, snapshotForUndo(currentState))
      player.ap -= AP_COSTS.treatVictim
      v.treated = true
      state.turnActionTaken = true
      pushEvent(state, `${player.name} stabilized a victim (1 AP carry).`, 'success', {
        category: 'rescue',
        apCost: AP_COSTS.treatVictim,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'rescue' }
    }

    case 'TREAT_PLAYER': {
      const mate = state.players.find((p) => p.id === action.targetPlayerId)
      if (!mate || !mate.knockedDown) return fail('Target firefighter is not knocked down.')
      if (player.location !== mate.location) return fail('Stand on the same space to revive them.')
      pushUndo(state, snapshotForUndo(currentState))
      mate.knockedDown = false
      mate.knockedDownTreated = true
      state.turnActionTaken = true
      pushEvent(state, `${player.name} helped ${mate.name} recover.`, 'success', {
        category: 'team',
        apCost: 0,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'rescue' }
    }

    case 'PICKUP_HAZMAT': {
      if (player.carriedHazmat || player.carriedVictimId !== null) return fail('Hands are full.')
      const idx = state.hazmatCells.indexOf(player.location)
      if (idx === -1) return fail('No Hazmat barrel here.')
      pushUndo(state, snapshotForUndo(currentState))
      state.hazmatCells.splice(idx, 1)
      player.carriedHazmat = true
      state.turnActionTaken = true
      pushEvent(state, `${player.name} picked up a Hazmat barrel.`, 'warning', {
        category: 'hazard',
        apCost: 0,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'DROP_HAZMAT': {
      if (!player.carriedHazmat) return fail('Not carrying Hazmat.')
      pushUndo(state, snapshotForUndo(currentState))
      player.carriedHazmat = false
      if (isOutsideBuilding(player.location)) {
        state.hazmatsRetrieved += 1
        pushEvent(state, `${player.name} moved Hazmat safely outside!`, 'success', {
          category: 'hazard',
          actorName: player.name,
        })
      } else {
        state.hazmatCells.push(player.location)
      }
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'DISPOSE_HAZMAT': {
      if (role !== 'hazmat') return fail('Only Hazmat Tech can dispose on-site.')
      const idx = state.hazmatCells.indexOf(player.location)
      if (idx === -1) return fail('No Hazmat barrel here.')
      if (player.ap < AP_COSTS.disposeHazmat) return fail('Need 2 AP to dispose Hazmat.')
      pushUndo(state, snapshotForUndo(currentState))
      player.ap -= AP_COSTS.disposeHazmat
      state.hazmatCells.splice(idx, 1)
      state.hazmatsRetrieved += 1
      state.turnActionTaken = true
      pushEvent(state, `${player.name} neutralized a Hazmat barrel.`, 'success', {
        category: 'hazard',
        apCost: AP_COSTS.disposeHazmat,
        actorName: player.name,
      })
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'extinguish' }
    }

    case 'SCAN_POI': {
      if (role !== 'imaging') return fail('Only Imaging Tech can use Thermal Scan.')
      if (player.ap < AP_COSTS.scanPoi) return fail('Need 1 AP to scan a POI.')
      const v = state.victims.find((x) => x.status === 'unrevealed' && x.location === action.cell)
      if (!v) return fail('No unrevealed POI on that space.')
      pushUndo(state, snapshotForUndo(currentState))
      player.ap -= AP_COSTS.scanPoi
      state.turnActionTaken = true
      if (v.kind === 'falseAlarm') {
        v.status = 'falseAlarm'
        v.location = null
        pushEvent(state, `${player.name} scanned ${formatCellCoords(action.cell)}: false alarm.`, 'info', {
          category: 'rescue',
          apCost: AP_COSTS.scanPoi,
          actorName: player.name,
        })
      } else {
        v.status = 'revealed'
        pushEvent(state, `${player.name} scanned ${formatCellCoords(action.cell)}: victim located!`, 'success', {
          category: 'rescue',
          apCost: AP_COSTS.scanPoi,
          actorName: player.name,
        })
      }
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'pickup' }
    }

    case 'COMMAND_MOVE': {
      if (!canCommandTeammate(state, player, action.targetPlayerId)) {
        return fail('Cannot command that firefighter.')
      }
      const target = state.players.find((p) => p.id === action.targetPlayerId)!
      if (!canPassBetween(state, target.location, action.to)) return fail('Target path is blocked.')
      pushUndo(state, snapshotForUndo(currentState))
      spendCommandAp(player, 1)
      if (getPlayerRole(target) === 'cafs') state.commandApSpentOnCafs += 1
      target.location = action.to
      state.turnActionTaken = true
      pushEvent(
        state,
        `${player.name} commanded ${target.name} to ${formatCellCoords(action.to)}.`,
        'info',
        { category: 'move', apCost: 1, actorName: player.name },
      )
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'move' }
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
      pushUndo(state, snapshotForUndo(currentState))
      const oldCfg = getRoleConfig(role)
      const newCfg = getRoleConfig(action.role)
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
      const block = getDriveVehicleBlockReason(state, player, action.vehicle)
      if (block) return fail(block)
      const isEngine = action.vehicle === 'engine'
      const fromSpot = isEngine ? state.vehicles.engineSpot! : state.vehicles.ambulanceSpot!
      const dist = getVehicleTrackDistance(action.vehicle, fromSpot, action.spot, state.mapId)
      if (dist <= 0) return fail('Select a different parking bay.')
      const cost = getDriveApCost(dist)
      if (getAvailableMoveAp(player) < cost) return fail(`Need ${cost} AP to drive there.`)
      pushUndo(state, snapshotForUndo(currentState))
      spendMoveAp(player, cost)
      if (isEngine) {
        const prevCells = getEngineSpotConfig(fromSpot as FireEngineSpotId, state.mapId).cells
        const nextCells = getEngineSpotConfig(action.spot as FireEngineSpotId, state.mapId).cells
        state.vehicles.engineSpot = action.spot as FireEngineSpotId
        const idx = prevCells.indexOf(player.location)
        if (idx !== -1) player.location = nextCells[idx]
        pushEvent(
          state,
          `${player.name} drove the Fire Engine to ${getEngineSpotConfig(action.spot as FireEngineSpotId, state.mapId).label}.`,
          'info',
          { category: 'move', apCost: cost, actorName: player.name },
        )
      } else {
        state.vehicles.ambulanceSpot = action.spot as AmbulanceSpotId
        pushEvent(
          state,
          `${player.name} radioed the Ambulance to ${getAmbulanceSpotConfig(action.spot as AmbulanceSpotId, state.mapId).label}.`,
          'info',
          { category: 'move', apCost: cost, actorName: player.name },
        )
      }
      state.turnActionTaken = true
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'drive' }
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
      state.undoStack = []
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
      pushEvent(
        state,
        `${player.name} aimed the Deck Gun at Row ${mapped.targetRow}, Col ${mapped.targetCol}.`,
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
        return fail('Only the Driver who fired can reroll the Deck Gun dice.')
      }
      if ((action.die === 'red' || action.die === 'both') && shot.redRerolled) {
        return fail('Red die was already rerolled.')
      }
      if ((action.die === 'black' || action.die === 'both') && shot.blackRerolled) {
        return fail('Black die was already rerolled.')
      }
      if (action.die === 'red' || action.die === 'both') {
        shot.rawRedDie = 1 + Math.floor(rng() * 6)
        shot.redRerolled = true
      }
      if (action.die === 'black' || action.die === 'both') {
        shot.rawBlackDie = 1 + Math.floor(rng() * 8)
        shot.blackRerolled = true
      }
      const mapped = mapDiceToQuadrantTarget(shot.rawRedDie, shot.rawBlackDie, shot.quadrant)
      shot.redDie = mapped.targetRow
      shot.blackDie = mapped.targetCol
      shot.redFlipped = mapped.redFlipped
      shot.blackFlipped = mapped.blackFlipped
      shot.targetRow = mapped.targetRow
      shot.targetCol = mapped.targetCol
      shot.targetCell = mapped.targetCell
      shot.splashCells = getDeckGunSplashCells(state, mapped.targetCell)
      pushEvent(
        state,
        `${player.name} rerolled Deck Gun (${action.die}) → Row ${mapped.targetRow}, Col ${mapped.targetCol}.`,
        'info',
        { category: 'hazard', actorName: player.name },
      )
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'turn' }
    }

    case 'CONFIRM_DECK_GUN': {
      const shot = state.pendingDeckGun
      if (!shot) return fail('No active Deck Gun shot to confirm.')
      const targets = [shot.targetCell, ...shot.splashCells]
      let cleared = 0
      for (const c of targets) {
        if (state.hazards[c]) {
          delete state.hazards[c]
          cleared++
        }
      }
      state.pendingDeckGun = null
      pushEvent(
        state,
        `Deck Gun fired at Row ${shot.targetRow}, Col ${shot.targetCol} — cleared ${cleared} hazard${cleared === 1 ? '' : 's'}!`,
        cleared > 0 ? 'success' : 'info',
        { category: 'hazard', actorName: player.name },
      )
      state.revision += 1
      state.updatedAt = Date.now()
      return { state, error: null, soundCue: 'extinguish' }
    }

    case 'END_TURN': {
      if (state.pendingDeckGun) return fail('Confirm the active Deck Gun shot before ending turn.')
      state.undoStack = []
      advanceFirePhase(state, rng, player.name)
      if (state.phase === 'playing') {
        state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length
        state.turnNumber += 1
        const nextPlayer = state.players[state.currentPlayerIndex]
        const nextRole = getPlayerRole(nextPlayer)
        const cfg = getRoleConfig(nextRole)
        const base = state.ruleset === 'experienced' ? cfg.baseAp : STARTING_AP
        const maxSave = nextRole === 'generalist' && state.ruleset === 'experienced' ? MAX_SAVED_AP + 1 : MAX_SAVED_AP
        nextPlayer.ap = Math.min(base + maxSave, Math.min(nextPlayer.ap, maxSave) + base)
        nextPlayer.bonusMoveAp = state.ruleset === 'experienced' ? cfg.bonusMoveAp : 0
        nextPlayer.bonusExtinguishAp = state.ruleset === 'experienced' ? cfg.bonusExtinguishAp : 0
        nextPlayer.bonusCommandAp = state.ruleset === 'experienced' ? cfg.bonusCommandAp : 0
        state.turnActionTaken = false
        state.commandApSpentOnCafs = 0
        state.startedOnEngineBay =
          state.ruleset === 'experienced' && nextPlayer.location !== -1 && isInEngineBay(state, nextPlayer.location)
      }
      state.revision += 1
      state.updatedAt = Date.now()
      return {
        state,
        error: null,
        soundCue: state.outcome === 'won' ? 'win' : state.outcome === 'lost' ? 'lose' : 'turn',
      }
    }

    default:
      return fail('Unsupported action.')
  }
}

export function analyzeHazardRisk(state: RoomState): HazardAnalysis {
  const interior = getInteriorCells(state.mapId)
  const totalTargets = Math.max(1, interior.length)
  let activeFire = 0
  let activeSmoke = 0
  for (const h of Object.values(state.hazards)) {
    if (h === 'fire') activeFire++
    else if (h === 'smoke') activeSmoke++
  }
  const used = activeFire + activeSmoke
  const remainingThreatTokens = Math.max(0, TOTAL_THREAT_TOKENS - used)
  const supplyOverflow = Math.max(0, used - TOTAL_THREAT_TOKENS)

  const highRiskCells: HighRiskCellEntry[] = []
  let directExplosionCount = 0
  let hazmatChainCount = 0
  let ignitionCount = 0
  let flashoverTriggerCount = 0
  let newSmokeCount = 0
  let hotSpotCount = 0
  let maxBlastWallDamage = 0
  const exposedFfSet = new Set<string>()
  const exposedVictimSet = new Set<number>()

  for (const c of interior) {
    const h = state.hazards[c]
    const hasHotSpot = state.hotSpots.includes(c)
    if (hasHotSpot) hotSpotCount++

    if (h === 'fire') {
      directExplosionCount++
      let dmg = 0
      let doors = 0
      for (const n of getNeighbors(c)) {
        const b = state.boundaries[boundaryKey(c, n)]
        if (b && b.kind === 'wall' && b.status < 2) dmg++
        if (b && b.kind === 'door' && b.status < 2) doors++
      }
      const exposesVictim = state.victims.some(
        (v) => (v.status === 'unrevealed' || v.status === 'revealed') && v.location === c,
      )
      if (exposesVictim) exposedVictimSet.add(c)
      const ff = state.players.filter((p) => p.location === c)
      ff.forEach((p) => exposedFfSet.add(p.name))
      if (dmg > maxBlastWallDamage) maxBlastWallDamage = dmg
      const { row, col } = cellCoords(c)
      highRiskCells.push({
        cell: c,
        row,
        col,
        kind: 'direct',
        hasHotSpot,
        blastWallDamage: dmg,
        doorsBlown: doors,
        exposesVictim,
        exposesFirefighter: ff.length > 0,
      })
    } else if (h === 'smoke') {
      ignitionCount++
      if (getNeighbors(c).some((n) => state.hazards[n] === 'smoke' && canPassBetween(state, c, n))) {
        flashoverTriggerCount++
      }
    } else {
      newSmokeCount++
    }

    if (state.ruleset === 'experienced' && state.hazmatCells.includes(c) && h === 'smoke') {
      hazmatChainCount++
    }
  }

  highRiskCells.sort((a, b) => b.blastWallDamage - a.blastWallDamage)
  const explosionCount = directExplosionCount + hazmatChainCount
  const explosionPct = Math.round((explosionCount / totalTargets) * 100)
  const ignitionPct = Math.round((ignitionCount / totalTargets) * 100)
  const newSmokePct = Math.round((newSmokeCount / totalTargets) * 100)
  const flareUpPct = Math.round((hotSpotCount / totalTargets) * 100)
  const remainingWallDamage = Math.max(0, MAX_WALL_DAMAGE - countWallDamage(state))
  const hazmatAtRiskCount = state.hazmatCells.filter((c) => Boolean(state.hazards[c])).length

  let riskLevel: HazardRiskLevel = 'low'
  if (remainingWallDamage <= 6 || explosionPct >= 35) riskLevel = 'critical'
  else if (remainingWallDamage <= 12 || explosionPct >= 20) riskLevel = 'high'
  else if (explosionPct >= 10 || ignitionPct >= 20) riskLevel = 'moderate'

  return {
    totalThreatTokens: TOTAL_THREAT_TOKENS,
    activeFire,
    activeSmoke,
    remainingThreatTokens,
    supplyLow: remainingThreatTokens > 0 && remainingThreatTokens <= 6,
    supplyDepleted: remainingThreatTokens === 0,
    supplyOverflow,
    totalTargets,
    explosionCount,
    directExplosionCount,
    hazmatChainCount,
    explosionPct,
    ignitionCount,
    flashoverTriggerCount,
    ignitionPct,
    newSmokeCount,
    newSmokePct,
    hotSpotCount,
    hotSpotReserve: state.hotSpotReserve,
    flareUpPct,
    hazmatCount: state.hazmatCells.length,
    hazmatAtRiskCount,
    remainingWallDamage,
    maxBlastWallDamage,
    exposedVictimCount: exposedVictimSet.size,
    exposedFirefighters: Array.from(exposedFfSet),
    riskLevel,
    highRiskCells,
  }
}
