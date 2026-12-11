import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  CalendarClock,
  Check,
  ChevronDown,
  FileText,
  Globe,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { useAuth, useMe } from '../lib/auth'
import { db, session } from '../lib/db'
import { gradeLabel } from '../lib/curriculum'
import { ROLE_LABELS } from '../lib/types'
import { toast } from '../lib/toast'
import { Avatar, Dropdown } from './ui'
import { BrandLogoMark } from './BrandArt'
import BottomNav, { type BottomTabItem } from './BottomNav'

const NAV = [
  { to: '/admin', label: 'Báo cáo & Thống kê', icon: BarChart3, end: true },
  { to: '/admin/users', label: 'Quản lý tài khoản', icon: Users },
  { to: '/admin/exams', label: 'Quản lý đề thi', icon: FileText },
  { to: '/admin/classes', label: 'Quản lý lớp học', icon: Globe },
  { to: '/admin/academic', label: 'Năm học & Nâng lớp', icon: CalendarClock },
  { to: '/admin/knowledge', label: 'Fallback & RAG', icon: Zap },
  { to: '/admin/settings', label: 'Cài đặt hệ thống', icon: Settings },
]

function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="flex h-full flex-col gap-1 bg-gradient-to-b from-[#0d2457] to-[#0a1b42] p-3.5 text-blue-100/80" aria-label="Điều hướng quản trị">
      <div className="mb-5 flex items-center gap-2.5 rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/15">
        <BrandLogoMark className="h-9 w-10 shrink-0" />
        <div className="min-w-0 leading-tight">
          <p className="truncate font-extrabold tracking-tight text-white">Tự Học Thông Minh</p>
          <p className="truncate text-[11px] text-blue-200">Cổng quản trị & báo cáo</p>
        </div>
      </div>

      <p className="px-3 pb-1 text-[11px] font-bold tracking-wider text-blue-300/60 uppercase">Quản trị hệ thống</p>
      {NAV.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
              isActive
                ? 'bg-gradient-to-r from-[#1890ff] to-[#1d4ed8] text-white shadow-[0_6px_16px_rgba(24,144,255,0.35)]'
                : 'text-blue-100/80 hover:bg-white/10 hover:text-white'
            }`
          }
        >
          <item.icon size={17} />
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

function AdminAccountMenu() {
  const me = useMe()
  const { switchTo, logout } = useAuth()
  const savedIds = session.useSaved()
  const users = db.users.use()
  const nav = useNavigate()
  const accounts = users.filter((u) => !u.disabled && (savedIds.includes(u.id) || u.email.endsWith('@demo.vn')))

  return (
    <Dropdown
      align="right"
      trigger={(open) => (
        <button className="flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-slate-100" aria-haspopup="menu" aria-expanded={open} aria-label="Chuyển tài khoản">
          <Avatar name={me.name} />
          <span className="hidden text-left leading-tight md:block">
            <span className="block max-w-36 truncate text-sm font-semibold">{me.name}</span>
            <span className="block text-xs text-rose-600">{ROLE_LABELS[me.role]}</span>
          </span>
          <ChevronDown size={14} className="text-slate-400" />
        </button>
      )}
    >
      {(close) => (
        <div role="menu">
          <p className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-slate-500">Chuyển tài khoản nhanh</p>
          <div className="max-h-72 overflow-y-auto">
            {accounts.map((u) => (
              <button
                key={u.id}
                role="menuitem"
                onClick={async () => {
                  try {
                    await switchTo(u.id)
                    close()
                    toast.success(`Đã chuyển sang ${u.name}`)
                    nav(u.role === 'admin' ? '/admin' : u.role === 'learner' ? '/free' : '/')
                  } catch (e) {
                    toast.error((e as Error).message)
                  }
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left hover:bg-slate-50"
              >
                <Avatar name={u.name} size={28} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{u.name}</span>
                  <span className="block text-xs text-slate-500">
                    {ROLE_LABELS[u.role]} · {gradeLabel(u.grade)}
                  </span>
                </span>
                {u.id === me.id && <Check size={16} className="text-rose-600" />}
              </button>
            ))}
          </div>
          <div className="my-1 border-t border-slate-100" />
          <button
            role="menuitem"
            onClick={() => {
              logout()
              nav('/?mode=register')
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm hover:bg-slate-50"
          >
            <UserPlus size={16} /> Thêm tài khoản khác
          </button>
          <button
            role="menuitem"
            onClick={() => {
              session.forget(me.id)
              logout()
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-rose-600 hover:bg-rose-50"
          >
            <LogOut size={16} /> Đăng xuất
          </button>
        </div>
      )}
    </Dropdown>
  )
}

export default function AdminLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const loc = useLocation()
  const bottomItems: BottomTabItem[] = [
    { to: '/admin', label: 'Báo cáo', icon: BarChart3, end: true },
    { to: '/admin/users', label: 'Tài khoản', icon: Users },
    { to: '/admin/exams', label: 'Đề thi', icon: FileText },
    { to: '/admin/academic', label: 'Năm học', icon: CalendarClock },
    { to: '/admin/knowledge', label: 'Tri thức', icon: Zap },
  ]
  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 lg:block no-print">
        <AdminSidebar />
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div className="absolute inset-0 bg-[#0f2d6b]/45 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="safe-top safe-bottom absolute inset-y-0 left-0 w-72 bg-[#0d2457] shadow-2xl">
            <button className="btn-ghost absolute top-3 right-3 p-2 text-blue-100 hover:bg-white/10" onClick={() => setMobileOpen(false)} aria-label="Đóng menu">
              <X size={18} />
            </button>
            <AdminSidebar onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top relative z-30 flex min-h-16 shrink-0 items-center gap-3 border-b border-[#dcebff] bg-white/85 px-4 backdrop-blur no-print">
          <button className="btn-ghost p-2 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Mở menu">
            <Menu size={20} />
          </button>
          <span className="chip bg-rose-50 px-3 py-1 font-semibold text-rose-700 ring-1 ring-rose-200">
            <ShieldCheck size={13} /> Quản trị & Báo cáo
          </span>
          <div className="ml-auto">
            <AdminAccountMenu />
          </div>
        </header>
        <main className="pb-mobile-nav min-h-0 flex-1 overflow-y-auto">
          <div key={loc.pathname} className="page-enter mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
            <Outlet />
          </div>
        </main>
        <BottomNav items={bottomItems} accent="rose" />
      </div>
    </div>
  )
}
