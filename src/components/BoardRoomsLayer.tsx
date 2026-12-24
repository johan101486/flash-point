import { useState } from 'react'
import { BOARD_COLS, BOARD_ROWS } from '@/shared/constants'
import type { MapId } from '@/shared/types'

export interface RoomZone {
  id: string
  label: string
  row: number
  col: number
  rowSpan: number
  colSpan: number
  src?: string
  fallbackStyle:
    | 'wood-honey'
    | 'wood-oak'
    | 'wood-walnut'
    | 'wood-coastal'
    | 'wood-mahogany'
    | 'tile-blue'
    | 'tile-coastal-blue'
    | 'tile-terracotta'
    | 'tile-checker-cream'
    | 'tile-stone'
    | 'tile-coastal-stone'
    | 'carpet-slate'
    | 'carpet-indigo'
    | 'carpet-sage'
    | 'carpet-exec'
    | 'elevator-shaft'
}

export const RANCH_ROOM_ZONES: readonly RoomZone[] = [
  { id: 'living', label: 'Living Room', row: 1, col: 1, rowSpan: 2, colSpan: 3, src: '/images/rooms/living.jpg', fallbackStyle: 'wood-honey' },
  { id: 'utility', label: 'Utility Closet', row: 1, col: 4, rowSpan: 1, colSpan: 2, src: '/images/ranch/utility.jpg', fallbackStyle: 'tile-stone' },
  { id: 'bathroom', label: 'Bathroom', row: 2, col: 4, rowSpan: 2, colSpan: 2, src: '/images/rooms/bathroom.jpg', fallbackStyle: 'tile-blue' },
  { id: 'master', label: 'Master Bedroom', row: 1, col: 6, rowSpan: 3, colSpan: 3, src: '/images/ranch/master.jpg', fallbackStyle: 'wood-oak' },
  { id: 'dining', label: 'Dining Room', row: 3, col: 1, rowSpan: 2, colSpan: 2, src: '/images/rooms/dining.jpg', fallbackStyle: 'wood-honey' },
  { id: 'bridge', label: 'Dining & Hallway', row: 3, col: 3, rowSpan: 1, colSpan: 1, src: '/images/ranch/hallway.jpg', fallbackStyle: 'wood-honey' },
  { id: 'hallway', label: 'Central Hallway', row: 4, col: 3, rowSpan: 1, colSpan: 4, src: '/images/ranch/hallway.jpg', fallbackStyle: 'wood-honey' },
  { id: 'kitchen', label: 'Kitchen', row: 5, col: 1, rowSpan: 2, colSpan: 3, src: '/images/ranch/kitchen.jpg', fallbackStyle: 'tile-terracotta' },
  { id: 'child', label: "Child's Bedroom", row: 5, col: 4, rowSpan: 2, colSpan: 3, src: '/images/ranch/child.jpg', fallbackStyle: 'wood-oak' },
  { id: 'youth', label: 'Youth Bedroom', row: 4, col: 7, rowSpan: 3, colSpan: 2, src: '/images/ranch/youth.jpg', fallbackStyle: 'wood-walnut' },
] as const

export const ROOM_ZONES: readonly RoomZone[] = RANCH_ROOM_ZONES

