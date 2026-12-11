export function AppLogo({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 512 512"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="bubbleGrad" x1="64" y1="64" x2="448" y2="448" gradientUnits="userSpaceOnUse">
          <stop stopColor="#10B981" />
          <stop offset="1" stopColor="#047857" />
        </linearGradient>
        <linearGradient id="lockGrad" x1="192" y1="220" x2="320" y2="400" gradientUnits="userSpaceOnUse">
          <stop stopColor="#F8FAFC" />
          <stop offset="1" stopColor="#CBD5E1" />
        </linearGradient>
        <filter id="shadow" x="-10%" y="-10%" width="120%" height="120%" filterUnits="userSpaceOnUse">
          <feDropShadow dx="0" dy="12" stdDeviation="16" floodColor="#000000" floodOpacity="0.35" />
        </filter>
      </defs>

      {/* Background Rounded Squircle */}
      <rect width="512" height="512" rx="118" fill="#020617" />

      {/* Main Secure Speech Bubble */}
      <path
        d="M104 136C104 113.909 121.909 96 144 96H368C390.091 96 408 113.909 408 136V304C408 326.091 390.091 344 368 344H208L136 400V344H144C121.909 344 104 326.091 104 304V136Z"
        fill="url(#bubbleGrad)"
        filter="url(#shadow)"
      />

      {/* Inner Glowing Shield / Lock Housing */}
      <rect x="180" y="210" width="152" height="120" rx="24" fill="url(#lockGrad)" />
      <path
        d="M216 210V168C216 137.072 241.072 112 272 112C302.928 112 328 137.072 328 168V210"
        stroke="url(#lockGrad)"
        strokeWidth="28"
        strokeLinecap="round"
      />
      {/* Keyhole */}
      <circle cx="256" cy="256" r="14" fill="#064E3B" />
      <path d="M256 266V290" stroke="#064E3B" strokeWidth="10" strokeLinecap="round" />
    </svg>
  );
}
