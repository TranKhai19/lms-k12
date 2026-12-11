import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Clock, Loader2, Send } from 'lucide-react'
import { useMe } from '../lib/auth'
import { db, settings, uid } from '../lib/db'
import { getAcademicConfig, officialGradeOf } from '../lib/academic'
import { getSubject, gradeLabel } from '../lib/curriculum'
import { aiGradeEssay, round2 } from '../lib/ai'
import type { EssayGrade, Submission } from '../lib/types'
import { MathText } from '../components/ui'

export default function ExamTake() {
  const me = useMe()
  const nav = useNavigate()
  const { id } = useParams()
  const [sp] = useSearchParams()
  const assignmentId = sp.get('assignment') ?? undefined
  const exam = id ? db.exams.get(id) : undefined
  const existingSub = assignmentId
    ? db.submissions.all().find((s) => s.assignmentId === assignmentId && s.userId === me.id)
    : undefined
  const [answers, setAnswers] = useState<Record<string, number | string>>({})
  const [left, setLeft] = useState((exam?.durationMin ?? 0) * 60)
  const [submitting, setSubmitting] = useState(false)
  const [progress, setProgress] = useState('')
  const submittedRef = useRef(false)

  useEffect(() => {
    if (!exam || existingSub || submitting) return
    const t = setInterval(() => {
      setLeft((l) => (l <= 0 ? 0 : l - 1))
    }, 1000)
    return () => clearInterval(t)
  }, [exam, existingSub, submitting])

  useEffect(() => {
    if (left <= 0 && exam && !existingSub && !submittedRef.current) submit(true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left])

  useEffect(() => {
    if (!exam || existingSub) return
    const h = (e: BeforeUnloadEvent) => {
      if (!submittedRef.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [exam, existingSub])

  if (!exam) return <p>Không tìm thấy đề.</p>
  if (existingSub) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <h1 className="text-lg font-bold">Bạn đã nộp bài tập này</h1>
        <p className="mt-2 text-sm text-slate-600">
          Điểm hiện tại: <b>{existingSub.score}/{existingSub.maxScore}</b>
        </p>
        <Link to={`/submissions/${existingSub.id}`} className="btn-primary mt-4 inline-flex">
          Xem kết quả bài làm
        </Link>
      </div>
    )
  }

  async function submit(auto = false) {
    if (!exam || submittedRef.current) return
    const unanswered = exam.questions.filter((q) => answers[q.id] === undefined || answers[q.id] === '').length
    if (!auto && unanswered && !confirm(`Còn ${unanswered} câu chưa làm. Nộp bài?`)) return
    submittedRef.current = true
    setSubmitting(true)
    let score = 0
    const essayGrades: Record<string, EssayGrade> = {}
    for (const q of exam.questions) if (q.type === 'mcq' && answers[q.id] === q.answer) score += q.points
    const essays = exam.questions.filter((q) => q.type === 'essay')
    const hasKey = !!settings.get().apiKey
    for (const [i, q] of essays.entries()) {
      const ans = String(answers[q.id] ?? '').trim()
      if (!ans) {
        essayGrades[q.id] = { score: 0, feedback: 'Bỏ trống.' }
        continue
      }
      if (!hasKey) {
        essayGrades[q.id] = { score: 0, feedback: 'Chưa chấm (chưa cấu hình AI). Giáo viên sẽ chấm thủ công.' }
        continue
      }
      setProgress(`AI đang chấm tự luận ${i + 1}/${essays.length}…`)
      try {
        essayGrades[q.id] = await aiGradeEssay({ question: q, answer: ans, grade: exam.grade, subjectId: exam.subjectId })
      } catch (e) {
        essayGrades[q.id] = { score: 0, feedback: 'Không chấm được tự động: ' + (e as Error).message }
      }
      score += essayGrades[q.id].score
    }
    const sub: Submission = {
      id: uid(),
      examId: exam.id,
      assignmentId,
      userId: me.id,
      answers,
      essayGrades,
      score: round2(score),
      maxScore: round2(exam.questions.reduce((s, q) => s + q.points, 0)),
      grade: exam.grade || officialGradeOf(me),
      schoolYear: getAcademicConfig().currentSchoolYear,
      submittedAt: Date.now(),
    }
    db.submissions.insert(sub)
    nav(`/submissions/${sub.id}`, { replace: true })
  }

  const done = exam.questions.filter((q) => answers[q.id] !== undefined && answers[q.id] !== '').length
  const mm = Math.max(0, Math.floor(left / 60))
  const ss = Math.max(0, left % 60)

  return (
    <div className="mx-auto max-w-3xl">
      <div className="sticky top-0 z-10 -mx-4 mb-6 border-b border-slate-200 bg-slate-50/90 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-bold">{exam.title}</h1>
            <p className="text-xs text-slate-500">
              {getSubject(exam.subjectId)?.name} · {gradeLabel(exam.grade)} · Đã làm {done}/{exam.questions.length}
            </p>
          </div>
          <span className={`chip px-3 py-1.5 text-sm tabular-nums ${left < 60 ? 'bg-rose-100 text-rose-700' : 'bg-white text-slate-700 ring-1 ring-slate-200'}`} aria-live="off">
            <Clock size={14} /> {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
          </span>
          <button className="btn-primary" disabled={submitting} onClick={() => submit()}>
            {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} Nộp bài
          </button>
        </div>
        <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-200">
          <div className="h-full bg-brand-500 transition-all" style={{ width: `${(done / Math.max(exam.questions.length, 1)) * 100}%` }} />
        </div>
      </div>

      {submitting && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-white/70 backdrop-blur-sm">
          <div className="card flex items-center gap-3 p-5" role="status">
            <Loader2 className="animate-spin text-brand-600" /> {progress || 'Đang chấm bài…'}
          </div>
        </div>
      )}

      <ol className="space-y-4">
        {exam.questions.map((q, i) => (
          <li key={q.id} className="card p-5">
            <div className="mb-3 flex gap-2">
              <span className="font-bold whitespace-nowrap">Câu {i + 1}.</span>
              <div className="min-w-0 flex-1">
                <MathText>{q.content}</MathText>
              </div>
              <span className="text-xs whitespace-nowrap text-slate-400">{q.points}đ</span>
            </div>
            {q.type === 'mcq' ? (
              <div className="grid gap-2" role="radiogroup" aria-label={`Câu ${i + 1}`}>
                {q.options!.map((o, j) => {
                  const sel = answers[q.id] === j
                  return (
                    <button
                      key={j}
                      role="radio"
                      aria-checked={sel}
                      onClick={() => setAnswers({ ...answers, [q.id]: j })}
                      className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition ${sel ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-100' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}
                    >
                      <span className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold ${sel ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{'ABCD'[j]}</span>
                      <MathText>{o}</MathText>
                    </button>
                  )
                })}
              </div>
            ) : (
              <textarea
                className="input min-h-32"
                placeholder="Nhập bài làm của em…"
                value={String(answers[q.id] ?? '')}
                onChange={(e) => setAnswers({ ...answers, [q.id]: e.target.value })}
                aria-label={`Bài làm câu ${i + 1}`}
              />
            )}
          </li>
        ))}
      </ol>
      <div className="mt-6 flex justify-end">
        <button className="btn-primary" disabled={submitting} onClick={() => submit()}>
          <Send size={16} /> Nộp bài
        </button>
      </div>
    </div>
  )
}
