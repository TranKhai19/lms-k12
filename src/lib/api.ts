import { useSyncExternalStore } from 'react'
import { settings } from './db'
import type { BookSeries } from './curriculum'
import type { Role } from './types'

export type BackendStatus = 'checking' | 'online' | 'offline'

export function getApiBase(): string {
  const custom = settings.get().apiBaseUrl?.trim()
  const base = custom || import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'
  return base.replace(/\/+$/, '')
}

export const tokenStore = {
  get: () => localStorage.getItem('edu_access_token'),
  set: (token: string) => localStorage.setItem('edu_access_token', token),
  clear: () => localStorage.removeItem('edu_access_token'),
}

// ---- Trạng thái kết nối Backend (online / offline) ----
let backendStatus: BackendStatus = 'checking'
const statusListeners = new Set<() => void>()
function setBackendStatus(next: BackendStatus) {
  if (backendStatus === next) return
  backendStatus = next
  statusListeners.forEach((l) => l())
}

export function getBackendStatus(): BackendStatus {
  return backendStatus
}

export function useBackendStatus(): BackendStatus {
  return useSyncExternalStore(
    (cb) => {
      statusListeners.add(cb)
      return () => {
        statusListeners.delete(cb)
      }
    },
    () => backendStatus,
  )
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function isNetworkError(err: unknown): boolean {
  if (err instanceof TypeError) return true
  if (err instanceof DOMException && err.name === 'AbortError') return true
  return false
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = tokenStore.get()
  const isFormData = options.body instanceof FormData
  const headers: Record<string, string> = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  }
  const res = await fetch(`${getApiBase()}${path}`, { ...options, headers })
  setBackendStatus('online')
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    if (res.status === 401) {
      tokenStore.clear()
    }
    const detail =
      typeof err.detail === 'string'
        ? err.detail
        : Array.isArray(err.detail)
          ? err.detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join('; ')
          : `HTTP ${res.status}`
    throw new ApiError(detail || `HTTP ${res.status}`, res.status)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

export async function checkBackendHealth(timeoutMs = 2500): Promise<boolean> {
  setBackendStatus('checking')
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(`${getApiBase()}/health`, { signal: ctrl.signal })
    if (!res.ok) {
      setBackendStatus('offline')
      return false
    }
    const data = await res.json().catch(() => ({}))
    const ok = data?.status === 'ok' || res.ok
    setBackendStatus(ok ? 'online' : 'offline')
    return ok
  } catch {
    setBackendStatus('offline')
    return false
  } finally {
    clearTimeout(timer)
  }
}

// ---- Ánh xạ vai trò & bộ sách giữa Frontend và FastAPI Backend ----
export type BackendRole = 'student' | 'teacher' | 'independent_learner' | 'admin'
export type BackendTextbookSeries = 'kntt' | 'ctst' | 'canhdieu'

export function toBackendRole(role: Role): BackendRole {
  return role === 'learner' ? 'independent_learner' : role
}

export function fromBackendRole(role: string): Role {
  if (role === 'independent_learner') return 'learner'
  if (role === 'teacher' || role === 'admin' || role === 'student') return role
  return 'student'
}

export function toBackendSeries(series: BookSeries): BackendTextbookSeries {
  if (series.includes('Chân trời')) return 'ctst'
  if (series.includes('Cánh Diều')) return 'canhdieu'
  return 'kntt'
}

export function fromBackendSeries(series?: string | null): BookSeries {
  if (series === 'ctst') return 'Chân trời sáng tạo'
  if (series === 'canhdieu') return 'Cánh Diều'
  return 'Kết nối tri thức với cuộc sống'
}

// ---- Kiểu dữ liệu API FastAPI ----
export interface BackendUser {
  id: string
  email: string
  full_name?: string
  name?: string
  role: BackendRole | string
  grade?: number | null
  age?: number | null
  textbook_series?: BackendTextbookSeries | string | null
  is_active?: boolean
}

export interface TokenResponse {
  access_token: string
  token_type?: string
  user: BackendUser
}

export interface ChatAskResponse {
  allowed: boolean
  blocked_reason: string | null
  answer: string
  remaining_tokens_today: number
  sources: Array<string | { title?: string; name?: string; source?: string }>
  session_id: string
}

export interface ChatQuotaResponse {
  remaining_tokens_today: number
  daily_limit?: number
  used_today?: number
}

