import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Check, CheckCircle2, Loader2, MessageCircle, RotateCcw, Share2, Sparkles, XCircle } from 'lucide-react'
import { useMe } from '../lib/auth'
import { db } from '../lib/db'
import { getSubject, gradeLabel } from '../lib/curriculum'
import { aiExplainQuestion, aiGradeEssay, round2 } from '../lib/ai'
import { hapticTap, shareContent } from '../lib/native'
import type { Question } from '../lib/types'
import { Markdown, MathText, fmtDate } from '../components/ui'

export default function SubmissionView() {
  const me = useMe()
  const { id } = useParams()
  const subs = db.submissions.use()
  const sub = subs.find((s) => s.id === id)
  const exam = sub ? db.exams.get(sub.examId) : undefined
  const student = sub ? db.users.get(sub.userId) : undefined
  const [explanations, setExplanations] = useState<Record<string, string>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [aiError, setAiError] = useState('')
  const [sharedMsg, setSharedMsg] = useState('')

  if (!sub) return <p>Không tìm thấy bài làm.</p>
  if (!exam) {
    return (
      <div className="card mx-auto max-w-md p-6 text-center">
        <h1 className="text-lg font-bold">Đề thi gốc đã bị xoá</h1>
        <p className="mt-2 text-sm text-slate-600">
          Kết quả đã lưu: <b>{sub.score}/{sub.maxScore} điểm</b> · Nộp lúc {fmtDate(sub.submittedAt)}
        </p>
      </div>
    )
  }

  const assignment = sub.assignmentId ? db.assignments.get(sub.assignmentId) : undefined
  const cls = assignment ? db.classes.get(assignment.classId) : undefined
  const canGrade = me.role === 'admin' || (me.role === 'teacher' && (exam.ownerId === me.id || cls?.teacherId === me.id))
  if (sub.userId !== me.id && !canGrade) return <p>Bạn không có quyền xem bài làm này.</p>

  const pct = sub.maxScore > 0 ? sub.score / sub.maxScore : 0
  const on10 = round2(pct * 10)

  function regrade(qid: string, score: number, feedback?: string) {
    if (!sub || !exam || !canGrade) return
    const q = exam.questions.find((x) => x.id === qid)
    if (!q) return
    const safeScore = Number.isFinite(score) ? score : 0
    const essayGrades = { ...sub.essayGrades, [qid]: { score: Math.min(Math.max(safeScore, 0), q.points), feedback: feedback ?? sub.essayGrades[qid]?.feedback ?? '' } }
    let total = 0
    for (const x of exam.questions) total += x.type === 'mcq' ? (sub.answers[x.id] === x.answer ? x.points : 0) : (essayGrades[x.id]?.score ?? 0)
    db.submissions.update(sub.id, { essayGrades, score: round2(total) })
  }

  async function askExplain(q: Question) {
    if (!sub || !exam) return
    setBusyId('exp:' + q.id)
    setAiError('')
    try {
      const text = await aiExplainQuestion({ question: q, studentAnswer: sub.answers[q.id], grade: exam.grade, subjectId: exam.subjectId })
      setExplanations((prev) => ({ ...prev, [q.id]: text }))
    } catch (e) {
      setAiError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  async function askAiGrade(q: Question) {
    if (!sub || !exam) return
    setBusyId('grd:' + q.id)
    setAiError('')
    try {
      const res = await aiGradeEssay({ question: q, answer: String(sub.answers[q.id] ?? ''), grade: exam.grade, subjectId: exam.subjectId })
      regrade(q.id, res.score, res.feedback)
    } catch (e) {
      setAiError((e as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <div className="card overflow-hidden">
        <div className={`bg-gradient-to-br p-6 text-white ${pct >= 0.8 ? 'from-emerald-500 to-teal-500' : pct >= 0.5 ? 'from-amber-500 to-orange-500' : 'from-rose-500 to-pink-500'}`}>
          <p className="text-sm text-white/80">{exam.title}</p>
          <div className="mt-2 flex flex-wrap items-end gap-x-6 gap-y-2">
            <p className="text-5xl font-extrabold tabular-nums">
              {on10}
              <span className="text-2xl text-white/70">/10</span>
            </p>
            <p className="pb-1.5 text-white/90">
              {sub.score}/{sub.maxScore} điểm · {pct >= 0.8 ? 'Xuất sắc! 🎉' : pct >= 0.5 ? 'Khá tốt, cố gắng thêm nhé!' : 'Cần ôn lại kiến thức 💪'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 p-4 text-sm text-slate-500">
          <span>{student?.name}</span>·<span>{getSubject(exam.subjectId)?.name} ({gradeLabel(exam.grade)})</span>·<span>{fmtDate(sub.submittedAt)}</span>
          {sub.userId === me.id && (
            <div className="ml-auto flex flex-wrap gap-2">
              <button
                className="btn-outline px-3 py-1.5"
                onClick={async () => {
                  hapticTap()
                  const res = await shareContent({
                    title: `Kết quả: ${exam.title}`,
                    text: `${student?.name ?? 'Mình'} đạt ${on10}/10 (${sub.score}/${sub.maxScore} điểm) bài "${exam.title}" – ${getSubject(exam.subjectId)?.name} (${gradeLabel(exam.grade)}) trên Tự Học Thông Minh!`,
                  })
                  if (res === 'copied') {
                    setSharedMsg('Đã chép kết quả')
                    setTimeout(() => setSharedMsg(''), 1800)
                  }
                }}
              >
                {sharedMsg ? <><Check size={14} /> {sharedMsg}</> : <><Share2 size={14} /> Chia sẻ</>}
              </button>
              <Link to={`/exams/${exam.id}/take`} className="btn-outline px-3 py-1.5">
                <RotateCcw size={14} /> Làm lại
              </Link>
              <Link to={`/chat?branch=${getSubject(exam.subjectId)?.branch}&subject=${exam.subjectId}`} className="btn-outline px-3 py-1.5">
                <MessageCircle size={14} /> Hỏi AI
              </Link>
            </div>
          )}
        </div>
      </div>

      {aiError && (
        <div role="alert" className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {aiError}{' '}
          {aiError.includes('API key') && <Link to="/settings" className="font-semibold underline">Mở Cài đặt</Link>}
        </div>
      )}

      <ol className="mt-6 space-y-4">
        {exam.questions.map((q, i) => {
          const a = sub.answers[q.id]
          const aiExp = explanations[q.id]
          if (q.type === 'mcq') {
            const ok = a === q.answer
            return (
              <li key={q.id} className="card p-5">
                <div className="mb-3 flex gap-2">
                  {ok ? <CheckCircle2 className="shrink-0 text-emerald-500" size={20} /> : <XCircle className="shrink-0 text-rose-500" size={20} />}
                  <span className="font-bold whitespace-nowrap">Câu {i + 1}.</span>
                  <div className="min-w-0 flex-1"><MathText>{q.content}</MathText></div>
                  <span className="text-xs whitespace-nowrap text-slate-400">{ok ? q.points : 0}/{q.points}đ</span>
                </div>
                <div className="grid gap-1.5">
                  {q.options!.map((o, j) => (
                    <div
                      key={j}
                      className={`flex items-center gap-3 rounded-xl border px-3 py-2 text-sm ${j === q.answer ? 'border-emerald-300 bg-emerald-50' : j === a ? 'border-rose-300 bg-rose-50' : 'border-slate-100'}`}
                    >
                      <span className="w-4 font-bold">{'ABCD'[j]}</span>
                      <MathText>{o}</MathText>
                      {j === a && <span className="ml-auto text-xs text-slate-500">Bạn chọn</span>}
                    </div>
                  ))}
                </div>
                {q.explanation && (
                  <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm">
                    <b>Giải thích: </b>
                    <MathText>{q.explanation}</MathText>
                  </div>
                )}
                {aiExp ? (
                  <div className="mt-3 rounded-xl border border-violet-100 bg-violet-50/60 p-3 text-sm">
                    <p className="mb-1 font-semibold text-violet-700">✨ Lời giải chi tiết từ AI</p>
                    <Markdown className="prose-sm">{aiExp}</Markdown>
                  </div>
                ) : (
                  <div className="mt-3">
                    <button className="btn-ghost px-2.5 py-1 text-xs text-violet-700" disabled={busyId !== null} onClick={() => askExplain(q)}>
                      {busyId === 'exp:' + q.id ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} AI giải thích chi tiết
                    </button>
                  </div>
                )}
              </li>
            )
          }
          const g = sub.essayGrades[q.id]
          return (
            <li key={q.id} className="card p-5">
              <div className="mb-3 flex gap-2">
                <span className="font-bold whitespace-nowrap">Câu {i + 1}.</span>
                <div className="min-w-0 flex-1"><MathText>{q.content}</MathText></div>
                <span className="text-xs whitespace-nowrap text-slate-400">{g?.score ?? 0}/{q.points}đ</span>
              </div>
              <p className="mb-1 text-xs font-semibold text-slate-400 uppercase">Bài làm</p>
              <p className="rounded-xl bg-slate-50 p-3 text-sm whitespace-pre-wrap">{String(a ?? '') || <i className="text-slate-400">(bỏ trống)</i>}</p>
              {g && (
                <div className="mt-3 rounded-xl border border-violet-100 bg-violet-50/60 p-3 text-sm">
                  <p className="mb-1 font-semibold text-violet-700">Nhận xét</p>
                  <Markdown className="prose-sm">{g.feedback}</Markdown>
                </div>
              )}
              {q.sampleAnswer && (
                <details className="mt-3 text-sm">
                  <summary className="cursor-pointer font-medium text-slate-600">Xem đáp án mẫu</summary>
                  <div className="mt-2 rounded-xl bg-emerald-50 p-3"><Markdown className="prose-sm">{q.sampleAnswer}</Markdown></div>
                </details>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                {canGrade && (
                  <button className="btn-outline px-2.5 py-1 text-xs" disabled={busyId !== null} onClick={() => askAiGrade(q)}>
                    {busyId === 'grd:' + q.id ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} AI chấm & nhận xét
                  </button>
                )}
                {!aiExp && (
                  <button className="btn-ghost px-2.5 py-1 text-xs text-violet-700" disabled={busyId !== null} onClick={() => askExplain(q)}>
                    {busyId === 'exp:' + q.id ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} Gợi ý lời giải từng bước
                  </button>
                )}
              </div>
              {aiExp && (
                <div className="mt-3 rounded-xl border border-violet-100 bg-violet-50/60 p-3 text-sm">
                  <p className="mb-1 font-semibold text-violet-700">✨ Gợi ý lời giải từng bước từ AI</p>
                  <Markdown className="prose-sm">{aiExp}</Markdown>
                </div>
              )}
              {canGrade && (
                <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 text-sm">
                  <label htmlFor={`g-${q.id}`} className="font-medium">Giáo viên chấm lại:</label>
                  <input
                    key={`${q.id}-${g?.score ?? 0}`}
                    id={`g-${q.id}`}
                    type="number"
                    step={0.25}
                    min={0}
                    max={q.points}
                    defaultValue={g?.score ?? 0}
                    className="input w-24 py-1"
                    onBlur={(e) => {
                      const val = parseFloat(e.target.value)
                      if (Number.isFinite(val)) regrade(q.id, val)
                    }}
                  />
                  <span className="text-slate-400">/ {q.points}</span>
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}
