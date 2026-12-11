import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Calendar, Check, Copy, Download, ExternalLink, Megaphone, MonitorPlay, Pencil, Play, Plus, Send, Share2, Trash2, UserMinus, Video } from 'lucide-react'
import { useMe } from '../lib/auth'
import { db, uid } from '../lib/db'
import { getSubject, gradeLabel } from '../lib/curriculum'
import { exportCsvFile } from '../lib/export'
import { hapticTap, shareContent } from '../lib/native'
import type { Classroom } from '../lib/types'
import { Avatar, Empty, Modal, fmtDate } from '../components/ui'

type Tab = 'feed' | 'work' | 'grades' | 'people'

function isSafeHttpUrl(url: string): boolean {
  try {
    const u = new URL(url)
    return u.protocol === 'https:' || u.protocol === 'http:'
  } catch {
    return false
  }
}

function isEmbeddableVideo(url: string) {
  if (!isSafeHttpUrl(url)) return false
  try {
    const host = new URL(url).hostname.toLowerCase()
    return /(^|\.)meet\.jit\.si$|jitsi|whereby\.com$|vdo\.ninja$/.test(host)
  } catch {
    return false
  }
}

export default function ClassDetail() {
  const me = useMe()
  const nav = useNavigate()
  const { id } = useParams()
  const cls = db.classes.use().find((c) => c.id === id)
  const [tab, setTab] = useState<Tab>('feed')
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState<'code' | 'meet' | null>(null)
  const [showEmbed, setShowEmbed] = useState(false)
  if (!cls) return <p>Không tìm thấy lớp.</p>
  const isTeacher = cls.teacherId === me.id
  if (!isTeacher && !cls.studentIds.includes(me.id)) return <p>Bạn chưa tham gia lớp này.</p>
  const subj = getSubject(cls.subjectId)
  const teacher = db.users.get(cls.teacherId)

  const copyText = async (val: string, kind: 'code' | 'meet') => {
    try {
      await navigator.clipboard?.writeText(val)
      setCopied(kind)
      setTimeout(() => setCopied(null), 1600)
    } catch {
      /* ignore */
    }
  }

  const tabs: [Tab, string][] = [
    ['feed', 'Bảng tin'],
    ['work', 'Bài tập'],
    ...(isTeacher ? ([['grades', 'Bảng điểm']] as [Tab, string][]) : []),
    ['people', `Thành viên (${cls.studentIds.length + 1})`],
  ]

  return (
    <div>
      <div className="card overflow-hidden">
        <div className="relative bg-gradient-to-br from-brand-600 via-indigo-600 to-violet-600 p-6 text-white">
          <p className="text-sm text-white/75">{subj?.emoji} {subj?.name} · {gradeLabel(cls.grade)} · GV: {teacher?.name}</p>
          <h1 className="mt-1 text-2xl font-bold">{cls.name}</h1>
          {cls.description && <p className="mt-1 max-w-2xl text-white/80">{cls.description}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {cls.meetLink && isSafeHttpUrl(cls.meetLink) ? (
              <>
                <a href={cls.meetLink} target="_blank" rel="noreferrer" className="btn bg-white text-brand-700 hover:bg-white/90">
                  <Video size={16} /> Vào lớp học trực tuyến <ExternalLink size={13} />
                </a>
                {isEmbeddableVideo(cls.meetLink) && (
                  <button onClick={() => setShowEmbed((v) => !v)} className="btn bg-white/15 text-white hover:bg-white/25">
                    <MonitorPlay size={15} /> {showEmbed ? 'Ẩn phòng nhúng' : 'Mở trong trang'}
                  </button>
                )}
                <button onClick={() => copyText(cls.meetLink, 'meet')} className="btn bg-white/15 px-3 text-white hover:bg-white/25" title="Sao chép link phòng học">
                  {copied === 'meet' ? <><Check size={14} /> Đã chép link</> : <><Copy size={14} /> Chép link</>}
                </button>
              </>
            ) : (
              isTeacher && <button onClick={() => setEditing(true)} className="btn bg-white/15 text-white hover:bg-white/25"><Video size={16} /> Thêm link Meet/Zoom</button>
            )}
            {cls.schedule && <span className="chip bg-white/15 px-3 py-1.5 text-sm text-white"><Calendar size={14} /> {cls.schedule}</span>}
            {isTeacher && (
              <>
                <button
                  className="chip bg-white/15 px-3 py-1.5 font-mono text-sm text-white hover:bg-white/25"
                  onClick={() => copyText(cls.code, 'code')}
                  title="Sao chép mã lớp"
                >
                  {copied === 'code' ? <>Đã chép: {cls.code} <Check size={13} /></> : <>Mã lớp: {cls.code} <Copy size={13} /></>}
                </button>
                <button
                  className="btn bg-white/15 px-3 py-1.5 text-white hover:bg-white/25"
                  onClick={async () => {
                    hapticTap()
                    const res = await shareContent({
                      title: `Mời tham gia lớp ${cls.name}`,
                      text: `Tham gia lớp "${cls.name}" (${subj?.name} · ${gradeLabel(cls.grade)}) trên Tự Học Thông Minh!\nMã lớp: ${cls.code}${cls.schedule ? `\nLịch học: ${cls.schedule}` : ''}${cls.meetLink ? `\nPhòng học: ${cls.meetLink}` : ''}`,
                    })
                    if (res === 'copied') copyText(cls.code, 'code')
                  }}
                  title="Chia sẻ lời mời vào lớp"
                >
                  <Share2 size={14} /> Chia sẻ
                </button>
                <button className="btn bg-white/15 px-3 py-1.5 text-white hover:bg-white/25 sm:ml-auto" onClick={() => setEditing(true)}>
                  <Pencil size={14} /> Sửa
                </button>
              </>
            )}
            {!isTeacher && (
              <button
                className="btn px-3 py-1.5 text-white/80 hover:bg-white/10 sm:ml-auto"
                onClick={() => {
                  if (!confirm('Rời khỏi lớp này?')) return
                  db.classes.update(cls.id, { studentIds: cls.studentIds.filter((x) => x !== me.id) })
                  nav('/classes')
                }}
              >
                Rời lớp
              </button>
            )}
          </div>
        </div>
        {showEmbed && cls.meetLink && isEmbeddableVideo(cls.meetLink) && (
          <div className="border-b border-slate-200 bg-slate-900">
            <iframe src={cls.meetLink} title="Phòng học trực tuyến" className="h-[460px] w-full" allow="camera; microphone; fullscreen; display-capture" />
          </div>
        )}
        <div className="flex gap-1 overflow-x-auto px-4" role="tablist">
          {tabs.map(([k, label]) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={`border-b-2 px-4 py-3 text-sm font-semibold whitespace-nowrap ${tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6">
        {tab === 'feed' && <Feed cls={cls} isTeacher={isTeacher} />}
        {tab === 'work' && <Work cls={cls} isTeacher={isTeacher} />}
        {tab === 'grades' && isTeacher && <Grades cls={cls} />}
        {tab === 'people' && <People cls={cls} isTeacher={isTeacher} />}
      </div>
      {isTeacher && <EditClass cls={cls} open={editing} onClose={() => setEditing(false)} />}
    </div>
  )
}

function Feed({ cls, isTeacher }: { cls: Classroom; isTeacher: boolean }) {
  const me = useMe()
  const msgs = db.messages.use().filter((m) => m.classId === cls.id)
  const users = db.users.use()
  const [text, setText] = useState('')
  const [announce, setAnnounce] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const announcements = msgs.filter((m) => m.kind === 'announcement').sort((a, b) => b.createdAt - a.createdAt)
  const chat = msgs.filter((m) => m.kind === 'chat').sort((a, b) => a.createdAt - b.createdAt)
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [chat.length])

  const post = (e: React.FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    db.messages.insert({ id: uid(), classId: cls.id, userId: me.id, text: text.trim(), kind: announce ? 'announcement' : 'chat', createdAt: Date.now() })
    setText('')
  }

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <section className="lg:col-span-2">
        <h2 className="mb-3 flex items-center gap-2 font-bold"><Megaphone size={18} /> Thông báo</h2>
        {announcements.length === 0 ? (
          <p className="card p-4 text-sm text-slate-500">Chưa có thông báo.</p>
        ) : (
          <div className="space-y-3">
            {announcements.map((m) => (
              <div key={m.id} className="card border-l-4 border-l-amber-400 p-4">
                <p className="text-sm whitespace-pre-wrap">{m.text}</p>
                <div className="mt-2 flex items-center text-xs text-slate-400">
                  {fmtDate(m.createdAt)}
                  {isTeacher && (
                    <button className="ml-auto hover:text-rose-600" onClick={() => db.messages.remove(m.id)} aria-label="Xoá thông báo"><Trash2 size={13} /></button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
      <section className="card flex h-[520px] flex-col lg:col-span-3">
        <h2 className="border-b border-slate-100 px-4 py-3 font-bold">Thảo luận lớp</h2>
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {chat.length === 0 && <p className="py-8 text-center text-sm text-slate-400">Hãy bắt đầu cuộc thảo luận 👋</p>}
          {chat.map((m) => {
            const u = users.find((x) => x.id === m.userId)
            const mine = m.userId === me.id
            return (
              <div key={m.id} className={`flex items-end gap-2 ${mine ? 'flex-row-reverse' : ''}`}>
                <Avatar name={u?.name ?? '?'} size={28} />
                <div className={`max-w-[75%] ${mine ? 'text-right' : ''}`}>
                  <p className="mb-0.5 text-xs text-slate-400">
                    {u?.name}{u?.id === cls.teacherId && ' · GV'} · {new Date(m.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                  </p>
                  <p className={`inline-block rounded-2xl px-3 py-2 text-left text-sm whitespace-pre-wrap ${mine ? 'bg-brand-600 text-white' : 'bg-slate-100'}`}>{m.text}</p>
                </div>
              </div>
            )
          })}
          <div ref={endRef} />
        </div>
        <form onSubmit={post} className="border-t border-slate-100 p-3">
          {isTeacher && (
            <label className="mb-2 flex items-center gap-2 text-xs text-slate-500">
              <input type="checkbox" checked={announce} onChange={(e) => setAnnounce(e.target.checked)} /> Đăng dưới dạng thông báo
            </label>
          )}
          <div className="flex gap-2">
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={announce ? 'Nội dung thông báo…' : 'Nhắn tin cho cả lớp…'} aria-label="Tin nhắn" />
            <button className="btn-primary px-3" disabled={!text.trim()} aria-label="Gửi"><Send size={16} /></button>
          </div>
        </form>
      </section>
    </div>
  )
}

function Work({ cls, isTeacher }: { cls: Classroom; isTeacher: boolean }) {
  const me = useMe()
  const assignments = db.assignments.use().filter((a) => a.classId === cls.id).sort((a, b) => b.createdAt - a.createdAt)
  const exams = db.exams.use()
  const subs = db.submissions.use()
  const users = db.users.use()
  const [open, setOpen] = useState(false)
  const [inspectId, setInspectId] = useState<string | null>(null)
  const myExams = exams.filter((e) => e.ownerId === me.id)
  const [pick, setPick] = useState({ examId: '', due: '' })

  const inspected = inspectId ? assignments.find((a) => a.id === inspectId) : undefined
  const inspectedSubs = inspected ? subs.filter((s) => s.assignmentId === inspected.id).sort((a, b) => b.submittedAt - a.submittedAt) : []

  return (
    <div>
      {isTeacher && (
        <div className="mb-4 flex justify-end">
          <button className="btn-primary" onClick={() => { setPick({ examId: myExams[0]?.id ?? '', due: '' }); setOpen(true) }}>
            <Plus size={16} /> Giao đề
          </button>
        </div>
      )}
      {assignments.length === 0 ? (
        <Empty icon={<Play />} title="Chưa có bài tập" desc={isTeacher ? 'Giao đề từ kho đề của bạn cho cả lớp.' : 'Giáo viên chưa giao bài.'} />
      ) : (
        <div className="card divide-y divide-slate-100">
          {assignments.map((a) => {
            const e = exams.find((x) => x.id === a.examId)
            const aSubs = subs.filter((s) => s.assignmentId === a.id)
            const mine = aSubs.find((s) => s.userId === me.id)
            const overdue = a.dueAt && a.dueAt < Date.now()
            return (
              <div key={a.id} className="flex flex-wrap items-center gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{e?.title ?? '(Đề đã bị xoá)'}</p>
                  <p className={`text-xs ${overdue ? 'text-rose-500' : 'text-slate-500'}`}>
                    {e?.questions.length} câu · {e?.durationMin} phút{a.dueAt ? ` · Hạn: ${fmtDate(a.dueAt)}` : ''}
                  </p>
                </div>
                {isTeacher ? (
                  <>
                    <button onClick={() => setInspectId(a.id)} className="chip bg-brand-50 px-3 py-1 text-brand-700 hover:bg-brand-100">
                      {new Set(aSubs.filter((s) => cls.studentIds.includes(s.userId)).map((s) => s.userId)).size}/{cls.studentIds.length} đã nộp
                    </button>
                    <button className="btn-danger p-2" aria-label="Huỷ giao bài" onClick={() => confirm('Huỷ giao bài này?') && db.assignments.remove(a.id)}><Trash2 size={15} /></button>
                  </>
                ) : mine ? (
                  <Link to={`/submissions/${mine.id}`} className="chip bg-emerald-50 px-3 py-1 text-sm text-emerald-700">Đã nộp · {mine.score}/{mine.maxScore}</Link>
                ) : (
                  e && <Link to={`/exams/${e.id}/take?assignment=${a.id}`} className="btn-primary px-3 py-1.5"><Play size={14} /> Làm bài</Link>
                )}
              </div>
            )
          })}
        </div>
      )}
      <Modal open={open} onClose={() => setOpen(false)} title="Giao đề cho lớp">
        {myExams.length === 0 ? (
          <div className="text-sm text-slate-600">
            Kho đề trống. <Link to="/exams/new?ai=1" className="font-semibold text-brand-600">Tạo đề ngay</Link>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              if (!pick.examId) return
              db.assignments.insert({ id: uid(), classId: cls.id, examId: pick.examId, dueAt: pick.due ? new Date(pick.due).getTime() : null, createdAt: Date.now() })
              const ex = exams.find((x) => x.id === pick.examId)
              db.messages.insert({ id: uid(), classId: cls.id, userId: me.id, kind: 'announcement', text: `📝 Bài mới: "${ex?.title}"${pick.due ? ` – hạn nộp ${fmtDate(new Date(pick.due).getTime())}` : ''}. Vào tab Bài tập để làm nhé!`, createdAt: Date.now() })
              setOpen(false)
            }}
          >
            <div>
              <label className="label" htmlFor="ex">Chọn đề</label>
              <select id="ex" className="input" value={pick.examId} onChange={(e) => setPick({ ...pick, examId: e.target.value })}>
                {myExams.map((e) => <option key={e.id} value={e.id}>{e.title} ({gradeLabel(e.grade)})</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="due">Hạn nộp (tuỳ chọn)</label>
              <input id="due" type="datetime-local" className="input" value={pick.due} onChange={(e) => setPick({ ...pick, due: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Huỷ</button>
              <button className="btn-primary">Giao bài</button>
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!inspected} onClose={() => setInspectId(null)} title={`Bài nộp – ${exams.find((e) => e.id === inspected?.examId)?.title ?? ''}`} wide>
        {cls.studentIds.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có học sinh trong lớp.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {cls.studentIds.map((sid) => {
              const stu = users.find((u) => u.id === sid)
              const sub = inspectedSubs.find((s) => s.userId === sid)
              return (
                <div key={sid} className="flex items-center gap-3 py-2.5">
                  <Avatar name={stu?.name ?? '?'} size={28} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{stu?.name ?? sid}</p>
                    <p className="text-xs text-slate-500">{sub ? `Nộp lúc ${fmtDate(sub.submittedAt)}` : 'Chưa nộp bài'}</p>
                  </div>
                  {sub ? (
                    <Link to={`/submissions/${sub.id}`} className="btn-outline px-3 py-1 text-xs">
                      {sub.score}/{sub.maxScore} · Xem & chấm
                    </Link>
                  ) : (
                    <span className="chip bg-slate-100 text-slate-400">Chưa nộp</span>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </Modal>
    </div>
  )
}

function Grades({ cls }: { cls: Classroom }) {
  const assignments = db.assignments.use().filter((a) => a.classId === cls.id).sort((a, b) => a.createdAt - b.createdAt)
  const subs = db.submissions.use()
  const users = db.users.use()
  const exams = db.exams.use()
  const students = users.filter((u) => cls.studentIds.includes(u.id))
  if (!assignments.length || !students.length) return <Empty icon={<Play />} title="Chưa có dữ liệu điểm" desc="Cần có học sinh và bài tập được giao." />

  function exportCsv() {
    const header = ['Học sinh', 'Email', ...assignments.map((a, i) => exams.find((e) => e.id === a.examId)?.title ?? `Bài ${i + 1}`), 'TB (/10)']
    const rows = students.map((u) => {
      const scores = assignments.map((a) => subs.filter((s) => s.assignmentId === a.id && s.userId === u.id).sort((x, y) => y.submittedAt - x.submittedAt)[0])
      const done = scores.filter(Boolean)
      const avg = done.length ? (done.reduce((s, x) => s + (x!.score / Math.max(x!.maxScore, 1)) * 10, 0) / done.length).toFixed(1) : ''
      return [u.name, u.email, ...scores.map((s) => (s ? `${s.score}/${s.maxScore}` : '')), avg]
    })
    exportCsvFile(`bang-diem-${cls.code}.csv`, header, rows)
  }

  return (
    <div>
      <div className="mb-3 flex justify-end">
        <button className="btn-outline px-3 py-1.5 text-xs" onClick={exportCsv}>
          <Download size={14} /> Xuất bảng điểm CSV
        </button>
      </div>
      <div className="card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs text-slate-500 uppercase">
            <tr>
              <th className="px-4 py-3">Học sinh</th>
              {assignments.map((a, i) => (
                <th key={a.id} className="px-4 py-3 whitespace-nowrap" title={exams.find((e) => e.id === a.examId)?.title}>Bài {i + 1}</th>
              ))}
              <th className="px-4 py-3">TB (/10)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((u) => {
              const scores = assignments.map((a) => subs.filter((s) => s.assignmentId === a.id && s.userId === u.id).sort((x, y) => y.submittedAt - x.submittedAt)[0])
              const done = scores.filter(Boolean)
              const avg = done.length ? (done.reduce((s, x) => s + (x!.score / Math.max(x!.maxScore, 1)) * 10, 0) / done.length).toFixed(1) : '–'
              return (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-medium whitespace-nowrap">{u.name}</td>
                  {scores.map((s, i) => (
                    <td key={i} className="px-4 py-3 tabular-nums">
                      {s ? <Link to={`/submissions/${s.id}`} className="text-brand-700 hover:underline">{s.score}/{s.maxScore}</Link> : <span className="text-slate-300">—</span>}
                    </td>
                  ))}
                  <td className="px-4 py-3 font-semibold tabular-nums">{avg}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function People({ cls, isTeacher }: { cls: Classroom; isTeacher: boolean }) {
  const users = db.users.use()
  const teacher = users.find((u) => u.id === cls.teacherId)
  const students = users.filter((u) => cls.studentIds.includes(u.id))
  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-2 text-sm font-semibold text-slate-500">Giáo viên</h3>
        <div className="card flex items-center gap-3 p-4">
          <Avatar name={teacher?.name ?? '?'} />
          <p className="font-medium">{teacher?.name}</p>
        </div>
      </section>
      <section>
        <h3 className="mb-2 text-sm font-semibold text-slate-500">Học sinh ({students.length})</h3>
        {students.length === 0 ? (
          <p className="card p-4 text-sm text-slate-500">Chưa có học sinh. Gửi mã lớp <b className="font-mono">{cls.code}</b> để học sinh tham gia.</p>
        ) : (
          <div className="card divide-y divide-slate-100">
            {students.map((u) => (
              <div key={u.id} className="flex items-center gap-3 p-3">
                <Avatar name={u.name} size={30} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{u.name}</p>
                  <p className="text-xs text-slate-500">{u.email}</p>
                </div>
                {isTeacher && (
                  <button
                    className="btn-danger p-2"
                    aria-label={`Xoá ${u.name} khỏi lớp`}
                    onClick={() => confirm(`Xoá ${u.name} khỏi lớp?`) && db.classes.update(cls.id, { studentIds: cls.studentIds.filter((x) => x !== u.id) })}
                  >
                    <UserMinus size={15} />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

function EditClass({ cls, open, onClose }: { cls: Classroom; open: boolean; onClose: () => void }) {
  const nav = useNavigate()
  const [f, setF] = useState({ name: cls.name, schedule: cls.schedule, meetLink: cls.meetLink, description: cls.description, isPublic: !!cls.isPublic })
  useEffect(() => {
    if (open) setF({ name: cls.name, schedule: cls.schedule, meetLink: cls.meetLink, description: cls.description, isPublic: !!cls.isPublic })
  }, [open, cls])
  return (
    <Modal open={open} onClose={onClose} title="Sửa thông tin lớp">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          db.classes.update(cls.id, { ...f, name: f.name.trim() || cls.name })
          onClose()
        }}
      >
        <div><label className="label" htmlFor="en">Tên lớp</label><input id="en" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label" htmlFor="es">Lịch học</label><input id="es" className="input" value={f.schedule} onChange={(e) => setF({ ...f, schedule: e.target.value })} /></div>
        <div>
          <label className="label" htmlFor="em">Link Google Meet / Zoom / Jitsi</label>
          <input id="em" type="url" className="input" value={f.meetLink} onChange={(e) => setF({ ...f, meetLink: e.target.value })} placeholder="https://meet.google.com/… hoặc https://meet.jit.si/…" />
          <p className="mt-1 text-xs text-slate-400">Link Jitsi Meet có thể nhúng trực tiếp ngay trong trang lớp học.</p>
        </div>
        <div><label className="label" htmlFor="ed">Mô tả</label><textarea id="ed" rows={2} className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={f.isPublic} onChange={(e) => setF({ ...f, isPublic: e.target.checked })} />
          Mở công khai cho người học tự do tự đăng ký
        </label>
        <div className="flex items-center gap-2">
          <button
            type="button"
            className="btn-danger"
            onClick={() => {
              if (!confirm('Xoá lớp này? Bài tập và tin nhắn của lớp sẽ bị xoá.')) return
              db.assignments.all().filter((a) => a.classId === cls.id).forEach((a) => db.assignments.remove(a.id))
              db.messages.all().filter((m) => m.classId === cls.id).forEach((m) => db.messages.remove(m.id))
              db.classes.remove(cls.id)
              nav('/classes')
            }}
          >
            <Trash2 size={15} /> Xoá lớp
          </button>
          <button type="button" className="btn-ghost ml-auto" onClick={onClose}>Huỷ</button>
          <button className="btn-primary">Lưu</button>
        </div>
      </form>
    </Modal>
  )
}
