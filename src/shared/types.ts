export type GameMode = 'solo' | 'multiplayer'
export type GamePhase = 'waiting' | 'playing' | 'finished'
export type GameOutcome = 'won' | 'lost' | null
export type Ruleset = 'family' | 'experienced'
export type Difficulty = 'recruit' | 'veteran' | 'heroic'
export type MapId = 'classic' | 'beach' | 'brownstone' | 'highrise'

export type SpecialistRoleId =
  | 'generalist'
  | 'cafs'
  | 'rescue'
  | 'imaging'
  | 'hazmat'
  | 'paramedic'
  | 'driver'
  | 'captain'
  | 'engineer'

export type ScenarioId =
  | 'lone_engine'
  | 'murphy_strikes'
  | 'save_structure'
  | 'extra_hot_spots'
  | 'hazmat_emergency'

export type BoundaryKind = 'wall' | 'door'
export type BoundaryStatus = 0 | 1 | 2 // wall: 0=intact,1=damaged,2=destroyed; door: 0=closed,1=open,2=destroyed
export type WallGrade = 'standard' | 'light' | 'reinforced' | 'shared'

export interface Boundary {
  key: string
  a: number
  b: number
  kind: BoundaryKind
  status: BoundaryStatus
  wallType?: WallGrade
  isElevatorDoor?: boolean
}

export type HazardKind = 'smoke' | 'fire'

export type VictimStatus =
  | 'hidden'
  | 'unrevealed'
  | 'revealed'
  | 'saved'
  | 'lost'
  | 'falseAlarm'

export type VictimKind =
  | 'man1'
  | 'man2'
  | 'woman1'
  | 'woman2'
  | 'child1'
  | 'child2'
  | 'dog'
  | 'cat'
  | 'elder'
  | 'falseAlarm'

export interface Victim {
  id: number
  kind: VictimKind
  status: VictimStatus
  location: number | null
  carriedBy: string | null
  ledBy?: string | null
  treated?: boolean
}

export type FireEngineSpotId = 'eng_tl' | 'eng_tr' | 'eng_br' | 'eng_bl'
export type AmbulanceSpotId = 'amb_top' | 'amb_right' | 'amb_bottom' | 'amb_left'
export type QuadrantId = 0 | 1 | 2 | 3
export type DeckGunRerollTarget = 'red' | 'black' | 'both'

export interface VehicleState {
  engineSpot: FireEngineSpotId | null
  ambulanceSpot: AmbulanceSpotId | null
}

export interface PendingDeckGunShot {
  shooterId: string
  quadrant: QuadrantId
  redDie: number
  blackDie: number
  rawRedDie: number
  rawBlackDie: number
  redFlipped: boolean
  blackFlipped: boolean
  redRerolled: boolean
  blackRerolled: boolean
  targetRow: number
  targetCol: number
  targetCell: number
  splashCells: number[]
}

export interface Player {
  id: string
  name: string
  avatar: string
  role?: SpecialistRoleId
  location: number // -1 = undeployed
  ap: number
  bonusMoveAp: number
  bonusExtinguishAp: number
  bonusCommandAp: number
  carriedVictimId: number | null
  ledVictimId?: number | null
  carriedHazmat?: boolean
  inLobby?: boolean
  knockedDown?: boolean
  knockedDownTreated?: boolean
  connected: boolean
}

export type EventSeverity = 'info' | 'success' | 'warning' | 'danger'
export type EventCategory = 'move' | 'hazard' | 'rescue' | 'team'

export interface EventEntry {
  id: string
  text: string
  severity: EventSeverity
  timestamp: number
  turnNumber?: number
  category?: EventCategory
  apCost?: number
  actorName?: string
}

export interface ChatMessage {
  id: string
  playerId: string
  senderName: string
  avatar: string
  text: string
  timestamp: number
}

export interface TurnEffects {
  smoke: number[]
  ignited: number[]
  flashover: number[]
  explosion: number | null
  flareUps?: number[]
  hazmatBlasts?: number[]
}

export type SoundCue =
  | 'move'
  | 'extinguish'
  | 'chop'
  | 'door'
  | 'pickup'
  | 'rescue'
  | 'explosion'
  | 'smoke'
  | 'fire'
  | 'flashover'
  | 'win'
  | 'lose'
  | 'turn'
  | 'swap'
  | 'drive'
  | 'error'
  | 'alert'

export type ResolutionStepPhase =
  | 'setup_fire'
  | 'setup_explosion'
  | 'setup_hotspot'
  | 'setup_hazmat'
  | 'setup_poi'
  | 'fire_roll'
  | 'smoke'
  | 'ignite'
  | 'explosion'
  | 'hazmat_blast'
  | 'elevator_destroyed'
  | 'flashover'
  | 'flare_up'
  | 'hotspot_placed'
  | 'knockdown'
  | 'victim_lost'
  | 'false_alarm'
  | 'exterior_cleanup'
  | 'poi_spawn'
  | 'poi_redirect'

