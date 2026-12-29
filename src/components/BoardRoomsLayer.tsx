import { useState } from 'react'
import { BOARD_COLS, BOARD_ROWS, getBoardDims, isTwoStoryMap } from '@/shared/constants'
import type { MapId } from '@/shared/types'
import brownstoneNKitchenImg from '@/assets/images/brownstone_n_kitchen_1798157322868.jpg'
import brownstoneSKitchenImg from '@/assets/images/brownstone_s_kitchen_1798157324723.jpg'
import brownstoneBathroomImg from '@/assets/images/brownstone_bathroom_1798157324993.jpg'
import brownstoneHallwayImg from '@/assets/images/brownstone_hallway_1798157325928.jpg'
import brownstoneNBedroomImg from '@/assets/images/brownstone_n_bedroom_1798157327634.jpg'
import brownstoneSBedroomImg from '@/assets/images/brownstone_s_bedroom_1798157327727.jpg'
import highriseNwOfficeImg from '@/assets/images/highrise_nw_office_1798217585242.jpg'
import highriseSwLoungeImg from '@/assets/images/highrise_sw_lounge_1798217586071.jpg'
import highriseNCubiclesImg from '@/assets/images/highrise_n_cubicles_1798217586519.jpg'
import highriseSCubiclesImg from '@/assets/images/highrise_s_cubicles_1798217587412.jpg'
import highriseExecOfficeImg from '@/assets/images/highrise_exec_office_1798217586553.jpg'
import highriseElevatorsImg from '@/assets/images/highrise_elevators_1798217586880.jpg'
import villaLivingImg from '@/assets/images/villa_living_1798266688036.jpg'
import villaBedroomImg from '@/assets/images/villa_bedroom_1798266688134.jpg'
import villaKitchenImg from '@/assets/images/villa_kitchen_1798266687590.jpg'
import hotelLobbyImg from '@/assets/images/hotel_lobby_1798266690287.jpg'
import hotelDiningImg from '@/assets/images/hotel_dining_1798266689128.jpg'
import hotelGuestRoomImg from '@/assets/images/hotel_guest_room_1798266690910.jpg'

export interface RoomZone {
  id: string
  label: string
  row: number
  col: number
  rowSpan: number
  colSpan: number
  src?: string
  flipX?: boolean
  flipY?: boolean
  imgClassName?: string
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
    | 'carpet-lobby-red'
    | 'tile-restroom-check'
    | 'elevator-shaft'
    | 'tile-villa-bath'
    | 'tile-light-hall'
    | 'tile-mosaic'
    | 'wood-closet'
    | 'wood-office'
    | 'stair-up'
    | 'stair-down'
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
  { id: 'n-kitchen', label: 'North Kitchen & Dining', row: 1, col: 1, rowSpan: 3, colSpan: 3, src: brownstoneNKitchenImg, fallbackStyle: 'wood-mahogany' },
  { id: 'n-bath', label: 'North Bathroom', row: 1, col: 4, rowSpan: 2, colSpan: 2, src: brownstoneBathroomImg, fallbackStyle: 'tile-coastal-blue' },
  { id: 'n-hall', label: 'North Hallway', row: 3, col: 4, rowSpan: 1, colSpan: 2, src: brownstoneHallwayImg, fallbackStyle: 'wood-honey' },
  { id: 'n-bed', label: 'North Bedroom', row: 1, col: 6, rowSpan: 3, colSpan: 3, src: brownstoneNBedroomImg, fallbackStyle: 'wood-oak' },
  { id: 's-kitchen', label: 'South Kitchen & Dining', row: 4, col: 1, rowSpan: 3, colSpan: 3, src: brownstoneSKitchenImg, imgClassName: 'scale-[1.09]', fallbackStyle: 'tile-terracotta' },
  { id: 's-hall', label: 'South Hallway', row: 4, col: 4, rowSpan: 1, colSpan: 2, src: brownstoneHallwayImg, flipX: true, fallbackStyle: 'wood-honey' },
  { id: 's-bath', label: 'South Bathroom', row: 5, col: 4, rowSpan: 2, colSpan: 2, src: brownstoneBathroomImg, flipY: true, fallbackStyle: 'tile-blue' },
  { id: 's-bed', label: 'South Bedroom', row: 4, col: 6, rowSpan: 3, colSpan: 3, src: brownstoneSBedroomImg, imgClassName: 'brightness-[1.18] scale-[1.04]', fallbackStyle: 'wood-walnut' },
] as const

