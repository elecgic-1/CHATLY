import { useEffect, useState } from 'react';
import { getInitials } from '../../utils/validation';
import { useStoredMediaUrl } from '../../services/storage/firestoreFileStore';

interface AvatarProps {
  src?: string | null;
  name?: string;
  size?: '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  shape?: 'squircle' | 'circle';
  isOnline?: boolean;
  showPresence?: boolean;
  isGroup?: boolean;
  hasNote?: boolean;
  className?: string;
}

const SIZE_MAP = {
  '2xs': 'w-4 h-4 text-[8px]',
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

const SQUIRCLE_RADIUS = {
  '2xs': 'rounded-full',
  xs: 'rounded-[9px]',
  sm: 'rounded-[11px]',
  md: 'rounded-[14px]',
  lg: 'rounded-[18px]',
  xl: 'rounded-[24px]',
};

const DOT_MAP = {
  '2xs': 'w-1.5 h-1.5 border -bottom-0.5 -right-0.5',
  xs: 'w-2 h-2 border -bottom-0.5 -right-0.5',
  sm: 'w-2.5 h-2.5 border-2 -bottom-0.5 -right-0.5',
  md: 'w-3 h-3 border-2 -bottom-0.5 -right-0.5',
  lg: 'w-3.5 h-3.5 border-2 bottom-0 right-0',
  xl: 'w-4 h-4 border-2 bottom-0.5 right-0.5',
};

const INITIAL_PALETTES = [
  'bg-[#141413] text-[#F5F4F0] dark:bg-[#2E2E2B] dark:text-[#F5F4F0]',
  'bg-[#2563EB] text-white',
  'bg-[#335C67] text-white',
  'bg-[#7C5A3D] text-white',
  'bg-[#4A5568] text-white',
];

function getPalette(name?: string, isGroup?: boolean) {
  if (isGroup) return 'bg-[#141413] text-[#F5F4F0] dark:bg-[#2563EB] dark:text-white';
  if (!name) return INITIAL_PALETTES[0];
  let sum = 0;
  for (let i = 0; i < name.length; i += 1) sum += name.charCodeAt(i);
  return INITIAL_PALETTES[sum % INITIAL_PALETTES.length];
}

export function Avatar({
  src,
  name,
  size = 'md',
  shape = 'squircle',
  isOnline = false,
  showPresence = false,
  isGroup = false,
  hasNote = false,
  className = '',
}: AvatarProps) {
  const { resolvedUrl } = useStoredMediaUrl(src);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src, resolvedUrl]);

  const radiusClass = shape === 'circle' ? 'rounded-full' : SQUIRCLE_RADIUS[size];

  const noteRing = hasNote
    ? 'ring-2 ring-[#2563EB] ring-offset-2 ring-offset-[#FFFFFF] dark:ring-offset-[#181816]'
    : '';

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {resolvedUrl && !imgError ? (
        <img
          src={resolvedUrl}
          alt={name || 'User avatar'}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`${SIZE_MAP[size]} ${radiusClass} ${noteRing} object-cover bg-[#EFEFEC] dark:bg-[#282825]`}
        />
      ) : (
        <div
          aria-label={name || 'Avatar'}
          className={`${SIZE_MAP[size]} ${radiusClass} ${noteRing} ${getPalette(name, isGroup)} flex items-center justify-center font-semibold select-none font-display tracking-tight`}
        >
          {getInitials(name)}
        </div>
      )}
      {showPresence && isOnline && (
        <span
          title="Online"
          className={`absolute rounded-full bg-[#16A34A] border-[#FFFFFF] dark:border-[#181816] ${DOT_MAP[size]}`}
        />
      )}
    </div>
  );
}
