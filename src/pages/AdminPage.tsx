import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Award,
  Ban,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Compass,
  Download,
  FileText,
  Globe,
  KeyRound,
  Library,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Star,
  Trash2,
  Trophy,
  Users,
  Zap,
} from 'lucide-react'
import { useMe } from '../lib/auth'
import { db, deleteExamCascade, deleteUserCascade, settings, uid } from '../lib/db'
import { formatSchoolYear, getAcademicConfig, officialGradeOf, previewPromotions, runAutoPromotion } from '../lib/academic'
import { BOOK_SERIES, BRANCHES, BRANCH_STYLES, GRADES, LEVEL_LABELS, SUBJECTS, getSubject, gradeLabel, levelIdOf, type BranchId, type LevelId } from '../lib/curriculum'
import { BUILTIN_KNOWLEDGE } from '../lib/knowledge'
import { exportCsvFile, exportWord } from '../lib/export'
import { removeDocument, useRagDocs } from '../lib/rag'
import { ROLE_LABELS, type Role } from '../lib/types'
import { Avatar, Markdown, Modal, PageHeader, fmtDate } from '../components/ui'

export type AdminSection = 'reports' | 'users' | 'exams' | 'classes' | 'academic' | 'knowledge'

export default function AdminPage({ section = 'reports' }: { section?: AdminSection }) {
  const me = useMe()
  const users = db.users.use()
  const exams = db.exams.use()
  const subs = db.submissions.use()
  const classes = db.classes.use()
  const assignments = db.assignments.use()
  const chats = db.chats.use()
  const roadmaps = db.roadmaps.use()
  const customKb = db.knowledge.use()
  const ragDocs = useRagDocs()
  const appSettings = settings.use()
  const academic = getAcademicConfig()
  const nextSchoolYear = academic.currentSchoolYear + 1
  const nextPreview = useMemo(() => previewPromotions(users, nextSchoolYear), [users, nextSchoolYear])

  // Bộ lọc
  const [userQ, setUserQ] = useState('')
  const [roleFilter, setRoleFilter] = useState<Role | ''>('')
  const [examQ, setExamQ] = useState('')
  const [examSource, setExamSource] = useState<'' | 'ai' | 'manual' | 'sample'>('')
  const [kbLevel, setKbLevel] = useState<LevelId | ''>('')
  const [reportRole, setReportRole] = useState<Role | ''>('')

  // Modal state
  const [addUserOpen, setAddUserOpen] = useState(false)
  const [newUser, setNewUser] = useState({ name: '', email: '', password: '', role: 'student' as Role, grade: 9 })
  const [addKbOpen, setAddKbOpen] = useState(false)
  const [newKb, setNewKb] = useState({ level: 'thcs' as LevelId, branch: 'tu-nhien' as BranchId, subjectId: 'toan', title: '', keywords: '', content: '' })
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  const notify = (msg: string) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2500)
  }

  const allKb = useMemo(() => [...customKb, ...BUILTIN_KNOWLEDGE], [customKb])

  // ---------- TÍNH TOÁN BÁO CÁO ----------
  const analytics = useMemo(() => {
    const score10s = subs.map((s) => (s.maxScore > 0 ? (s.score / s.maxScore) * 10 : 0))
    const avgScore = score10s.length ? score10s.reduce((a, b) => a + b, 0) / score10s.length : 0

    // Phổ điểm
    const bands = [
      { label: 'Giỏi (8.0 – 10)', count: score10s.filter((x) => x >= 8).length, color: 'bg-emerald-500' },
      { label: 'Khá (6.5 – <8.0)', count: score10s.filter((x) => x >= 6.5 && x < 8).length, color: 'bg-sky-500' },
      { label: 'Trung bình (5.0 – <6.5)', count: score10s.filter((x) => x >= 5 && x < 6.5).length, color: 'bg-amber-500' },
      { label: 'Cần cố gắng (<5.0)', count: score10s.filter((x) => x < 5).length, color: 'bg-rose-500' },
    ]

    // Thống kê người dùng theo vai trò & khối
    const byRole = (['student', 'learner', 'teacher', 'admin'] as Role[]).map((r) => ({
      role: r,
      label: ROLE_LABELS[r],
      count: users.filter((u) => u.role === r).length,
      disabled: users.filter((u) => u.role === r && u.disabled).length,
    }))
    const byLevel = (['tieu-hoc', 'thcs', 'thpt', 'tu-do'] as LevelId[]).map((lv) => ({
      level: lv,
      label: LEVEL_LABELS[lv],
      count: users.filter((u) => u.role !== 'admin' && levelIdOf(u.grade) === lv).length,
    }))

    // Chatbot theo 3 nhánh & tỉ lệ fallback
    const allModelMsgs = chats.flatMap((c) => c.messages.filter((m) => m.role === 'model'))
    const fallbackMsgs = allModelMsgs.filter((m) => m.isFallback).length
    const byBranch = BRANCHES.map((b) => ({
      ...b,
      count: chats.filter((c) => c.branch === b.id).length,
      msgs: chats.filter((c) => c.branch === b.id).reduce((s, c) => s + c.messages.length, 0),
    }))

    // Top môn được hỏi & giải đề nhiều nhất
    const subjectStats = SUBJECTS.map((s) => {
      const chatCnt = chats.filter((c) => c.subjectId === s.id).length
      const examIds = new Set(exams.filter((e) => e.subjectId === s.id).map((e) => e.id))
      const subList = subs.filter((x) => examIds.has(x.examId))
      const avg = subList.length ? subList.reduce((acc, x) => acc + (x.score / Math.max(x.maxScore, 1)) * 10, 0) / subList.length : null
      return { subject: s, chatCnt, examCnt: examIds.size, subCnt: subList.length, avg }
    })
      .filter((x) => x.chatCnt > 0 || x.examCnt > 0 || x.subCnt > 0)
      .sort((a, b) => b.chatCnt + b.subCnt - (a.chatCnt + a.subCnt))

    // Tiến độ lộ trình tự học
    const totalSteps = roadmaps.reduce((s, r) => s + r.steps.length, 0)
    const doneSteps = roadmaps.reduce((s, r) => s + r.steps.filter((st) => st.done).length, 0)

    // Báo cáo chi tiết từng người dùng
    const userActivity = users.map((u) => {
      const uChats = chats.filter((c) => c.userId === u.id)
      const uExams = exams.filter((e) => e.ownerId === u.id)
      const uSubs = subs.filter((s) => s.userId === u.id)
      const uAvg = uSubs.length ? uSubs.reduce((acc, s) => acc + (s.score / Math.max(s.maxScore, 1)) * 10, 0) / uSubs.length : null
      const uClasses = classes.filter((c) => (u.role === 'teacher' ? c.teacherId === u.id : c.studentIds.includes(u.id)))
      const uRoadmaps = roadmaps.filter((r) => r.userId === u.id)
      const rTotal = uRoadmaps.reduce((s, r) => s + r.steps.length, 0)
      const rDone = uRoadmaps.reduce((s, r) => s + r.steps.filter((x) => x.done).length, 0)
      return { user: u, chatCnt: uChats.length, examCnt: uExams.length, subCnt: uSubs.length, avg: uAvg, classCnt: uClasses.length, rDone, rTotal }
    })

    return { avgScore, bands, byRole, byLevel, allModelMsgs: allModelMsgs.length, fallbackMsgs, byBranch, subjectStats, totalSteps, doneSteps, userActivity }
  }, [users, exams, subs, classes, chats, roadmaps])

  function exportUserReportCsv() {
    const header = ['Họ tên', 'Email', 'Vai trò', 'Cấp / Lớp', 'Trạng thái', 'Số cuộc hỏi đáp', 'Đề đã tạo', 'Đề đã giải', 'Điểm TB (/10)', 'Số lớp', 'Tiến độ lộ trình']
    const rows = analytics.userActivity.map((a) => [
      a.user.name,
      a.user.email,
      ROLE_LABELS[a.user.role],
      gradeLabel(a.user.grade),
      a.user.disabled ? 'Đã khoá' : 'Hoạt động',
      a.chatCnt,
      a.examCnt,
      a.subCnt,
      a.avg !== null ? a.avg.toFixed(1) : '',
      a.classCnt,
      a.rTotal ? `${a.rDone}/${a.rTotal}` : '',
    ])
    exportCsvFile('bao-cao-nguoi-dung.csv', header, rows)
    notify('Đã xuất báo cáo người dùng (.csv)')
  }

  function exportSubmissionsCsv() {
    const header = ['Thời gian', 'Người làm', 'Vai trò', 'Tên đề', 'Môn', 'Cấp', 'Điểm', 'Thang điểm', 'Quy đổi /10']
    const rows = subs.map((s) => {
      const u = users.find((x) => x.id === s.userId)
      const e = exams.find((x) => x.id === s.examId)
      return [
        fmtDate(s.submittedAt),
        u?.name ?? '—',
        u ? ROLE_LABELS[u.role] : '—',
        e?.title ?? '(Đã xoá)',
        e ? getSubject(e.subjectId)?.name ?? '' : '',
        e ? gradeLabel(e.grade) : '',
        s.score,
        s.maxScore,
        s.maxScore ? ((s.score / s.maxScore) * 10).toFixed(1) : '0',
      ]
    })
    exportCsvFile('bao-cao-ket-qua-lam-bai.csv', header, rows)
    notify('Đã xuất báo cáo kết quả làm bài (.csv)')
  }

  function createUser(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!newUser.name.trim() || !newUser.email.trim()) return setError('Vui lòng nhập đủ tên và email')
    if (users.some((u) => u.email.toLowerCase() === newUser.email.trim().toLowerCase())) return setError('Email đã tồn tại')
    const now = Date.now()
    const isStudent = newUser.role === 'student' && newUser.grade > 0
    db.users.insert({
      id: uid(),
      name: newUser.name.trim(),
      email: newUser.email.trim(),
      password: newUser.password || '123456',
      role: newUser.role,
      grade: newUser.role === 'learner' || newUser.role === 'admin' ? 0 : newUser.grade,
      officialGrade: isStudent ? newUser.grade : undefined,
      academicYear: isStudent ? academic.currentSchoolYear : undefined,
      gradeHistory: isStudent ? [{ schoolYear: academic.currentSchoolYear, grade: newUser.grade, status: 'active', updatedAt: now }] : undefined,
      bookSeries: BOOK_SERIES[0],
      createdAt: now,
    })
    setNewUser({ name: '', email: '', password: '', role: 'student', grade: 9 })
    setAddUserOpen(false)
    notify('Đã tạo tài khoản mới')
  }

  function createKb(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!newKb.title.trim() || !newKb.content.trim()) return setError('Vui lòng nhập tiêu đề và nội dung kiến thức')
    db.knowledge.insert({
      id: uid(),
      level: newKb.level,
      branch: newKb.branch,
      subjectId: newKb.subjectId,
      title: newKb.title.trim(),
      keywords: newKb.keywords.split(',').map((s) => s.trim()).filter(Boolean),
      content: newKb.content.trim(),
      createdAt: Date.now(),
    })
    setNewKb({ level: 'thcs', branch: 'tu-nhien', subjectId: 'toan', title: '', keywords: '', content: '' })
    setAddKbOpen(false)
    notify('Đã thêm mục kiến thức Fallback')
  }

  return (
    <div>
      {toast && (
        <div role="status" className="fixed right-6 bottom-6 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg no-print">
          {toast}
        </div>
      )}

      {/* ==================== 1. BÁO CÁO & THỐNG KÊ ==================== */}
      {section === 'reports' && (
        <div className="space-y-6">
          <PageHeader
            title="Báo cáo & Thống kê hệ thống"
            desc="Tổng hợp toàn diện hoạt động người dùng, kết quả giải đề, mức sử dụng Chatbot 3 nhánh, lớp học và lộ trình tự học."
            actions={
              <div className="flex flex-wrap gap-2 no-print">
                <button className="btn-outline" onClick={exportUserReportCsv}>
                  <Download size={15} /> Xuất CSV Người dùng
                </button>
                <button className="btn-outline" onClick={exportSubmissionsCsv}>
                  <Download size={15} /> Xuất CSV Kết quả thi
                </button>
                <button className="btn-primary" onClick={() => window.print()}>
                  <Printer size={15} /> In / Lưu PDF báo cáo
                </button>
              </div>
            }
          />

          {/* KPI tổng quan */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: 'Tổng tài khoản', value: users.length, sub: `${users.filter((u) => u.disabled).length} bị khoá`, icon: Users },
              { label: 'Lượt hỏi đáp AI', value: chats.length, sub: `${analytics.fallbackMsgs}/${analytics.allModelMsgs} fallback`, icon: MessageCircle },
              { label: 'Kho đề hệ thống', value: exams.length, sub: `${exams.filter((e) => e.source === 'ai').length} đề AI`, icon: FileText },
              { label: 'Điểm TB toàn hệ thống', value: subs.length ? `${analytics.avgScore.toFixed(1)}/10` : '–', sub: `${subs.length} lượt nộp`, icon: Trophy },
              { label: 'Lớp dạy thêm', value: classes.length, sub: `${classes.filter((c) => c.isPublic).length} lớp công khai`, icon: Globe },
              {
                label: 'Lộ trình tự học',
                value: roadmaps.length,
                sub: analytics.totalSteps ? `${Math.round((analytics.doneSteps / analytics.totalSteps) * 100)}% hoàn thành` : '0 chặng',
                icon: Compass,
              },
            ].map((k) => (
              <div key={k.label} className="card p-4">
                <k.icon size={17} className="text-slate-400" />
                <p className="mt-2 text-2xl font-bold tabular-nums">{k.value}</p>
                <p className="text-xs font-medium text-slate-600">{k.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-400">{k.sub}</p>
              </div>
            ))}
          </div>

          {/* Hàng 2: Phân bổ người dùng + Phổ điểm */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card p-5">
              <h2 className="mb-4 font-bold">Báo cáo phân bổ người dùng</h2>
              <div className="space-y-3">
                {analytics.byRole.map((r) => (
                  <div key={r.role} className="flex items-center gap-3">
                    <span className="w-32 text-sm text-slate-700">{r.label}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div className="h-full bg-brand-600" style={{ width: `${users.length ? (r.count / users.length) * 100 : 0}%` }} />
                    </div>
                    <span className="w-10 text-right text-sm font-bold tabular-nums">{r.count}</span>
                  </div>
                ))}
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="mb-2.5 text-xs font-semibold text-slate-400 uppercase">Theo khối / chế độ học</p>
                <div className="grid grid-cols-2 gap-2">
                  {analytics.byLevel.map((lv) => (
                    <div key={lv.level} className="rounded-xl bg-slate-50 px-3 py-2">
                      <p className="text-xs text-slate-500">{lv.label}</p>
                      <p className="text-lg font-bold tabular-nums">{lv.count}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <section className="card p-5">
              <h2 className="mb-4 font-bold">Báo cáo phổ điểm & kết quả giải đề</h2>
              <div className="space-y-3">
                {analytics.bands.map((b) => (
                  <div key={b.label} className="flex items-center gap-3">
                    <span className="w-40 text-sm text-slate-700">{b.label}</span>
                    <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div className={`h-full ${b.color}`} style={{ width: `${subs.length ? (b.count / subs.length) * 100 : 0}%` }} />
                    </div>
                    <span className="w-14 text-right text-sm font-bold tabular-nums">
                      {b.count} <span className="text-xs font-normal text-slate-400">({subs.length ? Math.round((b.count / subs.length) * 100) : 0}%)</span>
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="mb-2 text-xs font-semibold text-slate-400 uppercase">Hoạt động Chatbot theo 3 nhánh</p>
                <div className="grid grid-cols-3 gap-2">
                  {analytics.byBranch.map((b) => (
                    <div key={b.id} className={`rounded-xl p-3 ${BRANCH_STYLES[b.id].soft}`}>
                      <p className={`text-xs font-semibold ${BRANCH_STYLES[b.id].text}`}>
                        {b.emoji} {b.short}
                      </p>
                      <p className="mt-1 text-xl font-bold tabular-nums">{b.count}</p>
                      <p className="text-[11px] text-slate-500">{b.msgs} tin nhắn</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </div>

          {/* Hàng 3: Báo cáo theo môn & Báo cáo lớp học */}
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className="font-bold">Báo cáo theo môn học</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Môn học</th>
                      <th className="px-4 py-2.5 text-right">Hỏi AI</th>
                      <th className="px-4 py-2.5 text-right">Số đề</th>
                      <th className="px-4 py-2.5 text-right">Lượt giải</th>
                      <th className="px-4 py-2.5 text-right">Điểm TB</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {analytics.subjectStats.map((st) => (
                      <tr key={st.subject.id}>
                        <td className="px-4 py-2.5 font-medium whitespace-nowrap">
                          {st.subject.emoji} {st.subject.name}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{st.chatCnt}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{st.examCnt}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{st.subCnt}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{st.avg !== null ? st.avg.toFixed(1) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="card overflow-hidden">
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className="font-bold">Báo cáo lớp dạy thêm online</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-2.5">Lớp học</th>
                      <th className="px-4 py-2.5 text-right">Sĩ số</th>
                      <th className="px-4 py-2.5 text-right">Bài giao</th>
                      <th className="px-4 py-2.5 text-right">Chế độ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classes.map((c) => {
                      const aCnt = assignments.filter((a) => a.classId === c.id).length
                      return (
                        <tr key={c.id}>
                          <td className="px-4 py-2.5">
                            <p className="font-medium">{c.name}</p>
                            <p className="text-xs text-slate-400">GV: {users.find((u) => u.id === c.teacherId)?.name ?? '—'}</p>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{c.studentIds.length}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{aCnt}</td>
                          <td className="px-4 py-2.5 text-right">
                            <span className={`chip ${c.isPublic ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                              {c.isPublic ? 'Công khai' : 'Kín'}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          {/* Hàng 4: Báo cáo chi tiết hoạt động người dùng */}
          <section className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
              <h2 className="font-bold">Báo cáo chi tiết hoạt động từng người dùng</h2>
              <select
                className="input w-auto py-1.5 text-xs no-print"
                value={reportRole}
                onChange={(e) => setReportRole(e.target.value as Role | '')}
                aria-label="Lọc vai trò trong báo cáo"
              >
                <option value="">Tất cả vai trò</option>
                {(['student', 'learner', 'teacher', 'admin'] as Role[]).map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Người dùng</th>
                    <th className="px-4 py-2.5">Vai trò · Cấp</th>
                    <th className="px-4 py-2.5 text-right">Hỏi AI</th>
                    <th className="px-4 py-2.5 text-right">Đề tạo</th>
                    <th className="px-4 py-2.5 text-right">Đề giải</th>
                    <th className="px-4 py-2.5 text-right">Điểm TB</th>
                    <th className="px-4 py-2.5 text-right">Lớp</th>
                    <th className="px-4 py-2.5 text-right">Lộ trình</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {analytics.userActivity
                    .filter((a) => !reportRole || a.user.role === reportRole)
                    .map((a) => (
                      <tr key={a.user.id}>
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <Avatar name={a.user.name} size={26} />
                            <div>
                              <p className="font-medium">{a.user.name}</p>
                              <p className="text-[11px] text-slate-400">{a.user.email}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                          {ROLE_LABELS[a.user.role]} · {gradeLabel(a.user.grade)}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{a.chatCnt}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{a.examCnt}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{a.subCnt}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{a.avg !== null ? a.avg.toFixed(1) : '—'}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{a.classCnt}</td>
                        <td className="px-4 py-2.5 text-right text-xs tabular-nums">{a.rTotal ? `${a.rDone}/${a.rTotal}` : '—'}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Hàng 5: Lịch sử làm bài gần nhất */}
          <section className="card overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="font-bold">Lịch sử nộp bài gần nhất ({subs.length})</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Thời gian</th>
                    <th className="px-4 py-2.5">Người làm</th>
                    <th className="px-4 py-2.5">Đề thi</th>
                    <th className="px-4 py-2.5 text-right">Điểm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...subs]
                    .sort((a, b) => b.submittedAt - a.submittedAt)
                    .slice(0, 10)
                    .map((s) => {
                      const u = users.find((x) => x.id === s.userId)
                      const e = exams.find((x) => x.id === s.examId)
                      return (
                        <tr key={s.id}>
                          <td className="px-4 py-2.5 text-xs text-slate-500 whitespace-nowrap">{fmtDate(s.submittedAt)}</td>
                          <td className="px-4 py-2.5 font-medium whitespace-nowrap">{u?.name ?? '—'}</td>
                          <td className="px-4 py-2.5">{e?.title ?? '(Đề đã xoá)'}</td>
                          <td className="px-4 py-2.5 text-right font-bold tabular-nums">
                            {s.score}/{s.maxScore}
                          </td>
                        </tr>
                      )
                    })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ==================== 2. QUẢN LÝ TÀI KHOẢN ==================== */}
      {section === 'users' && (
        <div>
          <PageHeader
            title="Quản lý tài khoản"
            desc="Phân quyền vai trò (Học sinh, Người học tự do, Giáo viên, Admin), khoá/mở khoá, đặt lại mật khẩu và xuất danh sách."
            actions={
              <>
                <button className="btn-outline" onClick={exportUserReportCsv}>
                  <Download size={15} /> Xuất CSV
                </button>
                <button className="btn-primary" onClick={() => { setError(''); setAddUserOpen(true) }}>
                  <Plus size={16} /> Thêm tài khoản
                </button>
              </>
            }
          />
          <div className="mb-4 flex flex-wrap gap-2">
            <div className="relative min-w-52 flex-1">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
              <input className="input pl-9" value={userQ} onChange={(e) => setUserQ(e.target.value)} placeholder="Tìm theo tên hoặc email…" aria-label="Tìm người dùng" />
            </div>
            <select className="input w-auto" value={roleFilter} onChange={(e) => setRoleFilter(e.target.value as Role | '')} aria-label="Lọc vai trò">
              <option value="">Tất cả vai trò</option>
              {(['student', 'learner', 'teacher', 'admin'] as Role[]).map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Người dùng</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Cấp / Lớp</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users
                  .filter((u) => {
                    if (roleFilter && u.role !== roleFilter) return false
                    if (!userQ.trim()) return true
                    const q = userQ.trim().toLowerCase()
                    return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)
                  })
                  .map((u) => (
                    <tr key={u.id} className={u.disabled ? 'bg-slate-50/70 opacity-70' : ''}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={u.name} size={30} />
                          <div>
                            <p className="font-medium">
                              {u.name} {u.id === me.id && <span className="chip bg-rose-50 text-rose-700">Bạn</span>}
                            </p>
                            <p className="text-xs text-slate-500">{u.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          className="input w-40 py-1 text-xs"
                          value={u.role}
                          disabled={u.id === me.id}
                          aria-label={`Vai trò của ${u.name}`}
                          onChange={(e) => {
                            const nextRole = e.target.value as Role
                            if (nextRole === 'student') {
                              const g = officialGradeOf(u) > 0 ? officialGradeOf(u) : 9
                              const now = Date.now()
                              db.users.update(u.id, {
                                role: nextRole,
                                grade: g,
                                officialGrade: g,
                                academicYear: u.academicYear ?? academic.currentSchoolYear,
                                gradeHistory: u.gradeHistory?.length
                                  ? u.gradeHistory
                                  : [{ schoolYear: academic.currentSchoolYear, grade: g, status: 'active', updatedAt: now }],
                              })
                            } else if (nextRole === 'learner' || nextRole === 'admin') {
                              db.users.update(u.id, { role: nextRole, grade: 0 })
                            } else {
                              db.users.update(u.id, { role: nextRole, grade: u.grade || 9 })
                            }
                            notify(`Đã đổi vai trò của ${u.name}`)
                          }}
                        >
                          {(['student', 'learner', 'teacher', 'admin'] as Role[]).map((r) => (
                            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          className="input w-36 py-1 text-xs"
                          value={officialGradeOf(u)}
                          aria-label={`Lớp của ${u.name}`}
                          onChange={(e) => {
                            const g = +e.target.value
                            db.users.update(u.id, { grade: g, officialGrade: u.role === 'student' ? g : u.officialGrade })
                          }}
                        >
                          <option value={0}>Tự do / Liên cấp</option>
                          {GRADES.map((g) => <option key={g} value={g}>Lớp {g}</option>)}
                        </select>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        {u.disabled ? (
                          <span className="chip bg-rose-50 text-rose-700">Đã khoá</span>
                        ) : (
                          <span className="chip bg-emerald-50 text-emerald-700">Hoạt động</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {u.id !== me.id && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              className="btn-ghost p-1.5"
                              title="Đặt lại mật khẩu thành 123456"
                              aria-label={`Đặt lại mật khẩu ${u.name}`}
                              onClick={() => {
                                if (!confirm(`Đặt lại mật khẩu của "${u.name}" thành 123456?`)) return
                                db.users.update(u.id, { password: '123456' })
                                notify(`Đã đặt lại mật khẩu của ${u.name} thành 123456`)
                              }}
                            >
                              <KeyRound size={15} />
                            </button>
                            <button
                              className="btn-ghost p-1.5"
                              title={u.disabled ? 'Mở khoá tài khoản' : 'Tạm khoá tài khoản'}
                              aria-label={u.disabled ? `Mở khoá ${u.name}` : `Khoá ${u.name}`}
                              onClick={() => {
                                db.users.update(u.id, { disabled: !u.disabled })
                                notify(u.disabled ? `Đã mở khoá ${u.name}` : `Đã tạm khoá ${u.name}`)
                              }}
                            >
                              {u.disabled ? <CheckCircle2 size={15} className="text-emerald-600" /> : <Ban size={15} className="text-amber-600" />}
                            </button>
                            <button
                              className="btn-danger p-1.5"
                              aria-label={`Xoá ${u.name}`}
                              onClick={() => confirm(`Xoá vĩnh viễn tài khoản "${u.name}"?`) && deleteUserCascade(u.id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== 3. QUẢN LÝ ĐỀ THI ==================== */}
      {section === 'exams' && (
        <div>
          <PageHeader
            title="Quản lý đề thi toàn hệ thống"
            desc="Kiểm duyệt kho đề của giáo viên & người học, bật/tắt đề mẫu công khai, xem lượt giải và điểm trung bình."
            actions={
              <Link to="/admin/exams/new" className="btn-primary">
                <Plus size={16} /> Tạo đề mẫu mới
              </Link>
            }
          />
          <div className="mb-4 flex flex-wrap gap-2">
            <div className="relative min-w-52 flex-1">
              <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
              <input className="input pl-9" value={examQ} onChange={(e) => setExamQ(e.target.value)} placeholder="Tìm đề theo tên, môn…" aria-label="Tìm đề trong hệ thống" />
            </div>
            <select className="input w-auto" value={examSource} onChange={(e) => setExamSource(e.target.value as typeof examSource)} aria-label="Lọc loại đề">
              <option value="">Tất cả đề</option>
              <option value="sample">Đề mẫu công khai</option>
              <option value="ai">Đề AI sinh</option>
              <option value="manual">Đề soạn thủ công</option>
            </select>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Tên đề</th>
                  <th className="px-4 py-3">Môn / Cấp</th>
                  <th className="px-4 py-3">Tác giả</th>
                  <th className="px-4 py-3 text-right">Lượt giải · TB</th>
                  <th className="px-4 py-3">Đề mẫu mở</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exams
                  .filter((e) => {
                    if (examSource === 'sample' && !e.isSample) return false
                    if (examSource === 'ai' && e.source !== 'ai') return false
                    if (examSource === 'manual' && e.source !== 'manual') return false
                    if (!examQ.trim()) return true
                    const q = examQ.trim().toLowerCase()
                    return e.title.toLowerCase().includes(q) || (getSubject(e.subjectId)?.name.toLowerCase().includes(q) ?? false)
                  })
                  .map((e) => {
                    const owner = users.find((u) => u.id === e.ownerId)
                    const subj = getSubject(e.subjectId)
                    const eSubs = subs.filter((s) => s.examId === e.id)
                    const eAvg = eSubs.length ? (eSubs.reduce((acc, s) => acc + (s.score / Math.max(s.maxScore, 1)) * 10, 0) / eSubs.length).toFixed(1) : '—'
                    return (
                      <tr key={e.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium">{e.title}</p>
                          <p className="text-xs text-slate-400">
                            {e.questions.length} câu · {e.durationMin}′ · {e.source === 'ai' ? '✨ AI' : 'Thủ công'}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          {subj?.emoji} {subj?.name} · {gradeLabel(e.grade)}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600 whitespace-nowrap">{owner?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-right text-xs tabular-nums whitespace-nowrap">
                          {eSubs.length} lượt · <b>{eAvg}</b>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => db.exams.update(e.id, { isSample: !e.isSample })}
                            className={`chip py-1 ${e.isSample ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-200' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'}`}
                          >
                            <Star size={12} className={e.isSample ? 'fill-amber-500' : ''} /> {e.isSample ? 'Đề mẫu mở' : 'Riêng tư'}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <Link to={`/admin/exams/${e.id}/edit`} className="btn-ghost px-2 py-1 text-xs">Sửa</Link>
                          <Link to={`/exams/${e.id}/print`} target="_blank" className="btn-ghost p-1.5" title="Xuất PDF / In"><Printer size={14} /></Link>
                          <button className="btn-ghost p-1.5" onClick={() => exportWord(e, true)} title="Tải Word"><Download size={14} /></button>
                          <button className="btn-danger p-1.5" aria-label={`Xoá ${e.title}`} onClick={() => confirm(`Xoá đề "${e.title}"?`) && deleteExamCascade(e.id)}>
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ==================== 4. QUẢN LÝ LỚP HỌC ==================== */}
      {section === 'classes' && (
        <div>
          <PageHeader title="Quản lý lớp dạy thêm" desc="Kiểm soát chế độ công khai (cho người học tự do) hay kín (mã mời), sĩ số và bài tập." />
          <div className="card overflow-x-auto">
            {classes.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">Chưa có lớp học nào.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3">Lớp học</th>
                    <th className="px-4 py-3">Giáo viên</th>
                    <th className="px-4 py-3 text-right">Sĩ số</th>
                    <th className="px-4 py-3 text-right">Bài giao</th>
                    <th className="px-4 py-3">Trạng thái mở</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classes.map((c) => {
                    const teacher = users.find((u) => u.id === c.teacherId)
                    const subj = getSubject(c.subjectId)
                    const aCnt = assignments.filter((a) => a.classId === c.id).length
                    return (
                      <tr key={c.id}>
                        <td className="px-4 py-3">
                          <p className="font-medium">{c.name}</p>
                          <p className="text-xs text-slate-500">
                            {subj?.name} · {gradeLabel(c.grade)} · Mã: <span className="font-mono">{c.code}</span>
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">{teacher?.name ?? '—'}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{c.studentIds.length}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{aCnt}</td>
                        <td className="px-4 py-3">
                          <button
                            onClick={() => db.classes.update(c.id, { isPublic: !c.isPublic })}
                            className={`chip py-1 ${c.isPublic ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-slate-100 text-slate-600'}`}
                          >
                            {c.isPublic ? <><Globe size={12} /> Công khai</> : <><Lock size={12} /> Kín (mã mời)</>}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            className="btn-danger p-1.5"
                            aria-label={`Xoá lớp ${c.name}`}
                            onClick={() => {
                              if (!confirm(`Xoá lớp "${c.name}"?`)) return
                              db.assignments.all().filter((a) => a.classId === c.id).forEach((a) => db.assignments.remove(a.id))
                              db.messages.all().filter((m) => m.classId === c.id).forEach((m) => db.messages.remove(m.id))
                              db.classes.remove(c.id)
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ==================== 4B. NĂM HỌC & TỰ ĐỘNG NÂNG LỚP ==================== */}
      {section === 'academic' && (
        <div className="space-y-6">
          <PageHeader
            title="Quản lý Năm học & Tự động nâng lớp"
            desc="Theo dõi niên khoá chính thức của từng học sinh, tự động nâng lớp khi sang năm học mới và bảo toàn toàn bộ dữ liệu các năm đã học."
          />

          <div className="grid gap-6 lg:grid-cols-5">
            <section className="card space-y-4 p-5 lg:col-span-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">
                  <CalendarClock size={20} />
                </span>
                <div>
                  <p className="text-xs font-medium text-slate-500">Năm học đang vận hành</p>
                  <p className="text-xl font-extrabold text-slate-900">{formatSchoolYear(academic.currentSchoolYear)}</p>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="cm">Mốc chuyển năm học mới</label>
                <select
                  id="cm"
                  className="input"
                  value={appSettings.cutoffMonth ?? 8}
                  onChange={(e) => {
                    settings.set({ cutoffMonth: +e.target.value })
                    notify('Đã cập nhật mốc chuyển năm học')
                  }}
                >
                  <option value={8}>Tháng 8 hằng năm (ôn hè lớp mới)</option>
                  <option value={9}>Tháng 9 hằng năm (ngày khai giảng)</option>
                  <option value={7}>Tháng 7 hằng năm</option>
                </select>
              </div>

              <label className="flex items-start gap-2.5 rounded-xl bg-slate-50 p-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={appSettings.autoPromote ?? true}
                  onChange={(e) => settings.set({ autoPromote: e.target.checked })}
                />
                <span>
                  <b className="block text-slate-800">Tự động nâng lớp khi sang năm học mới</b>
                  <span className="text-xs text-slate-500">Học sinh lớp 1–11 tự tăng +1 lớp; học sinh qua lớp 12 tự tốt nghiệp và chuyển sang Không gian Người học tự do.</span>
                </span>
              </label>

              <div className="border-t border-slate-100 pt-4">
                <p className="mb-2 text-xs text-slate-500">
                  Chuyển toàn hệ thống sang năm học kế tiếp <b>{formatSchoolYear(nextSchoolYear)}</b> và thực thi nâng lớp tự động ngay (dùng khi bước sang năm học mới hoặc để kiểm thử):
                </p>
                <button
                  className="btn-primary w-full"
                  onClick={() => {
                    if (!confirm(`Chuyển hệ thống sang năm học ${formatSchoolYear(nextSchoolYear)} và nâng lớp cho ${nextPreview.length} học sinh?\n\nToàn bộ lịch sử học tập năm ${formatSchoolYear(academic.currentSchoolYear)} sẽ được lưu giữ nguyên vẹn.`)) return
                    settings.set({ schoolYear: nextSchoolYear })
                    const res = runAutoPromotion(nextSchoolYear)
                    notify(`Đã sang năm học ${formatSchoolYear(nextSchoolYear)}: ${res.promoted} HS lên lớp, ${res.graduated} HS tốt nghiệp THPT!`)
                  }}
                >
                  <CalendarClock size={16} /> Chuyển sang năm học {formatSchoolYear(nextSchoolYear)}
                </button>
              </div>
            </section>

            <section className="card overflow-hidden lg:col-span-3">
              <div className="border-b border-slate-100 px-5 py-3.5">
                <h2 className="font-bold">Xem trước nâng lớp cho năm học {formatSchoolYear(nextSchoolYear)} ({nextPreview.length} HS)</h2>
              </div>
              {nextPreview.length === 0 ? (
                <p className="p-6 text-center text-sm text-slate-500">Không có học sinh phổ thông nào đang chờ nâng lớp.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                      <tr>
                        <th className="px-4 py-2.5">Học sinh</th>
                        <th className="px-4 py-2.5">Hiện tại</th>
                        <th className="px-4 py-2.5">Năm {formatSchoolYear(nextSchoolYear)}</th>
                        <th className="px-4 py-2.5">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {nextPreview.map((item) => (
                        <tr key={item.user.id}>
                          <td className="px-4 py-2.5 font-medium">{item.user.name}</td>
                          <td className="px-4 py-2.5 text-slate-600">Lớp {item.fromGrade}</td>
                          <td className="px-4 py-2.5">
                            <span className="inline-flex items-center gap-1.5 font-semibold">
                              <ArrowRight size={13} className="text-slate-400" />
                              {item.graduated ? <span className="text-violet-700">Người học tự do</span> : <span className="text-emerald-700">Lớp {item.toGrade}</span>}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            {item.graduated ? (
                              <span className="chip bg-violet-50 text-violet-700"><Award size={11} /> Tốt nghiệp THPT</span>
                            ) : (
                              <span className="chip bg-emerald-50 text-emerald-700">Tự động lên lớp</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>

          {/* Lịch sử niên khoá toàn bộ học sinh & cựu học sinh */}
          <section className="card overflow-hidden">
            <div className="border-b border-slate-100 px-5 py-3.5">
              <h2 className="font-bold">Tracking niên khoá & lịch sử các năm học của học sinh</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Học sinh / Cựu HS</th>
                    <th className="px-4 py-2.5">Vai trò hiện tại</th>
                    <th className="px-4 py-2.5">Các năm học đã lưu trữ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users
                    .filter((u) => u.role === 'student' || (u.gradeHistory && u.gradeHistory.length > 0))
                    .map((u) => (
                      <tr key={u.id}>
                        <td className="px-4 py-3 font-medium whitespace-nowrap">
                          {u.name}
                          <p className="text-xs font-normal text-slate-400">{u.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <span className={`chip ${u.graduatedYear ? 'bg-violet-50 text-violet-700' : 'bg-brand-50 text-brand-700'}`}>
                            {u.graduatedYear
                              ? `Tốt nghiệp ${formatSchoolYear(u.graduatedYear)} · ${ROLE_LABELS[u.role]}`
                              : u.role === 'student'
                                ? `HS Lớp ${officialGradeOf(u)}`
                                : ROLE_LABELS[u.role]}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {(u.gradeHistory ?? []).map((h) => (
                              <span
                                key={h.schoolYear}
                                className={`chip ${
                                  h.status === 'active'
                                    ? 'bg-brand-600 text-white'
                                    : h.status === 'graduated'
                                      ? 'bg-violet-100 text-violet-800'
                                      : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {formatSchoolYear(h.schoolYear)}: Lớp {h.grade}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* ==================== 5. TRI THỨC FALLBACK & RAG ==================== */}
      {section === 'knowledge' && (
        <div className="space-y-8">
          <PageHeader
            title="Quản lý Tri thức Fallback & RAG"
            desc="Bổ sung kiến thức chuẩn theo từng khối (Tiểu học, THCS, THPT, Tự do) dùng khi chưa có RAG hoặc mất kết nối AI."
            actions={
              <button className="btn-primary" onClick={() => { setError(''); setAddKbOpen(true) }}>
                <Plus size={16} /> Thêm kiến thức Fallback
              </button>
            }
          />
          <section>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <h2 className="flex items-center gap-2 font-bold"><Zap size={17} className="text-amber-500" /> Kho Fallback kiến thức theo khối</h2>
              <select className="input w-auto py-1.5 text-xs" value={kbLevel} onChange={(e) => setKbLevel(e.target.value as LevelId | '')} aria-label="Lọc theo khối">
                <option value="">Tất cả khối ({allKb.length})</option>
                {(Object.keys(LEVEL_LABELS) as LevelId[]).map((l) => (
                  <option key={l} value={l}>{LEVEL_LABELS[l]}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {allKb
                .filter((k) => !kbLevel || k.level === kbLevel)
                .map((k) => {
                  const subj = getSubject(k.subjectId)
                  return (
                    <div key={k.id} className="card flex flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap gap-1.5">
                            <span className="chip bg-amber-50 text-amber-700">{LEVEL_LABELS[k.level]}</span>
                            <span className="chip bg-slate-100 text-slate-600">{subj?.emoji} {subj?.name}</span>
                            {k.isBuiltin ? <span className="chip bg-sky-50 text-sky-700">Mặc định</span> : <span className="chip bg-emerald-50 text-emerald-700">Admin thêm</span>}
                          </div>
                          <p className="mt-2 font-semibold">{k.title}</p>
                        </div>
                        {!k.isBuiltin && (
                          <button className="btn-danger p-1.5" aria-label={`Xoá ${k.title}`} onClick={() => confirm(`Xoá mục "${k.title}"?`) && db.knowledge.remove(k.id)}>
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                      <div className="mt-2 max-h-44 overflow-y-auto rounded-xl bg-slate-50 p-3 text-xs">
                        <Markdown className="prose-sm">{k.content}</Markdown>
                      </div>
                    </div>
                  )
                })}
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="flex items-center gap-2 font-bold"><Library size={17} className="text-emerald-600" /> Tài liệu SGK đã nạp (RAG – {ragDocs.length})</h2>
              <Link to="/admin/library" className="btn-outline px-3 py-1.5 text-xs">Nạp thêm file SGK</Link>
            </div>
            {ragDocs.length === 0 ? (
              <p className="card p-4 text-sm text-slate-500">Chưa có file SGK nào trong IndexedDB.</p>
            ) : (
              <div className="card divide-y divide-slate-100">
                {ragDocs.map((d) => (
                  <div key={d.id} className="flex items-center gap-3 p-3.5 text-sm">
                    <BookOpen size={16} className="text-slate-400" />
                    <span className="flex-1 truncate font-medium">{d.name}</span>
                    <span className="text-xs text-slate-500">{d.grade ? `Lớp ${d.grade}` : 'Mọi lớp'} · {d.chunkCount} đoạn</span>
                    <button className="btn-danger p-1.5" aria-label={`Xoá ${d.name}`} onClick={() => confirm(`Xoá "${d.name}"?`) && removeDocument(d.id)}>
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Modal thêm tài khoản */}
      <Modal open={addUserOpen} onClose={() => setAddUserOpen(false)} title="Thêm tài khoản mới">
        <form onSubmit={createUser} className="space-y-3">
          <div><label className="label" htmlFor="un">Họ tên</label><input id="un" className="input" value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} /></div>
          <div><label className="label" htmlFor="ue">Email</label><input id="ue" type="email" className="input" value={newUser.email} onChange={(e) => setNewUser({ ...newUser, email: e.target.value })} /></div>
          <div><label className="label" htmlFor="up">Mật khẩu (mặc định 123456)</label><input id="up" type="password" className="input" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} placeholder="123456" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label" htmlFor="ur">Vai trò</label>
              <select id="ur" className="input" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value as Role })}>
                {(['student', 'learner', 'teacher', 'admin'] as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="ug">Lớp / Cấp</label>
              <select id="ug" className="input" value={newUser.grade} onChange={(e) => setNewUser({ ...newUser, grade: +e.target.value })}>
                <option value={0}>Tự do / Liên cấp</option>
                {GRADES.map((g) => <option key={g} value={g}>Lớp {g}</option>)}
              </select>
            </div>
          </div>
          {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-ghost" onClick={() => setAddUserOpen(false)}>Huỷ</button>
            <button className="btn-primary">Tạo tài khoản</button>
          </div>
        </form>
      </Modal>

      {/* Modal thêm kiến thức Fallback */}
      <Modal open={addKbOpen} onClose={() => setAddKbOpen(false)} title="Thêm mục kiến thức Fallback theo khối" wide>
        <form onSubmit={createKb} className="grid gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="kl">Khối học</label>
            <select id="kl" className="input" value={newKb.level} onChange={(e) => setNewKb({ ...newKb, level: e.target.value as LevelId })}>
              {(Object.keys(LEVEL_LABELS) as LevelId[]).map((l) => <option key={l} value={l}>{LEVEL_LABELS[l]}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="kb">Nhánh</label>
            <select
              id="kb"
              className="input"
              value={newKb.branch}
              onChange={(e) => {
                const br = e.target.value as BranchId
                const first = SUBJECTS.find((s) => s.branch === br)?.id ?? ''
                setNewKb({ ...newKb, branch: br, subjectId: first })
              }}
            >
              {BRANCHES.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ks">Môn</label>
            <select id="ks" className="input" value={newKb.subjectId} onChange={(e) => setNewKb({ ...newKb, subjectId: e.target.value })}>
              {SUBJECTS.filter((s) => s.branch === newKb.branch).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="label" htmlFor="kt">Tiêu đề chủ đề kiến thức</label>
            <input id="kt" className="input" value={newKb.title} onChange={(e) => setNewKb({ ...newKb, title: e.target.value })} placeholder="VD: Công thức lượng giác cơ bản THPT" />
          </div>
          <div className="sm:col-span-3">
            <label className="label" htmlFor="kk">Từ khoá khớp (cách nhau dấu phẩy)</label>
            <input id="kk" className="input" value={newKb.keywords} onChange={(e) => setNewKb({ ...newKb, keywords: e.target.value })} placeholder="sin, cos, tan, lượng giác, cộng cung" />
          </div>
          <div className="sm:col-span-3">
            <label className="label" htmlFor="kc">Nội dung (hỗ trợ Markdown & công thức LaTeX $...$, $$...$$)</label>
            <textarea id="kc" rows={5} className="input font-mono text-xs" value={newKb.content} onChange={(e) => setNewKb({ ...newKb, content: e.target.value })} placeholder="$$\\sin^2 x + \\cos^2 x = 1$$" />
          </div>
          {error && <p role="alert" className="text-sm text-rose-600 sm:col-span-3">{error}</p>}
          <div className="flex justify-end gap-2 sm:col-span-3">
            <button type="button" className="btn-ghost" onClick={() => setAddKbOpen(false)}>Huỷ</button>
            <button className="btn-primary">Lưu vào kho Fallback</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
