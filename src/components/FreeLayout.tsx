import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Check,
  ChevronDown,
  Compass,
  FileText,
  FileUp,
  Globe,
  History,
  Library,
  LogOut,
  Menu,
  MessageCircle,
  Settings,
  Sparkles,
  Target,
  UserPlus,
  X,
} from 'lucide-react'
import { useAuth, useMe } from '../lib/auth'
import { useBackendStatus } from '../lib/api'
import { db, session, settings } from '../lib/db'
import { BRANCHES, LEARNING_GOALS, gradeLabel } from '../lib/curriculum'
import { ROLE_LABELS } from '../lib/types'
import { toast } from '../lib/toast'
import { Avatar, BranchIcon, Dropdown } from './ui'
import { BrandLogoMark } from './BrandArt'
import BottomNav, { type BottomTabItem } from './BottomNav'

const SCOPE_OPTIONS = [
  { grade: 0, label: 'Tự do / Liên cấp (K–12)', desc: 'Mở toàn bộ môn 3 nhánh' },
  { grade: 5, label: 'Khối Tiểu học (1–5)', desc: 'Kiến thức căn bản Tiểu học' },
  { grade: 9, label: 'Khối THCS (6–9)', desc: 'Ôn thi vào 10 & nền tảng THCS' },
  { grade: 12, label: 'Khối THPT (10–12)', desc: 'Ôn thi Tốt nghiệp THPT / ĐH' },
]

function GoalSwitcher() {
  const me = useMe()
  const { updateMe } = useAuth()
  const currentGoal = me.learningGoal || LEARNING_GOALS[0]
  return (
    <Dropdown
      trigger={(open) => (
        <button className="btn-outline max-w-64 px-3" aria-haspopup="menu" aria-expanded={open}>
          <Target size={16} className="shrink-0 text-emerald-600" />
          <span className="truncate text-left">{currentGoal}</span>
          <ChevronDown size={14} className="shrink-0" />
        </button>
      )}
    >
      {(close) => (
        <div className="w-80 p-2" role="menu">
          <p className="px-2 pb-1.5 text-xs font-semibold text-slate-400 uppercase">Mục tiêu tự học</p>
          {LEARNING_GOALS.map((g) => (
            <button
              key={g}
              role="menuitemradio"
              aria-checked={currentGoal === g}
              onClick={() => {
                updateMe({ learningGoal: g })
                close()
              }}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition ${currentGoal === g ? 'bg-emerald-50 font-semibold text-emerald-800' : 'text-slate-700 hover:bg-slate-50'}`}
            >
              <span className="flex-1">{g}</span>
              {currentGoal === g && <Check size={15} className="text-emerald-600" />}
            </button>
          ))}
          <div className="my-2 border-t border-slate-100" />
          <p className="px-2 pb-1.5 text-xs font-semibold text-slate-400 uppercase">Phạm vi kiến thức tra cứu</p>
          <div className="grid grid-cols-2 gap-1.5">
            {SCOPE_OPTIONS.map((opt) => (
              <button
                key={opt.grade}
                role="menuitem"
                onClick={() => {
                  updateMe({ grade: opt.grade })
                  close()
                }}
                className={`rounded-xl px-2.5 py-2 text-left transition ${me.grade === opt.grade ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-emerald-50'}`}
              >
                <span className="block text-xs font-semibold">{opt.label}</span>
                <span className={`block text-[10px] ${me.grade === opt.grade ? 'text-white/80' : 'text-slate-500'}`}>{opt.desc}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </Dropdown>
  )
}

function FreeAccountMenu() {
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
            <span className="block text-xs text-emerald-600">{ROLE_LABELS[me.role]}</span>
          </span>
          <ChevronDown size={14} className="text-slate-400" />
        </button>
      )}
    >
      {(close) => (
        <div role="menu">
          <p className="px-2.5 pt-1.5 pb-1 text-xs font-medium text-slate-500">Chuyển không gian / tài khoản</p>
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
                {u.id === me.id && <Check size={16} className="text-emerald-600" />}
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

function FreeNavItem({ to, icon, children, end, onClick }: { to: string; icon: React.ReactNode; children: React.ReactNode; end?: boolean; onClick?: () => void }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
          isActive
            ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-[0_6px_16px_rgba(16,185,129,0.28)]'
            : 'text-[#3b557c] hover:bg-emerald-50 hover:text-emerald-900'
        }`
      }
    >
      {icon}
      {children}
    </NavLink>
  )
}

function FreeSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const loc = useLocation()
  const params = new URLSearchParams(loc.search)
  return (
    <nav className="flex h-full flex-col gap-1 p-3.5" aria-label="Điều hướng tự học">
      <div className="mb-4 flex items-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#dcfce7] to-[#effaf3] px-3 py-2.5 ring-1 ring-emerald-200">
        <BrandLogoMark className="h-9 w-10 shrink-0" />
        <div className="min-w-0 leading-tight">
          <p className="truncate font-extrabold tracking-tight text-[#0f2d6b]">Tự Học Thông Minh</p>
          <p className="truncate text-[11px] font-semibold text-emerald-700">Không gian Tự học</p>
        </div>
      </div>

      <FreeNavItem to="/free" end icon={<Sparkles size={18} />} onClick={onNavigate}>
        Trang tự học
      </FreeNavItem>
      <FreeNavItem to="/roadmap" icon={<Compass size={18} />} onClick={onNavigate}>
        Lộ trình & mục tiêu
      </FreeNavItem>

      <p className="mt-3 px-3 pb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">Hỏi đáp liên cấp</p>
      {BRANCHES.map((b) => {
        const active = loc.pathname.startsWith('/chat') && (params.get('branch') ?? '') === b.id
        return (
          <NavLink
            key={b.id}
            to={`/chat?branch=${b.id}`}
            onClick={onNavigate}
            className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-semibold transition ${
              active
                ? 'bg-gradient-to-r from-emerald-500 to-teal-600 text-white shadow-[0_6px_16px_rgba(16,185,129,0.28)]'
                : 'text-[#3b557c] hover:bg-emerald-50 hover:text-emerald-900'
            }`}
          >
            <BranchIcon branch={b.id} size={18} active={active} />
            {b.short}
          </NavLink>
        )
      })}

      <p className="mt-3 px-3 pb-1 text-xs font-semibold tracking-wide text-slate-400 uppercase">Luyện đề & Cộng đồng</p>
      <FreeNavItem to="/exams" icon={<FileText size={18} />} onClick={onNavigate}>
        Đề luyện & Giải đề
      </FreeNavItem>
      <FreeNavItem to="/exams/new?import=1" icon={<FileUp size={18} />} onClick={onNavigate}>
        Bóc tách đề có sẵn
      </FreeNavItem>
      <FreeNavItem to="/classes" icon={<Globe size={18} />} onClick={onNavigate}>
        Lớp học mở công khai
      </FreeNavItem>
      <FreeNavItem to="/history" icon={<History size={18} />} onClick={onNavigate}>
        Hồ sơ các năm học
      </FreeNavItem>
      <FreeNavItem to="/library" icon={<Library size={18} />} onClick={onNavigate}>
        Tài liệu cá nhân (RAG)
      </FreeNavItem>

      <div className="mt-auto">
        <FreeNavItem to="/settings" icon={<Settings size={18} />} onClick={onNavigate}>
          Cài đặt
        </FreeNavItem>
      </div>
    </nav>
  )
}