export const BEACH_ROOM_ZONES: readonly RoomZone[] = [
  { id: 'living', label: 'Living Room', row: 1, col: 1, rowSpan: 2, colSpan: 3, src: '/images/beach/living.jpg', fallbackStyle: 'wood-coastal' },
  { id: 'bathroom', label: 'Bathroom', row: 1, col: 4, rowSpan: 2, colSpan: 2, src: '/images/beach/bathroom.jpg', fallbackStyle: 'tile-coastal-blue' },
  { id: 'kitchen', label: 'Kitchen', row: 1, col: 6, rowSpan: 2, colSpan: 3, src: '/images/beach/kitchen.jpg', fallbackStyle: 'tile-checker-cream' },
  { id: 'dining', label: 'Dining & Entry', row: 3, col: 1, rowSpan: 2, colSpan: 2, src: '/images/beach/dining.jpg', fallbackStyle: 'wood-coastal' },
  { id: 'hallway', label: 'Central Hallway', row: 3, col: 3, rowSpan: 2, colSpan: 4, src: '/images/beach/hallway.jpg', fallbackStyle: 'wood-coastal' },
  { id: 'office', label: 'Home Office', row: 3, col: 7, rowSpan: 2, colSpan: 2, src: '/images/beach/office.jpg', fallbackStyle: 'wood-coastal' },
  { id: 'family', label: 'Family Room & Patio Entry', row: 5, col: 1, rowSpan: 2, colSpan: 5, src: '/images/beach/family.jpg', fallbackStyle: 'wood-coastal' },
  { id: 'bedroom', label: 'Bedroom', row: 5, col: 6, rowSpan: 2, colSpan: 2, src: '/images/beach/bedroom.jpg', fallbackStyle: 'wood-coastal' },
  { id: 'utility', label: 'Laundry & Utility Closet', row: 5, col: 8, rowSpan: 2, colSpan: 1, src: '/images/beach/utility.jpg', fallbackStyle: 'tile-coastal-stone' },
] as const

export const BROWNSTONE_ROOM_ZONES: readonly RoomZone[] = [
  { id: 'n-kitchen', label: 'North Kitchen & Dining', row: 1, col: 1, rowSpan: 3, colSpan: 3, fallbackStyle: 'wood-mahogany' },
  { id: 'n-bath', label: 'North Bathroom', row: 1, col: 4, rowSpan: 2, colSpan: 2, fallbackStyle: 'tile-coastal-blue' },
  { id: 'n-hall', label: 'North Hallway', row: 3, col: 4, rowSpan: 1, colSpan: 2, fallbackStyle: 'wood-honey' },
  { id: 'n-bed', label: 'North Bedroom', row: 1, col: 6, rowSpan: 3, colSpan: 3, fallbackStyle: 'wood-oak' },
  { id: 's-kitchen', label: 'South Kitchen & Dining', row: 4, col: 1, rowSpan: 3, colSpan: 3, fallbackStyle: 'tile-terracotta' },
  { id: 's-hall', label: 'South Hallway', row: 4, col: 4, rowSpan: 1, colSpan: 2, fallbackStyle: 'wood-honey' },
  { id: 's-bath', label: 'South Bathroom', row: 5, col: 4, rowSpan: 2, colSpan: 2, fallbackStyle: 'tile-blue' },
  { id: 's-bed', label: 'South Bedroom', row: 4, col: 6, rowSpan: 3, colSpan: 3, fallbackStyle: 'wood-walnut' },
] as const

export const HIGHRISE_ROOM_ZONES: readonly RoomZone[] = [
  { id: 'n-offices', label: 'North Offices', row: 1, col: 1, rowSpan: 3, colSpan: 3, fallbackStyle: 'carpet-slate' },
  { id: 'n-restroom', label: 'North Restroom', row: 2, col: 4, rowSpan: 2, colSpan: 1, fallbackStyle: 'tile-stone' },
  { id: 'n-lobby-top', label: 'North Lobby Hall', row: 1, col: 4, rowSpan: 1, colSpan: 3, fallbackStyle: 'tile-checker-cream' },
  { id: 'n-lobby-side', label: 'Elevator Lobby', row: 2, col: 6, rowSpan: 2, colSpan: 1, fallbackStyle: 'tile-checker-cream' },
  { id: 'elevators', label: 'Elevator Shaft', row: 2, col: 5, rowSpan: 2, colSpan: 1, fallbackStyle: 'elevator-shaft' },
  { id: 'n-cubicles', label: 'North East Cubicles', row: 1, col: 7, rowSpan: 3, colSpan: 2, fallbackStyle: 'carpet-indigo' },
  { id: 's-lounge', label: 'South Offices & Lounge', row: 4, col: 1, rowSpan: 3, colSpan: 3, fallbackStyle: 'carpet-sage' },
  { id: 's-hall', label: 'South Hallway', row: 4, col: 4, rowSpan: 1, colSpan: 3, fallbackStyle: 'tile-checker-cream' },
  { id: 'exec-office', label: 'Executive Office', row: 5, col: 4, rowSpan: 2, colSpan: 3, fallbackStyle: 'carpet-exec' },
  { id: 's-cubicles', label: 'South East Cubicles', row: 4, col: 7, rowSpan: 3, colSpan: 2, fallbackStyle: 'carpet-slate' },
] as const

