import { useState } from 'react'
import { MapPin } from 'lucide-react'
import { MAP_OPTIONS, type MapOption } from '@/shared/constants'
import type { MapId } from '@/shared/types'
import brownstoneThumbImg from '@/assets/images/brownstone_n_kitchen_1798157322868.jpg'
import highriseThumbImg from '@/assets/images/highrise_exec_office_1798217586553.jpg'
import villaThumbImg from '@/assets/images/villa_living_1798266688036.jpg'
import hotelThumbImg from '@/assets/images/hotel_lobby_1798266690287.jpg'

interface MapPickerProps {
  value: MapId
  onChange: (mapId: MapId) => void
  label?: string
  compact?: boolean
}

function MapCard({
  option,
  selected,
  compact,
  onSelect,
}: {
  option: MapOption
  selected: boolean
  compact: boolean
  onSelect: () => void
}) {
  const [imgFailed, setImgFailed] = useState(false)

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
        selected
          ? 'border-amber-400 bg-slate-800/85 ring-2 ring-amber-400/35'
          : 'border-slate-700/80 bg-slate-950/70 hover:border-slate-500 hover:bg-slate-900'
      }`}
    >
      <div className={`relative w-full overflow-hidden bg-slate-900 ${compact ? 'h-16' : 'h-20'}`}>
        {imgFailed ? (
          <div
            className="flex h-full w-full items-center justify-center"
            style={{
              backgroundColor:
                option.id === 'beach'
                  ? '#d9c39b'
                  : option.id === 'brownstone'
                    ? '#8d5b4c'
                    : option.id === 'highrise'
                      ? '#475569'
                      : '#5f7f48',
            }}
          >
            <MapPin className="h-5 w-5 text-slate-900/70" aria-hidden="true" />
          </div>
        ) : (
          <img
            src={
              option.id === 'brownstone'
                ? brownstoneThumbImg
                : option.id === 'highrise'
                  ? highriseThumbImg
                  : option.id === 'villa'
                    ? villaThumbImg
                    : option.id === 'hotel'
                      ? hotelThumbImg
                      : option.thumbnail
            }
            alt={option.label}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-transparent"
        />
      </div>

      <div className="flex flex-1 flex-col justify-center px-3 py-2">
        <span
          className={`text-sm font-semibold leading-tight ${
            selected ? 'text-amber-300' : 'text-slate-100'
          }`}
        >
          {option.label}
        </span>
        <span className="mt-0.5 text-[11px] leading-snug text-slate-400">
          {option.description}
        </span>
      </div>
    </button>
  )
}

export default function MapPicker({
  value,
  onChange,
  label = 'Choose Map',
  compact = false,
}: MapPickerProps) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      {MAP_OPTIONS.map((option) => (
        <MapCard
          key={option.id}
          option={option}
          selected={value === option.id}
          compact={compact}
          onSelect={() => onChange(option.id)}
        />
      ))}
    </div>
  )
}
