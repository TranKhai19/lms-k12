import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ArrowLeft, Download, Printer } from 'lucide-react'
import { useMe } from '../lib/auth'
import { db } from '../lib/db'
import { getSubject, gradeLabel } from '../lib/curriculum'
import { exportWord } from '../lib/export'
import { MathText } from '../components/ui'

/** Trang in / lưu PDF (dùng hộp thoại in của trình duyệt → "Lưu thành PDF"). */
export default function ExamPrint() {
  const me = useMe()
  const { id } = useParams()
  const exam = id ? db.exams.get(id) : undefined
  const canSeeAnswers = !!exam && (exam.ownerId === me.id || me.role === 'admin' || !!exam.isSample)
  const [withAnswers, setWithAnswers] = useState(canSeeAnswers)
  if (!exam) return <p className="p-8">Không tìm thấy đề.</p>
  if (!canSeeAnswers) return <p className="p-8">Bạn không có quyền in hoặc xem đáp án đề này.</p>
  const subj = getSubject(exam.subjectId)
  const fallbackHref = me.role === 'admin' ? '/admin/exams' : '/exams'
  return (
    <div className="min-h-full bg-slate-100 print:bg-white">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-6 py-3">
        <button className="btn-ghost px-2.5 py-1.5" onClick={() => (window.history.length > 1 ? window.history.back() : (window.location.href = fallbackHref))}>
          <ArrowLeft size={16} /> Quay lại
        </button>
        <p className="font-semibold">Xuất đề: {exam.title}</p>
        <label className="ml-auto flex items-center gap-2 text-sm">
          <input type="checkbox" checked={withAnswers} onChange={(e) => setWithAnswers(e.target.checked)} /> Kèm đáp án
        </label>
        <button className="btn-outline" onClick={() => exportWord(exam, withAnswers)}>
          <Download size={16} /> Tải Word
        </button>
        <button className="btn-primary" onClick={() => window.print()}>
          <Printer size={16} /> In / Lưu PDF
        </button>
      </div>
      <article className="mx-auto my-8 max-w-[210mm] bg-white p-[18mm] font-serif text-[15px] leading-relaxed shadow print:my-0 print:p-0 print:shadow-none">
        <header className="mb-6 text-center">
          <p className="text-sm font-bold uppercase">Đề kiểm tra môn {subj?.name} – {gradeLabel(exam.grade)}</p>
          <h1 className="mt-1 text-xl font-bold">{exam.title}</h1>
          <p className="text-sm italic">Thời gian làm bài: {exam.durationMin} phút</p>
          <p className="mt-4 text-left text-sm">Họ và tên: ................................................................ Lớp: ..............</p>
        </header>
        <ol className="space-y-4">
          {exam.questions.map((q, i) => (
            <li key={q.id} className="break-inside-avoid">
              <div className="flex gap-1.5">
                <b className="whitespace-nowrap">Câu {i + 1}</b>
                <span className="whitespace-nowrap italic">({q.points}đ):</span>
                <div className="min-w-0 flex-1"><MathText>{q.content}</MathText></div>
              </div>
              {q.type === 'mcq' ? (
                <div className="mt-1 grid grid-cols-2 gap-x-6 gap-y-0.5 pl-6">
                  {q.options!.map((o, j) => (
                    <div key={j} className="flex gap-1.5">
                      <b>{'ABCD'[j]}.</b> <MathText>{o}</MathText>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="mt-2 space-y-5 pl-6">
                  {[0, 1, 2, 3].map((k) => (
                    <div key={k} className="border-b border-dotted border-slate-400" />
                  ))}
                </div>
              )}
            </li>
          ))}
        </ol>
        {withAnswers && (
          <section className="mt-10 break-before-page">
            <h2 className="mb-3 text-center text-lg font-bold">ĐÁP ÁN & HƯỚNG DẪN CHẤM</h2>
            <ol className="space-y-2">
              {exam.questions.map((q, i) => (
                <li key={q.id} className="flex gap-1.5">
                  <b className="whitespace-nowrap">Câu {i + 1}:</b>
                  <div className="min-w-0 flex-1">
                    {q.type === 'mcq' ? (
                      <>
                        <b>{'ABCD'[q.answer ?? 0]}</b>
                        {q.explanation && <> – <MathText>{q.explanation}</MathText></>}
                      </>
                    ) : (
                      <MathText>{q.sampleAnswer ?? ''}</MathText>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </article>
    </div>
  )
}
