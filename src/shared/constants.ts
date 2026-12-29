import type {
  AmbulanceSpotId,
  Difficulty,
  FireEngineSpotId,
  MapId,
  QuadrantId,
  Ruleset,
  ScenarioId,
  SpecialistRoleId,
  VehicleState,
  VictimKind,
} from './types'

export const BOARD_ROWS = 8
export const BOARD_COLS = 10
export const BOARD_SIZE = BOARD_ROWS * BOARD_COLS

/** 2nd Story two-floor board geometry: two 6x8 grids (Ground: 0..47, 2nd Floor: 48..95). */
export const TWO_STORY_ROWS = 6
export const TWO_STORY_COLS = 8
export const TWO_STORY_FLOOR_SIZE = TWO_STORY_ROWS * TWO_STORY_COLS
export const TWO_STORY_SIZE = TWO_STORY_FLOOR_SIZE * 2
export const MAX_PORTABLE_LADDERS = 4

export function isTwoStoryMap(mapId: MapId | undefined): boolean {
  return mapId === 'villa' || mapId === 'hotel'
}

export function getBoardDims(mapId: MapId | undefined): {
  rows: number
  cols: number
  floors: 1 | 2
  floorSize: number
  size: number
} {
  if (isTwoStoryMap(mapId)) {
    return {
      rows: TWO_STORY_ROWS,
      cols: TWO_STORY_COLS,
      floors: 2,
      floorSize: TWO_STORY_FLOOR_SIZE,
      size: TWO_STORY_SIZE,
    }
  }
  return {
    rows: BOARD_ROWS,
    cols: BOARD_COLS,
    floors: 1,
    floorSize: BOARD_SIZE,
    size: BOARD_SIZE,
  }
}

export function getCellFloor(mapId: MapId | undefined, cell: number): 0 | 1 {
  if (!isTwoStoryMap(mapId)) return 0
  return cell >= TWO_STORY_FLOOR_SIZE ? 1 : 0
}

export function toFloorRowCol(
  mapId: MapId | undefined,
  cell: number,
): { floor: 0 | 1; row: number; col: number } {
  if (isTwoStoryMap(mapId)) {
    const floor: 0 | 1 = cell >= TWO_STORY_FLOOR_SIZE ? 1 : 0
    const local = cell - floor * TWO_STORY_FLOOR_SIZE
    return {
      floor,
      row: Math.floor(local / TWO_STORY_COLS),
      col: local % TWO_STORY_COLS,
    }
  }
  return {
    floor: 0,
    row: Math.floor(cell / BOARD_COLS),
    col: cell % BOARD_COLS,
  }
}

export function fromFloorRowCol(
  mapId: MapId | undefined,
  floor: 0 | 1,
  row: number,
  col: number,
): number | null {
  if (isTwoStoryMap(mapId)) {
    if (floor !== 0 && floor !== 1) return null
    if (row < 0 || row >= TWO_STORY_ROWS || col < 0 || col >= TWO_STORY_COLS) return null
    return floor * TWO_STORY_FLOOR_SIZE + row * TWO_STORY_COLS + col
  }
  if (floor !== 0 || row < 0 || row >= BOARD_ROWS || col < 0 || col >= BOARD_COLS) return null
  return row * BOARD_COLS + col
}

export function getTwoStoryStaircasePairs(mapId: MapId | undefined): readonly (readonly [number, number])[] {
  if (mapId === 'villa') return [[18, 65]] // A1 (row 2, col 2) <-> A2 (row 6, col 1)
  if (mapId === 'hotel') return [[37, 84]] // B1 (row 4, col 5) <-> B2 (row 8, col 4)
  return []
}

export function getStaircasePair(mapId: MapId | undefined, cell: number): number | null {
  for (const [a, b] of getTwoStoryStaircasePairs(mapId)) {
    if (cell === a) return b
    if (cell === b) return a
  }
  return null
}

export function isStaircaseCell(mapId: MapId | undefined, cell: number): boolean {
  return getStaircasePair(mapId, cell) !== null
}

export function getStaircaseLabel(mapId: MapId | undefined, cell: number): string | null {
  const pair = getStaircasePair(mapId, cell)
  if (pair === null) return null
  const dest = toFloorRowCol(mapId, pair)
  const dieRow = dest.floor === 1 ? dest.row + 4 : dest.row
  return `${dest.floor === 1 ? '↑' : '↓'} ${dieRow},${dest.col}`
}

export const MIN_MULTIPLAYER_PLAYERS = 2
export const MAX_PLAYERS = 6
export const STARTING_AP = 4
export const MAX_SAVED_AP = 4
export const MAX_AP = 8
export const MAX_CAFS_COMMAND_AP = 1
export const WIN_RESCUED = 7
export const LOSE_LOST = 4
export const LOSE_DAMAGE = 24
export const TOTAL_THREAT_MARKERS = 33
export const TARGET_ACTIVE_POIS = 3
export const MAX_EVENT_LOG = 250
export const MAX_CHAT_MESSAGES = 80

export const AP_COSTS = {
  moveToEmptyCell: 1,
  moveToFireCell: 2,
  moveWithVictim: 2,
  moveWithTreatedVictim: 1,
  moveWithHazmat: 2,
  toggleDoor: 1,
  damageWall: 2,
  removeSmoke: 1,
  fireToSmoke: 1,
  removeFire: 2,
  treatVictim: 1,
  thermalScan: 1,
  defuseHazmat: 2,
  swapRole: 2,
  driveVehicle: 2,
  driveVehicleOpposite: 4,
  fireDeckGun: 4,
  fireDeckGunDriver: 2,
  clearHotSpot: 1,
  repairWall: 2,
  elevatorDoor: 2,
  lobbyTransit: 2,
  ladderMove: 2,
  ladderMoveCarrying: 4,
  erectLadder: 2,
  climbLadder: 1,
  climbLadderCarrying: 2,
  collapseLadder: 1,
  windowToggle: 1,
  treatPlayer: 1,
} as const

