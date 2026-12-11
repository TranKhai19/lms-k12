import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Copy, Download, FileText, Loader2, Pencil, Play, Plus, Printer, Search, Send, Share2, Sparkles, Trash2, Upload } from 'lucide-react'
import { useMe } from '../lib/auth'
import { api, type SolveStudentProblemResponse } from '../lib/api'
import { db, deleteExamCascade, uid } from '../lib/db'
import { GRADES, SUBJECTS, getSubject, gradeLabel } from '../lib/curriculum'
import { exportWord } from '../lib/export'
import { hapticTap, shareContent } from '../lib/native'
import type { Exam } from '../lib/types'
import { Avatar, Empty, Markdown, Modal, PageHeader, fmtDate } from '../components/ui'

export default function ExamsPage() {
  const me = useMe()
  const nav = useNavigate()
  const teacher = me.role === 'teacher'
  const exams = db.exams.use()
  const allSubs = db.submissions.use()
  const assignments = db.assignments.use()
  const classes = db.classes.use()
  const users = db.users.use()
  const [tab, setTab] = useState<'mine' | 'samples' | 'assigned' | 'results'>('mine')
  const [search, setSearch] = useState('')
  const [gradeFilter, setGradeFilter] = useState<number>(0)
  const [subjectFilter, setSubjectFilter] = useState('')
  const [assignExam, setAssignExam] = useState<Exam | null>(null)
  const [assignForm, setAssignForm] = useState({ classId: '', due: '' })
  const [subsExam, setSubsExam] = useState<Exam | null>(null)
  const [solveOpen, setSolveOpen] = useState(false)
  const [solveForm, setSolveForm] = useState({ grade: me.grade || 5, subject: 'Toán', problemText: '', attemptText: '' })
  const [problemImg, setProblemImg] = useState<File | null>(null)
  const [attemptImg, setAttemptImg] = useState<File | null>(null)
  const [solving, setSolving] = useState(false)
  const [solveError, setSolveError] = useState('')
  const [solveResult, setSolveResult] = useState<SolveStudentProblemResponse | null>(null)

  async function submitSolveProblem(ev: React.FormEvent) {
    ev.preventDefault()
    setSolveError('')
    if (!solveForm.attemptText.trim() && !attemptImg) {
      return setSolveError('Vui lòng nhập bài làm thử hoặc đính kèm ảnh bài làm thử của bạn.')
    }
    setSolving(true)
    try {
      const form = new FormData()
      form.append('grade', String(solveForm.grade))
      form.append('subject', solveForm.subject)
      if (solveForm.problemText.trim()) form.append('problem_text', solveForm.problemText.trim())
      if (solveForm.attemptText.trim()) form.append('attempt_text', solveForm.attemptText.trim())
      if (problemImg) form.append('problem_image', problemImg)
      if (attemptImg) form.append('attempt_image', attemptImg)
      const res = await api.solveStudentProblem(form)
      setSolveResult(res)
    } catch (err) {
      setSolveError((err as Error).message)
    } finally {
      setSolving(false)
    }
  }

  const mine = useMemo(() => exams.filter((e) => e.ownerId === me.id).sort((a, b) => b.updatedAt - a.updatedAt), [exams, me.id])
  const samples = useMemo(() => exams.filter((e) => e.isSample && e.ownerId !== me.id).sort((a, b) => b.updatedAt - a.updatedAt), [exams, me.id])
  const mySubs = useMemo(() => allSubs.filter((s) => s.userId === me.id).sort((a, b) => b.submittedAt - a.submittedAt), [allSubs, me.id])
  const myClasses = useMemo(() => classes.filter((c) => (teacher ? c.teacherId === me.id : c.studentIds.includes(me.id))), [classes, teacher, me.id])
  const myClassIds = myClasses.map((c) => c.id)
  const assigned = assignments.filter((a) => myClassIds.includes(a.classId))

  const filterList = (list: Exam[]) =>
    list.filter((e) => {
      if (gradeFilter && e.grade !== gradeFilter) return false
      if (subjectFilter && e.subjectId !== subjectFilter) return false
      if (search.trim()) {
        const q = search.trim().toLowerCase()
        const sName = getSubject(e.subjectId)?.name.toLowerCase() ?? ''
        if (!e.title.toLowerCase().includes(q) && !sName.includes(q)) return false
      }
      return true
    })

  const filteredMine = filterList(mine)
  const filteredSamples = filterList(samples)

  function duplicate(e: Exam) {
    const now = Date.now()
    db.exams.insert({
      ...e,
      id: uid(),
      ownerId: me.id,
      title: `${e.title} (bản sao)`,
      isSample: false,
      questions: e.questions.map((q) => ({ ...q, id: uid(), options: q.options ? [...q.options] : undefined })),
      createdAt: now,
      updatedAt: now,
    })
  }

  const tabs = teacher
    ? ([['mine', `Kho đề (${mine.length})`]] as const)
    : ([
        ['mine', `Đề tôi tạo (${mine.length})`],
        ['samples', `Đề mẫu luyện tập (${samples.length})`],
        ['assigned', `Được giao (${assigned.length})`],
        ['results', `Kết quả (${mySubs.length})`],
      ] as const)

  const renderCard = (e: Exam, owned: boolean) => {
    const subj = getSubject(e.subjectId)
    const subs = allSubs.filter((s) => s.examId === e.id)
    return (
      <div key={e.id} className="card flex flex-col p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-xl">{subj?.emoji}</span>
          <div className="min-w-0">
            <p className="line-clamp-2 font-semibold">{e.title}</p>
            <p className="text-xs text-slate-500">
              {subj?.name} · {gradeLabel(e.grade)} · {e.questions.length} câu · {e.durationMin}′
            </p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {e.source === 'ai' && <span className="chip bg-violet-50 text-violet-700">✨ AI</span>}
          {owned ? (
            <button onClick={() => setSubsExam(e)} className="chip bg-slate-100 text-slate-600 hover:bg-brand-50 hover:text-brand-700">
              {subs.length} lượt làm
            </button>
          ) : (
            <span className="chip bg-emerald-50 text-emerald-700">Đề mẫu</span>
          )}
          <span className="chip bg-slate-100 text-slate-600">{fmtDate(e.updatedAt)}</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-1 border-t border-slate-100 pt-3">
          <button className="btn-primary px-3 py-1.5" onClick={() => nav(`/exams/${e.id}/take`)}>
            <Play size={14} /> Làm bài
          </button>
          {teacher && owned && (
            <button
              className="btn-outline px-2.5 py-1.5"
              title="Giao cho lớp"
              aria-label="Giao cho lớp"
              onClick={() => {
                setAssignExam(e)
                setAssignForm({ classId: myClasses[0]?.id ?? '', due: '' })
              }}
            >
              <Send size={14} />
            </button>
          )}
          {owned && (
            <Link to={`/exams/${e.id}/edit`} className="btn-ghost px-2.5 py-1.5" aria-label="Sửa" title="Sửa">
              <Pencil size={15} />
            </Link>
          )}
          <button className="btn-ghost px-2.5 py-1.5" onClick={() => duplicate(e)} aria-label="Nhân bản" title={owned ? 'Nhân bản đề' : 'Lưu bản sao để chỉnh sửa'}>
            <Copy size={15} />
          </button>
          <Link to={`/exams/${e.id}/print`} target="_blank" className="btn-ghost px-2.5 py-1.5" aria-label="Xuất PDF / In" title="Xuất PDF / In">
            <Printer size={15} />
          </Link>
          <button className="btn-ghost px-2.5 py-1.5" onClick={() => exportWord(e, true)} aria-label="Tải Word" title="Tải file Word (kèm đáp án)">
            <Download size={15} />
          </button>
          <button
            className="btn-ghost px-2.5 py-1.5"
            aria-label="Chia sẻ đề"
            title="Chia sẻ đề"
            onClick={() => {
              hapticTap()
              shareContent({
                title: e.title,
                text: `Đề thi: ${e.title} (${subj?.name} · ${gradeLabel(e.grade)} · ${e.questions.length} câu · ${e.durationMin} phút)\n\n` + e.questions.map((q, idx) => `Câu ${idx + 1}: ${q.content}`).join('\n'),
              })
            }}
          >
            <Share2 size={15} />
          </button>
          {owned && (
            <button
              className="btn-danger ml-auto px-2.5 py-1.5"
              aria-label="Xoá"
              title="Xoá"
              onClick={() => confirm(`Xoá đề "${e.title}"?`) && deleteExamCascade(e.id)}
            >
              <Trash2 size={15} />
            </button>
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        title={teacher ? 'Kho đề của tôi' : 'Tạo & giải đề'}
        desc={teacher ? 'Lưu trữ, tìm kiếm, chỉnh sửa, xuất PDF/Word và giao đề cho lớp dạy thêm.' : 'Tự tạo đề luyện tập (thủ công hoặc bằng AI), làm đề mẫu và xem chấm điểm tự động.'}
        actions={
          <>
            <button
              className="btn-outline"
              onClick={() => {
                setSolveError('')
                setSolveResult(null)
                setSolveOpen(true)
              }}
            >
              <Upload size={16} /> Chữa bài làm thử (AI)
            </button>
            <Link to="/exams/new?import=1" className="btn-outline">
              Bóc tách đề có sẵn
            </Link>
            <Link to="/exams/new" className="btn-outline">
              <Plus size={16} /> Soạn thủ công
            </Link>
            <Link to="/exams/new?ai=1" className="btn-primary">
              <Sparkles size={16} /> Tạo đề bằng AI
            </Link>
          </>
        }
      />

      {tabs.length > 1 && (
        <div className="mb-5 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold whitespace-nowrap ${tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      {(tab === 'mine' || tab === 'samples') && (
        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative min-w-52 flex-1">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm theo tên đề hoặc môn…" aria-label="Tìm đề" />
          </div>
          <select className="input w-auto" value={gradeFilter} onChange={(e) => setGradeFilter(+e.target.value)} aria-label="Lọc theo lớp">
            <option value={0}>Mọi lớp</option>
            {GRADES.map((g) => <option key={g} value={g}>Lớp {g}</option>)}
          </select>
          <select className="input w-auto" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)} aria-label="Lọc theo môn">
            <option value="">Mọi môn</option>
            {SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      )}

      {tab === 'mine' &&
        (mine.length === 0 ? (
          <Empty
            icon={<FileText />}
            title="Chưa có đề nào"
            desc={teacher ? 'Tạo đề đầu tiên – AI có thể sinh đề trong vài giây.' : 'Tự tạo đề bằng AI hoặc chuyển sang tab "Đề mẫu luyện tập" để thử giải ngay.'}
            action={<Link to="/exams/new?ai=1" className="btn-primary"><Sparkles size={16} /> Tạo đề bằng AI</Link>}
          />
        ) : filteredMine.length === 0 ? (
          <Empty icon={<Search />} title="Không có đề khớp bộ lọc" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filteredMine.map((e) => renderCard(e, true))}</div>
        ))}

      {tab === 'samples' &&
        (filteredSamples.length === 0 ? (
          <Empty icon={<FileText />} title="Không có đề mẫu phù hợp" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filteredSamples.map((e) => renderCard(e, false))}</div>
        ))}

      {tab === 'assigned' &&
        (assigned.length === 0 ? (
          <Empty icon={<FileText />} title="Chưa có bài được giao" desc="Tham gia lớp học bằng mã lớp để nhận bài từ giáo viên." action={<Link to="/classes" className="btn-outline">Đến lớp học</Link>} />
        ) : (
          <div className="card divide-y divide-slate-100">
            {assigned.map((a) => {
              const e = exams.find((x) => x.id === a.examId)
              const cls = classes.find((c) => c.id === a.classId)
              const sub = mySubs.find((s) => s.assignmentId === a.id)
              if (!e) return null
              return (
                <div key={a.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{e.title}</p>
                    <p className="text-xs text-slate-500">
                      {cls?.name} {a.dueAt ? `· Hạn: ${fmtDate(a.dueAt)}` : ''}
                    </p>
                  </div>
                  {sub ? (
                    <Link to={`/submissions/${sub.id}`} className="chip bg-emerald-50 px-3 py-1 text-sm text-emerald-700">
                      Đã nộp · {sub.score}/{sub.maxScore}
                    </Link>
                  ) : (
                    <Link to={`/exams/${e.id}/take?assignment=${a.id}`} className="btn-primary px-3 py-1.5">
                      <Play size={14} /> Làm bài
                    </Link>
                  )}
                </div>
              )
            })}
          </div>
        ))}

      {tab === 'results' &&
        (mySubs.length === 0 ? (
          <Empty icon={<FileText />} title="Chưa làm đề nào" />
        ) : (
          <div className="card divide-y divide-slate-100">
            {mySubs.map((s) => {
              const e = exams.find((x) => x.id === s.examId)
              const pct = s.maxScore > 0 ? s.score / s.maxScore : 0
              return (
                <Link key={s.id} to={`/submissions/${s.id}`} className="flex items-center gap-3 p-4 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{e?.title ?? '(Đề đã bị xoá)'}</p>
                    <p className="text-xs text-slate-500">{fmtDate(s.submittedAt)}</p>
                  </div>
                  <span className={`text-lg font-bold tabular-nums ${pct >= 0.8 ? 'text-emerald-600' : pct >= 0.5 ? 'text-amber-600' : 'text-rose-600'}`}>
                    {s.score}/{s.maxScore}
                  </span>
                </Link>
              )
            })}
          </div>
        ))}

      {/* Modal giao đề cho lớp */}
      <Modal open={!!assignExam} onClose={() => setAssignExam(null)} title={`Giao đề: ${assignExam?.title ?? ''}`}>
        {myClasses.length === 0 ? (
          <p className="text-sm text-slate-600">
            Bạn chưa có lớp dạy thêm nào. <Link to="/classes" className="font-semibold text-brand-600">Tạo lớp ngay</Link>
          </p>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(ev) => {
              ev.preventDefault()
              if (!assignExam || !assignForm.classId) return
              const dueAt = assignForm.due ? new Date(assignForm.due).getTime() : null
              db.assignments.insert({ id: uid(), classId: assignForm.classId, examId: assignExam.id, dueAt, createdAt: Date.now() })
              db.messages.insert({
                id: uid(),
                classId: assignForm.classId,
                userId: me.id,
                kind: 'announcement',
                text: `📝 Bài mới: "${assignExam.title}"${dueAt ? ` – hạn nộp ${fmtDate(dueAt)}` : ''}. Vào tab Bài tập để làm nhé!`,
                createdAt: Date.now(),
              })
              const cid = assignForm.classId
              setAssignExam(null)
              nav(`/classes/${cid}`)
            }}
          >
            <div>
              <label className="label" htmlFor="ac">Chọn lớp</label>
              <select id="ac" className="input" value={assignForm.classId} onChange={(e) => setAssignForm({ ...assignForm, classId: e.target.value })}>
                {myClasses.map((c) => <option key={c.id} value={c.id}>{c.name} ({gradeLabel(c.grade)})</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="ad">Hạn nộp (tuỳ chọn)</label>
              <input id="ad" type="datetime-local" className="input" value={assignForm.due} onChange={(e) => setAssignForm({ ...assignForm, due: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setAssignExam(null)}>Huỷ</button>
              <button className="btn-primary">Giao bài</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Modal xem danh sách bài làm của 1 đề */}
      <Modal open={!!subsExam} onClose={() => setSubsExam(null)} title={`Bài nộp – ${subsExam?.title ?? ''}`} wide>
        {(() => {
          const list = subsExam ? allSubs.filter((s) => s.examId === subsExam.id).sort((a, b) => b.submittedAt - a.submittedAt) : []
          if (!list.length) return <p className="text-sm text-slate-500">Chưa có lượt làm bài nào.</p>
          return (
            <div className="divide-y divide-slate-100">
              {list.map((s) => {
                const stu = users.find((u) => u.id === s.userId)
                return (
                  <Link key={s.id} to={`/submissions/${s.id}`} onClick={() => setSubsExam(null)} className="flex items-center gap-3 py-2.5 hover:bg-slate-50">
                    <Avatar name={stu?.name ?? '?'} size={28} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{stu?.name ?? 'Người dùng'}</p>
                      <p className="text-xs text-slate-500">{fmtDate(s.submittedAt)}</p>
                    </div>
                    <span className="font-bold text-brand-700 tabular-nums">{s.score}/{s.maxScore}</span>
                  </Link>
                )
              })}
            </div>
          )
        })()}
      </Modal>
      {/* Modal Chữa bài làm thử (POST /api/exams/solve-student-problem) */}
      <Modal open={solveOpen} onClose={() => setSolveOpen(false)} title="Chữa bài làm thử với AI (Backend FastAPI)" wide>
        <form onSubmit={submitSolveProblem} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="sg">Lớp</label>
              <select id="sg" className="input" value={solveForm.grade} onChange={(e) => setSolveForm({ ...solveForm, grade: +e.target.value })}>
                {GRADES.map((g) => (
                  <option key={g} value={g}>Lớp {g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="ss">Môn học</label>
              <select id="ss" className="input" value={solveForm.subject} onChange={(e) => setSolveForm({ ...solveForm, subject: e.target.value })}>
                {SUBJECTS.map((s) => (
                  <option key={s.id} value={s.name}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="label" htmlFor="sp">Đề bài (văn bản hoặc ảnh)</label>
            <textarea
              id="sp"
              rows={2}
              className="input"
              value={solveForm.problemText}
              onChange={(e) => setSolveForm({ ...solveForm, problemText: e.target.value })}
              placeholder="VD: Tính diện tích hình thang có đáy lớn 12cm, đáy bé 8cm, chiều cao 5cm…"
            />
            <input type="file" accept="image/*" className="mt-1.5 block text-xs text-slate-500" onChange={(e) => setProblemImg(e.target.files?.[0] ?? null)} />
          </div>
          <div>
            <label className="label" htmlFor="sa">Bài làm thử của bạn (bắt buộc nhập chữ hoặc tải ảnh)</label>
            <textarea
              id="sa"
              rows={3}
              className="input"
              value={solveForm.attemptText}
              onChange={(e) => setSolveForm({ ...solveForm, attemptText: e.target.value })}
              placeholder="VD: Em tính (đáy lớn + đáy bé) * chiều cao = (12 + 8) * 5 = 100…"
            />
            <input type="file" accept="image/*" className="mt-1.5 block text-xs text-slate-500" onChange={(e) => setAttemptImg(e.target.files?.[0] ?? null)} />
          </div>
          {solveError && <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{solveError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost" onClick={() => setSolveOpen(false)}>Đóng</button>
            <button className="btn-primary" disabled={solving}>
              {solving ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {solving ? 'AI đang phân tích bài làm…' : 'Gửi AI chữa bài'}
            </button>
          </div>
        </form>

        {solveResult && (
          <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
            {!solveResult.attempt_verified ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <p className="font-bold">Cần tự làm thử rõ ràng hơn</p>
                <p className="mt-1">{solveResult.verification_note}</p>
              </div>
            ) : (
              <>
                {solveResult.mistakes_analysis && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-4 text-sm">
                    <p className="mb-1 font-bold text-rose-800">1. Phân tích chỗ sai</p>
                    <Markdown className="prose-sm">{solveResult.mistakes_analysis}</Markdown>
                  </div>
                )}
                {solveResult.correct_solution && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
                    <p className="mb-1 font-bold text-emerald-800">2. Lời giải chuẩn</p>
                    <Markdown className="prose-sm">{solveResult.correct_solution}</Markdown>
                  </div>
                )}
                {solveResult.upgraded_approach && (
                  <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-4 text-sm">
                    <p className="mb-1 font-bold text-violet-800">3. Nâng cấp hướng giải</p>
                    <Markdown className="prose-sm">{solveResult.upgraded_approach}</Markdown>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </Modal>
    </div>
  )
}
