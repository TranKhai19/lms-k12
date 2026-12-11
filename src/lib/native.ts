/**
 * Cầu nối Native (Capacitor iOS / Android) & Web / PWA.
 * Tất cả tính năng (Camera, Share Sheet, Haptics, Nút Back Android, StatusBar)
 * đều có fallback mượt mà trên trình duyệt web thường.
 */
import { Capacitor } from '@capacitor/core'
import { App as CapApp } from '@capacitor/app'
import { Camera, CameraResultType, CameraSource } from '@capacitor/camera'
import { Share } from '@capacitor/share'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'
import { Haptics, ImpactStyle } from '@capacitor/haptics'

export const isNative = () => Capacitor.isNativePlatform()
export const getPlatform = () => Capacitor.getPlatform() // 'ios' | 'android' | 'web'

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
  )
}

/** Khởi tạo cấu hình native khi app mở (StatusBar, SplashScreen, nút Back Android). */
export function initNativeApp(onBack: () => boolean) {
  if (!isNative()) return () => {}

  StatusBar.setStyle({ style: Style.Light }).catch(() => {})
  if (getPlatform() === 'android') {
    StatusBar.setBackgroundColor({ color: '#ffffff' }).catch(() => {})
  }
  SplashScreen.hide().catch(() => {})

  const handlePromise = CapApp.addListener('backButton', ({ canGoBack }) => {
    const handled = onBack()
    if (!handled && !canGoBack) {
      CapApp.exitApp().catch(() => {})
    }
  })

  return () => {
    handlePromise.then((h) => h.remove()).catch(() => {})
  }
}

/** Rung phản hồi nhẹ khi chạm nút trên app điện thoại. */
export function hapticTap() {
  if (!isNative()) return
  Haptics.impact({ style: ImpactStyle.Light }).catch(() => {})
}

/** Nén File ảnh trên Web sang JPEG dataURL (< 1280px) để gửi Gemini nhanh & tiết kiệm bộ nhớ. */
export async function compressImageFile(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Không đọc được ảnh'))
    reader.onload = () => {
      const img = new Image()
      img.onerror = () => reject(new Error('Ảnh không hợp lệ'))
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.8))
      }
      img.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}

/**
 * Chụp ảnh trực tiếp từ Camera hoặc chọn từ Thư viện ảnh.
 * - Trên iOS / Android (Capacitor): mở hộp thoại Camera native.
 * - Trên Web / PWA: mở trình chụp ảnh / chọn ảnh của trình duyệt.
 */
export async function capturePhoto(source: 'prompt' | 'camera' | 'photos' = 'prompt'): Promise<string | null> {
  if (isNative()) {
    try {
      const camSource =
        source === 'camera'
          ? CameraSource.Camera
          : source === 'photos'
            ? CameraSource.Photos
            : CameraSource.Prompt
      const photo = await Camera.getPhoto({
        quality: 82,
        width: 1280,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: camSource,
        promptLabelHeader: 'Chọn ảnh bài tập / đề thi',
        promptLabelPhoto: 'Chọn từ Thư viện ảnh',
        promptLabelPicture: 'Chụp ảnh bằng Camera',
        promptLabelCancel: 'Huỷ',
      })
      return photo.dataUrl ?? null
    } catch (e) {
      const msg = (e as Error)?.message ?? ''
      if (/cancel/i.test(msg)) return null
      throw new Error('Không mở được Camera: ' + msg)
    }
  }

  // Fallback Web / PWA (bắt cả sự kiện cancel để Promise không bao giờ treo)
  return new Promise((resolve, reject) => {
    let settled = false
    const finish = (val: string | null) => {
      if (settled) return
      settled = true
      window.removeEventListener('focus', onFocus)
      resolve(val)
    }
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*'
    if (source === 'camera') input.capture = 'environment'
    const onFocus = () => {
      setTimeout(() => {
        if (!settled && !input.files?.length) finish(null)
      }, 400)
    }
    input.addEventListener('cancel', () => finish(null))
    input.onchange = async () => {
      const file = input.files?.[0]
      if (!file) return finish(null)
      settled = true
      window.removeEventListener('focus', onFocus)
      try {
        resolve(await compressImageFile(file))
      } catch (err) {
        reject(err)
      }
    }
    window.addEventListener('focus', onFocus, { once: true })
    input.click()
  })
}

/**
 * Chia sẻ nội dung (đề thi, mã lớp, kết quả làm bài) bằng Share Sheet điện thoại.
 * Trả về 'shared' | 'copied' | 'cancelled'.
 */
export async function shareContent(opts: { title: string; text: string; url?: string }): Promise<'shared' | 'copied' | 'cancelled'> {
  if (isNative()) {
    try {
      await Share.share({
        title: opts.title,
        text: opts.text,
        url: opts.url,
        dialogTitle: opts.title,
      })
      return 'shared'
    } catch (e) {
      if (/cancel/i.test((e as Error)?.message ?? '')) return 'cancelled'
    }
  }
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: opts.title, text: opts.text, url: opts.url })
      return 'shared'
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return 'cancelled'
    }
  }
  const combined = [opts.title, opts.text, opts.url].filter(Boolean).join('\n')
  try {
    await navigator.clipboard?.writeText(combined)
    return 'copied'
  } catch {
    return 'cancelled'
  }
}

// ---------- Sự kiện cài đặt PWA (beforeinstallprompt) ----------
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredInstallPrompt: BeforeInstallPromptEvent | null = null
const pwaListeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredInstallPrompt = e as BeforeInstallPromptEvent
    pwaListeners.forEach((l) => l())
  })
  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null
    pwaListeners.forEach((l) => l())
  })
}

export function getInstallPrompt() {
  return deferredInstallPrompt
}

export function subscribeInstallPrompt(cb: () => void) {
  pwaListeners.add(cb)
  return () => {
    pwaListeners.delete(cb)
  }
}

export async function triggerPwaInstall(): Promise<boolean> {
  if (!deferredInstallPrompt) return false
  await deferredInstallPrompt.prompt()
  const { outcome } = await deferredInstallPrompt.userChoice
  deferredInstallPrompt = null
  pwaListeners.forEach((l) => l())
  return outcome === 'accepted'
}