export const HIGHRISE_ELEVATOR_CELLS = [25, 35] as const
export const BROWNSTONE_RESTRICTED_CELLS = [
  1, 2, 3, 4, 5, 6, 7, 8,
  71, 72, 73, 74, 75, 76, 77, 78,
] as const
export const WIN_HAZMATS_ARSONIST = 3

export const AMBULANCE_CELLS = [6, 30, 49, 73] as const

export interface AmbulanceSpotConfig {
  id: AmbulanceSpotId
  edge: 'TOP' | 'RIGHT' | 'BOTTOM' | 'LEFT'
  label: string
  shortLabel: string
  cells: readonly number[]
  orientation: 'horizontal' | 'vertical'
  rotationDeg: number
}

export interface FireEngineSpotConfig {
  id: FireEngineSpotId
  edge: 'TOP' | 'RIGHT' | 'BOTTOM' | 'LEFT'
  quadrant: QuadrantId
  label: string
  shortLabel: string
  quadrantLabel: string
  cells: readonly [number, number]
  orientation: 'horizontal' | 'vertical'
  rotationDeg: number
}

/** Exact 4-stop circular track matching the Ranch House & Beach House board photo (0 <-> 1 <-> 2 <-> 3 <-> 0). */
export const AMBULANCE_SPOTS: readonly AmbulanceSpotConfig[] = [
  { id: 'amb_top', edge: 'TOP', label: 'Top', shortLabel: 'Top', cells: [5, 6], orientation: 'horizontal', rotationDeg: 0 },
  { id: 'amb_right', edge: 'RIGHT', label: 'Right', shortLabel: 'Right', cells: [39, 49], orientation: 'vertical', rotationDeg: 90 },
  { id: 'amb_bottom', edge: 'BOTTOM', label: 'Bottom', shortLabel: 'Bottom', cells: [73, 74], orientation: 'horizontal', rotationDeg: 180 },
  { id: 'amb_left', edge: 'LEFT', label: 'Left', shortLabel: 'Left', cells: [30, 40], orientation: 'vertical', rotationDeg: 270 },
] as const

export const FIRE_ENGINE_SPOTS: readonly FireEngineSpotConfig[] = [
  { id: 'eng_tl', edge: 'LEFT', quadrant: 0, label: 'Left Upper', shortLabel: 'Left Upper', quadrantLabel: 'Q0 · Top-Left', cells: [10, 20], orientation: 'vertical', rotationDeg: 270 },
  { id: 'eng_tr', edge: 'TOP', quadrant: 1, label: 'Top Right', shortLabel: 'Top Right', quadrantLabel: 'Q1 · Top-Right', cells: [7, 8], orientation: 'horizontal', rotationDeg: 0 },
  { id: 'eng_br', edge: 'RIGHT', quadrant: 2, label: 'Right Lower', shortLabel: 'Right Lower', quadrantLabel: 'Q2 · Bottom-Right', cells: [59, 69], orientation: 'vertical', rotationDeg: 90 },
  { id: 'eng_bl', edge: 'BOTTOM', quadrant: 3, label: 'Bottom Left', shortLabel: 'Bottom Left', quadrantLabel: 'Q3 · Bottom-Left', cells: [71, 72], orientation: 'horizontal', rotationDeg: 180 },
] as const

export const ALLOWED_ENGINE_SPOTS = new Set<string>(FIRE_ENGINE_SPOTS.map((s) => s.id))
export const ALLOWED_AMBULANCE_SPOTS = new Set<string>(AMBULANCE_SPOTS.map((s) => s.id))

export const UNPLACED_VEHICLES: VehicleState = {
  engineSpot: null,
  ambulanceSpot: null,
}

export const DEFAULT_VEHICLES: VehicleState = {
  engineSpot: 'eng_br',
  ambulanceSpot: 'amb_top',
}

export interface QuadrantBounds {
  id: QuadrantId
  label: string
  minRow: number
  maxRow: number
  minCol: number
  maxCol: number
}

export const QUADRANT_BOUNDS: Record<QuadrantId, QuadrantBounds> = {
  0: { id: 0, label: 'Top-Left (Rows 1–3, Cols 1–4)', minRow: 1, maxRow: 3, minCol: 1, maxCol: 4 },
  1: { id: 1, label: 'Top-Right (Rows 1–3, Cols 5–8)', minRow: 1, maxRow: 3, minCol: 5, maxCol: 8 },
  2: { id: 2, label: 'Bottom-Right (Rows 4–6, Cols 5–8)', minRow: 4, maxRow: 6, minCol: 5, maxCol: 8 },
  3: { id: 3, label: 'Bottom-Left (Rows 4–6, Cols 1–4)', minRow: 4, maxRow: 6, minCol: 1, maxCol: 4 },
}

export const BROWNSTONE_AMBULANCE_SPOTS: readonly AmbulanceSpotConfig[] = [
  { id: 'amb_top', edge: 'LEFT', label: 'West Upper', shortLabel: 'West N', cells: [20, 30], orientation: 'vertical', rotationDeg: 270 },
  { id: 'amb_right', edge: 'RIGHT', label: 'East Upper', shortLabel: 'East N', cells: [29, 39], orientation: 'vertical', rotationDeg: 90 },
  { id: 'amb_bottom', edge: 'RIGHT', label: 'East Lower', shortLabel: 'East S', cells: [49, 59], orientation: 'vertical', rotationDeg: 90 },
  { id: 'amb_left', edge: 'LEFT', label: 'West Lower', shortLabel: 'West S', cells: [40, 50], orientation: 'vertical', rotationDeg: 270 },
] as const