export default function FreeLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const s = settings.use()
  const backendStatus = useBackendStatus()
  const loc = useLocation()
  const fullBleed = loc.pathname.startsWith('/chat')
  const bottomItems: BottomTabItem[] = [
    { to: '/free', label: 'Tự học', icon: Sparkles, end: true },
    { to: '/chat', label: 'Hỏi AI', icon: MessageCircle },
    { to: '/roadmap', label: 'Lộ trình', icon: Compass },
    { to: '/exams', label: 'Đề thi', icon: FileText },
    { to: '/classes', label: 'Lớp mở', icon: Globe },
  ]
  return (
    <div className="flex h-full">
      <aside className="hidden w-64 shrink-0 border-r border-[#dcebff] bg-white/90 backdrop-blur lg:block">
        <FreeSidebar />
      </aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-[#0f2d6b]/35 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="safe-top safe-bottom absolute inset-y-0 left-0 w-72 bg-white shadow-2xl">
            <button className="btn-ghost absolute top-3 right-3 p-2" onClick={() => setMobileOpen(false)} aria-label="Đóng menu">
              <X size={18} />
            </button>
            <FreeSidebar onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="safe-top relative z-30 flex min-h-16 shrink-0 items-center gap-3 border-b border-[#dcebff] bg-white/85 px-4 backdrop-blur no-print">
          <button className="btn-ghost p-2 lg:hidden" onClick={() => setMobileOpen(true)} aria-label="Mở menu">
            <Menu size={20} />
          </button>
          <GoalSwitcher />
          {backendStatus === 'online' ? (
            <NavLink to="/chat" className="chip hidden border border-[#9ae6b4] bg-[#e6faee] text-[#065f46] sm:inline-flex">
              <span className="size-2 rounded-full bg-emerald-500" /> AI: Sẵn sàng
            </NavLink>
          ) : !s.apiKey ? (
            <NavLink to="/settings" className="chip hidden border border-amber-200 bg-amber-50 text-amber-800 sm:inline-flex">
              <MessageCircle size={12} /> Chế độ Demo cục bộ
            </NavLink>
          ) : null}
          <div className="ml-auto">
            <FreeAccountMenu />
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
        <BottomNav items={bottomItems} accent="emerald" />
      </div>
    </div>
  )
}
