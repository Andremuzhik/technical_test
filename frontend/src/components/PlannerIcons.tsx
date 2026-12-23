type IconProps = {
  className?: string
}

export function ProfileIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="8" r="3.2" fill="currentColor" />
      <path d="M5.5 19c.8-3.4 3.3-5.2 6.5-5.2S17.7 15.6 18.5 19" fill="currentColor" />
    </svg>
  )
}

export function LeafIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5 19c8-1 13-7 14-14-7 1-13 6-14 14Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="M8 16c2-3 5-6 9-8" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

export function CalendarIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4 10h16M8 3.5v3M16 3.5v3" fill="none" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  )
}

export function NewsIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="4" y="5" width="16" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 9h8M8 12h8M8 15h5" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  )
}

export function TuneIcon({ className }: IconProps) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 8h14M5 16h14" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="9" cy="8" r="2" fill="currentColor" />
      <circle cx="15" cy="16" r="2" fill="currentColor" />
    </svg>
  )
}

const DICE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [30, 30],
    [70, 70],
  ],
  3: [
    [30, 30],
    [50, 50],
    [70, 70],
  ],
  4: [
    [30, 30],
    [70, 30],
    [30, 70],
    [70, 70],
  ],
  5: [
    [30, 30],
    [70, 30],
    [50, 50],
    [30, 70],
    [70, 70],
  ],
  6: [
    [30, 30],
    [70, 30],
    [30, 50],
    [70, 50],
    [30, 70],
    [70, 70],
  ],
}

const INK_PILL_PATH =
  'M16.8 7.2c8.4-5.6 18.2 1.8 29.4-2.2 12.6-4.4 22.8 2.6 35.2-1.6 11.4-3.8 24.6 1.2 30.2 8.8 4.8 6.6 2.2 16.4-6.4 20.6-9.8 4.8-21.6-.6-34.8 2.4-13.8 3.2-25.4-2.2-38.6.8-10.6 2.4-20.8-1.2-26.2-8.4C.8 21.2 6.2 11.4 16.8 7.2Z'

export function InkPill({ variant }: { variant: 'fill' | 'outline' }) {
  return (
    <svg
      className={variant === 'fill' ? 'ink-pill ink-pill-fill' : 'ink-pill ink-pill-outline'}
      viewBox="0 0 120 40"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d={INK_PILL_PATH} />
    </svg>
  )
}

export function DiceFace({ value }: { value: number }) {
  const pips = DICE_PIPS[value] ?? DICE_PIPS[1]
  return (
    <svg className="dice-face" viewBox="0 0 100 100" aria-hidden="true">
      <rect x="7" y="7" width="86" height="86" rx="16" />
      {pips.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="7.5" />
      ))}
    </svg>
  )
}

export function ProfileAvatar({ variant = 'female' }: { variant?: 'female' | 'male' }) {
  if (variant === 'male') {
    return (
      <svg className="avatar-art" viewBox="0 0 80 80" aria-hidden="true" data-avatar="male">
        <circle cx="40" cy="40" r="40" fill="#efe4d0" />
        <circle cx="40" cy="40" r="36.5" fill="#f4eee3" />
        <path d="M17 80c4-17 13-25 23-25s19 8 23 25" fill="#1d3557" />
        <ellipse cx="40" cy="38" rx="13.2" ry="14.2" fill="#f0c6a6" />
        <path d="M26.6 35.2c1.1-12.2 26.2-13.6 27.6 1.4-4.2-7.2-21.2-8.4-27.6-1.4Z" fill="#241c18" />
        <path d="M27.1 35.6c-.9 5.4.3 9.4 2.6 11.4V36.6c0-1-.2-1.4-.8-1Z" fill="#241c18" />
        <path d="M52.8 35.8c.9 5.2.1 9-2.2 11V36.8c0-.9.3-1.3.8-1Z" fill="#241c18" />
        <circle cx="35.2" cy="38" r="1.15" fill="#241c18" />
        <circle cx="45.2" cy="38" r="1.15" fill="#241c18" />
        <path d="M37.4 43c1.5 1.3 4.2 1.3 5.7 0" fill="none" stroke="#c17d66" strokeWidth="1.2" />
      </svg>
    )
  }

  return (
    <svg className="avatar-art" viewBox="0 0 80 80" aria-hidden="true" data-avatar="female">
      <circle cx="40" cy="40" r="40" fill="#efe4d0" />
      <circle cx="40" cy="40" r="36.5" fill="#f4eee3" />
      <path d="M17 80c4-17 13-25 23-25s19 8 23 25" fill="#1d3557" />
      <ellipse cx="40" cy="37" rx="13.5" ry="14.5" fill="#f0c6a6" />
      <path d="M26.5 35c.5-13 26-15 28 1.5-5.5-7.5-21-8.5-28-1.5Z" fill="#241c18" />
      <path d="M26 36c-1.5 7 .5 13 4.5 15.5V38c0-1.2.2-2-.5-2Z" fill="#241c18" />
      <circle cx="53.5" cy="21.5" r="6.2" fill="#241c18" />
      <circle cx="35.2" cy="37.2" r="1.15" fill="#241c18" />
      <circle cx="45.2" cy="37.2" r="1.15" fill="#241c18" />
      <path d="M37.4 42.2c1.5 1.3 4.2 1.3 5.7 0" fill="none" stroke="#c17d66" strokeWidth="1.2" />
    </svg>
  )
}