export const BROWNSTONE_ENGINE_SPOTS: readonly FireEngineSpotConfig[] = [
  { id: 'eng_tl', edge: 'LEFT', quadrant: 0, label: 'West North', shortLabel: 'West N', quadrantLabel: 'Q0 · Top-Left', cells: [0, 10], orientation: 'vertical', rotationDeg: 270 },
  { id: 'eng_tr', edge: 'RIGHT', quadrant: 1, label: 'East North', shortLabel: 'East N', quadrantLabel: 'Q1 · Top-Right', cells: [9, 19], orientation: 'vertical', rotationDeg: 90 },
  { id: 'eng_br', edge: 'RIGHT', quadrant: 2, label: 'East South', shortLabel: 'East S', quadrantLabel: 'Q2 · Bottom-Right', cells: [69, 79], orientation: 'vertical', rotationDeg: 90 },
  { id: 'eng_bl', edge: 'LEFT', quadrant: 3, label: 'West South', shortLabel: 'West S', quadrantLabel: 'Q3 · Bottom-Left', cells: [60, 70], orientation: 'vertical', rotationDeg: 270 },
] as const

export const HIGHRISE_ENGINE_SPOTS: readonly FireEngineSpotConfig[] = [
  { id: 'eng_tl', edge: 'TOP', quadrant: 0, label: 'North Side', shortLabel: 'North', quadrantLabel: 'Q0 · Top-Left', cells: [3, 4], orientation: 'horizontal', rotationDeg: 0 },
  { id: 'eng_tr', edge: 'RIGHT', quadrant: 1, label: 'East Side', shortLabel: 'East', quadrantLabel: 'Q1 · Top-Right', cells: [29, 39], orientation: 'vertical', rotationDeg: 90 },
  { id: 'eng_br', edge: 'BOTTOM', quadrant: 2, label: 'South Side', shortLabel: 'South', quadrantLabel: 'Q2 · Bottom-Right', cells: [75, 76], orientation: 'horizontal', rotationDeg: 180 },
  { id: 'eng_bl', edge: 'LEFT', quadrant: 3, label: 'West Side', shortLabel: 'West', quadrantLabel: 'Q3 · Bottom-Left', cells: [40, 50], orientation: 'vertical', rotationDeg: 270 },
] as const

export const TWO_STORY_ENGINE_SPOTS: readonly FireEngineSpotConfig[] = [
  { id: 'eng_tl', edge: 'LEFT', quadrant: 0, label: 'West Side (Cols 1–3)', shortLabel: 'West', quadrantLabel: 'Left Half · Cols 1–3 (Both Floors)', cells: [8, 16], orientation: 'vertical', rotationDeg: 270 },
  { id: 'eng_tr', edge: 'TOP', quadrant: 1, label: 'North Side (Cols 4–6)', shortLabel: 'North', quadrantLabel: 'Right Half · Cols 4–6 (Both Floors)', cells: [4, 5], orientation: 'horizontal', rotationDeg: 0 },
] as const

export const TWO_STORY_AMBULANCE_SPOTS: readonly AmbulanceSpotConfig[] = [
  { id: 'amb_top', edge: 'TOP', label: 'North Left', shortLabel: 'North L', cells: [2, 3], orientation: 'horizontal', rotationDeg: 0 },
  { id: 'amb_right', edge: 'TOP', label: 'North Right', shortLabel: 'North R', cells: [6, 7], orientation: 'horizontal', rotationDeg: 0 },
  { id: 'amb_left', edge: 'LEFT', label: 'West Lower', shortLabel: 'West', cells: [24, 32], orientation: 'vertical', rotationDeg: 270 },
] as const

export function getEngineSpotsForMap(mapId: MapId = 'classic'): readonly FireEngineSpotConfig[] {
  if (isTwoStoryMap(mapId)) return TWO_STORY_ENGINE_SPOTS
  if (mapId === 'brownstone') return BROWNSTONE_ENGINE_SPOTS
  if (mapId === 'highrise') return HIGHRISE_ENGINE_SPOTS
  return FIRE_ENGINE_SPOTS
}

export function getAmbulanceSpotsForMap(mapId: MapId = 'classic'): readonly AmbulanceSpotConfig[] {
  if (isTwoStoryMap(mapId)) return TWO_STORY_AMBULANCE_SPOTS
  if (mapId === 'brownstone') return BROWNSTONE_AMBULANCE_SPOTS
  if (mapId === 'highrise') return []
  return AMBULANCE_SPOTS
}

export function getEngineSpotConfig(spotId: FireEngineSpotId, mapId: MapId = 'classic'): FireEngineSpotConfig {
  const list = getEngineSpotsForMap(mapId)
  return list.find((s) => s.id === spotId) ?? list[0]
}

export function getAmbulanceSpotConfig(spotId: AmbulanceSpotId, mapId: MapId = 'classic'): AmbulanceSpotConfig {
  const list = getAmbulanceSpotsForMap(mapId)
  return list.find((s) => s.id === spotId) ?? list[0] ?? AMBULANCE_SPOTS[0]
}

