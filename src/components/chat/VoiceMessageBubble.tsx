import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Loader2, VolumeX } from 'lucide-react';
import { useStoredMediaUrl } from '../../services/storage/firestoreFileStore';
import { useLanguage } from '../../contexts/LanguageContext';

interface VoiceMessageBubbleProps {
  url: string;
  durationSec?: number;
  isMine: boolean;
}

const WAVEFORM_WEIGHTS = [
  32, 54, 78, 44, 88, 65, 92, 48, 72, 60, 84, 38, 66, 94, 58, 74, 42, 80, 62, 46, 70, 52, 64, 36,
];

function formatAudioSeconds(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

export function VoiceMessageBubble({ url, durationSec, isMine }: VoiceMessageBubbleProps) {
  const { language } = useLanguage();
  const { resolvedUrl, loading, missing } = useStoredMediaUrl(url);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(durationSec || 0);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);

  useEffect(() => {
    setAudioError(false);
    if (!resolvedUrl) return;
    const audio = new Audio(resolvedUrl);
    audioRef.current = audio;

    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setTotalDuration(audio.duration);
      }
    };
    const onTime = () => setCurrentTime(audio.currentTime);
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onError = () => {
      setPlaying(false);
      setAudioError(true);
    };

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      audioRef.current = null;
    };
  }, [resolvedUrl]);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio || missing || audioError) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.playbackRate = speed;
      audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setAudioError(true));
    }
  };

  const cycleSpeed = () => {
    const next: 1 | 1.5 | 2 = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1;
    setSpeed(next);
    if (audioRef.current) {
      audioRef.current.playbackRate = next;
    }
  };

  const handleScrub = (index: number) => {
    const audio = audioRef.current;
    const dur = totalDuration || audio?.duration || 0;
    if (!audio || !dur) return;
    const nextTime = ((index + 0.5) / WAVEFORM_WEIGHTS.length) * dur;
    audio.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  const progressRatio = totalDuration > 0 ? Math.min(1, currentTime / totalDuration) : 0;
  const activeBarsCount = Math.round(progressRatio * WAVEFORM_WEIGHTS.length);

  if (missing || audioError) {
    return (
      <div
        className={`flex items-center gap-2.5 min-w-[200px] py-1 text-xs ${
          isMine ? 'text-white/85' : 'text-[#6E6E68] dark:text-[#9A9A92]'
        }`}
      >
        <VolumeX className="w-4 h-4 shrink-0" />
        <span>
          {language === 'vi'
            ? 'Tin nhắn thoại không còn khả dụng'
            : 'Voice message no longer available'}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 min-w-[220px] sm:min-w-[250px] py-0.5">
      <button
        type="button"
        onClick={togglePlay}
        disabled={loading}
        aria-label={
          playing
            ? language === 'vi'
              ? 'Tạm dừng tin nhắn thoại'
              : 'Pause voice message'
            : language === 'vi'
              ? 'Phát tin nhắn thoại'
              : 'Play voice message'
        }
        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer disabled:opacity-60 ${
          isMine
            ? 'bg-white text-[#141413] hover:bg-white/90'
            : 'bg-[#2563EB] dark:bg-[#3B82F6] text-white hover:opacity-90'
        }`}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : playing ? (
          <Pause className="w-4 h-4" />
        ) : (
          <Play className="w-4 h-4 ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-[3px] h-7">
          {WAVEFORM_WEIGHTS.map((weight, idx) => {
            const filled = idx < activeBarsCount;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => handleScrub(idx)}
                aria-label={
                  language === 'vi'
                    ? `Tua tin nhắn thoại ${Math.round(((idx + 1) / WAVEFORM_WEIGHTS.length) * 100)}%`
                    : `Seek voice message ${Math.round(((idx + 1) / WAVEFORM_WEIGHTS.length) * 100)}%`
                }
                style={{ height: `${weight}%` }}
                className={`flex-1 min-w-[3px] rounded-full transition-colors cursor-pointer ${
                  isMine
                    ? filled
                      ? 'bg-white'
                      : 'bg-white/35 hover:bg-white/60'
                    : filled
                      ? 'bg-[#2563EB] dark:bg-[#3B82F6]'
                      : 'bg-[#D6D6D0] dark:bg-[#3A3A35] hover:bg-[#B8B8B0]'
                }`}
              />
            );
          })}
        </div>
        <div
          className={`flex items-center justify-between text-[10px] font-mono tabular-nums mt-0.5 ${
            isMine ? 'text-white/80' : 'text-[#6E6E68] dark:text-[#9A9A92]'
          }`}
        >
          <span>{formatAudioSeconds(playing || currentTime > 0 ? currentTime : totalDuration)}</span>
          <button
            type="button"
            onClick={cycleSpeed}
            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold cursor-pointer ${
              isMine
                ? 'bg-white/15 hover:bg-white/25 text-white'
                : 'bg-[#EFEFEC] dark:bg-[#232320] hover:bg-[#E4E4E0] dark:hover:bg-[#2C2C28] text-[#141413] dark:text-[#F5F4F0]'
            }`}
          >
            {speed}x
          </button>
        </div>
      </div>
    </div>
  );
}
