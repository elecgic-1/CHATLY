import type { Timestamp } from 'firebase/firestore';

export const LIMITS = {
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 60,
  USERNAME_MIN: 3,
  USERNAME_MAX: 24,
  BIO_MAX: 240,
  GROUP_NAME_MAX: 80,
  MESSAGE_MAX: 4000,
  MAX_IMAGE_BYTES: 10 * 1024 * 1024,
  MAX_FILE_BYTES: 20 * 1024 * 1024,
  MAX_VIDEO_BYTES: 50 * 1024 * 1024,
  MAX_AUDIO_BYTES: 15 * 1024 * 1024,
} as const;

export const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,24}$/;
export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
export const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];
export const ALLOWED_AUDIO_TYPES = [
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'audio/mpeg',
  'audio/wav',
  'audio/x-m4a',
];
export const ALLOWED_FILE_TYPES = [
  ...ALLOWED_IMAGE_TYPES,
  ...ALLOWED_VIDEO_TYPES,
  ...ALLOWED_AUDIO_TYPES,
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'text/plain',
  'text/csv',
  'text/markdown',
  'application/json',
  'application/zip',
  'application/x-zip-compressed',
  'application/vnd.rar',
  'application/x-rar-compressed',
  'application/x-7z-compressed',
];

export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too weak' | 'Weak' | 'Fair' | 'Strong' | 'Very strong';
  valid: boolean;
  requirements: {
    length: boolean;
    upper: boolean;
    lower: boolean;
    number: boolean;
    special: boolean;
  };
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  const requirements = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9]/.test(password),
  };

  const passedCount = Object.values(requirements).filter(Boolean).length;
  const score = Math.min(4, Math.max(0, passedCount - 1)) as 0 | 1 | 2 | 3 | 4;
  const valid = requirements.length && requirements.upper && requirements.lower && requirements.number;

  const labels: Record<0 | 1 | 2 | 3 | 4, PasswordStrength['label']> = {
    0: 'Too weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very strong',
  };

  return { score, label: labels[score], valid, requirements };
}

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (!trimmed) return 'Username is required.';
  if (/\s/.test(trimmed)) return 'Username cannot contain spaces.';
  if (trimmed.length < LIMITS.USERNAME_MIN) return `Username must be at least ${LIMITS.USERNAME_MIN} characters.`;
  if (trimmed.length > LIMITS.USERNAME_MAX) return `Username cannot exceed ${LIMITS.USERNAME_MAX} characters.`;
  if (!USERNAME_REGEX.test(trimmed)) return 'Username can only contain letters, numbers, and underscores.';
  return null;
}

export function validateDisplayName(displayName: string): string | null {
  const trimmed = displayName.trim();
  if (!trimmed) return 'Display name is required.';
  if (trimmed.length > LIMITS.DISPLAY_NAME_MAX) {
    return `Display name cannot exceed ${LIMITS.DISPLAY_NAME_MAX} characters.`;
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMessageTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  const date = ts.toDate();
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatConversationTime(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '';
  const date = ts.toDate();
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  if (diffDays === 0 && date.getDate() === now.getDate()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  if (diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDateDivider(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Today';
  const date = ts.toDate();
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (date.toDateString() === now.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatLastSeen(ts?: Timestamp | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Offline';
  const date = ts.toDate();
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'Last seen just now';
  if (diffSec < 3600) return `Last seen ${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `Last seen ${Math.floor(diffSec / 3600)}h ago`;
  return `Last seen ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
}

export function getInitials(name?: string): string {
  if (!name) return '?';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export async function compressImageFile(file: File, maxDimension = 1440, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width <= maxDimension && height <= maxDimension && file.size < 450 * 1024) {
        resolve(file);
        return;
      }
      const scale = Math.min(1, maxDimension / Math.max(width, height));
      width = Math.round(width * scale);
      height = Math.round(height * scale);

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const outType = file.type === 'image/png' ? 'image/png' : 'image/webp';
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file);
            return;
          }
          const ext = outType === 'image/png' ? 'png' : 'webp';
          const newName = file.name.replace(/\.[^.]+$/, `.${ext}`);
          resolve(new File([blob], newName, { type: outType }));
        },
        outType,
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export interface ChatThemeConfig {
  id: 'signal' | 'ocean' | 'coral' | 'violet' | 'mint' | 'obsidian';
  name: string;
  swatch: string;
  bubbleBg: string;
  accentText: string;
  softBg: string;
}

export const CHAT_THEMES: Record<ChatThemeConfig['id'], ChatThemeConfig> = {
  signal: {
    id: 'signal',
    name: 'CHATLY Signal',
    swatch: '#1D4ED8',
    bubbleBg: 'bg-gradient-to-br from-[#1D4ED8] to-[#2563EB]',
    accentText: 'text-[#1D4ED8] dark:text-blue-400',
    softBg: 'bg-[#1D4ED8]/10 dark:bg-[#2563EB]/15',
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean Teal',
    swatch: '#0D9488',
    bubbleBg: 'bg-gradient-to-br from-[#0F766E] to-[#0D9488]',
    accentText: 'text-[#0F766E] dark:text-teal-400',
    softBg: 'bg-[#0D9488]/10 dark:bg-teal-500/15',
  },
  coral: {
    id: 'coral',
    name: 'Sunset Coral',
    swatch: '#E11D48',
    bubbleBg: 'bg-gradient-to-br from-[#E11D48] to-[#F97316]',
    accentText: 'text-[#E11D48] dark:text-rose-400',
    softBg: 'bg-rose-500/10 dark:bg-rose-500/15',
  },
  violet: {
    id: 'violet',
    name: 'Violet Dusk',
    swatch: '#6D28D9',
    bubbleBg: 'bg-gradient-to-br from-[#5B21B6] to-[#7C3AED]',
    accentText: 'text-[#6D28D9] dark:text-violet-400',
    softBg: 'bg-violet-500/10 dark:bg-violet-500/15',
  },
  mint: {
    id: 'mint',
    name: 'Forest Emerald',
    swatch: '#059669',
    bubbleBg: 'bg-gradient-to-br from-[#047857] to-[#10B981]',
    accentText: 'text-[#059669] dark:text-emerald-400',
    softBg: 'bg-emerald-500/10 dark:bg-emerald-500/15',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Graphite Ink',
    swatch: '#334155',
    bubbleBg: 'bg-gradient-to-br from-[#1E293B] to-[#334155]',
    accentText: 'text-slate-700 dark:text-slate-300',
    softBg: 'bg-slate-500/10 dark:bg-slate-700/30',
  },
};

export function getChatTheme(themeId?: string): ChatThemeConfig {
  if (themeId && themeId in CHAT_THEMES) {
    return CHAT_THEMES[themeId as ChatThemeConfig['id']];
  }
  return CHAT_THEMES.signal;
}

export function extractUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s<>"'`]+/gi);
  if (!matches) return [];
  return Array.from(new Set(matches.map((u) => u.replace(/[),.;!?]+$/, ''))));
}

export function playChimeSound(kind: 'message' | 'call' = 'message'): void {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'call') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.14);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      osc.start(now);
      osc.stop(now + 0.4);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.2);
    }
    window.setTimeout(() => {
      ctx.close().catch(() => {});
    }, 600);
  } catch {
    // Ignore autoplay restrictions before user interaction
  }
}