export function getVehicleTrackDistance(
  vehicle: 'engine' | 'ambulance',
  fromSpot: FireEngineSpotId | AmbulanceSpotId,
  toSpot: FireEngineSpotId | AmbulanceSpotId,
  mapId: MapId = 'classic',
): number {
  if (isTwoStoryMap(mapId)) {
    const list: readonly { id: string }[] =
      vehicle === 'engine' ? TWO_STORY_ENGINE_SPOTS : TWO_STORY_AMBULANCE_SPOTS
    const fromIdx = list.findIndex((s) => s.id === fromSpot)
    const toIdx = list.findIndex((s) => s.id === toSpot)
    if (fromIdx === -1 || toIdx === -1) return -1
    return fromIdx === toIdx ? 0 : 1 // 2nd Story PDF p.4: Drive anywhere for 2 AP
  }
  if (mapId === 'brownstone') {
    const list: readonly { id: string; edge: string }[] =
      vehicle === 'engine' ? BROWNSTONE_ENGINE_SPOTS : BROWNSTONE_AMBULANCE_SPOTS
    const fromCfg = list.find((s) => s.id === fromSpot)
    const toCfg = list.find((s) => s.id === toSpot)
    if (!fromCfg || !toCfg) return -1
    if (fromCfg.id === toCfg.id) return 0
    return fromCfg.edge === toCfg.edge ? 1 : 2
  }
  const list: readonly { id: string }[] =
    vehicle === 'engine' ? getEngineSpotsForMap(mapId) : getAmbulanceSpotsForMap(mapId)
  const fromIdx = list.findIndex((s) => s.id === fromSpot)
  const toIdx = list.findIndex((s) => s.id === toSpot)
  if (fromIdx === -1 || toIdx === -1) return -1
  const diff = (toIdx - fromIdx + list.length) % list.length
  return Math.min(diff, list.length - diff)
}

export function getDriveApCost(distance: number): number {
  if (distance === 1) return AP_COSTS.driveVehicle
  if (distance === 2) return AP_COSTS.driveVehicleOpposite
  return 0
}

export function isRowInQuadrant(row: number, quadrant: QuadrantId): boolean {
  const b = QUADRANT_BOUNDS[quadrant]
  return row >= b.minRow && row <= b.maxRow
}

export function isColInQuadrant(col: number, quadrant: QuadrantId): boolean {
  const b = QUADRANT_BOUNDS[quadrant]
  return col >= b.minCol && col <= b.maxCol
}

export function isCellInQuadrant(cell: number, quadrant: QuadrantId, mapId: MapId = 'classic'): boolean {
  if (isTwoStoryMap(mapId)) {
    if (cell < 0 || cell >= TWO_STORY_SIZE) return false
    const { row, col } = toFloorRowCol(mapId, cell)
    if (row < 1 || row > 4 || col < 1 || col > 6) return false
    return quadrant === 0 ? col <= 3 : col >= 4
  }
  if (cell < 0 || cell >= BOARD_SIZE) return false
  const row = Math.floor(cell / BOARD_COLS)
  const col = cell % BOARD_COLS
  return isRowInQuadrant(row, quadrant) && isColInQuadrant(col, quadrant)
}

export function mapDiceToQuadrantTarget(
  rawRedDie: number,
  rawBlackDie: number,
  quadrant: QuadrantId,
  mapId: MapId = 'classic',
): { targetRow: number; targetCol: number; targetCell: number; redFlipped: boolean; blackFlipped: boolean } {
  if (isTwoStoryMap(mapId)) {
    // PDF p.4: flip red 6-sided die (col 1..6) if needed; never flip black 8-sided die (row 1..8 across both floors)
    const inHalf = quadrant === 0 ? rawRedDie <= 3 : rawRedDie >= 4
    const redFlipped = !inHalf
    const targetCol = redFlipped ? 7 - rawRedDie : rawRedDie
    const targetRow = rawBlackDie // 1..4 on Ground Floor, 5..8 on 2nd Floor
    const floor: 0 | 1 = targetRow <= 4 ? 0 : 1
    const localRow = floor === 0 ? targetRow : targetRow - 4
    const targetCell = floor * TWO_STORY_FLOOR_SIZE + localRow * TWO_STORY_COLS + targetCol
    return { targetRow, targetCol, targetCell, redFlipped, blackFlipped: false }
  }
  const redFlipped = !isRowInQuadrant(rawRedDie, quadrant)
  const blackFlipped = !isColInQuadrant(rawBlackDie, quadrant)
  const targetRow = redFlipped ? 7 - rawRedDie : rawRedDie
  const targetCol = blackFlipped ? 9 - rawBlackDie : rawBlackDie
  return {
    targetRow,
    targetCol,
    targetCell: targetRow * BOARD_COLS + targetCol,
    redFlipped,
    blackFlipped,
  }
}

export const DEFAULT_RULESET: Ruleset = 'family'
export const DEFAULT_DIFFICULTY: Difficulty = 'veteran'
export const ALLOWED_RULESETS = new Set<string>(['family', 'experienced'])
export const ALLOWED_DIFFICULTIES = new Set<string>(['recruit', 'veteran', 'heroic'])

export interface DifficultyConfig {
  id: Difficulty
  label: string
  startExplosions: number
  extraHotSpots: number
  hotSpotReserve: number
  initialHotSpots: number
  hotSpotCap: number
  hazmatCount: number
  summary: string
}

