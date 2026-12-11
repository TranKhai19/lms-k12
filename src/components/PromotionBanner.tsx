import { Link } from 'react-router-dom'
import { History, PartyPopper, RotateCcw, X } from 'lucide-react'
import { useAuth, useMe } from '../lib/auth'
import { formatSchoolYear, revertLastPromotion } from '../lib/academic'

export default function PromotionBanner() {
  const me = useMe()
  const { updateMe } = useAuth()
  const notice = me.lastPromotionNotice
  if (!notice) return null

  return (
    <div className="card flex flex-wrap items-center gap-4 border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white shadow-sm">
        <PartyPopper size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-emerald-950">
          {notice.graduated
            ? `Chúc mừng tốt nghiệp THPT (Năm học ${formatSchoolYear(notice.fromYear)})!`
            : `Chào năm học mới ${formatSchoolYear(notice.toYear)}! Tự động nâng từ Lớp ${notice.fromGrade} → Lớp ${notice.toGrade}`}
        </p>
        <p className="mt-0.5 text-xs text-emerald-800">
          {notice.graduated
            ? 'Tài khoản đã tự động chuyển sang Không gian Người học tự do để tiếp tục ôn thi / tự học. Toàn bộ lịch sử học tập phổ thông vẫn được giữ nguyên.'
            : `Toàn bộ bài đã giải, điểm số và cuộc hỏi đáp Lớp ${notice.fromGrade} vẫn được lưu giữ nguyên vẹn trong Hồ sơ các năm học.`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/history" className="btn-outline border-emerald-300 bg-white px-3 py-1.5 text-xs text-emerald-800">
          <History size={14} /> Xem hồ sơ năm cũ
        </Link>
        <button
          className="btn-ghost px-2.5 py-1.5 text-xs text-slate-600"
          title="Dùng nếu học lại lớp cũ"
          onClick={() => {
            if (!confirm(`Hoàn tác và giữ nguyên Lớp ${notice.fromGrade} trong năm học ${formatSchoolYear(notice.toYear)}?`)) return
            revertLastPromotion(me)
          }}
        >
          <RotateCcw size={13} /> Giữ lớp {notice.fromGrade}
        </button>
        <button
          className="btn-ghost p-1.5 text-slate-500"
          aria-label="Đóng thông báo nâng lớp"
          onClick={() => updateMe({ lastPromotionNotice: undefined })}
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}
