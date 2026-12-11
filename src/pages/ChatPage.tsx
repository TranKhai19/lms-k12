import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { get as idbGet, set as idbSet } from 'idb-keyval'
import { ArrowUp, BookMarked, Camera, Check, Copy, History, ImagePlus, Plus, Sparkles, Square, Trash2, X, Zap } from 'lucide-react'
import { useMe } from '../lib/auth'
import { api, ApiError, isNetworkError, toBackendSeries, tokenStore, useBackendStatus } from '../lib/api'
import { db, settings, uid } from '../lib/db'
import { getAcademicConfig } from '../lib/academic'
import { BRANCH_STYLES, LEVEL_LABELS, allowedBranchesFor, canAccessBranch, getSubject, gradeLabel, levelIdOf, subjectsFor, type BranchId } from '../lib/curriculum'
import { streamChat, type GContent, type GPart } from '../lib/gemini'
import { matchingDocs, retrieve, useRagDocs } from '../lib/rag'
import { buildFallbackReply, levelGroundingContext } from '../lib/knowledge'
import { chatSystemPrompt } from '../lib/ai'
import { capturePhoto, compressImageFile, hapticTap, isNative } from '../lib/native'
import type { ChatMessage, ChatSession } from '../lib/types'
import { toast } from '../lib/toast'
import { BranchIcon, Markdown } from '../components/ui'

function suggestionsFor(branch: BranchId, subjectId: string, grade: number): string[] {
  if (branch === 'ngoai-ngu') {
    if (subjectId === 'tieng-trung') {
      return [
        'Dạy mình 10 từ vựng chủ đề gia đình kèm pinyin và nghĩa',
        'Cách dùng trợ từ 的 (de) trong tiếng Trung kèm ví dụ',
        'Luyện hội thoại giới thiệu bản thân bằng tiếng Trung (có pinyin)',
        'Phân biệt 不 (bù) và 没 (méi) khi phủ định',
      ]
    }
    if (subjectId === 'tieng-phap') {
      return [
        'Phân biệt mạo từ le, la, les và un, une, des kèm ví dụ',
        'Chia động từ être và avoir ở thì hiện tại (présent)',
        'Cho mình 10 câu giao tiếp chào hỏi cơ bản bằng tiếng Pháp',
        'Giải thích cách đặt câu phủ định ne… pas trong tiếng Pháp',
      ]
    }
    return grade > 0 && grade <= 5
      ? [
          'Cho em 10 từ vựng Tiếng Anh về con vật kèm cách đọc',
          'Cách giới thiệu tên, tuổi và trường học bằng Tiếng Anh',
          'Khi nào dùng "a" và "an"? Cho 5 ví dụ dễ hiểu',
          'Luyện hỏi và trả lời về thời tiết hôm nay',
        ]
      : [
          'Giải thích thì hiện tại hoàn thành và cho 5 ví dụ',
          'Phân biệt câu điều kiện loại 1, 2, 3',
          'Cho mình 10 từ vựng trọng tâm Unit 1 kèm phiên âm và câu ví dụ',
          'Chữa lỗi ngữ pháp và gợi ý viết đoạn văn ngắn (100 từ)',
        ]
  }
  if (branch === 'tu-nhien') {
    if (grade > 0 && grade <= 5) {
      return [
        'Giải thích cách tính chu vi và diện tích hình chữ nhật kèm ví dụ',
        'Hướng dẫn em giải bài toán tìm hai số khi biết tổng và hiệu',
        'Phân biệt động vật có xương sống và không xương sống',
        'Tóm tắt kiến thức trọng tâm chương 1 thật ngắn gọn dễ nhớ',
      ]
    }
    if (grade > 0 && grade <= 9) {
      return [
        'Giải phương trình $x^2 - 5x + 6 = 0$ từng bước',
        'Cân bằng phương trình hoá học: $\\mathrm{Fe} + \\mathrm{O}_2 \\to \\mathrm{Fe}_3\\mathrm{O}_4$',
        'Định luật Ohm là gì? Cho ví dụ tính cường độ dòng điện',
        'Tóm tắt hằng đẳng thức đáng nhớ và công thức căn bậc hai',
      ]
    }
    return [
      'Hướng dẫn tìm cực trị của hàm số $y = x^3 - 3x + 2$ từng bước',
      'Định luật II Newton là gì? Cách phân tích lực khi giải bài tập',
      'Tóm tắt công thức đạo hàm, nguyên hàm và tích phân cơ bản',
      'Phản ứng xà phòng hoá este là gì? Viết phương trình minh hoạ',
    ]
  }
  return grade > 0 && grade <= 5
    ? [
        'Hướng dẫn em lập dàn ý tả một người thân trong gia đình',
        'Phân biệt danh từ, động từ và tính từ kèm ví dụ',
        'Kể ngắn gọn một câu chuyện lịch sử tiêu biểu ở Việt Nam',
        'Cách phân biệt dấu hỏi và dấu ngã khi viết chính tả',
      ]
    : [
        'Hướng dẫn lập dàn ý bài văn nghị luận xã hội ngắn gọn',
        'Tóm tắt các biện pháp tu từ thường gặp trong Ngữ văn',
        'Tóm tắt các mốc lớn Lịch sử Việt Nam giai đoạn 1945–1975',
        'Đặc điểm tự nhiên và khí hậu Việt Nam ảnh hưởng thế nào đến kinh tế?',
      ]
}