export function getRoomZonesForMap(mapId: MapId = 'classic'): readonly RoomZone[] {
  switch (mapId) {
    case 'beach':
      return BEACH_ROOM_ZONES
    case 'brownstone':
      return BROWNSTONE_ROOM_ZONES
    case 'highrise':
      return HIGHRISE_ROOM_ZONES
    default:
      return RANCH_ROOM_ZONES
  }
}

export function getRoomLabelForCell(row: number, col: number, mapId: MapId = 'classic'): string | undefined {
  const zones = getRoomZonesForMap(mapId)
  return zones.find(
    (z) => row >= z.row && row < z.row + z.rowSpan && col >= z.col && col < z.col + z.colSpan,
  )?.label
}

function zoneBoxStyle(zone: Pick<RoomZone, 'row' | 'col' | 'rowSpan' | 'colSpan'>) {
  return {
    left: `${(zone.col / BOARD_COLS) * 100}%`,
    top: `${(zone.row / BOARD_ROWS) * 100}%`,
    width: `${(zone.colSpan / BOARD_COLS) * 100}%`,
    height: `${(zone.rowSpan / BOARD_ROWS) * 100}%`,
  }
}

function FallbackTexture({ style }: { style: RoomZone['fallbackStyle'] }) {
  switch (style) {
    case 'wood-honey':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#b37b45',
            backgroundImage:
              'repeating-linear-gradient(180deg, rgba(84,48,18,0.22) 0px, rgba(84,48,18,0.22) 1px, transparent 1px, transparent 14px)',
          }}
        />
      )
    case 'wood-oak':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#9d6c3f',
            backgroundImage:
              'repeating-linear-gradient(180deg, rgba(60,34,14,0.26) 0px, rgba(60,34,14,0.26) 1px, transparent 1px, transparent 14px)',
          }}
        />
      )
    case 'wood-walnut':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#815636',
            backgroundImage:
              'repeating-linear-gradient(180deg, rgba(42,24,10,0.3) 0px, rgba(42,24,10,0.3) 1px, transparent 1px, transparent 13px)',
          }}
        />
      )
    case 'wood-coastal':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#c99759',
            backgroundImage:
              'repeating-linear-gradient(180deg, rgba(120,76,34,0.22) 0px, rgba(120,76,34,0.22) 1px, rgba(255,235,204,0.12) 1px, rgba(255,235,204,0.12) 3px, transparent 3px, transparent 14px)',
          }}
        />
      )
    case 'tile-blue':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#3b7bb8',
            backgroundImage:
              'linear-gradient(rgba(226,240,255,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(226,240,255,0.35) 1px, transparent 1px)',
            backgroundSize: '14px 14px',
          }}
        />
      )
    case 'tile-coastal-blue':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#5da5de',
            backgroundImage:
              'linear-gradient(rgba(235,248,255,0.45) 1px, transparent 1px), linear-gradient(90deg, rgba(235,248,255,0.45) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        />
      )
    case 'tile-terracotta':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#d9b793',
            backgroundImage:
              'conic-gradient(#c68d63 90deg, #e5cfaa 90deg 180deg, #c68d63 180deg 270deg, #e5cfaa 270deg)',
            backgroundSize: '28px 28px',
          }}
        />
      )
    case 'tile-checker-cream':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#ebe2d4',
            backgroundImage:
              'conic-gradient(#dfd3c0 90deg, #f3ece0 90deg 180deg, #dfd3c0 180deg 270deg, #f3ece0 270deg)',
            backgroundSize: '24px 24px',
          }}
        />
      )
    case 'tile-stone':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#adb5bd',
            backgroundImage:
              'linear-gradient(rgba(71,85,105,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(71,85,105,0.22) 1px, transparent 1px)',
            backgroundSize: '18px 18px',
          }}
        />
      )
    case 'tile-coastal-stone':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#c7cfd8',
            backgroundImage:
              'linear-gradient(rgba(100,116,139,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(100,116,139,0.22) 1px, transparent 1px)',
            backgroundSize: '16px 16px',
          }}
        />
      )
    case 'wood-mahogany':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#8d5336',
            backgroundImage:
              'repeating-linear-gradient(180deg, rgba(50,24,10,0.28) 0px, rgba(50,24,10,0.28) 1px, transparent 1px, transparent 12px)',
          }}
        />
      )
    case 'carpet-slate':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#6d7a89',
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(rgba(15,23,42,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.14) 1px, transparent 1px)',
            backgroundSize: '8px 8px, 32px 32px, 32px 32px',
          }}
        />
      )
    case 'carpet-indigo':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#647087',
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.07) 1px, transparent 1px), linear-gradient(rgba(30,41,59,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(30,41,59,0.16) 1px, transparent 1px)',
            backgroundSize: '8px 8px, 28px 28px, 28px 28px',
          }}
        />
      )
    case 'carpet-sage':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#7a8a7e',
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(rgba(30,41,59,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(30,41,59,0.14) 1px, transparent 1px)',
            backgroundSize: '8px 8px, 32px 32px, 32px 32px',
          }}
        />
      )
    case 'carpet-exec':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#8d6c53',
            backgroundImage:
              'repeating-linear-gradient(135deg, rgba(50,28,14,0.16) 0px, rgba(50,28,14,0.16) 2px, transparent 2px, transparent 14px)',
          }}
        />
      )
    case 'elevator-shaft':
      return (
        <div
          className="h-full w-full border-2 border-slate-900"
          style={{
            backgroundColor: '#334155',
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(15,23,42,0.55) 0px, rgba(15,23,42,0.55) 6px, rgba(71,85,105,0.35) 6px, rgba(71,85,105,0.35) 12px)',
          }}
        />
      )
  }
}

