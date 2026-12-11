import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { db, session, uid } from './db'
import { getAcademicConfig, runAutoPromotion } from './academic'
import {
  api,
  checkBackendHealth,
  fromBackendRole,
  fromBackendSeries,
  isNetworkError,
  toBackendRole,
  toBackendSeries,
  tokenStore,
  type BackendUser,
} from './api'
import type { Role, User } from './types'
import type { BookSeries, BranchId } from './curriculum'

interface AuthCtx {
  user: User | null
  login: (email: string, password: string) => Promise<User>
  register: (data: { name: string; email: string; password: string; role: Role; grade: number; bookSeries: BookSeries; teachingBranch?: BranchId; learningGoal?: string }) => Promise<User>
  logout: () => void
  switchTo: (id: string) => Promise<User>
  updateMe: (patch: Partial<User>) => void
  completeGoogleLogin: (code: string, role?: Role) => Promise<User>
}

const Ctx = createContext<AuthCtx>(null!)

function upsertBackendUser(bu: BackendUser, fallback?: Partial<User>): User {
  const role = fromBackendRole(bu.role)
  const grade = role === 'learner' || role === 'admin' ? 0 : (bu.grade ?? fallback?.grade ?? 9)
  const bookSeries = bu.textbook_series ? fromBackendSeries(bu.textbook_series) : (fallback?.bookSeries ?? 'Kết nối tri thức với cuộc sống')
  const name = (bu.full_name || bu.name || fallback?.name || bu.email.split('@')[0]).trim()
  const existing = db.users.all().find((u) => u.email.toLowerCase() === bu.email.toLowerCase() || u.id === bu.id)
  const { currentSchoolYear } = getAcademicConfig()
  const now = Date.now()
  if (existing) {
    const patch: Partial<User> = {
      name,
      role,
      grade,
      bookSeries,
      teachingBranch: fallback?.teachingBranch ?? existing.teachingBranch ?? (role === 'teacher' ? 'tu-nhien' : undefined),
      disabled: bu.is_active === false,
      ...(role === 'student' && !existing.officialGrade ? { officialGrade: grade, academicYear: currentSchoolYear } : {}),
    }
    db.users.update(existing.id, patch)
    return { ...existing, ...patch }
  }
  const isStudent = role === 'student' && grade > 0
  return db.users.insert({
    id: bu.id || uid(),
    name,
    email: bu.email.trim(),
    password: '',
    role,
    grade,
    officialGrade: isStudent ? grade : undefined,
    academicYear: isStudent ? currentSchoolYear : undefined,
    gradeHistory: isStudent ? [{ schoolYear: currentSchoolYear, grade, status: 'active', updatedAt: now }] : undefined,
    bookSeries,
    teachingBranch: fallback?.teachingBranch ?? (role === 'teacher' ? 'tu-nhien' : undefined),
    learningGoal: fallback?.learningGoal,
    disabled: bu.is_active === false,
    createdAt: now,
  })
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const currentId = session.useCurrentId()
  const users = db.users.use()
  const user = users.find((u) => u.id === currentId && !u.disabled) ?? null

  // Kiểm tra sức khoẻ Backend & đồng bộ /api/auth/me khi tải trang nếu đã có JWT
  useEffect(() => {
    let alive = true
    checkBackendHealth().then(async (online) => {
      if (!alive || !online || !tokenStore.get()) return
      try {
        const bu = await api.me()
        if (!alive) return
        const synced = upsertBackendUser(bu)
        if (session.currentId() !== synced.id) session.set(synced.id)
      } catch {
        /* 401 đã tự xoá token trong apiFetch */
      }
    })
    return () => {
      alive = false
    }
  }, [])

  const value: AuthCtx = {
    user,
    async login(email, password) {
      try {
        const auth = await api.login(email.trim(), password)
        tokenStore.set(auth.access_token)
        const synced = upsertBackendUser(auth.user)
        runAutoPromotion()
        session.set(synced.id)
        return synced
      } catch (err) {
        if (!isNetworkError(err)) throw err
        // Fallback cục bộ khi Backend chưa bật
        const u = db.users.all().find((x) => x.email.toLowerCase() === email.trim().toLowerCase())
        if (!u || u.password !== password) throw new Error('Email hoặc mật khẩu không đúng')
        if (u.disabled) throw new Error('Tài khoản này đã bị quản trị viên tạm khoá')
        runAutoPromotion()
        session.set(u.id)
        return u
      }
    },
    async register(data) {
      try {
        const backendRole = toBackendRole(data.role)
        const auth = await api.register({
          email: data.email.trim(),
          password: data.password,
          full_name: data.name.trim(),
          role: backendRole,
          ...(backendRole === 'student' ? { grade: data.grade } : {}),
          ...(backendRole === 'independent_learner' ? { age: 20 } : {}),
          textbook_series: toBackendSeries(data.bookSeries),
        })
        tokenStore.set(auth.access_token)
        const synced = upsertBackendUser(auth.user, {
          name: data.name.trim(),
          grade: data.grade,
          bookSeries: data.bookSeries,
          teachingBranch: data.role === 'teacher' ? (data.teachingBranch ?? 'tu-nhien') : undefined,
          learningGoal: data.learningGoal,
        })
        session.set(synced.id)
        return synced
      } catch (err) {
        if (!isNetworkError(err)) throw err
        // Fallback cục bộ khi Backend chưa bật
        if (db.users.all().some((x) => x.email.toLowerCase() === data.email.trim().toLowerCase())) throw new Error('Email đã được sử dụng')
        const now = Date.now()
        const { currentSchoolYear } = getAcademicConfig()
        const isStudent = data.role === 'student' && data.grade > 0
        const u = db.users.insert({
          ...data,
          email: data.email.trim(),
          id: uid(),
          officialGrade: isStudent ? data.grade : undefined,
          academicYear: isStudent ? currentSchoolYear : undefined,
          gradeHistory: isStudent ? [{ schoolYear: currentSchoolYear, grade: data.grade, status: 'active', updatedAt: now }] : undefined,
          createdAt: now,
        })
        session.set(u.id)
        return u
      }
    },
    logout() {
      tokenStore.clear()
      session.set(null)
    },
    async switchTo(id) {
      const u = db.users.get(id)
      if (!u) throw new Error('Tài khoản không tồn tại')
      if (u.disabled) throw new Error('Tài khoản này đã bị khoá')
      runAutoPromotion()
      session.set(id)
      // Nếu Backend đang chạy ở MVP_DEMO_MODE, lấy luôn JWT demo-token cho vai trò vừa chuyển
      if (u.role !== 'admin') {
        try {
          const backendRole = toBackendRole(u.role)
          const demo = await api.demoToken({
            email: u.email,
            full_name: u.name,
            role: backendRole,
            ...(backendRole === 'student' ? { grade: u.grade || 9 } : {}),
            ...(backendRole === 'independent_learner' ? { age: 20 } : {}),
            textbook_series: toBackendSeries(u.bookSeries),
          })
          tokenStore.set(demo.access_token)
        } catch {
          /* Bỏ qua nếu backend offline hoặc không bật MVP_DEMO_MODE */
        }
      }
      return u
    },
    updateMe(patch) {
      if (!user) return
      db.users.update(user.id, patch)
      if (tokenStore.get()) {
        const apiPatch: Partial<{ full_name: string; grade: number; textbook_series: ReturnType<typeof toBackendSeries> }> = {}
        if (patch.name) apiPatch.full_name = patch.name
        if (typeof patch.grade === 'number' && patch.grade > 0) apiPatch.grade = patch.grade
        if (patch.bookSeries) apiPatch.textbook_series = toBackendSeries(patch.bookSeries)
        if (Object.keys(apiPatch).length > 0) {
          api.patchMe(apiPatch).catch(() => {})
        }
      }
    },
    async completeGoogleLogin(code, role = 'student') {
      const auth = await api.googleCallback(code, toBackendRole(role))
      tokenStore.set(auth.access_token)
      const synced = upsertBackendUser(auth.user)
      runAutoPromotion()
      session.set(synced.id)
      return synced
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export const useAuth = () => useContext(Ctx)
export function useMe() {
  const { user } = useContext(Ctx)
  if (!user) throw new Error('Not logged in')
  return user
}
