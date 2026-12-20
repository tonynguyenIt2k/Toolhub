import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PersonalEvent,
  QuickNote,
  ScheduleEntry,
  StudyEntry,
  TaskItem
} from '../types';
import { isScheduleEntryToday } from '../utils/scheduleParser';
import {
  formatStudyTimeRange,
  isStudyEntryPast,
  sortStudyEntries
} from '../utils/studyParser';
import {
  formatEventTimeDisplay,
  getEffectiveEventDate,
  sortPersonalEvents
} from '../utils/eventHelpers';
import { WeatherSnapshot } from '../utils/weatherService';
import { speakVietnameseWelcome, stopVietnameseAlert } from '../utils/voiceAlert';

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  isError?: boolean;
}

interface MiniAssistantWidgetProps {
  userDisplayName?: string | null;
  weather?: WeatherSnapshot | null;
  tasks: TaskItem[];
  schedules: ScheduleEntry[];
  studyEntries: StudyEntry[];
  personalEvents: PersonalEvent[];
  quickNotes: QuickNote[];
  todayReportSummary: string;
  onCopyText: (text: string, toastMsg: string) => void;
  onHaptic: () => void;
}

const QUICK_PROMPTS = [
  { label: 'Hôm nay mặc gì?', prompt: 'Hôm nay thời tiết thế nào, mình nên mặc gì và có cần mang ô hay áo mưa không?' },
  { label: 'Lịch hôm nay', prompt: 'Tóm tắt nhanh ca làm, lịch học và các việc cần làm hôm nay của mình.' },
  { label: 'Báo cáo hôm nay', prompt: 'Tóm tắt tình hình báo cáo số liệu hôm nay giúp mình.' },
  { label: 'Soạn tin gửi khách', prompt: 'Giúp mình soạn mẫu tin nhắn lịch sự báo khách máy đã kiểm tra xong và mời ghé nhận.' }
];

