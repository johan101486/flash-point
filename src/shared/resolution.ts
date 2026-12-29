import type {
  Boundary,
  BoundaryStatus,
  EventSeverity,
  ResolutionSequence,
  ResolutionStep,
  ResolutionStepLink,
  ResolutionStepPhase,
  ResolutionStepSnapshot,
  RoomState,
  SoundCue,
} from './types'

export interface ResolutionStepInput {
  phase: ResolutionStepPhase
  title: string
  narration: string
  severity: EventSeverity
  focusCells: number[]
  secondaryCells?: number[]
  focusBoundaries?: string[]
  links?: ResolutionStepLink[]
  soundCue?: SoundCue | null
}

export interface ResolutionRecorder {
  push: (state: RoomState, input: ResolutionStepInput) => void
  finalize: () => ResolutionSequence | null
  count: () => number
}

let sequenceCounter = 0

export function captureResolutionSnapshot(state: RoomState): ResolutionStepSnapshot {
  const boundaries: Record<string, BoundaryStatus> = {}
  for (const [key, bnd] of Object.entries(state.boundaries)) {
    boundaries[key] = bnd.status
  }

  return {
    hazards: { ...state.hazards },
    boundaries,
    hotSpots: state.hotSpots.slice(),
    hotSpotReserve: state.hotSpotReserve ?? 0,
    hazmatCells: state.hazmatCells.slice(),
    victims: state.victims.map((v) => ({
      id: v.id,
      status: v.status,
      location: v.location,
      carriedBy: v.carriedBy,
      ledBy: v.ledBy ?? null,
    })),
    players: state.players.map((p) => ({
      id: p.id,
      location: p.location,
      carriedVictimId: p.carriedVictimId,
      ledVictimId: p.ledVictimId ?? null,
      carriedHazmat: Boolean(p.carriedHazmat),
      carryingLadder: Boolean(p.carryingLadder),
      inLobby: Boolean(p.inLobby),
      knockedDown: Boolean(p.knockedDown),
    })),
    destroyedElevators: (state.destroyedElevators ?? []).slice(),
    ladders: (state.ladders ?? []).slice(),
  }
}

export function applyResolutionSnapshot(
  baseRoom: RoomState,
  snapshot: ResolutionStepSnapshot,
): RoomState {
  const boundaries: Record<string, Boundary> = {}
  for (const [key, bnd] of Object.entries(baseRoom.boundaries)) {
    const status = snapshot.boundaries[key]
    boundaries[key] = status !== undefined && status !== bnd.status ? { ...bnd, status } : bnd
  }

  const victimMap = new Map(snapshot.victims.map((v) => [v.id, v]))
  const victims = baseRoom.victims.map((v) => {
    const sv = victimMap.get(v.id)
    if (!sv) return v
    return {
      ...v,
      status: sv.status,
      location: sv.location,
      carriedBy: sv.carriedBy,
      ledBy: sv.ledBy,
    }
  })

  const playerMap = new Map(snapshot.players.map((p) => [p.id, p]))
  const players = baseRoom.players.map((p) => {
    const sp = playerMap.get(p.id)
    if (!sp) return p
    return {
      ...p,
      location: sp.location,
      carriedVictimId: sp.carriedVictimId,
      ledVictimId: sp.ledVictimId,
      carriedHazmat: sp.carriedHazmat,
      carryingLadder: sp.carryingLadder ?? Boolean(p.carryingLadder),
      inLobby: sp.inLobby,
      knockedDown: sp.knockedDown,
    }
  })

  return {
    ...baseRoom,
    hazards: snapshot.hazards,
    boundaries,
    hotSpots: snapshot.hotSpots,
    hotSpotReserve: snapshot.hotSpotReserve,
    hazmatCells: snapshot.hazmatCells,
    victims,
    players,
    destroyedElevators: snapshot.destroyedElevators,
    ladders: snapshot.ladders ? snapshot.ladders.slice() : (baseRoom.ladders ?? []).slice(),
  }
}

export function createResolutionRecorder(
  kind: 'setup' | 'turn_resolution',
  turnNumber: number,
  seed?: string,
): ResolutionRecorder {
  const seqId = seed ?? `${kind}-${turnNumber}-${Date.now()}-${++sequenceCounter}`
  const steps: ResolutionStep[] = []

  return {
    push(state: RoomState, input: ResolutionStepInput) {
      steps.push({
        id: `${seqId}-s${steps.length + 1}`,
        phase: input.phase,
        title: input.title,
        narration: input.narration,
        severity: input.severity,
        focusCells: Array.from(new Set(input.focusCells)),
        secondaryCells: input.secondaryCells ? Array.from(new Set(input.secondaryCells)) : undefined,
        focusBoundaries: input.focusBoundaries ? Array.from(new Set(input.focusBoundaries)) : undefined,
        links: input.links && input.links.length > 0 ? input.links : undefined,
        soundCue: input.soundCue ?? null,
        snapshot: captureResolutionSnapshot(state),
      })
    },
    finalize() {
      if (steps.length === 0) return null
      return {
        id: seqId,
        kind,
        turnNumber,
        steps,
      }
    },
    count() {
      return steps.length
    },
  }
}

