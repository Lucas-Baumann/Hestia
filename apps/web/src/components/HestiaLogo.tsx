interface HestiaLogoProps {
  size?: number;
  variant?: 'dark' | 'crimson' | 'transparent';
}

export function HestiaLogo({ size = 36, variant = 'dark' }: HestiaLogoProps) {
  const isCrimson = variant === 'crimson';
  const houseStroke = isCrimson ? '#FFFFFF' : 'currentColor';
  const flameFill = isCrimson ? '#FFFFFF' : 'url(#hestiaLogoFlame)';

  if (variant === 'transparent') {
    return (
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-label="Hestia">
        <defs>
          <linearGradient id="hestiaLogoFlame" x1="32" y1="22" x2="32" y2="50" gradientUnits="userSpaceOnUse">
            <stop stopColor="#EF4444" />
            <stop offset="1" stopColor="#DC2626" />
          </linearGradient>
        </defs>
        <path
          d="M11 30L32 13L53 30"
          stroke={houseStroke}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M17 28V48C17 50.2 18.8 52 21 52H43C45.2 52 47 50.2 47 48V28"
          stroke={houseStroke}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.92"
        />
        <path
          d="M32 24C32 24 24.5 31.2 24.5 37.8C24.5 42 27.9 45.5 32 45.5C36.1 45.5 39.5 42 39.5 37.8C39.5 34.8 37.8 32.1 36.2 30.2C35.8 32.8 34.2 34.3 32.8 34.4C34.1 31.3 33.6 27.3 32 24Z"
          fill={flameFill}
        />
      </svg>
    );
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        background: isCrimson
          ? 'linear-gradient(135deg, #DC2626, #991B1B)'
          : '#0B0D12',
        border: isCrimson ? 'none' : '1px solid #232938',
      }}
      className="rounded-xl flex items-center justify-center shrink-0 shadow-sm text-[#F8FAFC]"
    >
      <svg
        width={Math.round(size * 0.72)}
        height={Math.round(size * 0.72)}
        viewBox="0 0 64 64"
        fill="none"
        aria-label="Hestia"
      >
        <defs>
          <linearGradient id="hestiaLogoFlame" x1="32" y1="22" x2="32" y2="50" gradientUnits="userSpaceOnUse">
            <stop stopColor="#EF4444" />
            <stop offset="1" stopColor="#DC2626" />
          </linearGradient>
        </defs>
        <path
          d="M11 30L32 13L53 30"
          stroke={houseStroke}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M17 28V48C17 50.2 18.8 52 21 52H43C45.2 52 47 50.2 47 48V28"
          stroke={houseStroke}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.92"
        />
        <path
          d="M32 24C32 24 24.5 31.2 24.5 37.8C24.5 42 27.9 45.5 32 45.5C36.1 45.5 39.5 42 39.5 37.8C39.5 34.8 37.8 32.1 36.2 30.2C35.8 32.8 34.2 34.3 32.8 34.4C34.1 31.3 33.6 27.3 32 24Z"
          fill={flameFill}
        />
      </svg>
    </div>
  );
}