const WEEKDAYS_VI = [
  'Chủ nhật',
  'Thứ 2',
  'Thứ 3',
  'Thứ 4',
  'Thứ 5',
  'Thứ 6',
  'Thứ 7'
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Không đọc được dữ liệu ghi âm'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus'
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function cleanPlainText(raw: string): string {
  return raw
    .replace(/\*\*([\s\S]*?)\*\*/g, '$1')
    .replace(/__([\s\S]*?)__/g, '$1')
    .replace(/(^|\n)\s*\*\s+/g, '$1• ')
    .replace(/(^|\n)\s*#{1,6}\s+/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*{2,}/g, '')
    .trim();
}

export const MiniAssistantWidget: React.FC<MiniAssistantWidgetProps> = ({
  userDisplayName,
  weather,
  tasks,
  schedules,
  studyEntries,
  personalEvents,
  quickNotes,
  todayReportSummary,
  onCopyText,
  onHaptic
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [autoSpeakReply, setAutoSpeakReply] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('toolhub_assistant_auto_speak_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);

  // Voice recording & transcription state
  const [voiceMode, setVoiceMode] = useState<'idle' | 'recording' | 'transcribing'>('idle');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceFeedback, setVoiceFeedback] = useState<string | null>(null);

  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<any>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const vadTimerRef = useRef<number | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const cancelRecordingRef = useRef<boolean>(false);
  const noSpeechTimeoutRef = useRef<boolean>(false);
  const feedbackTimerRef = useRef<number | null>(null);
  const sendMessageRef = useRef<
    (rawPrompt: string, opts?: { forceSpeak?: boolean }) => Promise<void>
  >(async () => {});

  const shortName = useMemo(() => {
    const cleaned = (userDisplayName || '').trim();
    if (!cleaned) return '';
    const parts = cleaned.split(/\s+/);
    return parts[parts.length - 1] || cleaned;
  }, [userDisplayName]);

  const supportsMediaRecorder = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      typeof navigator.mediaDevices?.getUserMedia === 'function' &&
      typeof MediaRecorder !== 'undefined'
    );
  }, []);

  const supportsSpeechRecognition = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  }, []);

  const supportsVoiceInput = supportsMediaRecorder || supportsSpeechRecognition;

  const showVoiceFeedback = (msg: string) => {
    setVoiceFeedback(msg);
    if (feedbackTimerRef.current) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setVoiceFeedback(null);
    }, 4500);
  };

  const cleanupMediaStream = () => {
    if (vadTimerRef.current) {
      window.clearInterval(vadTimerRef.current);
      vadTimerRef.current = null;
    }
    if (audioContextRef.current) {
      try {
        void audioContextRef.current.close();
      } catch {
        // ignore
      }
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    if (isOpen && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages, isSending, isOpen]);

  useEffect(() => {
    if (isOpen) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 140);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [isOpen]);

  useEffect(() => {
    if (voiceMode !== 'recording') {
      setRecordingSeconds(0);
      return undefined;
    }
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => {
        const next = prev + 1;
        if (next >= 30 && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [voiceMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  useEffect(() => {
    return () => {
      cleanupMediaStream();
      if (feedbackTimerRef.current) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const buildWorkspaceContext = () => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const mo = String(now.getMonth() + 1).padStart(2, '0');
    const currentTimeLabel = `${hh}:${mm}, ${WEEKDAYS_VI[now.getDay()]} ngày ${dd}/${mo}/${now.getFullYear()}`;

    const todayShiftEntry = schedules.find((s) => isScheduleEntryToday(s, now));
    const todayShift = todayShiftEntry
      ? todayShiftEntry.isCoveredByOther
        ? `${todayShiftEntry.shiftName} (${todayShiftEntry.timeRange || ''}) — có ${
            todayShiftEntry.coveredBy || 'đồng nghiệp'
          } làm hộ`
        : `${todayShiftEntry.shiftName}${
            todayShiftEntry.timeRange ? ` (${todayShiftEntry.timeRange})` : ''
          }`
      : undefined;

    const pendingTasks = tasks
      .filter((t) => !t.completed)
      .slice(0, 10)
      .map((t) => ({
        title: t.title,
        priority: t.priority,
        dueTime: t.dueTime || undefined
      }));
    const completedTasksCount = tasks.filter((t) => t.completed).length;

    const upcomingStudy = sortStudyEntries(studyEntries)
      .filter((s) => !isStudyEntryPast(s, now))
      .slice(0, 5)
      .map(
        (s) =>
          `${s.subject}${s.dateStr ? ` (${s.dateStr})` : ''} ${formatStudyTimeRange(s)}${
            s.room ? ` · ${s.room}` : ''
          }`
      );

    const upcomingEvents = sortPersonalEvents(personalEvents)
      .filter((ev) => {
        const eff = getEffectiveEventDate(ev, now);
        return eff ? eff.diffDays >= 0 : true;
      })
      .slice(0, 5)
      .map(
        (ev) =>
          `${ev.title} (${ev.dateStr}${
            formatEventTimeDisplay(ev) ? ` · ${formatEventTimeDisplay(ev)}` : ''
          })`
      );

    return {
      userName: shortName || undefined,
      currentTimeLabel,
      todayShift,
      weather: weather
        ? {
            locationName: weather.locationName,
            temperature: weather.temperature,
            apparentTemperature: weather.apparentTemperature,
            conditionLabel: weather.conditionLabel,
            humidity: weather.humidity,
            isRainingNow: weather.isRainingNow,
            maxRainProbNext6h: weather.maxRainProbNext6h,
            adviceText: weather.adviceText
          }
        : null,
      pendingTasks,
      completedTasksCount,
      upcomingStudy,
      upcomingEvents,
      todayReportSummary,
      quickNotesCount: quickNotes.length
    };
  };

  const speakMessage = (msgId: string, text: string) => {
    if (speakingMsgId === msgId) {
      setSpeakingMsgId(null);
      void stopVietnameseAlert();
      return;
    }
    setSpeakingMsgId(msgId);
    void speakVietnameseWelcome(cleanPlainText(text), {
      onStart: () => setSpeakingMsgId(msgId),
      onEnd: () => setSpeakingMsgId((cur) => (cur === msgId ? null : cur))
    }).then((status) => {
      if (status !== 'spoken') {
        setSpeakingMsgId((cur) => (cur === msgId ? null : cur));
      }
    });
  };

  const sendMessage = async (rawPrompt: string, opts?: { forceSpeak?: boolean }) => {
    const text = rawPrompt.trim();
    if (!text || isSending) return;
    onHaptic();

    const userMsg: AssistantMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now()
    };

    const historyForApi = messages
      .filter((m) => !m.isError)
      .slice(-10)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setIsSending(true);

    try {
      const response = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyForApi,
          context: buildWorkspaceContext()
        })
      });

      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data?.reply !== 'string' || !data.reply.trim()) {
        throw new Error(
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : 'Không thể kết nối Trợ lý mini lúc này.'
        );
      }

      const replyMsg: AssistantMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: cleanPlainText(data.reply),
        timestamp: Date.now()
      };
      setMessages((prev) => [...prev, replyMsg]);

      if (autoSpeakReply || opts?.forceSpeak) {
        speakMessage(replyMsg.id, replyMsg.text);
      }
    } catch (err: any) {
      const errMsg: AssistantMessage = {
        id: `e_${Date.now()}`,
        role: 'assistant',
        text: err?.message || 'Đã xảy ra lỗi kết nối. Bạn thử gửi lại nhé.',
        timestamp: Date.now(),
        isError: true
      };
      setMessages((prev) => [...prev, errMsg]);
    } finally {
      setIsSending(false);
    }
  };

  sendMessageRef.current = sendMessage;

  const startWebSpeechFallback = () => {
    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      showVoiceFeedback('Trình duyệt không hỗ trợ thu âm giọng nói.');
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = 'vi-VN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setVoiceFeedback(null);
        setVoiceMode('recording');
      };
      recognition.onend = () => {
        setVoiceMode('idle');
      };
      recognition.onerror = (ev: any) => {
        setVoiceMode('idle');
        const code = ev?.error || '';
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          showVoiceFeedback('Hãy cấp quyền Micro cho trình duyệt rồi thử lại.');
        } else if (code === 'no-speech') {
          showVoiceFeedback('Chưa nghe thấy giọng nói, bạn thử nói lại nhé.');
        } else if (code !== 'aborted') {
          showVoiceFeedback('Không thể nhận diện giọng nói lúc này.');
        }
      };
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript;
        if (typeof transcript === 'string' && transcript.trim()) {
          const spoken = transcript.trim();
          setVoiceMode('idle');
          void sendMessageRef.current(spoken, { forceSpeak: true });
        }
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setVoiceMode('idle');
      showVoiceFeedback('Không thể khởi động Micro trên trình duyệt này.');
    }
  };

  const cancelVoiceRecording = () => {
    onHaptic();
    cancelRecordingRef.current = true;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // ignore
      }
    }
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    cleanupMediaStream();
    setVoiceMode('idle');
  };

  const handleToggleVoiceInput = async () => {
    if (!supportsVoiceInput || voiceMode === 'transcribing') return;
    onHaptic();
    setVoiceFeedback(null);

    // Stop active recording -> triggers onstop transcription
    if (voiceMode === 'recording') {
      cancelRecordingRef.current = false;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          cleanupMediaStream();
          setVoiceMode('idle');
        }
        return;
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
        setVoiceMode('idle');
      }
      return;
    }

    // Stop any currently playing assistant speech before listening & unlock TTS on gesture
    setSpeakingMsgId(null);
    void stopVietnameseAlert();
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    } catch {
      // ignore
    }

    // Primary path: MediaRecorder + auto-silence stop -> Gemini 3.5 Transcribe -> auto-send & auto-speak
    if (supportsMediaRecorder) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaStreamRef.current = stream;
        audioChunksRef.current = [];
        cancelRecordingRef.current = false;
        noSpeechTimeoutRef.current = false;

        const mimeType = pickSupportedAudioMimeType();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const finalMime = recorder.mimeType || mimeType || 'audio/webm';
          cleanupMediaStream();
          mediaRecorderRef.current = null;

          if (cancelRecordingRef.current) {
            setVoiceMode('idle');
            return;
          }

          if (noSpeechTimeoutRef.current) {
            setVoiceMode('idle');
            showVoiceFeedback('Chưa nghe thấy bạn nói, thử nhấn micro và nói lại nhé.');
            return;
          }

          const audioBlob = new Blob(audioChunksRef.current, { type: finalMime });
          audioChunksRef.current = [];

          if (audioBlob.size < 600) {
            setVoiceMode('idle');
            showVoiceFeedback('Đoạn nói quá ngắn, bạn nhấn mic rồi nói rõ hơn nhé.');
            return;
          }

          setVoiceMode('transcribing');
          try {
            const audioBase64 = await blobToBase64(audioBlob);
            const res = await fetch('/api/assistant/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: finalMime
              })
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || typeof data?.text !== 'string' || !data.text.trim()) {
              throw new Error(
                typeof data?.error === 'string' && data.error.trim()
                  ? data.error
                  : 'Không nghe rõ giọng nói, bạn thử nói lại nhé.'
              );
            }
            const recognized = data.text.trim();
            setVoiceMode('idle');
            // Automatically submit ("tự nhấn enter") and let assistant speak back
            void sendMessageRef.current(recognized, { forceSpeak: true });
            return;
          } catch (err: any) {
            showVoiceFeedback(err?.message || 'Không thể chuyển giọng nói thành chữ.');
          } finally {
            setVoiceMode('idle');
          }
        };

        mediaRecorderRef.current = recorder;
        recorder.start(250);
        setVoiceMode('recording');

        // Start lightweight silence detection so finishing a sentence auto-submits hands-free
        try {
          const AudioCtxCtor =
            window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtxCtor) {
            const audioCtx: AudioContext = new AudioCtxCtor();
            audioContextRef.current = audioCtx;
            const source = audioCtx.createMediaStreamSource(stream);
            const analyser = audioCtx.createAnalyser();
            analyser.fftSize = 1024;
            source.connect(analyser);

            const samples = new Uint8Array(analyser.fftSize);
            const startedAt = Date.now();
            let hasDetectedSpeech = false;
            let speechFrames = 0;
            let lastSpeechAt = startedAt;

            vadTimerRef.current = window.setInterval(() => {
              if (recorder.state !== 'recording') return;
              analyser.getByteTimeDomainData(samples);
              let sumSq = 0;
              for (let i = 0; i < samples.length; i++) {
                const v = (samples[i] - 128) / 128;
                sumSq += v * v;
              }
              const rms = Math.sqrt(sumSq / samples.length);
              const nowMs = Date.now();

              if (rms > 0.022) {
                speechFrames += 1;
                if (speechFrames >= 2) {
                  hasDetectedSpeech = true;
                }
                lastSpeechAt = nowMs;
              }

              // Auto-stop ~1.45s after the user finishes speaking
              if (hasDetectedSpeech && nowMs - lastSpeechAt >= 1450) {
                if (recorder.state === 'recording') {
                  recorder.stop();
                }
              } else if (!hasDetectedSpeech && nowMs - startedAt >= 7500) {
                noSpeechTimeoutRef.current = true;
                if (recorder.state === 'recording') {
                  recorder.stop();
                }
              }
            }, 100);
          }
        } catch {
          // If AudioContext fails, manual tap-to-stop still works cleanly
        }

        return;
      } catch (err: any) {
        cleanupMediaStream();
        const errName = err?.name || '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          showVoiceFeedback('Hãy bật quyền Micro cho trang này trong cài đặt trình duyệt.');
          return;
        }
        if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          showVoiceFeedback('Không tìm thấy Micro trên thiết bị.');
          return;
        }
        // Try Web Speech fallback if MediaRecorder fails for another reason
        if (supportsSpeechRecognition) {
          startWebSpeechFallback();
          return;
        }
        showVoiceFeedback('Không thể mở Micro lúc này. Bạn thử lại nhé.');
        return;
      }
    }

    // Secondary fallback if MediaRecorder is unavailable
    startWebSpeechFallback();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(inputText);
  };

  const formattedRecordingTime = `0:${String(recordingSeconds).padStart(2, '0')}`;

  return (
    <>
      {/* Floating Liquid-Glass Mini Assistant Launcher */}
      {!isOpen && (
        <button
          type="button"
          onClick={() => {
            onHaptic();
            setIsOpen(true);
          }}
          aria-label="Mở Trợ lý mini"
          title="Trợ lý mini"
          className="soft-glass-dock fixed bottom-[92px] right-4 md:bottom-6 md:right-6 z-40 h-12 px-3.5 md:px-4 rounded-full inline-flex items-center gap-2 text-light-on-surface dark:text-dark-on-surface hover:scale-[1.03] active:scale-[0.96] transition-transform cursor-pointer touch-manipulation"
        >
          <span className="w-7 h-7 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center shrink-0 shadow-sm">
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              auto_awesome
            </span>
          </span>
          <span className="text-[13px] font-semibold tracking-[-0.1px] pr-0.5">
            Trợ lý
          </span>
          {weather && (
            <span className="hidden sm:inline-flex items-center text-[11.5px] font-semibold tabular-nums text-light-on-surface-variant dark:text-dark-on-surface-variant border-l border-light-outline-variant/75 dark:border-dark-outline-variant/75 pl-2">
              {weather.temperature}°C
            </span>
          )}
        </button>
      )}

      {/* Compact Liquid-Glass Mini Assistant Panel */}
      {isOpen && (
        <section
          role="dialog"
          aria-label="Trợ lý mini ToolHub"
          className="soft-glass-modal fixed bottom-[96px] right-3 left-3 sm:left-auto sm:right-5 md:bottom-6 md:right-6 z-50 sm:w-[400px] max-h-[min(72vh,560px)] rounded-[24px] flex flex-col overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-[11px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  auto_awesome
                </span>
              </div>
              <div className="min-w-0">
                <h2 className="text-[14px] font-bold text-light-on-surface dark:text-dark-on-surface leading-tight truncate">
                  Trợ lý mini
                </h2>
                <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  {weather
                    ? `${weather.locationName} · ${weather.temperature}°C · ${weather.conditionLabel}`
                    : 'Hỏi lịch làm, thời tiết, việc cần làm'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onHaptic();
                  setAutoSpeakReply((prev) => {
                    const next = !prev;
                    try {
                      localStorage.setItem('toolhub_assistant_auto_speak_v1', String(next));
                    } catch {
                      // ignore
                    }
                    if (!next) void stopVietnameseAlert();
                    return next;
                  });
                }}
                title={autoSpeakReply ? 'Tắt tự đọc câu trả lời' : 'Bật tự đọc câu trả lời'}
                aria-label={autoSpeakReply ? 'Tắt tự đọc câu trả lời' : 'Bật tự đọc câu trả lời'}
                className={`w-7 h-7 rounded-[9px] inline-flex items-center justify-center transition-colors cursor-pointer ${
                  autoSpeakReply
                    ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {autoSpeakReply ? 'volume_up' : 'volume_off'}
                </span>
              </button>

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onHaptic();
                    setMessages([]);
                    setSpeakingMsgId(null);
                    void stopVietnameseAlert();
                  }}
                  title="Xóa cuộc trò chuyện"
                  aria-label="Xóa cuộc trò chuyện"
                  className="w-7 h-7 rounded-[9px] inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80 transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    delete_sweep
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onHaptic();
                  setIsOpen(false);
                }}
                title="Thu gọn"
                aria-label="Đóng Trợ lý mini"
                className="w-7 h-7 rounded-[9px] inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </div>
          </div>

          {/* Chat Messages Area */}
          <div
            ref={listRef}
            className="flex-1 overflow-y-auto soft-glass-scroll px-3.5 py-3 flex flex-col gap-2.5 min-h-[210px]"
          >
            {messages.length === 0 ? (
              <div className="flex flex-col gap-3">
                <div className="rounded-[16px] rounded-tl-[6px] bg-light-surface-variant/75 dark:bg-dark-surface-variant/75 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-3.5 py-2.5 text-[13px] leading-relaxed text-light-on-surface dark:text-dark-on-surface">
                  <p className="font-semibold">
                    Chào {shortName || 'bạn'}! Mình là Trợ lý mini của bạn.
                  </p>
                  <p className="text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1">
                    {weather
                      ? weather.adviceText
                      : 'Bạn có thể hỏi nhanh về thời tiết, lịch làm hôm nay, việc cần làm hoặc nhờ soạn tin nhắn gửi khách.'}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => void sendMessage(item.prompt)}
                      className="px-2.5 py-1.5 rounded-[11px] text-[12px] font-medium bg-light-surface/85 dark:bg-dark-surface/85 border border-light-outline-variant/80 dark:border-dark-outline-variant/80 text-light-on-surface dark:text-dark-on-surface hover:border-light-primary/60 dark:hover:border-dark-primary/60 hover:text-light-primary dark:hover:text-dark-primary active:scale-[0.98] transition-all cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isSpeakingThis = speakingMsgId === msg.id;
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[88%] rounded-[16px] px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                        isUser
                          ? 'rounded-tr-[6px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : msg.isError
                            ? 'rounded-tl-[6px] bg-delete-red/12 text-delete-red border border-delete-red/30'
                            : 'rounded-tl-[6px] bg-light-surface-variant/80 dark:bg-dark-surface-variant/80 text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant/60 dark:border-dark-outline-variant/60'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {!isUser && !msg.isError && (
                      <div className="flex items-center gap-1 mt-1 px-1">
                        <button
                          type="button"
                          onClick={() => {
                            onHaptic();
                            speakMessage(msg.id, msg.text);
                          }}
                          title={isSpeakingThis ? 'Dừng đọc' : 'Đọc câu trả lời'}
                          aria-label={isSpeakingThis ? 'Dừng đọc' : 'Đọc câu trả lời'}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[7px] text-[11px] transition-colors cursor-pointer ${
                            isSpeakingThis
                              ? 'text-light-primary dark:text-dark-primary bg-light-primary-container/70 dark:bg-dark-primary-container/70 font-medium'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            {isSpeakingThis ? 'stop_circle' : 'volume_up'}
                          </span>
                          <span>{isSpeakingThis ? 'Dừng' : 'Đọc'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onHaptic();
                            onCopyText(msg.text, 'Đã sao chép câu trả lời');
                          }}
                          title="Sao chép"
                          aria-label="Sao chép câu trả lời"
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[7px] text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[13.5px]" aria-hidden="true">
                            content_copy
                          </span>
                          <span>Chép</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {isSending && (
              <div className="flex items-start">
                <div className="rounded-[16px] rounded-tl-[6px] bg-light-surface-variant/80 dark:bg-dark-surface-variant/80 border border-light-outline-variant/60 dark:border-dark-outline-variant/60 px-3.5 py-2.5 inline-flex items-center gap-1.5 text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  <span
                    className="material-symbols-outlined text-[16px] animate-spin text-light-primary dark:text-dark-primary"
                    aria-hidden="true"
                  >
                    progress_activity
                  </span>
                  <span>Trợ lý đang suy nghĩ...</span>
                </div>
              </div>
            )}
          </div>

          {/* Live Voice Status / Error Strip */}
          {(voiceMode !== 'idle' || voiceFeedback) && (
            <div className="px-3 py-1.5 border-t border-light-outline-variant/60 dark:border-dark-outline-variant/60 flex items-center justify-between gap-2 text-[12px] shrink-0 bg-light-surface/70 dark:bg-dark-surface/70">
              {voiceMode === 'recording' ? (
                <>
                  <div className="flex items-center gap-2 text-delete-red font-medium min-w-0">
                    <span className="w-2 h-2 rounded-full bg-delete-red animate-pulse shrink-0" />
                    <span className="truncate tabular-nums">
                      Đang nghe {formattedRecordingTime} · Dừng nói sẽ tự gửi
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={cancelVoiceRecording}
                    className="text-[11.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface px-1.5 py-0.5 rounded cursor-pointer shrink-0"
                  >
                    Hủy
                  </button>
                </>
              ) : voiceMode === 'transcribing' ? (
                <div className="flex items-center gap-1.5 text-light-primary dark:text-dark-primary font-medium">
                  <span className="material-symbols-outlined text-[15px] animate-spin" aria-hidden="true">
                    progress_activity
                  </span>
                  <span>Đang nhận diện và tự gửi...</span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 w-full text-amber-800 dark:text-amber-200">
                  <span className="leading-snug">{voiceFeedback}</span>
                  <button
                    type="button"
                    onClick={() => setVoiceFeedback(null)}
                    aria-label="Đóng thông báo"
                    className="shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">close</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Input Composer */}
          <form
            onSubmit={handleSubmit}
            className="p-2.5 border-t border-light-outline-variant/70 dark:border-dark-outline-variant/70 flex items-center gap-1.5 shrink-0"
          >
            {supportsVoiceInput && (
              <button
                type="button"
                onClick={() => void handleToggleVoiceInput()}
                disabled={voiceMode === 'transcribing' || isSending}
                title={
                  voiceMode === 'recording'
                    ? 'Dừng ghi âm và chuyển thành chữ'
                    : 'Nhấn để nói tiếng Việt'
                }
                aria-label={
                  voiceMode === 'recording'
                    ? 'Dừng ghi âm và chuyển thành chữ'
                    : 'Nhập bằng giọng nói'
                }
                className={`w-10 h-10 rounded-[12px] inline-flex items-center justify-center shrink-0 transition-all cursor-pointer touch-manipulation active:scale-[0.94] disabled:opacity-50 ${
                  voiceMode === 'recording'
                    ? 'bg-delete-red text-white shadow-sm'
                    : voiceMode === 'transcribing'
                      ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary'
                      : 'bg-light-surface-variant/85 dark:bg-dark-surface-variant/85 text-light-on-surface dark:text-dark-on-surface hover:text-light-primary dark:hover:text-dark-primary'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[19px] ${
                    voiceMode === 'transcribing' ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                >
                  {voiceMode === 'recording'
                    ? 'stop'
                    : voiceMode === 'transcribing'
                      ? 'progress_activity'
                      : 'mic'}
                </span>
              </button>
            )}

            <input
              ref={inputRef}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                voiceMode === 'recording'
                  ? 'Đang nghe bạn nói...'
                  : voiceMode === 'transcribing'
                    ? 'Đang nhận diện giọng nói...'
                    : 'Hỏi trợ lý mini...'
              }
              disabled={isSending || voiceMode === 'transcribing'}
              className="flex-1 min-w-0 bg-light-background/85 dark:bg-dark-background/85 border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
            />

            <button
              type="submit"
              disabled={!inputText.trim() || isSending || voiceMode !== 'idle'}
              aria-label="Gửi tin nhắn"
              className="w-10 h-10 rounded-[12px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center justify-center shrink-0 disabled:opacity-45 hover:opacity-95 active:scale-[0.95] transition-all cursor-pointer touch-manipulation"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                send
              </span>
            </button>
          </form>
        </section>
      )}
    </>
  );
};
