import { useId } from 'react';

interface ChatlyLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

export function ChatlyLogo({ size = 'md', showText = true, className = '' }: ChatlyLogoProps) {
  const gradId = useId();
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-[19px]';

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
          <linearGradient id={gradId} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="60%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#0D9488" />
          </linearGradient>
        </defs>
        <rect x="3" y="4" width="34" height="30" rx="11" fill={`url(#${gradId})`} />
        <path
          d="M11 32.5L9.2 37.2C8.9 37.9 9.7 38.5 10.3 38.1L16.8 34H11V32.5Z"
          fill="#1D4ED8"
        />
        <path
          d="M13 18.5C15.5 14.5 18.5 13 20.5 13C22.5 13 23.8 15.2 25.5 17.5C26.7 19.2 27.6 19.8 28.5 19.8"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="13" cy="24.2" r="2.1" fill="#FFFFFF" fillOpacity="0.92" />
        <path
          d="M18.5 24.2H27"
          stroke="#FFFFFF"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeOpacity="0.9"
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
