interface ChatlyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

export function ChatlyLogo({ size = 'md', showText = true, className = '' }: ChatlyLogoProps) {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${className}`}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconDim} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="chatlyGrad" x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#2563EB" />
            <stop offset="55%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
        </defs>
        <path
          d="M20 4C11.163 4 4 10.626 4 18.8c0 4.38 2.063 8.31 5.344 11.007-.23 2.138-.95 4.21-2.18 5.716-.27.33-.04.83.38.79 3.12-.31 6.13-1.46 8.48-3.03 1.27.27 2.6.417 3.976.417 8.837 0 16-6.626 16-14.8C36 10.626 28.837 4 20 4Z"
          fill="url(#chatlyGrad)"
        />
        <path
          d="M14.5 18.8h11M14.5 23.2h6.8"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      {showText && (
        <span className={`${textSize} font-bold tracking-tight font-display text-slate-900 dark:text-white`}>
          CHATLY
        </span>
      )}
    </span>
  );
}
