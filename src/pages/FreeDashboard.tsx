import { Link } from 'react-router-dom'
import { ArrowRight, CheckCircle2, Compass, FileText, FileUp, Globe, MessageCircle, Sparkles, Target, Trophy } from 'lucide-react'
import { useMe } from '../lib/auth'
import { db } from '../lib/db'
import { BRANCHES, BRANCH_STYLES, LEARNING_GOALS, getSubject, gradeLabel, subjectsFor } from '../lib/curriculum'
import PromotionBanner from '../components/PromotionBanner'
import { BranchIcon } from '../components/ui'

export default function FreeDashboard() {
  const me = useMe()
  const roadmaps = db.roadmaps.use().filter((r) => r.userId === me.id)
  const subs = db.submissions.use().filter((s) => s.userId === me.id)
  const chats = db.chats.use().filter((c) => c.userId === me.id)
  const classes = db.classes.use()
  const openClasses = classes.filter((c) => c.isPublic)
  const myClasses = classes.filter((c) => c.studentIds.includes(me.id))
  const avg = subs.length ? (subs.reduce((s, x) => s + (x.score / Math.max(x.maxScore, 1)) * 10, 0) / subs.length).toFixed(1) : '–'

  const totalSteps = roadmaps.reduce((s, r) => s + r.steps.length, 0)
  const doneSteps = roadmaps.reduce((s, r) => s + r.steps.filter((st) => st.done).length, 0)

  return (
    <div className="space-y-8">
      <PromotionBanner />
      {/* Banner không gian tự học */}
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-600 via-teal-600 to-cyan-700 p-6 text-white shadow-sm sm:p-8">
        <span className="chip bg-white/15 px-3 py-1 text-white">
          <Target size={13} /> {me.learningGoal || LEARNING_GOALS[0]} · {gradeLabel(me.grade)}
        </span>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">Xin chào, {me.name.split(' (')[0]}</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-white/85 sm:text-base">
          Không gian riêng dành cho người học tự do: không ràng buộc lớp học cố định, mở đầy đủ kiến thức liên cấp 3 nhánh, tự lập lộ trình, bóc tách đề bất kỳ và tham gia lớp mở.
        </p>
        <div className="mt-5 flex flex-wrap gap-2.5">
          <Link to="/roadmap" className="btn bg-white text-emerald-800 hover:bg-white/90">
            <Compass size={16} /> Lộ trình tự học
          </Link>
          <Link to="/exams/new?import=1" className="btn bg-white/15 text-white hover:bg-white/25">
            <FileUp size={16} /> Dán / Bóc tách đề có sẵn
          </Link>
          <Link to="/exams/new?ai=1" className="btn bg-white/15 text-white hover:bg-white/25">
            <Sparkles size={16} /> Tự sinh đề AI
          </Link>
        </div>
      </section>

      {/* Thống kê cá nhân */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Tiến độ lộ trình', value: totalSteps ? `${doneSteps}/${totalSteps}` : '0', icon: CheckCircle2, cls: 'card-pastel-green' },
          { label: 'Đề đã giải', value: subs.length, icon: FileText, cls: 'card-pastel-blue' },
          { label: 'Điểm TB (/10)', value: avg, icon: Trophy, cls: 'card-pastel-amber' },
          { label: 'Lớp mở tham gia', value: myClasses.length, icon: Globe, cls: 'card-pastel-purple' },
        ].map((s) => (
          <div key={s.label} className={`${s.cls} rounded-3xl p-4 shadow-[0_6px_18px_rgba(15,45,107,0.05)]`}>
            <div className="grid size-9 place-items-center rounded-2xl bg-white/75">
              <s.icon size={18} />
            </div>
            <p className="mt-3 text-2xl font-extrabold tabular-nums">{s.value}</p>
            <p className="text-xs font-semibold opacity-80 sm:text-sm">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Tra cứu nhanh 3 nhánh liên cấp */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#0f2d6b]">Hỏi đáp liên cấp theo 3 nhánh</h2>
          <Link to="/chat" className="text-sm font-medium text-emerald-700 hover:underline">Mở khung chat</Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {BRANCHES.map((b) => {
            const st = BRANCH_STYLES[b.id]
            const subjList = subjectsFor(b.id, me.grade)
            return (
              <Link
                key={b.id}
                to={`/chat?branch=${b.id}`}
                className={`group overflow-hidden rounded-3xl border ${st.border} bg-white shadow-[0_8px_24px_rgba(15,45,107,0.05)] transition duration-150 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(29,78,216,0.1)]`}
              >
                <div className={`flex items-center gap-3.5 bg-gradient-to-br ${st.pastel} p-4`}>
                  <BranchIcon branch={b.id} size={22} box />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-extrabold text-[#0f2d6b]">{b.name}</p>
                    <p className="text-xs font-medium text-[#4b6488]">{subjList.length} môn ({gradeLabel(me.grade)})</p>
                  </div>
                  <ArrowRight size={16} className="shrink-0 text-[#6d87ad] transition group-hover:translate-x-0.5 group-hover:text-emerald-600" />
                </div>
                <div className="flex flex-wrap gap-1.5 p-4">
                  {subjList.map((s) => (
                    <span key={s.id} className={`chip ${st.soft} ${st.text}`}>
                      {s.name}
                    </span>
                  ))}
                </div>
              </Link>
            )
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Lộ trình đang theo học */}
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">Lộ trình tự học của bạn</h2>
            <Link to="/roadmap" className="text-sm font-medium text-emerald-700 hover:underline">Quản lý lộ trình</Link>
          </div>
          {roadmaps.length === 0 ? (
            <div className="py-6 text-center">
              <p className="text-sm text-slate-500">Chưa có lộ trình nào. Để AI tạo kế hoạch ôn tập từng tuần cho bạn.</p>
              <Link to="/roadmap" className="btn-primary mt-3 inline-flex">Tạo lộ trình ngay</Link>
            </div>
          ) : (
            <div className="space-y-3">
              {roadmaps.slice(0, 3).map((r) => {
                const done = r.steps.filter((s) => s.done).length
                const pct = r.steps.length ? Math.round((done / r.steps.length) * 100) : 0
                const next = r.steps.find((s) => !s.done)
                return (
                  <div key={r.id} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-sm">{getSubject(r.subjectId)?.emoji} {r.title}</p>
                      <span className="chip bg-emerald-50 text-emerald-700">{pct}%</span>
                    </div>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                      <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                    </div>
                    {next && (
                      <p className="mt-2 text-xs text-slate-500">
                        Chặng tiếp theo: <b className="text-slate-700">Tuần {next.week} – {next.title}</b>
                      </p>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Lớp học mở công khai */}
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">Lớp học mở cho người tự do</h2>
            <Link to="/classes" className="text-sm font-medium text-emerald-700 hover:underline">Khám phá ({openClasses.length})</Link>
          </div>
          {openClasses.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">Hiện chưa có lớp công khai nào.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {openClasses.slice(0, 4).map((c) => {
                const joined = c.studentIds.includes(me.id)
                return (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <span className="text-lg">{getSubject(c.subjectId)?.emoji}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{c.name}</p>
                      <p className="text-xs text-slate-500">{c.schedule || 'Linh hoạt'} · {c.studentIds.length} học viên</p>
                    </div>
                    <Link to={joined ? `/classes/${c.id}` : '/classes'} className="btn-outline px-2.5 py-1 text-xs">
                      {joined ? 'Vào lớp' : 'Xem'} <ArrowRight size={12} />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {chats.length > 0 && (
            <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-500 flex items-center gap-1.5">
              <MessageCircle size={13} /> Bạn đã có {chats.length} cuộc hỏi đáp AI được lưu lại.
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
