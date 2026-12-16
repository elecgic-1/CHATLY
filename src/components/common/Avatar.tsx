import { useState } from 'react';
import { getInitials } from '../../utils/validation';

interface AvatarProps {
  src?: string | null;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
  showPresence?: boolean;
  isGroup?: boolean;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

const DOT_MAP = {
  xs: 'w-2 h-2 border',
  sm: 'w-2.5 h-2.5 border-2',
  md: 'w-3 h-3 border-2',
  lg: 'w-3.5 h-3.5 border-2',
  xl: 'w-4 h-4 border-2',
};

export function Avatar({
  src,
  name,
  size = 'md',
  isOnline = false,
  showPresence = false,
  isGroup = false,
  className = '',
}: AvatarProps) {
  const [imgError, setImgError] = useState(false);

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {src && !imgError ? (
        <img
          src={src}
          alt={name || 'User avatar'}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${SIZE_MAP[size]} rounded-full object-cover bg-slate-200 dark:bg-slate-800`}
        />
      ) : (
        <div
          aria-label={name || 'Avatar'}
          className={`${SIZE_MAP[size]} rounded-full flex items-center justify-center font-semibold select-none ${
            isGroup
              ? 'bg-gradient-to-br from-[#6366F1] to-[#8B5CF6] text-white'
              : 'bg-gradient-to-br from-[#2563EB] to-[#6366F1] text-white'
          }`}
        >
          {getInitials(name)}
        </div>
      )}
      {showPresence && isOnline && (
        <span
          title="Online"
          className={`absolute bottom-0 right-0 rounded-full bg-emerald-500 border-white dark:border-slate-900 ${DOT_MAP[size]}`}
        />
      )}
    </div>
  );
}