export const DIFFICULTY_OPTIONS: readonly DifficultyConfig[] = [
  {
    id: 'recruit',
    label: 'Recruit',
    startExplosions: 3,
    extraHotSpots: 0,
    hotSpotReserve: 6,
    initialHotSpots: 3,
    hotSpotCap: 6,
    hazmatCount: 3,
    summary: '3 starting blasts · 6 hot spot reserve · 3 hazmat',
  },
  {
    id: 'veteran',
    label: 'Veteran',
    startExplosions: 3,
    extraHotSpots: 3,
    hotSpotReserve: 6,
    initialHotSpots: 6,
    hotSpotCap: 6,
    hazmatCount: 4,
    summary: '3 starting blasts · +3 hot spots (6 reserve) · 4 hazmat',
  },
  {
    id: 'heroic',
    label: 'Heroic',
    startExplosions: 4,
    extraHotSpots: 3,
    hotSpotReserve: 12,
    initialHotSpots: 7,
    hotSpotCap: 12,
    hazmatCount: 5,
    summary: '4 starting blasts · +3 hot spots (12 reserve) · 5 hazmat',
  },
] as const

export function getDifficultyConfig(difficulty: Difficulty): DifficultyConfig {
  return DIFFICULTY_OPTIONS.find((d) => d.id === difficulty) ?? DIFFICULTY_OPTIONS[1]
}

export interface SpecialistConfig {
  id: SpecialistRoleId
  label: string
  shortLabel: string
  cardImage: string
  tokenImage: string
  baseAp: number
  bonusMoveAp: number
  bonusExtinguishAp: number
  bonusCommandAp: number
  chopCost: number
  extinguishMultiplier: number
  summary: string
}

export const SPECIALIST_ROLES: Record<SpecialistRoleId, SpecialistConfig> = {
  generalist: {
    id: 'generalist',
    label: 'Generalist',
    shortLabel: 'Generalist',
    cardImage: '/images/roles/generalist.jpg',
    tokenImage: '/images/tokens/generalist.jpg',
    baseAp: 5,
    bonusMoveAp: 0,
    bonusExtinguishAp: 0,
    bonusCommandAp: 0,
    chopCost: 2,
    extinguishMultiplier: 1,
    summary: '5 AP each turn with no penalties.',
  },
  cafs: {
    id: 'cafs',
    label: 'CAFS Firefighter',
    shortLabel: 'CAFS',
    cardImage: '/images/roles/cafs.jpg',
    tokenImage: '/images/tokens/cafs.jpg',
    baseAp: 3,
    bonusMoveAp: 0,
    bonusExtinguishAp: 3,
    bonusCommandAp: 0,
    chopCost: 2,
    extinguishMultiplier: 1,
    summary: '3 AP + 3 Extinguish AP for smoke & fire.',
  },
  rescue: {
    id: 'rescue',
    label: 'Rescue Specialist',
    shortLabel: 'Rescue',
    cardImage: '/images/roles/rescue.jpg',
    tokenImage: '/images/tokens/rescue.jpg',
    baseAp: 4,
    bonusMoveAp: 3,
    bonusExtinguishAp: 0,
    bonusCommandAp: 0,
    chopCost: 1,
    extinguishMultiplier: 2,
    summary: '4 AP + 3 Move AP · 1 AP chop · 2× extinguish.',
  },
  imaging: {
    id: 'imaging',
    label: 'Imaging Technician',
    shortLabel: 'Imaging',
    cardImage: '/images/roles/imaging.jpg',
    tokenImage: '/images/tokens/imaging.jpg',
    baseAp: 4,
    bonusMoveAp: 0,
    bonusExtinguishAp: 0,
    bonusCommandAp: 0,
    chopCost: 2,
    extinguishMultiplier: 1,
    summary: '4 AP · 1 AP Thermal Scan reveals any POI.',
  },
  hazmat: {
    id: 'hazmat',
    label: 'Hazmat Technician',
    shortLabel: 'Hazmat',
    cardImage: '/images/roles/hazmat.jpg',
    tokenImage: '/images/tokens/hazmat.jpg',
    baseAp: 4,
    bonusMoveAp: 0,
    bonusExtinguishAp: 0,
    bonusCommandAp: 0,
    chopCost: 2,
    extinguishMultiplier: 1,
    summary: '4 AP · 2 AP safely disposes a Hazmat barrel.',
  },
  paramedic: {
    id: 'paramedic',
    label: 'Paramedic',
    shortLabel: 'Paramedic',
    cardImage: '/images/roles/paramedic.jpg',
    tokenImage: '/images/tokens/paramedic.jpg',
    baseAp: 4,
    bonusMoveAp: 0,
    bonusExtinguishAp: 0,
    bonusCommandAp: 0,
    chopCost: 2,
    extinguishMultiplier: 2,
    summary: '4 AP · 1 AP Treat Victim (1 AP carry) · 2× douse.',
  },
  driver: {
    id: 'driver',
    label: 'Driver / Operator',
    shortLabel: 'Driver',
    cardImage: '/images/roles/driver.jpg',
    tokenImage: '/images/tokens/driver.jpg',
    baseAp: 4,
    bonusMoveAp: 0,
    bonusExtinguishAp: 0,
    bonusCommandAp: 0,
    chopCost: 2,
    extinguishMultiplier: 1,
    summary: '4 AP · Deck Gun: 2 AP + reroll either or both dice once.',
  },
  captain: {
    id: 'captain',
    label: 'Fire Captain',
    shortLabel: 'Captain',
    cardImage: '/images/roles/captain.jpg',
    tokenImage: '/images/tokens/captain.jpg',
    baseAp: 4,
    bonusMoveAp: 0,
    bonusExtinguishAp: 0,
    bonusCommandAp: 2,
    chopCost: 2,
    extinguishMultiplier: 1,
    summary: '4 AP + 2 Command AP to move/door teammates.',
  },
  engineer: {
    id: 'engineer',
    label: 'Structural Engineer',
    shortLabel: 'Engineer',
    cardImage: '/images/roles/engineer.jpg',
    tokenImage: '/images/tokens/engineer.jpg',
    baseAp: 4,
    bonusMoveAp: 0,
    bonusExtinguishAp: 0,
    bonusCommandAp: 0,
    chopCost: 2,
    extinguishMultiplier: 1,
    summary: '4 AP · 1 AP Clear Hot Spot · 2 AP Repair Wall · Cannot extinguish.',
  },
}

