import { settings } from './db'
import { repairJsonLatexDeep } from './math'

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models'

export class GeminiError extends Error {}

export type GPart = { text: string } | { inlineData: { mimeType: string; data: string } }

export interface GContent {
  role: 'user' | 'model'
  parts: GPart[]
}

function cfg() {
  const s = settings.get()
  if (!s.apiKey) throw new GeminiError('Chưa có Gemini API key. Vào mục "Cài đặt" để nhập key (lấy miễn phí tại aistudio.google.com).')
  return s
}

async function errorFrom(res: Response) {
  let msg = `${res.status} ${res.statusText}`
  try {
    const j = await res.json()
    msg = j.error?.message ?? msg
  } catch {
    /* ignore */
  }
  return new GeminiError('Lỗi Gemini: ' + msg)
}

/** Gọi Gemini dạng streaming (SSE). onText nhận toàn bộ văn bản tích luỹ. */
export async function streamChat(opts: {
  system: string
  contents: GContent[]
  onText: (full: string) => void
  signal?: AbortSignal
}) {
  const { apiKey, model } = cfg()
  const res = await fetch(`${BASE}/${model}:streamGenerateContent?alt=sse`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    signal: opts.signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: opts.system }] },
      contents: opts.contents,
      generationConfig: { temperature: 0.5 },
    }),
  })
  if (!res.ok || !res.body) throw await errorFrom(res)
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  let full = ''
  const processLine = (line: string) => {
    if (!line.startsWith('data:')) return
    try {
      const j = JSON.parse(line.slice(5))
      const t = (j.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
      if (t) {
        full += t
        opts.onText(full)
      }
    } catch {
      /* dòng chưa hoàn chỉnh */
    }
  }
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    const lines = buf.split('\n')
    buf = lines.pop() ?? ''
    for (const line of lines) processLine(line)
  }
  if (buf.trim()) processLine(buf)
  return full
}

/** Gọi Gemini trả về văn bản thông thường (Markdown). */
export async function generateText(prompt: string, system?: string): Promise<string> {
  const { apiKey, model } = cfg()
  const res = await fetch(`${BASE}/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.5 },
    }),
  })
  if (!res.ok) throw await errorFrom(res)
  const j = await res.json()
  return (j.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
}

/** Gọi Gemini và yêu cầu trả về JSON theo schema (hỗ trợ cả text và ảnh inlineData). */
export async function generateJSON<T>(prompt: string | GPart[], schema: object, system?: string): Promise<T> {
  const { apiKey, model } = cfg()
  const parts: GPart[] = typeof prompt === 'string' ? [{ text: prompt }] : prompt
  const res = await fetch(`${BASE}/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents: [{ role: 'user', parts }],
      generationConfig: { temperature: 0.7, responseMimeType: 'application/json', responseSchema: schema },
    }),
  })
  if (!res.ok) throw await errorFrom(res)
  const j = await res.json()
  const text = (j.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('')
  try {
    return repairJsonLatexDeep(JSON.parse(text) as T)
  } catch {
    throw new GeminiError('AI trả về dữ liệu không hợp lệ, vui lòng thử lại.')
  }
}
