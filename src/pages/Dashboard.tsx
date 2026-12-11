import { Link } from 'react-router-dom'
import { ArrowRight, Compass, FileText, MessageCircle, ShieldCheck, Sparkles, Trophy, Users } from 'lucide-react'
import { useMe } from '../lib/auth'
import { db } from '../lib/db'
import { BRANCHES, BRANCH_STYLES, getSubject, gradeLabel, levelOf, subjectsFor } from '../lib/curriculum'
import { fmtDate } from '../components/ui'
import PromotionBanner from '../components/PromotionBanner'
import { formatSchoolYear, getAcademicConfig, officialGradeOf } from '../lib/academic'

export default function Dashboard() {
  const me = useMe()
  const chats = db.chats.use().filter((c) => c.userId === me.id)
  const exams = db.exams.use().filter((e) => e.ownerId === me.id)
  const subs = db.submissions.use().filter((s) => s.userId === me.id)
  const allClasses = db.classes.use()
  const classes = allClasses.filter((c) => (me.role === 'teacher' ? c.teacherId === me.id : c.studentIds.includes(me.id)))
  const roadmaps = db.roadmaps.use().filter((r) => r.userId === me.id)
  const avg = subs.length ? (subs.reduce((s, x) => s + (x.score / Math.max(x.maxScore, 1)) * 10, 0) / subs.length).toFixed(1) : '–'
  const teacher = me.role === 'teacher'
  const admin = me.role === 'admin'
  const learner = me.role === 'learner'

  const stats = teacher
    ? [
        { label: 'Đề trong kho', value: exams.length, icon: FileText },
        { label: 'Lớp đang dạy', value: classes.length, icon: Users },
        { label: 'Học sinh', value: new Set(classes.flatMap((c) => c.studentIds)).size, icon: Trophy },
        { label: 'Cuộc hỏi đáp', value: chats.length, icon: MessageCircle },
      ]
    : learner
      ? [
          { label: 'Lộ trình tự học', value: roadmaps.length, icon: Compass },
          { label: 'Đề đã giải', value: subs.length, icon: FileText },
          { label: 'Điểm TB (thang 10)', value: avg, icon: Trophy },
          { label: 'Lớp mở tham gia', value: classes.length, icon: Users },
        ]
      : [
          { label: 'Cuộc hỏi đáp', value: chats.length, icon: MessageCircle },
          { label: 'Đề đã làm', value: subs.length, icon: FileText },
          { label: 'Điểm TB (thang 10)', value: avg, icon: Trophy },
          { label: 'Lớp tham gia', value: classes.length, icon: Users },
        ]

  const { currentSchoolYear } = getAcademicConfig()
  const statThemes = ['card-pastel-green', 'card-pastel-blue', 'card-pastel-purple', 'card-pastel-amber']
  return (
    <div className="space-y-7">
      <PromotionBanner />
      <section className="bg-sky-canvas relative overflow-hidden rounded-3xl border border-[#cce5ff] p-6 shadow-[0_10px_30px_rgba(29,78,216,0.08)] sm:p-7">
        <div className="relative z-10 flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="chip border border-white/80 bg-white/85 text-[#1d5ee6] shadow-xs">
              {me.grade === 0 ? 'Chế độ Tự do / Liên cấp (K–12)' : `${levelOf(me.grade)} · ${gradeLabel(me.grade)}`}
              {me.role === 'student' ? ` · Năm học ${formatSchoolYear(me.academicYear ?? currentSchoolYear)}` : ''} · {me.learningGoal || me.bookSeries}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-[#0f2d6b] sm:text-3xl">
              Xin chào, {me.name.split(' (')[0]} 👋
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#3b557c] sm:text-base">
              {admin
                ? 'Quản trị người dùng, kho đề mẫu, lớp học và nguồn kiến thức Fallback / RAG.'
                : teacher
                  ? 'Quản lý kho đề, lớp dạy thêm và soạn bài cùng trợ lý AI Tự Học Thông Minh.'
                  : learner
                    ? 'Tự do tra cứu liên cấp, lập lộ trình ôn tập, bóc tách đề có sẵn và tham gia lớp học mở.'
                    : 'Hôm nay em muốn học gì? Hỏi Tự Học Thông Minh bất cứ bài học nào nhé.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {admin && (
              <Link to="/admin" className="btn bg-rose-600 text-white hover:bg-rose-700">
                <ShieldCheck size={16} /> Mở Trang Admin
              </Link>
            )}
            {learner && (
              <Link to="/roadmap" className="btn bg-emerald-600 text-white hover:bg-emerald-700">
                <Compass size={16} /> Lộ trình tự học
              </Link>
            )}
            <Link to="/chat" className="btn-primary">
              <Sparkles size={16} /> Hỏi AI ngay
            </Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s, idx) => (
          <div key={s.label} className={`${statThemes[idx % statThemes.length]} rounded-3xl p-4 shadow-[0_6px_18px_rgba(15,45,107,0.05)]`}>
            <div className="grid size-9 place-items-center rounded-2xl bg-white/75">
              <s.icon size={18} />
            </div>
            <p className="mt-3 text-2xl font-extrabold tabular-nums">{s.value}</p>
            <p className="text-xs font-semibold opacity-80 sm:text-sm">{s.label}</p>
          </div>
        ))}
      </div>

      <section>
        <h2 className="mb-3 text-lg font-extrabold text-[#0f2d6b]">Hỏi đáp theo nhánh</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {BRANCHES.map((b) => {
            const st = BRANCH_STYLES[b.id]
            const subjList = subjectsFor(b.id, me.grade)
            return (
              <Link key={b.id} to={`/chat?branch=${b.id}`} className="card group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md">
                <div className={`bg-gradient-to-br ${st.grad} p-5 text-white`}>
                  <span className="text-3xl">{b.emoji}</span>
                  <p className="mt-2 text-lg font-bold">{b.name}</p>
                  <p className="text-sm text-white/80">
                    {subjList.length} môn cho {gradeLabel(me.grade)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5 p-4">
                  {subjList.map((s) => (
                    <span key={s.id} className={`chip ${st.soft} ${st.text}`}>
                      {s.emoji} {s.name}
                    </span>
                  ))}
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">Hỏi đáp gần đây</h2>
            <Link to="/chat" className="text-sm font-medium text-brand-600 hover:underline">Mở chatbot</Link>
          </div>
          {chats.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Chưa có cuộc trò chuyện nào.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {chats
                .sort((a, b) => b.updatedAt - a.updatedAt)
                .slice(0, 5)
                .map((c) => (
                  <li key={c.id}>
                    <Link to={`/chat/${c.id}`} className="flex items-center gap-3 py-2.5 hover:text-brand-700">
                      <span>{getSubject(c.subjectId)?.emoji}</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.title}</span>
                      <span className="text-xs text-slate-400">{gradeLabel(c.grade)}</span>
                    </Link>
                  </li>
                ))}
            </ul>
          )}
        </section>

        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">{teacher ? 'Lớp dạy thêm' : learner ? 'Lộ trình & Lớp học mở' : 'Lớp học & bài được giao'}</h2>
            <Link to={learner && roadmaps.length ? '/roadmap' : '/classes'} className="text-sm font-medium text-brand-600 hover:underline">Xem tất cả</Link>
          </div>
          {learner && roadmaps.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {roadmaps.slice(0, 4).map((r) => {
                const done = r.steps.filter((s) => s.done).length
                return (
                  <li key={r.id}>
                    <Link to="/roadmap" className="flex items-center gap-3 py-2.5 hover:text-brand-700">
                      <span>{getSubject(r.subjectId)?.emoji}</span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.title}</span>
                      <span className="chip bg-emerald-50 text-emerald-700">{done}/{r.steps.length} chặng</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          ) : classes.length === 0 ? (
            <div className="py-6 text-center text-sm text-slate-500">
              {teacher ? 'Chưa có lớp nào.' : 'Chưa tham gia lớp nào. Bạn có thể nhập mã lớp hoặc khám phá lớp công khai.'}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {classes.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <Link to={`/classes/${c.id}`} className="flex items-center gap-3 py-2.5 hover:text-brand-700">
                    <span>{getSubject(c.subjectId)?.emoji}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.name}</span>
                    <span className="text-xs text-slate-400">{c.studentIds.length} HV</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card flex flex-wrap items-center gap-4 bg-gradient-to-r from-brand-50 to-violet-50 p-5">
        <Sparkles className="text-brand-600" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{teacher ? 'Soạn đề hoặc bóc tách đề có sẵn trong 30 giây' : 'Tự tạo đề bằng AI hoặc dán đề có sẵn để giải'}</p>
          <p className="text-sm text-slate-600">AI sinh đề theo chủ đề, hoặc dán/tải file đề bất kỳ để bóc tách thành bài thi trắc nghiệm + giải từng bước.</p>
        </div>
        <Link to="/exams/new?ai=1" className="btn-primary">
          Tạo / bóc tách đề <ArrowRight size={16} />
        </Link>
      </section>
      {subs.length > 0 && !teacher && (
        <p className="text-xs text-slate-400">Lần làm bài gần nhất: {fmtDate(Math.max(...subs.map((s) => s.submittedAt)))}</p>
      )}
    </div>
  )
}
