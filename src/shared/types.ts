export type GamePhase = 'waiting' | 'playing' | 'finished'
export type GameMode = 'solo' | 'multiplayer'
export type GameOutcome = 'won' | 'lost' | null
export type MapId = 'classic' | 'beach' | 'brownstone' | 'highrise' | 'villa' | 'hotel'
export type Ruleset = 'family' | 'experienced'
export type Difficulty = 'recruit' | 'veteran' | 'heroic'
export type FireEngineSpotId = 'eng_tl' | 'eng_tr' | 'eng_br' | 'eng_bl'
export type AmbulanceSpotId = 'amb_top' | 'amb_right' | 'amb_bottom' | 'amb_left'
export type QuadrantId = 0 | 1 | 2 | 3
export type DeckGunRerollTarget = 'red' | 'black' | 'both'
export type ScenarioId =
  | 'lone_engine'
  | 'unmarked_hazards'
  | 'overtaking_arsonist'
  | 'murphy_strikes'
  | 'original_hero'
  | 'friend_in_need'
  | 'hotter_spot'
  | 'save_structure'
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

export type HazardKind = 'smoke' | 'fire'
export type BoundaryKind = 'wall' | 'door'
export type BoundaryStatus = 0 | 1 | 2 // wall: 0 intact, 1 damaged, 2 destroyed | door: 0 closed, 1 open, 2 destroyed
export type WallGrade = 'standard' | 'light' | 'reinforced' | 'shared'

export type VictimKind =
  | 'man1'
  | 'man2'
  | 'man3'
  | 'woman1'
  | 'woman2'
  | 'woman3'
  | 'child1'
  | 'child2'
  | 'dog'
  | 'cat'
  | 'falseAlarm'

export type VictimStatus =
  | 'hidden'
  | 'unrevealed'
  | 'revealed'
  | 'saved'
  | 'lost'
  | 'falseAlarm'

export interface Boundary {
  key: string
  a: number
  b: number
  kind: BoundaryKind
  status: BoundaryStatus
  wallType?: WallGrade
  isElevatorDoor?: boolean
  isWindow?: boolean
}

export interface Victim {
  id: number
  kind: VictimKind
  status: VictimStatus
  location: number | null
  carriedBy: string | null
  ledBy?: string | null
  treated?: boolean
}

export interface VehicleRiderChoice {
  playerId: string
  slot: 0 | 1
}

export interface VehicleState {
  engineSpot: FireEngineSpotId | null
  ambulanceSpot: AmbulanceSpotId | null
}

export interface PendingDeckGun {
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
  location: number // -1 until placed on an exterior cell
  ap: number
  bonusMoveAp?: number
  bonusExtinguishAp?: number
  bonusCommandAp?: number
  carriedVictimId: number | null
  ledVictimId?: number | null
  carriedHazmat?: boolean
  inLobby?: boolean
  carryingLadder?: boolean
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

export interface UndoSnapshot {
  players: Player[]
  boundaries: Record<string, Boundary>
  hazards: Record<number, HazardKind>
  victims: Victim[]
  hotSpots?: number[]
  hotSpotReserve?: number
  hazmatCells?: number[]
  vehicles?: VehicleState
  turnActionTaken?: boolean
  startedOnEngineBay?: boolean
  commandApSpentOnCafs?: number
  lastTurnEffects: TurnEffects
  lastExplosionCell: number | null
  destroyedElevators?: number[]
  ladders?: number[]
  hazmatsRetrieved?: number
  clearedHotSpots?: number
  eventLog?: EventEntry[]
}

export type ResolutionStepPhase =
  | 'setup_fire'
  | 'setup_explosion'
  | 'setup_hazmat'
  | 'setup_poi'
  | 'setup_hotspot'
  | 'fire_roll'
  | 'smoke'
  | 'ignite'
  | 'explosion'
  | 'flashover'
  | 'hazmat_blast'
  | 'flare_up'
  | 'hotspot_placed'
  | 'exterior_cleanup'
  | 'knockdown'
  | 'victim_lost'
  | 'false_alarm'
  | 'poi_spawn'
  | 'poi_redirect'
  | 'elevator_destroyed'

export interface ResolutionStepLink {
  from: number
  to: number
  kind: 'shockwave' | 'redirect' | 'chain'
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
    carryingLadder?: boolean
    inLobby: boolean
    knockedDown: boolean
  }>
  destroyedElevators: number[]
  ladders?: number[]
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
  hotSpotReserve?: number
  hazmatCells: number[]
  vehicles: VehicleState
  pendingDeckGun?: PendingDeckGun | null
  victims: Victim[]
  currentPlayerIndex: number
  turnNumber: number
  turnActionTaken?: boolean
  startedOnEngineBay?: boolean
  commandApSpentOnCafs?: number
  outcome: GameOutcome
  outcomeReason: string | null
  eventLog: EventEntry[]
  chatMessages: ChatMessage[]
  lastExplosionCell: number | null
  lastTurnEffects: TurnEffects
  undoStack: UndoSnapshot[]
  scenarios?: ScenarioId[]
  destroyedElevators?: number[]
  ladders?: number[]
  hazmatsRetrieved?: number
  clearedHotSpots?: number
  setupSteps?: ResolutionSequence | null
  updatedAt: number
}

