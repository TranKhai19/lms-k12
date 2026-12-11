export function BrandLogoMark({ className = 'size-10' }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 96" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="thtm-cap" x1="16" y1="8" x2="104" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E73F5" />
          <stop offset="100%" stopColor="#12388A" />
        </linearGradient>
        <linearGradient id="thtm-book" x1="10" y1="62" x2="110" y2="92" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1890FF" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      {/* Open book cover */}
      <path
        d="M12 72C30 63 48 66 60 77C72 66 90 63 108 72V84C90 76 72 79 60 89C48 79 30 76 12 84V72Z"
        fill="url(#thtm-book)"
      />
      {/* Open book pages */}
      <path
        d="M18 63C34 56 49 59 60 69C71 59 86 56 102 63V73C86 67 71 70 60 79C49 70 34 67 18 73V63Z"
        fill="#FFFFFF"
      />
      {/* Cap mortarboard */}
      <path d="M60 8L108 29L60 50L12 29L60 8Z" fill="url(#thtm-cap)" />
      {/* Cap base */}
      <path d="M32 39V54C32 60 45 66 60 66C75 66 88 60 88 54V39L60 52L32 39Z" fill="#143D94" />
      {/* Gold tassel */}
      <path d="M60 29L27 40V58" stroke="#F59E0B" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="27" cy="61" r="4.5" fill="#FBBF24" />
    </svg>
  )
}

export function GoogleLogo({ className = 'size-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29A7.22 7.22 0 0 1 4.89 12c0-.8.14-1.56.38-2.29V6.62H1.29A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  )
}

export function SkyCloudsBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
      {/* Top left soft cloud */}
      <svg className="absolute -top-2 -left-10 w-44 opacity-80 sm:w-64" viewBox="0 0 220 90" fill="none">
        <path
          d="M20 75C8 75 0 66 0 55C0 45 7 37 17 35C22 18 38 6 57 6C74 6 89 16 96 31C102 27 109 25 117 25C136 25 151 39 153 57C160 58 166 64 166 71C166 73 165 75 164 75H20Z"
          fill="#FFFFFF"
          fillOpacity="0.72"
        />
      </svg>
      {/* Top right soft cloud */}
      <svg className="absolute top-14 -right-8 w-44 opacity-75 sm:w-64" viewBox="0 0 220 90" fill="none">
        <path
          d="M40 75C25 75 14 65 14 52C14 40 23 30 35 28C43 13 60 4 79 4C99 4 116 16 123 33C129 29 136 27 144 27C164 27 180 42 182 61C189 62 195 68 195 75H40Z"
          fill="#FFFFFF"
          fillOpacity="0.68"
        />
      </svg>
      {/* Paper plane & dashed curve on right */}
      <svg className="absolute top-14 right-3 w-28 opacity-90 sm:right-8 sm:w-36" viewBox="0 0 140 72" fill="none">
        <path
          d="M8 58C26 62 42 54 44 45C46 37 36 33 33 40C30 47 44 52 62 44C76 38 86 30 96 24"
          stroke="#4BA3F7"
          strokeWidth="1.8"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />
        <path d="M128 8L90 23L105 29L128 8Z" fill="#228BE6" />
        <path d="M128 8L105 29L111 42L128 8Z" fill="#1864AB" />
        <path d="M105 29L103 40L111 33L105 29Z" fill="#74C0FC" />
      </svg>
    </div>
  )
}

export function FooterBooksWave() {
  return (
    <div className="pointer-events-none relative mt-6 w-full overflow-hidden pt-2" aria-hidden="true">
      <svg className="h-24 w-full sm:h-28" viewBox="0 0 430 110" preserveAspectRatio="none" fill="none">
        <path d="M0 58C78 28 168 30 245 58C318 84 378 72 430 42V110H0V58Z" fill="#9BD3FF" fillOpacity="0.55" />
        <path d="M0 78C92 48 195 56 290 80C355 96 398 86 430 68V110H0V78Z" fill="#5CB2FF" fillOpacity="0.72" />
        <path d="M0 95C110 76 235 84 340 98C382 104 410 100 430 92V110H0V95Z" fill="#2B88F6" fillOpacity="0.85" />
      </svg>
      {/* Stacked books + graduation cap on right */}
      <svg className="absolute right-3 bottom-1.5 w-32 sm:right-6 sm:w-36" viewBox="0 0 150 104" fill="none">
        {/* Sparkle star */}
        <path d="M22 24L25 31L32 32L26 37L28 44L22 40L16 44L18 37L12 32L19 31L22 24Z" fill="#FBBF24" />
        {/* Bottom blue book */}
        <rect x="26" y="72" width="102" height="22" rx="6" fill="#1D6CE5" />
        <rect x="30" y="76" width="90" height="14" rx="4" fill="#EFF6FF" />
        <rect x="26" y="72" width="12" height="22" rx="4" fill="#154EB3" />
        {/* Top orange book */}
        <rect x="34" y="52" width="94" height="22" rx="6" fill="#F59E0B" />
        <rect x="38" y="56" width="82" height="14" rx="4" fill="#FFFBEB" />
        <rect x="34" y="52" width="12" height="22" rx="4" fill="#D97706" />
        {/* Cap sitting on books */}
        <path d="M84 18L130 34L84 50L38 34L84 18Z" fill="#1E3A8A" />
        <path d="M58 41V52C58 56 70 60 84 60C98 60 110 56 110 52V41L84 51L58 41Z" fill="#172554" />
        <path d="M122 37V58" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
        <circle cx="122" cy="60" r="3.5" fill="#F59E0B" />
      </svg>
    </div>
  )
}