export const ALLOWED_ROLES = new Set<string>(Object.keys(SPECIALIST_ROLES))

export function getRoleConfig(role: SpecialistRoleId | undefined): SpecialistConfig {
  if (role && role in SPECIALIST_ROLES) return SPECIALIST_ROLES[role]
  return SPECIALIST_ROLES.generalist
}

/** Official Family Game starting fire coordinates (PDF p.2 Step 3: 10 Fire markers). */
export const INITIAL_FIRE_CELLS = [22, 23, 32, 33, 34, 35, 44, 56, 57, 66] as const

/** Official Family Game starting POI coordinates (PDF p.2 Step 4: (2,4), (5,1), (5,8)). */
export const INITIAL_POI_CELLS = [24, 51, 58] as const

/** Official Experienced Game Step 4 first explosion mapping for black d8 rolls 1–8. */
export const FIRST_EXPLOSION_CELLS = [33, 34, 35, 36, 46, 45, 44, 43] as const

/** Official Experienced Game 48-cell POI Replenishment arrow redirect map (PDF p.10). */
export const POI_REDIRECT_MAP: Readonly<Record<number, number>> = {
  // Row 1 (outer red ring)
  11: 22, 12: 22, 13: 23, 14: 24, 15: 25, 16: 26, 17: 27, 18: 27,
  // Row 2
  21: 22, 22: 33, 23: 22, 24: 34, 25: 35, 26: 27, 27: 36, 28: 27,
  // Row 3
  31: 32, 32: 22, 33: 43, 34: 33, 35: 34, 36: 35, 37: 27, 38: 37,
  // Row 4
  41: 42, 42: 52, 43: 44, 44: 45, 45: 46, 46: 36, 47: 57, 48: 47,
  // Row 5
  51: 52, 52: 43, 53: 52, 54: 44, 55: 45, 56: 57, 57: 46, 58: 57,
  // Row 6 (outer red ring)
  61: 52, 62: 52, 63: 53, 64: 54, 65: 55, 66: 56, 67: 57, 68: 57,
}

export const VICTIM_DECK: readonly VictimKind[] = [
  'man1',
  'man2',
  'man3',
  'woman1',
  'woman2',
  'woman3',
  'child1',
  'child2',
  'dog',
  'cat',
  'falseAlarm',
  'falseAlarm',
  'falseAlarm',
  'falseAlarm',
  'falseAlarm',
] as const

export interface AvatarOption {
  id: SpecialistRoleId
  label: string
  src: string
  rimColor: string
}

export const AVATAR_OPTIONS: readonly AvatarOption[] = [
  { id: 'generalist', label: 'Generalist', src: '/images/tokens/generalist.jpg', rimColor: 'border-amber-500/80' },
  { id: 'cafs', label: 'CAFS Firefighter', src: '/images/tokens/cafs.jpg', rimColor: 'border-red-500/80' },
  { id: 'rescue', label: 'Rescue Specialist', src: '/images/tokens/rescue.jpg', rimColor: 'border-orange-500/80' },
  { id: 'imaging', label: 'Imaging Technician', src: '/images/tokens/imaging.jpg', rimColor: 'border-cyan-400/80' },
  { id: 'hazmat', label: 'Hazmat Technician', src: '/images/tokens/hazmat.jpg', rimColor: 'border-blue-500/85' },
  { id: 'paramedic', label: 'Paramedic', src: '/images/tokens/paramedic.jpg', rimColor: 'border-sky-300/85' },
  { id: 'driver', label: 'Driver / Operator', src: '/images/tokens/driver.jpg', rimColor: 'border-amber-400/80' },
  { id: 'captain', label: 'Fire Captain', src: '/images/tokens/captain.jpg', rimColor: 'border-yellow-400/80' },
  { id: 'engineer', label: 'Structural Engineer', src: '/images/tokens/engineer.jpg', rimColor: 'border-orange-400/90' },
] as const

export const DEFAULT_AVATAR = AVATAR_OPTIONS[0].src
export const ALLOWED_AVATAR_SRCS = new Set<string>(AVATAR_OPTIONS.map((a) => a.src))

export function getRoleFromAvatar(src: string): SpecialistRoleId {
  return AVATAR_OPTIONS.find((a) => a.src === src)?.id ?? 'generalist'
}

export function getAvatarFromRole(role: SpecialistRoleId): string {
  return AVATAR_OPTIONS.find((a) => a.id === role)?.src ?? DEFAULT_AVATAR
}

export function getAvatarRimColor(src: string): string {
  return AVATAR_OPTIONS.find((a) => a.src === src)?.rimColor ?? 'border-amber-500/75'
}

export interface MapOption {
  id: MapId
  label: string
  description: string
  thumbnail: string
}