export interface RoomSummary {
  id: string
  name: string
  mapId: MapId
  ruleset: Ruleset
  difficulty: Difficulty
  phase: GamePhase
  playerCount: number
  maxPlayers: number
  turnNumber: number
  updatedAt: number
}

export type GameAction =
  | { type: 'PLACE_PLAYER'; location: number }
  | { type: 'MOVE_PLAYER'; location: number }
  | { type: 'TOGGLE_DOOR'; key: string }
  | { type: 'DAMAGE_WALL'; key: string }
  | { type: 'EXTINGUISH'; location: number; full?: boolean }
  | { type: 'TOGGLE_CARRY_VICTIM'; victimId: number }
  | { type: 'TOGGLE_LEAD_VICTIM'; victimId: number }
  | { type: 'TREAT_VICTIM'; victimId: number }
  | { type: 'THERMAL_SCAN'; location: number }
  | { type: 'DEFUSE_HAZMAT'; location: number }
  | { type: 'TOGGLE_CARRY_HAZMAT' }
  | { type: 'SWAP_ROLE'; role: SpecialistRoleId }
  | { type: 'PLACE_VEHICLE'; vehicle: 'engine' | 'ambulance'; spot: FireEngineSpotId | AmbulanceSpotId }
  | {
      type: 'DRIVE_VEHICLE'
      vehicle: 'engine' | 'ambulance'
      spot: FireEngineSpotId | AmbulanceSpotId
      riders?: VehicleRiderChoice[]
    }
  | { type: 'ROLL_DECK_GUN' }
  | { type: 'REROLL_DECK_GUN'; die: DeckGunRerollTarget }
  | { type: 'CONFIRM_DECK_GUN' }
  | { type: 'COMMAND_MOVE'; targetPlayerId: string; location: number }
  | { type: 'COMMAND_DOOR'; targetPlayerId: string; key: string }
  | { type: 'CLEAR_HOT_SPOT' }
  | { type: 'REPAIR_WALL'; key: string }
  | { type: 'LOBBY_TRANSIT'; location: number }
  | { type: 'LADDER_MOVE'; location: number }
  | { type: 'PICKUP_LADDER' }
  | { type: 'ERECT_LADDER' }
  | { type: 'COLLAPSE_LADDER' }
  | { type: 'TREAT_PLAYER'; targetPlayerId: string }
  | { type: 'UNDO_ACTION' }
  | { type: 'END_TURN'; expectedTurnNumber?: number }

export interface ApplyActionResult {
  state: RoomState
  error: string | null
  soundCue: SoundCue | null
  resolutionSteps?: ResolutionSequence | null
}

export type SoundCue =
  | 'move'
  | 'door'
  | 'chop'
  | 'extinguish'
  | 'pickup'
  | 'rescue'
  | 'explosion'
  | 'knockdown'
  | 'turn'
  | 'undo'
  | 'scan'
  | 'defuse'
  | 'deckgun'
  | 'drive'
  | 'swap'
  | 'win'
  | 'lose'
  | 'error'

export type ClientMessage =
  | { type: 'lobby:subscribe' }
  | {
      type: 'lobby:create'
      name: string
      playerName: string
      avatar: string
      mapId?: MapId
      ruleset?: Ruleset
      difficulty?: Difficulty
      scenarios?: ScenarioId[]
    }
  | { type: 'room:join'; roomId: string; playerId?: string; seatToken?: string; playerName: string; avatar: string }
  | { type: 'room:leave' }
  | { type: 'room:updateProfile'; playerName: string; avatar: string }
  | { type: 'room:setMap'; mapId: MapId }
  | { type: 'room:setRuleset'; ruleset: Ruleset; difficulty: Difficulty }
  | { type: 'room:setScenarios'; scenarios: ScenarioId[] }
  | { type: 'room:start' }
  | { type: 'room:reset' }
  | { type: 'game:action'; action: GameAction }
  | { type: 'chat:send'; text: string }
  | { type: 'ping' }

export type ServerMessage =
  | { type: 'lobby:update'; rooms: RoomSummary[] }
  | { type: 'room:joined'; roomId: string; playerId: string; seatToken?: string; state: RoomState }
  | { type: 'room:state'; state: RoomState; soundCue?: SoundCue | null; resolutionSteps?: ResolutionSequence | null }
  | { type: 'chat:message'; message: ChatMessage; roomId: string }
  | { type: 'room:error'; message: string }
  | { type: 'pong' }
