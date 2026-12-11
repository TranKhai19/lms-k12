export type BranchId = 'ngoai-ngu' | 'tu-nhien' | 'xa-hoi'
export type LevelId = 'tieu-hoc' | 'thcs' | 'thpt' | 'tu-do'

export interface Subject {
  id: string
  name: string
  branch: BranchId
  grades: [number, number] // khoảng lớp áp dụng
  emoji: string
}

export interface Branch {
  id: BranchId
  name: string
  short: string
  desc: string
  color: string
  emoji: string
}

export const BRANCHES: Branch[] = [
  { id: 'ngoai-ngu', name: 'Ngoại ngữ', short: 'Ngoại ngữ', desc: 'Tiếng Anh, Tiếng Trung, Tiếng Pháp', color: 'violet', emoji: '🌏' },
  { id: 'tu-nhien', name: 'Khoa học Tự nhiên', short: 'Tự nhiên', desc: 'Toán, Vật lý, Hoá học, Sinh học, Tin học…', color: 'sky', emoji: '🧪' },
  { id: 'xa-hoi', name: 'Khoa học Xã hội', short: 'Xã hội', desc: 'Ngữ văn, Lịch sử, Địa lý, GDCD…', color: 'amber', emoji: '📜' },
]

export const SUBJECTS: Subject[] = [
  // Ngoại ngữ
  { id: 'tieng-anh', name: 'Tiếng Anh', branch: 'ngoai-ngu', grades: [1, 12], emoji: '🇬🇧' },
  { id: 'tieng-trung', name: 'Tiếng Trung', branch: 'ngoai-ngu', grades: [1, 12], emoji: '🇨🇳' },
  { id: 'tieng-phap', name: 'Tiếng Pháp', branch: 'ngoai-ngu', grades: [1, 12], emoji: '🇫🇷' },
  // Tự nhiên
  { id: 'toan', name: 'Toán', branch: 'tu-nhien', grades: [1, 12], emoji: '➗' },
  { id: 'tnxh', name: 'Tự nhiên và Xã hội', branch: 'tu-nhien', grades: [1, 3], emoji: '🌱' },
  { id: 'khoa-hoc', name: 'Khoa học', branch: 'tu-nhien', grades: [4, 5], emoji: '🔬' },
  { id: 'khtn', name: 'Khoa học tự nhiên (Lý – Hoá – Sinh)', branch: 'tu-nhien', grades: [6, 9], emoji: '⚗️' },
  { id: 'vat-ly', name: 'Vật lý', branch: 'tu-nhien', grades: [10, 12], emoji: '⚛️' },
  { id: 'hoa-hoc', name: 'Hoá học', branch: 'tu-nhien', grades: [10, 12], emoji: '🧪' },
  { id: 'sinh-hoc', name: 'Sinh học', branch: 'tu-nhien', grades: [10, 12], emoji: '🧬' },
  { id: 'tin-hoc', name: 'Tin học', branch: 'tu-nhien', grades: [3, 12], emoji: '💻' },
  { id: 'cong-nghe', name: 'Công nghệ', branch: 'tu-nhien', grades: [3, 12], emoji: '🛠️' },
  // Xã hội
  { id: 'tieng-viet', name: 'Tiếng Việt', branch: 'xa-hoi', grades: [1, 5], emoji: '✍️' },
  { id: 'ngu-van', name: 'Ngữ văn', branch: 'xa-hoi', grades: [6, 12], emoji: '📖' },
  { id: 'dao-duc', name: 'Đạo đức', branch: 'xa-hoi', grades: [1, 5], emoji: '🤝' },
  { id: 'su-dia', name: 'Lịch sử và Địa lý', branch: 'xa-hoi', grades: [4, 9], emoji: '🗺️' },
  { id: 'lich-su', name: 'Lịch sử', branch: 'xa-hoi', grades: [10, 12], emoji: '🏛️' },
  { id: 'dia-ly', name: 'Địa lý', branch: 'xa-hoi', grades: [10, 12], emoji: '🌍' },
  { id: 'gdcd', name: 'Giáo dục công dân', branch: 'xa-hoi', grades: [6, 9], emoji: '⚖️' },
  { id: 'ktpl', name: 'Giáo dục Kinh tế và Pháp luật', branch: 'xa-hoi', grades: [10, 12], emoji: '💼' },
]

export const BOOK_SERIES = ['Kết nối tri thức với cuộc sống', 'Chân trời sáng tạo', 'Cánh Diều'] as const
export type BookSeries = (typeof BOOK_SERIES)[number]

export const LEARNING_GOALS = [
  'Ôn thi Tốt nghiệp THPT / Đại học',
  'Ôn thi vào lớp 10',
  'Lấy lại gốc kiến thức phổ thông',
  'Tự học ngoại ngữ (A1 – B2)',
  'Phụ huynh tra cứu kèm con học',
  'Tự học nâng cao / mở rộng',
] as const

