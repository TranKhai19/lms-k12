import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Calendar, Globe, Lock, LogIn, Plus, Search, Users, Video } from 'lucide-react'
import { useMe } from '../lib/auth'
import { api, getBackendStatus, tokenStore } from '../lib/api'
import { db, uid } from '../lib/db'
import { GRADES, allowedBranchesFor, getSubject, gradeLabel, subjectsFor, subjectsForUser } from '../lib/curriculum'
import { Empty, Modal, PageHeader } from '../components/ui'

const genCode = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('')

export default function ClassesPage() {
  const me = useMe()
  const nav = useNavigate()
  const teacher = me.role === 'teacher'
  const all = db.classes.use()
  const myClasses = all.filter((c) => (teacher ? c.teacherId === me.id : c.studentIds.includes(me.id)))
  const publicClasses = all.filter((c) => c.isPublic && c.teacherId !== me.id && !c.studentIds.includes(me.id))

  const [tab, setTab] = useState<'mine' | 'discover'>(me.role === 'learner' && myClasses.length === 0 ? 'discover' : 'mine')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [form, setForm] = useState({
    name: '',
    grade: me.grade,
    subjectId: subjectsForUser(me, null, me.grade)[0]?.id ?? 'toan',
    schedule: '',
    meetLink: '',
    description: '',
    isPublic: true,
  })

  async function create(e: React.FormEvent) {
    e.preventDefault()
    if (!form.name.trim()) return setError('Vui lòng nhập tên lớp')
    let c = genCode()
    while (all.some((x) => x.code === c)) c = genCode()
    let remoteMeet = form.meetLink
    let remoteId: string | undefined
    if (getBackendStatus() === 'online' && tokenStore.get()) {
      try {
        const res = await api.createClassroom({
          name: form.name.trim(),
          grade: form.grade,
          subject: getSubject(form.subjectId)?.name ?? form.subjectId,
          schedule: form.schedule || undefined,
          description: form.description || undefined,
        })
        if (res.join_code) c = res.join_code
        if (res.meet_link) remoteMeet = res.meet_link
        if (res.id) remoteId = res.id
      } catch {
        /* fallback tạo lớp cục bộ */
      }
    }
    const cls = db.classes.insert({
      id: remoteId || uid(),
      teacherId: me.id,
      ...form,
      meetLink: remoteMeet,
      name: form.name.trim(),
      code: c,
      studentIds: [],
      createdAt: Date.now(),
    })
    setOpen(false)
    nav(`/classes/${cls.id}`)
  }

  async function joinByCode(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    const normalized = code.trim().toUpperCase()
    if (getBackendStatus() === 'online' && tokenStore.get()) {
      try {
        const remote = await api.joinClassroom(normalized)
        const existing = all.find((c) => c.id === remote.id || c.code === normalized)
        if (existing) {
          if (!existing.studentIds.includes(me.id)) db.classes.update(existing.id, { studentIds: [...existing.studentIds, me.id] })
          setCode('')
          nav(`/classes/${existing.id}`)
          return
        }
        const inserted = db.classes.insert({
          id: remote.id || uid(),
          teacherId: '',
          name: remote.name || `Lớp ${normalized}`,
          grade: remote.grade ?? me.grade,
          subjectId: 'toan',
          code: remote.join_code || normalized,
          meetLink: remote.meet_link || '',
          schedule: remote.schedule || '',
          description: remote.description || '',
          isPublic: false,
          studentIds: [me.id],
          createdAt: Date.now(),
        })
        setCode('')
        nav(`/classes/${inserted.id}`)
        return
      } catch (err) {
        // Nếu không tìm thấy trên backend, tiếp tục thử lớp cục bộ bên dưới
        if (!all.some((c) => c.code === normalized)) {
          return setError((err as Error).message || 'Không tìm thấy lớp với mã này')
        }
      }
    }
    const cls = all.find((c) => c.code === normalized)
    if (!cls) return setError('Không tìm thấy lớp với mã này')
    if (!cls.studentIds.includes(me.id)) db.classes.update(cls.id, { studentIds: [...cls.studentIds, me.id] })
    setCode('')
    nav(`/classes/${cls.id}`)
  }

  function enrollPublic(classId: string) {
    const cls = all.find((c) => c.id === classId)
    if (!cls) return
    if (!cls.studentIds.includes(me.id)) db.classes.update(cls.id, { studentIds: [...cls.studentIds, me.id] })
    nav(`/classes/${cls.id}`)
  }

  const filteredPublic = publicClasses.filter((c) => {
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    const sName = getSubject(c.subjectId)?.name.toLowerCase() ?? ''
    return c.name.toLowerCase().includes(q) || sName.includes(q) || c.description.toLowerCase().includes(q)
  })

  return (
    <div>
      <PageHeader
        title={teacher ? 'Lớp dạy thêm online' : me.role === 'learner' ? 'Lớp học mở & tham gia' : 'Lớp học của tôi'}
        desc={
          teacher
            ? 'Tạo lớp kín (mã mời) hoặc mở công khai cho người học tự do, giao đề và dạy qua Google Meet / Zoom / Jitsi.'
            : 'Nhập mã lớp của giáo viên hoặc đăng ký ngay các lớp dạy thêm mở công khai.'
        }
        actions={
          teacher && (
            <button
              className="btn-primary"
              onClick={() => {
                setError('')
                setOpen(true)
              }}
            >
              <Plus size={16} /> Tạo lớp mới
            </button>
          )
        }
      />

      {!teacher && (
        <>
          <form onSubmit={joinByCode} className="card mb-5 flex flex-wrap items-end gap-3 p-4">
            <div className="min-w-48 flex-1">
              <label className="label" htmlFor="code">Tham gia nhanh bằng mã lớp</label>
              <input id="code" className="input font-mono tracking-widest uppercase" value={code} onChange={(e) => setCode(e.target.value)} placeholder="VD: TOAN9A" maxLength={8} />
            </div>
            <button className="btn-primary" disabled={!code.trim()}>
              <LogIn size={16} /> Tham gia
            </button>
            {error && <p role="alert" className="w-full text-sm text-rose-600">{error}</p>}
          </form>

          <div className="mb-5 flex gap-1 border-b border-slate-200" role="tablist">
            <button
              role="tab"
              aria-selected={tab === 'mine'}
              onClick={() => setTab('mine')}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === 'mine' ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
            >
              Lớp của tôi ({myClasses.length})
            </button>
            <button
              role="tab"
              aria-selected={tab === 'discover'}
              onClick={() => setTab('discover')}
              className={`-mb-px border-b-2 px-4 py-2 text-sm font-semibold ${tab === 'discover' ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500 hover:text-slate-700'}`}
            >
              Khám phá lớp công khai ({publicClasses.length})
            </button>
          </div>
        </>
      )}

      {(teacher || tab === 'mine') &&
        (myClasses.length === 0 ? (
          <Empty
            icon={<Users />}
            title={teacher ? 'Chưa có lớp nào' : 'Chưa tham gia lớp nào'}
            desc={teacher ? 'Tạo lớp đầu tiên và gửi mã lớp hoặc bật chế độ công khai.' : 'Nhập mã TOAN9A hoặc chuyển sang tab "Khám phá lớp công khai" để đăng ký 1 chạm.'}
            action={!teacher && publicClasses.length > 0 && <button className="btn-primary" onClick={() => setTab('discover')}>Xem lớp công khai</button>}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {myClasses.map((c) => {
              const subj = getSubject(c.subjectId)
              const teacherUser = db.users.get(c.teacherId)
              return (
                <Link key={c.id} to={`/classes/${c.id}`} className="card group overflow-hidden transition hover:-translate-y-0.5 hover:shadow-md">
                  <div className="bg-gradient-to-br from-brand-600 to-indigo-600 p-4 text-white">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-2xl">{subj?.emoji}</p>
                      <span className="chip bg-white/15 text-white">
                        {c.isPublic ? <><Globe size={11} /> Công khai</> : <><Lock size={11} /> Kín</>}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 font-bold">{c.name}</p>
                    <p className="text-sm text-white/75">{subj?.name} · {gradeLabel(c.grade)}</p>
                  </div>
                  <div className="space-y-1.5 p-4 text-sm text-slate-600">
                    {!teacher && <p>👩‍🏫 {teacherUser?.name}</p>}
                    <p className="flex items-center gap-2"><Users size={14} /> {c.studentIds.length} học viên {teacher && <span className="chip ml-auto bg-slate-100 font-mono">{c.code}</span>}</p>
                    {c.schedule && <p className="flex items-center gap-2"><Calendar size={14} /> {c.schedule}</p>}
                    {c.meetLink && <p className="flex items-center gap-2 text-emerald-700"><Video size={14} /> Có phòng học trực tuyến</p>}
                  </div>
                </Link>
              )
            })}
          </div>
        ))}

      {!teacher && tab === 'discover' && (
        <div>
          <div className="relative mb-4 max-w-md">
            <Search size={15} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400" />
            <input className="input pl-9" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm lớp công khai theo tên, môn…" aria-label="Tìm lớp công khai" />
          </div>
          {filteredPublic.length === 0 ? (
            <Empty icon={<Globe />} title="Không có lớp công khai mới" desc="Bạn đã tham gia hết các lớp công khai hiện có hoặc chưa có lớp khớp từ khoá." />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {filteredPublic.map((c) => {
                const subj = getSubject(c.subjectId)
                const teacherUser = db.users.get(c.teacherId)
                return (
                  <div key={c.id} className="card flex flex-col overflow-hidden">
                    <div className="bg-gradient-to-br from-emerald-600 to-teal-600 p-4 text-white">
                      <div className="flex items-center justify-between">
                        <span className="text-2xl">{subj?.emoji}</span>
                        <span className="chip bg-white/15 text-white"><Globe size={11} /> Mở công khai</span>
                      </div>
                      <p className="mt-1 line-clamp-2 font-bold">{c.name}</p>
                      <p className="text-sm text-white/80">{subj?.name} · {gradeLabel(c.grade)}</p>
                    </div>
                    <div className="flex flex-1 flex-col gap-1.5 p-4 text-sm text-slate-600">
                      <p>👩‍🏫 {teacherUser?.name}</p>
                      {c.description && <p className="line-clamp-2 text-xs text-slate-500">{c.description}</p>}
                      {c.schedule && <p className="flex items-center gap-2 text-xs"><Calendar size={13} /> {c.schedule}</p>}
                      <div className="mt-auto flex items-center justify-between pt-3">
                        <span className="text-xs text-slate-400">{c.studentIds.length} học viên</span>
                        <button className="btn-primary px-3 py-1.5 text-xs" onClick={() => enrollPublic(c.id)}>
                          <LogIn size={14} /> Đăng ký tham gia
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Tạo lớp dạy thêm" wide>
        <form onSubmit={create} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label" htmlFor="cn">Tên lớp</label>
            <input id="cn" className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="VD: Toán 9 – Ôn thi vào 10" autoFocus />
          </div>
          <div>
            <label className="label" htmlFor="cg">Lớp / Cấp</label>
            <select
              id="cg"
              className="input"
              value={form.grade}
              onChange={(e) => {
                const g = +e.target.value
                setForm({ ...form, grade: g, subjectId: subjectsForUser(me, null, g)[0]?.id ?? 'toan' })
              }}
            >
              <option value={0}>Tự do / Liên cấp</option>
              {GRADES.map((g) => <option key={g} value={g}>Lớp {g}</option>)}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="cs">Môn</label>
            <select id="cs" className="input" value={form.subjectId} onChange={(e) => setForm({ ...form, subjectId: e.target.value })}>
              {allowedBranchesFor(me).map((b) => (
                <optgroup key={b.id} label={b.name}>
                  {subjectsFor(b.id, form.grade).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="sch">Lịch học</label>
            <input id="sch" className="input" value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} placeholder="VD: T3 & T5, 19:30–21:00" />
          </div>
          <div>
            <label className="label" htmlFor="ml">Link Google Meet / Zoom / Jitsi</label>
            <input id="ml" type="url" className="input" value={form.meetLink} onChange={(e) => setForm({ ...form, meetLink: e.target.value })} placeholder="https://meet.google.com/…" />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="desc">Mô tả</label>
            <textarea id="desc" className="input" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
            <input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
            Mở công khai cho học sinh & người học tự do tự đăng ký (không cần mã mời)
          </label>
          {error && <p role="alert" className="text-sm text-rose-600 sm:col-span-2">{error}</p>}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>Huỷ</button>
            <button className="btn-primary">Tạo lớp</button>
          </div>
        </form>
      </Modal>
    </div>
  )
}