interface FoliagePlacement {
  id: string
  src: string
  left: string
  top: string
  width: string
  height?: string
  rotate?: number
  opacity?: number
}

const FOLIAGE_PLACEMENTS: readonly FoliagePlacement[] = [
  // 4 trimmed boxwood L-hedges framing the yard corners
  { id: 'hc-tl', src: '/images/outdoor/hedge-corner.png', left: '0.4%', top: '0.5%', width: '10.2%' },
  { id: 'hc-tr', src: '/images/outdoor/hedge-corner.png', left: '89.4%', top: '0.5%', width: '10.2%', rotate: 90 },
  { id: 'hc-br', src: '/images/outdoor/hedge-corner.png', left: '89.4%', top: '86.8%', width: '10.2%', rotate: 180 },
  { id: 'hc-bl', src: '/images/outdoor/hedge-corner.png', left: '0.4%', top: '86.8%', width: '10.2%', rotate: 270 },

  // 4 flowering hedge strips along quiet outer edges between corners and entry paths
  { id: 'hs-n', src: '/images/outdoor/hedge-strip.png', left: '19.5%', top: '0.6%', width: '16.5%' },
  { id: 'hs-s', src: '/images/outdoor/hedge-strip.png', left: '59.5%', top: '94.3%', width: '16.5%' },
  { id: 'hs-w', src: '/images/outdoor/hedge-strip.png', left: '-4.9%', top: '67.5%', width: '15.2%', rotate: 90 },
  { id: 'hs-e', src: '/images/outdoor/hedge-strip.png', left: '89.7%', top: '26.5%', width: '15.2%', rotate: -90 },

  // 6 rounded berry shrubs flanking the walkways and outer lawn pockets
  { id: 'sh-n1', src: '/images/outdoor/shrub.png', left: '50.5%', top: '1.2%', width: '5.6%' },
  { id: 'sh-n2', src: '/images/outdoor/shrub.png', left: '72.6%', top: '1.2%', width: '5.6%' },
  { id: 'sh-s1', src: '/images/outdoor/shrub.png', left: '19.2%', top: '91.6%', width: '5.6%' },
  { id: 'sh-s2', src: '/images/outdoor/shrub.png', left: '43.4%', top: '91.6%', width: '5.6%' },
  { id: 'sh-w', src: '/images/outdoor/shrub.png', left: '1.2%', top: '21.8%', width: '5.6%' },
  { id: 'sh-e', src: '/images/outdoor/shrub.png', left: '93.2%', top: '71.8%', width: '5.6%' },

  // 3 airy deciduous tree canopies anchoring outer corners with gentle overhang
  { id: 'tr-tl', src: '/images/outdoor/tree.png', left: '-2.6%', top: '-3.2%', width: '11.4%', opacity: 0.94 },
  { id: 'tr-bl', src: '/images/outdoor/tree.png', left: '-2.8%', top: '89.6%', width: '11.2%', rotate: 115, opacity: 0.94 },
  { id: 'tr-br', src: '/images/outdoor/tree.png', left: '91.4%', top: '89.4%', width: '11.4%', rotate: 220, opacity: 0.94 },
] as const