export const MAP_OPTIONS: readonly MapOption[] = [
  {
    id: 'classic',
    label: 'Ranch House',
    description: 'Two-door garden yard, exact ranch floor plan',
    thumbnail: '/images/rooms/living.jpg',
  },
  {
    id: 'beach',
    label: 'Beach House',
    description: 'Sandy dunes, boardwalk decking, coastal interiors',
    thumbnail: '/images/beach/living.jpg',
  },
  {
    id: 'brownstone',
    label: 'Brownstone',
    description: 'Urban duplex with shared party walls & side bays',
    thumbnail: '/images/brownstone_thumb.webp',
  },
  {
    id: 'highrise',
    label: 'High Rise',
    description: 'Office tower with elevators, ladders & light walls',
    thumbnail: '/images/highrise_thumb.webp',
  },
  {
    id: 'villa',
    label: 'Villa (2-Story)',
    description: 'Two-floor home with staircase, windows & ladders',
    thumbnail: '/images/rooms/living.jpg',
  },
  {
    id: 'hotel',
    label: 'Hotel (2-Story)',
    description: 'Two-floor hotel with grand lobby, suites & stairs',
    thumbnail: '/images/rooms/dining.jpg',
  },
] as const

export interface ScenarioOption {
  id: ScenarioId
  label: string
  summary: string
}

export const SCENARIO_OPTIONS: readonly ScenarioOption[] = [
  {
    id: 'lone_engine',
    label: 'A Lone Engine Company',
    summary: 'Random specialist roles at start; Crew Change disabled.',
  },
  {
    id: 'unmarked_hazards',
    label: 'Unmarked Hazards',
    summary: 'Start with 0 hazmats; False Alarms spawn a hazmat (or blast during Advance Fire).',
  },
  {
    id: 'overtaking_arsonist',
    label: 'Overtaking an Arsonist',
    summary: 'Start with 6 hazmats; win requires 7 victims AND 3 hazmats brought outside.',
  },
  {
    id: 'murphy_strikes',
    label: 'Murphy Strikes',
    summary: 'Broken water main — Deck Gun is disabled for the entire game.',
  },
  {
    id: 'original_hero',
    label: 'The Original Hero',
    summary: 'Heroic setup with 3 extra initial Hot Spots placed immediately.',
  },
  {
    id: 'friend_in_need',
    label: 'A Friend in Need',
    summary: 'Knocked-down firefighters stay on board as victims until treated or rescued.',
  },
  {
    id: 'hotter_spot',
    label: 'A Hotter Spot',
    summary: 'Advance Fire landing on a Hot Spot places Fire directly instead of Smoke.',
  },
  {
    id: 'save_structure',
    label: 'Save the Structure',
    summary: 'No POIs or hazmats; clear 18 (24 Heroic) Hot Spots. Any knock down loses.',
  },
] as const

export const ALLOWED_SCENARIO_IDS = new Set<string>(SCENARIO_OPTIONS.map((s) => s.id))

export function getScenarioLabel(id: ScenarioId): string {
  return SCENARIO_OPTIONS.find((s) => s.id === id)?.label ?? id
}

export const DEFAULT_MAP_ID: MapId = 'classic'
export const ALLOWED_MAP_IDS = new Set<string>(MAP_OPTIONS.map((m) => m.id))

export function getMapLabel(mapId: MapId): string {
  return MAP_OPTIONS.find((m) => m.id === mapId)?.label ?? 'Ranch House'
}

export const VICTIM_LABELS: Record<VictimKind, string> = {
  man1: 'Resident',
  man2: 'Resident',
  man3: 'Resident',
  woman1: 'Resident',
  woman2: 'Resident',
  woman3: 'Resident',
  child1: 'Child',
  child2: 'Child',
  dog: 'Dog',
  cat: 'Cat',
  falseAlarm: 'False Alarm',
}

export interface MapLayoutConfig {
  southWalls: readonly number[]
  eastWalls: readonly number[]
  southClosedDoors: readonly number[]
  eastClosedDoors: readonly number[]
  southOpenDoors: readonly number[]
  eastOpenDoors: readonly number[]
  southSharedWalls?: readonly number[]
  southLightWalls?: readonly number[]
  eastLightWalls?: readonly number[]
  southReinforcedWalls?: readonly number[]
  eastReinforcedWalls?: readonly number[]
  eastElevatorDoors?: readonly number[]
  southWindows?: readonly number[]
  eastWindows?: readonly number[]
}

/** Exact floor plan matching the Ranch House tabletop board photo (45 walls, 7 closed doors, 2 open doors). */
export const RANCH_LAYOUT: MapLayoutConfig = {
  southWalls: [
    1, 2, 3, 4, 5, 6, 7, 8,
    14, 15,
    21, 22,
    34, 37, 38,
    41, 42, 44, 45,
    61, 62, 64, 65, 66, 67, 68,
  ],
  eastWalls: [
    10, 20, 40, 50, 60,
    13, 23, 33, 53, 63,
    25,
    56, 66,
    18, 28, 38, 48, 58, 68,
  ],
  southClosedDoors: [35, 36, 43, 46],
  eastClosedDoors: [15, 35, 46],
  southOpenDoors: [63],
  eastOpenDoors: [30],
}

/** Original layout preserved exclusively for Beach House (43 walls, 8 closed doors, 4 open doors). */
export const SOUTH_WALLS = [
  1, 2, 3, 4, 5, 7, 8,
  23, 24, 25, 26, 27,
  41, 42, 43, 45, 46, 47, 48,
  61, 62, 64, 65, 66, 67, 68,
] as const

export const EAST_WALLS = [
  10, 15, 18, 20, 23, 28,
  36, 38, 40, 42, 50, 55,
  57, 58, 60, 68,
] as const

export const SOUTH_CLOSED_DOORS = [28, 44] as const
export const EAST_CLOSED_DOORS = [13, 25, 32, 46, 65, 67] as const
export const SOUTH_OPEN_DOORS = [6, 63] as const
export const EAST_OPEN_DOORS = [30, 48] as const

