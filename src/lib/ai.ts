import type { BranchId } from './curriculum'
import { LEVEL_LABELS, getBranch, getSubject, gradeLabel, levelIdOf } from './curriculum'
import { generateJSON, generateText, type GPart } from './gemini'
import { ROLE_LABELS, type Question, type RoadmapStep, type User } from './types'
import { uid } from './db'

export function chatSystemPrompt(opts: { user: User; grade: number; branch: BranchId; subjectId: string; context: string; isLevelFallbackContext?: boolean }) {
  const subj = getSubject(opts.subjectId)
  const branch = getBranch(opts.branch)
  const isLang = opts.branch === 'ngoai-ngu'
  const isFree = opts.grade === 0 || opts.user.role === 'learner'
  const levelText = LEVEL_LABELS[levelIdOf(opts.grade)]
  return `Bạn là "Tự Học Thông Minh" – trợ lý học tập thân thiện, chuyên hỏi đáp kiến thức sách giáo khoa Việt Nam (Chương trình GDPT 2018).
Ngữ cảnh: nhánh ${branch.name}, môn ${subj?.name ?? ''}, ${gradeLabel(opts.grade)} (${levelText}), bộ sách "${opts.user.bookSeries}".
Người hỏi: ${ROLE_LABELS[opts.user.role]} tên ${opts.user.name}${opts.user.learningGoal ? ` (Mục tiêu tự học: ${opts.user.learningGoal})` : ''}.

Nguyên tắc:
${
  isFree
    ? `- Người học tự do / liên cấp: trình bày trực diện, có hệ thống từ kiến thức nền tảng đến nâng cao, liên hệ kiến thức các lớp liên quan khi cần và bám sát mục tiêu tự học.`
    : `- Trả lời đúng phạm vi kiến thức SGK lớp ${opts.grade}, dùng ngôn ngữ phù hợp lứa tuổi${opts.grade <= 5 ? ' (học sinh tiểu học: câu ngắn, dễ hiểu, ví dụ gần gũi)' : ''}.`
}
- Với bài tập: giải từng bước rõ ràng, giải thích "vì sao", cuối cùng nêu đáp số.
- Định dạng công thức: BẮT BUỘC dùng Markdown và LaTeX chuẩn trong $...$ (công thức cùng dòng) hoặc $$...$$ (công thức đứng riêng 1 dòng). Không dùng \\(...\\) hay \\[...\\]. Với công thức hoá học dùng $\\mathrm{H_2SO_4}$ hoặc $\\mathrm{Fe} + \\mathrm{O_2} \\to \\mathrm{Fe_3O_4}$.
${isLang ? `- Môn ngoại ngữ: giải thích ngữ pháp/từ vựng bằng tiếng Việt, ví dụ bằng ${subj?.name.replace('Tiếng ', '')}; với tiếng Trung kèm pinyin; đưa thêm câu luyện tập ngắn.` : ''}
- Nếu câu hỏi ngoài chương trình hoặc không chắc chắn, nói rõ điều đó. Không bịa số trang/bài học.
- Từ chối lịch sự các nội dung không phù hợp với môi trường giáo dục.
${
  opts.context
    ? `\n${opts.isLevelFallbackContext ? 'KHUNG KIẾN THỨC FALLBACK THEO KHỐI (tham chiếu để bám đúng chương trình khối học):' : 'TRÍCH ĐOẠN SGK TỪ THƯ VIỆN RAG (ưu tiên dùng và trích dẫn tên tài liệu):'}\n${opts.context}`
    : ''
}`
}

const QUESTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          type: { type: 'STRING', enum: ['mcq', 'essay'] },
          content: { type: 'STRING' },
          options: { type: 'ARRAY', items: { type: 'STRING' } },
          answer: { type: 'INTEGER' },
          explanation: { type: 'STRING' },
          sampleAnswer: { type: 'STRING' },
        },
        required: ['type', 'content'],
      },
    },
  },
  required: ['title', 'questions'],
}

function normalizeQuestions(raw: Partial<Question>[]): Question[] {
  const mcqCount = raw.filter((q) => q.type !== 'essay').length
  const essayCount = raw.length - mcqCount
  const mcqTotal = essayCount ? (mcqCount ? 6 : 0) : 10
  const essayTotal = 10 - mcqTotal
  return raw.map((q) => {
    const isEssay = q.type === 'essay'
    const opts4 = isEssay ? undefined : Array.from({ length: 4 }, (_, idx) => (q.options?.[idx] ?? `Phương án ${'ABCD'[idx]}`).trim())
    return {
      id: uid(),
      type: isEssay ? 'essay' : 'mcq',
      content: q.content ?? '',
      options: opts4,
      answer: isEssay ? undefined : Math.min(Math.max(q.answer ?? 0, 0), 3),
      explanation: q.explanation,
      sampleAnswer: q.sampleAnswer,
      points: round2(isEssay ? essayTotal / Math.max(essayCount, 1) : mcqTotal / Math.max(mcqCount, 1)),
    }
  })
}