function FoliageSprite({ item }: { item: FoliagePlacement }) {
  const [failed, setFailed] = useState(false)
  if (failed) return null

  return (
    <img
      src={item.src}
      alt=""
      aria-hidden="true"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="pointer-events-none absolute select-none drop-shadow-[2px_3px_4px_rgba(15,23,42,0.42)]"
      style={{
        left: item.left,
        top: item.top,
        width: item.width,
        height: item.height,
        opacity: item.opacity ?? 1,
        transform: item.rotate ? `rotate(${item.rotate}deg)` : undefined,
      }}
    />
  )
}

const PAVER_TILE_STYLE = {
  backgroundColor: '#90959b',
  backgroundImage: "url('/images/outdoor/pavers.jpg')",
  backgroundRepeat: 'repeat' as const,
  backgroundSize: '84px 84px',
}

/** Modular painted lawn, stone paver walkways, foundation curb, and transparent foliage cutouts. */
function ExteriorYardLayer() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden brightness-[0.9] saturate-[0.86]"
      aria-hidden="true"
    >
      {/* Seamless mowed meadow grass tile covering the entire yard */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '#67943e',
          backgroundImage:
            "url('/images/outdoor/lawn.jpg'), repeating-linear-gradient(90deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.04) 10%, rgba(0,0,0,0.04) 10%, rgba(0,0,0,0.04) 20%)",
          backgroundRepeat: 'repeat',
          backgroundSize: '180px 180px, 100% 100%',
        }}
      />

      {/* Subtle outer stone curb border around all 4 outer edges */}
      <div className="absolute inset-x-0 top-0 h-[1.8%] border-b border-stone-700/60" style={PAVER_TILE_STYLE} />
      <div className="absolute inset-x-0 bottom-0 h-[1.8%] border-t border-stone-700/60" style={PAVER_TILE_STYLE} />
      <div className="absolute inset-y-0 left-0 w-[1.4%] border-r border-stone-700/60" style={PAVER_TILE_STYLE} />
      <div className="absolute inset-y-0 right-0 w-[1.4%] border-l border-stone-700/60" style={PAVER_TILE_STYLE} />

      {/* Stone paver foundation apron hugging the house exterior walls */}
      <div
        className="absolute rounded-[3px] border border-stone-700/65 shadow-sm"
        style={{
          left: '8.5%',
          top: '10.6%',
          width: '83%',
          height: '78.8%',
          ...PAVER_TILE_STYLE,
        }}
      />

      {/* Dedicated stone paver walkways extending straight out from the 2 Ranch House exterior doors */}
      {/* West door (cell 30) */}
      <div
        className="absolute border-y border-stone-700/65"
        style={{ left: '0%', top: '38.75%', width: '10.2%', height: '10%', ...PAVER_TILE_STYLE }}
      />
      {/* South door (cell 73) */}
      <div
        className="absolute border-x border-stone-700/65"
        style={{ left: '31%', top: '87.4%', width: '8%', height: '12.6%', ...PAVER_TILE_STYLE }}
      />

      {/* Grounded cast shadow around the house roofline/exterior walls */}
      <div
        className="absolute bg-slate-950/38"
        style={{ left: '9.8%', top: '12.3%', width: '80.8%', height: '75.8%' }}
      />

      {/* Balanced transparent foliage sprites (hedges, berry shrubs, layered trees) */}
      {FOLIAGE_PLACEMENTS.map((item) => (
        <FoliageSprite key={item.id} item={item} />
      ))}
    </div>
  )
}

