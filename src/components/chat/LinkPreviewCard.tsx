import React, { useEffect, useState } from 'react';
import { Play, X } from 'lucide-react';
import { auth } from '../../services/firebase/config';
import { useLanguage } from '../../contexts/LanguageContext';

export interface LinkPreviewData {
  url: string;
  domain: string;
  title: string;
  description: string;
  image: string;
  siteName: string;
  isVideo: boolean;
  videoId?: string;
  isShort?: boolean;
}

const previewCache = new Map<string, LinkPreviewData | null>();
const inFlightRequests = new Map<string, Promise<LinkPreviewData | null>>();

export function trimTrailingUrlPunctuation(rawUrl: string): string {
  let cleaned = rawUrl;
  while (cleaned.length > 0 && /[.,;:!?'"\]]$/.test(cleaned)) {
    cleaned = cleaned.slice(0, -1);
  }
  while (cleaned.endsWith(')')) {
    const openCount = (cleaned.match(/\(/g) || []).length;
    const closeCount = (cleaned.match(/\)/g) || []).length;
    if (closeCount > openCount) {
      cleaned = cleaned.slice(0, -1);
    } else {
      break;
    }
  }
  return cleaned;
}

function getSafeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (parsed.username || parsed.password) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function extractYouTubeInfo(rawUrl: string): { videoId: string; isShort: boolean; domain: string } | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0] || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(id)) {
        return { videoId: id, isShort: false, domain: parsed.hostname.toLowerCase() };
      }
    }
    if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts[0] === 'shorts' && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return { videoId: parts[1], isShort: true, domain: parsed.hostname.toLowerCase() };
      }
      if ((parts[0] === 'embed' || parts[0] === 'live') && parts[1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[1])) {
        return { videoId: parts[1], isShort: false, domain: parsed.hostname.toLowerCase() };
      }
      if (parts[0] === 'watch') {
        const v = parsed.searchParams.get('v') || '';
        if (/^[a-zA-Z0-9_-]{11}$/.test(v)) {
          return { videoId: v, isShort: false, domain: parsed.hostname.toLowerCase() };
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function extractFirstPreviewUrl(content: string): string | null {
  if (!content || !/https?:\/\//i.test(content)) return null;
  // Strip fenced code blocks and inline code so code examples don't trigger previews
  const stripped = content
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]+`/g, ' ');
  const match = /https?:\/\/[^\s<>"'`]+/i.exec(stripped);
  if (!match?.[0]) return null;
  const cleaned = trimTrailingUrlPunctuation(match[0]);
  return getSafeHttpUrl(cleaned) || null;
}

function buildYouTubeFallback(url: string): LinkPreviewData | null {
  const yt = extractYouTubeInfo(url);
  if (!yt) return null;
  return {
    url,
    domain: yt.domain,
    title: yt.isShort ? 'YouTube Shorts' : 'YouTube Video',
    description: '',
    image: `https://i.ytimg.com/vi/${yt.videoId}/hqdefault.jpg`,
    siteName: 'YouTube',
    isVideo: true,
    videoId: yt.videoId,
    isShort: yt.isShort,
  };
}

async function fetchLinkPreview(url: string): Promise<LinkPreviewData | null> {
  if (previewCache.has(url)) {
    return previewCache.get(url) ?? null;
  }
  const existing = inFlightRequests.get(url);
  if (existing) {
    return existing;
  }

  const request = (async (): Promise<LinkPreviewData | null> => {
    const ytFallback = buildYouTubeFallback(url);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        if (ytFallback) {
          previewCache.set(url, ytFallback);
          return ytFallback;
        }
        return null;
      }

      const resp = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (!resp.ok) {
        if (ytFallback) {
          previewCache.set(url, ytFallback);
          return ytFallback;
        }
        previewCache.set(url, null);
        return null;
      }

      const raw = (await resp.json()) as Partial<LinkPreviewData>;
      const safeUrl = getSafeHttpUrl(typeof raw.url === 'string' ? raw.url : url);
      if (!safeUrl) {
        previewCache.set(url, ytFallback);
        return ytFallback;
      }

      const safeImage = getSafeHttpUrl(typeof raw.image === 'string' ? raw.image : '');
      const title = typeof raw.title === 'string' ? raw.title.trim() : '';
      const description = typeof raw.description === 'string' ? raw.description.trim() : '';
      const domain =
        typeof raw.domain === 'string' && raw.domain.trim()
          ? raw.domain.trim()
          : new URL(safeUrl).hostname.toLowerCase();
      const videoId =
        typeof raw.videoId === 'string' && /^[a-zA-Z0-9_-]{11}$/.test(raw.videoId)
          ? raw.videoId
          : ytFallback?.videoId;

      if (!title && !description && !safeImage) {
        previewCache.set(url, ytFallback);
        return ytFallback;
      }

      const normalized: LinkPreviewData = {
        url: safeUrl,
        domain,
        title: title || domain,
        description,
        image: safeImage || ytFallback?.image || '',
        siteName: typeof raw.siteName === 'string' && raw.siteName.trim() ? raw.siteName.trim() : domain,
        isVideo: Boolean(raw.isVideo || videoId),
        videoId,
        isShort: Boolean(raw.isShort ?? ytFallback?.isShort),
      };
      previewCache.set(url, normalized);
      return normalized;
    } catch {
      if (ytFallback) {
        previewCache.set(url, ytFallback);
        return ytFallback;
      }
      return null;
    } finally {
      inFlightRequests.delete(url);
    }
  })();

  inFlightRequests.set(url, request);
  return request;
}

