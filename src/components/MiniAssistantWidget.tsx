import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PersonalEvent,
  PersonalEventCategory,
  QuickNote,
  QuickNoteColor,
  ScheduleEntry,
  ShiftCategory,
  StudyEntry,
  StudyMode,
  StudySession,
  TaskItem,
  TaskPriority
} from '../types';
import {
  WEEKDAY_DISPLAY,
  WEEKDAY_ORDER,
  getWeekdayKeyFromDate,
  isScheduleEntryToday,
  sortScheduleEntries
} from '../utils/scheduleParser';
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
import {
  VIETNAM_CITIES,
  WeatherLocation,
  WeatherSnapshot,
  searchCitiesVi
} from '../utils/weatherService';
import { Capacitor } from '@capacitor/core';
import { getAuthBridgeBaseUrl } from '../firebase';
import {
  openAndroidBackgroundAlarmSettings,
  speakVietnameseWelcome,
  stopVietnameseAlert
} from '../utils/voiceAlert';
import {
  isTaskScheduledForToday,
  normalizeTaskDueDate
} from '../utils/taskReminderHelpers';
import { resolveEffectiveSalutation } from '../utils/inspirationalQuotes';
import {
  getLunarDateFromDate,
  getUpcomingVietnameseHolidays,
  getVietnameseHolidaysForDate
} from '../utils/vietnameseLunar';

function isNativeWebViewOrigin(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof window === 'undefined') return false;
  const { protocol, hostname } = window.location;
  if (protocol === 'capacitor:' || protocol === 'file:') return true;
  if (protocol === 'https:' && hostname === 'localhost') return true;
  return false;
}

function getAssistantApiUrl(path: string): string {
  const explicitEnv =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim().replace(/\/+$/, '')
      : '';
  if (explicitEnv && /^https?:\/\//i.test(explicitEnv)) {
    return `${explicitEnv}${path}`;
  }
  if (isNativeWebViewOrigin()) {
    return `${getAuthBridgeBaseUrl()}${path}`;
  }
  return path;
}

interface AssistantActionPayload {
  type:
    | 'add_work_shift'
    | 'update_work_shift'
    | 'delete_work_shift'
    | 'add_personal_event'
    | 'update_personal_event'
    | 'delete_personal_event'
    | 'add_task'
    | 'update_task'
    | 'delete_task'
    | 'complete_task'
    | 'add_study_entry'
    | 'update_study_entry'
    | 'delete_study_entry'
    | 'add_quick_note'
    | 'update_quick_note'
    | 'delete_quick_note'
    | 'change_weather_city'
    | 'set_preferred_name';
  payload: Record<string, any>;
  summary: string;
}

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
  isError?: boolean;
  actionSummaries?: string[];
}

interface MiniAssistantWidgetProps {
  userDisplayName?: string | null;
  preferredName?: string;
  onSavePreferredName?: (name: string) => void;
  weather?: WeatherSnapshot | null;
  tasks: TaskItem[];
  schedules: ScheduleEntry[];
  studyEntries: StudyEntry[];
  personalEvents: PersonalEvent[];
  quickNotes: QuickNote[];
  todayReportSummary: string;
  onAddTask: (data: {
    title: string;
    priority: TaskPriority;
    dueDate?: string;
    dueTime?: string;
    note?: string;
  }) => Promise<void> | void;
  onUpdateTask: (
    id: string,
    data: {
      title: string;
      priority: TaskPriority;
      dueDate?: string;
      dueTime?: string;
      note?: string;
    }
  ) => Promise<void> | void;
  onDeleteTaskDirect: (id: string) => Promise<void> | void;
  onToggleTask: (id: string) => Promise<void> | void;
  onSaveSingleSchedule: (
    entry: Omit<ScheduleEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onDeleteScheduleDirect: (id: string) => Promise<void> | void;
  onSavePersonalEvent: (
    event: Omit<PersonalEvent, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onDeletePersonalEventDirect: (id: string) => Promise<void> | void;
  onSaveSingleStudy: (
    entry: Omit<StudyEntry, 'id'> & { id?: string }
  ) => Promise<void> | void;
  onDeleteStudyDirect: (id: string) => Promise<void> | void;
  onAddQuickNote: (data: {
    title?: string;
    content: string;
    color: QuickNoteColor;
    isPinned?: boolean;
  }) => Promise<void> | void;
  onUpdateQuickNote: (
    id: string,
    data: {
      title?: string;
      content: string;
      color: QuickNoteColor;
      isPinned: boolean;
    }
  ) => Promise<void> | void;
  onDeleteQuickNoteDirect: (id: string) => Promise<void> | void;
  onSelectWeatherLocation?: (loc: WeatherLocation) => void;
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

function parseAssistantDateStr(raw: string): {
  dateStr: string;
  shortDate: string;
  weekdayKey: string;
  dayLabel: string;
} {
  const now = new Date();
  let dateObj: Date | null = null;
  const trimmed = (raw || '').trim();

  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?$/);

  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const mo = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    dateObj = new Date(y, mo - 1, d);
  } else if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const mo = Number(dmyMatch[2]);
    let y = dmyMatch[3] ? Number(dmyMatch[3]) : now.getFullYear();
    if (y < 100) y += 2000;
    dateObj = new Date(y, mo - 1, d);
  }