export interface ResolutionStepLink {
  from: number
  to: number
  kind?: 'blast' | 'spread' | 'redirect'
}

export interface ResolutionStepSnapshot {
  hazards: Record<number, HazardKind>
  boundaries: Record<string, BoundaryStatus>
  hotSpots: number[]
  hotSpotReserve: number
  hazmatCells: number[]
  victims: Array<{
    id: number
    status: VictimStatus
    location: number | null
    carriedBy: string | null
    ledBy: string | null
  }>
  players: Array<{
    id: string
    location: number
    carriedVictimId: number | null
    ledVictimId: number | null
    carriedHazmat: boolean
    inLobby: boolean
    knockedDown: boolean
  }>
  destroyedElevators: number[]
}

export interface ResolutionStep {
  id: string
  phase: ResolutionStepPhase
  title: string
  narration: string
  severity: EventSeverity
  focusCells: number[]
  secondaryCells?: number[]
  focusBoundaries?: string[]
  links?: ResolutionStepLink[]
  soundCue?: SoundCue | null
  snapshot: ResolutionStepSnapshot
}

export interface ResolutionSequence {
  id: string
  kind: 'setup' | 'turn_resolution'
  turnNumber: number
  steps: ResolutionStep[]
}

export interface UndoSnapshot {
  players: Player[]
  boundaries: Record<string, Boundary>
  hazards: Record<number, HazardKind>
  hotSpots: number[]
  hotSpotReserve: number
  hazmatCells: number[]
  victims: Victim[]
  vehicles: VehicleState
  turnActionTaken: boolean
  commandApSpentOnCafs: number
  hazmatsRetrieved: number
  clearedHotSpots: number
  eventLogLen: number
}

export interface RoomState {
  id: string
  name: string
  mode: GameMode
  mapId: MapId
  ruleset: Ruleset
  difficulty: Difficulty
  phase: GamePhase
  revision: number
  players: Player[]
  boundaries: Record<string, Boundary>
  hazards: Record<number, HazardKind>
  hotSpots: number[]
  hotSpotCap: number
  hotSpotReserve: number
  hazmatCells: number[]
  vehicles: VehicleState
  pendingDeckGun: PendingDeckGunShot | null
  victims: Victim[]
  currentPlayerIndex: number
  turnNumber: number
  turnActionTaken: boolean
  startedOnEngineBay: boolean
  commandApSpentOnCafs: number
  outcome: GameOutcome
  outcomeReason: string | null
  eventLog: EventEntry[]
  chatMessages: ChatMessage[]
  lastExplosionCell: number | null
  lastTurnEffects: TurnEffects
  scenarios: ScenarioId[]
  destroyedElevators: number[]
  hazmatsRetrieved: number
  clearedHotSpots: number
  undoStack?: UndoSnapshot[]
  setupSteps?: ResolutionSequence | null
  lastResolution?: ResolutionSequence | null
  updatedAt: number
}

export type GameAction =
  | { type: 'START_GAME' }
  | { type: 'RESET_GAME' }
  | { type: 'SET_MAP'; mapId: MapId }
  | { type: 'SET_RULESET'; ruleset: Ruleset; difficulty?: Difficulty }
  | { type: 'SET_SCENARIOS'; scenarios: ScenarioId[] }
  | { type: 'DEPLOY'; cell: number }
  | { type: 'MOVE'; to: number }
  | { type: 'EXTINGUISH'; cell: number; amount: 1 | 2 }
  | { type: 'TOGGLE_DOOR'; key: string }
  | { type: 'CHOP_WALL'; key: string }
  | { type: 'REPAIR_WALL'; key: string }
  | { type: 'CLEAR_HOTSPOT' }
  | { type: 'PICKUP_VICTIM'; victimId: number }
  | { type: 'DROP_VICTIM' }
  | { type: 'LEAD_VICTIM'; victimId: number }
  | { type: 'STOP_LEADING' }
  | { type: 'TREAT_VICTIM'; victimId: number }
  | { type: 'TREAT_PLAYER'; targetPlayerId: string }
  | { type: 'PICKUP_HAZMAT' }
  | { type: 'DROP_HAZMAT' }
  | { type: 'DISPOSE_HAZMAT' }
  | { type: 'SCAN_POI'; cell: number }
  | { type: 'COMMAND_MOVE'; targetPlayerId: string; to: number }
  | { type: 'SWAP_ROLE'; role: SpecialistRoleId }
  | { type: 'PLACE_VEHICLE'; vehicle: 'engine' | 'ambulance'; spot: FireEngineSpotId | AmbulanceSpotId }
  | { type: 'DRIVE_VEHICLE'; vehicle: 'engine' | 'ambulance'; spot: FireEngineSpotId | AmbulanceSpotId }
  | { type: 'ROLL_DECK_GUN' }
  | { type: 'REROLL_DECK_GUN'; die: DeckGunRerollTarget }
  | { type: 'CONFIRM_DECK_GUN' }
  | { type: 'UNDO_ACTION' }
  | { type: 'END_TURN' }