interface LinkPreviewCardProps {
  url: string;
  isMine: boolean;
}

export function LinkPreviewCard({ url, isMine }: LinkPreviewCardProps) {
  const { t } = useLanguage();
  const [preview, setPreview] = useState<LinkPreviewData | null>(() => {
    if (previewCache.has(url)) return previewCache.get(url) ?? null;
    return buildYouTubeFallback(url);
  });
  const [imageFailed, setImageFailed] = useState(false);
  const [isPlayingEmbed, setIsPlayingEmbed] = useState(false);

  useEffect(() => {
    let active = true;
    setImageFailed(false);
    setIsPlayingEmbed(false);

    if (previewCache.has(url)) {
      setPreview(previewCache.get(url) ?? null);
      return () => {
        active = false;
      };
    }

    const ytFallback = buildYouTubeFallback(url);
    if (ytFallback) {
      setPreview(ytFallback);
    } else {
      setPreview(null);
    }

    fetchLinkPreview(url).then((data) => {
      if (active) {
        setPreview(data);
      }
    });

    return () => {
      active = false;
    };
  }, [url]);

  if (!preview) return null;

  const safeHref = getSafeHttpUrl(preview.url);
  if (!safeHref) return null;

  const safeImage = !imageFailed ? getSafeHttpUrl(preview.image) : '';
  const hasVideoEmbed = Boolean(preview.videoId && /^[a-zA-Z0-9_-]{11}$/.test(preview.videoId));

  const handleOpenExternal = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (window.chatlyDesktop?.openExternal) {
      event.preventDefault();
      window.chatlyDesktop.openExternal(safeHref).catch(() => {});
    }
  };

  const cardSurfaceClass = isMine
    ? 'bg-black/15 border border-white/15 hover:bg-black/20'
    : 'bg-[#F7F7F5] dark:bg-[#111110] border border-[#E4E4E0] dark:border-[#2C2C28] hover:border-[#D4D4CE] dark:hover:border-[#3A3A35]';

  const titleClass = isMine
    ? 'text-white'
    : 'text-[#141413] dark:text-[#F5F4F0]';

  const descriptionClass = isMine
    ? 'text-white/75'
    : 'text-[#6E6E68] dark:text-[#9A9A92]';

  const domainClass = isMine
    ? 'text-sky-200 hover:text-white'
    : 'text-[#2563EB] dark:text-[#60A5FA] hover:opacity-80';

  return (
    <div
      className={`mt-2 w-[265px] sm:w-[310px] max-w-full rounded-xl overflow-hidden text-left transition-colors ${cardSurfaceClass}`}
    >
      {isPlayingEmbed && hasVideoEmbed && preview.videoId ? (
        <div className="relative w-full aspect-video bg-black">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${preview.videoId}?autoplay=1&rel=0`}
            title={preview.title || t('chat.playVideo')}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
            className="w-full h-full border-0"
          />
          <button
            type="button"
            onClick={() => setIsPlayingEmbed(false)}
            title={t('chat.closeVideo')}
            aria-label={t('chat.closeVideo')}
            className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/65 hover:bg-black/85 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : safeImage ? (
        hasVideoEmbed ? (
          <button
            type="button"
            onClick={() => setIsPlayingEmbed(true)}
            aria-label={t('chat.playVideo')}
            title={t('chat.playVideo')}
            className="group/lp relative block w-full aspect-video bg-black/25 overflow-hidden cursor-pointer"
          >
            <img
              src={safeImage}
              alt={preview.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="w-full h-full object-cover transition-transform duration-200 group-hover/lp:scale-[1.02]"
            />
            <span className="absolute inset-0 bg-black/15 group-hover/lp:bg-black/25 transition-colors flex items-center justify-center">
              <span className="w-14 h-14 rounded-full bg-black/55 backdrop-blur-[2px] border border-white/25 shadow-lg flex items-center justify-center transition-transform duration-200 group-hover/lp:scale-105">
                <Play className="w-6 h-6 text-white fill-white ml-0.5" />
              </span>
            </span>
          </button>
        ) : (
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOpenExternal}
            title={t('chat.openLink')}
            className="group/lp relative block w-full aspect-[1.91/1] bg-black/10 overflow-hidden"
          >
            <img
              src={safeImage}
              alt={preview.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="w-full h-full object-cover transition-transform duration-200 group-hover/lp:scale-[1.02]"
            />
            {preview.isVideo && (
              <span className="absolute inset-0 bg-black/15 flex items-center justify-center">
                <span className="w-12 h-12 rounded-full bg-black/55 border border-white/25 flex items-center justify-center">
                  <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                </span>
              </span>
            )}
          </a>
        )
      ) : null}

      <a
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer"
        onClick={handleOpenExternal}
        className="block px-2.5 py-2 space-y-0.5"
      >
        <p className={`text-[13px] font-semibold leading-snug line-clamp-2 ${titleClass}`}>
          {preview.title}
        </p>
        {preview.description && (
          <p className={`text-[12px] leading-snug line-clamp-3 ${descriptionClass}`}>
            {preview.description}
          </p>
        )}
        <p className={`text-[11.5px] leading-tight truncate pt-0.5 ${domainClass}`}>
          {preview.domain}
        </p>
      </a>
    </div>
  );
}