export const HIGHRISE_ROOM_ZONES: readonly RoomZone[] = [
  { id: 'n-offices', label: 'North Offices & Reception', row: 1, col: 1, rowSpan: 3, colSpan: 3, src: highriseNwOfficeImg, imgClassName: 'scale-[1.03]', fallbackStyle: 'wood-walnut' },
  { id: 'n-restroom', label: 'North Restroom', row: 2, col: 4, rowSpan: 2, colSpan: 1, fallbackStyle: 'tile-restroom-check' },
  { id: 'n-lobby-top', label: 'North Lobby Hall', row: 1, col: 4, rowSpan: 1, colSpan: 3, fallbackStyle: 'carpet-lobby-red' },
  { id: 'n-lobby-side', label: 'Elevator Lobby', row: 2, col: 6, rowSpan: 2, colSpan: 1, fallbackStyle: 'carpet-lobby-red' },
  { id: 'elevators', label: 'Elevator Shaft', row: 2, col: 5, rowSpan: 2, colSpan: 1, src: highriseElevatorsImg, imgClassName: 'scale-[1.02]', fallbackStyle: 'elevator-shaft' },
  { id: 'n-cubicles', label: 'North East Cubicles', row: 1, col: 7, rowSpan: 3, colSpan: 2, src: highriseNCubiclesImg, fallbackStyle: 'carpet-slate' },
  { id: 's-lounge', label: 'South Offices & Lounge', row: 4, col: 1, rowSpan: 3, colSpan: 3, src: highriseSwLoungeImg, imgClassName: 'scale-[1.03]', fallbackStyle: 'carpet-sage' },
  { id: 's-hall', label: 'South Lobby Hall', row: 4, col: 4, rowSpan: 1, colSpan: 3, fallbackStyle: 'carpet-lobby-red' },
  { id: 'exec-office', label: 'Executive Office', row: 5, col: 4, rowSpan: 2, colSpan: 3, src: highriseExecOfficeImg, fallbackStyle: 'wood-oak' },
  { id: 's-cubicles', label: 'South East Cubicles', row: 4, col: 7, rowSpan: 3, colSpan: 2, src: highriseSCubiclesImg, fallbackStyle: 'carpet-slate' },
] as const

export const VILLA_F1_ZONES: readonly RoomZone[] = [
  { id: 'v1-bath', label: 'Bathroom', row: 1, col: 1, rowSpan: 1, colSpan: 2, fallbackStyle: 'tile-villa-bath' },
  { id: 'v1-closet', label: 'Closet', row: 2, col: 1, rowSpan: 1, colSpan: 1, fallbackStyle: 'wood-closet' },
  { id: 'v1-stair', label: 'Staircase (↓ A2)', row: 2, col: 2, rowSpan: 1, colSpan: 1, fallbackStyle: 'stair-down' },
  { id: 'v1-kitchen', label: 'Kitchen & Dining', row: 3, col: 1, rowSpan: 2, colSpan: 2, src: villaKitchenImg, fallbackStyle: 'tile-light-hall' },
  { id: 'v1-hall', label: 'Foyer & Hall', row: 1, col: 3, rowSpan: 2, colSpan: 2, fallbackStyle: 'tile-light-hall' },
  { id: 'v1-office', label: 'Study', row: 1, col: 5, rowSpan: 2, colSpan: 2, fallbackStyle: 'wood-office' },
  { id: 'v1-living', label: 'Living Room', row: 3, col: 3, rowSpan: 2, colSpan: 4, src: villaLivingImg, fallbackStyle: 'wood-honey' },
] as const

export const VILLA_F2_ZONES: readonly RoomZone[] = [
  { id: 'v2-bath', label: 'Upper Bathroom', row: 1, col: 1, rowSpan: 1, colSpan: 2, fallbackStyle: 'tile-villa-bath' },
  { id: 'v2-stair', label: 'Staircase (↑ A1)', row: 2, col: 1, rowSpan: 1, colSpan: 1, fallbackStyle: 'stair-up' },
  { id: 'v2-hall-w', label: 'Upper Landing', row: 2, col: 2, rowSpan: 3, colSpan: 1, fallbackStyle: 'wood-honey' },
  { id: 'v2-hall-c', label: 'Upper Hall', row: 1, col: 3, rowSpan: 4, colSpan: 1, fallbackStyle: 'wood-honey' },
  { id: 'v2-balcony', label: 'Alcove', row: 3, col: 1, rowSpan: 2, colSpan: 1, fallbackStyle: 'wood-oak' },
  { id: 'v2-bed-n', label: 'Guest Bedroom', row: 1, col: 4, rowSpan: 2, colSpan: 3, src: villaBedroomImg, flipY: true, fallbackStyle: 'wood-oak' },
  { id: 'v2-bed-s', label: 'Master Bedroom', row: 3, col: 4, rowSpan: 2, colSpan: 3, src: villaBedroomImg, fallbackStyle: 'wood-oak' },
] as const

