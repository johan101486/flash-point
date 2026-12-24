import type {
  AmbulanceSpotId,
  Difficulty,
  FireEngineSpotId,
  MapId,
  QuadrantId,
  ScenarioId,
  SpecialistRoleId,
  VehicleState,
  VictimKind,
} from './types'

export const BOARD_ROWS = 8
export const BOARD_COLS = 10
export const BOARD_SIZE = BOARD_ROWS * BOARD_COLS // 80

export const MAX_PLAYERS = 6
export const STARTING_AP = 4
export const MAX_SAVED_AP = 4
export const MAX_WALL_DAMAGE = 24
export const WIN_RESCUED = 7
export const LOSE_VICTIMS_LOST = 4
export const TOTAL_THREAT_TOKENS = 33
export const MAX_CAFS_COMMAND_AP = 3
export const MAX_EVENT_LOG = 160

export const AP_COSTS = {
  move: 1,
  moveIntoFire: 2,
  moveCarryVictim: 2,
  moveCarryHazmat: 2,
  extinguishSmoke: 1,
  extinguishFireToSmoke: 1,
  extinguishFireRemove: 2,
  door: 1,
  chopWall: 2,
  chopWallRescue: 1,
  repairWall: 2,
  clearHotSpot: 1,
  scanPoi: 1,
  treatVictim: 1,
  disposeHazmat: 2,
  swapRole: 2,
  driveVehicle: 2,
  driveVehicleOpposite: 4,
  fireDeckGun: 4,
  fireDeckGunDriver: 2,
} as const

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
    description: 'Classic single-story home with central hallway and two exterior exits.',
    thumbnail: '/images/rooms/living.jpg',
  },
  {
    id: 'beach',
    label: 'Beach House',
    description: 'Open coastal layout with boardwalk perimeter and four exterior entries.',
    thumbnail: '/images/beach/living.jpg',
  },
  {
    id: 'brownstone',
    label: 'Brownstone',
    description: 'Urban duplex split by a reinforced shared firewall between two units.',
    thumbnail: '/images/ranch/kitchen.jpg',
  },
  {
    id: 'highrise',
    label: 'High Rise',
    description: 'Office floor with an elevator shaft and aerial ladder access points.',
    thumbnail: '/images/rooms/office.jpg',
  },
] as const

export function getMapLabel(mapId: MapId = 'classic'): string {
  return MAP_OPTIONS.find((m) => m.id === mapId)?.label ?? 'Ranch House'
}

export interface ScenarioOption {
  id: ScenarioId
  label: string
  summary: string
}

export const SCENARIO_OPTIONS: readonly ScenarioOption[] = [
  {
    id: 'lone_engine',
    label: 'A Lone Engine Company',
    summary: 'Crew Change role swapping is disabled for this mission.',
  },
  {
    id: 'murphy_strikes',
    label: 'Murphy Strikes',
    summary: 'The Fire Engine Deck Gun is offline.',
  },
  {
    id: 'save_structure',
    label: 'Save the Structure',
    summary: 'No POIs spawn; protect the building from collapse.',
  },
  {
    id: 'extra_hot_spots',
    label: 'Extra Hot Spots',
    summary: 'Starts with 2 additional Hot Spots on the board.',
  },
  {
    id: 'hazmat_emergency',
    label: 'Hazmat Emergency',
    summary: 'Starts with 2 extra Hazmat barrels inside the structure.',
  },
] as const

export interface AmbulanceSpotConfig {
  id: AmbulanceSpotId
  edge: 'TOP' | 'RIGHT' | 'BOTTOM' | 'LEFT'
  label: string
  shortLabel: string
  cells: [number, number]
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
  cells: [number, number]
  orientation: 'horizontal' | 'vertical'
  rotationDeg: number
}

export const AMBULANCE_SPOTS: readonly AmbulanceSpotConfig[] = [
  { id: 'amb_top', edge: 'TOP', label: 'Top Center', shortLabel: 'Top', cells: [4, 5], orientation: 'horizontal', rotationDeg: 0 },
  { id: 'amb_right', edge: 'RIGHT', label: 'Right Center', shortLabel: 'Right', cells: [39, 49], orientation: 'vertical', rotationDeg: 90 },
  { id: 'amb_bottom', edge: 'BOTTOM', label: 'Bottom Center', shortLabel: 'Bottom', cells: [74, 75], orientation: 'horizontal', rotationDeg: 180 },
  { id: 'amb_left', edge: 'LEFT', label: 'Left Center', shortLabel: 'Left', cells: [30, 40], orientation: 'vertical', rotationDeg: 270 },
] as const

