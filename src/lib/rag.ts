/**
 * RAG (Retrieval-Augmented Generation) cục bộ.
 * - Người dùng tải file SGK (PDF / TXT / MD) hoặc dán nội dung ở trang "Thư viện SGK".
 * - Tài liệu được tách thành các đoạn (chunk) và lưu trong IndexedDB.
 * - Khi hỏi chatbot, hệ thống tìm các đoạn liên quan (BM25 theo từ khoá) và chèn vào prompt.
 *
 * Để nâng cấp: thay `retrieve()` bằng vector search (Gemini embeddings + pgvector/Supabase…)
 * mà không cần sửa giao diện.
 */
import { get, set, del } from 'idb-keyval'
import { useSyncExternalStore } from 'react'

export interface RagDoc {
  id: string
  name: string
  grade: number // 0 = mọi lớp
  subjectId: string // '' = mọi môn
  chunkCount: number
  size: number
  createdAt: number
}

export interface RetrievedChunk {
  docName: string
  text: string
  score: number
}

const DOCS_KEY = 'rag:docs'
let docs: RagDoc[] = []
let loaded = false
let loadPromise: Promise<void> | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

async function ensureLoaded() {
  if (loaded) return
  if (!loadPromise) {
    loadPromise = (async () => {
      docs = (await get<RagDoc[]>(DOCS_KEY)) ?? []
      loaded = true
      emit()
    })()
  }
  await loadPromise
}
ensureLoaded()

export function useRagDocs() {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    () => docs,
  )
}

export function matchingDocs(allDocs: RagDoc[], grade: number, subjectId: string) {
  return allDocs.filter((d) => (d.grade === 0 || d.grade === grade) && (!d.subjectId || d.subjectId === subjectId))
}

// ---------- Trích xuất văn bản ----------
async function extractText(file: File, onProgress?: (msg: string) => void): Promise<string> {
  if (file.name.toLowerCase().endsWith('.pdf')) {
    const pdfjs = await import('pdfjs-dist')
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString()
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise
    const pages: string[] = []
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(`Đang đọc trang ${i}/${pdf.numPages}…`)
      const page = await pdf.getPage(i)
      const tc = await page.getTextContent()
      pages.push(`[Trang ${i}] ` + tc.items.map((it) => ('str' in it ? it.str : '')).join(' '))
    }
    return pages.join('\n\n')
  }
  return file.text()
}

function chunkText(text: string, size = 1200, overlap = 200): string[] {
  const clean = text.replace(/\s+\n/g, '\n').replace(/[ \t]+/g, ' ').trim()
  const chunks: string[] = []
  for (let i = 0; i < clean.length; i += size - overlap) {
    const c = clean.slice(i, i + size).trim()
    if (c.length > 30) chunks.push(c)
  }
  return chunks
}

async function saveChunks(name: string, text: string, size: number, meta: { grade: number; subjectId: string }) {
  await ensureLoaded()
  const chunks = chunkText(text)
  if (!chunks.length) throw new Error('Không trích xuất được nội dung (cần ít nhất 30 ký tự; file PDF dạng ảnh scan chưa được hỗ trợ).')
  const doc: RagDoc = {
    id: Math.random().toString(36).slice(2, 10),
    name,
    grade: meta.grade,
    subjectId: meta.subjectId,
    chunkCount: chunks.length,
    size,
    createdAt: Date.now(),
  }
  await set('rag:chunks:' + doc.id, chunks)
  docs = [...docs, doc]
  await set(DOCS_KEY, docs)
  emit()
  return doc
}

export async function addDocument(file: File, meta: { grade: number; subjectId: string }, onProgress?: (msg: string) => void) {
  const text = await extractText(file, onProgress)
  return saveChunks(file.name, text, file.size, meta)
}

export async function addTextDocument(name: string, text: string, meta: { grade: number; subjectId: string }) {
  return saveChunks(name.trim() || 'Tài liệu SGK.txt', text, new Blob([text]).size, meta)
}

export async function removeDocument(id: string) {
  await ensureLoaded()
  await del('rag:chunks:' + id)
  docs = docs.filter((d) => d.id !== id)
  await set(DOCS_KEY, docs)
  emit()
}

// ---------- Tìm kiếm (BM25 đơn giản) ----------
const STOP = new Set('là của và có các cho với một những được trong không này thì để khi đã sẽ như ra vào em hãy bạn gì nào ở the a an of to is are in what how'.split(' '))
const strip = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
function tokenize(s: string) {
  const norm = strip(s.toLowerCase())
  const tokens: string[] = []
  // Hỗ trợ cả từ Latin/số và ký tự Hán/CJK (tiếng Trung…)
  const matches = norm.match(/[a-z0-9]{2,}|[\u4e00-\u9fff]/g) ?? []
  for (const t of matches) {
    if (!STOP.has(t)) tokens.push(t)
  }
  return tokens
}

export async function retrieve(query: string, grade: number, subjectId: string, k = 4): Promise<RetrievedChunk[]> {
  await ensureLoaded()
  const relevant = matchingDocs(docs, grade, subjectId)
  if (!relevant.length) return []
  const q = tokenize(query)
  if (!q.length) return []
  const all: { docName: string; text: string; toks: string[] }[] = []
  for (const d of relevant) {
    const chunks = (await get<string[]>('rag:chunks:' + d.id)) ?? []
    for (const c of chunks) all.push({ docName: d.name, text: c, toks: tokenize(c) })
  }
  const N = all.length
  const avg = all.reduce((s, c) => s + c.toks.length, 0) / Math.max(N, 1)
  if (avg <= 0) return []
  const df = new Map<string, number>()
  for (const t of new Set(q)) df.set(t, all.filter((c) => c.toks.includes(t)).length)
  const k1 = 1.4
  const b = 0.75
  const scored = all.map((c) => {
    let score = 0
    for (const t of q) {
      const f = c.toks.filter((x) => x === t).length
      if (!f) continue
      const n = df.get(t) ?? 0
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5))
      score += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * c.toks.length) / avg)))
    }
    return { docName: c.docName, text: c.text, score }
  })
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
}
