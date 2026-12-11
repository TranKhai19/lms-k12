import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from './lib/auth'
import type { Role } from './lib/types'
import { initNativeApp } from './lib/native'
import Layout from './components/Layout'
import AdminLayout from './components/AdminLayout'
import FreeLayout from './components/FreeLayout'
import AuthPage from './pages/AuthPage'
import { Toaster } from './components/ui'

const Dashboard = lazy(() => import('./pages/Dashboard'))
const FreeDashboard = lazy(() => import('./pages/FreeDashboard'))
const ChatPage = lazy(() => import('./pages/ChatPage'))
const ExamsPage = lazy(() => import('./pages/ExamsPage'))
const ExamEditor = lazy(() => import('./pages/ExamEditor'))
const ExamTake = lazy(() => import('./pages/ExamTake'))
const SubmissionView = lazy(() => import('./pages/SubmissionView'))
const ClassesPage = lazy(() => import('./pages/ClassesPage'))
const ClassDetail = lazy(() => import('./pages/ClassDetail'))
const LibraryPage = lazy(() => import('./pages/LibraryPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const ExamPrint = lazy(() => import('./pages/ExamPrint'))
const RoadmapPage = lazy(() => import('./pages/RoadmapPage'))
const AdminPage = lazy(() => import('./pages/AdminPage'))
const HistoryPage = lazy(() => import('./pages/HistoryPage'))

function PageLoader() {
  return (
    <div className="grid min-h-[45vh] place-items-center">
      <div className="flex items-center gap-2.5 rounded-full border border-[#dcebff] bg-white px-4 py-2 text-sm font-medium text-[#3b557c] shadow-sm">
        <span className="size-2.5 animate-pulse rounded-full bg-brand-500" />
        Đang tải nội dung…
      </div>
    </div>
  )
}

function GoogleOAuthCallback() {
  const { completeGoogleLogin } = useAuth()
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const [err, setErr] = useState('')

  useEffect(() => {
    const code = sp.get('code')
    const role = (sp.get('role') as Role | null) ?? 'student'
    if (!code) {
      setErr('Thiếu mã xác thực Google (code).')
      return
    }
    completeGoogleLogin(code, role)
      .then((u) => nav(u.role === 'admin' ? '/admin' : u.role === 'learner' ? '/free' : '/', { replace: true }))
      .catch((e: Error) => setErr(e.message || 'Đăng nhập Google thất bại'))
  }, [sp, completeGoogleLogin, nav])

  if (err) {
    return (
      <div className="grid min-h-full place-items-center p-6">
        <div className="card max-w-md p-6 text-center">
          <h1 className="text-lg font-bold text-rose-600">Đăng nhập Google thất bại</h1>
          <p className="mt-2 text-sm text-slate-600">{err}</p>
          <button className="btn-primary mt-4" onClick={() => nav('/', { replace: true })}>Quay lại đăng nhập</button>
        </div>
      </div>
    )
  }
  return <PageLoader />
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (this.state.error) {
      return (
        <div className="grid min-h-full place-items-center p-6">
          <div className="card max-w-md p-6 text-center">
            <h1 className="text-lg font-bold text-rose-600">Đã xảy ra lỗi hiển thị</h1>
            <p className="mt-2 text-sm text-slate-600">{this.state.error.message}</p>
            <button className="btn-primary mt-4" onClick={() => window.location.reload()}>
              Tải lại trang
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export default function App() {
  const { user } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const pathRef = useRef(loc.pathname)
  pathRef.current = loc.pathname

  useEffect(() => {
    const roots = new Set(['/', '/free', '/admin'])
    return initNativeApp(() => {
      if (roots.has(pathRef.current)) return false
      nav(-1)
      return true
    })
  }, [nav])

  return (
    <ErrorBoundary>
      <Suspense fallback={<PageLoader />}>
      {!user ? (
        <Routes>
          <Route path="/auth/google/callback" element={<GoogleOAuthCallback />} />
          <Route path="*" element={<AuthPage />} />
        </Routes>
      ) : user.role === 'admin' ? (
        /* 1. CỔNG QUẢN TRỊ ADMIN RIÊNG BIỆT */
        <Routes>
          <Route path="/exams/:id/print" element={<ExamPrint />} />
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminPage section="reports" />} />
            <Route path="users" element={<AdminPage section="users" />} />
            <Route path="exams" element={<AdminPage section="exams" />} />
            <Route path="exams/new" element={<ExamEditor />} />
            <Route path="exams/:id/edit" element={<ExamEditor />} />
            <Route path="classes" element={<AdminPage section="classes" />} />
            <Route path="academic" element={<AdminPage section="academic" />} />
            <Route path="knowledge" element={<AdminPage section="knowledge" />} />
            <Route path="library" element={<LibraryPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/admin" replace />} />
        </Routes>
      ) : user.role === 'learner' ? (
        /* 2. KHÔNG GIAN NGƯỜI HỌC TỰ DO RIÊNG BIỆT */
        <Routes>
          <Route path="/exams/:id/print" element={<ExamPrint />} />
          <Route element={<FreeLayout />}>
            <Route path="free" element={<FreeDashboard />} />
            <Route path="chat" element={<ChatPage />} />
            <Route path="chat/:sessionId" element={<ChatPage />} />
            <Route path="roadmap" element={<RoadmapPage />} />
            <Route path="exams" element={<ExamsPage />} />
            <Route path="exams/new" element={<ExamEditor />} />
            <Route path="exams/:id/edit" element={<ExamEditor />} />
            <Route path="exams/:id/take" element={<ExamTake />} />
            <Route path="submissions/:id" element={<SubmissionView />} />
            <Route path="classes" element={<ClassesPage />} />
            <Route path="classes/:id" element={<ClassDetail />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="library" element={<LibraryPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/free" replace />} />
          </Route>
        </Routes>
      ) : (
        /* 3. KHÔNG GIAN HỌC SINH K–12 & WORKSPACE GIÁO VIÊN */
        <Routes>
          <Route path="/exams/:id/print" element={<ExamPrint />} />
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="chat" element={<ChatPage />} />
            <Route path="chat/:sessionId" element={<ChatPage />} />
            <Route path="exams" element={<ExamsPage />} />
            <Route path="exams/new" element={<ExamEditor />} />
            <Route path="exams/:id/edit" element={<ExamEditor />} />
            <Route path="exams/:id/take" element={<ExamTake />} />
            <Route path="submissions/:id" element={<SubmissionView />} />
            <Route path="classes" element={<ClassesPage />} />
            <Route path="classes/:id" element={<ClassDetail />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="library" element={<LibraryPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      )}
      </Suspense>
      <Toaster />
    </ErrorBoundary>
  )
}