const BOARDWALK_TILE_STYLE = {
  backgroundColor: '#b99b76',
  backgroundImage: "url('/images/beach/boardwalk.jpg')",
  backgroundRepeat: 'repeat' as const,
  backgroundSize: '96px 96px',
}

function DuneGrassTuft({
  left,
  top,
  rotate = 0,
  scale = 1,
}: {
  left: string
  top: string
  rotate?: number
  scale?: number
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className="pointer-events-none absolute h-[6.2%] w-[5%] drop-shadow-[1px_2px_2px_rgba(78,56,28,0.3)]"
      style={{
        left,
        top,
        transform: `rotate(${rotate}deg) scale(${scale})`,
      }}
      aria-hidden="true"
    >
      <path d="M32 34 C24 22, 16 14, 10 8" stroke="#6f8b52" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <path d="M32 34 C20 28, 12 28, 4 30" stroke="#7f9b5e" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M32 34 C28 18, 28 10, 32 3" stroke="#85a163" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M32 34 C40 20, 46 12, 54 7" stroke="#6c874e" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <path d="M32 34 C44 28, 52 28, 60 32" stroke="#8ea96d" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M32 34 C38 42, 46 48, 54 54" stroke="#6b864d" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M32 34 C26 44, 18 50, 12 56" stroke="#7a9558" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M32 34 C34 46, 33 54, 30 60" stroke="#90aa70" strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <circle cx="32" cy="34" r="3.6" fill="#5e7644" />
    </svg>
  )
}

/** Modular sandy beach dunes, weathered cedar boardwalk apron & walkways, and dune grass tufts. */
function BeachExteriorLayer() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden brightness-[0.92] saturate-[0.9]"
      aria-hidden="true"
    >
      {/* Seamless warm coastal sand dune tile */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '#dbc69f',
          backgroundImage:
            "url('/images/beach/sand.jpg'), radial-gradient(ellipse at 18% 12%, rgba(255,248,232,0.22) 0%, transparent 45%), radial-gradient(ellipse at 86% 88%, rgba(168,132,84,0.18) 0%, transparent 48%)",
          backgroundRepeat: 'repeat, no-repeat, no-repeat',
          backgroundSize: '180px 180px, 100% 100%, 100% 100%',
        }}
      />

      {/* Crisp weathered boardwalk perimeter trim framing the outer edges */}
      <div className="absolute inset-x-0 top-0 h-[1.8%] border-b border-amber-950/35" style={BOARDWALK_TILE_STYLE} />
      <div className="absolute inset-x-0 bottom-0 h-[1.8%] border-t border-amber-950/35" style={BOARDWALK_TILE_STYLE} />
      <div className="absolute inset-y-0 left-0 w-[1.4%] border-r border-amber-950/35" style={BOARDWALK_TILE_STYLE} />
      <div className="absolute inset-y-0 right-0 w-[1.4%] border-l border-amber-950/35" style={BOARDWALK_TILE_STYLE} />

      {/* Bleached cedar boardwalk foundation apron hugging the Beach House walls */}
      <div
        className="absolute rounded-[3px] border border-amber-950/45 shadow-sm"
        style={{
          left: '8.5%',
          top: '10.6%',
          width: '83%',
          height: '78.8%',
          ...BOARDWALK_TILE_STYLE,
        }}
      />

      {/* 4 Boardwalk entry walkways aligned to exterior doors (06, 30, 49, 73) */}
      <div
        className="absolute border-x border-amber-950/40"
        style={{ left: '61%', top: '0%', width: '8%', height: '12.6%', ...BOARDWALK_TILE_STYLE }}
      />
      <div
        className="absolute border-y border-amber-950/40"
        style={{ left: '0%', top: '38.75%', width: '10.2%', height: '10%', ...BOARDWALK_TILE_STYLE }}
      />
      <div
        className="absolute border-y border-amber-950/40"
        style={{ left: '89.8%', top: '51.25%', width: '10.2%', height: '10%', ...BOARDWALK_TILE_STYLE }}
      />
      <div
        className="absolute border-x border-amber-950/40"
        style={{ left: '31%', top: '87.4%', width: '8%', height: '12.6%', ...BOARDWALK_TILE_STYLE }}
      />

      {/* Grounded cast shadow around the beach house roofline */}
      <div
        className="absolute bg-amber-950/28"
        style={{ left: '9.8%', top: '12.3%', width: '80.8%', height: '75.8%' }}
      />

      {/* Subtle sea-oat / coastal dune grass tufts tucked into outer corners */}
      <DuneGrassTuft left="1.4%" top="1.4%" rotate={8} scale={1.08} />
      <DuneGrassTuft left="93.2%" top="1.6%" rotate={-14} scale={1.02} />
      <DuneGrassTuft left="1.2%" top="91.2%" rotate={22} scale={1.05} />
      <DuneGrassTuft left="93.4%" top="91.4%" rotate={-18} scale={1.1} />
      <DuneGrassTuft left="19.6%" top="1.8%" rotate={34} scale={0.78} />
      <DuneGrassTuft left="74.8%" top="92.2%" rotate={-28} scale={0.78} />
      <DuneGrassTuft left="93.8%" top="24.2%" rotate={16} scale={0.72} />
      <DuneGrassTuft left="1.6%" top="71.6%" rotate={-22} scale={0.74} />
    </div>
  )
}

