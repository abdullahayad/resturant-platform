import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

// Picked from a grid instead of typed in: food, drinks, places, events and
// times that suit LiGETA's moods, event types and categories. No alcohol,
// smoking or religious symbols (LiGETA's content rules).
const GROUPS: { title: string; emojis: string[] }[] = [
  {
    title: 'Food',
    emojis: ['🍢', '🥙', '🌯', '🍗', '🍖', '🥩', '🍔', '🍟', '🍕', '🌭', '🥪', '🌮', '🍝', '🍜', '🍲', '🍛', '🍚', '🍣', '🍤', '🐟', '🥗', '🥘', '🫕', '🍳', '🥞', '🧇', '🥐', '🥖', '🍞', '🫓', '🧀', '🥚', '🥟', '🍱'],
  },
  {
    title: 'Sweets & drinks',
    emojis: ['🍰', '🎂', '🧁', '🍩', '🍪', '🍫', '🍦', '🍨', '🍮', '🥧', '🍯', '🍉', '🍓', '🍇', '🍊', '🥭', '🍍', '☕', '🫖', '🍵', '🧃', '🥤', '🧋', '🥛'],
  },
  {
    title: 'Places & moods',
    emojis: ['🍽️', '🏠', '🌳', '🌿', '🥬', '🏞️', '🌇', '🌃', '🏙️', '🚗', '🛵', '🪑', '🔥', '❄️', '💰', '💎', '⭐', '❤️', '💑', '👨‍👩‍👧‍👦', '🧑‍🤝‍🧑', '👶', '🐾', '📚', '💻', '⚡', '🤫', '😋'],
  },
  {
    title: 'Events',
    emojis: ['🎉', '🎊', '🎈', '🎁', '🎶', '🎤', '🎸', '🥁', '🎻', '🎬', '📺', '⚽', '🏆', '🎮', '🎲', '🃏', '🎨', '👨‍🍳', '💃', '🕺', '🕯️', '📸'],
  },
  {
    title: 'Time & seasons',
    emojis: ['🌅', '☀️', '🌤️', '🌙', '🌌', '⏰', '📅', '☔', '🍂', '🌸', '🌴'],
  },
]

export function EmojiPicker({
  value,
  onChange,
  allowClear = false,
  className,
}: {
  value: string
  onChange: (emoji: string) => void
  // For optional icons: shows "No icon" in the picker.
  allowClear?: boolean
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  // Clicking anywhere else closes it.
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <div ref={box} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex h-full min-h-[42px] w-full items-center justify-center gap-1 rounded-lg border border-border bg-secondary px-3 py-2 text-sm outline-none hover:border-primary focus:border-primary"
      >
        {value ? <span className="text-2xl leading-none">{value}</span> : <span className="text-muted-foreground">Pick emoji</span>}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Pick an emoji"
          className="absolute start-0 top-full z-30 mt-2 max-h-[340px] w-[320px] overflow-y-auto rounded-xl border border-border bg-card p-3 shadow-xl"
        >
          {allowClear && (
            <button
              type="button"
              onClick={() => {
                onChange('')
                setOpen(false)
              }}
              className="mb-2 w-full rounded-lg border border-border px-3 py-1.5 text-xs text-muted-foreground hover:border-primary"
            >
              No icon
            </button>
          )}
          {GROUPS.map((g) => (
            <div key={g.title} className="mb-2">
              <div className="mb-1 text-xs font-semibold text-muted-foreground">{g.title}</div>
              <div className="grid grid-cols-8 gap-1">
                {g.emojis.map((e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => {
                      onChange(e)
                      setOpen(false)
                    }}
                    aria-label={e}
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-lg text-xl hover:bg-secondary',
                      value === e && 'bg-primary/20 ring-1 ring-primary',
                    )}
                  >
                    {e}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
