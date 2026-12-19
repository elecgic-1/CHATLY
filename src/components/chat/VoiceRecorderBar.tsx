import { useEffect, useRef, useState } from 'react';
import { Trash2, Send, Mic, Loader2 } from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

interface VoiceRecorderBarProps {
  onSendVoice: (file: File, durationSec: number) => Promise<void>;
  onCancel: () => void;
  onError: (message: string) => void;
}

export function VoiceRecorderBar({ onSendVoice, onCancel, onError }: VoiceRecorderBarProps) {
  const { t } = useLanguage();
  const [elapsedSec, setElapsedSec] = useState(0);
  const [bars, setBars] = useState<number[]>(() => Array(24).fill(18));
  const [sending, setSending] = useState(false);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef<number>(Date.now());
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const actionRef = useRef<'send' | 'cancel' | null>(null);

  useEffect(() => {
    let active = true;

    const startRecording = async () => {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        onError(t('voice.notSupported'));
        onCancel();
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const mimeCandidates = [
          'audio/webm;codecs=opus',
          'audio/webm',
          'audio/mp4',
          'audio/ogg',
        ];
        const chosenMime =
          mimeCandidates.find((m) => MediaRecorder.isTypeSupported?.(m)) || '';

        const recorder = chosenMime
          ? new MediaRecorder(stream, { mimeType: chosenMime })
          : new MediaRecorder(stream);

        recorderRef.current = recorder;
        chunksRef.current = [];
        startedAtRef.current = Date.now();

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) {
            chunksRef.current.push(e.data);
          }
        };

        recorder.onstop = async () => {
          const duration = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));
          const action = actionRef.current;
          stream.getTracks().forEach((t) => t.stop());

          if (action === 'send' && chunksRef.current.length > 0) {
            const rawMime = (recorder.mimeType || chosenMime || 'audio/webm').split(';')[0];
            const ext = rawMime.includes('mp4')
              ? 'm4a'
              : rawMime.includes('ogg')
                ? 'ogg'
                : 'weba';
            const blob = new Blob(chunksRef.current, { type: rawMime });
            const file = new File([blob], `voice_${Date.now()}.${ext}`, { type: rawMime });
            try {
              await onSendVoice(file, duration);
            } catch (err: unknown) {
              onError((err as Error)?.message || t('voice.sendFailed'));
            } finally {
              onCancel();
            }
          } else {
            onCancel();
          }
        };

        recorder.start(200);

        // Live audio level visualizer
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            if (!active) return;
            analyser.getByteFrequencyData(data);
            const nextBars = Array.from({ length: 24 }, (_, idx) => {
              const val = data[idx % data.length] || 0;
              return Math.max(16, Math.min(100, Math.round((val / 255) * 100)));
            });
            setBars(nextBars);
            rafRef.current = window.requestAnimationFrame(tick);
          };
          rafRef.current = window.requestAnimationFrame(tick);
        }
      } catch (err: unknown) {
        onError(
          (err as Error)?.message || t('voice.micPermDenied')
        );
        onCancel();
      }
    };

    startRecording();

    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);

    return () => {
      active = false;
      window.clearInterval(timer);
      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      audioCtxRef.current?.close().catch(() => {});
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        if (!actionRef.current) actionRef.current = 'cancel';
        recorderRef.current.stop();
      } else {
        streamRef.current?.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const handleCancel = () => {
    if (sending) return;
    actionRef.current = 'cancel';
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      onCancel();
    }
  };

  const handleSend = () => {
    if (sending) return;
    setSending(true);
    actionRef.current = 'send';
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      onCancel();
    }
  };

  const formatted = `${String(Math.floor(elapsedSec / 60)).padStart(2, '0')}:${String(
    elapsedSec % 60
  ).padStart(2, '0')}`;

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[#2563EB]/35 bg-[#2563EB]/6 dark:bg-[#60A5FA]/10 px-3.5 py-2.5 animate-chatly-in">
      <button
        type="button"
        onClick={handleCancel}
        disabled={sending}
        title={t('voice.discard')}
        aria-label={t('voice.discard')}
        className="p-2 rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer shrink-0"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      <div className="flex items-center gap-2 shrink-0">
        <Mic className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
        <span className="font-mono text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] tabular-nums">
          {formatted}
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center gap-1 h-7 overflow-hidden px-2">
        {bars.map((heightPct, i) => (
          <span
            key={i}
            style={{ height: `${heightPct}%` }}
            className="w-1 rounded-full bg-[#2563EB] dark:bg-[#3B82F6] transition-all duration-75"
          />
        ))}
      </div>

      <button
        type="button"
        onClick={handleSend}
        disabled={sending}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] dark:bg-[#3B82F6] hover:opacity-90 text-white text-xs font-medium transition-opacity cursor-pointer shrink-0 disabled:opacity-60 whitespace-nowrap"
      >
        {sending ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            {t('voice.sendingBtn')}
          </>
        ) : (
          <>
            <Send className="w-3.5 h-3.5" />
            {t('voice.sendVoice')}
          </>
        )}
      </button>
    </div>
  );
}
