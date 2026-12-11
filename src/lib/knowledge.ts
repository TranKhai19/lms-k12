/**
 * Hệ thống Fallback kiến thức theo khối (Tiểu học, THCS, THPT, Tự do / Liên cấp).
 *
 * Hai vai trò:
 * 1. Grounding fallback khi gọi Gemini nhưng chưa nạp file SGK (RAG): tự động cung cấp khung kiến thức trọng tâm theo khối & môn.
 * 2. Offline / Error fallback: khi chưa có Gemini API key hoặc API gặp lỗi/hết quota, chatbot vẫn trả lời được kiến thức chuẩn theo khối + trích đoạn RAG đã nạp.
 *
 * Admin có thể thêm/xoá các mục kiến thức fallback tuỳ chỉnh trong Trang Admin (`db.knowledge`).
 */
import { LEVEL_LABELS, getSubject, levelIdOf, type BranchId, type LevelId } from './curriculum'
import { db } from './db'
import type { RetrievedChunk } from './rag'
import type { KnowledgeEntry } from './types'

export const BUILTIN_KNOWLEDGE: KnowledgeEntry[] = [
  // ==================== TIỂU HỌC (Lớp 1–5) ====================
  {
    id: 'kb-th-toan-hinh',
    level: 'tieu-hoc',
    branch: 'tu-nhien',
    subjectId: 'toan',
    title: 'Công thức Chu vi & Diện tích các hình cơ bản (Tiểu học)',
    keywords: ['chu vi', 'diện tích', 'hình vuông', 'hình chữ nhật', 'tam giác', 'hình tròn', 'hình thang'],
    isBuiltin: true,
    content: `### Công thức hình học Tiểu học
- **Hình chữ nhật** (dài $a$, rộng $b$):
  $$P = (a + b) \\times 2, \\qquad S = a \\times b$$
- **Hình vuông** (cạnh $a$):
  $$P = a \\times 4, \\qquad S = a \\times a$$
- **Hình tam giác** (đáy $a$, chiều cao $h$):
  $$S = \\frac{a \\times h}{2}$$
- **Hình thang** (đáy lớn $a$, đáy nhỏ $b$, chiều cao $h$):
  $$S = \\frac{(a + b) \\times h}{2}$$
- **Hình tròn** (bán kính $r$):
  $$C = r \\times 2 \\times 3{,}14, \\qquad S = r \\times r \\times 3{,}14$$`,
  },
  {
    id: 'kb-th-toan-tonghieu',
    level: 'tieu-hoc',
    branch: 'tu-nhien',
    subjectId: 'toan',
    title: 'Toán có lời văn: Tổng – Hiệu, Tỉ số, Chuyển động đều (Tiểu học)',
    keywords: ['tổng hiệu', 'tổng', 'hiệu', 'vận tốc', 'quãng đường', 'thời gian', 'phân số', 'trung bình cộng'],
    isBuiltin: true,
    content: `### Các dạng toán trọng tâm Tiểu học
1. **Tìm hai số khi biết Tổng và Hiệu**:
   $$\\text{Số lớn} = \\frac{\\text{Tổng} + \\text{Hiệu}}{2}, \\qquad \\text{Số bé} = \\frac{\\text{Tổng} - \\text{Hiệu}}{2}$$
2. **Toán chuyển động đều** (lớp 5):
   $$v = \\frac{s}{t}, \\qquad s = v \\times t, \\qquad t = \\frac{s}{v}$$
3. **Trung bình cộng**: Lấy tổng các số chia cho số các số hạng.`,
  },
  {
    id: 'kb-th-tv',
    level: 'tieu-hoc',
    branch: 'xa-hoi',
    subjectId: 'tieng-viet',
    title: 'Từ loại, Câu kể và Lập dàn ý Tập làm văn (Tiểu học)',
    keywords: ['tập làm văn', 'dàn ý', 'tả người', 'tả cảnh', 'danh từ', 'động từ', 'tính từ', 'đồng nghĩa', 'trái nghĩa'],
    isBuiltin: true,
    content: `### Kiến thức trọng tâm Tiếng Việt Tiểu học
- **3 từ loại chính**:
  - *Danh từ*: chỉ sự vật (người, cây cối, đồ vật, hiện tượng).
  - *Động từ*: chỉ hoạt động, trạng thái (chạy, học, ngủ).
  - *Tính từ*: chỉ đặc điểm, tính chất (xanh, cao, chăm chỉ).
- **Dàn ý bài văn miêu tả (3 phần)**:
  1. **Mở bài**: Giới thiệu đối tượng định tả.
  2. **Thân bài**: Tả bao quát → tả chi tiết từng bộ phận / hoạt động nổi bật.
  3. **Kết bài**: Nêu cảm nghĩ, tình cảm của em.`,
  },
  {
    id: 'kb-th-anh',
    level: 'tieu-hoc',
    branch: 'ngoai-ngu',
    subjectId: 'tieng-anh',
    title: 'Ngữ pháp Tiếng Anh cơ bản (Tiểu học)',
    keywords: ['a', 'an', 'to be', 'am', 'is', 'are', 'hiện tại đơn', 'giới thiệu', 'từ vựng'],
    isBuiltin: true,
    content: `### Ngữ pháp Tiếng Anh Tiểu học
- **Mạo từ $a / an$**:
  - Dùng **an** trước âm nguyên âm (*a, e, i, o, u*): *an apple, an elephant*.
  - Dùng **a** trước âm phụ âm: *a book, a cat*.
- **Động từ to be**:
  - *I am* · *He / She / It is* · *You / We / They are*.
- **Giới thiệu bản thân**: *Hello! My name is ___. I am ___ years old. I am in grade ___.*`,
  },

  // ==================== THCS (Lớp 6–9) ====================
  {
    id: 'kb-thcs-toan-dai',
    level: 'thcs',
    branch: 'tu-nhien',
    subjectId: 'toan',
    title: 'Hằng đẳng thức, Căn bậc hai & Phương trình bậc hai (THCS)',
    keywords: ['hằng đẳng thức', 'căn bậc hai', 'phương trình bậc hai', 'delta', 'vi-et', 'viet', 'hàm số', 'rút gọn'],
    isBuiltin: true,
    content: `### Đại số trọng tâm THCS (Lớp 8–9)
- **Hằng đẳng thức đáng nhớ**:
  $$(a \\pm b)^2 = a^2 \\pm 2ab + b^2, \\qquad a^2 - b^2 = (a - b)(a + b)$$
- **Căn bậc hai**: $\\sqrt{A}$ xác định khi $A \\ge 0$; $\\sqrt{A^2} = |A|$.
- **Phương trình bậc hai** $ax^2 + bx + c = 0$ ($a \\ne 0$):
  $$\\Delta = b^2 - 4ac$$
  - $\\Delta > 0$: 2 nghiệm phân biệt $x_{1,2} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$.
  - $\\Delta = 0$: nghiệm kép $x = -\\frac{b}{2a}$.
  - $\\Delta < 0$: vô nghiệm.
- **Định lí Vi-ét**: $x_1 + x_2 = -\\frac{b}{a},\\; x_1 x_2 = \\frac{c}{a}$.`,
  },
  {
    id: 'kb-thcs-toan-hinh',
    level: 'thcs',
    branch: 'tu-nhien',
    subjectId: 'toan',
    title: 'Định lí Pythagore & Hệ thức lượng tam giác vuông (THCS)',
    keywords: ['pythagore', 'pitago', 'tam giác vuông', 'sin', 'cos', 'tan', 'đường tròn', 'đồng dạng'],
    isBuiltin: true,
    content: `### Hình học trọng tâm THCS
- **Định lí Pythagore** (tam giác vuông tại $A$):
  $$BC^2 = AB^2 + AC^2$$
- **Tỉ số lượng giác góc nhọn $\\alpha$**:
  $$\\sin\\alpha = \\frac{\\text{đối}}{\\text{huyền}},\\quad \\cos\\alpha = \\frac{\\text{kề}}{\\text{huyền}},\\quad \\tan\\alpha = \\frac{\\text{đối}}{\\text{kề}}$$`,
  },
  {
    id: 'kb-thcs-khtn',
    level: 'thcs',
    branch: 'tu-nhien',
    subjectId: 'khtn',
    title: 'Định luật Ohm, Công suất & Cân bằng phương trình hoá học (KHTN THCS)',
    keywords: ['ohm', 'điện trở', 'cường độ dòng điện', 'công suất', 'cân bằng', 'phương trình hoá học', 'mol', 'khối lượng'],
    isBuiltin: true,
    content: `### Kiến thức cốt lõi KHTN (Lý – Hoá – Sinh) THCS
- **Định luật Ohm**:
  $$I = \\frac{U}{R}, \\qquad P = U \\cdot I = I^2 R = \\frac{U^2}{R}$$
- **Công thức tính số mol & nồng độ**:
  $$n = \\frac{m}{M}, \\qquad n = \\frac{V}{24{,}79}\\text{ (đkc)}, \\qquad C_M = \\frac{n}{V}$$
- **Bảo toàn khối lượng**: $\\sum m_{\\text{chất tham gia}} = \\sum m_{\\text{sản phẩm}}$.`,
  },
  {
    id: 'kb-thcs-van',
    level: 'thcs',
    branch: 'xa-hoi',
    subjectId: 'ngu-van',
    title: 'Biện pháp tu từ & Nghị luận văn học / xã hội (THCS)',
    keywords: ['tu từ', 'ẩn dụ', 'hoán dụ', 'nhân hoá', 'so sánh', 'nghị luận', 'dàn ý', 'phân tích'],
    isBuiltin: true,
    content: `### Ngữ văn THCS trọng tâm
- **Biện pháp tu từ hay gặp**: So sánh, Nhân hoá, Ẩn dụ, Hoán dụ, Điệp ngữ, Nói quá, Nói giảm nói tránh.
- **Cấu trúc đoạn văn nghị luận xã hội (~200 chữ)**:
  1. Giải thích khái niệm / vấn đề.
  2. Phân tích ý nghĩa, biểu hiện + dẫn chứng cụ thể.
  3. Bàn luận mở rộng / phản đề.
  4. Bài học nhận thức và hành động bản thân.`,
  },
  {
    id: 'kb-thcs-anh',
    level: 'thcs',
    branch: 'ngoai-ngu',
    subjectId: 'tieng-anh',
    title: 'Các thì quan trọng, Câu điều kiện & Câu bị động (Tiếng Anh THCS)',
    keywords: ['thì', 'hiện tại hoàn thành', 'câu điều kiện', 'bị động', 'passive', 'conditional', 'since', 'for'],
    isBuiltin: true,
    content: `### Ngữ pháp Tiếng Anh THCS trọng tâm
- **Hiện tại hoàn thành**: $S + \\text{have/has} + V_3/V_{ed}$ (dấu hiệu: *since, for, already, yet, ever, never*).
- **Câu bị động**: $S + \\text{be} + V_3/V_{ed} + (\\text{by } O)$.
- **Câu điều kiện**:
  - Loại 1 (có thật): *If + Hiện tại đơn, S + will + V*.
  - Loại 2 (không có thật ở hiện tại): *If + Quá khứ đơn, S + would + V*.`,
  },

  // ==================== THPT (Lớp 10–12) ====================
  {
    id: 'kb-thpt-toan',
    level: 'thpt',
    branch: 'tu-nhien',
    subjectId: 'toan',
    title: 'Đạo hàm, Cực trị, Tích phân & Logarit (THPT)',
    keywords: ['đạo hàm', 'cực trị', 'hàm số', 'tích phân', 'nguyên hàm', 'logarit', 'mũ', 'tổ hợp', 'xác suất'],
    isBuiltin: true,
    content: `### Giải tích trọng tâm THPT (Lớp 11–12)
- **Bảng đạo hàm cơ bản**:
  $$(x^n)' = n x^{n-1},\\quad (\\sin x)' = \\cos x,\\quad (\\cos x)' = -\\sin x,\\quad (e^x)' = e^x,\\quad (\\ln x)' = \\frac{1}{x}$$
- **Tìm cực trị hàm số $y = f(x)$**:
  1. Tìm tập xác định $D$ và tính $y'$.
  2. Giải $y' = 0$ (hoặc tìm điểm $y'$ không xác định).
  3. Lập bảng biến thiên xét dấu $y'$ để kết luận cực đại, cực tiểu.
- **Công thức Newton–Leibniz**:
  $$\\int_a^b f(x)\\,dx = F(b) - F(a)$$`,
  },
  {
    id: 'kb-thpt-ly',
    level: 'thpt',
    branch: 'tu-nhien',
    subjectId: 'vat-ly',
    title: 'Định luật Newton, Dao động điều hoà & Điện xoay chiều (Vật lý THPT)',
    keywords: ['newton', 'lực', 'gia tốc', 'dao động điều hoà', 'con lắc', 'sóng', 'điện xoay chiều', 'cộng hưởng'],
    isBuiltin: true,
    content: `### Vật lý THPT trọng tâm
- **Định luật II Newton**: $\\vec{F} = m\\vec{a}$.
- **Dao động điều hoà**:
  $$x = A\\cos(\\omega t + \\varphi),\\quad v = -\\omega A\\sin(\\omega t + \\varphi),\\quad a = -\\omega^2 x$$
- **Hệ thức độc lập**: $A^2 = x^2 + \\frac{v^2}{\\omega^2}$.
- **Tần số góc con lắc lò xo**: $\\omega = \\sqrt{\\frac{k}{m}}$; **con lắc đơn**: $\\omega = \\sqrt{\\frac{g}{l}}$.`,
  },
  {
    id: 'kb-thpt-hoa',
    level: 'thpt',
    branch: 'tu-nhien',
    subjectId: 'hoa-hoc',
    title: 'Cân bằng hoá học, pH & Hoá hữu cơ Este – Amin (Hoá học THPT)',
    keywords: ['este', 'xà phòng hoá', 'amin', 'ph', 'cân bằng', 'oxi hoá khử', 'điện phân', 'hữu cơ'],
    isBuiltin: true,
    content: `### Hoá học THPT trọng tâm
- **Độ pH**: $\\text{pH} = -\\log[\\text{H}^+]$ ($\\text{pH} < 7$: acid; $\\text{pH} = 7$: trung tính; $\\text{pH} > 7$: base).
- **Phản ứng thuỷ phân ester trong môi trường kiềm (xà phòng hoá)**:
  $$\\mathrm{RCOOR'} + \\mathrm{NaOH} \\xrightarrow{t^\\circ} \\mathrm{RCOONa} + \\mathrm{R'OH}$$
- **Bảo toàn electron**: $\\sum n_e(\\text{nhường}) = \\sum n_e(\\text{nhận})$.`,
  },
  {
    id: 'kb-thpt-su',
    level: 'thpt',
    branch: 'xa-hoi',
    subjectId: 'lich-su',
    title: 'Các mốc lớn Lịch sử Việt Nam hiện đại (1945–1975)',
    keywords: ['cách mạng tháng tám', '1945', 'điện biên phủ', '1954', '1975', 'tuyên ngôn độc lập', 'kháng chiến'],
    isBuiltin: true,
    content: `### Các mốc trọng tâm Lịch sử Việt Nam (THPT)
- **8/1945**: Cách mạng tháng Tám thành công; **2/9/1945** Chủ tịch Hồ Chí Minh đọc Tuyên ngôn Độc lập khai sinh nước VNDCCH.
- **7/5/1954**: Chiến thắng Điện Biên Phủ kết thúc kháng chiến chống Pháp; Hiệp định Giơ-ne-vơ ký ngày 21/7/1954.
- **30/4/1975**: Chiến dịch Hồ Chí Minh toàn thắng, giải phóng hoàn toàn miền Nam, thống nhất đất nước.`,
  },

  // ==================== TỰ DO / NGOẠI NGỮ LIÊN CẤP ====================
  {
    id: 'kb-nn-trung',
    level: 'tu-do',
    branch: 'ngoai-ngu',
    subjectId: 'tieng-trung',
    title: 'Tiếng Trung cơ bản: Pinyin, Trợ từ 的 và Phủ định 不 / 没',
    keywords: ['tiếng trung', 'pinyin', '不', '没', '的', 'gia đình', 'chào hỏi', 'hsk'],
    isBuiltin: true,
    content: `### Kiến thức nền Tiếng Trung
- **Chào hỏi cơ bản**:
  - 你好 (*nǐ hǎo*): Xin chào · 谢谢 (*xièxie*): Cảm ơn · 再见 (*zàijiàn*): Tạm biệt.
- **Phân biệt 不 (*bù*) và 没 (*méi*)**:
  - **不** phủ định hiện tại, tương lai, thói quen, tính chất: 我不喝茶 (*Wǒ bù hē chá* – Tôi không uống trà).
  - **没 (有)** phủ định sự việc đã xảy ra trong quá khứ hoặc sở hữu: 我没去 (*Wǒ méi qù* – Tôi đã không đi).
- **Trợ từ 的 (*de*)**: nối định ngữ với danh từ (我的书 *wǒ de shū* – sách của tôi).`,
  },
  {
    id: 'kb-nn-phap',
    level: 'tu-do',
    branch: 'ngoai-ngu',
    subjectId: 'tieng-phap',
    title: 'Tiếng Pháp cơ bản: Mạo từ, Être/Avoir & Câu phủ định',
    keywords: ['tiếng pháp', 'le', 'la', 'les', 'un', 'une', 'des', 'être', 'avoir', 'ne pas', 'delf'],
    isBuiltin: true,
    content: `### Kiến thức nền Tiếng Pháp
- **Mạo từ**:
  - Xác định: *le* (giống đực), *la* (giống cái), *l'* (trước nguyên âm/h câm), *les* (số nhiều).
  - Không xác định: *un* (đực), *une* (cái), *des* (số nhiều).
- **Chia động từ *être* (là/ở) ở hiện tại**: *je suis, tu es, il/elle est, nous sommes, vous êtes, ils/elles sont*.
- **Chia động từ *avoir* (có) ở hiện tại**: *j'ai, tu as, il/elle a, nous avons, vous avez, ils/elles ont*.
- **Phủ định**: *ne + động từ + pas* (VD: *Je ne parle pas vite*).`,
  },
]