async function resolveImageDataUrl(img?: string): Promise<string | undefined> {
  if (!img) return undefined
  if (img.startsWith('idb:')) return (await idbGet<string>(img)) ?? undefined
  return img
}

async function toParts(m: ChatMessage): Promise<GPart[]> {
  const parts: GPart[] = []
  const dataUrl = await resolveImageDataUrl(m.image)
  if (dataUrl?.startsWith('data:')) {
    const [head, data] = dataUrl.split(',')
    const mimeType = head.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg'
    if (data) parts.push({ inlineData: { mimeType, data } })
  }
  parts.push({ text: m.text || 'Hãy giải bài tập trong ảnh này giúp em từng bước.' })
  return parts
}

export default function ChatPage() {
  const me = useMe()
  const nav = useNavigate()
  const { sessionId } = useParams()
  const [sp, setSp] = useSearchParams()
  const allChats = db.chats.use()
  const ragDocs = useRagDocs()
  const cfg = settings.use()
  const backendStatus = useBackendStatus()
  const current = sessionId ? allChats.find((c) => c.id === sessionId && c.userId === me.id) : undefined

  const allowedBranches = allowedBranchesFor(me)
  const defaultBranch: BranchId = allowedBranches[0]?.id ?? 'tu-nhien'
  const rawBranch = current?.branch ?? sp.get('branch')
  const candidateBranch = rawBranch && rawBranch in BRANCH_STYLES ? (rawBranch as BranchId) : defaultBranch
  const branch: BranchId = canAccessBranch(me, candidateBranch) ? candidateBranch : defaultBranch
  const grade = current?.grade ?? me.grade
  const subjects = subjectsFor(branch, grade)
  const subjectId = current?.subjectId ?? (subjects.find((s) => s.id === sp.get('subject'))?.id || subjects[0]?.id || '')
  const subject = getSubject(subjectId)
  const st = BRANCH_STYLES[branch]
  const activeRagCount = matchingDocs(ragDocs, grade, subjectId).length

  const history = useMemo(() => allChats.filter((c) => c.userId === me.id).sort((a, b) => b.updatedAt - a.updatedAt), [allChats, me.id])
  const suggestions = useMemo(() => suggestionsFor(branch, subjectId, grade), [branch, subjectId, grade])

  const [input, setInput] = useState(() => sp.get('q') ?? '')
  const [image, setImage] = useState<string | null>(null)
  const [streaming, setStreaming] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [showHistory, setShowHistory] = useState(false)
  const [quotaLeft, setQuotaLeft] = useState<number | null>(null)
  const backendSessionRef = useRef<Record<string, string>>({})
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const taRef = useRef<HTMLTextAreaElement>(null)
  const imgInputRef = useRef<HTMLInputElement>(null)

  const messages: ChatMessage[] = current?.messages ?? []

  useEffect(() => {
    const q = sp.get('q')
    if (q) setInput(q)
  }, [sp])

  // Lấy hạn mức token còn lại trong ngày từ Backend FastAPI (nếu đang kết nối)
  useEffect(() => {
    if (backendStatus !== 'online' || !tokenStore.get()) {
      setQuotaLeft(null)
      return
    }
    api
      .chatQuota()
      .then((q) => {
        if (typeof q.remaining_tokens_today === 'number') setQuotaLeft(q.remaining_tokens_today)
      })
      .catch(() => {})
  }, [backendStatus, me.id])

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: streaming ? 'auto' : 'smooth' })
  }, [messages.length, streaming])

  useEffect(
    () => () => {
      abortRef.current?.abort()
    },
    [],
  )

  const pickBranch = (b: BranchId) => {
    abortRef.current?.abort()
    nav(`/chat?branch=${b}`)
  }
  const pickSubject = (s: string) => {
    if (current) nav(`/chat?branch=${branch}&subject=${s}`)
    else setSp({ branch, subject: s })
  }

  async function onPickImage(file: File | undefined) {
    if (!file) return
    setError('')
    try {
      setImage(await compressImageFile(file))
    } catch (e) {
      setError((e as Error).message)
    }
    if (imgInputRef.current) imgInputRef.current.value = ''
  }

  async function onSnapCamera(source: 'camera' | 'photos') {
    setError('')
    hapticTap()
    try {
      const dataUrl = await capturePhoto(source)
      if (dataUrl) setImage(dataUrl)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function send(text: string) {
    const q = text.trim()
    if ((!q && !image) || streaming !== null || !subject) return
    setError('')
    setInput('')
    const attached = image ?? undefined
    setImage(null)
    if (taRef.current) taRef.current.style.height = 'auto'

    let session: ChatSession
    // Lưu ảnh vào IndexedDB thay vì localStorage để tránh tràn giới hạn 5MB
    let storedImage = attached
    if (attached?.startsWith('data:')) {
      const imgKey = 'idb:chat-img:' + uid()
      try {
        await idbSet(imgKey, attached)
        storedImage = imgKey
      } catch {
        /* fallback lưu trực tiếp nếu IndexedDB không khả dụng */
      }
    }
    const userMsg: ChatMessage = { role: 'user', text: q || 'Giải giúp em bài tập trong ảnh này.', image: storedImage }
    if (current) {
      session = { ...current, messages: [...current.messages, userMsg], updatedAt: Date.now() }
      db.chats.update(current.id, { messages: session.messages, updatedAt: session.updatedAt })
    } else {
      session = {
        id: uid(),
        userId: me.id,
        branch,
        subjectId,
        grade,
        schoolYear: getAcademicConfig().currentSchoolYear,
        title: userMsg.text.slice(0, 60),
        messages: [userMsg],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      }
      db.chats.insert(session)
      nav(`/chat/${session.id}`, { replace: true })
    }

    setStreaming('')
    const ctrl = new AbortController()
    abortRef.current = ctrl
    let answer = ''
    let sources: string[] = []
    let isFallback = false

    // Ưu tiên gọi Backend FastAPI (/api/chat/ask hoặc /api/chat/open-ask) nếu đã kết nối và có JWT (chỉ cho câu hỏi văn bản)
    if (backendStatus === 'online' && tokenStore.get() && !attached) {
      try {
        const useOpen = me.role === 'learner' || me.role === 'teacher' || grade === 0
        const payload = {
          question: userMsg.text,
          session_id: backendSessionRef.current[session.id],
          ...(grade > 0 ? { target_grade: grade } : {}),
          subject: subject.name,
          textbook_series: toBackendSeries(me.bookSeries),
        }
        const reply = useOpen ? await api.chatOpenAsk(payload) : await api.chatAsk(payload)
        if (reply.session_id) backendSessionRef.current[session.id] = reply.session_id
        if (typeof reply.remaining_tokens_today === 'number') setQuotaLeft(reply.remaining_tokens_today)
        const replySources = (reply.sources ?? [])
          .map((s) => (typeof s === 'string' ? s : s.title || s.name || s.source || ''))
          .filter(Boolean)
        const replyText = reply.allowed
          ? reply.answer
          : `> **Lưu ý (${reply.blocked_reason ?? 'giới hạn nội dung'}):** ${reply.answer}`
        db.chats.update(session.id, (c) => ({
          messages: [...c.messages, { role: 'model', text: replyText, sources: replySources, isFallback: !reply.allowed }],
          updatedAt: Date.now(),
        }))
        setStreaming(null)
        abortRef.current = null
        taRef.current?.focus()
        return
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 429) {
            setError(`Hết hạn mức token hôm nay: ${err.message}`)
            setQuotaLeft(0)
            setStreaming(null)
            abortRef.current = null
            return
          }
          if (!isNetworkError(err) && err.status !== 401 && err.status !== 403) {
            setError(err.message)
            setStreaming(null)
            abortRef.current = null
            return
          }
        }
        // Nếu mất kết nối mạng hoặc 401 -> rơi xuống luồng Gemini / Fallback cục bộ bên dưới
      }
    }

    const chunks = await retrieve(userMsg.text, grade, subjectId)

    // Nếu chưa có API key -> dùng trực tiếp Fallback kiến thức theo khối
    if (!settings.get().apiKey) {
      const fb = buildFallbackReply({
        query: userMsg.text,
        grade,
        branch,
        subjectId,
        ragChunks: chunks,
        reason: 'chưa cấu hình Gemini API key',
      })
      db.chats.update(session.id, (c) => ({
        messages: [...c.messages, { role: 'model', text: fb.text, sources: fb.sources, isFallback: true }],
        updatedAt: Date.now(),
      }))
      setStreaming(null)
      abortRef.current = null
      taRef.current?.focus()
      return
    }

    try {
      const hasRag = chunks.length > 0
      sources = hasRag ? [...new Set(chunks.map((c) => c.docName))] : []
      const ragContext = chunks.map((c, i) => `[${i + 1}] (${c.docName})\n${c.text}`).join('\n\n')
      // Tầng 1 Fallback: khi chưa có tài liệu RAG khớp, tự động chèn khung kiến thức trọng tâm theo khối
      const levelContext = hasRag ? '' : levelGroundingContext(userMsg.text, grade, branch, subjectId)
      const contents: GContent[] = await Promise.all(
        session.messages.slice(-20).map(async (m) => ({ role: m.role, parts: await toParts(m) })),
      )
      answer = await streamChat({
        system: chatSystemPrompt({
          user: me,
          grade,
          branch,
          subjectId,
          context: ragContext || levelContext,
          isLevelFallbackContext: !hasRag && !!levelContext,
        }),
        contents,
        onText: (t) => {
          answer = t
          setStreaming(t)
        },
        signal: ctrl.signal,
      })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        // Tầng 2 Fallback: nếu Gemini lỗi mạng/quota/key sai -> tự động trả lời bằng Fallback kiến thức theo khối
        const fb = buildFallbackReply({
          query: userMsg.text,
          grade,
          branch,
          subjectId,
          ragChunks: chunks,
          reason: (e as Error).message,
        })
        answer = fb.text
        sources = fb.sources
        isFallback = true
      }
    } finally {
      if (answer) {
        db.chats.update(session.id, (c) => ({
          messages: [...c.messages, { role: 'model', text: answer, sources, isFallback }],
          updatedAt: Date.now(),
        }))
      }
      setStreaming(null)
      abortRef.current = null
      taRef.current?.focus()
    }
  }

  return (
    <div className="flex h-full">
      {/* Panel trái: chọn môn + lịch sử */}
      {showHistory && <div className="fixed inset-0 z-20 bg-[#0f2d6b]/30 backdrop-blur-xs md:hidden" onClick={() => setShowHistory(false)} />}
      <aside className={`${showHistory ? 'flex' : 'hidden'} fixed inset-y-0 left-0 z-30 w-72 flex-col border-r border-[#dcebff] bg-white/95 pt-16 backdrop-blur md:static md:flex md:pt-0`}>
        <div className="border-b border-[#edf4ff] p-3">
          <div
            className={`grid gap-1 rounded-2xl bg-[#eef6ff] p-1 ${allowedBranches.length === 2 ? 'grid-cols-2' : allowedBranches.length === 1 ? 'grid-cols-1' : 'grid-cols-3'}`}
            role="tablist"
            aria-label="Nhánh môn học"
          >
            {allowedBranches.map((b) => (
              <button
                key={b.id}
                role="tab"
                aria-selected={b.id === branch}
                onClick={() => pickBranch(b.id)}
                className={`flex items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-xs font-semibold transition ${
                  b.id === branch ? `bg-white shadow-xs ${BRANCH_STYLES[b.id].text}` : 'text-[#546e93] hover:text-[#0f2d6b]'
                }`}
              >
                <BranchIcon branch={b.id} size={13} />
                <span className="truncate">{b.short}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 mb-1.5 px-1 text-[11px] font-bold tracking-wide text-[#6d87ad] uppercase">Môn học · {gradeLabel(grade)}</p>
          <div className="flex flex-wrap gap-1.5">
            {subjects.map((s) => (
              <button
                key={s.id}
                onClick={() => pickSubject(s.id)}
                className={`chip py-1 ring-1 transition ${
                  s.id === subjectId
                    ? 'bg-gradient-to-r from-[#1890ff] to-[#1d4ed8] text-white ring-transparent shadow-xs'
                    : 'bg-white text-[#3b557c] ring-[#d6e9ff] hover:border-brand-300 hover:bg-brand-50'
                }`}
              >
                {s.name}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between px-4 pt-3 pb-1">
          <p className="text-[11px] font-bold tracking-wide text-[#6d87ad] uppercase">Lịch sử</p>
          <button className="btn-ghost px-2 py-1 text-xs" onClick={() => nav(`/chat?branch=${branch}&subject=${subjectId}`)}>
            <Plus size={14} /> Mới
          </button>
        </div>
        <ul className="flex-1 overflow-y-auto px-2 pb-3">
          {history.length === 0 && <li className="px-2 py-4 text-center text-xs text-[#6d87ad]">Chưa có cuộc trò chuyện</li>}
          {history.map((c) => (
            <li key={c.id} className="group relative">
              <Link
                to={`/chat/${c.id}`}
                onClick={() => setShowHistory(false)}
                className={`block rounded-xl px-2.5 py-2 pr-8 text-sm transition ${
                  c.id === current?.id ? 'bg-brand-50 font-semibold text-[#0f2d6b]' : 'text-[#3b557c] hover:bg-[#f5faff]'
                }`}
              >
                <span className="block truncate">{c.title}</span>
                <span className="text-[11px] text-[#6d87ad]">
                  {getSubject(c.subjectId)?.name} · {gradeLabel(c.grade)}
                </span>
              </Link>
              <button
                aria-label="Xoá cuộc trò chuyện"
                onClick={() => {
                  db.chats.remove(c.id)
                  toast.info('Đã xóa cuộc trò chuyện')
                  if (c.id === current?.id) nav(`/chat?branch=${branch}`)
                }}
                className="absolute top-2 right-1.5 rounded-lg p-1 text-[#6d87ad] opacity-100 transition hover:bg-rose-50 hover:text-rose-600 md:opacity-0 md:group-hover:opacity-100"
              >
                <Trash2 size={14} />
              </button>
            </li>
          ))}
        </ul>
      </aside>

      {/* Khung chat */}
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-3 border-b border-[#dcebff] bg-white/90 px-4 py-2.5 backdrop-blur">
          <button className="btn-ghost p-2 md:hidden" onClick={() => setShowHistory((v) => !v)} aria-label="Môn học & lịch sử">
            <History size={18} />
          </button>
          <BranchIcon branch={branch} size={18} box />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate font-bold text-[#0f2d6b]">{subject?.name ?? 'Chọn môn học'} · {gradeLabel(grade)}</p>
            <p className="truncate text-xs text-[#4b6488]">
              {LEVEL_LABELS[levelIdOf(grade)]} · {me.learningGoal || me.bookSeries}
              {current && grade !== me.grade ? ' · (cuộc trò chuyện cũ)' : ''}
            </p>
          </div>
          {current && grade !== me.grade && (
            <button onClick={() => nav(`/chat?branch=${branch}`)} className="btn-outline px-2.5 py-1 text-xs">
              + Hỏi {gradeLabel(me.grade)}
            </button>
          )}
          {quotaLeft !== null && (
            <span
              className={`chip py-1 tabular-nums ${quotaLeft > 0 ? 'border border-[#9ae6b4] bg-[#e6faee] text-[#065f46]' : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'}`}
              title="Hạn mức token hỏi đáp AI còn lại trong ngày từ Backend"
            >
              <Zap size={12} /> Còn {quotaLeft.toLocaleString('vi-VN')} token
            </span>
          )}
          <Link
            to="/library"
            className={`chip hidden py-1 sm:inline-flex ${activeRagCount > 0 ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-[#eef6ff] text-[#3b557c] hover:bg-brand-100'}`}
            title="Quản lý file SGK dùng cho RAG"
          >
            <BookMarked size={12} /> {activeRagCount > 0 ? `${activeRagCount} tài liệu RAG` : 'Thư viện SGK'}
          </Link>
        </div>

        {/* Thanh chọn nhanh môn học dạng pill cuộn ngang cho di động */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto border-b border-[#edf4ff] bg-white/70 px-3 py-2 md:hidden">
          {subjects.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => pickSubject(s.id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                s.id === subjectId
                  ? 'bg-gradient-to-r from-[#1890ff] to-[#1d4ed8] text-white shadow-xs'
                  : 'border border-[#d6e9ff] bg-white text-[#3b557c]'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl px-4 py-6">
            {messages.length === 0 && streaming === null && (
              <div className="py-8 text-center">
                <div className="mx-auto inline-flex">
                  <BranchIcon branch={branch} size={28} box />
                </div>
                <h2 className="mt-4 text-xl font-extrabold text-[#0f2d6b]">Hỏi Tự Học Thông Minh về {subject?.name} ({gradeLabel(grade)})</h2>
                <p className="mt-1 text-sm text-[#4b6488]">
                  {backendStatus === 'online' || cfg.apiKey
                    ? 'Giải bài tập từng bước, gửi ảnh đề bài, hỗ trợ đầy đủ công thức Toán – Lý – Hóa.'
                    : 'Chế độ cục bộ: hệ thống tự động dùng kho kiến thức theo khối và Thư viện SGK đã nạp.'}
                </p>
                <div className="mt-6 grid gap-2.5 text-left sm:grid-cols-2">
                  {suggestions.map((s) => (
                    <button key={s} onClick={() => send(s)} className="card p-3.5 text-sm text-[#183466] transition hover:-translate-y-0.5 hover:border-brand-300 hover:bg-[#f7fbff]">
                      <Markdown className="prose-sm prose-p:my-0">{s}</Markdown>
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="space-y-6">
              {messages.map((m, i) => (
                <Bubble key={i} m={m} />
              ))}
              {streaming !== null && <Bubble m={{ role: 'model', text: streaming || '…' }} pending={!streaming} />}
              {error && (
                <div role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-700">
                  {error}{' '}
                  {error.includes('API key') && (
                    <Link to="/settings" className="font-semibold underline">Mở Cài đặt</Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-[#dcebff] bg-white/90 p-3 backdrop-blur">
          <div className="mx-auto max-w-3xl">
            {image && (
              <div className="mb-2 inline-flex items-center gap-2 rounded-2xl border border-[#dcebff] bg-[#f8fbff] p-1.5 pr-2">
                <img src={image} alt="Ảnh đính kèm" className="h-14 w-14 rounded-xl object-cover" />
                <span className="text-xs text-[#3b557c]">Ảnh bài tập đã đính kèm</span>
                <button type="button" onClick={() => setImage(null)} className="btn-ghost p-1" aria-label="Bỏ ảnh">
                  <X size={14} />
                </button>
              </div>
            )}
            <form
              className="flex items-end gap-2 rounded-3xl border border-[#cfe3fb] bg-[#f8fbff] p-2 shadow-sm focus-within:border-brand-500 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-100"
              onSubmit={(e) => {
                e.preventDefault()
                send(input)
              }}
            >
              <button type="button" onClick={() => onSnapCamera('camera')} className="btn-ghost p-2 text-slate-500" title="Chụp ảnh đề bài bằng Camera" aria-label="Chụp ảnh đề bài">
                <Camera size={18} />
              </button>
              <button
                type="button"
                onClick={() => (isNative() ? onSnapCamera('photos') : imgInputRef.current?.click())}
                className="btn-ghost p-2 text-slate-500"
                title="Chọn ảnh từ thư viện"
                aria-label="Đính kèm ảnh bài tập"
              >
                <ImagePlus size={18} />
              </button>
              <input ref={imgInputRef} type="file" hidden accept="image/*" onChange={(e) => onPickImage(e.target.files?.[0])} />
              <textarea
                ref={taRef}
                rows={1}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value)
                  e.target.style.height = 'auto'
                  e.target.style.height = Math.min(e.target.scrollHeight, 200) + 'px'
                }}
                onPaste={(e) => {
                  const file = Array.from(e.clipboardData.files).find((f) => f.type.startsWith('image/'))
                  if (file) onPickImage(file)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    send(input)
                  }
                }}
                placeholder={`Hỏi về ${subject?.name ?? 'bài học'} (${gradeLabel(grade)})… hoặc dán ảnh đề bài`}
                aria-label="Câu hỏi"
                className="max-h-[200px] min-h-[40px] flex-1 resize-none bg-transparent px-1 py-2 text-sm outline-none"
              />
              {streaming !== null ? (
                <button type="button" onClick={() => abortRef.current?.abort()} className="btn bg-slate-900 p-2.5 text-white" aria-label="Dừng">
                  <Square size={16} />
                </button>
              ) : (
                <button disabled={!input.trim() && !image} className="btn-primary p-2.5" aria-label="Gửi">
                  <ArrowUp size={16} />
                </button>
              )}
            </form>
            <p className="mt-1.5 text-center text-xs text-slate-400">Hỗ trợ công thức LaTeX, RAG SGK và tự động Fallback kiến thức theo khối khi không có kết nối AI.</p>
          </div>
        </div>
      </section>
    </div>
  )
}

function ChatImage({ src }: { src: string }) {
  const [url, setUrl] = useState<string | null>(src.startsWith('idb:') ? null : src)
  useEffect(() => {
    if (!src.startsWith('idb:')) {
      setUrl(src)
      return
    }
    let alive = true
    resolveImageDataUrl(src).then((res) => {
      if (alive && res) setUrl(res)
    })
    return () => {
      alive = false
    }
  }, [src])
  if (!url) return null
  return <img src={url} alt="Đề bài đính kèm" className="mb-2 max-h-64 rounded-xl bg-white/10 object-contain" />
}

function Bubble({ m, pending }: { m: ChatMessage; pending?: boolean }) {
  const [copied, setCopied] = useState(false)
  if (m.role === 'user')
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-3xl rounded-br-md bg-gradient-to-r from-[#1890ff] to-[#1d4ed8] px-4 py-2.5 text-sm whitespace-pre-wrap text-white shadow-[0_6px_16px_rgba(29,78,216,0.22)]">
          {m.image && <ChatImage src={m.image} />}
          {m.text}
        </div>
      </div>
    )
  return (
    <div className="group flex gap-3">
      <span className={`grid size-8 shrink-0 place-items-center rounded-full text-white shadow-xs ${m.isFallback ? 'bg-amber-500' : 'bg-gradient-to-br from-[#1890ff] to-[#1d4ed8]'}`}>
        {m.isFallback ? <Zap size={15} /> : <Sparkles size={15} />}
      </span>
      <div className="min-w-0 flex-1 rounded-3xl rounded-tl-md border border-[#e0eeff] bg-white px-4 py-3 text-[15px] shadow-[0_4px_16px_rgba(29,78,216,0.05)]">
        {pending ? (
          <div className="flex items-center gap-2 py-1 text-sm font-medium text-[#4b6488]">
            <span>AI đang suy nghĩ</span>
            <span className="inline-flex gap-1">
              <span className="size-1.5 animate-bounce rounded-full bg-brand-500 [animation-delay:-0.2s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-brand-500 [animation-delay:-0.1s]" />
              <span className="size-1.5 animate-bounce rounded-full bg-brand-500" />
            </span>
          </div>
        ) : (
          <Markdown>{m.text}</Markdown>
        )}
        {!pending && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {m.isFallback && (
              <Link to="/settings" className="chip bg-amber-50 text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100">
                <Zap size={12} /> Fallback kiến thức theo khối · Cấu hình AI
              </Link>
            )}
            {m.sources?.map((s) => (
              <span key={s} className="chip bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                <BookMarked size={12} /> {s}
              </span>
            ))}
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard?.writeText(m.text)
                  setCopied(true)
                  toast.success('Đã sao chép lời giải')
                  setTimeout(() => setCopied(false), 1500)
                } catch {
                  toast.error('Không thể sao chép tự động')
                }
              }}
              className="btn-ghost px-2 py-1 text-xs text-slate-400 opacity-100 transition md:opacity-0 md:group-hover:opacity-100"
              title="Sao chép lời giải"
            >
              {copied ? <><Check size={12} /> Đã chép</> : <><Copy size={12} /> Sao chép</>}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
