import { db, settings } from './db'
import type { GradeHistoryRecord, User } from './types'

/** Tính năm học theo lịch (tháng >= cutoffMonth là năm học hiện tại, ngược lại là năm trước). */
export function calendarSchoolYear(date = new Date(), cutoffMonth = 8): number {
  const m = date.getMonth() + 1
  return m >= cutoffMonth ? date.getFullYear() : date.getFullYear() - 1
}

export function formatSchoolYear(year: number): string {
  return `${year}–${year + 1}`
}

export function getAcademicConfig() {
  const s = settings.get()
  const cutoffMonth = s.cutoffMonth ?? 8
  const naturalYear = calendarSchoolYear(new Date(), cutoffMonth)
  // Dùng giá trị lớn hơn giữa năm học tự nhiên và năm học Admin đã cấu hình (hỗ trợ mô phỏng sang năm mới)
  const currentSchoolYear = s.schoolYear ? Math.max(s.schoolYear, naturalYear) : naturalYear
  const autoPromote = s.autoPromote ?? true
  return { currentSchoolYear, cutoffMonth, autoPromote, naturalYear }
}

export function schoolYearOfTimestamp(ts: number, cutoffMonth = 8): number {
  return calendarSchoolYear(new Date(ts), cutoffMonth)
}

export function officialGradeOf(u: User): number {
  return u.officialGrade ?? u.grade
}

export interface PromotionPreviewItem {
  user: User
  fromGrade: number
  fromYear: number
  toGrade: number // > 12 nghĩa là tốt nghiệp THPT
  graduated: boolean
}

/** Xem trước danh sách học sinh sẽ được nâng lớp khi chuyển sang targetYear. */
export function previewPromotions(users: User[], targetYear: number): PromotionPreviewItem[] {
  const items: PromotionPreviewItem[] = []
  for (const u of users) {
    if (u.role !== 'student') continue
    const fromGrade = officialGradeOf(u)
    if (fromGrade <= 0) continue
    const fromYear = u.academicYear ?? targetYear
    const delta = targetYear - fromYear
    if (delta <= 0) continue
    const toGrade = fromGrade + delta
    items.push({ user: u, fromGrade, fromYear, toGrade, graduated: toGrade > 12 })
  }
  return items
}

/**
 * Tự động nâng lớp cho 1 học sinh lên targetYear và lưu toàn bộ lịch sử các năm cũ vào `gradeHistory`.
 * - Không xoá hay ghi đè dữ liệu chat, bài làm, điểm của các năm trước.
 * - Học sinh vượt qua lớp 12 sẽ tự động tốt nghiệp và chuyển sang vai trò Người học tự do (`learner`).
 */
export function promoteUserToYear(u: User, targetYear: number): boolean {
  if (u.role !== 'student') return false
  const fromGrade = officialGradeOf(u)
  if (fromGrade <= 0) return false
  const fromYear = u.academicYear ?? targetYear
  const delta = targetYear - fromYear
  if (delta <= 0) return false

  const now = Date.now()
  const history: GradeHistoryRecord[] = [...(u.gradeHistory ?? [])]
  const upsertHistory = (rec: GradeHistoryRecord) => {
    const idx = history.findIndex((h) => h.schoolYear === rec.schoolYear)
    if (idx >= 0) history[idx] = rec
    else history.push(rec)
  }

  // Ghi nhận toàn bộ các năm học đã hoàn thành vào lịch sử
  for (let i = 0; i < delta; i++) {
    const y = fromYear + i
    const g = fromGrade + i
    if (g <= 12) {
      upsertHistory({
        schoolYear: y,
        grade: g,
        status: g === 12 ? 'graduated' : 'promoted',
        updatedAt: now,
      })
    }
  }

  const nextGrade = fromGrade + delta
  if (nextGrade <= 12) {
    upsertHistory({ schoolYear: targetYear, grade: nextGrade, status: 'active', updatedAt: now })
    history.sort((a, b) => a.schoolYear - b.schoolYear)
    db.users.update(u.id, {
      officialGrade: nextGrade,
      grade: nextGrade,
      academicYear: targetYear,
      gradeHistory: history,
      lastPromotionNotice: { fromGrade, toGrade: nextGrade, fromYear, toYear: targetYear, graduated: false },
    })
  } else {
    // Đã hoàn thành lớp 12 -> tốt nghiệp THPT, chuyển sang Không gian Người học tự do
    const gradYear = fromYear + (12 - fromGrade)
    history.sort((a, b) => a.schoolYear - b.schoolYear)
    db.users.update(u.id, {
      role: 'learner',
      officialGrade: 12,
      grade: 0,
      academicYear: targetYear,
      graduatedYear: gradYear,
      learningGoal: u.learningGoal || 'Ôn thi Tốt nghiệp THPT / Đại học',
      gradeHistory: history,
      lastPromotionNotice: { fromGrade, toGrade: 12, fromYear, toYear: targetYear, graduated: true },
    })
  }
  return true
}

/** Chạy kiểm tra & nâng lớp tự động cho tất cả học sinh khi bước sang năm học mới. */
export function runAutoPromotion(forceYear?: number): { promoted: number; graduated: number } {
  const cfg = getAcademicConfig()
  if (!forceYear && !cfg.autoPromote) return { promoted: 0, graduated: 0 }
  const targetYear = forceYear ?? cfg.currentSchoolYear
  let promoted = 0
  let graduated = 0
  for (const u of db.users.all()) {
    if (u.role !== 'student') continue
    const fromGrade = officialGradeOf(u)
    const fromYear = u.academicYear ?? targetYear
    if (fromGrade <= 0 || fromYear >= targetYear) continue
    const willGrad = fromGrade + (targetYear - fromYear) > 12
    if (promoteUserToYear(u, targetYear)) {
      if (willGrad) graduated++
      else promoted++
    }
  }
  return { promoted, graduated }
}

/** Hoàn tác nâng lớp nếu học sinh học lại / ở lại lớp trong năm học hiện tại. */
export function revertLastPromotion(u: User) {
  const notice = u.lastPromotionNotice
  if (!notice) return
  const now = Date.now()
  // Xoá toàn bộ các bản ghi nằm trong khoảng (fromYear, toYear] nếu từng nhảy nhiều năm
  const history = [...(u.gradeHistory ?? [])].filter((h) => !(h.schoolYear > notice.fromYear && h.schoolYear <= notice.toYear))
  const prevIdx = history.findIndex((h) => h.schoolYear === notice.fromYear)
  if (prevIdx >= 0) history[prevIdx] = { ...history[prevIdx], status: 'retained', updatedAt: now }
  history.push({ schoolYear: notice.toYear, grade: notice.fromGrade, status: 'active', updatedAt: now })
  history.sort((a, b) => a.schoolYear - b.schoolYear)
  db.users.update(u.id, {
    role: 'student',
    officialGrade: notice.fromGrade,
    grade: notice.fromGrade,
    academicYear: notice.toYear,
    graduatedYear: undefined,
    gradeHistory: history,
    lastPromotionNotice: undefined,
  })
}