export const FIRE_ENGINE_SPOTS: readonly FireEngineSpotConfig[] = [
  { id: 'eng_tl', edge: 'TOP', quadrant: 0, label: 'Top-Left', shortLabel: 'Top-Left', quadrantLabel: 'Q0 · Top-Left', cells: [2, 3], orientation: 'horizontal', rotationDeg: 0 },
  { id: 'eng_tr', edge: 'RIGHT', quadrant: 1, label: 'Top-Right', shortLabel: 'Top-Right', quadrantLabel: 'Q1 · Top-Right', cells: [19, 29], orientation: 'vertical', rotationDeg: 90 },
  { id: 'eng_br', edge: 'BOTTOM', quadrant: 2, label: 'Bottom-Right', shortLabel: 'Bottom-Right', quadrantLabel: 'Q2 · Bottom-Right', cells: [76, 77], orientation: 'horizontal', rotationDeg: 180 },
  { id: 'eng_bl', edge: 'LEFT', quadrant: 3, label: 'Bottom-Left', shortLabel: 'Bottom-Left', quadrantLabel: 'Q3 · Bottom-Left', cells: [50, 60], orientation: 'vertical', rotationDeg: 270 },
] as const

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
  0: { id: 0, label: 'Q0 · Top-Left (Rows 1–3, Cols 1–4)', minRow: 1, maxRow: 3, minCol: 1, maxCol: 4 },
  1: { id: 1, label: 'Q1 · Top-Right (Rows 1–3, Cols 5–8)', minRow: 1, maxRow: 3, minCol: 5, maxCol: 8 },
  2: { id: 2, label: 'Q2 · Bottom-Right (Rows 4–6, Cols 5–8)', minRow: 4, maxRow: 6, minCol: 5, maxCol: 8 },
  3: { id: 3, label: 'Q3 · Bottom-Left (Rows 4–6, Cols 1–4)', minRow: 4, maxRow: 6, minCol: 1, maxCol: 4 },
}

export function getEngineSpotsForMap(mapId: MapId = 'classic'): readonly FireEngineSpotConfig[] {
  if (mapId === 'brownstone') return BROWNSTONE_ENGINE_SPOTS
  if (mapId === 'highrise') return HIGHRISE_ENGINE_SPOTS
  return FIRE_ENGINE_SPOTS
}

export function getAmbulanceSpotsForMap(mapId: MapId = 'classic'): readonly AmbulanceSpotConfig[] {
  if (mapId === 'brownstone') return BROWNSTONE_AMBULANCE_SPOTS
  if (mapId === 'highrise') return []
  return AMBULANCE_SPOTS
}

export function getEngineSpotConfig(spotId: FireEngineSpotId, mapId: MapId = 'classic'): FireEngineSpotConfig {
  const list = getEngineSpotsForMap(mapId)
  return list.find((s) => s.id === spotId) ?? list[2] ?? list[0]
}

export function getAmbulanceSpotConfig(spotId: AmbulanceSpotId, mapId: MapId = 'classic'): AmbulanceSpotConfig {
  const list = getAmbulanceSpotsForMap(mapId)
  return list.find((s) => s.id === spotId) ?? AMBULANCE_SPOTS.find((s) => s.id === spotId) ?? AMBULANCE_SPOTS[0]
}

export function getVehicleTrackDistance(
  vehicle: 'engine' | 'ambulance',
  fromSpot: FireEngineSpotId | AmbulanceSpotId,
  toSpot: FireEngineSpotId | AmbulanceSpotId,
  mapId: MapId = 'classic',
): number {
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

export function isCellInQuadrant(cell: number, quadrant: QuadrantId): boolean {
  if (cell < 0 || cell >= BOARD_SIZE) return false
  const row = Math.floor(cell / BOARD_COLS)
  const col = cell % BOARD_COLS
  return isRowInQuadrant(row, quadrant) && isColInQuadrant(col, quadrant)
}

export function mapDiceToQuadrantTarget(
  rawRedDie: number,
  rawBlackDie: number,
  quadrant: QuadrantId,
): { targetRow: number; targetCol: number; targetCell: number; redFlipped: boolean; blackFlipped: boolean } {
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
    tokenImage: '/images/roles/generalist.jpg',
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
    tokenImage: '/images/roles/cafs.jpg',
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
    tokenImage: '/images/roles/rescue.jpg',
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
    tokenImage: '/images/roles/imaging.jpg',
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
    tokenImage: '/images/roles/hazmat.jpg',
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
    tokenImage: '/images/roles/paramedic.jpg',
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
    cardImage: '/assets/aistudio/image_1c1c3caa.png',
    tokenImage: '/assets/aistudio/image_1c1c3caa.png',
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

export interface AvatarOption {
  id: SpecialistRoleId
  label: string
  src: string
}

export const AVATAR_OPTIONS: readonly AvatarOption[] = (
  Object.values(SPECIALIST_ROLES) as SpecialistConfig[]
).map((r) => ({
  id: r.id,
  label: r.label,
  src: r.cardImage,
}))

export function getRoleConfig(role: SpecialistRoleId | undefined): SpecialistConfig {
  if (role && role in SPECIALIST_ROLES) return SPECIALIST_ROLES[role]
  return SPECIALIST_ROLES.generalist
}

export function getRoleFromAvatar(avatar: string | undefined): SpecialistRoleId {
  if (!avatar) return 'generalist'
  const match = Object.values(SPECIALIST_ROLES).find(
    (r) => r.cardImage === avatar || r.tokenImage === avatar || avatar.includes(r.id),
  )
  return match?.id ?? 'generalist'
}

export function getAvatarFromRole(role: SpecialistRoleId): string {
  return getRoleConfig(role).cardImage
}

export const INITIAL_FIRE_CELLS = [22, 23, 32, 33, 34, 35, 44, 56, 57, 66] as const
export const INITIAL_POI_CELLS = [24, 51, 58] as const

export const VICTIM_DECK_KINDS: readonly VictimKind[] = [
  'man1',
  'man2',
  'woman1',
  'woman2',
  'child1',
  'child2',
  'dog',
  'cat',
  'elder',
  'man1',
  'falseAlarm',
  'falseAlarm',
  'falseAlarm',
  'falseAlarm',
  'falseAlarm',
] as const

export const HIGHRISE_ELEVATOR_CELLS = [25, 35] as const

export function isElevatorCell(mapId: MapId | undefined, cell: number): boolean {
  return mapId === 'highrise' && (cell === 25 || cell === 35)
}