  if (!dateObj || Number.isNaN(dateObj.getTime())) {
    dateObj = now;
  }

  const dd = String(dateObj.getDate()).padStart(2, '0');
  const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dateObj.getFullYear();
  const weekdayKey = getWeekdayKeyFromDate(dateObj);
  const shortDate = `${dd}/${mm}`;
  const dateStr = `${dd}/${mm}/${yyyy}`;
  const dayLabel = `${WEEKDAY_DISPLAY[weekdayKey] || weekdayKey}, ${shortDate}`;
  return { dateStr, shortDate, weekdayKey, dayLabel };
}

function inferShiftType(rawType: unknown, shiftName: string, timeRange: string): ShiftCategory {
  if (
    rawType === 'morning' ||
    rawType === 'afternoon' ||
    rawType === 'full' ||
    rawType === 'off' ||
    rawType === 'other'
  ) {
    return rawType;
  }
  const combined = `${shiftName} ${timeRange}`.toLowerCase();
  if (/\boff\b|nghỉ/.test(combined)) return 'off';
  if (/full|cả ngày/.test(combined)) return 'full';
  if (/sáng/.test(combined)) return 'morning';
  if (/chiều|tối/.test(combined)) return 'afternoon';
  const startMatch = timeRange.match(/(\d{1,2})[:h]/);
  if (startMatch) {
    const startH = Number(startMatch[1]);
    if (startH < 12) return 'morning';
    if (startH >= 12) return 'afternoon';
  }
  return 'other';
}

function inferStudySession(rawSession: unknown, startTime: string): StudySession {
  if (rawSession === 'morning' || rawSession === 'afternoon' || rawSession === 'evening') {
    return rawSession;
  }
  const match = startTime.match(/(\d{1,2})/);
  if (match) {
    const h = Number(match[1]);
    if (h >= 18) return 'evening';
    if (h >= 12) return 'afternoon';
  }
  return 'morning';
}

