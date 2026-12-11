import type { BranchId, BookSeries, LevelId } from './curriculum'

export type Role = 'student' | 'learner' | 'teacher' | 'admin'

export const ROLE_LABELS: Record<Role, string> = {
  student: 'Học sinh',
  learner: 'Người học tự do',
  teacher: 'Giáo viên',
  admin: 'Quản trị viên',
}

export interface GradeHistoryRecord {
  schoolYear: number // VD: 2026 => năm học 2026–2027
  grade: number // 1..12
  status: 'active' | 'promoted' | 'graduated' | 'retained'
  updatedAt: number
}

export interface PromotionNotice {
  fromGrade: number
  toGrade: number
  fromYear: number
  toYear: number
  graduated?: boolean
}

export interface User {
  id: string
  name: string
  email: string
  password: string // DEMO ONLY – lưu localStorage, không dùng cho production
  role: Role
  grade: number // lớp đang xem hiện tại (0 = Tự do / Liên cấp, 1..12 = Lớp 1..12)
  officialGrade?: number // lớp chính thức theo niên khoá (tách riêng với lớp xem nhanh)
  academicYear?: number // năm bắt đầu năm học của officialGrade (VD: 2026 => 2026–2027)
  gradeHistory?: GradeHistoryRecord[]
  graduatedYear?: number
  lastPromotionNotice?: PromotionNotice
  bookSeries: BookSeries
  teachingBranch?: BranchId // khối chuyên môn của giáo viên ('tu-nhien' | 'xa-hoi' | 'ngoai-ngu')
  learningGoal?: string
  disabled?: boolean
  createdAt: number
}

export interface Question {
  id: string
  type: 'mcq' | 'essay'
  content: string
  options?: string[]
  answer?: number // index đáp án đúng (mcq)
  explanation?: string
  sampleAnswer?: string // đáp án mẫu (tự luận)
  points: number
}

export interface Exam {
  id: string
  ownerId: string
  title: string
  grade: number // 0 = Liên cấp
  subjectId: string
  durationMin: number
  questions: Question[]
  source: 'manual' | 'ai'
  isSample?: boolean
  createdAt: number
  updatedAt: number
}

export interface EssayGrade {
  score: number
  feedback: string
}

export interface Submission {
  id: string
  examId: string
  assignmentId?: string
  userId: string
  answers: Record<string, number | string>
  essayGrades: Record<string, EssayGrade>
  score: number
  maxScore: number
  grade?: number // lớp tại thời điểm làm bài (giữ nguyên khi nâng lớp)
  schoolYear?: number // năm học tại thời điểm làm bài
  submittedAt: number
}

export interface Classroom {
  id: string
  teacherId: string
  name: string
  grade: number
  subjectId: string
  code: string
  meetLink: string
  schedule: string
  description: string
  isPublic?: boolean // mở công khai cho người học tự do tự đăng ký
  studentIds: string[]
  createdAt: number
}

export interface Assignment {
  id: string
  classId: string
  examId: string
  dueAt: number | null
  createdAt: number
}

export interface ClassMessage {
  id: string
  classId: string
  userId: string
  text: string
  kind: 'chat' | 'announcement'
  createdAt: number
}

export interface ChatMessage {
  role: 'user' | 'model'
  text: string
  image?: string // data URL (tuỳ chọn)
  sources?: string[]
  isFallback?: boolean
}

export interface ChatSession {
  id: string
  userId: string
  branch: BranchId
  subjectId: string
  grade: number
  schoolYear?: number
  title: string
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
}

export interface RoadmapStep {
  id: string
  week: number
  title: string
  topics: string[]
  practiceHint: string
  done: boolean
}

export interface StudyRoadmap {
  id: string
  userId: string
  title: string
  goal: string
  grade: number
  subjectId: string
  weeks: number
  steps: RoadmapStep[]
  createdAt: number
}

export interface KnowledgeEntry {
  id: string
  level: LevelId
  branch: BranchId
  subjectId: string
  title: string
  keywords: string[]
  content: string
  isBuiltin?: boolean
  createdAt?: number
}

export interface Settings {
  apiKey: string
  model: string
  apiBaseUrl?: string // URL Backend FastAPI (VD: http://localhost:8000)
  schoolYear?: number // năm học đang vận hành (VD: 2026 => 2026–2027)
  cutoffMonth?: number // tháng bắt đầu năm học mới (mặc định 8 = tháng 8)
  autoPromote?: boolean // tự động nâng lớp khi bước sang năm học mới
}
