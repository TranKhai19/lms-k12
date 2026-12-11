import { useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowDown, ArrowUp, Camera, CheckCircle2, Circle, Eye, FileUp, Loader2, Plus, Save, Sparkles, Trash2, X } from 'lucide-react'
import { useMe } from '../lib/auth'
import { db, uid } from '../lib/db'
import { GRADES, allowedBranchesFor, subjectsForUser } from '../lib/curriculum'
import { aiGenerateExam, aiParseExam, aiParseExamImage } from '../lib/ai'
import { capturePhoto, hapticTap } from '../lib/native'
import { hasMathSyntax } from '../lib/math'
import type { Exam, Question } from '../lib/types'
import { MathText, PageHeader } from '../components/ui'

const newMcq = (): Question => ({ id: uid(), type: 'mcq', content: '', options: ['', '', '', ''], answer: 0, points: 1 })
const newEssay = (): Question => ({ id: uid(), type: 'essay', content: '', sampleAnswer: '', points: 2 })

async function readExamFile(file: File): Promise<string> {
  if (file.name.toLowerCase().endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
    const pages: string[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i)
      const tc = await page.getTextContent()
      pages.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(' '))
    }
    return pages.join('\n\n')
  }
  return file.text()
}

export default function ExamEditor() {
  const me = useMe()
  const nav = useNavigate()
  const { id } = useParams()
  const [sp] = useSearchParams()
  const existing = id ? db.exams.get(id) : undefined

  const initGrade = sp.get('grade') !== null ? +sp.get('grade')! : me.grade
  const initSubs = subjectsForUser(me, null, initGrade)
  const initSub = initSubs.find((s) => s.id === sp.get('subject'))?.id ?? initSubs[0]?.id ?? 'toan'

  const [exam, setExam] = useState<Exam>(
    () =>
      existing ?? {
        id: uid(),
        ownerId: me.id,
        title: '',
        grade: initGrade,
        subjectId: initSub,
        durationMin: 15,
        questions: [],
        source: 'manual',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      },
  )
  const [panel, setPanel] = useState<'none' | 'ai' | 'import'>(sp.get('import') === '1' ? 'import' : sp.get('ai') === '1' ? 'ai' : 'none')
  const [ai, setAi] = useState({ topic: sp.get('topic') ?? '', mcq: 8, essay: 2, difficulty: 'Trung bình (nhận biết – thông hiểu – vận dụng)' })
  const [rawImport, setRawImport] = useState('')
  const [importImage, setImportImage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  if (id && !existing) return <p>Không tìm thấy đề.</p>
  if (existing && existing.ownerId !== me.id && me.role !== 'admin') return <p>Bạn không có quyền sửa đề này.</p>

  const set = (patch: Partial<Exam>) => setExam((e) => ({ ...e, ...patch }))
  const setQ = (qid: string, patch: Partial<Question>) => set({ questions: exam.questions.map((q) => (q.id === qid ? { ...q, ...patch } : q)) })
  const move = (i: number, d: number) => {
    const qs = [...exam.questions]
    const j = i + d
    if (j < 0 || j >= qs.length) return
    ;[qs[i], qs[j]] = [qs[j], qs[i]]
    set({ questions: qs })
  }
  const total = Math.round(exam.questions.reduce((s, q) => s + (q.points || 0), 0) * 100) / 100

  async function generate() {
    setLoading(true)
    setError('')
    try {
      const r = await aiGenerateExam({ ...ai, grade: exam.grade, subjectId: exam.subjectId, bookSeries: me.bookSeries })
      setExam((e) => ({
        ...e,
        title: e.title || r.title,
        questions: [...e.questions, ...r.questions],
        source: 'ai',
        durationMin: e.questions.length ? e.durationMin : Math.max(15, Math.round(ai.mcq * 1.5 + ai.essay * 8)),
      }))
      setPanel('none')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  async function parseImported() {
    if (!rawImport.trim() && !importImage) return
    setLoading(true)
    setError('')
    try {
      const r = importImage
        ? await aiParseExamImage({ imageDataUrl: importImage, grade: exam.grade, subjectId: exam.subjectId })
        : await aiParseExam({ rawText: rawImport, grade: exam.grade, subjectId: exam.subjectId })
      if (!r.questions.length) throw new Error('Không tìm thấy câu hỏi nào trong nội dung đã cung cấp.')
      setExam((e) => ({
        ...e,
        title: e.title || r.title,
        questions: [...e.questions, ...r.questions],
        source: 'ai',
        durationMin: e.questions.length ? e.durationMin : Math.max(15, Math.round(r.questions.length * 2)),
      }))
      setRawImport('')
      setImportImage(null)
      setPanel('none')
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
    }
  }

  async function snapExamPhoto() {
    hapticTap()
    setError('')
    try {
      const dataUrl = await capturePhoto('prompt')
      if (dataUrl) setImportImage(dataUrl)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function loadFile(f: File | undefined) {
    if (!f) return
    setError('')
    try {
      const text = await readExamFile(f)
      setRawImport(text)
    } catch (e) {
      setError('Không đọc được file: ' + (e as Error).message)
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  function save() {
    if (!exam.title.trim()) return setError('Vui lòng nhập tên đề')
    if (!exam.questions.length) return setError('Đề cần ít nhất 1 câu hỏi')
    const bad = exam.questions.findIndex((q) => !q.content.trim() || (q.type === 'mcq' && q.options!.some((o) => !o.trim())))
    if (bad >= 0) return setError(`Câu ${bad + 1} chưa nhập đủ nội dung/phương án`)
    const data = { ...exam, title: exam.title.trim(), isSample: me.role === 'admin' ? true : exam.isSample, updatedAt: Date.now() }
    if (existing) db.exams.update(exam.id, data)
    else db.exams.insert(data)
    nav(me.role === 'admin' ? '/admin/exams' : '/exams')
  }

  const allowedBranches = allowedBranchesFor(me)
  const subjects = subjectsForUser(me, null, exam.grade)

  return (
    <div className="pb-24">
      <PageHeader title={existing ? 'Sửa đề' : 'Tạo đề mới'} desc="Soạn thủ công, để AI sinh đề theo chủ đề, hoặc dán/tải đề có sẵn để AI bóc tách thành bài thi kèm lời giải." />

      <div className="card grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="sm:col-span-2 lg:col-span-4">
          <label className="label" htmlFor="title">Tên đề</label>
          <input id="title" className="input" value={exam.title} onChange={(e) => set({ title: e.target.value })} placeholder="VD: Kiểm tra 15 phút – Chương 1" />
        </div>
        <div>
          <label className="label" htmlFor="g">Lớp / Cấp</label>
          <select
            id="g"
            className="input"
            value={exam.grade}
            onChange={(e) => {
              const g = +e.target.value
              const subs = subjectsForUser(me, null, g)
              set({ grade: g, subjectId: subs.some((s) => s.id === exam.subjectId) ? exam.subjectId : (subs[0]?.id ?? exam.subjectId) })
            }}
          >
            <option value={0}>Tự do / Liên cấp</option>
            {GRADES.map((g) => (
              <option key={g} value={g}>Lớp {g}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="s">Môn</label>
          <select id="s" className="input" value={exam.subjectId} onChange={(e) => set({ subjectId: e.target.value })}>
            {allowedBranches.map((b) => (
              <optgroup key={b.id} label={b.name}>
                {subjects
                  .filter((s) => s.branch === b.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="d">Thời gian (phút)</label>
          <input id="d" type="number" min={1} className="input" value={exam.durationMin} onChange={(e) => set({ durationMin: Math.max(1, +e.target.value) })} />
        </div>
        <div>
          <span className="label">Tổng điểm</span>
          <p className={`input bg-slate-50 font-semibold tabular-nums ${total !== 10 && exam.questions.length ? 'text-amber-600' : ''}`}>{total} điểm</p>
        </div>
      </div>

      {/* Công cụ AI: Sinh đề hoặc Bóc tách đề có sẵn */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <button
          onClick={() => setPanel(panel === 'ai' ? 'none' : 'ai')}
          className={`card flex items-center gap-3 p-4 text-left transition ${panel === 'ai' ? 'border-violet-400 bg-violet-50/70' : 'hover:border-violet-200'}`}
          aria-expanded={panel === 'ai'}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-700"><Sparkles size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Sinh câu hỏi mới bằng AI</p>
            <p className="text-xs text-slate-500">Nhập chủ đề, số câu & mức độ – AI tự soạn đề kèm đáp án</p>
          </div>
        </button>
        <button
          onClick={() => setPanel(panel === 'import' ? 'none' : 'import')}
          className={`card flex items-center gap-3 p-4 text-left transition ${panel === 'import' ? 'border-emerald-400 bg-emerald-50/70' : 'hover:border-emerald-200'}`}
          aria-expanded={panel === 'import'}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-emerald-100 text-emerald-700"><FileUp size={18} /></span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold">Bóc tách đề có sẵn bằng AI</p>
            <p className="text-xs text-slate-500">Dán đề bất kỳ hoặc tải PDF / TXT để tách câu & giải từng bước</p>
          </div>
        </button>
      </div>

      {panel === 'ai' && (
        <div className="card mt-3 grid gap-4 border-violet-200 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-4">
            <label className="label" htmlFor="topic">Chủ đề / phạm vi kiến thức</label>
            <input id="topic" className="input" value={ai.topic} onChange={(e) => setAi({ ...ai, topic: e.target.value })} placeholder="VD: Bài 3 – Phương trình bậc hai một ẩn; hoặc Unit 5: Food and drink" />
          </div>
          <div>
            <label className="label" htmlFor="mcq">Số câu trắc nghiệm</label>
            <input id="mcq" type="number" min={0} max={40} className="input" value={ai.mcq} onChange={(e) => setAi({ ...ai, mcq: Math.max(0, +e.target.value) })} />
          </div>
          <div>
            <label className="label" htmlFor="essay">Số câu tự luận</label>
            <input id="essay" type="number" min={0} max={10} className="input" value={ai.essay} onChange={(e) => setAi({ ...ai, essay: Math.max(0, +e.target.value) })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="diff">Mức độ</label>
            <select id="diff" className="input" value={ai.difficulty} onChange={(e) => setAi({ ...ai, difficulty: e.target.value })}>
              <option>Dễ (chủ yếu nhận biết)</option>
              <option>Trung bình (nhận biết – thông hiểu – vận dụng)</option>
              <option>Khó (vận dụng – vận dụng cao)</option>
              <option>Ôn thi học sinh giỏi</option>
              <option>Ôn thi vào lớp 10 / tốt nghiệp THPT</option>
            </select>
          </div>
          <div className="flex items-center gap-3 sm:col-span-2 lg:col-span-4">
            <button className="btn bg-violet-600 text-white hover:bg-violet-700" disabled={loading || ai.mcq + ai.essay === 0} onClick={generate}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {loading ? 'AI đang soạn đề…' : 'Sinh câu hỏi'}
            </button>
            <p className="text-xs text-slate-500">Câu hỏi được thêm vào cuối đề, bạn có thể sửa trước khi lưu.</p>
          </div>
        </div>
      )}

      {panel === 'import' && (
        <div className="card mt-3 space-y-3 border-emerald-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="label mb-0" htmlFor="raw">Dán nội dung, chụp ảnh đề thi hoặc tải file (.pdf, .txt, .md)</label>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn-outline px-3 py-1.5 text-xs" onClick={snapExamPhoto}>
                <Camera size={14} /> Chụp ảnh đề
              </button>
              <button type="button" className="btn-outline px-3 py-1.5 text-xs" onClick={() => fileRef.current?.click()}>
                <FileUp size={14} /> Chọn file đề
              </button>
            </div>
            <input ref={fileRef} type="file" hidden accept=".pdf,.txt,.md" onChange={(e) => loadFile(e.target.files?.[0])} />
          </div>
          {importImage && (
            <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-2.5">
              <img src={importImage} alt="Ảnh đề thi đã chụp" className="h-20 w-20 rounded-lg object-cover" />
              <div className="min-w-0 flex-1 text-xs text-emerald-900">
                <p className="font-semibold">Đã chọn ảnh đề thi</p>
                <p className="text-emerald-700">Bấm "Bóc tách thành bài thi + đáp án" để AI đọc và trích xuất câu hỏi từ ảnh.</p>
              </div>
              <button type="button" className="btn-ghost p-1.5" onClick={() => setImportImage(null)} aria-label="Bỏ ảnh đề">
                <X size={16} />
              </button>
            </div>
          )}
          <textarea
            id="raw"
            rows={5}
            className="input font-mono text-xs"
            value={rawImport}
            onChange={(e) => setRawImport(e.target.value)}
            placeholder={'Hoặc dán văn bản đề:\nCâu 1: Giải phương trình x^2 - 5x + 6 = 0\nA. x = 1; x = 6   B. x = 2; x = 3   C. x = -2; x = -3   D. Vô nghiệm'}
          />
          <div className="flex flex-wrap items-center gap-3">
            <button className="btn bg-emerald-600 text-white hover:bg-emerald-700" disabled={loading || (!rawImport.trim() && !importImage)} onClick={parseImported}>
              {loading ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              {loading ? 'AI đang bóc tách & giải đề…' : 'Bóc tách thành bài thi + đáp án'}
            </button>
            <p className="text-xs text-slate-500">AI tự nhận diện câu trắc nghiệm / tự luận, đáp án đúng và lời giải chi tiết.</p>
          </div>
        </div>
      )}

      {/* Questions */}
      <div className="mt-6 space-y-4">
        {exam.questions.map((q, i) => {
          const showLiveMath = preview === q.id || hasMathSyntax(q.content) || !!q.options?.some(hasMathSyntax)
          return (
            <div key={q.id} className="card p-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <span className="font-bold">Câu {i + 1}</span>
                <span className={`chip ${q.type === 'mcq' ? 'bg-sky-50 text-sky-700' : 'bg-amber-50 text-amber-700'}`}>{q.type === 'mcq' ? 'Trắc nghiệm' : 'Tự luận'}</span>
                <label className="ml-auto flex items-center gap-1.5 text-sm text-slate-500">
                  Điểm
                  <input type="number" step={0.25} min={0} className="input w-20 py-1" value={q.points} onChange={(e) => setQ(q.id, { points: +e.target.value })} />
                </label>
                <button className="btn-ghost p-1.5" onClick={() => setPreview(preview === q.id ? null : q.id)} aria-label="Xem trước" title="Bật/tắt xem trước">
                  <Eye size={16} />
                </button>
                <button className="btn-ghost p-1.5" onClick={() => move(i, -1)} aria-label="Lên"><ArrowUp size={16} /></button>
                <button className="btn-ghost p-1.5" onClick={() => move(i, 1)} aria-label="Xuống"><ArrowDown size={16} /></button>
                <button className="btn-danger p-1.5" onClick={() => set({ questions: exam.questions.filter((x) => x.id !== q.id) })} aria-label="Xoá câu"><Trash2 size={16} /></button>
              </div>
              <textarea className="input min-h-20" value={q.content} onChange={(e) => setQ(q.id, { content: e.target.value })} placeholder="Nội dung câu hỏi (hỗ trợ công thức LaTeX trong $...$ hoặc $$...$$)" aria-label={`Nội dung câu ${i + 1}`} />
              {showLiveMath && (
                <div className="mt-2 rounded-xl border border-slate-200/70 bg-slate-50 p-3 text-sm">
                  <p className="mb-1 text-[11px] font-semibold text-slate-400 uppercase">Xem trước hiển thị công thức</p>
                  <MathText>{q.content || '_(trống)_'}</MathText>
                  {q.options && (
                    <div className="mt-2 grid gap-1 sm:grid-cols-2">
                      {q.options.map((o, j) => (
                        <div key={j} className="flex items-baseline gap-1.5">
                          <b className={q.answer === j ? 'text-emerald-700' : ''}>{'ABCD'[j]}.</b>
                          <MathText>{o || '…'}</MathText>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {q.type === 'mcq' ? (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {q.options!.map((o, j) => (
                    <div key={j} className="flex items-center gap-2">
                      <button type="button" onClick={() => setQ(q.id, { answer: j })} aria-label={`Chọn ${'ABCD'[j]} là đáp án đúng`} className={q.answer === j ? 'text-emerald-600' : 'text-slate-300 hover:text-slate-500'}>
                        {q.answer === j ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                      </button>
                      <span className="w-4 text-sm font-semibold text-slate-500">{'ABCD'[j]}</span>
                      <input className="input py-1.5" value={o} onChange={(e) => setQ(q.id, { options: q.options!.map((x, k) => (k === j ? e.target.value : x)) })} aria-label={`Phương án ${'ABCD'[j]}`} />
                    </div>
                  ))}
                  <input className="input py-1.5 sm:col-span-2" value={q.explanation ?? ''} onChange={(e) => setQ(q.id, { explanation: e.target.value })} placeholder="Giải thích đáp án (tuỳ chọn)" aria-label="Giải thích" />
                </div>
              ) : (
                <textarea className="input mt-3 min-h-16" value={q.sampleAnswer ?? ''} onChange={(e) => setQ(q.id, { sampleAnswer: e.target.value })} placeholder="Đáp án mẫu / hướng dẫn chấm (AI dùng để chấm bài)" aria-label="Đáp án mẫu" />
              )}
            </div>
          )
        })}
        <div className="flex flex-wrap gap-2">
          <button className="btn-outline" onClick={() => set({ questions: [...exam.questions, newMcq()] })}>
            <Plus size={16} /> Câu trắc nghiệm
          </button>
          <button className="btn-outline" onClick={() => set({ questions: [...exam.questions, newEssay()] })}>
            <Plus size={16} /> Câu tự luận
          </button>
        </div>
      </div>

      <div className="fixed right-0 bottom-16 left-0 z-20 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur lg:bottom-0 lg:left-64">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          {error ? <p role="alert" className="text-sm text-rose-600">{error}</p> : <p className="text-sm text-slate-500">{exam.questions.length} câu · {total} điểm</p>}
          <button className="btn-ghost ml-auto" onClick={() => nav(-1)}>Huỷ</button>
          <button className="btn-primary" onClick={save}>
            <Save size={16} /> Lưu đề
          </button>
        </div>
      </div>
    </div>
  )
}
