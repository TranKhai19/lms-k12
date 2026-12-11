import { useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  CheckCircle2,
  ChevronDown,
  Compass,
  Eye,
  EyeOff,
  GraduationCap,
  Loader2,
  Lock,
  LogIn,
  Mail,
  Presentation,
  Settings,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
  UserPlus,
  WifiOff,
  Zap,
} from 'lucide-react'
import { useAuth } from '../lib/auth'
import { api, getApiBase, toBackendRole, useBackendStatus } from '../lib/api'
import { BOOK_SERIES, BRANCHES, GRADES, LEARNING_GOALS, gradeLabel, type BookSeries, type BranchId } from '../lib/curriculum'
import { db, session, settings } from '../lib/db'
import { ROLE_LABELS, type Role, type User } from '../lib/types'
import { Avatar, Modal } from '../components/ui'
import { BrandLogoMark, FooterBooksWave, GoogleLogo, SkyCloudsBackdrop } from '../components/BrandArt'

interface GradeTrackCard {
  id: string
  title: string
  subtitle: string
  cardClass: string
  img: string
  role: Role
  grade: number
  goal?: string
}

const GRADE_TRACKS: GradeTrackCard[] = [
  {
    id: 'g1-5',
    title: 'Lớp 1 – 5',
    subtitle: 'Tiểu học',
    cardClass: 'card-pastel-green',
    img: '/illustrations/grade-1-5.jpg',
    role: 'student',
    grade: 5,
  },
  {
    id: 'g6-9',
    title: 'Lớp 6 – 9',
    subtitle: 'THCS',
    cardClass: 'card-pastel-blue',
    img: '/illustrations/grade-6-9.jpg',
    role: 'student',
    grade: 8,
  },
  {
    id: 'g10-12',
    title: 'Lớp 10 – 12',
    subtitle: 'THPT',
    cardClass: 'card-pastel-purple',
    img: '/illustrations/grade-10-12.jpg',
    role: 'student',
    grade: 11,
  },
  {
    id: 'exam-prep',
    title: 'Ôn luyện\nthi tốt nghiệp',
    subtitle: 'THPT Quốc gia',
    cardClass: 'card-pastel-amber',
    img: '/illustrations/exam-trophy.jpg',
    role: 'learner',
    grade: 0,
    goal: LEARNING_GOALS[0],
  },
]