const STOP = new Set('là của và có các cho với một những được trong không này thì để khi đã sẽ như ra vào em hãy bạn gì nào ở the a an of to is are in what how'.split(' '))
const strip = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd')
function tokenize(s: string) {
  const norm = strip(s.toLowerCase())
  const matches = norm.match(/[a-z0-9]{2,}|[\u4e00-\u9fff]/g) ?? []
  return matches.filter((t) => !STOP.has(t))
}

export function allKnowledge(): KnowledgeEntry[] {
  return [...db.knowledge.all(), ...BUILTIN_KNOWLEDGE]
}

/** Tìm kiến thức phù hợp theo khối (level), nhánh (branch), môn (subjectId) và câu hỏi. */
export function lookupKnowledge(query: string, grade: number, branch: BranchId, subjectId: string, limit = 3): KnowledgeEntry[] {
  const level = levelIdOf(grade)
  const pool = allKnowledge()
  const qToks = tokenize(query)

  const scored = pool.map((entry) => {
    let score = 0
    // Ưu tiên khớp khối + môn + nhánh
    if (entry.subjectId === subjectId) score += 4
    else if (entry.branch === branch) score += 1.5
    if (level === 'tu-do') {
      score += entry.level === 'tu-do' ? 2 : 1
    } else if (entry.level === level) {
      score += 3
    } else if (entry.level === 'tu-do') {
      score += 1
    }

    const hay = tokenize([entry.title, ...entry.keywords, entry.content].join(' '))
    const haySet = new Set(hay)
    let matched = 0
    for (const t of qToks) {
      if (haySet.has(t)) matched += 1
    }
    score += matched * 3
    // Bonus nếu từ khoá cụ thể xuất hiện nguyên cụm
    const qNorm = strip(query.toLowerCase())
    for (const kw of entry.keywords) {
      if (qNorm.includes(strip(kw.toLowerCase()))) score += 5
    }
    return { entry, score, matched }
  })

  // Lọc các mục cùng nhánh hoặc có từ khoá khớp
  return scored
    .filter((x) => x.entry.branch === branch || x.matched > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.entry)
}

