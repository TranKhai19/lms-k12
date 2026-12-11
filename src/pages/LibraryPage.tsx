import { useEffect, useRef, useState } from 'react'
import { Cloud, FileText, FileUp, Library, Loader2, Plus, Search, Trash2 } from 'lucide-react'
import { useMe } from '../lib/auth'
import { api, toBackendSeries, tokenStore, useBackendStatus, type BackendKnowledgeDoc } from '../lib/api'
import { GRADES, SUBJECTS, allowedBranchesFor, getSubject } from '../lib/curriculum'
import { addDocument, addTextDocument, removeDocument, retrieve, useRagDocs, type RetrievedChunk } from '../lib/rag'
import { Empty, PageHeader, fmtDate } from '../components/ui'

export default function LibraryPage() {
  const me = useMe()
  const docs = useRagDocs()
  const backendStatus = useBackendStatus()
  const [backendDocs, setBackendDocs] = useState<BackendKnowledgeDoc[]>([])
  const [meta, setMeta] = useState({ grade: me.grade, subjectId: '' })
  const [mode, setMode] = useState<'file' | 'text'>('file')
  const [paste, setPaste] = useState({ title: '', content: '' })
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [results, setResults] = useState<RetrievedChunk[] | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (backendStatus !== 'online' || !tokenStore.get()) return
    api
      .knowledgeDocuments()
      .then((list) => Array.isArray(list) && setBackendDocs(list))
      .catch(() => {})
  }, [backendStatus])

  async function upload(files: FileList | null) {
    if (!files?.length) return
    setError('')
    const canUploadBackend = backendStatus === 'online' && !!tokenStore.get() && (me.role === 'teacher' || me.role === 'admin')
    for (const f of Array.from(files)) {
      try {
        setBusy(`Đang xử lý ${f.name}…`)
        await addDocument(f, meta, (m) => setBusy(`${f.name}: ${m}`))
        if (canUploadBackend) {
          setBusy(`Đang đồng bộ ${f.name} lên Backend…`)
          const form = new FormData()
          form.append('file', f)
          if (meta.grade > 0) form.append('grade', String(meta.grade))
          if (meta.subjectId) form.append('subject', getSubject(meta.subjectId)?.name ?? meta.subjectId)
          form.append('textbook_series', toBackendSeries(me.bookSeries))
          const uploaded = await api.uploadTextbook(form)
          setBackendDocs((prev) => [uploaded, ...prev])
        }
      } catch (e) {
        setError(`${f.name}: ${(e as Error).message}`)
      }
    }
    setBusy('')
    if (fileRef.current) fileRef.current.value = ''
  }

  async function savePasted(e: React.FormEvent) {
    e.preventDefault()
    if (!paste.content.trim()) return
    setError('')
    setBusy('Đang lưu tài liệu…')
    try {
      await addTextDocument(paste.title || 'Trích đoạn SGK.txt', paste.content, meta)
      setPaste({ title: '', content: '' })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy('')
    }
  }

  return (
    <div>
      <PageHeader title="Thư viện SGK (RAG)" desc="Tải file sách giáo khoa (PDF có lớp chữ, TXT, MD) hoặc dán nội dung bài học. Chatbot sẽ ưu tiên trích dẫn từ đây khi trả lời." />

      <div className="card p-5">
        <div className="mb-4 flex gap-2 border-b border-slate-100 pb-3">
          <button onClick={() => setMode('file')} className={`btn px-3 py-1.5 text-xs ${mode === 'file' ? 'bg-brand-50 text-brand-700' : 'text-slate-500 hover:bg-slate-100'}`}>
            <FileUp size={14} /> Tải file PDF / TXT / MD
          </button>
          <button onClick={() => setMode('text')} className={`btn px-3 py-1.5 text-xs ${mode === 'text' ? 'bg-brand-50 text-brand-700' : 'text-slate-500 hover:bg-slate-100'}`}>
            <FileText size={14} /> Dán nội dung bài học
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="lg">Áp dụng cho lớp</label>
            <select
              id="lg"
              className="input"
              value={meta.grade}
              onChange={(e) => {
                const g = +e.target.value
                const validSubj = !meta.subjectId || g === 0 || SUBJECTS.some((s) => s.id === meta.subjectId && g >= s.grades[0] && g <= s.grades[1])
                setMeta({ grade: g, subjectId: validSubj ? meta.subjectId : '' })
              }}
            >
              <option value={0}>Mọi lớp</option>
              {GRADES.map((g) => <option key={g} value={g}>Lớp {g}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="ls">Môn</label>
            <select id="ls" className="input" value={meta.subjectId} onChange={(e) => setMeta({ ...meta, subjectId: e.target.value })}>
              <option value="">Mọi môn</option>
              {allowedBranchesFor(me).map((b) => (
                <optgroup key={b.id} label={b.name}>
                  {SUBJECTS.filter((s) => s.branch === b.id && (meta.grade === 0 || (meta.grade >= s.grades[0] && meta.grade <= s.grades[1]))).map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          {mode === 'file' && (
            <div className="flex items-end">
              <button className="btn-primary w-full" disabled={!!busy} onClick={() => fileRef.current?.click()}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />} Tải file lên
              </button>
              <input ref={fileRef} type="file" hidden multiple accept=".pdf,.txt,.md" onChange={(e) => upload(e.target.files)} />
            </div>
          )}
        </div>

        {mode === 'file' ? (
          <div
            className="mt-4 rounded-2xl border-2 border-dashed border-slate-200 p-6 text-center text-sm text-slate-500"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              upload(e.dataTransfer.files)
            }}
          >
            {busy || 'Kéo thả file SGK (.pdf, .txt, .md) vào đây'}
          </div>
        ) : (
          <form onSubmit={savePasted} className="mt-4 space-y-3">
            <div>
              <label className="label" htmlFor="pt">Tên tài liệu / bài học</label>
              <input id="pt" className="input" value={paste.title} onChange={(e) => setPaste({ ...paste, title: e.target.value })} placeholder="VD: SGK Toán 9 – Bài 1: Căn bậc hai" />
            </div>
            <div>
              <label className="label" htmlFor="pc">Nội dung SGK</label>
              <textarea id="pc" rows={5} className="input" value={paste.content} onChange={(e) => setPaste({ ...paste, content: e.target.value })} placeholder="Dán nội dung bài học, lý thuyết, bài tập SGK vào đây…" />
            </div>
            <button className="btn-primary" disabled={!!busy || !paste.content.trim()}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Plus size={16} />} Nạp vào thư viện RAG
            </button>
          </form>
        )}

        {error && <p role="alert" className="mt-3 text-sm text-rose-600">{error}</p>}
        <p className="mt-3 text-xs text-slate-400">Dữ liệu lưu cục bộ trong trình duyệt (IndexedDB). Sẵn sàng thay bằng vector search (Supabase pgvector / Gemini Embeddings) khi lên backend.</p>
      </div>

      {backendDocs.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 flex items-center gap-2 font-bold">
            <Cloud size={17} className="text-brand-600" /> Tài liệu SGK trên Backend ({backendDocs.length})
          </h2>
          <div className="card divide-y divide-slate-100">
            {backendDocs.map((d) => (
              <div key={d.id} className="flex items-center gap-3 p-4 text-sm">
                <Cloud size={16} className="text-brand-500" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{d.title || d.filename || d.name || d.id}</p>
                  <p className="text-xs text-slate-500">
                    {d.grade ? `Lớp ${d.grade}` : 'Mọi lớp'}
                    {d.subject ? ` · ${d.subject}` : ''}
                    {d.textbook_series ? ` · ${d.textbook_series}` : ''}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <h2 className="mt-8 mb-3 font-bold">Tài liệu đã nạp ({docs.length})</h2>
      {docs.length === 0 ? (
        <Empty icon={<Library />} title="Chưa có tài liệu" desc="Khi chưa có tài liệu, chatbot trả lời dựa trên kiến thức SGK của Gemini." />
      ) : (
        <div className="card divide-y divide-slate-100">
          {docs.map((d) => (
            <div key={d.id} className="flex items-center gap-3 p-4">
              <span className="text-xl">{d.subjectId ? getSubject(d.subjectId)?.emoji : '📚'}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{d.name}</p>
                <p className="text-xs text-slate-500">
                  {d.grade ? `Lớp ${d.grade}` : 'Mọi lớp'} · {d.subjectId ? getSubject(d.subjectId)?.name : 'Mọi môn'} · {d.chunkCount} đoạn · {d.size >= 1024 * 1024 ? `${(d.size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(d.size / 1024))} KB`} · {fmtDate(d.createdAt)}
                </p>
              </div>
              <button className="btn-danger p-2" aria-label={`Xoá ${d.name}`} onClick={() => confirm(`Xoá "${d.name}"?`) && removeDocument(d.id)}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      {docs.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 font-bold">Thử tìm kiếm trong thư viện</h2>
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault()
              setResults(await retrieve(q, meta.grade, meta.subjectId, 5))
            }}
          >
            <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nhập từ khoá…" aria-label="Từ khoá" />
            <button className="btn-outline"><Search size={16} /> Tìm</button>
          </form>
          {results && (
            <div className="mt-3 space-y-2">
              {results.length === 0 && <p className="text-sm text-slate-500">Không tìm thấy đoạn phù hợp (lọc theo lớp/môn đang chọn ở trên).</p>}
              {results.map((r, i) => (
                <div key={i} className="card p-3 text-sm">
                  <p className="mb-1 text-xs font-semibold text-emerald-700">{r.docName} · điểm {r.score.toFixed(2)}</p>
                  <p className="line-clamp-4 text-slate-600">{r.text}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
