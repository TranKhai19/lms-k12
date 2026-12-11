import { useSyncExternalStore } from 'react'
import { clear as clearIdb } from 'idb-keyval'
import type { Assignment, ChatSession, ClassMessage, Classroom, Exam, KnowledgeEntry, Settings, StudyRoadmap, Submission, User } from './types'

/**
 * Store đơn giản dựa trên localStorage. Đồng bộ giữa các tab qua sự kiện `storage`.
 * Khi chuyển sang backend thật (Supabase…), chỉ cần thay module này.
 */
const PREFIX = 'sgkbot:'
const listeners = new Map<string, Set<() => void>>()
const cache = new Map<string, unknown>()

function read<T>(key: string, fallback: T): T {
  if (cache.has(key)) return cache.get(key) as T
  let v = fallback
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw) v = JSON.parse(raw)
  } catch {
    /* ignore */
  }
  cache.set(key, v)
  return v
}

function write<T>(key: string, value: T) {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch (e) {
    alert('Bộ nhớ trình duyệt đã đầy, không thể lưu thêm dữ liệu.')
    throw e
  }
  cache.set(key, value)
  listeners.get(key)?.forEach((l) => l())
}

window.addEventListener('storage', (e) => {
  if (!e.key?.startsWith(PREFIX)) return
  const key = e.key.slice(PREFIX.length)
  cache.delete(key)
  listeners.get(key)?.forEach((l) => l())
})

function subscribe(key: string, cb: () => void) {
  if (!listeners.has(key)) listeners.set(key, new Set())
  listeners.get(key)!.add(cb)
  return () => {
    listeners.get(key)?.delete(cb)
  }
}

export function useStored<T>(key: string, fallback: T): T {
  return useSyncExternalStore(
    (cb) => subscribe(key, cb),
    () => read(key, fallback),
  )
}

export const uid = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
    : Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4)

const EMPTY: never[] = []
const EMPTY_SETTINGS: Partial<Settings> = {}

function collection<T extends { id: string }>(key: string) {
  return {
    key,
    all: () => read<T[]>(key, EMPTY),
    get: (id: string) => read<T[]>(key, EMPTY).find((x) => x.id === id),
    use: () => useStored<T[]>(key, EMPTY),
    insert(item: T) {
      write(key, [...read<T[]>(key, EMPTY), item])
      return item
    },
    update(id: string, patch: Partial<T> | ((x: T) => Partial<T>)) {
      write(
        key,
        read<T[]>(key, EMPTY).map((x) => (x.id === id ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch) } : x)),
      )
    },
    remove(id: string) {
      write(key, read<T[]>(key, EMPTY).filter((x) => x.id !== id))
    },
  }
}

export const db = {
  users: collection<User>('users'),
  exams: collection<Exam>('exams'),
  submissions: collection<Submission>('submissions'),
  classes: collection<Classroom>('classes'),
  assignments: collection<Assignment>('assignments'),
  messages: collection<ClassMessage>('messages'),
  chats: collection<ChatSession>('chats'),
  roadmaps: collection<StudyRoadmap>('roadmaps'),
  knowledge: collection<KnowledgeEntry>('knowledge'),
}

// ---- Phiên đăng nhập & tài khoản đã lưu (để chuyển đổi nhanh) ----
export const session = {
  currentId: () => read<string | null>('currentUser', null),
  useCurrentId: () => useStored<string | null>('currentUser', null),
  set: (id: string | null) => {
    write('currentUser', id)
    if (id) {
      const saved = read<string[]>('savedAccounts', EMPTY)
      if (!saved.includes(id)) write('savedAccounts', [...saved, id])
    }
  },
  useSaved: () => useStored<string[]>('savedAccounts', EMPTY),
  forget: (id: string) => write('savedAccounts', read<string[]>('savedAccounts', EMPTY).filter((x) => x !== id)),
}

const DEFAULT_SETTINGS: Settings = {
  // Chỉ nạp VITE_GEMINI_API_KEY ở môi trường dev cục bộ, tránh lộ key vào bundle production / mobile
  apiKey: import.meta.env.DEV ? (import.meta.env.VITE_GEMINI_API_KEY ?? '') : '',
  model: import.meta.env.VITE_GEMINI_MODEL || 'gemini-2.5-flash',
}
export const settings = {
  get: () => ({ ...DEFAULT_SETTINGS, ...read<Partial<Settings>>('settings', EMPTY_SETTINGS) }) as Settings,
  use: () => ({ ...DEFAULT_SETTINGS, ...useStored<Partial<Settings>>('settings', EMPTY_SETTINGS) }) as Settings,
  set: (s: Partial<Settings>) => write('settings', { ...read<Partial<Settings>>('settings', EMPTY_SETTINGS), ...s }),
}

/** Xoá đề thi kèm dọn dẹp các bài giao (assignments) trỏ tới đề đó để tránh dữ liệu mồ côi. */
export function deleteExamCascade(examId: string) {
  db.assignments.all().filter((a) => a.examId === examId).forEach((a) => db.assignments.remove(a.id))
  db.exams.remove(examId)
}

/** Xoá tài khoản kèm dọn dẹp tham chiếu trong lớp học và danh sách tài khoản đã lưu. */
export function deleteUserCascade(userId: string) {
  for (const c of db.classes.all()) {
    if (c.studentIds.includes(userId)) {
      db.classes.update(c.id, { studentIds: c.studentIds.filter((id) => id !== userId) })
    }
  }
  session.forget(userId)
  if (session.currentId() === userId) session.set(null)
  db.users.remove(userId)
}

export async function resetDemoData() {
  const prev = settings.get()
  const keys: string[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k?.startsWith(PREFIX)) keys.push(k)
  }
  keys.forEach((k) => localStorage.removeItem(k))
  cache.clear()
  try {
    await clearIdb()
  } catch {
    /* ignore */
  }
  if (prev.apiKey || prev.model) {
    localStorage.setItem(PREFIX + 'settings', JSON.stringify({ apiKey: prev.apiKey, model: prev.model }))
  }
  window.location.href = '/'
}