export const HOTEL_F1_ZONES: readonly RoomZone[] = [
  { id: 'h1-restrooms', label: 'Restrooms', row: 1, col: 1, rowSpan: 1, colSpan: 3, fallbackStyle: 'tile-restroom-check' },
  { id: 'h1-pantry', label: 'Pantry', row: 2, col: 1, rowSpan: 1, colSpan: 1, fallbackStyle: 'wood-closet' },
  { id: 'h1-dining-l', label: 'Dining Hall', row: 3, col: 1, rowSpan: 2, colSpan: 1, src: hotelDiningImg, flipX: true, fallbackStyle: 'tile-terracotta' },
  { id: 'h1-dining', label: 'Dining Room', row: 2, col: 2, rowSpan: 3, colSpan: 2, src: hotelDiningImg, fallbackStyle: 'tile-terracotta' },
  { id: 'h1-lobby', label: 'Grand Lobby', row: 1, col: 4, rowSpan: 3, colSpan: 2, src: hotelLobbyImg, fallbackStyle: 'carpet-lobby-red' },
  { id: 'h1-reception', label: 'Front Desk', row: 4, col: 4, rowSpan: 1, colSpan: 1, fallbackStyle: 'wood-walnut' },
  { id: 'h1-stair', label: 'Staircase (↓ B2)', row: 4, col: 5, rowSpan: 1, colSpan: 1, fallbackStyle: 'stair-down' },
  { id: 'h1-office', label: 'Manager Office', row: 1, col: 6, rowSpan: 2, colSpan: 1, fallbackStyle: 'wood-office' },
  { id: 'h1-kitchen', label: 'Service Kitchen', row: 3, col: 6, rowSpan: 2, colSpan: 1, fallbackStyle: 'tile-stone' },
] as const

export const HOTEL_F2_ZONES: readonly RoomZone[] = [
  { id: 'h2-suite1', label: 'Suite 201', row: 1, col: 1, rowSpan: 1, colSpan: 2, src: hotelGuestRoomImg, fallbackStyle: 'carpet-exec' },
  { id: 'h2-bath1', label: 'Bath 201', row: 2, col: 1, rowSpan: 1, colSpan: 1, fallbackStyle: 'tile-villa-bath' },
  { id: 'h2-entry1', label: 'Entry 201', row: 2, col: 2, rowSpan: 1, colSpan: 1, fallbackStyle: 'wood-honey' },
  { id: 'h2-suite2', label: 'Suite 202', row: 1, col: 3, rowSpan: 1, colSpan: 2, src: hotelGuestRoomImg, flipX: true, fallbackStyle: 'carpet-exec' },
  { id: 'h2-entry2', label: 'Entry 202', row: 2, col: 3, rowSpan: 1, colSpan: 1, fallbackStyle: 'wood-honey' },
  { id: 'h2-bath2', label: 'Bath 202', row: 2, col: 4, rowSpan: 1, colSpan: 1, fallbackStyle: 'tile-villa-bath' },
  { id: 'h2-suite3', label: 'Suite 203', row: 1, col: 5, rowSpan: 1, colSpan: 2, src: hotelGuestRoomImg, fallbackStyle: 'carpet-exec' },
  { id: 'h2-bath3', label: 'Bath 203', row: 2, col: 5, rowSpan: 1, colSpan: 1, fallbackStyle: 'tile-villa-bath' },
  { id: 'h2-entry3', label: 'Entry 203', row: 2, col: 6, rowSpan: 1, colSpan: 1, fallbackStyle: 'wood-honey' },
  { id: 'h2-hall', label: 'Mosaic Hallway', row: 3, col: 1, rowSpan: 1, colSpan: 6, fallbackStyle: 'tile-mosaic' },
  { id: 'h2-hall-s', label: 'South Gallery', row: 4, col: 1, rowSpan: 1, colSpan: 3, fallbackStyle: 'tile-mosaic' },
  { id: 'h2-stair', label: 'Staircase (↑ B1)', row: 4, col: 4, rowSpan: 1, colSpan: 1, fallbackStyle: 'stair-up' },
  { id: 'h2-linen', label: 'Linen Room', row: 4, col: 5, rowSpan: 1, colSpan: 2, fallbackStyle: 'tile-stone' },
] as const

export function getRoomZonesForMap(mapId: MapId = 'classic', floor: 0 | 1 = 0): readonly RoomZone[] {
  switch (mapId) {
    case 'beach':
      return BEACH_ROOM_ZONES
    case 'brownstone':
      return BROWNSTONE_ROOM_ZONES
    case 'highrise':
      return HIGHRISE_ROOM_ZONES
    case 'villa':
      return floor === 1 ? VILLA_F2_ZONES : VILLA_F1_ZONES
    case 'hotel':
      return floor === 1 ? HOTEL_F2_ZONES : HOTEL_F1_ZONES
    default:
      return RANCH_ROOM_ZONES
  }
}

