import { NavLink } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import { hapticTap } from '../lib/native'

export interface BottomTabItem {
  to: string
  label: string
  icon: LucideIcon
  end?: boolean
}

export default function BottomNav({ items, accent = 'brand' }: { items: BottomTabItem[]; accent?: 'brand' | 'emerald' | 'rose' }) {
  const activeCls =
    accent === 'emerald'
      ? 'text-emerald-700'
      : accent === 'rose'
        ? 'text-rose-600'
        : 'text-brand-600'

  return (
    <nav
      aria-label="Điều hướng nhanh di động"
      className="safe-bottom no-print fixed right-0 bottom-0 left-0 z-30 border-t border-[#d6e9ff] bg-white/95 shadow-[0_-6px_24px_rgba(29,78,216,0.08)] backdrop-blur lg:hidden"
    >
      <div className="grid h-16 px-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={() => hapticTap()}
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[11px] font-medium transition active:scale-95 ${
                isActive ? `${activeCls} font-bold` : 'text-[#5b7499]'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <span className={`grid size-8 place-items-center rounded-xl transition ${isActive ? 'bg-brand-50' : ''}`}>
                  <item.icon size={19} strokeWidth={isActive ? 2.4 : 2} />
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}