export const GRADES = Array.from({ length: 12 }, (_, i) => i + 1)

export const LEVELS: { id: LevelId; name: string; grades: number[] }[] = [
  { id: 'tieu-hoc', name: 'Tiểu học', grades: [1, 2, 3, 4, 5] },
  { id: 'thcs', name: 'THCS', grades: [6, 7, 8, 9] },
  { id: 'thpt', name: 'THPT', grades: [10, 11, 12] },
]

export const LEVEL_LABELS: Record<LevelId, string> = {
  'tieu-hoc': 'Khối Tiểu học (Lớp 1–5)',
  thcs: 'Khối THCS (Lớp 6–9)',
  thpt: 'Khối THPT (Lớp 10–12)',
  'tu-do': 'Tự do / Liên cấp (K–12)',
}

export function levelIdOf(grade: number): LevelId {
  if (grade === 0) return 'tu-do'
  if (grade <= 5) return 'tieu-hoc'
  if (grade <= 9) return 'thcs'
  return 'thpt'
}

export function levelOf(grade: number): string {
  if (grade === 0) return 'Liên cấp'
  return LEVELS.find((l) => l.grades.includes(grade))?.name ?? 'Liên cấp'
}

export function gradeLabel(grade: number): string {
  return grade === 0 ? 'Tự do / Liên cấp' : `Lớp ${grade}`
}

/** Danh sách môn theo nhánh và lớp. Khi grade === 0 (Tự do/Liên cấp), mở toàn bộ môn chính của nhánh. */
const FREE_HIDDEN = new Set(['tnxh', 'khoa-hoc', 'khtn', 'su-dia'])
export function subjectsFor(branch: BranchId | null, grade: number) {
  if (grade === 0) {
    return SUBJECTS.filter((s) => (!branch || s.branch === branch) && !FREE_HIDDEN.has(s.id))
  }
  return SUBJECTS.filter((s) => (!branch || s.branch === branch) && grade >= s.grades[0] && grade <= s.grades[1])
}

export function getSubject(id: string) {
  return SUBJECTS.find((s) => s.id === id)
}
export function getBranch(id: BranchId) {
  return BRANCHES.find((b) => b.id === id)!
}

/** Nhánh môn học được phép truy cập theo vai trò:
 *  - Giáo viên Tự nhiên: Tự nhiên + Ngoại ngữ
 *  - Giáo viên Xã hội: Xã hội + Ngoại ngữ
 *  - Giáo viên Ngoại ngữ: Ngoại ngữ
 *  - Học sinh / Tự do / Admin: cả 3 nhánh
 */
export function allowedBranchesFor(user: { role: string; teachingBranch?: BranchId }): Branch[] {
  if (user.role !== 'teacher') return BRANCHES
  const tb = user.teachingBranch ?? 'tu-nhien'
  if (tb === 'tu-nhien') return BRANCHES.filter((b) => b.id === 'tu-nhien' || b.id === 'ngoai-ngu')
  if (tb === 'xa-hoi') return BRANCHES.filter((b) => b.id === 'xa-hoi' || b.id === 'ngoai-ngu')
  return BRANCHES.filter((b) => b.id === 'ngoai-ngu')
}

export function canAccessBranch(user: { role: string; teachingBranch?: BranchId }, branch: BranchId): boolean {
  return allowedBranchesFor(user).some((b) => b.id === branch)
}

export function subjectsForUser(user: { role: string; teachingBranch?: BranchId }, branch: BranchId | null, grade: number) {
  const allowedIds = new Set(allowedBranchesFor(user).map((b) => b.id))
  return subjectsFor(branch, grade).filter((s) => allowedIds.has(s.branch))
}

export const BRANCH_STYLES: Record<
  BranchId,
  { bg: string; text: string; soft: string; ring: string; grad: string; pastel: string; border: string }
> = {
  'ngoai-ngu': {
    bg: 'bg-violet-600',
    text: 'text-violet-700',
    soft: 'bg-violet-50',
    ring: 'ring-violet-200',
    grad: 'from-violet-500 to-indigo-500',
    pastel: 'from-[#f3efff] to-[#faf8ff]',
    border: 'border-[#e4dcff]',
  },
  'tu-nhien': {
    bg: 'bg-brand-600',
    text: 'text-brand-700',
    soft: 'bg-brand-50',
    ring: 'ring-brand-200',
    grad: 'from-[#1890ff] to-[#1d5ee6]',
    pastel: 'from-[#eaf4ff] to-[#f6faff]',
    border: 'border-[#d0e6ff]',
  },
  'xa-hoi': {
    bg: 'bg-amber-600',
    text: 'text-amber-800',
    soft: 'bg-amber-50',
    ring: 'ring-amber-200',
    grad: 'from-amber-400 to-orange-400',
    pastel: 'from-[#fff6e0] to-[#fffcf2]',
    border: 'border-[#fde8b8]',
  },
}
