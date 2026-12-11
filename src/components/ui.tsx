import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import remarkGfm from 'remark-gfm'
import rehypeKatex from 'rehype-katex'
import { AlertCircle, Atom, BookOpen, CheckCircle2, Info, Languages, X } from 'lucide-react'
import { normalizeMath } from '../lib/math'
import type { BranchId } from '../lib/curriculum'
import { dismiss, useToasts } from '../lib/toast'

const KATEX_OPTIONS = {
  strict: false,
  throwOnError: false,
  errorColor: '#64748b',
  macros: {
    '\\R': '\\mathbb{R}',
    '\\N': '\\mathbb{N}',
    '\\Z': '\\mathbb{Z}',
    '\\Q': '\\mathbb{Q}',
    '\\degree': '^\\circ',
  },
}

const REMARK_PLUGINS = [remarkGfm, remarkMath]
const REHYPE_PLUGINS: [typeof rehypeKatex, typeof KATEX_OPTIONS][] = [[rehypeKatex, KATEX_OPTIONS]]

export function Markdown({ children, className = '' }: { children: string; className?: string }) {
  const content = useMemo(() => normalizeMath(children), [children])
  return (
    <div className={`prose prose-slate max-w-none prose-p:my-2 prose-pre:bg-slate-900 prose-headings:font-semibold prose-li:my-0.5 prose-blockquote:not-italic prose-blockquote:border-l-amber-400 prose-blockquote:bg-amber-50/70 prose-blockquote:rounded-r-xl prose-blockquote:py-1.5 prose-blockquote:px-3.5 [&_blockquote_p:first-of-type]:before:content-none [&_blockquote_p:last-of-type]:after:content-none ${className}`}>
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={REHYPE_PLUGINS}>
        {content}
      </ReactMarkdown>
    </div>
  )
}

/** Hiển thị văn bản ngắn có công thức (inline), giữ cỡ chữ tự nhiên theo ngữ cảnh. */
export function MathText({ children, className = '' }: { children: string; className?: string }) {
  const content = useMemo(() => normalizeMath(children), [children])
  return (
    <div className={`math-inline max-w-none leading-relaxed [&>p]:my-0 [&>p]:inline ${className}`}>
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} rehypePlugins={REHYPE_PLUGINS}>
        {content}
      </ReactMarkdown>
    </div>
  )
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-[#0f2d6b]/35 p-4 pt-[8vh] backdrop-blur-sm" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`card w-full ${wide ? 'max-w-2xl' : 'max-w-md'} p-6 shadow-2xl`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#0f2d6b]">{title}</h2>
          <button className="btn-ghost -mr-2 p-2" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

export function Empty({ icon, title, desc, action }: { icon: ReactNode; title: string; desc?: string; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-3 grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">{icon}</div>
      <p className="font-bold text-[#0f2d6b]">{title}</p>
      {desc && <p className="mt-1 max-w-sm text-sm text-[#4b6488]">{desc}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, desc, actions }: { title: string; desc?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-[#0f2d6b]">{title}</h1>
        {desc && <p className="mt-1 text-sm text-[#4b6488]">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Dropdown({ trigger, children, align = 'left' }: { trigger: (open: boolean) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const h = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false)
    }
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', h)
    document.addEventListener('keydown', k)
    return () => {
      document.removeEventListener('mousedown', h)
      document.removeEventListener('keydown', k)
    }
  }, [open])
  return (
    <div className="relative" ref={ref}>
      <div onClick={() => setOpen((o) => !o)}>{trigger(open)}</div>
      {open && (
        <div className={`card absolute z-40 mt-2 min-w-64 p-1.5 shadow-lg ${align === 'right' ? 'right-0' : 'left-0'}`}>{children(() => setOpen(false))}</div>
      )}
    </div>
  )
}

export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const colors = ['bg-rose-500', 'bg-amber-500', 'bg-emerald-500', 'bg-sky-500', 'bg-violet-500', 'bg-pink-500', 'bg-teal-500']
  const c = colors[[...name].reduce((s, ch) => s + ch.charCodeAt(0), 0) % colors.length]
  return (
    <span className={`grid shrink-0 place-items-center rounded-full font-semibold text-white ${c}`} style={{ width: size, height: size, fontSize: size * 0.42 }}>
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}

export function BranchIcon({
  branch,
  size = 18,
  active = false,
  box = false,
}: {
  branch: BranchId
  size?: number
  active?: boolean
  box?: boolean
}) {
  const Icon = branch === 'ngoai-ngu' ? Languages : branch === 'tu-nhien' ? Atom : BookOpen
  if (!box) {
    const color = active
      ? 'text-white'
      : branch === 'ngoai-ngu'
        ? 'text-violet-600'
        : branch === 'tu-nhien'
          ? 'text-brand-600'
          : 'text-amber-600'
    return <Icon size={size} className={`shrink-0 ${color}`} />
  }
  const boxCls =
    branch === 'ngoai-ngu'
      ? 'bg-violet-100/90 text-violet-700'
      : branch === 'tu-nhien'
        ? 'bg-brand-100/90 text-brand-700'
        : 'bg-amber-100/90 text-amber-700'
  return (
    <span className={`grid shrink-0 place-items-center rounded-2xl ${boxCls}`} style={{ width: size * 2, height: size * 2 }}>
      <Icon size={size} />
    </span>
  )
}

export function Toaster() {
  const items = useToasts()
  if (items.length === 0) return null
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-20 left-4 z-[60] flex flex-col items-center gap-2 sm:top-5 sm:right-5 sm:bottom-auto sm:left-auto sm:items-end"
    >
      {items.map((t) => (
        <div
          key={t.id}
          className={`page-enter pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-2xl border px-4 py-2.5 text-sm font-semibold shadow-lg backdrop-blur ${
            t.kind === 'success'
              ? 'border-emerald-200 bg-emerald-50/95 text-emerald-900'
              : t.kind === 'error'
                ? 'border-rose-200 bg-rose-50/95 text-rose-900'
                : 'border-brand-200 bg-white/95 text-[#0f2d6b]'
          }`}
        >
          {t.kind === 'success' ? (
            <CheckCircle2 size={17} className="shrink-0 text-emerald-600" />
          ) : t.kind === 'error' ? (
            <AlertCircle size={17} className="shrink-0 text-rose-600" />
          ) : (
            <Info size={17} className="shrink-0 text-brand-600" />
          )}
          <span className="flex-1">{t.message}</span>
          <button type="button" onClick={() => dismiss(t.id)} aria-label="Đóng thông báo" className="opacity-60 hover:opacity-100">
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}

export const fmtDate = (t: number) => new Date(t).toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' })
