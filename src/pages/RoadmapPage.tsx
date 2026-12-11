import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Circle, Compass, FileText, Loader2, MessageCircle, Plus, Sparkles, Trash2 } from 'lucide-react'
import { useMe } from '../lib/auth'
import { api, getBackendStatus, tokenStore } from '../lib/api'
import { db, uid } from '../lib/db'
import { BRANCHES, GRADES, LEARNING_GOALS, getSubject, gradeLabel, subjectsFor } from '../lib/curriculum'
import { aiGenerateRoadmap } from '../lib/ai'
import { Empty, Modal, PageHeader } from '../components/ui'

export default function RoadmapPage() {
  const me = useMe()
  const roadmaps = db.roadmaps.use().filter((r) => r.userId === me.id).sort((a, b) => b.createdAt - a.createdAt)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    goal: me.learningGoal || LEARNING_GOALS[0],
    grade: me.grade,
    subjectId: subjectsFor(null, me.grade)[0]?.id ?? 'toan',
    weeks: 4,
    currentLevel: 'Mất gốc / cần ôn lại từ căn bản',
  })

  async function generate(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      let title = ''
      let steps: { id: string; week: number; title: string; topics: string[]; practiceHint: string; done: boolean }[] = []
      let remoteId: string | undefined

      if (getBackendStatus() === 'online' && tokenStore.get()) {
        try {
          const remote = await api.generateRoadmap({
            goal: form.goal,
            subject: getSubject(form.subjectId)?.name ?? form.subjectId,
            ...(form.grade > 0 ? { grade: form.grade } : {}),
            weeks: form.weeks,
            current_level: form.currentLevel,
          })
          const rawSteps = (remote.steps ?? remote.milestones ?? remote.weeks_plan) as Array<Record<string, unknown>> | undefined
          if (Array.isArray(rawSteps) && rawSteps.length > 0) {
            remoteId = typeof remote.id === 'string' ? remote.id : undefined
            title = String(remote.title ?? `Lộ trình ${form.weeks} tuần – ${getSubject(form.subjectId)?.name ?? ''}`)
            steps = rawSteps.map((s, idx) => ({
              id: typeof s.id === 'string' ? s.id : uid(),
              week: Number(s.week ?? idx + 1),
              title: String(s.title ?? `Chặng ${idx + 1}`),
              topics: Array.isArray(s.topics) ? s.topics.map(String) : [],
              practiceHint: String(s.practiceHint ?? s.practice_hint ?? ''),
              done: Boolean(s.done ?? s.completed ?? false),
            }))
          }
        } catch {
          /* fallback sang Gemini trực tiếp nếu backend chưa hỗ trợ hoặc lỗi */
        }
      }

      if (!steps.length) {
        const res = await aiGenerateRoadmap(form)
        title = res.title
        steps = res.steps
      }

      db.roadmaps.insert({
        id: remoteId || uid(),
        userId: me.id,
        title,
        goal: form.goal,
        grade: form.grade,
        subjectId: form.subjectId,
        weeks: form.weeks,
        steps,
        createdAt: Date.now(),
      })
      setOpen(false)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setLoading(false)
    }
  }

  function toggleStep(roadmapId: string, stepId: string) {
    let nextDone = false
    db.roadmaps.update(roadmapId, (r) => ({
      steps: r.steps.map((s) => {
        if (s.id !== stepId) return s
        nextDone = !s.done
        return { ...s, done: nextDone }
      }),
    }))
    if (getBackendStatus() === 'online' && tokenStore.get()) {
      api.updateRoadmapProgress(roadmapId, { step_id: stepId, completed: nextDone }).catch(() => {})
    }
  }

  return (
    <div>
      <PageHeader
        title="Lộ trình & mục tiêu tự học"
        desc="AI lập kế hoạch ôn tập từng tuần theo mục tiêu kỳ thi hoặc trình độ ngoại ngữ. Bấm từng chặng để hỏi AI hoặc sinh đề luyện ngay."
        actions={
          <button
            className="btn-primary"
            onClick={() => {
              setError('')
              setOpen(true)
            }}
          >
            <Sparkles size={16} /> Tạo lộ trình bằng AI
          </button>
        }
      />

      {roadmaps.length === 0 ? (
        <Empty
          icon={<Compass />}
          title="Chưa có lộ trình tự học"
          desc="Chọn mục tiêu (ôn thi vào 10, THPT, ngoại ngữ A1–B2, lấy lại gốc…) để AI lên kế hoạch ôn tập theo tuần."
          action={
            <button className="btn-primary" onClick={() => setOpen(true)}>
              <Plus size={16} /> Tạo lộ trình đầu tiên
            </button>
          }
        />
      ) : (
        <div className="space-y-6">
          {roadmaps.map((r) => {
            const subj = getSubject(r.subjectId)
            const doneCount = r.steps.filter((s) => s.done).length
            const pct = r.steps.length ? Math.round((doneCount / r.steps.length) * 100) : 0
            return (
              <section key={r.id} className="card overflow-hidden">
                <div className="flex flex-wrap items-center gap-4 border-b border-slate-100 bg-slate-50/70 p-5">
                  <span className="grid size-12 place-items-center rounded-2xl bg-white text-2xl shadow-sm">{subj?.emoji ?? '🧭'}</span>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-bold">{r.title}</h2>
                    <p className="text-xs text-slate-500">
                      {subj?.name} · {gradeLabel(r.grade)} · Mục tiêu: {r.goal}
                    </p>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="h-2 max-w-xs flex-1 overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-xs font-semibold text-emerald-700 tabular-nums">
                        {doneCount}/{r.steps.length} chặng ({pct}%)
                      </span>
                    </div>
                  </div>
                  <button
                    className="btn-danger p-2"
                    aria-label="Xoá lộ trình"
                    onClick={() => confirm(`Xoá lộ trình "${r.title}"?`) && db.roadmaps.remove(r.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <ol className="divide-y divide-slate-100">
                  {r.steps.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-start gap-3 p-4 sm:p-5">
                      <button
                        onClick={() => toggleStep(r.id, s.id)}
                        className={`mt-0.5 shrink-0 transition ${s.done ? 'text-emerald-600' : 'text-slate-300 hover:text-slate-500'}`}
                        aria-label={s.done ? 'Bỏ đánh dấu hoàn thành' : 'Đánh dấu đã hoàn thành'}
                      >
                        {s.done ? <CheckCircle2 size={22} /> : <Circle size={22} />}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className={`font-semibold ${s.done ? 'text-slate-400 line-through' : 'text-slate-900'}`}>
                          Tuần {s.week}: {s.title}
                        </p>
                        <ul className="mt-1.5 flex flex-wrap gap-1.5">
                          {s.topics.map((t, idx) => (
                            <li key={idx} className="chip bg-slate-100 text-slate-700">
                              {t}
                            </li>
                          ))}
                        </ul>
                        {s.practiceHint && <p className="mt-2 text-xs text-slate-500">💡 Gợi ý luyện tập: {s.practiceHint}</p>}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Link
                          to={`/chat?branch=${subj?.branch ?? 'tu-nhien'}&subject=${r.subjectId}&q=${encodeURIComponent(`Hãy giảng và tóm tắt chi tiết chủ đề "${s.title}" (${s.topics.join(', ')}) kèm ví dụ minh hoạ.`)}`}
                          className="btn-outline px-3 py-1.5 text-xs"
                        >
                          <MessageCircle size={14} /> Hỏi AI
                        </Link>
                        <Link
                          to={`/exams/new?ai=1&subject=${r.subjectId}&grade=${r.grade}&topic=${encodeURIComponent(s.title)}`}
                          className="btn-primary px-3 py-1.5 text-xs"
                        >
                          <FileText size={14} /> Tạo đề luyện
                        </Link>
                      </div>
                    </li>
                  ))}
                </ol>
              </section>
            )
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Tạo lộ trình tự học bằng AI" wide>
        <form onSubmit={generate} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="rg">Mục tiêu tự học</label>
            <input id="rg" className="input" list="goal-list" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} placeholder="VD: Ôn thi tốt nghiệp THPT đạt 8+, hoặc tự học tiếng Trung HSK 2" />
            <datalist id="goal-list">
              {LEARNING_GOALS.map((g) => <option key={g} value={g} />)}
            </datalist>
          </div>
          <div>
            <label className="label" htmlFor="rgr">Cấp / Lớp</label>
            <select
              id="rgr"
              className="input"
              value={form.grade}
              onChange={(e) => {
                const g = +e.target.value
                const subs = subjectsFor(null, g)
                setForm({ ...form, grade: g, subjectId: subs.some((s) => s.id === form.subjectId) ? form.subjectId : subs[0].id })
              }}
            >
              <option value={0}>Tự do / Liên cấp (K–12)</option>
              {GRADES.map((g) => <option key={g} value={g}>Lớp {g}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rs">Môn học</label>
            <select id="rs" className="input" value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
              {BRANCHES.map((b) => (
                <optgroup key={b.id} label={b.name}>
                  {subjectsFor(b.id, form.grade).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="rw">Thời lượng (tuần)</label>
            <input id="rw" type="number" min={2} max={12} className="input" value={form.weeks} onChange={(e) => setForm({ ...form, weeks: Math.min(12, Math.max(2, +e.target.value)) })} />
          </div>
          <div>
            <label className="label" htmlFor="rl">Trình độ hiện tại</label>
            <select id="rl" className="input" value={form.currentLevel} onChange={(e) => setForm({ ...form, currentLevel: e.target.value })}>
              <option>Mất gốc / cần ôn lại từ căn bản</option>
              <option>Trung bình – nắm cơ bản, cần luyện bài tập</option>
              <option>Khá – muốn luyện vận dụng cao / đạt điểm 8–9+</option>
            </select>
          </div>
          {error && (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 sm:col-span-2">
              {error}{' '}
              {error.includes('API key') && <Link to="/settings" className="font-semibold underline">Mở Cài đặt</Link>}
            </p>
          )}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Huỷ</button>
            <button className="btn-primary" disabled={loading}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {loading ? 'AI đang lập lộ trình…' : 'Tạo lộ trình'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