export interface SolveStudentProblemResponse {
  submission_id: string
  attempt_verified: boolean
  verification_note: string
  mistakes_analysis: string | null
  correct_solution: string | null
  upgraded_approach: string | null
}

export interface BackendKnowledgeDoc {
  id: string
  title?: string
  filename?: string
  name?: string
  grade?: number
  subject?: string
  textbook_series?: string
  created_at?: string
}

export interface BackendClassroom {
  id: string
  name: string
  grade?: number
  subject?: string
  join_code?: string
  meet_link?: string
  schedule?: string
  description?: string
}

// ---- Endpoints ----
export const api = {
  // Auth
  login: (email: string, password: string) =>
    apiFetch<TokenResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (payload: {
    email: string
    password: string
    full_name: string
    role: BackendRole
    grade?: number
    age?: number
    textbook_series: BackendTextbookSeries
  }) =>
    apiFetch<TokenResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  demoToken: (payload: {
    email: string
    full_name: string
    role: BackendRole
    grade?: number
    age?: number
    textbook_series?: BackendTextbookSeries
  }) =>
    apiFetch<TokenResponse>('/api/auth/demo-token', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => apiFetch<BackendUser>('/api/auth/me'),

  patchMe: (patch: Partial<{ full_name: string; grade: number; textbook_series: BackendTextbookSeries }>) =>
    apiFetch<BackendUser>('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  googleAuthUrl: (role: BackendRole = 'student') =>
    apiFetch<{ url: string }>(`/api/auth/google/url?role=${encodeURIComponent(role)}`),

  googleCallback: (code: string, role: BackendRole = 'student') =>
    apiFetch<TokenResponse>(`/api/auth/google/callback?code=${encodeURIComponent(code)}&role=${encodeURIComponent(role)}`),

  // Chat AI
  chatAsk: (payload: {
    question: string
    session_id?: string
    target_grade?: number
    subject?: string
    textbook_series?: BackendTextbookSeries
  }) =>
    apiFetch<ChatAskResponse>('/api/chat/ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  chatOpenAsk: (payload: {
    question: string
    session_id?: string
    target_grade?: number
    subject?: string
    textbook_series?: BackendTextbookSeries
  }) =>
    apiFetch<ChatAskResponse>('/api/chat/open-ask', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  chatQuota: () => apiFetch<ChatQuotaResponse>('/api/chat/quota'),

  chatHistory: (limit = 20) => apiFetch<unknown[]>(`/api/chat/history?limit=${limit}`),

  // Exams
  listExams: () => apiFetch<unknown[]>('/api/exams'),

  generateExam: (payload: {
    grade: number
    subject: string
    topic: string
    num_mcq?: number
    num_essay?: number
    difficulty?: string
    textbook_series?: BackendTextbookSeries
  }) =>
    apiFetch<Record<string, unknown>>('/api/exams/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  solveStudentProblem: (form: FormData) =>
    apiFetch<SolveStudentProblemResponse>('/api/exams/solve-student-problem', {
      method: 'POST',
      body: form,
    }),

  // Classrooms
  myClassrooms: () => apiFetch<BackendClassroom[]>('/api/classrooms/my'),

  createClassroom: (payload: {
    name: string
    grade: number
    subject: string
    schedule?: string
    description?: string
  }) =>
    apiFetch<BackendClassroom>('/api/classrooms', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  joinClassroom: (join_code: string) =>
    apiFetch<BackendClassroom>('/api/classrooms/join', {
      method: 'POST',
      body: JSON.stringify({ join_code }),
    }),

  // Roadmap (>18t)
  myRoadmaps: () => apiFetch<unknown[]>('/api/roadmap/my'),

  generateRoadmap: (payload: {
    goal: string
    subject: string
    grade?: number
    weeks: number
    current_level: string
  }) =>
    apiFetch<Record<string, unknown>>('/api/roadmap/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateRoadmapProgress: (roadmapId: string, payload: Record<string, unknown>) =>
    apiFetch<unknown>(`/api/roadmap/${encodeURIComponent(roadmapId)}/progress`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Knowledge / Curriculum
  curriculum: () => apiFetch<Record<string, unknown>>('/api/knowledge/curriculum'),

  knowledgeDocuments: () => apiFetch<BackendKnowledgeDoc[]>('/api/knowledge/documents'),

  uploadTextbook: (form: FormData) =>
    apiFetch<BackendKnowledgeDoc>('/api/knowledge/upload-textbook', {
      method: 'POST',
      body: form,
    }),
}