export interface StepHighlightOverlay {
  phase: ResolutionStepPhase
  severity: EventSeverity
  focusCells: number[]
  secondaryCells: number[]
  focusBoundaries: string[]
  links: ResolutionStepLink[]
}

export function toStepHighlight(step: ResolutionStep | null): StepHighlightOverlay | null {
  if (!step) return null
  return {
    phase: step.phase,
    severity: step.severity,
    focusCells: step.focusCells,
    secondaryCells: step.secondaryCells ?? [],
    focusBoundaries: step.focusBoundaries ?? [],
    links: step.links ?? [],
  }
}

export function isExplosivePhase(phase: ResolutionStepPhase): boolean {
  return (
    phase === 'explosion' ||
    phase === 'setup_explosion' ||
    phase === 'hazmat_blast' ||
    phase === 'elevator_destroyed'
  )
}

export function getStepCellBadgeLabel(phase: ResolutionStepPhase): string | null {
  switch (phase) {
    case 'explosion':
    case 'setup_explosion':
      return 'BLAST'
    case 'elevator_destroyed':
      return 'SHAFT'
    case 'hazmat_blast':
      return 'HAZMAT'
    case 'flashover':
      return 'FLASH'
    case 'flare_up':
      return 'FLARE'
    case 'hotspot_placed':
    case 'setup_hotspot':
      return 'HOT'
    case 'ignite':
    case 'setup_fire':
      return 'IGNITE'
    case 'smoke':
      return 'SMOKE'
    case 'knockdown':
      return 'DOWN'
    case 'victim_lost':
      return 'LOST'
    case 'false_alarm':
      return 'FALSE'
    case 'poi_spawn':
    case 'poi_redirect':
    case 'setup_poi':
      return 'POI'
    case 'fire_roll':
      return 'ROLL'
    default:
      return null
  }
}

export type FirePhaseChipKind =
  | 'explosion'
  | 'hazmat_blast'
  | 'elevator_destroyed'
  | 'knockdown'
  | 'victim_lost'
  | 'flashover'
  | 'flare_up'
  | 'ignite'
  | 'false_alarm'
  | 'smoke'
  | 'hotspot_placed'
  | 'poi'

export interface FirePhaseEventChip {
  kind: FirePhaseChipKind
  label: string
  pluralLabel: string
  count: number
  cells: number[]
  phases: ResolutionStepPhase[]
  severity: EventSeverity
}

export interface FirePhaseSummary {
  turnNumber: number
  totalEvents: number
  hasExplosion: boolean
  chips: FirePhaseEventChip[]
  headline: string
}

const CHIP_CONFIG: Record<
  FirePhaseChipKind,
  {
    label: string
    pluralLabel: string
    severity: EventSeverity
    order: number
    phases: ResolutionStepPhase[]
  }
> = {
  explosion: {
    label: 'Explosion',
    pluralLabel: 'Explosions',
    severity: 'danger',
    order: 1,
    phases: ['explosion', 'setup_explosion'],
  },
  hazmat_blast: {
    label: 'Hazmat Blast',
    pluralLabel: 'Hazmat Blasts',
    severity: 'danger',
    order: 2,
    phases: ['hazmat_blast'],
  },
  elevator_destroyed: {
    label: 'Shaft Destroyed',
    pluralLabel: 'Shafts Destroyed',
    severity: 'danger',
    order: 3,
    phases: ['elevator_destroyed'],
  },
  knockdown: {
    label: 'Knockdown',
    pluralLabel: 'Knockdowns',
    severity: 'danger',
    order: 4,
    phases: ['knockdown'],
  },
  victim_lost: {
    label: 'Victim Lost',
    pluralLabel: 'Victims Lost',
    severity: 'danger',
    order: 5,
    phases: ['victim_lost'],
  },
  flashover: {
    label: 'Flashover',
    pluralLabel: 'Flashovers',
    severity: 'warning',
    order: 6,
    phases: ['flashover'],
  },
  flare_up: {
    label: 'Flare-Up',
    pluralLabel: 'Flare-Ups',
    severity: 'warning',
    order: 7,
    phases: ['flare_up'],
  },
  ignite: {
    label: 'Ignited',
    pluralLabel: 'Ignited',
    severity: 'warning',
    order: 8,
    phases: ['ignite', 'setup_fire'],
  },
  false_alarm: {
    label: 'False Alarm',
    pluralLabel: 'False Alarms',
    severity: 'warning',
    order: 9,
    phases: ['false_alarm'],
  },
  hotspot_placed: {
    label: 'Hot Spot',
    pluralLabel: 'Hot Spots',
    severity: 'warning',
    order: 10,
    phases: ['hotspot_placed', 'setup_hotspot'],
  },
  smoke: {
    label: 'Smoke',
    pluralLabel: 'Smoke',
    severity: 'info',
    order: 11,
    phases: ['smoke'],
  },
  poi: {
    label: 'POI',
    pluralLabel: 'POIs',
    severity: 'info',
    order: 12,
    phases: ['poi_spawn', 'poi_redirect', 'setup_poi'],
  },
}

