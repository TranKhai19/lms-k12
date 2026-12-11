import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Check,
  ChevronDown,
  FileText,
  GraduationCap,
  History,
  LayoutDashboard,
  Library,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { useAuth, useMe } from '../lib/auth'
import { useBackendStatus } from '../lib/api'
import { db, session, settings } from '../lib/db'
import { formatSchoolYear, getAcademicConfig, officialGradeOf } from '../lib/academic'
import { allowedBranchesFor, getBranch, LEVELS, gradeLabel, levelOf } from '../lib/curriculum'
import { ROLE_LABELS } from '../lib/types'
import { toast } from '../lib/toast'
import { Avatar, BranchIcon, Dropdown } from './ui'
import { BrandLogoMark } from './BrandArt'
import BottomNav, { type BottomTabItem } from './BottomNav'

function GradeSwitcher() {
  const me = useMe()
  const { updateMe } = useAuth()
  const currentGrade = me.grade || 9
  const official = officialGradeOf(me)
  const { currentSchoolYear } = getAcademicConfig()
  const schoolYear = me.academicYear ?? currentSchoolYear
  const viewingOther = me.role === 'student' && official > 0 && currentGrade !== official
  return (
    <Dropdown
      trigger={(open) => (
        <button className={`btn-outline px-3 ${viewingOther ? 'border-amber-300 bg-amber-50/70' : ''}`} aria-haspopup="menu" aria-expanded={open}>
          <GraduationCap size={16} className={viewingOther ? 'text-amber-600' : 'text-brand-600'} />
          <span>
            Lớp {currentGrade}
            <span className="hidden font-normal text-slate-400 sm:inline">
              {viewingOther ? ` (chính thức: Lớp ${official})` : ` · ${levelOf(currentGrade)}`}
            </span>
          </span>
          <ChevronDown size={14} />
        </button>
      )}
    >
      {(close) => (
        <div className="w-72 p-2" role="menu">
          {me.role === 'student' && official > 0 && (
            <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl bg-brand-50 px-2.5 py-2 text-xs">
              <div>
                <p className="font-semibold text-brand-800">Lớp chính thức: Lớp {official}</p>
                <p className="text-[11px] text-brand-600">Năm học {formatSchoolYear(schoolYear)} · Tự nâng lớp</p>
              </div>
              {viewingOther && (
                <button
                  role="menuitem"
                  onClick={() => {
                    updateMe({ grade: official })
                    close()
                  }}
                  className="btn-primary px-2 py-1 text-[11px]"
                >
                  Về lớp {official}
                </button>
              )}
            </div>
          )}
          <p className="px-1 pb-2 text-xs font-medium text-slate-500">
            {me.role === 'teacher' ? 'Chuyển nhanh lớp đang dạy' : 'Xem nhanh kiến thức lớp khác (không đổi lớp chính thức)'}
          </p>
          {LEVELS.map((l) => (
            <div key={l.name} className="mb-2">
              <p className="px-1 pb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">{l.name}</p>
              <div className="flex flex-wrap gap-1.5">
                {l.grades.map((g) => (
                  <button
                    key={g}
                    role="menuitemradio"
                    aria-checked={g === currentGrade}
                    onClick={() => {
                      updateMe({ grade: g })
                      close()
                    }}
                    className={`size-10 rounded-xl text-sm font-semibold transition ${
                      g === currentGrade
                        ? 'bg-brand-600 text-white'
                        : me.role === 'student' && g === official
                          ? 'bg-brand-50 text-brand-700 ring-1 ring-brand-300'
                          : 'bg-slate-100 text-slate-700 hover:bg-brand-50 hover:text-brand-700'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </Dropdown>
  )
}

function AccountSwitcher() {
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
            <span className="block text-xs text-slate-500">{ROLE_LABELS[me.role]}</span>
          </span>
          <ChevronDown size={14} className="text-slate-400" />
        </button>
      )}
    >
      {(close) => (
        <div role="menu">
          <p className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-slate-500">Chuyển tài khoản / cổng truy cập</p>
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
                {u.id === me.id && <Check size={16} className="text-brand-600" />}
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
            <UserPlus size={16} /> Tạo / thêm tài khoản khác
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

function NavItem({ to, icon, children, end, onClick }: { to: string; icon: React.ReactNode; children: React.ReactNode; end?: boolean; onClick?: () => void }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
          isActive
            ? 'bg-gradient-to-r from-[#1890ff] to-[#1d4ed8] text-white shadow-[0_6px_16px_rgba(29,78,216,0.25)]'
            : 'text-[#3b557c] hover:bg-brand-50 hover:text-[#0f2d6b]'
        }`
      }
    >
      {icon}
      {children}
    </NavLink>
  )
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const me = useMe()
  const loc = useLocation()
  const params = new URLSearchParams(loc.search)
  const teacher = me.role === 'teacher'
  const allowedBranches = allowedBranchesFor(me)
  const teacherScopeLabel = teacher ? `GV ${getBranch(me.teachingBranch ?? 'tu-nhien').short}` : 'Học sinh K–12'
  return (
    <nav className="flex h-full flex-col gap-1 p-3.5" aria-label="Điều hướng chính">
      <div className="mb-4 flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#e3f3ff] to-[#f4faff] px-3 py-2.5 ring-1 ring-[#d6ebff]">
        <BrandLogoMark className="h-9 w-10 shrink-0" />
        <div className="min-w-0 leading-tight">
          <p className="truncate font-extrabold tracking-tight text-[#0f2d6b]">Tự Học Thông Minh</p>
          <p className="truncate text-[11px] font-medium text-[#2c62c9]">{teacherScopeLabel}</p>
        </div>
      </div>
      <NavItem to="/" end icon={<LayoutDashboard size={18} />} onClick={onNavigate}>
        Tổng quan
      </NavItem>
      <p className="mt-3 px-3 pb-1 text-[11px] font-bold tracking-wider text-[#7390b8] uppercase">Hỏi đáp AI</p>
      {allowedBranches.map((b) => {
        const active = loc.pathname.startsWith('/chat') && (params.get('branch') ?? '') === b.id
        return (
          <NavLink
            key={b.id}
            to={`/chat?branch=${b.id}`}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
              active
                ? 'bg-gradient-to-r from-[#1890ff] to-[#1d4ed8] text-white shadow-[0_6px_16px_rgba(29,78,216,0.25)]'
                : 'text-[#3b557c] hover:bg-brand-50 hover:text-[#0f2d6b]'
            }`}
          >
            <BranchIcon branch={b.id} size={18} active={active} />
            {b.short}
          </NavLink>
        )
      })}
      <p className="mt-3 px-3 pb-1 text-[11px] font-bold tracking-wider text-[#7390b8] uppercase">{teacher ? 'Workspace giáo viên' : 'Luyện tập'}</p>
      <NavItem to="/exams" icon={<FileText size={18} />} onClick={onNavigate}>
        {teacher ? 'Kho đề của tôi' : 'Tạo & giải đề'}
      </NavItem>
      <NavItem to="/classes" icon={<Users size={18} />} onClick={onNavigate}>
        {teacher ? 'Lớp dạy thêm' : 'Lớp học của tôi'}
      </NavItem>
      {!teacher && (
        <NavItem to="/history" icon={<History size={18} />} onClick={onNavigate}>
          Hồ sơ các năm học
        </NavItem>
      )}
      <NavItem to="/library" icon={<Library size={18} />} onClick={onNavigate}>
        Thư viện SGK
      </NavItem>
      <div className="mt-auto">
        <NavItem to="/settings" icon={<Settings size={18} />} onClick={onNavigate}>
          Cài đặt
        </NavItem>
      </div>
    </nav>
  )
}

export default function Layout() {
  const me = useMe()
  const [mobileOpen, setMobileOpen] = useState(false)
  const s = settings.use()
  const backendStatus = useBackendStatus()
  const loc = useLocation()
  const fullBleed = loc.pathname.startsWith('/chat')
  const teacher = me.role === 'teacher'
  const bottomItems: BottomTabItem[] = teacher
    ? [
        { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
        { to: '/chat', label: 'Hỏi AI', icon: MessageCircle },
        { to: '/exams', label: 'Kho đề', icon: FileText },
        { to: '/classes', label: 'Lớp dạy', icon: Users },
        { to: '/settings', label: 'Cài đặt', icon: Settings },
      ]
    : [
        { to: '/', label: 'Tổng quan', icon: LayoutDashboard, end: true },
        { to: '/chat', label: 'Hỏi AI', icon: MessageCircle },
        { to: '/exams', label: 'Giải đề', icon: FileText },
        { to: '/classes', label: 'Lớp học', icon: Users },
        { to: '/history', label: 'Hồ sơ', icon: History },
      ]
  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 border-r border-[#dcebff] bg-white/90 backdrop-blur lg:block">
        <Sidebar />
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#0f2d6b]/35 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="safe-top safe-bottom absolute inset-y-0 left-0 w-72 bg-white shadow-2xl">
            <button className="btn-ghost absolute top-3 right-3 p-2" onClick={() => setMobileOpen(false)} aria-label="Đóng menu">
              <X size={18} />
            </button>
            <Sidebar onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top relative z-30 flex min-h-16 shrink-0 items-center gap-3 border-b border-[#dcebff] bg-white/85 px-4 backdrop-blur no-print">
          <button className="btn-ghost p-2 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Mở menu">
            <Menu size={20} />
          </button>
          <GradeSwitcher />
          {backendStatus === 'online' ? (
            <NavLink to="/chat" className="chip hidden border border-[#9ae6b4] bg-[#e6faee] text-[#065f46] sm:inline-flex">
              <span className="size-2 rounded-full bg-emerald-500" /> AI: Sẵn sàng
            </NavLink>
          ) : !s.apiKey ? (
            <NavLink to="/settings" className="chip hidden border border-amber-200 bg-amber-50 text-amber-800 sm:inline-flex">
              <MessageCircle size={12} /> Chế độ Demo cục bộ · Cài đặt AI
            </NavLink>
          ) : null}
          <div className="ml-auto">
            <AccountSwitcher />
          </div>
        </header>
        <main className={`pb-mobile-nav min-h-0 flex-1 ${fullBleed ? 'overflow-hidden' : 'overflow-y-auto'}`}>
          {fullBleed ? (
            <Outlet />
          ) : (
            <div key={loc.pathname} className="page-enter mx-auto max-w-6xl p-4 sm:p-6 lg:p-8">
              <Outlet />
            </div>
          )}
        </main>
        <BottomNav items={bottomItems} accent="brand" />
      </div>
    </div>
  )
}