/** Brownstone urban duplex: brick alley on west, concrete sidewalk on east, neighboring roofs north & south. */
function BrownstoneExteriorLayer() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Base city asphalt / concrete */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '#475569',
          backgroundImage:
            'linear-gradient(rgba(15,23,42,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.16) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* West brick back alley (column 0) */}
      <div
        className="absolute inset-y-0 left-0 border-r-2 border-stone-800/70"
        style={{
          width: `${(1 / BOARD_COLS) * 100}%`,
          backgroundColor: '#7c4d3e',
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(40,18,12,0.32) 0px, rgba(40,18,12,0.32) 1px, transparent 1px, transparent 10px), repeating-linear-gradient(90deg, rgba(255,220,200,0.08) 0px, rgba(255,220,200,0.08) 12px, transparent 12px, transparent 24px)',
        }}
      />

      {/* East front concrete sidewalk (column 9) */}
      <div
        className="absolute inset-y-0 right-0 border-l-2 border-stone-600/70"
        style={{
          width: `${(1 / BOARD_COLS) * 100}%`,
          backgroundColor: '#9ca3af',
          backgroundImage:
            'repeating-linear-gradient(180deg, rgba(55,65,81,0.32) 0px, rgba(55,65,81,0.32) 2px, transparent 2px, transparent 48px)',
        }}
      />

      {/* Neighboring apartment buildings north (row 0, cols 1-8) and south (row 7, cols 1-8) */}
      <div
        className="absolute border-b-4 border-slate-950"
        style={{
          left: `${(1 / BOARD_COLS) * 100}%`,
          top: '0%',
          width: `${(8 / BOARD_COLS) * 100}%`,
          height: `${(1 / BOARD_ROWS) * 100}%`,
          backgroundColor: '#334155',
          backgroundImage:
            'repeating-linear-gradient(-45deg, rgba(15,23,42,0.55) 0px, rgba(15,23,42,0.55) 8px, rgba(71,85,105,0.45) 8px, rgba(71,85,105,0.45) 16px)',
        }}
      />
      <div
        className="absolute border-t-4 border-slate-950"
        style={{
          left: `${(1 / BOARD_COLS) * 100}%`,
          bottom: '0%',
          width: `${(8 / BOARD_COLS) * 100}%`,
          height: `${(1 / BOARD_ROWS) * 100}%`,
          backgroundColor: '#334155',
          backgroundImage:
            'repeating-linear-gradient(-45deg, rgba(15,23,42,0.55) 0px, rgba(15,23,42,0.55) 8px, rgba(71,85,105,0.45) 8px, rgba(71,85,105,0.45) 16px)',
        }}
      />

      {/* Front stoop walkway markers on East side */}
      <div
        className="absolute border-y border-stone-500/70 bg-stone-400/80"
        style={{ left: '89.8%', top: '26%', width: '6.5%', height: '10.5%' }}
      />
      <div
        className="absolute border-y border-stone-500/70 bg-stone-400/80"
        style={{ left: '89.8%', top: '51%', width: '6.5%', height: '10.5%' }}
      />

      {/* Subtle shadow cast around duplex footprint */}
      <div
        className="absolute bg-slate-950/32"
        style={{ left: '9.8%', top: '12.3%', width: '80.8%', height: '75.8%' }}
      />
    </div>
  )
}