export function getRoomLabelForCell(
  row: number,
  col: number,
  mapId: MapId = 'classic',
  floor: 0 | 1 = 0,
): string | undefined {
  const zones = getRoomZonesForMap(mapId, floor)
  return zones.find(
    (z) => row >= z.row && row < z.row + z.rowSpan && col >= z.col && col < z.col + z.colSpan,
  )?.label
}

function zoneBoxStyle(
  zone: Pick<RoomZone, 'row' | 'col' | 'rowSpan' | 'colSpan'>,
  cols: number = BOARD_COLS,
  rows: number = BOARD_ROWS,
) {
  return {
    left: `${(zone.col / cols) * 100}%`,
    top: `${(zone.row / rows) * 100}%`,
    width: `${(zone.colSpan / cols) * 100}%`,
    height: `${(zone.rowSpan / rows) * 100}%`,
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
    case 'carpet-lobby-red':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#a8473c',
            backgroundImage:
              'radial-gradient(rgba(255,235,220,0.09) 1px, transparent 1px), radial-gradient(rgba(68,16,14,0.14) 1px, transparent 1px), repeating-linear-gradient(45deg, rgba(90,22,18,0.12) 0px, rgba(90,22,18,0.12) 2px, transparent 2px, transparent 10px)',
            backgroundSize: '8px 8px, 12px 12px, 16px 16px',
            backgroundPosition: '0 0, 4px 4px, 0 0',
          }}
        />
      )
    case 'tile-restroom-check':
      return (
        <div className="relative flex h-full w-full flex-col">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className={`relative flex-1 overflow-hidden ${idx === 0 ? 'border-b border-slate-500/75' : ''}`}
              style={{
                backgroundColor: '#e2e8f0',
                backgroundImage:
                  'conic-gradient(#334155 90deg, #e5e7eb 90deg 180deg, #334155 180deg 270deg, #e5e7eb 270deg)',
                backgroundSize: '14px 14px',
              }}
            >
              {/* Twin pedestal sinks along left wall */}
              <div className="absolute inset-y-0 left-0 flex w-[30%] flex-col justify-evenly border-r border-slate-500/50 bg-slate-200/85 px-[3%]">
                <div className="mx-auto h-[26%] w-[78%] rounded-full border border-slate-400 bg-white shadow-inner" />
                <div className="mx-auto h-[26%] w-[78%] rounded-full border border-slate-400 bg-white shadow-inner" />
              </div>
              {/* Twin dark restroom stalls along right wall */}
              <div className="absolute inset-y-0 right-0 flex w-[32%] flex-col border-l border-slate-700/85 bg-slate-400/55">
                <div className="flex flex-1 items-center justify-center border-b border-slate-800/85">
                  <div className="h-[48%] w-[56%] rounded-l-full border border-slate-500 bg-white/95" />
                </div>
                <div className="flex flex-1 items-center justify-center">
                  <div className="h-[48%] w-[56%] rounded-l-full border border-slate-500 bg-white/95" />
                </div>
              </div>
            </div>
          ))}
        </div>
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
    case 'tile-villa-bath':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#8ba48e',
            backgroundImage:
              'linear-gradient(rgba(236,245,236,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(236,245,236,0.35) 1px, transparent 1px)',
            backgroundSize: '14px 14px',
          }}
        />
      )
    case 'tile-light-hall':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#cfd3d6',
            backgroundImage:
              'linear-gradient(rgba(71,85,105,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(71,85,105,0.22) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        />
      )
    case 'tile-mosaic':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#8b9eb2',
            backgroundImage:
              'radial-gradient(circle at 50% 50%, rgba(241,245,249,0.5) 2px, transparent 3px), repeating-conic-gradient(from 45deg, #4b5e76 0deg 90deg, #b6c4d4 90deg 180deg)',
            backgroundSize: '18px 18px',
          }}
        />
      )
    case 'wood-closet':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#7a4f2d',
            backgroundImage:
              'repeating-linear-gradient(90deg, rgba(40,22,8,0.28) 0px, rgba(40,22,8,0.28) 1px, transparent 1px, transparent 11px)',
          }}
        />
      )
    case 'wood-office':
      return (
        <div
          className="h-full w-full"
          style={{
            backgroundColor: '#5c3d29',
            backgroundImage:
              'repeating-linear-gradient(180deg, rgba(28,16,8,0.34) 0px, rgba(28,16,8,0.34) 1px, transparent 1px, transparent 12px)',
          }}
        />
      )
    case 'stair-up':
    case 'stair-down':
      return (
        <div
          className="relative h-full w-full border border-amber-950/60"
          style={{
            backgroundColor: '#4e2f1a',
            backgroundImage:
              style === 'stair-up'
                ? 'repeating-linear-gradient(180deg, rgba(255,235,205,0.22) 0px, rgba(255,235,205,0.22) 2px, rgba(30,14,4,0.48) 2px, rgba(30,14,4,0.48) 8px)'
                : 'repeating-linear-gradient(90deg, rgba(255,235,205,0.2) 0px, rgba(255,235,205,0.2) 2px, rgba(30,14,4,0.5) 2px, rgba(30,14,4,0.5) 8px)',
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

/** Brownstone urban duplex: terracotta brick alley west, concrete sidewalk + grass verge east, cutaway neighboring units north & south. */
function BrownstoneExteriorLayer() {
  const rowPct = (1 / BOARD_ROWS) * 100
  const colPct = (1 / BOARD_COLS) * 100

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Base urban concrete */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '#52525b',
          backgroundImage:
            'linear-gradient(rgba(15,23,42,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.12) 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* West warm terracotta brick back alley (column 0) */}
      <div
        className="absolute inset-y-0 left-0 border-r-2 border-stone-900/75"
        style={{
          width: `${colPct}%`,
          backgroundColor: '#b98374',
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(64,34,26,0.34) 0px, rgba(64,34,26,0.34) 1px, transparent 1px, transparent 9px), repeating-linear-gradient(90deg, rgba(255,238,228,0.12) 0px, rgba(255,238,228,0.12) 11px, rgba(64,34,26,0.22) 11px, rgba(64,34,26,0.22) 12px, transparent 12px, transparent 22px)',
        }}
      />
      {/* West curb shadow strip */}
      <div
        className="absolute inset-y-0"
        style={{
          left: `${colPct * 0.84}%`,
          width: `${colPct * 0.16}%`,
          background: 'linear-gradient(90deg, rgba(30,24,22,0), rgba(30,24,22,0.38))',
        }}
      />

      {/* East front concrete sidewalk (column 9) + narrow green grass verge along far right edge */}
      <div
        className="absolute inset-y-0 right-0 border-l-2 border-stone-600/80"
        style={{
          width: `${colPct}%`,
          backgroundColor: '#b4bcc6',
          backgroundImage:
            'repeating-linear-gradient(180deg, rgba(51,65,85,0.32) 0px, rgba(51,65,85,0.32) 2px, transparent 2px, transparent 42px), linear-gradient(90deg, rgba(255,255,255,0.22) 0%, rgba(148,163,184,0.1) 70%, rgba(30,41,59,0.18) 100%)',
        }}
      />
      <div
        className="absolute inset-y-0 right-0 border-l border-emerald-900/50"
        style={{
          width: `${colPct * 0.18}%`,
          backgroundColor: '#4f7a44',
          backgroundImage:
            'repeating-linear-gradient(145deg, rgba(20,55,20,0.28) 0px, rgba(20,55,20,0.28) 4px, rgba(110,165,88,0.22) 4px, rgba(110,165,88,0.22) 8px)',
        }}
      />

      {/* Front stoop walkway pads on East side (doors 28 & 58) */}
      <div
        className="absolute border-y border-stone-500/70 bg-stone-300/75 shadow-inner"
        style={{ left: '89.9%', top: '26%', width: '6.8%', height: '10.6%' }}
      />
      <div
        className="absolute border-y border-stone-500/70 bg-stone-300/75 shadow-inner"
        style={{ left: '89.9%', top: '63.5%', width: '6.8%', height: '10.6%' }}
      />

      {/* North neighboring unit digital cutaway (row 0, cols 1–8) */}
      <div
        className="absolute overflow-hidden border-b-[4px] border-stone-900"
        style={{
          left: `${colPct}%`,
          top: '0%',
          width: `${colPct * 8}%`,
          height: `${rowPct}%`,
        }}
      >
        {/* Neighboring kitchen (cols 1–3) */}
        <div
          className="absolute inset-y-0 left-0 border-r border-stone-700/70"
          style={{
            width: `${(3 / 8) * 100}%`,
            backgroundColor: '#9c8e82',
            backgroundImage:
              'linear-gradient(180deg, rgba(240,236,230,0.25) 0%, rgba(120,108,98,0.45) 100%), repeating-linear-gradient(90deg, rgba(40,32,26,0.12) 0px, rgba(40,32,26,0.12) 1px, transparent 1px, transparent 22px)',
          }}
        >
          {/* Peeking stove / sink / fridge counter along bottom party wall */}
          <div className="absolute inset-x-0 bottom-0 h-[36%] border-t border-stone-600/60 bg-stone-300/55" />
          <div className="absolute bottom-[4%] left-[12%] h-[28%] w-[16%] rounded-[1px] border border-stone-800/60 bg-stone-700/65" />
          <div className="absolute bottom-[6%] left-[44%] h-[24%] w-[18%] rounded-[2px] border border-stone-600/60 bg-slate-300/75" />
          <div className="absolute bottom-[2%] right-[5%] h-[32%] w-[14%] rounded-[1px] border border-stone-500/60 bg-slate-100/75" />
        </div>
        {/* Neighboring bathroom (cols 4–5) */}
        <div
          className="absolute inset-y-0 border-r border-stone-700/70"
          style={{
            left: `${(3 / 8) * 100}%`,
            width: `${(2 / 8) * 100}%`,
            backgroundColor: '#9fb0be',
            backgroundImage:
              'linear-gradient(rgba(226,236,245,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(226,236,245,0.3) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        >
          <div className="absolute bottom-0 left-[6%] h-[68%] w-[36%] rounded-t-sm border border-stone-500/55 bg-slate-100/65" />
          <div className="absolute bottom-[10%] right-[8%] h-[42%] w-[24%] rounded-[2px] border border-stone-600/55 bg-amber-900/45" />
        </div>
        {/* Neighboring bedroom (cols 6–8) */}
        <div
          className="absolute inset-y-0 right-0"
          style={{
            width: `${(3 / 8) * 100}%`,
            backgroundColor: '#9f825e',
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(58,38,20,0.22) 0px, rgba(58,38,20,0.22) 1px, transparent 1px, transparent 10px)',
          }}
        >
          {/* Peeking bed foot & nightstands */}
          <div className="absolute inset-x-[34%] top-0 h-[72%] border-x border-b border-stone-700/55 bg-rose-900/50" />
          <div className="absolute inset-x-[34%] top-0 h-[44%] bg-stone-200/55" />
          <div className="absolute left-[22%] top-[10%] h-[32%] w-[9%] rounded-[1px] border border-stone-700/50 bg-stone-300/60" />
          <div className="absolute right-[22%] top-[10%] h-[32%] w-[9%] rounded-[1px] border border-stone-700/50 bg-stone-300/60" />
        </div>
        {/* Desaturated architectural veil so active interior rooms clearly pop */}
        <div className="absolute inset-0 bg-slate-900/38 backdrop-saturate-[0.65]" />
      </div>

      {/* South neighboring unit digital cutaway (row 7, cols 1–8) */}
      <div
        className="absolute overflow-hidden border-t-[4px] border-stone-900"
        style={{
          left: `${colPct}%`,
          bottom: '0%',
          width: `${colPct * 8}%`,
          height: `${rowPct}%`,
        }}
      >
        {/* Neighboring kitchen (cols 1–3) */}
        <div
          className="absolute inset-y-0 left-0 border-r border-stone-700/70"
          style={{
            width: `${(3 / 8) * 100}%`,
            backgroundColor: '#9c8e82',
            backgroundImage:
              'linear-gradient(0deg, rgba(240,236,230,0.25) 0%, rgba(120,108,98,0.45) 100%), repeating-linear-gradient(90deg, rgba(40,32,26,0.12) 0px, rgba(40,32,26,0.12) 1px, transparent 1px, transparent 22px)',
          }}
        >
          <div className="absolute inset-x-0 top-0 h-[36%] border-b border-stone-600/60 bg-stone-300/55" />
          <div className="absolute left-[12%] top-[4%] h-[28%] w-[16%] rounded-[1px] border border-stone-800/60 bg-stone-700/65" />
          <div className="absolute left-[44%] top-[6%] h-[24%] w-[18%] rounded-[2px] border border-stone-600/60 bg-slate-300/75" />
          <div className="absolute right-[5%] top-[2%] h-[32%] w-[14%] rounded-[1px] border border-stone-500/60 bg-slate-100/75" />
        </div>
        {/* Neighboring bathroom (cols 4–5) */}
        <div
          className="absolute inset-y-0 border-r border-stone-700/70"
          style={{
            left: `${(3 / 8) * 100}%`,
            width: `${(2 / 8) * 100}%`,
            backgroundColor: '#9fb0be',
            backgroundImage:
              'linear-gradient(rgba(226,236,245,0.3) 1px, transparent 1px), linear-gradient(90deg, rgba(226,236,245,0.3) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        >
          <div className="absolute left-[6%] top-0 h-[68%] w-[36%] rounded-b-sm border border-stone-500/55 bg-slate-100/65" />
          <div className="absolute right-[8%] top-[10%] h-[42%] w-[24%] rounded-[2px] border border-stone-600/55 bg-amber-900/45" />
        </div>
        {/* Neighboring bedroom (cols 6–8) */}
        <div
          className="absolute inset-y-0 right-0"
          style={{
            width: `${(3 / 8) * 100}%`,
            backgroundColor: '#846950',
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(44,28,16,0.26) 0px, rgba(44,28,16,0.26) 1px, transparent 1px, transparent 10px)',
          }}
        >
          <div className="absolute inset-x-[34%] bottom-0 h-[72%] border-x border-t border-stone-700/55 bg-rose-900/50" />
          <div className="absolute inset-x-[34%] bottom-0 h-[44%] bg-stone-200/55" />
          <div className="absolute bottom-[10%] left-[22%] h-[32%] w-[9%] rounded-[1px] border border-stone-700/50 bg-stone-300/60" />
          <div className="absolute bottom-[10%] right-[22%] h-[32%] w-[9%] rounded-[1px] border border-stone-700/50 bg-stone-300/60" />
        </div>
        <div className="absolute inset-0 bg-slate-900/38 backdrop-saturate-[0.65]" />
      </div>

      {/* Subtle shadow cast around duplex footprint */}
      <div
        className="absolute bg-slate-950/32"
        style={{ left: '9.8%', top: '12.3%', width: '80.8%', height: '75.8%' }}
      />
    </div>
  )
}

/** High Rise office tower: dark urban asphalt streets, yellow lane dividers, corner crosswalks & concrete sidewalk curb. */
function HighRiseExteriorLayer() {
  const stripeBgH =
    'repeating-linear-gradient(90deg, rgba(226,232,240,0.68) 0px, rgba(226,232,240,0.68) 5px, transparent 5px, transparent 9px)'
  const stripeBgV =
    'repeating-linear-gradient(180deg, rgba(226,232,240,0.68) 0px, rgba(226,232,240,0.68) 5px, transparent 5px, transparent 9px)'
  const yellowDashH =
    'repeating-linear-gradient(90deg, rgba(217,183,56,0.78) 0px, rgba(217,183,56,0.78) 18px, transparent 18px, transparent 30px)'
  const yellowDashV =
    'repeating-linear-gradient(180deg, rgba(217,183,56,0.78) 0px, rgba(217,183,56,0.78) 18px, transparent 18px, transparent 30px)'

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Surrounding weathered urban asphalt roadway */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '#3f434a',
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), radial-gradient(rgba(0,0,0,0.14) 1px, transparent 1px)',
          backgroundSize: '14px 14px, 18px 18px',
          backgroundPosition: '0 0, 7px 9px',
        }}
      />

      {/* Double-dashed yellow roadway centerlines along all 4 perimeter streets */}
      <div
        className="absolute h-[2px]"
        style={{ left: '10%', right: '10%', top: '5.9%', backgroundImage: yellowDashH }}
      />
      <div
        className="absolute h-[2px]"
        style={{ left: '10%', right: '10%', bottom: '5.9%', backgroundImage: yellowDashH }}
      />
      <div
        className="absolute w-[2px]"
        style={{ top: '12.5%', bottom: '12.5%', left: '4.9%', backgroundImage: yellowDashV }}
      />
      <div
        className="absolute w-[2px]"
        style={{ top: '12.5%', bottom: '12.5%', right: '4.9%', backgroundImage: yellowDashV }}
      />

      {/* Corner zebra crosswalks framing the city block intersection */}
      {/* Top-left crosswalks */}
      <div className="absolute" style={{ left: '10.6%', top: '1.2%', width: '3.2%', height: '9.8%', backgroundImage: stripeBgV }} />
      <div className="absolute" style={{ left: '1.0%', top: '13.4%', width: '7.8%', height: '4.0%', backgroundImage: stripeBgH }} />
      {/* Top-right crosswalks */}
      <div className="absolute" style={{ right: '10.6%', top: '1.2%', width: '3.2%', height: '9.8%', backgroundImage: stripeBgV }} />
      <div className="absolute" style={{ right: '1.0%', top: '13.4%', width: '7.8%', height: '4.0%', backgroundImage: stripeBgH }} />
      {/* Bottom-left crosswalks */}
      <div className="absolute" style={{ left: '10.6%', bottom: '1.2%', width: '3.2%', height: '9.8%', backgroundImage: stripeBgV }} />
      <div className="absolute" style={{ left: '1.0%', bottom: '13.4%', width: '7.8%', height: '4.0%', backgroundImage: stripeBgH }} />
      {/* Bottom-right crosswalks */}
      <div className="absolute" style={{ right: '10.6%', bottom: '1.2%', width: '3.2%', height: '9.8%', backgroundImage: stripeBgV }} />
      <div className="absolute" style={{ right: '1.0%', bottom: '13.4%', width: '7.8%', height: '4.0%', backgroundImage: stripeBgH }} />

      {/* Outer concrete curb & sidewalk apron hugging the tower footprint */}
      <div
        className="absolute rounded-[2px] border border-stone-500/75 shadow-sm"
        style={{
          left: '7.8%',
          top: '9.8%',
          width: '84.4%',
          height: '80.4%',
          backgroundColor: '#a3a29c',
          backgroundImage:
            'linear-gradient(rgba(51,65,85,0.22) 1px, transparent 1px), linear-gradient(90deg, rgba(51,65,85,0.22) 1px, transparent 1px)',
          backgroundSize: '26px 26px',
        }}
      />

      {/* Crisp tower drop shadow onto the sidewalk apron */}
      <div
        className="absolute bg-slate-950/42"
        style={{ left: '9.8%', top: '12.3%', width: '80.8%', height: '75.8%' }}
      />
    </div>
  )
}

