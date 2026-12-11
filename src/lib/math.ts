/**
 * Chuẩn hoá công thức toán/hoá (LaTeX) trước khi đưa vào ReactMarkdown + KaTeX.
 * Xử lý các trường hợp AI (Gemini) hay trả về gây lỗi hiển thị:
 * 1. Delimiter LaTeX chuẩn \[ ... \] và \( ... \) (remark-math chỉ nhận $$ và $).
 * 2. Ký hiệu hoá học \ce{H2SO4}, \ce{Fe + O2 -> Fe3O4} (KaTeX mặc định chưa cài mhchem).
 * 3. Ký tự điều khiển bị JSON.parse nuốt mất dấu \ (\frac -> \f+rac, \times -> \t+imes, \beta -> \b+eta, \rightarrow -> \r+ightarrow).
 * 4. Khoảng trắng thừa sát dấu $ ($ x^2 + 1 $ -> $x^2 + 1$) và block $$ trên cùng 1 dòng.
 */

/** Khôi phục chuỗi LaTeX bị lỗi escape trong JSON (\f, \t, \b, \r). */
export function repairJsonLatex(s: string): string {
  if (!s) return s
  return s
    .replace(/\f(rac|orall|lat)/g, '\\f$1')
    .replace(/\t(ext|imes|heta|an|o\b|au|riangle|op|frac)/g, '\\t$1')
    .replace(/\x08(eta|egin|ig|inom|ar|oldsymbol|oxed|ullet|ot)/g, '\\b$1')
    .replace(/\r(ight|oot|ho|angle|ceil|floor)/g, '\\r$1')
}

/** Đệ quy sửa lỗi escape LaTeX cho toàn bộ object JSON trả về từ AI. */
export function repairJsonLatexDeep<T>(val: T): T {
  if (typeof val === 'string') return repairJsonLatex(val) as T
  if (Array.isArray(val)) return val.map((v) => repairJsonLatexDeep(v)) as T
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(val)) out[k] = repairJsonLatexDeep(v)
    return out as T
  }
  return val
}

/** Chuyển đơn giản \ce{...} (mhchem) sang LaTeX KaTeX chuẩn. */
function convertChemExpr(expr: string): string {
  return expr
    .replace(/\\?[A-Za-z]+/g, (m) => (m.startsWith('\\') ? m : `\\mathrm{${m}}`))
    .replace(/(\}|\)|\])(\d+)/g, '$1_{$2}')
    .replace(/\^([0-9+-]+)/g, '^{$1}')
    .replace(/<=>|<->/g, ' \\rightleftharpoons ')
    .replace(/->/g, ' \\rightarrow ')
    .replace(/<-/g, ' \\leftarrow ')
}

function replaceMhchem(s: string): string {
  // Hỗ trợ \ce{...} lồng 1 tầng ngoặc nhọn
  return s.replace(/\\ce\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}/g, (_, inner: string) => convertChemExpr(inner))
}

function normalizeMathSegment(text: string): string {
  let out = repairJsonLatex(text)
  out = replaceMhchem(out)

  // 1. \[ ... \] -> block math $$ ... $$ có xuống dòng rõ ràng
  out = out.replace(/\\\[([\s\S]*?)\\\]/g, (_, body: string) => `\n$$\n${body.trim()}\n$$\n`)

  // 2. \( ... \) -> inline math $...$
  out = out.replace(/\\\(([\s\S]*?)\\\)/g, (_, body: string) => `$${body.trim()}$`)

  // 3. Nếu AI viết \begin{cases|aligned|align|matrix|pmatrix|bmatrix}... ngoài $$ thì tự bọc $$
  out = out.replace(
    /(?<!\$\$[\s\n]*)(^|\n)[ \t]*(\\begin\{(aligned|align\*?|cases|pmatrix|bmatrix|vmatrix|matrix|equation\*?)\}[\s\S]*?\\end\{\3\})(?![\s\n]*\$\$)/g,
    (_, lead: string, env: string) => `${lead}\n$$\n${env.trim()}\n$$\n`,
  )

  // 4. Đảm bảo block $$...$$ nằm trên dòng riêng để remark-math không bỏ sót
  out = out.replace(/\$\$([\s\S]*?)\$\$/g, (full, body: string) => {
    const trimmed = body.trim()
    if (!trimmed) return full
    return `\n$$\n${trimmed}\n$$\n`
  })

  // 5. Chuẩn hoá khoảng trắng sát dấu $ trong inline math (tránh chạm tiền tệ như $5 hoặc $100)
  out = out.replace(/(?<!\$)\$(?!\$)([^$\n]+?)(?<!\$)\$(?!\$)/g, (full, inner: string) => {
    const trimmed = inner.trim()
    if (!trimmed) return full
    // Nếu chỉ là số thuần có dấu phẩy kiểu tiền tệ đi sau chữ cái thì giữ nguyên
    if (/^\d[\d,.]*\s*(USD|VND|đ|k|tr|triệu|tỷ)?$/i.test(trimmed) && inner.startsWith(' ')) return full
    return `$${trimmed}$`
  })

  return out
}

/** Chuẩn hoá toàn bộ Markdown nhưng bỏ qua code block ```...``` và inline code `...`. */
export function normalizeMath(md: string): string {
  if (!md) return ''
  const parts = md.split(/(```[\s\S]*?```|`[^`\n]+`)/g)
  return parts.map((part, idx) => (idx % 2 === 1 ? part : normalizeMathSegment(part))).join('')
}

/** Chuyển LaTeX đơn giản thành ký tự Unicode dễ đọc khi xuất file Word (.doc). */
export function latexToReadable(text: string): string {
  const cleaned = repairJsonLatex(text)
    .replace(/\\\[|\\\]|\\\(|\\\)/g, '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]+?)\$/g, '$1')
  return replaceMhchem(cleaned)
    .replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, '√($1)')
    .replace(/\\sqrt\s*(\d+)/g, '√$1')
    .replace(/\\text\{([^{}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^{}]+)\}/g, '$1')
    .replace(/\\pm/g, '±')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\div/g, '÷')
    .replace(/\\le(q)?/g, '≤')
    .replace(/\\ge(q)?/g, '≥')
    .replace(/\\ne(q)?/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\infty/g, '∞')
    .replace(/\\pi/g, 'π')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\Delta/g, 'Δ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\theta/g, 'θ')
    .replace(/\\omega/g, 'ω')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\Leftrightarrow/g, '⇔')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\\rightarrow|\\to\b/g, '→')
    .replace(/\\rightleftharpoons/g, '⇌')
    .replace(/\\degree|\^\\circ/g, '°')
    .replace(/\^2\b/g, '²')
    .replace(/\^3\b/g, '³')
    .replace(/\{([^{}]+)\}/g, '$1')
}

export const hasMathSyntax = (s: string) => /\$[^$]+\$|\\\(|\\\[|\\frac|\\sqrt|\\ce\{/.test(s)
