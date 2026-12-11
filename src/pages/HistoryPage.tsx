import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Award, Calendar, CheckCircle2, FileText, GraduationCap, History, MessageCircle, Trophy } from 'lucide-react'
import { useMe } from '../lib/auth'
import { db } from '../lib/db'
import { formatSchoolYear, getAcademicConfig, officialGradeOf, schoolYearOfTimestamp } from '../lib/academic'
import { getSubject, gradeLabel } from '../lib/curriculum'
import { Empty, PageHeader, fmtDate } from '../components/ui'

const STATUS_BADGE = {
  active: { label: 'Đang học', cls: 'bg-brand-50 text-brand-700 ring-1 ring-brand-200' },
  promoted: { label: 'Đã lên lớp', cls: 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' },
  graduated: { label: 'Tốt nghiệp THPT', cls: 'bg-violet-50 text-violet-700 ring-1 ring-violet-200' },
  retained: { label: 'Học lại lớp', cls: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200' },
}

export default function HistoryPage() {
  const me = useMe()
  const { currentSchoolYear, cutoffMonth } = getAcademicConfig()
  const allSubs = db.submissions.use()
  const allChats = db.chats.use()
  const allExams = db.exams.use()

  const mySubs = useMemo(() => allSubs.filter((s) => s.userId === me.id).sort((a, b) => b.submittedAt - a.submittedAt), [allSubs, me.id])
  const myChats = useMemo(() => allChats.filter((c) => c.userId === me.id).sort((a, b) => b.updatedAt - a.updatedAt), [allChats, me.id])

  // Gom tất cả các năm học xuất hiện trong gradeHistory, submissions, chats
  const years = useMemo(() => {
    const set = new Set<number>()
    for (const h of me.gradeHistory ?? []) set.add(h.schoolYear)
    for (const s of mySubs) set.add(s.schoolYear ?? schoolYearOfTimestamp(s.submittedAt, cutoffMonth))
    for (const c of myChats) set.add(c.schoolYear ?? schoolYearOfTimestamp(c.createdAt, cutoffMonth))
    if (me.academicYear) set.add(me.academicYear)
    if (set.size === 0) set.add(currentSchoolYear)
    return Array.from(set).sort((a, b) => b - a)
  }, [me.gradeHistory, me.academicYear, mySubs, myChats, cutoffMonth, currentSchoolYear])

  const [selectedYear, setSelectedYear] = useState<number | 'all'>('all')

  const filteredSubs = useMemo(
    () => (selectedYear === 'all' ? mySubs : mySubs.filter((s) => (s.schoolYear ?? schoolYearOfTimestamp(s.submittedAt, cutoffMonth)) === selectedYear)),
    [mySubs, selectedYear, cutoffMonth],
  )
  const filteredChats = useMemo(
    () => (selectedYear === 'all' ? myChats : myChats.filter((c) => (c.schoolYear ?? schoolYearOfTimestamp(c.createdAt, cutoffMonth)) === selectedYear)),
    [myChats, selectedYear, cutoffMonth],
  )

  const avg = filteredSubs.length
    ? (filteredSubs.reduce((acc, s) => acc + (s.score / Math.max(s.maxScore, 1)) * 10, 0) / filteredSubs.length).toFixed(1)
    : '–'

  const historyList = [...(me.gradeHistory ?? [])].sort((a, b) => b.schoolYear - a.schoolYear)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hồ sơ học tập các năm"
        desc="Lưu giữ trọn vẹn quá trình lên lớp, toàn bộ đề đã giải, điểm số và lịch sử hỏi đáp SGK của các năm học trước."
      />

      {/* Timeline lộ trình niên khoá */}
      <section className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-bold">
            <GraduationCap size={18} className="text-brand-600" /> Lộ trình lên lớp qua các năm học
          </h2>
          {me.graduatedYear ? (
            <span className="chip bg-violet-50 px-3 py-1 text-violet-700 ring-1 ring-violet-200">
              <Award size={13} /> Đã tốt nghiệp THPT năm học {formatSchoolYear(me.graduatedYear)}
            </span>
          ) : (
            me.role === 'student' && (
              <span className="chip bg-brand-50 px-3 py-1 text-brand-700 ring-1 ring-brand-200">
                Chính thức: Lớp {officialGradeOf(me)} · Năm học {formatSchoolYear(me.academicYear ?? currentSchoolYear)}
              </span>
            )
          )}
        </div>

        {historyList.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có dữ liệu niên khoá phổ thông (tài khoản người học tự do).</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {historyList.map((rec) => {
              const badge = STATUS_BADGE[rec.status]
              const ySubs = mySubs.filter((s) => (s.schoolYear ?? schoolYearOfTimestamp(s.submittedAt, cutoffMonth)) === rec.schoolYear)
              const yChats = myChats.filter((c) => (c.schoolYear ?? schoolYearOfTimestamp(c.createdAt, cutoffMonth)) === rec.schoolYear)
              const yAvg = ySubs.length ? (ySubs.reduce((acc, s) => acc + (s.score / Math.max(s.maxScore, 1)) * 10, 0) / ySubs.length).toFixed(1) : '–'
              const active = selectedYear === rec.schoolYear
              return (
                <button
                  key={rec.schoolYear}
                  onClick={() => setSelectedYear(active ? 'all' : rec.schoolYear)}
                  className={`rounded-2xl border p-4 text-left transition ${
                    active ? 'border-brand-500 bg-brand-50/50 ring-2 ring-brand-100' : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                      <Calendar size={12} /> {formatSchoolYear(rec.schoolYear)}
                    </span>
                    <span className={`chip ${badge.cls}`}>{badge.label}</span>
                  </div>
                  <p className="mt-2 text-xl font-extrabold text-slate-900">Lớp {rec.grade}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {ySubs.length} đề · TB {yAvg} · {yChats.length} hỏi đáp
                  </p>
                </button>
              )
            })}
          </div>
        )}
      </section>

      {/* Bộ lọc chọn năm học */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          onClick={() => setSelectedYear('all')}
          className={`chip cursor-pointer px-3 py-1.5 text-xs ${selectedYear === 'all' ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}
        >
          Tất cả các năm ({years.length})
        </button>
        {years.map((y) => {
          const rec = historyList.find((h) => h.schoolYear === y)
          return (
            <button
              key={y}
              onClick={() => setSelectedYear(y)}
              className={`chip cursor-pointer px-3 py-1.5 text-xs ${selectedYear === y ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50'}`}
            >
              Năm {formatSchoolYear(y)}{rec ? ` · Lớp ${rec.grade}` : ''}
            </button>
          )
        })}
      </div>

      {/* Thống kê theo năm đang lọc */}
      <div className="grid grid-cols-3 gap-3">
        <div className="card p-4">
          <FileText size={17} className="text-slate-400" />
          <p className="mt-1.5 text-2xl font-bold tabular-nums">{filteredSubs.length}</p>
          <p className="text-xs text-slate-500">Đề đã giải</p>
        </div>
        <div className="card p-4">
          <Trophy size={17} className="text-amber-500" />
          <p className="mt-1.5 text-2xl font-bold tabular-nums">{avg}</p>
          <p className="text-xs text-slate-500">Điểm TB (/10)</p>
        </div>
        <div className="card p-4">
          <MessageCircle size={17} className="text-brand-500" />
          <p className="mt-1.5 text-2xl font-bold tabular-nums">{filteredChats.length}</p>
          <p className="text-xs text-slate-500">Cuộc hỏi đáp đã lưu</p>
        </div>
      </div>

      {/* Chi tiết Đề đã làm & Cuộc hỏi đáp của năm đang chọn */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h2 className="font-bold">Bài thi & kết quả đã lưu ({filteredSubs.length})</h2>
          </div>
          {filteredSubs.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">Không có bài làm trong năm học này.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredSubs.map((s) => {
                const exam = allExams.find((e) => e.id === s.examId)
                const y = s.schoolYear ?? schoolYearOfTimestamp(s.submittedAt, cutoffMonth)
                const g = s.grade ?? exam?.grade ?? 0
                const pct = s.score / Math.max(s.maxScore, 1)
                return (
                  <Link key={s.id} to={`/submissions/${s.id}`} className="flex items-center gap-3 p-4 hover:bg-slate-50">
                    <CheckCircle2 size={18} className={pct >= 0.8 ? 'text-emerald-500' : pct >= 0.5 ? 'text-amber-500' : 'text-rose-500'} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{exam?.title ?? '(Đề đã xoá)'}</p>
                      <p className="text-xs text-slate-500">
                        Năm {formatSchoolYear(y)} · {gradeLabel(g)} · {fmtDate(s.submittedAt)}
                      </p>
                    </div>
                    <span className="font-bold text-brand-700 tabular-nums">
                      {s.score}/{s.maxScore}
                    </span>
                  </Link>
                )
              })}
            </div>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="border-b border-slate-100 px-5 py-3.5">
            <h2 className="font-bold">Lịch sử hỏi đáp SGK ({filteredChats.length})</h2>
          </div>
          {filteredChats.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">Không có cuộc hỏi đáp trong năm học này.</div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredChats.map((c) => {
                const y = c.schoolYear ?? schoolYearOfTimestamp(c.createdAt, cutoffMonth)
                const subj = getSubject(c.subjectId)
                return (
                  <Link key={c.id} to={`/chat/${c.id}`} className="flex items-center gap-3 p-4 hover:bg-slate-50">
                    <span className="text-lg">{subj?.emoji ?? '💬'}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{c.title}</p>
                      <p className="text-xs text-slate-500">
                        Năm {formatSchoolYear(y)} · {subj?.name} · {gradeLabel(c.grade)} · {c.messages.length} tin nhắn
                      </p>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {mySubs.length === 0 && myChats.length === 0 && (
        <Empty icon={<History />} title="Chưa có lịch sử học tập" desc="Các đề em giải và cuộc hỏi đáp AI sẽ được tự động lưu trữ theo từng năm học tại đây." />
      )}
    </div>
  )
}