/** 2nd Story Ground Floor (A1 / B1): urban street perimeter + east walkway/lawn matching tabletop art. */
function TwoStoryGroundExteriorLayer() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Dark urban asphalt street perimeter */}
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '#3d4148',
          backgroundImage:
            'radial-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), radial-gradient(rgba(0,0,0,0.16) 1px, transparent 1px)',
          backgroundSize: '14px 14px, 20px 20px',
          backgroundPosition: '0 0, 7px 9px',
        }}
      />
      {/* East lawn & sidewalk strip (matches A1/B1 right side) */}
      <div
        className="absolute inset-y-0 right-0 w-[12.5%] border-l border-stone-500/70"
        style={{
          backgroundColor: '#567c3c',
          backgroundImage:
            'linear-gradient(90deg, #b8b6ad 0%, #b8b6ad 42%, #567c3c 42%, #4a6f33 100%)',
        }}
      />
      {/* Subtle concrete sidewalk foundation around building */}
      <div
        className="absolute rounded-[2px] border border-stone-500/65 bg-stone-400/35"
        style={{
          left: '10.8%',
          top: '14.2%',
          width: '78.4%',
          height: '71.6%',
        }}
      />
      {/* Grounded drop shadow */}
      <div
        className="absolute bg-slate-950/40"
        style={{ left: '12.5%', top: '16.67%', width: '75%', height: '66.67%' }}
      />
    </div>
  )
}

