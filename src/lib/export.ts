import { getSubject, gradeLabel } from './curriculum'
import { latexToReadable } from './math'
import { isNative, shareContent } from './native'
import type { Exam } from './types'

const L = 'ABCD'

function escapeHtml(s: string) {
  return latexToReadable(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')
}

/** Chống CSV formula injection (=, +, -, @ ở đầu ô) khi mở bằng Excel. */
function safeCsvCell(v: string | number): string {
  const s = String(v)
  const guarded = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s
  return `"${guarded.replace(/"/g, '""')}"`
}

/** Xuất file CSV (trên Capacitor Native sẽ mở Share Sheet thay vì <a download> bị chặn trong WebView). */
export function exportCsvFile(filename: string, header: string[], rows: (string | number)[][]) {
  const csv = [header, ...rows].map((r) => r.map(safeCsvCell).join(',')).join('\n')
  if (isNative()) {
    void shareContent({ title: filename, text: csv })
    return
  }
  const blob = new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Xuất đề ra file Word (.doc dạng HTML – Word mở trực tiếp được). Trên Capacitor Native dùng Share Sheet. */
export function exportWord(exam: Exam, withAnswers: boolean) {
  const subj = getSubject(exam.subjectId)
  if (isNative()) {
    const plain = [
      `ĐỀ KIỂM TRA MÔN ${(subj?.name ?? '').toUpperCase()} – ${gradeLabel(exam.grade).toUpperCase()}`,
      exam.title,
      `Thời gian làm bài: ${exam.durationMin} phút\n`,
      ...exam.questions.map((q, i) => {
        const opts = q.type === 'mcq' ? '\n' + (q.options ?? []).map((o, j) => `  ${L[j]}. ${latexToReadable(o)}`).join('\n') : ''
        return `Câu ${i + 1} (${q.points}đ): ${latexToReadable(q.content)}${opts}`
      }),
      ...(withAnswers
        ? [
            '\n--- ĐÁP ÁN ---',
            ...exam.questions.map((q, i) =>
              q.type === 'mcq'
                ? `Câu ${i + 1}: ${L[q.answer ?? 0]}${q.explanation ? ' – ' + latexToReadable(q.explanation) : ''}`
                : `Câu ${i + 1}: ${latexToReadable(q.sampleAnswer ?? '')}`,
            ),
          ]
        : []),
    ].join('\n')
    void shareContent({ title: exam.title, text: plain })
    return
  }
  const qs = exam.questions
    .map((q, i) => {
      const head = `<p><b>Câu ${i + 1}</b> <i>(${q.points} điểm)</i>: ${escapeHtml(q.content)}</p>`
      const body =
        q.type === 'mcq'
          ? (q.options ?? []).map((o, j) => `<p style="margin-left:24px">${L[j]}. ${escapeHtml(o)}</p>`).join('')
          : '<p>......................................................................................................</p>'.repeat(4)
      return head + body
    })
    .join('')
  const answers = withAnswers
    ? `<br style="page-break-before:always"/><h2>ĐÁP ÁN & HƯỚNG DẪN CHẤM</h2>` +
      exam.questions
        .map((q, i) =>
          q.type === 'mcq'
            ? `<p><b>Câu ${i + 1}:</b> ${L[q.answer ?? 0]}${q.explanation ? ' – ' + escapeHtml(q.explanation) : ''}</p>`
            : `<p><b>Câu ${i + 1}:</b> ${escapeHtml(q.sampleAnswer ?? '')}</p>`,
        )
        .join('')
    : ''
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${escapeHtml(exam.title)}</title>
<style>body{font-family:'Times New Roman';font-size:13pt;line-height:1.5} h1,h3{text-align:center;margin:4px 0}</style></head><body>
<h3>ĐỀ KIỂM TRA MÔN ${escapeHtml((subj?.name ?? '').toUpperCase())} – ${escapeHtml(gradeLabel(exam.grade).toUpperCase())}</h3>
<h1>${escapeHtml(exam.title)}</h1>
<p style="text-align:center"><i>Thời gian làm bài: ${exam.durationMin} phút</i></p>
<p>Họ và tên: ........................................................ Lớp: ..............</p><hr/>${qs}${answers}</body></html>`
  const blob = new Blob(['\ufeff', html], { type: 'application/msword' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  const safeName = exam.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'de-thi'
  a.download = `${safeName}.doc`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