const PHASE_TO_CHIP: Partial<Record<ResolutionStepPhase, FirePhaseChipKind>> = {
  explosion: 'explosion',
  setup_explosion: 'explosion',
  hazmat_blast: 'hazmat_blast',
  elevator_destroyed: 'elevator_destroyed',
  knockdown: 'knockdown',
  victim_lost: 'victim_lost',
  flashover: 'flashover',
  flare_up: 'flare_up',
  ignite: 'ignite',
  setup_fire: 'ignite',
  false_alarm: 'false_alarm',
  hotspot_placed: 'hotspot_placed',
  setup_hotspot: 'hotspot_placed',
  smoke: 'smoke',
  poi_spawn: 'poi',
  poi_redirect: 'poi',
  setup_poi: 'poi',
}

export function summarizeFirePhase(
  sequence: ResolutionSequence | null | undefined,
): FirePhaseSummary {
  if (!sequence) {
    return {
      turnNumber: 0,
      totalEvents: 0,
      hasExplosion: false,
      chips: [],
      headline: 'No hazard events triggered.',
    }
  }

  const buckets = new Map<FirePhaseChipKind, { count: number; cells: Set<number> }>()
  let hasExplosion = false

  for (const step of sequence.steps) {
    if (isExplosivePhase(step.phase)) {
      hasExplosion = true
    }
    const kind = PHASE_TO_CHIP[step.phase]
    if (!kind) continue
    let entry = buckets.get(kind)
    if (!entry) {
      entry = { count: 0, cells: new Set<number>() }
      buckets.set(kind, entry)
    }
    entry.count += 1
    for (const c of step.focusCells) {
      entry.cells.add(c)
    }
  }

  const chips: FirePhaseEventChip[] = Array.from(buckets.entries())
    .sort((a, b) => CHIP_CONFIG[a[0]].order - CHIP_CONFIG[b[0]].order)
    .map(([kind, data]) => {
      const cfg = CHIP_CONFIG[kind]
      return {
        kind,
        label: cfg.label,
        pluralLabel: cfg.pluralLabel,
        count: data.count,
        cells: Array.from(data.cells),
        phases: cfg.phases,
        severity: cfg.severity,
      }
    })

  const totalEvents = chips.reduce((sum, chip) => sum + chip.count, 0)
  const headline =
    totalEvents === 0
      ? 'Quiet turn — no new hazards spread.'
      : hasExplosion
        ? 'Explosion triggered during the Fire Phase.'
        : chips.some((c) => c.kind === 'knockdown' || c.kind === 'victim_lost')
          ? 'Casualties or knockdowns occurred this phase.'
          : chips.some((c) => c.kind === 'flashover' || c.kind === 'flare_up')
            ? 'Fire intensified across the building.'
            : chips.some((c) => c.kind === 'ignite')
              ? 'New flames ignited during fire advance.'
              : 'Hazards shifted during the Fire Phase.'

  return {
    turnNumber: sequence.turnNumber,
    totalEvents,
    hasExplosion,
    chips,
    headline,
  }
}

export interface PoiPhaseAnnouncementInfo {
  subtitle: string
  spawnedCount: number
  redirectedCount: number
}

export function buildPoiPhaseAnnouncement(
  sequence: ResolutionSequence | null | undefined,
  room: Pick<RoomState, 'victims' | 'scenarios'>,
): PoiPhaseAnnouncementInfo {
  const isSaveStructure = (room.scenarios ?? []).includes('save_structure')
  if (isSaveStructure) {
    return {
      subtitle: 'POIs disabled in Save the Structure',
      spawnedCount: 0,
      redirectedCount: 0,
    }
  }

  const steps = sequence?.steps ?? []
  const spawnedCount = steps.filter(
    (s) => s.phase === 'poi_spawn' || s.phase === 'poi_redirect',
  ).length
  const redirectedCount = steps.filter((s) => s.phase === 'poi_redirect').length

  if (spawnedCount > 0) {
    const noun = spawnedCount === 1 ? 'new POI placed' : 'new POIs placed'
    const redirectNote =
      redirectedCount > 0
        ? ` (${redirectedCount} redirected away from hazard)`
        : ''
    return {
      subtitle: `${spawnedCount} ${noun}${redirectNote}`,
      spawnedCount,
      redirectedCount,
    }
  }

  const activeUnrevealed = room.victims.filter((v) => v.status === 'unrevealed').length
  const remainingHidden = room.victims.filter((v) => v.status === 'hidden').length
  if (remainingHidden === 0) {
    return {
      subtitle: 'No unrevealed POIs left in supply',
      spawnedCount: 0,
      redirectedCount: 0,
    }
  }
  if (activeUnrevealed >= 3) {
    return {
      subtitle: 'All 3 POIs active — none needed',
      spawnedCount: 0,
      redirectedCount: 0,
    }
  }

  return {
    subtitle: 'No new POIs needed',
    spawnedCount: 0,
    redirectedCount: 0,
  }
}


