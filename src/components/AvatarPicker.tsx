import { useEffect, useState } from 'react'
import { AVATAR_OPTIONS } from '@/shared/constants'
import type { SpecialistRoleId } from '@/shared/types'

interface AvatarImgProps {
  src: string
  alt: string
  className?: string
  showRim?: boolean
}

export function AvatarImg({ src, alt, className = 'h-9 w-9', showRim = true }: AvatarImgProps) {
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  const initials = (alt || 'FF').slice(0, 2).toUpperCase()

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-800 ${
        showRim ? 'ring-1 ring-slate-600' : ''
      } ${className}`}
    >
      {failed ? (
        <span className="font-display text-xs font-bold text-amber-300">{initials}</span>
      ) : (
        <img
          src={src}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-top"
        />
      )}
    </span>
  )
}

interface AvatarPickerProps {
  value: string
  onChange: (src: string) => void
  disabledRoles?: Set<SpecialistRoleId>
}

export default function AvatarPicker({ value, onChange, disabledRoles }: AvatarPickerProps) {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {AVATAR_OPTIONS.map((opt) => {
        const selected = value === opt.src
        const taken = disabledRoles?.has(opt.id) ?? false
        return (
          <button
            key={opt.id}
            type="button"
            disabled={taken && !selected}
            onClick={() => onChange(opt.src)}
            className={`flex flex-col items-center gap-1 rounded-lg border p-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              selected
                ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-600'
            }`}
          >
            <AvatarImg src={opt.src} alt={opt.label} className="h-9 w-9" />
            <span className="w-full truncate text-[10px] font-medium">{opt.label.split(' ')[0]}</span>
          </button>
        )
      })}
    </div>
  )
}