/** High Rise office floor: exterior rooftop setback ledge & surrounding dark urban skyline drop-off. */
function HighRiseExteriorLayer() {
  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Surrounding deep urban street canyon */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '#1e293b',
          backgroundImage:
            'linear-gradient(rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.12) 1px, transparent 1px)',
          backgroundSize: '36px 36px',
        }}
      />

      {/* Outer concrete parapet / aerial ladder perimeter */}
      <div
        className="absolute rounded-[2px] border border-slate-400/35"
        style={{
          left: '7.5%',
          top: '9.5%',
          width: '85%',
          height: '81%',
          backgroundColor: '#334155',
          backgroundImage:
            'linear-gradient(rgba(15,23,42,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.22) 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      {/* Dramatic building height shadow */}
      <div
        className="absolute bg-slate-950/55"
        style={{ left: '9.8%', top: '12.3%', width: '81.2%', height: '76.2%' }}
      />
    </div>
  )
}

function RoomTile({ zone }: { zone: RoomZone }) {
  const [failed, setFailed] = useState(false)

  return (
    <div style={zoneBoxStyle(zone)} className="pointer-events-none absolute overflow-hidden">
      {zone.src && !failed ? (
        <img
          src={zone.src}
          alt={zone.label}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <FallbackTexture style={zone.fallbackStyle} />
      )}
    </div>
  )
}

interface BoardRoomsLayerProps {
  mapId?: MapId
}

export default function BoardRoomsLayer({ mapId = 'classic' }: BoardRoomsLayerProps) {
  const isBeach = mapId === 'beach'
  const isBrownstone = mapId === 'brownstone'
  const isHighRise = mapId === 'highrise'
  const activeRooms = getRoomZonesForMap(mapId)

  return (
    <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
      {/* Layer 0 & 0.5: Map-matched exterior perimeter */}
      {isBeach ? (
        <BeachExteriorLayer />
      ) : isBrownstone ? (
        <BrownstoneExteriorLayer />
      ) : isHighRise ? (
        <HighRiseExteriorLayer />
      ) : (
        <ExteriorYardLayer />
      )}

      {/* Layer 1: Painted / textured top-down rooms softened slightly for token & hazard clarity */}
      <div className="absolute inset-0 brightness-[0.9] saturate-[0.88]">
        {activeRooms.map((zone) => (
          <RoomTile key={`${mapId}-${zone.id}`} zone={zone} />
        ))}
      </div>

      {/* Measured ambient house interior wash */}
      <div
        className="pointer-events-none absolute"
        style={{
          left: `${(1 / BOARD_COLS) * 100}%`,
          top: `${(1 / BOARD_ROWS) * 100}%`,
          width: `${(8 / BOARD_COLS) * 100}%`,
          height: `${(6 / BOARD_ROWS) * 100}%`,
          background: isHighRise
            ? 'radial-gradient(ellipse at center, rgba(15,23,42,0.06) 0%, rgba(15,23,42,0.28) 100%)'
            : isBeach
              ? 'radial-gradient(ellipse at center, rgba(15,23,42,0.03) 0%, rgba(15,23,42,0.14) 100%)'
              : 'radial-gradient(ellipse at center, rgba(15,23,42,0.05) 0%, rgba(15,23,42,0.2) 100%)',
        }}
      />
    </div>
  )
}