/** Tạo ngữ cảnh fallback theo khối để chèn vào prompt Gemini khi chưa có tài liệu RAG. */
export function levelGroundingContext(query: string, grade: number, branch: BranchId, subjectId: string): string {
  const hits = lookupKnowledge(query, grade, branch, subjectId, 2)
  if (!hits.length) return ''
  return hits.map((h, i) => `[Khung kiến thức ${LEVEL_LABELS[h.level]} #${i + 1}: ${h.title}]\n${h.content}`).join('\n\n')
}

/**
 * Tạo câu trả lời Fallback cục bộ theo khối khi chưa cấu hình Gemini API key hoặc API gặp sự cố.
 */
export function buildFallbackReply(opts: {
  query: string
  grade: number
  branch: BranchId
  subjectId: string
  ragChunks: RetrievedChunk[]
  reason?: string
}): { text: string; sources: string[] } {
  const level = levelIdOf(opts.grade)
  const subj = getSubject(opts.subjectId)
  const hits = lookupKnowledge(opts.query, opts.grade, opts.branch, opts.subjectId, 2)
  const sources: string[] = []

  const sections: string[] = []
  sections.push(
    `> **Chế độ Fallback kiến thức theo khối (${LEVEL_LABELS[level]} · ${subj?.name ?? ''})**${opts.reason ? ` — *${opts.reason}*` : ''}`,
  )

  if (opts.ragChunks.length > 0) {
    sources.push(...new Set(opts.ragChunks.map((c) => c.docName)))
    sections.push(
      `### Trích đoạn liên quan từ Thư viện SGK đã nạp\n` +
        opts.ragChunks.map((c, i) => `**${i + 1}. ${c.docName}**\n${c.text.slice(0, 500)}${c.text.length > 500 ? '…' : ''}`).join('\n\n'),
    )
  }

  if (hits.length > 0) {
    sources.push(...hits.map((h) => `Khối ${LEVEL_LABELS[h.level]}: ${h.title}`))
    sections.push(hits.map((h) => h.content).join('\n\n---\n\n'))
  } else {
    sections.push(
      `Hiện kho Fallback cục bộ chưa có mục khớp chính xác với *"${opts.query}"* ở **${LEVEL_LABELS[level]}**.\n\nBạn có thể:\n- Vào **Cài đặt** để cấu hình Gemini API key cho lời giải AI chi tiết từng bước.\n- Hoặc nạp thêm tài liệu SGK vào **Thư viện SGK (RAG)** để hệ thống tra cứu ngay lập tức.`,
    )
  }

  return { text: sections.join('\n\n'), sources: [...new Set(sources)] }
}