/** 2nd Story Upper Floor (A2 / B2): cool slate-blue elevation surround matching tabletop art. */
function TwoStoryUpperExteriorLayer() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: '#6f89a7',
          backgroundImage:
            'linear-gradient(135deg, rgba(226,238,252,0.16) 0%, rgba(30,48,72,0.28) 100%), linear-gradient(rgba(15,23,42,0.16) 1px, transparent 1px), linear-gradient(90deg, rgba(15,23,42,0.16) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 36px 36px, 36px 36px',
        }}
      />
      {/* Subtle architectural elevation shadow around upper walls */}
      <div
        className="absolute bg-slate-950/45 shadow-2xl"
        style={{ left: '12.5%', top: '16.67%', width: '75%', height: '66.67%' }}
      />
    </div>
  )
}

function RoomTile({ zone, cols, rows }: { zone: RoomZone; cols: number; rows: number }) {
  const [failed, setFailed] = useState(false)
  const flipTransform =
    zone.flipX || zone.flipY
      ? `scale(${zone.flipX ? -1 : 1}, ${zone.flipY ? -1 : 1})`
      : undefined

  return (
    <div style={zoneBoxStyle(zone, cols, rows)} className="pointer-events-none absolute overflow-hidden">
      {zone.src && !failed ? (
        <img
          src={zone.src}
          alt={zone.label}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          style={flipTransform ? { transform: flipTransform } : undefined}
          className={`h-full w-full object-cover ${zone.imgClassName ?? ''}`}
        />
      ) : (
        <FallbackTexture style={zone.fallbackStyle} />
      )}
    </div>
  )
}

