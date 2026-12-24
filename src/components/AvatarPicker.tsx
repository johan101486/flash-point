import { useState } from 'react'
import { AVATAR_OPTIONS, getAvatarRimColor, getRoleConfig, getRoleFromAvatar } from '@/shared/constants'
import type { SpecialistRoleId } from '@/shared/types'
import RoleCard from './RoleCard'

interface AvatarImgProps {
  src: string
  alt: string
  className?: string
  showRim?: boolean
}

export function AvatarImg({ src, alt, className = '', showRim = true }: AvatarImgProps) {
  const [failed, setFailed] = useState(false)
  const rimClass = showRim ? getAvatarRimColor(src) : ''

  if (failed) {
    return (
      <div
        aria-label={alt}
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-800 font-display text-sm font-bold text-amber-300 ${
          showRim ? `border-2 ${rimClass}` : ''
        } ${className}`}
      >
        {alt.slice(0, 1).toUpperCase() || 'F'}
      </div>
    )
  }

  return (
    <span
      className={`inline-flex shrink-0 overflow-hidden rounded-full bg-slate-900 ${
        showRim ? `border-2 ${rimClass}` : ''
      } ${className}`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="h-full w-full scale-[1.06] object-cover object-top"
      />
    </span>
  )
}

interface AvatarPickerProps {
  value: string
  onChange: (src: string) => void
  showRoleInfo?: boolean
  takenRoles?: Set<SpecialistRoleId>
}

export default function AvatarPicker({
  value,
  onChange,
  showRoleInfo = false,
  takenRoles,
}: AvatarPickerProps) {
  const selectedRole = getRoleConfig(getRoleFromAvatar(value))

  if (showRoleInfo) {
    return (
      <div className="flex flex-col gap-3">
        <div
          role="radiogroup"
          aria-label="Choose your firefighter specialist role card"
          className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          {AVATAR_OPTIONS.map((option) => {
            const selected = value === option.src
            const roleId = getRoleFromAvatar(option.src)
            const taken = Boolean(takenRoles?.has(roleId) && !selected)
            return (
              <RoleCard
                key={option.id}
                role={roleId}
                compact
                selected={selected}
                disabled={taken}
                badgeText={taken ? 'In use' : selected ? 'Selected' : undefined}
                onClick={() => onChange(option.src)}
              />
            )
          })}
        </div>

        <div className="rounded-md border border-slate-800/90 bg-slate-950/70 px-3 py-2 text-xs text-slate-300">
          <span className="font-semibold text-amber-300">{selectedRole.label}</span>
          <span className="mx-1.5 text-slate-600" aria-hidden="true">·</span>
          <span>{selectedRole.summary}</span>
        </div>
      </div>
    )
  }

  return (
    <div
      role="radiogroup"
      aria-label="Choose your firefighter token"
      className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
    >
      {AVATAR_OPTIONS.map((option) => {
        const selected = value === option.src
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            title={option.label}
            onClick={() => onChange(option.src)}
            className={`group flex flex-col items-center gap-1.5 rounded-lg border px-2 py-2.5 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
              selected
                ? 'border-amber-400 bg-amber-500/12 shadow-md shadow-amber-500/10'
                : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'
            }`}
          >
            <AvatarImg
              src={option.src}
              alt={option.label}
              className={`h-14 w-14 shadow-lg transition-transform duration-150 group-hover:scale-105 ${
                selected ? 'ring-2 ring-amber-400/50' : ''
              }`}
            />
            <span className="w-full truncate text-center text-[11px] font-medium text-slate-200">
              {option.label}
            </span>
          </button>
        )
      })}
    </div>
  )
}
