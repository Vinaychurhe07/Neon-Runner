export function NeonRunnerLogo({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 430 112"
      className={className}
      role="img"
      aria-label="Neon Runner"
      fill="none"
    >
      {/* Stylized slanted runner speed stripe emblem */}
      <path d="M10 24L44 24L32 88L-2 88Z" fill="#ff6b4a" transform="translate(8 0)" />
      <path d="M48 24L60 24L48 88L36 88Z" fill="#2ee6d6" transform="translate(8 0)" />

      {/* Outer dark shadow stroke for crisp figure-ground pop */}
      <text
        x="82"
        y="62"
        fontFamily="'Barlow Condensed', system-ui, sans-serif"
        fontWeight="800"
        fontStyle="italic"
        fontSize="66"
        letterSpacing="2"
        fill="#f4f1ea"
        stroke="#0b1024"
        strokeWidth="7"
        paintOrder="stroke fill"
      >
        NEON
      </text>
      <text
        x="80"
        y="102"
        fontFamily="'Barlow Condensed', system-ui, sans-serif"
        fontWeight="800"
        fontStyle="italic"
        fontSize="46"
        letterSpacing="7"
        fill="#2ee6d6"
        stroke="#0b1024"
        strokeWidth="6"
        paintOrder="stroke fill"
      >
        RUNNER
      </text>
      <rect x="234" y="42" width="142" height="5" rx="2" fill="#ff6b4a" transform="skewX(-14)" />
    </svg>
  );
}

export function CoinIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" fill="#c87e12" stroke="#0d1124" strokeWidth="2" />
      <circle cx="12" cy="12" r="7.5" fill="#ffd059" />
      <rect x="10.5" y="7" width="3" height="10" rx="1" fill="#fff5c2" />
    </svg>
  );
}

export function DashIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M13 2L4 14h6l-1 8 11-12h-6l-1-8z"
        fill="#2ee6d6"
        stroke="#0d1124"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ShieldIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M12 2L4 5.5v6.2C4 16.9 7.4 20.6 12 22c4.6-1.4 8-5.1 8-10.3V5.5L12 2z"
        fill="#70f2ff"
        stroke="#0d1124"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M12 5.5v13" stroke="#0d1124" strokeWidth="1.5" strokeOpacity="0.45" />
    </svg>
  );
}