export const BEACH_LAYOUT: MapLayoutConfig = {
  southWalls: SOUTH_WALLS,
  eastWalls: EAST_WALLS,
  southClosedDoors: SOUTH_CLOSED_DOORS,
  eastClosedDoors: EAST_CLOSED_DOORS,
  southOpenDoors: SOUTH_OPEN_DOORS,
  eastOpenDoors: EAST_OPEN_DOORS,
}

/** Urban Structures: Brownstone duplex (side-only bays, shared party walls, no interior door between units). */
export const BROWNSTONE_LAYOUT: MapLayoutConfig = {
  southWalls: [
    31, 32, 33, 34, 35, 36, 37, 38,
    24, 44,
  ],
  southSharedWalls: [
    1, 2, 3, 4, 5, 6, 7, 8,
    61, 62, 63, 64, 65, 66, 67, 68,
  ],
  eastWalls: [
    10, 20, 50, 60,
    18, 38, 48, 68,
    13, 23, 53, 63,
    15, 25, 55, 65,
  ],
  southClosedDoors: [25, 45],
  eastClosedDoors: [33, 35, 43, 45],
  southOpenDoors: [],
  eastOpenDoors: [30, 40, 28, 58],
}

/** Urban Structures: High Rise office floor (elevators 25/35, reinforced shaft, cyan light walls, no exterior doors). */
export const HIGHRISE_LAYOUT: MapLayoutConfig = {
  southWalls: [
    1, 2, 3, 4, 5, 6, 7, 8,
    61, 62, 63, 64, 65, 66, 67, 68,
    31, 32, 33, 37, 38,
    44, 46,
  ],
  eastWalls: [
    10, 20, 30, 40, 50, 60,
    18, 28, 38, 48, 58, 68,
    23, 33, 53, 63,
    26, 36, 56, 66,
  ],
  southLightWalls: [11, 21, 41, 51, 52, 53],
  eastLightWalls: [11, 21, 31, 41, 51, 62],
  southReinforcedWalls: [15, 25, 35],
  eastReinforcedWalls: [24, 34],
  eastElevatorDoors: [25, 35],
  southClosedDoors: [14, 34, 45],
  eastClosedDoors: [13, 43, 16, 46],
  southOpenDoors: [],
  eastOpenDoors: [],
}

/** 2nd Story: Villa (A1 ground 0..47, A2 upper 48..95). Staircase: 18 (A1 r2c2) <-> 65 (A2 r6c1). */
export const VILLA_LAYOUT: MapLayoutConfig = {
  southWalls: [
    // A1 outer N (south of r=0) & S (south of r=4)
    1, 2, 4,
    33, 34, 35, 36, 37, 38,
    // A1 interior
    9, 10, 18, 20, 21, 22,
    // A2 outer N (south of 48+r=0) & S (south of 48+r=4)
    49, 50, 52,
    81, 82, 83, 84, 85, 86,
    // A2 interior (stair 65 open south -> 73!)
    57, 58, 68, 69, 74,
  ],
  eastWalls: [
    // A1 outer W (east of c=0) & E (east of c=6)
    16, 22,
    // A1 interior (stair 18 open east -> 19!)
    17,
    // A2 outer W & E
    64, 80, 70, 78,
    // A2 interior (stair 65 walled east)
    65, 67, 81, 83,
  ],
  southLightWalls: [],
  eastLightWalls: [12, 34],
  southClosedDoors: [19, 70],
  eastClosedDoors: [10, 20, 58, 59, 75],
  southOpenDoors: [3],
  eastOpenDoors: [30],
  southWindows: [5, 6, 51, 53, 54],
  eastWindows: [8, 24, 32, 14, 38, 56, 72, 62, 86],
}

/** 2nd Story: Hotel (B1 ground 0..47, B2 upper 48..95). Staircase: 37 (B1 r4c5) <-> 84 (B2 r8c4). */
export const HOTEL_LAYOUT: MapLayoutConfig = {
  southWalls: [
    // B1 outer N & S
    1, 2,
    33, 34, 35, 36, 37, 38,
    // B1 interior (pantry 17 open south to dining 25; stair 37 open north -> 29!)
    9, 11, 22,
    // B2 outer N & S
    49, 50, 53,
    81, 82, 83, 84, 85, 86,
    // B2 interior (suite 1/2/3 bath south walls 65, 68, 69; stair 84 open west -> 83!)
    65, 68, 69, 74,
  ],
  eastWalls: [
    // B1 outer W & E
    8, 16, 22,
    // B1 interior
    11, 17, 27, 35, 36,
    // B2 outer W & E
    64, 80, 70, 86,
    // B2 interior (stair 84 open west -> 83!)
  ],
  southLightWalls: [57, 60, 61, 76, 77],
  eastLightWalls: [13, 37, 58, 59, 60, 66, 68, 84],
  southClosedDoors: [10, 66, 67, 70, 78],
  eastClosedDoors: [9, 10, 19, 21, 29, 65, 67, 69],
  southOpenDoors: [4, 5],
  eastOpenDoors: [32, 38],
  southWindows: [3, 6, 51, 52, 54],
  eastWindows: [24, 14, 30, 56, 72, 62, 78],
}

export const MAP_LAYOUTS: Record<MapId, MapLayoutConfig> = {
  classic: RANCH_LAYOUT,
  beach: BEACH_LAYOUT,
  brownstone: BROWNSTONE_LAYOUT,
  highrise: HIGHRISE_LAYOUT,
  villa: VILLA_LAYOUT,
  hotel: HOTEL_LAYOUT,
}