export default function AuthPage() {
  const { login, register, switchTo } = useAuth()
  const backendStatus = useBackendStatus()
  const nav = useNavigate()
  const [sp] = useSearchParams()
  const formRef = useRef<HTMLDivElement>(null)

  const [mode, setMode] = useState<'login' | 'register'>(sp.get('mode') === 'register' ? 'register' : 'login')
  const [selectedTrack, setSelectedTrack] = useState<string | null>(null)
  const [showPw, setShowPw] = useState(false)
  const [showDemos, setShowDemos] = useState(false)
  const [configOpen, setConfigOpen] = useState(false)
  const [apiUrlInput, setApiUrlInput] = useState(getApiBase())
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'student' as Role,
    grade: 6,
    bookSeries: BOOK_SERIES[0] as BookSeries,
    teachingBranch: 'tu-nhien' as BranchId,
    learningGoal: LEARNING_GOALS[0] as string,
  })

  const users = db.users.use()
  const saved = session.useSaved()
  const quick = users.filter((u) => !u.disabled && (saved.includes(u.id) || u.email.endsWith('@demo.vn')))
  const k12Quick = quick.filter((u) => u.role === 'student' || u.role === 'teacher')
  const learnerQuick = quick.filter((u) => u.role === 'learner')
  const adminQuick = quick.filter((u) => u.role === 'admin')

  const enterAs = async (u: User) => {
    setError('')
    setBusy(true)
    try {
      await switchTo(u.id)
      nav(u.role === 'admin' ? '/admin' : u.role === 'learner' ? '/free' : '/')
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const pickTrack = (track: GradeTrackCard) => {
    setSelectedTrack(track.id)
    setMode('register')
    setError('')
    setForm((prev) => ({
      ...prev,
      role: track.role,
      grade: track.grade,
      learningGoal: track.goal ?? prev.learningGoal,
    }))
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      if (mode === 'login') {
        const u = await login(form.email, form.password)
        nav(u.role === 'admin' ? '/admin' : u.role === 'learner' ? '/free' : '/')
      } else {
        if (form.name.trim().length < 2) throw new Error('Vui lòng nhập họ tên (tối thiểu 2 ký tự)')
        if (form.password.length < 6) throw new Error('Mật khẩu tối thiểu 6 ký tự')
        const u = await register({
          name: form.name.trim(),
          email: form.email,
          password: form.password,
          role: form.role,
          grade: form.role === 'learner' ? 0 : form.grade,
          bookSeries: form.bookSeries,
          teachingBranch: form.role === 'teacher' ? form.teachingBranch : undefined,
          learningGoal: form.role === 'learner' ? form.learningGoal : undefined,
        })
        nav(u.role === 'admin' ? '/admin' : u.role === 'learner' ? '/free' : '/')
      }
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const loginWithGoogle = async () => {
    setError('')
    setBusy(true)
    try {
      const { url } = await api.googleAuthUrl(toBackendRole(form.role))
      window.location.href = url
    } catch (err) {
      setError('Không lấy được link Google OAuth: ' + (err as Error).message)
      setBusy(false)
    }
  }

  const saveApiUrl = (e: React.FormEvent) => {
    e.preventDefault()
    settings.set({ apiBaseUrl: apiUrlInput.trim() })
    setConfigOpen(false)
    window.location.reload()
  }

  return (
    <div className="bg-sky-canvas relative flex min-h-full flex-col overflow-x-hidden">
      <SkyCloudsBackdrop />

      {/* Top Bar */}
      <header className="safe-top relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 pt-5 pb-2 sm:px-6 lg:pt-8">
        <div className="flex items-center gap-3">
          <BrandLogoMark className="h-12 w-14 shrink-0 drop-shadow-sm sm:h-14 sm:w-16" />
          <div className="leading-tight">
            <h1 className="text-xl font-extrabold tracking-tight text-[#0f2d6b] sm:text-2xl">Tự Học Thông Minh</h1>
            <p className="font-script text-base text-[#1b57c4] sm:text-lg">Học mọi lúc – Vững tương lai</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setConfigOpen(true)}
          aria-label="Cấu hình máy chủ Backend"
          title="Cấu hình Backend FastAPI"
          className="grid size-10 place-items-center rounded-full bg-white/80 text-[#1d5ee6] shadow-sm ring-1 ring-white/90 backdrop-blur transition hover:bg-white"
        >
          <Settings size={20} />
        </button>
      </header>

      {/* Backend Status Pill */}
      <div className="relative z-10 mt-2 flex justify-center px-4">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-xs font-semibold shadow-sm backdrop-blur sm:text-sm ${
            backendStatus === 'online'
              ? 'border-[#9ae6b4] bg-[#e6faee]/95 text-[#065f46]'
              : backendStatus === 'checking'
                ? 'border-[#bfdbfe] bg-white/85 text-[#3b557c]'
                : 'border-amber-200 bg-amber-50/95 text-amber-800'
          }`}
        >
          {backendStatus === 'online' ? (
            <>
              <Zap size={14} className="fill-[#16a34a] text-[#16a34a]" />
              <span>Backend FastAPI: Đã kết nối</span>
              <CheckCircle2 size={15} className="fill-[#16a34a] text-white" />
            </>
          ) : backendStatus === 'checking' ? (
            <>
              <Loader2 size={14} className="animate-spin text-brand-600" />
              <span>Đang kiểm tra kết nối Backend…</span>
            </>
          ) : (
            <>
              <WifiOff size={14} className="text-amber-600" />
              <span>Chế độ Demo cục bộ (Backend offline)</span>
            </>
          )}
        </span>
      </div>

      {/* Main Content: 1-col mobile matching mockup, 2-col balanced desktop */}
      <main className="relative z-10 mx-auto mt-5 grid w-full max-w-5xl flex-1 items-start gap-7 px-4 sm:px-6 lg:mt-8 lg:grid-cols-12 lg:gap-10">
        {/* Left/Top Column on Mobile: Auth Tabs & Card (Right column on Desktop) */}
        <section ref={formRef} className="lg:order-2 lg:col-span-6">
          {/* Pill Mode Switcher */}
          <div className="mb-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setMode('login')
                setError('')
              }}
              className={`flex items-center justify-center gap-2 rounded-full py-3 text-sm font-bold transition ${
                mode === 'login'
                  ? 'bg-gradient-to-r from-[#1890ff] to-[#1d4ed8] text-white shadow-[0_8px_20px_rgba(29,78,216,0.28)]'
                  : 'border border-[#d4e6fb] bg-white/95 text-[#143572] shadow-sm hover:bg-white'
              }`}
            >
              <UserIcon size={17} className={mode === 'login' ? 'text-white' : 'text-[#1d5ee6]'} />
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register')
                setError('')
              }}
              className={`flex items-center justify-center gap-2 rounded-full py-3 text-sm font-bold transition ${
                mode === 'register'
                  ? 'bg-gradient-to-r from-[#1890ff] to-[#1d4ed8] text-white shadow-[0_8px_20px_rgba(29,78,216,0.28)]'
                  : 'border border-[#d4e6fb] bg-white/95 text-[#143572] shadow-sm hover:bg-white'
              }`}
            >
              <UserPlus size={17} className={mode === 'register' ? 'text-white' : 'text-[#1d5ee6]'} />
              Tạo tài khoản
            </button>
          </div>

          {/* Auth Card */}
          <div className="card p-5 sm:p-6">
            <div className="mb-5 flex items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-[#1d5ee6]">
                {mode === 'login' ? <Mail size={22} /> : <UserPlus size={22} />}
              </span>
              <div>
                <h2 className="text-xl font-extrabold text-[#0f2d6b]">{mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</h2>
                <p className="text-xs text-[#546e93] sm:text-sm">
                  {mode === 'login' ? 'Nhập thông tin để bắt đầu học' : 'Chọn vai trò & khối lớp để AI cá nhân hóa bài học'}
                </p>
              </div>
            </div>

            <form onSubmit={submit} className="space-y-3.5">
              {mode === 'register' && (
                <>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['student', 'Học sinh', GraduationCap],
                        ['learner', 'Học tự do', Compass],
                        ['teacher', 'Giáo viên', Presentation],
                      ] as const
                    ).map(([r, label, Icon]) => (
                      <button
                        type="button"
                        key={r}
                        onClick={() => setForm({ ...form, role: r, grade: r === 'learner' ? 0 : form.grade || 6 })}
                        className={`flex flex-col items-center gap-1 rounded-2xl border-2 px-2 py-2.5 text-xs font-bold transition ${
                          form.role === r
                            ? 'border-[#1d5ee6] bg-brand-50 text-[#0f2d6b]'
                            : 'border-[#dcebff] bg-[#f8fbff] text-[#4b6488] hover:border-brand-300'
                        }`}
                      >
                        <Icon size={18} className={form.role === r ? 'text-[#1d5ee6]' : 'text-[#6c86ab]'} />
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <UserIcon size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#1d5ee6]" />
                    <input
                      id="name"
                      placeholder="Họ và tên của bạn"
                      aria-label="Họ và tên"
                      className="input pl-10"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      autoComplete="name"
                    />
                  </div>

                  {form.role === 'learner' ? (
                    <div>
                      <label className="label text-xs" htmlFor="goal">
                        Mục tiêu tự học
                      </label>
                      <select
                        id="goal"
                        className="input"
                        value={form.learningGoal}
                        onChange={(e) => setForm({ ...form, learningGoal: e.target.value })}
                      >
                        {LEARNING_GOALS.map((g) => (
                          <option key={g}>{g}</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="label text-xs" htmlFor="grade">
                          {form.role === 'teacher' ? 'Lớp đang dạy' : 'Khối lớp'}
                        </label>
                        <select
                          id="grade"
                          className="input"
                          value={form.grade}
                          onChange={(e) => setForm({ ...form, grade: +e.target.value })}
                        >
                          {GRADES.map((g) => (
                            <option key={g} value={g}>
                              Lớp {g}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="label text-xs" htmlFor="book">
                          Bộ sách SGK
                        </label>
                        <select
                          id="book"
                          className="input"
                          value={form.bookSeries}
                          onChange={(e) => setForm({ ...form, bookSeries: e.target.value as BookSeries })}
                        >
                          {BOOK_SERIES.map((b) => (
                            <option key={b}>{b}</option>
                          ))}
                        </select>
                      </div>
                      {form.role === 'teacher' && (
                        <div className="col-span-2">
                          <label className="label text-xs" htmlFor="tbranch">
                            Khối chuyên môn giảng dạy
                          </label>
                          <select
                            id="tbranch"
                            className="input"
                            value={form.teachingBranch}
                            onChange={(e) => setForm({ ...form, teachingBranch: e.target.value as BranchId })}
                          >
                            {BRANCHES.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name} ({b.desc})
                              </option>
                            ))}
                          </select>
                          <p className="mt-1 text-[11px] text-[#546e93]">
                            Giáo viên chỉ truy cập khối đang giảng dạy và khối Ngoại ngữ.
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}

              <div className="relative">
                <Mail size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#1d5ee6]" />
                <input
                  id="email"
                  type="email"
                  required
                  placeholder="Email hoặc tên đăng nhập"
                  aria-label="Email hoặc tên đăng nhập"
                  className="input pl-10"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  autoComplete="email"
                />
              </div>

              <div className="relative">
                <Lock size={17} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-[#1d5ee6]" />
                <input
                  id="pw"
                  type={showPw ? 'text' : 'password'}
                  required
                  placeholder="Mật khẩu"
                  aria-label="Mật khẩu"
                  className="input pr-11 pl-10"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-[#3b557c] transition hover:bg-brand-50 hover:text-[#0f2d6b]"
                >
                  {showPw ? <Eye size={18} /> : <EyeOff size={18} />}
                </button>
              </div>

              {error && (
                <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                  {error}
                </p>
              )}

              <button className="btn-primary w-full rounded-2xl py-3 text-base" disabled={busy}>
                {busy ? <Loader2 size={18} className="animate-spin" /> : mode === 'login' ? <LogIn size={18} /> : <UserPlus size={18} />}
                {mode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản ngay'}
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-[#e2eeff]" />
                <span className="px-3 text-xs font-medium text-[#6b82a4]">Hoặc</span>
                <div className="flex-1 border-t border-[#e2eeff]" />
              </div>

              <button
                type="button"
                onClick={loginWithGoogle}
                disabled={busy}
                className="btn-outline w-full rounded-2xl py-2.5 text-sm font-semibold"
              >
                <GoogleLogo className="size-5" />
                Tiếp tục với Google
              </button>
            </form>
          </div>
        </section>

        {/* Grade Picker + Quick Demo Section (Left column on Desktop, below card on Mobile) */}
        <section className="space-y-5 lg:order-1 lg:col-span-6">
          <div>
            <div className="mb-3 flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-white/85 text-[#1d5ee6] shadow-sm">
                <GraduationCap size={20} />
              </span>
              <div>
                <h2 className="text-lg font-extrabold text-[#0f2d6b]">Chọn khối lớp</h2>
                <p className="text-xs text-[#4b6488] sm:text-sm">Học sinh từ lớp 1 đến lớp 12 · Bấm để tạo tài khoản nhanh</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {GRADE_TRACKS.map((track) => {
                const active = selectedTrack === track.id
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => pickTrack(track)}
                    className={`${track.cardClass} group flex items-center gap-2.5 rounded-3xl p-2.5 text-left shadow-[0_6px_18px_rgba(15,45,107,0.06)] transition hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(29,78,216,0.12)] sm:gap-3 sm:p-3 ${
                      active ? 'ring-2 ring-[#1d5ee6] ring-offset-2 ring-offset-[#eef7ff]' : ''
                    }`}
                  >
                    <img
                      src={track.img}
                      alt={track.title.replace('\n', ' ')}
                      className="size-14 shrink-0 rounded-2xl object-cover sm:size-16"
                      loading="eager"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="whitespace-pre-line text-sm leading-tight font-extrabold sm:text-base">{track.title}</p>
                      <p className="mt-0.5 text-[11px] font-medium opacity-75">{track.subtitle}</p>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Collapsible Demo Quick-Switch (keeps mobile screen clean like mockup) */}
          <div className="rounded-3xl border border-[#d6e9ff] bg-white/85 p-3.5 shadow-sm backdrop-blur">
            <button
              type="button"
              onClick={() => setShowDemos((v) => !v)}
              className="flex w-full items-center justify-between gap-2 text-left"
              aria-expanded={showDemos}
            >
              <span className="flex items-center gap-2 text-sm font-bold text-[#0f2d6b]">
                <Sparkles size={16} className="text-[#1d5ee6]" />
                Vào dùng thử nhanh (Tài khoản Demo)
              </span>
              <ChevronDown size={17} className={`text-[#4b6488] transition ${showDemos ? 'rotate-180' : ''}`} />
            </button>

            {showDemos && (
              <div className="mt-3.5 space-y-3 border-t border-[#e6f1ff] pt-3.5">
                {k12Quick.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-bold tracking-wide text-[#546e93] uppercase">Học sinh K–12 & Giáo viên</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {k12Quick.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => enterAs(u)}
                          disabled={busy}
                          className="flex items-center gap-2.5 rounded-2xl border border-[#dcebff] bg-[#f8fbff] p-2.5 text-left transition hover:border-brand-300 hover:bg-brand-50"
                        >
                          <Avatar name={u.name} size={28} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-bold text-[#0f2d6b]">{u.name}</span>
                            <span className="block truncate text-[11px] text-[#546e93]">
                              {ROLE_LABELS[u.role]} · {gradeLabel(u.grade)}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {learnerQuick.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-bold tracking-wide text-emerald-700 uppercase">Người học tự do</p>
                    <div className="grid gap-2">
                      {learnerQuick.map((u) => (
                        <button
                          key={u.id}
                          type="button"
                          onClick={() => enterAs(u)}
                          disabled={busy}
                          className="flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-2.5 text-left transition hover:bg-emerald-50"
                        >
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-emerald-600 text-white">
                            <Compass size={15} />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-bold text-emerald-950">{u.name}</span>
                            <span className="block truncate text-[11px] text-emerald-700">{u.learningGoal}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {adminQuick.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-bold tracking-wide text-rose-600 uppercase">Cổng Quản trị (Admin)</p>
                    {adminQuick.map((u) => (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => enterAs(u)}
                        disabled={busy}
                        className="flex w-full items-center gap-2.5 rounded-2xl bg-[#0f2d6b] px-3 py-2.5 text-left text-white transition hover:bg-[#163d8a]"
                      >
                        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-rose-500">
                          <ShieldCheck size={15} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-bold">{u.name}</span>
                          <span className="block truncate text-[11px] text-blue-200">Báo cáo, quản lý tài khoản & đề thi</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <p className="text-[11px] text-[#6b82a4]">Mật khẩu mặc định các tài khoản demo: 123456</p>
              </div>
            )}
          </div>
        </section>
      </main>

      {/* Bottom Slogan & Wave */}
      <footer className="relative z-10 mt-6">
        <div className="mx-auto max-w-5xl px-6 text-center sm:text-left lg:text-center">
          <p className="font-script text-2xl leading-snug text-[#1552b8] sm:text-3xl">
            Học tập hôm nay
            <br />
            Thành công ngày mai!
          </p>
          <p className="mt-1 text-[11px] font-medium text-[#4b6488]">
            Theo Chương trình GDPT 2018 · Kết nối tri thức · Chân trời sáng tạo · Cánh Diều
          </p>
        </div>
        <FooterBooksWave />
      </footer>

      {/* Quick Backend Config Modal (Gear Button) */}
      <Modal open={configOpen} onClose={() => setConfigOpen(false)} title="Cấu hình kết nối Backend">
        <form onSubmit={saveApiUrl} className="space-y-4">
          <p className="text-sm text-[#4b6488]">
            Nhập địa chỉ máy chủ FastAPI (mặc định dùng <code className="rounded bg-brand-50 px-1.5 py-0.5 text-xs text-brand-700">{getApiBase()}</code>).
          </p>
          <div>
            <label className="label" htmlFor="api-base-url">
              Backend API Base URL
            </label>
            <input
              id="api-base-url"
              className="input"
              value={apiUrlInput}
              onChange={(e) => setApiUrlInput(e.target.value)}
              placeholder="https://www.lms-k12.cv"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-outline" onClick={() => setConfigOpen(false)}>
              Hủy
            </button>
            <button type="submit" className="btn-primary">
              Lưu & Kết nối lại
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