interface BoardRoomsLayerProps {
  mapId?: MapId
  floor?: 0 | 1
}

export default function BoardRoomsLayer({ mapId = 'classic', floor = 0 }: BoardRoomsLayerProps) {
  const isBeach = mapId === 'beach'
  const isBrownstone = mapId === 'brownstone'
  const isHighRise = mapId === 'highrise'
  const isTwoStory = isTwoStoryMap(mapId)
  const dims = getBoardDims(mapId)
  const activeRooms = getRoomZonesForMap(mapId, floor)

  return (
    <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
      {/* Layer 0 & 0.5: Map-matched exterior perimeter */}
      {isTwoStory ? (
        floor === 1 ? <TwoStoryUpperExteriorLayer /> : <TwoStoryGroundExteriorLayer />
      ) : isBeach ? (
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
          <RoomTile key={`${mapId}-${floor}-${zone.id}`} zone={zone} cols={dims.cols} rows={dims.rows} />
        ))}
      </div>

      {/* Measured ambient house interior wash */}
      <div
        className="pointer-events-none absolute"
        style={{
          left: `${(1 / dims.cols) * 100}%`,
          top: `${(1 / dims.rows) * 100}%`,
          width: `${((dims.cols - 2) / dims.cols) * 100}%`,
          height: `${((dims.rows - 2) / dims.rows) * 100}%`,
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