export async function aiGenerateExam(opts: {
  grade: number
  subjectId: string
  topic: string
  mcq: number
  essay: number
  difficulty: string
  bookSeries: string
}): Promise<{ title: string; questions: Question[] }> {
  const subj = getSubject(opts.subjectId)
  const scope = opts.grade === 0 ? 'liên cấp / tổng hợp phổ thông K–12' : `lớp ${opts.grade} (bộ sách "${opts.bookSeries}", chương trình GDPT 2018)`
  const prompt = `Tạo một đề kiểm tra môn ${subj?.name} ${scope}.
Chủ đề/phạm vi: ${opts.topic || 'tổng hợp kiến thức trọng tâm'}.
Mức độ: ${opts.difficulty}.
Gồm ${opts.mcq} câu trắc nghiệm (mỗi câu đúng 4 phương án, "answer" là chỉ số 0-3 của đáp án đúng, có "explanation" giải thích ngắn) và ${opts.essay} câu tự luận (có "sampleAnswer" là đáp án/hướng dẫn chấm chi tiết).
Không ghi "A.", "B." ở đầu phương án. Công thức toán viết bằng LaTeX trong $...$ (nhớ escape dấu \\\\ trong JSON). Đặt "title" ngắn gọn cho đề.`
  const res = await generateJSON<{ title: string; questions: Partial<Question>[] }>(prompt, QUESTION_SCHEMA)
  return { title: res.title, questions: normalizeQuestions(res.questions) }
}

/** Bóc tách đề có sẵn (dán văn bản hoặc trích xuất từ file PDF/TXT) thành danh sách câu hỏi + đáp án + lời giải từng bước. */
export async function aiParseExam(opts: { rawText: string; grade: number; subjectId: string }): Promise<{ title: string; questions: Question[] }> {
  const subj = getSubject(opts.subjectId)
  const prompt = `Bạn là giáo viên môn ${subj?.name} (${gradeLabel(opts.grade)}). Hãy bóc tách nội dung đề kiểm tra/bài tập dưới đây thành cấu trúc câu hỏi để đưa vào hệ thống làm bài trực tuyến:
- Câu có phương án A/B/C/D -> type = "mcq", mảng "options" gồm đúng 4 phương án (bỏ chữ A., B., C., D. ở đầu), xác định "answer" (chỉ số 0-3) và viết "explanation" giải thích từng bước.
- Câu tự luận / không có phương án -> type = "essay", viết "sampleAnswer" hướng dẫn giải chi tiết từng bước.
- Công thức toán/hoá viết bằng LaTeX chuẩn trong $...$ (escape đúng JSON).
- Đặt "title" ngắn gọn phù hợp với nội dung đề.

NỘI DUNG ĐỀ CẦN BÓC TÁCH:
"""
${opts.rawText.slice(0, 15000)}
"""`
  const res = await generateJSON<{ title: string; questions: Partial<Question>[] }>(prompt, QUESTION_SCHEMA)
  return { title: res.title || `Đề bóc tách – ${subj?.name ?? ''}`, questions: normalizeQuestions(res.questions) }
}

/** Bóc tách đề trực tiếp từ ảnh chụp giấy kiểm tra / trang sách bằng Gemini Vision. */
export async function aiParseExamImage(opts: { imageDataUrl: string; grade: number; subjectId: string }): Promise<{ title: string; questions: Question[] }> {
  const subj = getSubject(opts.subjectId)
  const [head, data] = opts.imageDataUrl.split(',')
  const mimeType = head?.match(/data:([^;]+)/)?.[1] ?? 'image/jpeg'
  if (!data) throw new Error('Ảnh không hợp lệ')
  const parts: GPart[] = [
    { inlineData: { mimeType, data } },
    {
      text: `Bạn là giáo viên môn ${subj?.name} (${gradeLabel(opts.grade)}). Hãy đọc toàn bộ câu hỏi trong ảnh đề thi / bài tập này và bóc tách thành cấu trúc bài thi:
- Câu có phương án A/B/C/D -> type = "mcq", mảng "options" đúng 4 phương án (bỏ chữ A., B., C., D. ở đầu), xác định "answer" (0-3) và viết "explanation" giải thích từng bước.
- Câu tự luận -> type = "essay", viết "sampleAnswer" hướng dẫn giải chi tiết từng bước.
- Công thức toán/hoá viết bằng LaTeX chuẩn trong $...$ (escape đúng JSON). Đặt "title" ngắn gọn cho đề.`,
    },
  ]
  const res = await generateJSON<{ title: string; questions: Partial<Question>[] }>(parts, QUESTION_SCHEMA)
  return { title: res.title || `Đề chụp ảnh – ${subj?.name ?? ''}`, questions: normalizeQuestions(res.questions) }
}

