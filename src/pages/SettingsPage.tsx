import { useEffect, useState, useSyncExternalStore } from 'react'
import { Check, Download, ExternalLink, KeyRound, Loader2, RotateCcw, Server, Smartphone } from 'lucide-react'
import { useAuth, useMe } from '../lib/auth'
import { checkBackendHealth, getApiBase, useBackendStatus } from '../lib/api'
import { resetDemoData, settings } from '../lib/db'
import { BOOK_SERIES, LEARNING_GOALS, allowedBranchesFor, getBranch, type BookSeries } from '../lib/curriculum'
import { generateJSON } from '../lib/gemini'
import { getInstallPrompt, getPlatform, isNative, isStandalonePwa, subscribeInstallPrompt, triggerPwaInstall } from '../lib/native'
import { ROLE_LABELS } from '../lib/types'
import { PageHeader } from '../components/ui'

export default function SettingsPage() {
  const me = useMe()
  const { updateMe } = useAuth()
  const s = settings.use()
  const backendStatus = useBackendStatus()
  const installPrompt = useSyncExternalStore(subscribeInstallPrompt, getInstallPrompt)
  const [apiUrl, setApiUrl] = useState(s.apiBaseUrl || getApiBase())
  const [backendChecking, setBackendChecking] = useState(false)
  const [backendMsg, setBackendMsg] = useState<{ ok: boolean; msg: string } | null>(null)
  const [key, setKey] = useState(s.apiKey)
  const [model, setModel] = useState(s.model)
  const [profile, setProfile] = useState({ name: me.name, bookSeries: me.bookSeries, learningGoal: me.learningGoal ?? LEARNING_GOALS[0] })
  const [status, setStatus] = useState<{ ok: boolean; msg: string } | null>(null)
  const [testing, setTesting] = useState(false)
  const [saved, setSaved] = useState(false)

  // Đồng bộ lại form khi người dùng đổi tài khoản hoặc đổi mục tiêu từ thanh điều hướng
  useEffect(() => {
    setProfile({ name: me.name, bookSeries: me.bookSeries, learningGoal: me.learningGoal ?? LEARNING_GOALS[0] })
    setSaved(false)
  }, [me.id, me.name, me.bookSeries, me.learningGoal])

  useEffect(() => {
    setKey(s.apiKey)
    setModel(s.model)
  }, [s.apiKey, s.model])

  async function saveBackendUrl(e: React.FormEvent) {
    e.preventDefault()
    const clean = apiUrl.trim().replace(/\/+$/, '')
    settings.set({ apiBaseUrl: clean })
    setBackendChecking(true)
    setBackendMsg(null)
    const ok = await checkBackendHealth(3500)
    setBackendChecking(false)
    setBackendMsg(
      ok
        ? { ok: true, msg: `Kết nối Backend FastAPI thành công (${clean || getApiBase()}/health -> ok)!` }
        : { ok: false, msg: `Không thể kết nối tới ${clean || getApiBase()}/health. Hãy kiểm tra Backend đã chạy chưa.` },
    )
  }

  async function saveKey(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = key.trim()
    settings.set({ apiKey: trimmed, model: model.trim() || 'gemini-2.5-flash' })
    if (!trimmed) {
      setStatus({ ok: true, msg: 'Đã xoá API key. Hệ thống chuyển sang chế độ Fallback theo khối + RAG.' })
      return
    }
    setTesting(true)
    setStatus(null)
    try {
      await generateJSON('Trả về {"ok": true}', { type: 'OBJECT', properties: { ok: { type: 'BOOLEAN' } } })
      setStatus({ ok: true, msg: 'Kết nối Gemini thành công!' })
    } catch (err) {
      setStatus({ ok: false, msg: (err as Error).message })
    } finally {
      setTesting(false)
    }
  }

  const native = isNative()
  const pwa = isStandalonePwa()

  return (
    <div className="max-w-2xl">
      <PageHeader title="Cài đặt" />

      {/* Phiên bản App / Cài đặt PWA */}
      <div className="card mb-6 flex flex-wrap items-center gap-4 border-brand-200/80 bg-gradient-to-r from-brand-50/70 to-indigo-50/60 p-5">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-600 text-white shadow-sm">
          <Smartphone size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-[#0f2d6b]">
            {native
              ? `Ứng dụng Tự Học Thông Minh (${getPlatform().toUpperCase()} Native)`
              : pwa
                ? 'Đang chạy ở chế độ Ứng dụng (PWA)'
                : 'Cài đặt ứng dụng Tự Học Thông Minh lên điện thoại'}
          </p>
          <p className="mt-0.5 text-xs text-slate-600">
            {native || pwa
              ? 'Đã hỗ trợ toàn màn hình, thanh điều hướng di động, chụp ảnh đề bài và chia sẻ trực tiếp.'
              : 'Trên iPhone/Safari: bấm nút Chia sẻ (↑) → "Thêm vào MH chính". Trên Android/Chrome: bấm Cài đặt ứng dụng.'}
          </p>
        </div>
        {!native && !pwa && installPrompt && (
          <button className="btn-primary" onClick={() => triggerPwaInstall()}>
            <Download size={16} /> Cài ứng dụng
          </button>
        )}
      </div>

      <form onSubmit={saveBackendUrl} className="card mb-6 space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-bold"><Server size={18} /> Kết nối Backend FastAPI</h2>
          <span
            className={`chip ${
              backendStatus === 'online'
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                : backendStatus === 'checking'
                  ? 'bg-slate-100 text-slate-500'
                  : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
            }`}
          >
            {backendStatus === 'online' ? 'Đã kết nối' : backendStatus === 'checking' ? 'Đang kiểm tra…' : 'Chưa kết nối (Fallback cục bộ)'}
          </span>
        </div>
        <div>
          <label className="label" htmlFor="api-url">URL Backend (VITE_API_BASE_URL)</label>
          <input
            id="api-url"
            type="url"
            className="input font-mono"
            value={apiUrl}
            onChange={(e) => setApiUrl(e.target.value)}
            placeholder="http://localhost:8000"
          />
          <a href={`${(apiUrl || getApiBase()).replace(/\/+$/, '')}/docs`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
            Mở Swagger UI (/docs) <ExternalLink size={12} />
          </a>
        </div>
        {backendMsg && (
          <p role="status" className={`rounded-xl px-3 py-2 text-sm ${backendMsg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {backendMsg.msg}
          </p>
        )}
        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={backendChecking}>
            {backendChecking && <Loader2 size={16} className="animate-spin" />} Lưu & kiểm tra /health
          </button>
          <p className="text-xs text-slate-500">Xác thực bằng JWT Bearer Token (`edu_access_token`).</p>
        </div>
      </form>

      <form onSubmit={saveKey} className="card space-y-4 p-5">
        <h2 className="flex items-center gap-2 font-bold"><KeyRound size={18} /> Kết nối Gemini AI</h2>
        <div>
          <label className="label" htmlFor="key">Gemini API key</label>
          <input id="key" type="password" className="input font-mono" value={key} onChange={(e) => setKey(e.target.value)} placeholder="AIza…" autoComplete="off" />
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:underline">
            Lấy API key miễn phí tại Google AI Studio <ExternalLink size={12} />
          </a>
        </div>
        <div>
          <label className="label" htmlFor="model">Model</label>
          <input id="model" className="input font-mono" value={model} onChange={(e) => setModel(e.target.value)} list="models" />
          <datalist id="models">
            <option value="gemini-2.5-flash" />
            <option value="gemini-2.5-pro" />
            <option value="gemini-2.5-flash-lite" />
          </datalist>
        </div>
        {status && <p role="status" className={`rounded-xl px-3 py-2 text-sm ${status.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{status.msg}</p>}
        <div className="flex items-center gap-3">
          <button className="btn-primary" disabled={testing || (!key.trim() && !s.apiKey)}>
            {testing && <Loader2 size={16} className="animate-spin" />} {key.trim() ? 'Lưu & kiểm tra' : 'Xoá API key'}
          </button>
          <p className="text-xs text-slate-500">Key chỉ lưu trong thiết bị này.</p>
        </div>
      </form>

      <form
        className="card mt-6 space-y-4 p-5"
        onSubmit={(e) => {
          e.preventDefault()
          updateMe({ name: profile.name.trim() || me.name, bookSeries: profile.bookSeries, learningGoal: me.role === 'learner' ? profile.learningGoal : me.learningGoal })
          setSaved(true)
          setTimeout(() => setSaved(false), 1500)
        }}
      >
        <h2 className="font-bold">Hồ sơ</h2>
        <div>
          <label className="label" htmlFor="pn">Họ và tên</label>
          <input id="pn" className="input" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
        </div>
        <div>
          <label className="label" htmlFor="pb">Bộ sách giáo khoa đang dùng</label>
          <select id="pb" className="input" value={profile.bookSeries} onChange={(e) => setProfile({ ...profile, bookSeries: e.target.value as BookSeries })}>
            {BOOK_SERIES.map((b) => <option key={b}>{b}</option>)}
          </select>
        </div>
        {me.role === 'learner' && (
          <div>
            <label className="label" htmlFor="pg">Mục tiêu tự học</label>
            <select id="pg" className="input" value={profile.learningGoal} onChange={(e) => setProfile({ ...profile, learningGoal: e.target.value })}>
              {LEARNING_GOALS.map((g) => <option key={g}>{g}</option>)}
            </select>
          </div>
        )}
        {me.role === 'teacher' && (
          <div className="rounded-2xl border border-[#dcebff] bg-[#f6faff] px-4 py-3 text-sm">
            <p className="font-semibold text-[#0f2d6b]">
              Khối giảng dạy: {getBranch(me.teachingBranch ?? 'tu-nhien').name}
            </p>
            <p className="mt-0.5 text-xs text-[#4b6488]">
              Phạm vi truy cập được cấp: {allowedBranchesFor(me).map((b) => b.name).join(' + ')}.
            </p>
          </div>
        )}
        <p className="text-sm text-slate-500">Email: {me.email} · Vai trò: {ROLE_LABELS[me.role]} · Đổi cấp / chế độ học nhanh ở thanh trên cùng.</p>
        <button className="btn-primary">{saved ? <><Check size={16} /> Đã lưu</> : 'Lưu hồ sơ'}</button>
      </form>

      <div className="card mt-6 flex flex-wrap items-center gap-3 p-5">
        <div className="min-w-0 flex-1">
          <h2 className="font-bold">Dữ liệu demo cục bộ</h2>
          <p className="text-xs text-slate-500">Khôi phục lại tài khoản, đề mẫu và lớp mẫu mặc định (vẫn giữ nguyên API key).</p>
        </div>
        <button
          type="button"
          className="btn-danger border border-rose-200"
          onClick={() => confirm('Khởi tạo lại toàn bộ dữ liệu demo (giữ nguyên API key)?') && resetDemoData()}
        >
          <RotateCcw size={15} /> Khởi tạo lại
        </button>
      </div>
    </div>
  )
}