function normalizeVietnameseForMatch(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

export const MiniAssistantWidget: React.FC<MiniAssistantWidgetProps> = ({
  userDisplayName,
  preferredName = '',
  onSavePreferredName,
  weather,
  tasks,
  schedules,
  studyEntries,
  personalEvents,
  quickNotes,
  todayReportSummary,
  onAddTask,
  onUpdateTask,
  onDeleteTaskDirect,
  onToggleTask,
  onSaveSingleSchedule,
  onDeleteScheduleDirect,
  onSavePersonalEvent,
  onDeletePersonalEventDirect,
  onSaveSingleStudy,
  onDeleteStudyDirect,
  onAddQuickNote,
  onUpdateQuickNote,
  onDeleteQuickNoteDirect,
  onSelectWeatherLocation,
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

  const shortName = useMemo(
    () => resolveEffectiveSalutation(preferredName, userDisplayName),
    [preferredName, userDisplayName]
  );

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

    const todayTasks = tasks.filter((t) => isTaskScheduledForToday(t));
    const pendingTasks = todayTasks
      .filter((t) => !t.completed)
      .slice(0, 10)
      .map((t) => ({
        id: t.id,
        title: t.title,
        priority: t.priority,
        dueDate: t.dueDate || undefined,
        dueTime: t.dueTime || undefined
      }));
    const completedTasksCount = todayTasks.filter((t) => t.completed).length;

    const allTasks = tasks.slice(0, 25).map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      dueDate: t.dueDate || undefined,
      dueTime: t.dueTime || undefined,
      completed: t.completed,
      note: t.note || undefined
    }));

    const workShifts = sortScheduleEntries(schedules, now)
      .slice(0, 30)
      .map((s) => ({
        id: s.id,
        dateStr: s.dateStr || '',
        dayLabel: s.dayLabel || undefined,
        shiftName: s.shiftName,
        timeRange: s.timeRange || undefined,
        shiftType: s.shiftType,
        isCoveredByOther: Boolean(s.isCoveredByOther),
        coveredBy: s.coveredBy || undefined,
        note: s.note || undefined
      }));

    const sortedStudies = sortStudyEntries(studyEntries);
    const studyItems = sortedStudies.slice(0, 20).map((s) => ({
      id: s.id,
      subject: s.subject,
      dateStr: s.dateStr || undefined,
      weekdayKey: s.weekdayKey || undefined,
      startTime: s.startTime || undefined,
      endTime: s.endTime || undefined,
      room: s.room || undefined,
      mode: s.mode
    }));

    const upcomingStudy = sortedStudies
      .filter((s) => !isStudyEntryPast(s, now))
      .slice(0, 5)
      .map(
        (s) =>
          `${s.subject}${s.dateStr ? ` (${s.dateStr})` : ''} ${formatStudyTimeRange(s)}${
            s.room ? ` · ${s.room}` : ''
          }`
      );

    const sortedEvents = sortPersonalEvents(personalEvents);
    const eventItems = sortedEvents.slice(0, 20).map((ev) => ({
      id: ev.id,
      title: ev.title,
      dateStr: ev.dateStr,
      startTime: ev.allDay ? undefined : ev.startTime || undefined,
      endTime: ev.allDay ? undefined : ev.endTime || undefined,
      category: ev.category,
      location: ev.location || undefined
    }));

    const upcomingEvents = sortedEvents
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

    const noteItems = quickNotes.slice(0, 15).map((n) => ({
      id: n.id,
      title: n.title || undefined,
      content: n.content.slice(0, 120),
      isPinned: Boolean(n.isPinned)
    }));

    // Build a 10-day solar + lunar calendar reference plus upcoming Vietnamese holidays
    const todayLunar = getLunarDateFromDate(now);
    const todayHolidays = getVietnameseHolidaysForDate(now, todayLunar);
    const calParts: string[] = [];
    for (let offset = 0; offset < 10; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
      const dStr = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
        2,
        '0'
      )}/${d.getFullYear()}`;
      const dLunar = getLunarDateFromDate(d);
      const prefix =
        offset === 0 ? 'Hôm nay' : offset === 1 ? 'Ngày mai' : offset === 2 ? 'Ngày kia' : '';
      const wkName = WEEKDAYS_VI[d.getDay()];
      calParts.push(
        prefix
          ? `${prefix} (${wkName} ${dStr} · ${dLunar.compactDateLabel})`
          : `${wkName} ${dStr} (${dLunar.compactDateLabel})`
      );
    }
    const upcomingHolidays = getUpcomingVietnameseHolidays(now, 90)
      .slice(0, 8)
      .map((h) => {
        const ddStr = `${String(h.dateObj.getDate()).padStart(2, '0')}/${String(
          h.dateObj.getMonth() + 1
        ).padStart(2, '0')}/${h.dateObj.getFullYear()}`;
        return `${h.name} (${ddStr} · ${h.lunar.compactDateLabel}${
          h.isPublicHoliday ? ' · Nghỉ lễ' : ''
        })`;
      });

    const calendarReference = [
      calParts.join(' | '),
      `Âm lịch hôm nay: ${todayLunar.fullLabel}${
        todayHolidays.length > 0 ? ` · Ngày lễ hôm nay: ${todayHolidays.map((h) => h.name).join(', ')}` : ''
      }`,
      upcomingHolidays.length > 0 ? `Ngày lễ sắp tới: ${upcomingHolidays.join(' ; ')}` : ''
    ]
      .filter(Boolean)
      .join('\n');

    return {
      userName: shortName || undefined,
      currentTimeLabel,
      calendarReference,
      todayShift,
      workShifts,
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
      allTasks,
      completedTasksCount,
      studyItems,
      upcomingStudy,
      eventItems,
      upcomingEvents,
      noteItems,
      todayReportSummary,
      quickNotesCount: quickNotes.length
    };
  };

  const normalizeDateComparable = (raw?: string): string => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return '';
    const iso = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (iso) {
      return `${String(Number(iso[3])).padStart(2, '0')}/${String(Number(iso[2])).padStart(2, '0')}/${iso[1]}`;
    }
    const dmy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?$/);
    if (dmy) {
      const dd = String(Number(dmy[1])).padStart(2, '0');
      const mm = String(Number(dmy[2])).padStart(2, '0');
      if (dmy[3]) {
        const yyyy = Number(dmy[3]) < 100 ? 2000 + Number(dmy[3]) : Number(dmy[3]);
        return `${dd}/${mm}/${yyyy}`;
      }
      return `${dd}/${mm}`;
    }
    return trimmed;
  };

  const datesMatch = (a?: string, b?: string): boolean => {
    const na = normalizeDateComparable(a);
    const nb = normalizeDateComparable(b);
    if (!na || !nb) return false;
    if (na === nb) return true;
    return na.slice(0, 5) === nb.slice(0, 5);
  };

  const findMatchingSchedule = (p: Record<string, any>): ScheduleEntry | undefined => {
    const id = String(p.id || '').trim();
    if (id) {
      const exact = schedules.find((s) => s.id === id);
      if (exact) return exact;
    }
    const targetDate = String(p.targetDateStr || p.dateStr || '').trim();
    const targetNameNorm = normalizeVietnameseForMatch(String(p.targetShiftName || ''));
    const byDate = targetDate
      ? schedules.filter(
          (s) =>
            datesMatch(s.dateStr, targetDate) ||
            (s.dayLabel && datesMatch(s.dayLabel.split(',').pop(), targetDate))
        )
      : schedules;
    if (targetNameNorm) {
      const matchWithName = byDate.find(
        (s) =>
          normalizeVietnameseForMatch(s.shiftName).includes(targetNameNorm) ||
          targetNameNorm.includes(normalizeVietnameseForMatch(s.shiftName))
      );
      if (matchWithName) return matchWithName;
    }
    if (targetDate && byDate.length > 0) return byDate[0];
    if (targetNameNorm) {
      return schedules.find((s) =>
        normalizeVietnameseForMatch(s.shiftName).includes(targetNameNorm)
      );
    }
    return undefined;
  };

  const findMatchingTask = (p: Record<string, any>, onlyIncomplete = false): TaskItem | undefined => {
    const pool = onlyIncomplete ? tasks.filter((t) => !t.completed) : tasks;
    const id = String(p.id || '').trim();
    if (id) {
      const exact = pool.find((t) => t.id === id) || tasks.find((t) => t.id === id);
      if (exact) return exact;
    }
    const queryNorm = normalizeVietnameseForMatch(String(p.targetTitle || p.taskTitle || ''));
    if (!queryNorm) return undefined;
    return pool.find(
      (t) =>
        normalizeVietnameseForMatch(t.title).includes(queryNorm) ||
        queryNorm.includes(normalizeVietnameseForMatch(t.title))
    );
  };

  const findMatchingEvent = (p: Record<string, any>): PersonalEvent | undefined => {
    const id = String(p.id || '').trim();
    if (id) {
      const exact = personalEvents.find((ev) => ev.id === id);
      if (exact) return exact;
    }
    const targetTitleNorm = normalizeVietnameseForMatch(String(p.targetTitle || ''));
    const targetDate = String(p.targetDateStr || '').trim();
    const byDate = targetDate
      ? personalEvents.filter((ev) => datesMatch(ev.dateStr, targetDate))
      : personalEvents;
    if (targetTitleNorm) {
      const withTitle = byDate.find(
        (ev) =>
          normalizeVietnameseForMatch(ev.title).includes(targetTitleNorm) ||
          targetTitleNorm.includes(normalizeVietnameseForMatch(ev.title))
      );
      if (withTitle) return withTitle;
    }
    if (targetDate && byDate.length > 0) return byDate[0];
    if (targetTitleNorm) {
      return personalEvents.find((ev) =>
        normalizeVietnameseForMatch(ev.title).includes(targetTitleNorm)
      );
    }
    return undefined;
  };

  const findMatchingStudy = (p: Record<string, any>): StudyEntry | undefined => {
    const id = String(p.id || '').trim();
    if (id) {
      const exact = studyEntries.find((st) => st.id === id);
      if (exact) return exact;
    }
    const targetSubjNorm = normalizeVietnameseForMatch(String(p.targetSubject || ''));
    const targetDate = String(p.targetDateStr || '').trim();
    const byDate = targetDate
      ? studyEntries.filter((st) => datesMatch(st.dateStr, targetDate))
      : studyEntries;
    if (targetSubjNorm) {
      const withSubj = byDate.find(
        (st) =>
          normalizeVietnameseForMatch(st.subject).includes(targetSubjNorm) ||
          targetSubjNorm.includes(normalizeVietnameseForMatch(st.subject))
      );
      if (withSubj) return withSubj;
    }
    if (targetDate && byDate.length > 0) return byDate[0];
    if (targetSubjNorm) {
      return studyEntries.find((st) =>
        normalizeVietnameseForMatch(st.subject).includes(targetSubjNorm)
      );
    }
    return undefined;
  };

  const findMatchingNote = (p: Record<string, any>): QuickNote | undefined => {
    const id = String(p.id || '').trim();
    if (id) {
      const exact = quickNotes.find((n) => n.id === id);
      if (exact) return exact;
    }
    const queryNorm = normalizeVietnameseForMatch(String(p.targetQuery || ''));
    if (!queryNorm) return undefined;
    return quickNotes.find((n) => {
      const hay = normalizeVietnameseForMatch(`${n.title || ''} ${n.content || ''}`);
      return hay.includes(queryNorm) || queryNorm.includes(normalizeVietnameseForMatch(n.title || '___'));
    });
  };

  const executeAssistantActions = async (
    actions: AssistantActionPayload[]
  ): Promise<string[]> => {
    const executedSummaries: string[] = [];

    for (const action of actions) {
      const p = action?.payload || {};
      try {
        switch (action.type) {
          case 'add_work_shift': {
            const parsed = parseAssistantDateStr(String(p.dateStr || ''));
            const shiftName = String(p.shiftName || 'Ca làm').trim();
            const timeRange = String(p.timeRange || '').trim();
            const shiftType = inferShiftType(p.shiftType, shiftName, timeRange);
            await onSaveSingleSchedule({
              dayLabel: parsed.dayLabel,
              dateStr: parsed.dateStr,
              weekdayKey: parsed.weekdayKey,
              shiftName,
              shiftType,
              timeRange,
              note: String(p.note || '').trim(),
              isCoveredByOther: Boolean(p.isCoveredByOther),
              coveredBy: p.isCoveredByOther ? String(p.coveredBy || '').trim() : '',
              sortOrder:
                parsed.weekdayKey in WEEKDAY_ORDER
                  ? WEEKDAY_ORDER[parsed.weekdayKey]
                  : schedules.length
            });
            executedSummaries.push(action.summary);
            break;
          }

          case 'update_work_shift': {
            const existing = findMatchingSchedule(p);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy ca làm phù hợp để sửa');
              break;
            }
            const parsedNewDate = p.newDateStr
              ? parseAssistantDateStr(String(p.newDateStr))
              : null;
            const nextShiftName =
              typeof p.shiftName === 'string' && p.shiftName.trim()
                ? p.shiftName.trim()
                : existing.shiftName;
            const nextTimeRange =
              typeof p.timeRange === 'string' ? p.timeRange.trim() : existing.timeRange || '';
            const nextShiftType =
              p.shiftType !== undefined || p.shiftName !== undefined || p.timeRange !== undefined
                ? inferShiftType(p.shiftType, nextShiftName, nextTimeRange)
                : existing.shiftType;
            const nextCovered =
              typeof p.isCoveredByOther === 'boolean'
                ? p.isCoveredByOther
                : Boolean(existing.isCoveredByOther);
            const nextCoveredBy = nextCovered
              ? typeof p.coveredBy === 'string'
                ? p.coveredBy.trim()
                : existing.coveredBy || ''
              : '';
            const nextDateStr = parsedNewDate ? parsedNewDate.dateStr : existing.dateStr;
            const nextDayLabel = parsedNewDate ? parsedNewDate.dayLabel : existing.dayLabel;
            const nextWeekdayKey = parsedNewDate ? parsedNewDate.weekdayKey : existing.weekdayKey;
            await onSaveSingleSchedule({
              id: existing.id,
              dayLabel: nextDayLabel,
              dateStr: nextDateStr,
              weekdayKey: nextWeekdayKey,
              shiftName: nextShiftName,
              shiftType: nextShiftType,
              timeRange: nextTimeRange,
              note: typeof p.note === 'string' ? p.note.trim() : existing.note || '',
              isCoveredByOther: nextCovered,
              coveredBy: nextCoveredBy,
              sortOrder: existing.sortOrder
            });
            executedSummaries.push(
              `Đã sửa lịch làm: ${nextShiftName} (${nextDateStr}${
                nextTimeRange ? ` · ${nextTimeRange}` : ''
              })`
            );
            break;
          }

          case 'delete_work_shift': {
            const existing = findMatchingSchedule(p);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy ca làm phù hợp để xóa');
              break;
            }
            await onDeleteScheduleDirect(existing.id);
            executedSummaries.push(
              `Đã xóa lịch làm: ${existing.shiftName}${
                existing.dateStr ? ` (${existing.dateStr})` : ''
              }`
            );
            break;
          }

          case 'add_personal_event': {
            const parsed = parseAssistantDateStr(String(p.dateStr || ''));
            const title = String(p.title || '').trim();
            if (!title) break;
            const rawCat = String(p.category || 'other');
            const category: PersonalEventCategory =
              rawCat === 'wedding' ||
              rawCat === 'birthday' ||
              rawCat === 'family' ||
              rawCat === 'travel' ||
              rawCat === 'health'
                ? rawCat
                : 'other';
            const startTime = String(p.startTime || '').trim();
            const allDay =
              typeof p.allDay === 'boolean' ? p.allDay : startTime.length === 0;
            await onSavePersonalEvent({
              title,
              category,
              dateStr: parsed.dateStr,
              weekdayKey: parsed.weekdayKey,
              allDay,
              startTime: allDay ? '' : startTime,
              endTime: allDay ? '' : String(p.endTime || '').trim(),
              location: String(p.location || '').trim(),
              repeatYearly:
                typeof p.repeatYearly === 'boolean'
                  ? p.repeatYearly
                  : category === 'birthday',
              note: String(p.note || '').trim()
            });
            executedSummaries.push(action.summary);
            break;
          }

          case 'update_personal_event': {
            const existing = findMatchingEvent(p);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy sự kiện phù hợp để sửa');
              break;
            }
            const parsedNewDate = p.dateStr ? parseAssistantDateStr(String(p.dateStr)) : null;
            const rawCat = String(p.category || existing.category);
            const category: PersonalEventCategory =
              rawCat === 'wedding' ||
              rawCat === 'birthday' ||
              rawCat === 'family' ||
              rawCat === 'travel' ||
              rawCat === 'health'
                ? rawCat
                : 'other';
            const nextStartTime =
              typeof p.startTime === 'string' ? p.startTime.trim() : existing.startTime || '';
            const nextAllDay =
              typeof p.allDay === 'boolean'
                ? p.allDay
                : typeof p.startTime === 'string'
                ? nextStartTime.length === 0
                : existing.allDay;
            const nextTitle =
              typeof p.title === 'string' && p.title.trim() ? p.title.trim() : existing.title;
            const nextDateStr = parsedNewDate ? parsedNewDate.dateStr : existing.dateStr;
            await onSavePersonalEvent({
              id: existing.id,
              title: nextTitle,
              category,
              dateStr: nextDateStr,
              weekdayKey: parsedNewDate ? parsedNewDate.weekdayKey : existing.weekdayKey,
              allDay: nextAllDay,
              startTime: nextAllDay ? '' : nextStartTime,
              endTime: nextAllDay
                ? ''
                : typeof p.endTime === 'string'
                ? p.endTime.trim()
                : existing.endTime || '',
              location:
                typeof p.location === 'string' ? p.location.trim() : existing.location || '',
              repeatYearly:
                typeof p.repeatYearly === 'boolean' ? p.repeatYearly : existing.repeatYearly,
              note: typeof p.note === 'string' ? p.note.trim() : existing.note || ''
            });
            executedSummaries.push(`Đã sửa sự kiện: ${nextTitle} (${nextDateStr})`);
            break;
          }

          case 'delete_personal_event': {
            const existing = findMatchingEvent(p);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy sự kiện phù hợp để xóa');
              break;
            }
            await onDeletePersonalEventDirect(existing.id);
            executedSummaries.push(`Đã xóa sự kiện: ${existing.title} (${existing.dateStr})`);
            break;
          }

          case 'add_task': {
            const title = String(p.title || '').trim();
            if (!title) break;
            const priority: TaskPriority =
              p.priority === 'high' || p.priority === 'low' ? p.priority : 'medium';
            const rawDueDate = String(p.dueDate || '').trim();
            const normalizedDueDate = rawDueDate ? normalizeTaskDueDate(rawDueDate) : '';
            await onAddTask({
              title,
              priority,
              dueDate: normalizedDueDate || undefined,
              dueTime: String(p.dueTime || '').trim() || undefined,
              note: String(p.note || '').trim() || undefined
            });
            executedSummaries.push(action.summary);
            break;
          }

          case 'update_task': {
            const existing = findMatchingTask(p, false);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy việc cần làm phù hợp để sửa');
              break;
            }
            const nextTitle =
              typeof p.title === 'string' && p.title.trim() ? p.title.trim() : existing.title;
            const nextPriority: TaskPriority =
              p.priority === 'high' || p.priority === 'medium' || p.priority === 'low'
                ? p.priority
                : existing.priority;
            const nextDueDate =
              typeof p.dueDate === 'string' && p.dueDate.trim()
                ? normalizeTaskDueDate(p.dueDate.trim()) || existing.dueDate
                : existing.dueDate;
            const nextDueTime =
              typeof p.dueTime === 'string' ? p.dueTime.trim() : existing.dueTime || '';
            const nextNote = typeof p.note === 'string' ? p.note.trim() : existing.note || '';
            await onUpdateTask(existing.id, {
              title: nextTitle,
              priority: nextPriority,
              dueDate: nextDueDate,
              dueTime: nextDueTime,
              note: nextNote
            });
            executedSummaries.push(
              `Đã sửa việc cần làm: ${nextTitle}${nextDueTime ? ` (${nextDueTime})` : ''}`
            );
            break;
          }

          case 'delete_task': {
            const existing = findMatchingTask(p, false);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy việc cần làm phù hợp để xóa');
              break;
            }
            await onDeleteTaskDirect(existing.id);
            executedSummaries.push(`Đã xóa việc cần làm: ${existing.title}`);
            break;
          }

          case 'complete_task': {
            const match = findMatchingTask(p, true);
            if (match) {
              await onToggleTask(match.id);
              executedSummaries.push(`Đã đánh dấu xong: ${match.title}`);
            } else {
              executedSummaries.push('Chưa tìm thấy công việc phù hợp để đánh dấu xong');
            }
            break;
          }

          case 'add_study_entry': {
            const subject = String(p.subject || '').trim();
            if (!subject) break;
            const rawDate = String(p.dateStr || '').trim();
            const parsed = rawDate ? parseAssistantDateStr(rawDate) : null;
            const weekdayKey =
              parsed?.weekdayKey ||
              (typeof p.weekdayKey === 'string' && p.weekdayKey.trim()
                ? p.weekdayKey.trim().toUpperCase()
                : getWeekdayKeyFromDate(new Date()));
            const startTime = String(p.startTime || '').trim();
            const mode: StudyMode =
              p.mode === 'online' || p.mode === 'exam' ? p.mode : 'offline';
            const session = inferStudySession(p.session, startTime);
            await onSaveSingleStudy({
              subject,
              weekdayKey,
              session,
              startTime,
              endTime: String(p.endTime || '').trim(),
              room: String(p.room || '').trim(),
              mode,
              dateStr: parsed ? parsed.dateStr : '',
              note: String(p.note || '').trim(),
              color: mode === 'exam' ? 'rose' : mode === 'online' ? 'emerald' : 'cobalt',
              sortOrder: studyEntries.length
            });
            executedSummaries.push(action.summary);
            break;
          }

          case 'update_study_entry': {
            const existing = findMatchingStudy(p);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy buổi học phù hợp để sửa');
              break;
            }
            const parsedNewDate = p.dateStr ? parseAssistantDateStr(String(p.dateStr)) : null;
            const nextSubject =
              typeof p.subject === 'string' && p.subject.trim()
                ? p.subject.trim()
                : existing.subject;
            const nextStartTime =
              typeof p.startTime === 'string' ? p.startTime.trim() : existing.startTime || '';
            const nextMode: StudyMode =
              p.mode === 'online' || p.mode === 'exam' || p.mode === 'offline'
                ? p.mode
                : existing.mode;
            const nextSession =
              p.session !== undefined || p.startTime !== undefined
                ? inferStudySession(p.session, nextStartTime)
                : existing.session;
            await onSaveSingleStudy({
              id: existing.id,
              subject: nextSubject,
              weekdayKey:
                parsedNewDate?.weekdayKey ||
                (typeof p.weekdayKey === 'string' && p.weekdayKey.trim()
                  ? p.weekdayKey.trim().toUpperCase()
                  : existing.weekdayKey),
              session: nextSession,
              startTime: nextStartTime,
              endTime: typeof p.endTime === 'string' ? p.endTime.trim() : existing.endTime || '',
              room: typeof p.room === 'string' ? p.room.trim() : existing.room || '',
              mode: nextMode,
              dateStr: parsedNewDate ? parsedNewDate.dateStr : existing.dateStr || '',
              note: typeof p.note === 'string' ? p.note.trim() : existing.note || '',
              color: existing.color,
              sortOrder: existing.sortOrder
            });
            executedSummaries.push(`Đã sửa lịch học: ${nextSubject}`);
            break;
          }

          case 'delete_study_entry': {
            const existing = findMatchingStudy(p);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy buổi học phù hợp để xóa');
              break;
            }
            await onDeleteStudyDirect(existing.id);
            executedSummaries.push(
              `Đã xóa lịch học: ${existing.subject}${existing.dateStr ? ` (${existing.dateStr})` : ''}`
            );
            break;
          }

          case 'add_quick_note': {
            const content = String(p.content || '').trim();
            if (!content) break;
            const rawColor = String(p.color || 'default');
            const color: QuickNoteColor =
              rawColor === 'amber' ||
              rawColor === 'sky' ||
              rawColor === 'emerald' ||
              rawColor === 'rose'
                ? rawColor
                : 'default';
            await onAddQuickNote({
              title: String(p.title || '').trim() || undefined,
              content,
              color,
              isPinned: Boolean(p.isPinned)
            });
            executedSummaries.push(action.summary);
            break;
          }

          case 'update_quick_note': {
            const existing = findMatchingNote(p);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy ghi chú phù hợp để sửa');
              break;
            }
            const rawColor = typeof p.color === 'string' ? p.color.trim() : existing.color;
            const nextColor: QuickNoteColor =
              rawColor === 'amber' ||
              rawColor === 'sky' ||
              rawColor === 'emerald' ||
              rawColor === 'rose' ||
              rawColor === 'default'
                ? rawColor
                : existing.color;
            const nextTitle =
              typeof p.title === 'string' ? p.title.trim() : existing.title || '';
            const nextContent =
              typeof p.content === 'string' && p.content.trim()
                ? p.content.trim()
                : existing.content;
            const nextPinned =
              typeof p.isPinned === 'boolean' ? p.isPinned : Boolean(existing.isPinned);
            await onUpdateQuickNote(existing.id, {
              title: nextTitle,
              content: nextContent,
              color: nextColor,
              isPinned: nextPinned
            });
            executedSummaries.push(`Đã sửa ghi chú${nextTitle ? `: ${nextTitle}` : ''}`);
            break;
          }

          case 'delete_quick_note': {
            const existing = findMatchingNote(p);
            if (!existing) {
              executedSummaries.push('Chưa tìm thấy ghi chú phù hợp để xóa');
              break;
            }
            await onDeleteQuickNoteDirect(existing.id);
            executedSummaries.push(
              `Đã xóa ghi chú${existing.title ? `: ${existing.title}` : ''}`
            );
            break;
          }

          case 'change_weather_city': {
            const cityName = String(p.cityName || '').trim();
            if (!cityName || !onSelectWeatherLocation) break;
            const normTarget = normalizeVietnameseForMatch(cityName);
            const preset = VIETNAM_CITIES.find(
              (c) =>
                normalizeVietnameseForMatch(c.name).includes(normTarget) ||
                normTarget.includes(normalizeVietnameseForMatch(c.name))
            );
            if (preset) {
              onSelectWeatherLocation(preset);
              executedSummaries.push(`Đã chuyển thời tiết sang ${preset.name}`);
            } else {
              const results = await searchCitiesVi(cityName);
              if (results[0]) {
                onSelectWeatherLocation(results[0]);
                executedSummaries.push(`Đã chuyển thời tiết sang ${results[0].name}`);
              }
            }
            break;
          }

          case 'set_preferred_name': {
            if (!onSavePreferredName) break;
            const nextName = String(p.preferredName ?? '').trim().slice(0, 40);
            onSavePreferredName(nextName);
            executedSummaries.push(
              nextName
                ? `Đã đổi tên xưng hô thành "${nextName}"`
                : 'Đã đặt lại tên xưng hô mặc định'
            );
            break;
          }
        }
      } catch (err) {
        console.error('[MiniAssistant] Action execution failed:', action.type, err);
      }
    }

    return executedSummaries;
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
      const response = await fetch(getAssistantApiUrl('/api/assistant/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: historyForApi,
          context: buildWorkspaceContext()
        })
      });

      const contentType = response.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await response.json().catch(() => ({}))
        : {};
      if (!response.ok || typeof data?.reply !== 'string' || !data.reply.trim()) {
        throw new Error(
          typeof data?.error === 'string' && data.error.trim()
            ? data.error
            : !contentType.includes('application/json')
            ? response.status >= 500
              ? `Máy chủ Trợ lý AI đang gặp lỗi (mã ${response.status}). Bạn thử lại sau vài giây nhé.`
              : 'Máy chủ Trợ lý AI chưa có tuyến /api/assistant/chat. Hãy đẩy bản mới lên Vercel kèm biến GEMINI_API_KEY.'
            : 'Không thể kết nối Trợ lý mini lúc này.'
        );
      }

      const rawActions: AssistantActionPayload[] = Array.isArray(data?.actions)
        ? data.actions
        : [];
      const actionSummaries =
        rawActions.length > 0 ? await executeAssistantActions(rawActions) : [];

      const replyMsg: AssistantMessage = {
        id: `a_${Date.now()}`,
        role: 'assistant',
        text: cleanPlainText(data.reply),
        timestamp: Date.now(),
        actionSummaries: actionSummaries.length > 0 ? actionSummaries : undefined
      };
      setMessages((prev) => [...prev, replyMsg]);

      if (autoSpeakReply || opts?.forceSpeak) {
        speakMessage(replyMsg.id, replyMsg.text);
      }
    } catch (err: any) {
      const rawErr = typeof err?.message === 'string' ? err.message.trim() : '';
      const friendlyText =
        !rawErr || /failed to fetch|load failed|networkerror|network request failed/i.test(rawErr)
          ? 'Không thể kết nối máy chủ Trợ lý AI. Hãy kiểm tra mạng Internet rồi thử gửi lại nhé.'
          : rawErr;
      const errMsg: AssistantMessage = {
        id: `e_${Date.now()}`,
        role: 'assistant',
        text: friendlyText,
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
            const res = await fetch(getAssistantApiUrl('/api/assistant/transcribe'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64,
                mimeType: finalMime
              })
            });
            const contentType = res.headers.get('content-type') || '';
            const data = contentType.includes('application/json')
              ? await res.json().catch(() => ({}))
              : {};
            if (!res.ok || typeof data?.text !== 'string' || !data.text.trim()) {
              throw new Error(
                typeof data?.error === 'string' && data.error.trim()
                  ? data.error
                  : !contentType.includes('application/json')
                  ? res.status >= 500
                    ? `Máy chủ nhận diện giọng nói gặp lỗi (mã ${res.status}). Bạn thử lại sau nhé.`
                    : 'Máy chủ chưa có API nhận diện giọng nói. Hãy deploy lại bản web mới lên Vercel.'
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
          if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
            showVoiceFeedback(
              'App chưa có quyền Micro. Hãy bật quyền Micro trong Cài đặt ứng dụng rồi thử lại.'
            );
            void openAndroidBackgroundAlarmSettings('app_settings');
          } else {
            showVoiceFeedback('Hãy bật quyền Micro cho trang này trong cài đặt trình duyệt.');
          }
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

                    {!isUser &&
                      Array.isArray(msg.actionSummaries) &&
                      msg.actionSummaries.length > 0 && (
                        <div className="flex flex-col gap-1 mt-1.5 max-w-[92%]">
                          {msg.actionSummaries.map((summary, idx) => (
                            <div
                              key={`${msg.id}_act_${idx}`}
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[10px] bg-emerald-500/14 border border-emerald-500/30 text-emerald-800 dark:text-emerald-200 text-[11.5px] font-medium"
                            >
                              <span
                                className="material-symbols-outlined text-[15px] text-emerald-600 dark:text-emerald-400 shrink-0"
                                aria-hidden="true"
                              >
                                check_circle
                              </span>
                              <span className="leading-snug">{summary}</span>
                            </div>
                          ))}
                        </div>
                      )}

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