export const round2 = (n: number) => Math.round(n * 100) / 100

export async function aiGradeEssay(opts: { question: Question; answer: string; grade: number; subjectId: string }) {
  const subj = getSubject(opts.subjectId)
  const prompt = `Bạn là giáo viên môn ${subj?.name} (${gradeLabel(opts.grade)}). Chấm câu tự luận sau theo thang ${opts.question.points} điểm (có thể cho điểm lẻ 0.25).
Câu hỏi: ${opts.question.content}
${opts.question.sampleAnswer ? `Đáp án / hướng dẫn chấm: ${opts.question.sampleAnswer}` : ''}
Bài làm của người học: """${opts.answer || '(bỏ trống)'}"""
Trả về "score" (số) và "feedback": nhận xét ngắn gọn bằng tiếng Việt – điểm đúng, điểm thiếu, gợi ý lời giải đúng (công thức đặt trong $...$).`
  const r = await generateJSON<{ score: number; feedback: string }>(prompt, {
    type: 'OBJECT',
    properties: { score: { type: 'NUMBER' }, feedback: { type: 'STRING' } },
    required: ['score', 'feedback'],
  })
  const safeScore = Number.isFinite(r.score) ? r.score : 0
  return { score: Math.min(Math.max(round2(safeScore), 0), opts.question.points), feedback: r.feedback }
}

/** AI giải thích chi tiết từng bước cho một câu hỏi trong đề (hỗ trợ giải đề). */
export async function aiExplainQuestion(opts: { question: Question; studentAnswer?: number | string; grade: number; subjectId: string }) {
  const subj = getSubject(opts.subjectId)
  const optsBlock = opts.question.options?.map((o, j) => `${'ABCD'[j]}. ${o}`).join('\n') ?? ''
  const ansText =
    opts.question.type === 'mcq'
      ? `Đáp án đúng: ${'ABCD'[opts.question.answer ?? 0]}. Người học chọn: ${opts.studentAnswer !== undefined ? 'ABCD'[Number(opts.studentAnswer)] : '(chưa chọn)'}.`
      : `Bài làm người học: ${opts.studentAnswer ? String(opts.studentAnswer) : '(bỏ trống)'}.`
  const prompt = `Bạn là giáo viên môn ${subj?.name} (${gradeLabel(opts.grade)}). Hãy giải thích chi tiết từng bước câu hỏi sau để người học hiểu rõ bản chất và tránh sai sót. Dùng Markdown và LaTeX chuẩn trong $...$ hoặc $$...$$ cho mọi công thức.

Câu hỏi: ${opts.question.content}
${optsBlock}
${ansText}`
  return generateText(prompt)
}

/** AI tạo lộ trình tự học từng tuần theo mục tiêu. */
export async function aiGenerateRoadmap(opts: {
  goal: string
  subjectId: string
  grade: number
  weeks: number
  currentLevel: string
}): Promise<{ title: string; steps: RoadmapStep[] }> {
  const subj = getSubject(opts.subjectId)
  const prompt = `Lập lộ trình tự học môn ${subj?.name} (${gradeLabel(opts.grade)}) kéo dài ${opts.weeks} tuần.
Mục tiêu: ${opts.goal}.
Trình độ hiện tại: ${opts.currentLevel}.
Chia thành đúng ${opts.weeks} chặng (mỗi chặng 1 tuần), mỗi chặng có:
- "week": số tuần (1..${opts.weeks})
- "title": tiêu đề ngắn gọn trọng tâm tuần đó
- "topics": mảng 2-4 chủ đề kiến thức cụ thể cần nắm
- "practiceHint": gợi ý 1 bài tập / dạng đề cần luyện trong tuần.`
  const res = await generateJSON<{ title: string; steps: Omit<RoadmapStep, 'id' | 'done'>[] }>(prompt, {
    type: 'OBJECT',
    properties: {
      title: { type: 'STRING' },
      steps: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            week: { type: 'INTEGER' },
            title: { type: 'STRING' },
            topics: { type: 'ARRAY', items: { type: 'STRING' } },
            practiceHint: { type: 'STRING' },
          },
          required: ['week', 'title', 'topics', 'practiceHint'],
        },
      },
    },
    required: ['title', 'steps'],
  })
  return {
    title: res.title,
    steps: res.steps.map((s, i) => ({
      id: uid(),
      week: s.week || i + 1,
      title: s.title,
      topics: s.topics ?? [],
      practiceHint: s.practiceHint ?? '',
      done: false,
    })),
  }
}
