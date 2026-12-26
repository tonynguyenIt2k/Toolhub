/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  writeBatch,
  onSnapshot
} from 'firebase/firestore';
import {
  auth,
  db,
  loginWithGoogle,
  startNativeGoogleLogin,
  completeNativeGoogleSignInFromUrl,
  isNativeAuthPlatform,
  logoutUser,
  handleFirestoreError,
  OperationType
} from './firebase';
import { App as CapacitorApp } from '@capacitor/app';
import {
  ToolItem,
  TaskItem,
  TaskPriority,
  ScheduleEntry,
  StudyEntry,
  PersonalEvent,
  PersonalEventCategory,
  QuickNote,
  QuickNoteColor,
  WarrantyOrder,
  WarrantyStatus
} from './types';
import { isValidWarrantyStatus } from './utils/warrantyHelpers';
import { INITIAL_SAMPLE_TOOLS, CATEGORY_NAMES } from './data/defaultTools';
import { HeaderBar, AppTab } from './components/HeaderBar';
import { SidebarNav } from './components/SidebarNav';
import { PinnedQuickBar } from './components/PinnedQuickBar';
import { ToolCardItem } from './components/ToolCardItem';
import { AddToolModal } from './components/AddToolModal';
import { BottomNavBar } from './components/BottomNavBar';
import { ContextMenu } from './components/ContextMenu';
import { BackupView, BackupRecord } from './components/BackupView';
import { SettingsView } from './components/SettingsView';
import { ReportsView, ReportSubTab } from './components/ReportsView';
import { DashboardView } from './components/DashboardView';
import { StudyScheduleView } from './components/StudyScheduleView';
import { NotificationPopup } from './components/NotificationPopup';
import { TaskReminderPopup } from './components/TaskReminderPopup';
import { AppUpdateBanner } from './components/AppUpdateBanner';
import { OfflineIndicator } from './components/OfflineIndicator';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { QuickAddModal } from './components/QuickAddModal';
import { BottomSheetModal } from './components/BottomSheetModal';
import { MiniAssistantWidget } from './components/MiniAssistantWidget';
import {
  WeatherLocation,
  WeatherSnapshot,
  detectCurrentGpsLocation,
  fetchWeatherForLocation,
  isWeatherCacheFresh,
  loadCachedWeather,
  loadWeatherLocation,
  saveWeatherLocation
} from './utils/weatherService';
import { registerSW } from 'virtual:pwa-register';
import {
  ParsedScheduleItem,
  isScheduleEntryToday
} from './utils/scheduleParser';
import { ParsedStudyItem, STUDY_WEEKDAYS } from './utils/studyParser';
import { ParsedPersonalEventItem, findEventConflicts } from './utils/eventHelpers';
import {
  ActiveTaskReminder,
  buildTaskAckKey,
  findAllDueUpcomingReminders,
  formatTaskDateLabel,
  getUpcomingReminderCopy,
  isTaskExpired,
  isTaskScheduledForToday,
  loadTodayInProgressTaskKeys,
  normalizeTaskDueDate,
  saveTodayInProgressTaskKeys
} from './utils/taskReminderHelpers';
import {
  INSPIRATIONAL_QUOTES,
  buildWelcomeSpokenText,
  getDailyQuoteIndex,
  getTimeBasedGreeting,
  resolveEffectiveSalutation
} from './utils/inspirationalQuotes';
import {
  BACKGROUND_PRESETS,
  BackgroundConfig,
  loadBackgroundConfig,
  saveBackgroundConfig
} from './utils/backgroundPresets';
import {
  playNotificationChime,
  playTaskReminderChime,
  updateAppBadge
} from './utils/notificationSound';
import {
  getUnifiedNotificationPermissionStatus,
  initNativeNotifications,
  isAndroidNativeApp,
  requestUnifiedNotificationPermission,
  sendImmediateNotification,
  syncAndroidScheduledReminders
} from './utils/nativeNotifications';
import {
  getAndroidPermissionsStatus,
  requestAndroidCorePermissions,
  speakVietnameseAlert,
  speakVietnameseWelcome,
  stopVietnameseAlert
} from './utils/voiceAlert';
import {
  APP_VERSION,
  AppUpdateInfo,
  checkForAppUpdate,
  getConfiguredGithubRepo,
  saveConfiguredGithubRepo,
  getDismissedUpdateVersion,
  setDismissedUpdateVersion,
  installNativeApkUpdate
} from './utils/appUpdater';
import {
  HOURLY_SLOTS,
  HourlySlot,
  HourlySlotCounts,
  HourlySlotsMap,
  HourlyReportData,
  ShiftType,
  ShiftCounters,
  ShiftReportsByShift,
  ShiftReportData,
  ReportReminderConfig,
  ActiveReminder,
  DEFAULT_REMINDER_CONFIG,
  createEmptyHourlySlotCounts,
  createDefaultHourlySlots,
  createEmptyShiftCounters,
  createDefaultShiftReportsByShift,
  clampReportCount,
  sanitizeHourlySlotsMap,
  sanitizeShiftReportsByShift,
  getSuggestedHourlySlot,
  getSuggestedSlotFromList,
  getSuggestedShift,
  getShiftForHourlySlot,
  getTodayReportScope,
  aggregateShiftFromHourlySlots,
  applyHourlyAggregateToShiftCounters,
  hasHourlySlotActivity,
  hasShiftCountersActivity,
  formatHourlyReport,
  formatShiftReport,
  findDueReminder,
  getTodayDateKey,
  getTodayShortDate
} from './utils/reportHelpers';

interface ConfirmDialogState {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => void | Promise<void>;
}

function formatViTimestamp(date: Date): string {
  const now = new Date();
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return `Hôm nay, ${hh}:${mm}`;
  }

  const dd = String(date.getDate()).padStart(2, '0');
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mo}/${yyyy}, ${hh}:${mm}`;
}

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>(() => formatViTimestamp(new Date()));

  // Tools state - loaded from Firebase Firestore or local cache
  const [tools, setTools] = useState<ToolItem[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_items_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // fallback
    }
    return INITIAL_SAMPLE_TOOLS;
  });

  // Tasks & Work Schedules state - loaded from Firebase Firestore or local cache
  const [tasks, setTasks] = useState<TaskItem[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_tasks_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [schedules, setSchedules] = useState<ScheduleEntry[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_schedules_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [studyEntries, setStudyEntries] = useState<StudyEntry[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_study_schedules_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [personalEvents, setPersonalEvents] = useState<PersonalEvent[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_personal_events_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [quickNotes, setQuickNotes] = useState<QuickNote[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_quick_notes_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [preferredName, setPreferredName] = useState<string>(() => {
    try {
      return (localStorage.getItem('toolhub_preferred_name_v1') || '').trim().slice(0, 40);
    } catch {
      return '';
    }
  });

  const [warrantyOrders, setWarrantyOrders] = useState<WarrantyOrder[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_warranty_orders_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<AppTab>('dashboard');
  const [searchQuery, setSearchQuery] = useState('');
  const [favSearchQuery, setFavSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'clicks' | 'az'>('recent');

  // Interactive gesture states
  const [swipedToolId, setSwipedToolId] = useState<string | null>(null);
  const [contextMenuState, setContextMenuState] = useState<{
    tool: ToolItem;
    position: { x: number; y: number };
  } | null>(null);

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTool, setEditingTool] = useState<ToolItem | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [isGlobalSearchOpen, setIsGlobalSearchOpen] = useState(false);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);

  // Custom user categories
  const [customCategories, setCustomCategories] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_custom_categories_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return ['warranty', 'trade_in', 'tech'];
  });

  // Preferences
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('toolhub_theme_light_first') === 'dark';
    } catch {
      return false;
    }
  });

  const [glassStyle, setGlassStyle] = useState<'soft' | 'liquid'>(() => {
    try {
      return localStorage.getItem('toolhub_glass_style_v1') === 'liquid' ? 'liquid' : 'soft';
    } catch {
      return 'soft';
    }
  });

  const [backgroundConfig, setBackgroundConfig] = useState<BackgroundConfig>(() =>
    loadBackgroundConfig()
  );

  const handleChangeBackground = useCallback((next: BackgroundConfig) => {
    setBackgroundConfig(next);
    const saved = saveBackgroundConfig(next);
    if (!saved && next.mode === 'custom') {
      // Fallback: keep in memory if storage quota exceeded
      try {
        saveBackgroundConfig({ ...next, customImage: '' });
      } catch {
        // ignore
      }
    }
  }, []);

  const activeBgPreset = useMemo(
    () => BACKGROUND_PRESETS.find((p) => p.id === backgroundConfig.presetId) || BACKGROUND_PRESETS[0],
    [backgroundConfig.presetId]
  );

  const hasCustomWallpaper =
    backgroundConfig.mode === 'preset' ||
    (backgroundConfig.mode === 'custom' && !!backgroundConfig.customImage);

  const [openInNewTab, setOpenInNewTab] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('toolhub_open_new_tab_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [hapticEnabled, setHapticEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('toolhub_haptic_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const [welcomeVoiceEnabled, setWelcomeVoiceEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('toolhub_welcome_voice_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  // Live Local Weather (Open-Meteo, cached in localStorage)
  const [weatherLocation, setWeatherLocation] = useState<WeatherLocation>(() =>
    loadWeatherLocation()
  );
  const [weatherData, setWeatherData] = useState<WeatherSnapshot | null>(() =>
    loadCachedWeather(loadWeatherLocation())
  );
  const [weatherLoading, setWeatherLoading] = useState<boolean>(false);

  const loadWeather = useCallback(async (loc: WeatherLocation, forceRefresh = false) => {
    const cached = loadCachedWeather(loc);
    if (cached && !forceRefresh && isWeatherCacheFresh(cached)) {
      setWeatherData(cached);
      return;
    }
    setWeatherLoading(true);
    try {
      const fresh = await fetchWeatherForLocation(loc);
      setWeatherData(fresh);
    } catch {
      if (cached) setWeatherData(cached);
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadWeather(weatherLocation, false);
    const interval = window.setInterval(() => {
      void loadWeather(weatherLocation, true);
    }, 20 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [weatherLocation, loadWeather]);

  // Backup history persisted in localStorage
  const [backupHistory, setBackupHistory] = useState<BackupRecord[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_backup_history_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  });

  // Quick Report Templates & Scheduled Reminders State (per-slot hourly + per-shift auto-summed, auto-resets daily while preserving storeCode)
  const [activeHourlySlot, setActiveHourlySlot] = useState<HourlySlot>(() => {
    try {
      const saved = localStorage.getItem('toolhub_hourly_report_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        const savedSlot = Number(parsed?.activeSlot ?? parsed?.data?.slot);
        if (
          parsed?.dateKey === getTodayDateKey() &&
          (HOURLY_SLOTS as readonly number[]).includes(savedSlot)
        ) {
          return savedSlot as HourlySlot;
        }
      }
    } catch {
      // ignore
    }
    return getSuggestedHourlySlot();
  });

  const [hourlySlots, setHourlySlots] = useState<HourlySlotsMap>(() => {
    try {
      const saved = localStorage.getItem('toolhub_hourly_report_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.dateKey === getTodayDateKey()) {
          const legacySlotNum = Number(parsed?.data?.slot);
          const legacySlot = (HOURLY_SLOTS as readonly number[]).includes(legacySlotNum)
            ? (legacySlotNum as HourlySlot)
            : undefined;
          return sanitizeHourlySlotsMap(parsed?.slots, legacySlot, parsed?.data);
        }
      }
    } catch {
      // ignore
    }
    return createDefaultHourlySlots();
  });

  const [activeShift, setActiveShift] = useState<ShiftType>(() => {
    try {
      const saved = localStorage.getItem('toolhub_shift_report_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        const s = parsed?.activeShift ?? parsed?.data?.shift;
        if (parsed?.dateKey === getTodayDateKey() && (s === 'morning' || s === 'afternoon')) {
          return s;
        }
      }
    } catch {
      // ignore
    }
    return getSuggestedShift();
  });

  const [shiftMeta, setShiftMeta] = useState<{ dateStr: string; storeCode: string }>(() => {
    const savedStore = localStorage.getItem('toolhub_store_code_v1') || '679VX';
    try {
      const saved = localStorage.getItem('toolhub_shift_report_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.dateKey === getTodayDateKey()) {
          return {
            dateStr: parsed?.meta?.dateStr || parsed?.data?.dateStr || getTodayShortDate(),
            storeCode: parsed?.meta?.storeCode ?? parsed?.data?.storeCode ?? savedStore
          };
        }
      }
    } catch {
      // ignore
    }
    return { dateStr: getTodayShortDate(), storeCode: savedStore };
  });

  const [shiftReports, setShiftReports] = useState<ShiftReportsByShift>(() => {
    try {
      const saved = localStorage.getItem('toolhub_shift_report_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.dateKey === getTodayDateKey()) {
          const legacyShift: ShiftType | undefined =
            parsed?.data?.shift === 'morning' || parsed?.data?.shift === 'afternoon'
              ? parsed.data.shift
              : undefined;
          return sanitizeShiftReportsByShift(parsed?.byShift, legacyShift, parsed?.data);
        }
      }
    } catch {
      // ignore
    }
    return createDefaultShiftReportsByShift();
  });

  const hourlyData: HourlyReportData = useMemo(
    () => ({
      slot: activeHourlySlot,
      ...(hourlySlots[activeHourlySlot] || createEmptyHourlySlotCounts())
    }),
    [activeHourlySlot, hourlySlots]
  );

  const shiftData: ShiftReportData = useMemo(
    () => ({
      shift: activeShift,
      dateStr: shiftMeta.dateStr,
      storeCode: shiftMeta.storeCode,
      ...(shiftReports[activeShift] || createEmptyShiftCounters())
    }),
    [activeShift, shiftMeta, shiftReports]
  );

  const handleChangeHourly = useCallback(
    (next: HourlyReportData) => {
      if (next.slot !== activeHourlySlot) {
        const scope = todayReportScopeRef.current;
        if (scope.hasScheduleToday && !scope.isOffToday && scope.slots.length > 0) {
          userExplicitSlotOverrideRef.current = !scope.slots.includes(next.slot);
        } else {
          userExplicitSlotOverrideRef.current = false;
        }
        setActiveHourlySlot(next.slot);
        return;
      }

      const slot = next.slot;
      const nextCounts: HourlySlotCounts = {
        htktCount: clampReportCount(next.htktCount),
        consultExtraCount: clampReportCount(next.consultExtraCount),
        tradeInVisitCount: clampReportCount(next.tradeInVisitCount),
        tradeInSuccessCount: clampReportCount(next.tradeInSuccessCount)
      };

      const updatedSlots: HourlySlotsMap = {
        ...hourlySlots,
        [slot]: nextCounts
      };
      const targetShift = getShiftForHourlySlot(slot);
      const agg = aggregateShiftFromHourlySlots(updatedSlots, targetShift);
      setHourlySlots(updatedSlots);
      setShiftReports((prevShifts) => ({
        ...prevShifts,
        [targetShift]: applyHourlyAggregateToShiftCounters(prevShifts[targetShift], agg)
      }));
    },
    [activeHourlySlot, hourlySlots]
  );

  const handleChangeShift = useCallback(
    (next: ShiftReportData) => {
      if (next.shift !== activeShift) {
        setActiveShift(next.shift);
        return;
      }

      if (next.dateStr !== shiftMeta.dateStr || next.storeCode !== shiftMeta.storeCode) {
        setShiftMeta({
          dateStr: next.dateStr,
          storeCode: next.storeCode
        });
      }

      const nextCounters: ShiftCounters = {
        valuationCount: clampReportCount(next.valuationCount),
        successCount: clampReportCount(next.successCount),
        missCount: clampReportCount(next.missCount),
        returnCount: clampReportCount(next.returnCount),
        ggMapsCount: clampReportCount(next.ggMapsCount),
        buyerCount: clampReportCount(next.buyerCount),
        totalHtktCount: clampReportCount(next.totalHtktCount)
      };

      setShiftReports((prev) => ({
        ...prev,
        [activeShift]: nextCounters
      }));
    },
    [activeShift, shiftMeta]
  );

  const handleSyncShiftFromHourly = useCallback(() => {
    const agg = aggregateShiftFromHourlySlots(hourlySlots, activeShift);
    setShiftReports((prev) => ({
      ...prev,
      [activeShift]: applyHourlyAggregateToShiftCounters(prev[activeShift], agg)
    }));
  }, [hourlySlots, activeShift]);

  const [reminderConfig, setReminderConfig] = useState<ReportReminderConfig>(() => {
    try {
      const saved = localStorage.getItem('toolhub_reminder_config_v1');
      if (saved) {
        return { ...DEFAULT_REMINDER_CONFIG, ...JSON.parse(saved) };
      }
    } catch {
      // ignore
    }
    return DEFAULT_REMINDER_CONFIG;
  });

  const [completedSlotsToday, setCompletedSlotsToday] = useState<number[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_completed_slots_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.dateKey === getTodayDateKey() && Array.isArray(parsed?.slots)) {
          return parsed.slots;
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [completedShiftsToday, setCompletedShiftsToday] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_completed_shifts_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.dateKey === getTodayDateKey() && Array.isArray(parsed?.shifts)) {
          return parsed.shifts;
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [handledReminderIds, setHandledReminderIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('toolhub_handled_reminders_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.dateKey === getTodayDateKey() && Array.isArray(parsed?.ids)) {
          return parsed.ids;
        }
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [currentDateKey, setCurrentDateKey] = useState<string>(() => getTodayDateKey());
  const currentDateKeyRef = useRef<string>(currentDateKey);
  currentDateKeyRef.current = currentDateKey;

  const [activeReminder, setActiveReminder] = useState<ActiveReminder | null>(null);
  const [inProgressTaskKeys, setInProgressTaskKeys] = useState<string[]>(() =>
    loadTodayInProgressTaskKeys()
  );
  const inProgressTaskKeysRef = useRef<string[]>(inProgressTaskKeys);
  inProgressTaskKeysRef.current = inProgressTaskKeys;
  const lastSyncedAckSigRef = useRef<string>('');
  const [activeTaskReminders, setActiveTaskReminders] = useState<ActiveTaskReminder[]>([]);
  const lastTaskAlertAtRef = useRef<Record<string, number>>({});
  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>('hourly');
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const [reportSyncReady, setReportSyncReady] = useState<boolean>(false);
  const lastSyncedReportSigRef = useRef<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('toolhub_sidebar_collapsed_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  const handleToggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('toolhub_sidebar_collapsed_v1', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Automatic midnight / new-day rollover: immediately reset yesterday's report & task progress
  // when the calendar date changes while the app stays open or wakes from background.
  useEffect(() => {
    const checkDayRollover = () => {
      const nextKey = getTodayDateKey();
      if (nextKey === currentDateKeyRef.current) return;

      currentDateKeyRef.current = nextKey;
      lastSyncedReportSigRef.current = '';
      setReportSyncReady(false);
      userExplicitSlotOverrideRef.current = false;
      lastAppliedScheduleScopeRef.current = '';
      notifiedIdsRef.current.clear();

      setHourlySlots(createDefaultHourlySlots());
      setShiftReports(createDefaultShiftReportsByShift());
      setShiftMeta((prev) => ({
        ...prev,
        dateStr: getTodayShortDate()
      }));
      setActiveHourlySlot(getSuggestedHourlySlot());
      setActiveShift(getSuggestedShift());
      setCompletedSlotsToday([]);
      setCompletedShiftsToday([]);
      setHandledReminderIds([]);
      setActiveReminder(null);
      setInProgressTaskKeys([]);
      setCurrentDateKey(nextKey);
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkDayRollover();
      }
    };

    const timer = window.setInterval(checkDayRollover, 15000);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', checkDayRollover);
    window.addEventListener('pageshow', checkDayRollover);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', checkDayRollover);
      window.removeEventListener('pageshow', checkDayRollover);
    };
  }, []);

  // Automatic end-of-day task cleanup: any task whose scheduled date (or createdAt for legacy tasks)
  // is strictly before today is automatically deleted across both local state and Firestore.
  const taskCleanupInFlightRef = useRef<boolean>(false);
  useEffect(() => {
    if (currentDateKey !== getTodayDateKey()) return;
    if (taskCleanupInFlightRef.current || tasks.length === 0) return;

    const expiredTasks = tasks.filter((t) => isTaskExpired(t, currentDateKey));
    if (expiredTasks.length === 0) return;

    const expiredIdSet = new Set(expiredTasks.map((t) => t.id));

    if (currentUser) {
      taskCleanupInFlightRef.current = true;
      (async () => {
        try {
          const batch = writeBatch(db);
          expiredTasks.slice(0, 450).forEach((t) => {
            batch.delete(doc(db, 'tasks', t.id));
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, 'tasks');
        } finally {
          taskCleanupInFlightRef.current = false;
        }
      })();
    } else {
      setTasks((prev) => prev.filter((t) => !expiredIdSet.has(t.id)));
    }
  }, [tasks, currentDateKey, currentUser]);

  // Persist report state (strictly bound to currentDateKey so yesterday's data never poisons today)
  useEffect(() => {
    if (currentDateKey !== getTodayDateKey()) return;
    try {
      localStorage.setItem(
        'toolhub_hourly_report_v1',
        JSON.stringify({
          dateKey: currentDateKey,
          activeSlot: activeHourlySlot,
          slots: hourlySlots,
          data: hourlyData
        })
      );
    } catch {
      // ignore
    }
  }, [currentDateKey, activeHourlySlot, hourlySlots, hourlyData]);

  useEffect(() => {
    if (currentDateKey !== getTodayDateKey()) return;
    try {
      localStorage.setItem('toolhub_store_code_v1', shiftMeta.storeCode || '679VX');
      localStorage.setItem(
        'toolhub_shift_report_v1',
        JSON.stringify({
          dateKey: currentDateKey,
          activeShift,
          meta: shiftMeta,
          byShift: shiftReports,
          data: shiftData
        })
      );
    } catch {
      // ignore
    }
  }, [currentDateKey, activeShift, shiftMeta, shiftReports, shiftData]);

  useEffect(() => {
    try {
      localStorage.setItem('toolhub_reminder_config_v1', JSON.stringify(reminderConfig));
    } catch {
      // ignore
    }
  }, [reminderConfig]);

  useEffect(() => {
    if (currentDateKey !== getTodayDateKey()) return;
    try {
      localStorage.setItem(
        'toolhub_completed_slots_v1',
        JSON.stringify({ dateKey: currentDateKey, slots: completedSlotsToday })
      );
    } catch {
      // ignore
    }
  }, [currentDateKey, completedSlotsToday]);

  useEffect(() => {
    if (currentDateKey !== getTodayDateKey()) return;
    try {
      localStorage.setItem(
        'toolhub_completed_shifts_v1',
        JSON.stringify({ dateKey: currentDateKey, shifts: completedShiftsToday })
      );
    } catch {
      // ignore
    }
  }, [currentDateKey, completedShiftsToday]);

  useEffect(() => {
    if (currentDateKey !== getTodayDateKey()) return;
    try {
      localStorage.setItem(
        'toolhub_handled_reminders_v1',
        JSON.stringify({ dateKey: currentDateKey, ids: handledReminderIds })
      );
    } catch {
      // ignore
    }
  }, [currentDateKey, handledReminderIds]);

  useEffect(() => {
    if (currentDateKey !== getTodayDateKey()) return;
    saveTodayInProgressTaskKeys(inProgressTaskKeys);
  }, [currentDateKey, inProgressTaskKeys]);

  // Persistent 2-minute advance Upcoming Reminder Checker (Tasks, Study, Events, Work Shifts)
  // Checks every 5s and re-alerts every 30s until confirmed ("Đang làm" / "Đã biết")
  useEffect(() => {
    const checkUpcomingReminders = () => {
      const nowDate = new Date();
      const dueItems = findAllDueUpcomingReminders({
        tasks,
        studyEntries,
        personalEvents,
        schedules,
        acknowledgedKeys: inProgressTaskKeys,
        now: nowDate
      });
      setActiveTaskReminders(dueItems);

      if (dueItems.length === 0) return;

      const nowMs = Date.now();
      const REPEAT_ALERT_MS = 30000;
      let shouldPing = false;

      for (const item of dueItems) {
        const lastAt = lastTaskAlertAtRef.current[item.ackKey] ?? 0;
        if (nowMs - lastAt >= REPEAT_ALERT_MS) {
          lastTaskAlertAtRef.current[item.ackKey] = nowMs;
          shouldPing = true;
        }
      }

      if (shouldPing) {
        const top = dueItems[0];
        const copy = getUpcomingReminderCopy(top);

        if (reminderConfig.soundEnabled) {
          playTaskReminderChime();
          void speakVietnameseAlert(copy.spokenText);
        }
        if (hapticEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
          try {
            navigator.vibrate([140, 70, 140]);
          } catch {
            // ignore
          }
        }
        if (reminderConfig.browserNotifyEnabled) {
          void sendImmediateNotification({
            title: copy.heading,
            body: copy.body,
            tag: `${top.kind}_${top.ackKey}`,
            kind: top.kind,
            speakAloud: false,
            onClick: () =>
              setActiveTab(top.kind === 'study' || top.kind === 'event' ? 'study' : 'dashboard')
          });
        }
      }
    };

    checkUpcomingReminders();
    const timer = window.setInterval(checkUpcomingReminders, 5000);
    return () => window.clearInterval(timer);
  }, [
    tasks,
    studyEntries,
    personalEvents,
    schedules,
    inProgressTaskKeys,
    reminderConfig.soundEnabled,
    reminderConfig.browserNotifyEnabled,
    hapticEnabled
  ]);

  // Sync browser tab title & PWA icon badge when a reminder is active (like Zalo / Facebook unread badge)
  useEffect(() => {
    const baseTitle = 'ToolHub - Tra Cứu & Quản Lý Liên Kết';
    const totalAlerts = (activeReminder ? 1 : 0) + activeTaskReminders.length;
    if (activeTaskReminders.length > 0) {
      const top = activeTaskReminders[0];
      const prefix =
        top.kind === 'study'
          ? 'Lịch học'
          : top.kind === 'event'
          ? 'Sự kiện'
          : top.kind === 'work_shift'
          ? 'Lịch làm'
          : 'Nhắc việc';
      document.title = `(${totalAlerts}) ${prefix}: ${top.title} — ToolHub`;
      updateAppBadge(totalAlerts);
    } else if (activeReminder) {
      document.title = `(1) ${activeReminder.title} — ToolHub`;
      updateAppBadge(1);
    } else {
      document.title = baseTitle;
      updateAppBadge(0);
    }
    return () => {
      document.title = baseTitle;
    };
  }, [activeReminder, activeTaskReminders]);

  const todayReportScope = useMemo(
    () => getTodayReportScope(schedules, new Date()),
    [schedules, currentDateKey]
  );
  const todayReportScopeRef = useRef(todayReportScope);
  todayReportScopeRef.current = todayReportScope;
  const lastAppliedScheduleScopeRef = useRef<string>('');
  const userExplicitSlotOverrideRef = useRef<boolean>(false);

  // Auto-align active hourly slot & shift whenever today's work schedule is active
  // (also re-clamps if Firestore synced an out-of-shift slot such as 18h during a morning shift)
  useEffect(() => {
    if (!todayReportScope.hasScheduleToday || todayReportScope.isOffToday) {
      userExplicitSlotOverrideRef.current = false;
      return;
    }
    const scopeSig = `${todayReportScope.slots.join(',')}|${todayReportScope.shifts.join(',')}`;
    if (scopeSig !== lastAppliedScheduleScopeRef.current) {
      lastAppliedScheduleScopeRef.current = scopeSig;
      userExplicitSlotOverrideRef.current = false;
    }

    if (
      !userExplicitSlotOverrideRef.current &&
      todayReportScope.slots.length > 0 &&
      !todayReportScope.slots.includes(activeHourlySlot)
    ) {
      setActiveHourlySlot(getSuggestedSlotFromList(todayReportScope.slots));
    }
    if (
      todayReportScope.shifts.length === 1 &&
      activeShift !== todayReportScope.shifts[0]
    ) {
      setActiveShift(todayReportScope.shifts[0]);
    }
  }, [todayReportScope, activeHourlySlot, activeShift]);

  // Scheduled Reminder Clock Checker (every 15s)
  useEffect(() => {
    const checkSchedule = () => {
      const due = findDueReminder(
        new Date(),
        reminderConfig,
        hourlySlots,
        shiftReports,
        shiftMeta,
        handledReminderIds,
        todayReportScope.hasScheduleToday
          ? { slots: todayReportScope.slots, shifts: todayReportScope.shifts }
          : undefined
      );

      if (due) {
        setActiveReminder((prev) => {
          if (prev && prev.id.startsWith('test_')) return prev;
          return due;
        });

        if (!notifiedIdsRef.current.has(due.id)) {
          notifiedIdsRef.current.add(due.id);

          if (reminderConfig.soundEnabled) {
            playNotificationChime();
            void speakVietnameseAlert(due.title);
          }
          if (hapticEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate([120, 60, 120]);
            } catch {
              // ignore
            }
          }

          if (reminderConfig.browserNotifyEnabled) {
            void sendImmediateNotification({
              title: due.title,
              body: `${due.subtitle}\nBấm để mở ToolHub và sao chép ngay.`,
              tag: due.id,
              kind: due.kind,
              speakAloud: false,
              onClick: () => {
                setReportSubTab(due.kind);
                setActiveTab('reports');
              }
            });
          }
        }
      } else {
        setActiveReminder((prev) => (prev && prev.id.startsWith('test_') ? prev : null));
      }
    };

    checkSchedule();
    const timer = window.setInterval(checkSchedule, 15000);
    return () => window.clearInterval(timer);
  }, [
    reminderConfig,
    hourlySlots,
    shiftReports,
    shiftMeta,
    handledReminderIds,
    hapticEnabled,
    todayReportScope
  ]);

  // --- Android Native Local Notifications & App Auto-Updater ---
  const [githubRepo, setGithubRepo] = useState<string>(() => getConfiguredGithubRepo());
  const [appUpdateInfo, setAppUpdateInfo] = useState<AppUpdateInfo | null>(null);
  const [isCheckingUpdate, setIsCheckingUpdate] = useState(false);
  const [isDownloadingApk, setIsDownloadingApk] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState(0);
  const [updateBannerDismissed, setUpdateBannerDismissed] = useState(false);
  const [pwaNeedRefresh, setPwaNeedRefresh] = useState(false);
  const updateSwFnRef = useRef<((reloadPage?: boolean) => Promise<void>) | null>(null);
  const lastNotifiedVersionRef = useRef<string>('');

  // Initialize Capacitor Android notification channel, OS permission sync & tap navigation once
  useEffect(() => {
    void initNativeNotifications((kind) => {
      if (kind === 'hourly' || kind === 'shift') {
        setReportSubTab(kind);
        setActiveTab('reports');
      } else if (kind === 'study' || kind === 'event') {
        setActiveTab('study');
      } else if (kind === 'task' || kind === 'work_shift') {
        setActiveTab('dashboard');
      } else if (kind === 'update') {
        setActiveTab('settings');
      }
    });

    const syncPermissionState = () => {
      void getUnifiedNotificationPermissionStatus().then((status) => {
        if (status === 'granted') {
          setReminderConfig((prev) =>
            prev.browserNotifyEnabled ? prev : { ...prev, browserNotifyEnabled: true }
          );
        }
      });
    };
    syncPermissionState();

    // On Android APK, proactively request core runtime permissions (Notifications, Mic, Location) once
    let androidPermTimer: number | null = null;
    if (isAndroidNativeApp()) {
      androidPermTimer = window.setTimeout(() => {
        void getAndroidPermissionsStatus().then((perms) => {
          if (!perms) return;
          const missingCore = !perms.notifications || !perms.microphone || !perms.location;
          if (!missingCore) return;
          const promptKey = 'toolhub_android_core_perms_prompted_v2';
          let alreadyPrompted = false;
          try {
            alreadyPrompted = localStorage.getItem(promptKey) === '1';
          } catch {
            // ignore
          }
          if (!alreadyPrompted) {
            try {
              localStorage.setItem(promptKey, '1');
            } catch {
              // ignore
            }
            void requestAndroidCorePermissions();
          }
        });
      }, 900);
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncPermissionState();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (androidPermTimer !== null) window.clearTimeout(androidPermTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Sync background scheduled Android lock-screen alarms whenever schedule/study/events/tasks/config change
  useEffect(() => {
    const syncNativeAlarms = () => {
      const allowedSlots = todayReportScope.hasScheduleToday
        ? todayReportScope.slots
        : HOURLY_SLOTS;
      const allowedShifts = todayReportScope.hasScheduleToday
        ? todayReportScope.shifts
        : (['morning', 'afternoon'] as const);

      void syncAndroidScheduledReminders({
        reminderConfig,
        allowedSlots,
        allowedShifts,
        handledReminderIds,
        tasks,
        inProgressTaskKeys,
        studyEntries,
        personalEvents,
        schedules
      });
    };

    syncNativeAlarms();
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        syncNativeAlarms();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [
    currentDateKey,
    reminderConfig,
    todayReportScope,
    handledReminderIds,
    tasks,
    inProgressTaskKeys,
    studyEntries,
    personalEvents,
    schedules
  ]);

  // Register PWA Service Worker update prompt (production non-native web only)
  useEffect(() => {
    if (import.meta.env.DEV || isNativeAuthPlatform()) return;
    try {
      const updateSW = registerSW({
        immediate: true,
        onNeedRefresh() {
          if (getDismissedUpdateVersion() === 'pwa') return;
          setPwaNeedRefresh(true);
          setUpdateBannerDismissed(false);
        }
      });
      updateSwFnRef.current = updateSW;
    } catch {
      // Ignore in restricted environments
    }
  }, []);

  // Auto-check GitHub Releases / version.json on launch and every 30 minutes
  useEffect(() => {
    let active = true;
    const runCheck = async () => {
      const info = await checkForAppUpdate(githubRepo);
      if (!active) return;
      setAppUpdateInfo(info);
      if (info.hasUpdate) {
        if (getDismissedUpdateVersion() !== info.latestVersion) {
          setUpdateBannerDismissed(false);
        }
        if (lastNotifiedVersionRef.current !== info.latestVersion) {
          lastNotifiedVersionRef.current = info.latestVersion;
          void sendImmediateNotification({
            title: `ToolHub có phiên bản mới v${info.latestVersion}!`,
            body: 'Mở ứng dụng để tải bản cập nhật mới nhất ngay nhé.',
            tag: `app_update_${info.latestVersion}`,
            kind: 'update',
            speakAloud: false,
            onClick: () => setActiveTab('settings')
          });
        }
      }
    };

    void runCheck();
    const timer = window.setInterval(runCheck, 30 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [githubRepo]);

  // Toast
  const [toastMessage, setToastMessage] = useState('');
  const toastTimerRef = useRef<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('');
    }, 2200);
  }, []);

  const triggerHaptic = useCallback(() => {
    if (hapticEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(10);
      } catch {
        // ignore unsupported vibration
      }
    }
  }, [hapticEnabled]);

  // Fullscreen API state & toggle handler
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    const syncFullscreen = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    document.addEventListener('webkitfullscreenchange', syncFullscreen);
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen);
      document.removeEventListener('webkitfullscreenchange', syncFullscreen);
    };
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    triggerHaptic();
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const rootEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const currentlyFullscreen = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);

    try {
      if (currentlyFullscreen) {
        if (doc.exitFullscreen) {
          await doc.exitFullscreen();
        } else if (doc.webkitExitFullscreen) {
          await doc.webkitExitFullscreen();
        }
      } else {
        if (rootEl.requestFullscreen) {
          await rootEl.requestFullscreen();
        } else if (rootEl.webkitRequestFullscreen) {
          await rootEl.webkitRequestFullscreen();
        } else {
          showToast('Trình duyệt không hỗ trợ Full màn hình (hãy cài PWA vào Màn hình chính)');
        }
      }
    } catch {
      showToast('Không thể bật toàn màn hình tại khung này — hãy bấm F11 hoặc mở cửa sổ riêng');
    }
  }, [triggerHaptic, showToast]);

  const recordBackupSnapshot = useCallback((snapshotTools: ToolItem[], type: 'auto' | 'manual') => {
    const entry: BackupRecord = {
      id: `bk_${Date.now()}`,
      timestamp: formatViTimestamp(new Date()),
      count: snapshotTools.length,
      type,
      snapshot: snapshotTools
    };
    setBackupHistory((prev) => {
      const next = [entry, ...prev].slice(0, 6);
      try {
        localStorage.setItem('toolhub_backup_history_v1', JSON.stringify(next));
      } catch {
        // ignore quota errors
      }
      return next;
    });
  }, []);

  // Theme sync
  useEffect(() => {
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('toolhub_theme_light_first', 'dark');
      themeMeta?.setAttribute('content', '#0F1117');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('toolhub_theme_light_first', 'light');
      themeMeta?.setAttribute('content', '#F8F9FB');
    }
  }, [isDark]);

  // Glass style sync (Standard Soft Glass vs. Apple Liquid Glass)
  useEffect(() => {
    document.documentElement.classList.toggle('liquid-glass', glassStyle === 'liquid');
    try {
      localStorage.setItem('toolhub_glass_style_v1', glassStyle);
    } catch {
      // ignore
    }
  }, [glassStyle]);

  // Auto-speak welcome greeting, weather advice & inspirational quote once on app launch
  const hasSpokenWelcomeRef = useRef<boolean>(false);
  const effectiveSalutationName = resolveEffectiveSalutation(
    preferredName,
    currentUser?.displayName
  );
  const welcomeContextRef = useRef({
    salutationName: effectiveSalutationName,
    schedules,
    weather: weatherData,
    hasActiveAlerts: activeTaskReminders.length > 0 || activeReminder !== null
  });
  welcomeContextRef.current = {
    salutationName: effectiveSalutationName,
    schedules,
    weather: weatherData,
    hasActiveAlerts: activeTaskReminders.length > 0 || activeReminder !== null
  };

  useEffect(() => {
    if (!welcomeVoiceEnabled || hasSpokenWelcomeRef.current) return;

    let cancelled = false;
    let fallbackCleanup: (() => void) | null = null;

    // Brief delay lets Firebase Auth displayName, userPreferences, shift, and Open-Meteo weather hydrate first
    const launchTimer = window.setTimeout(() => {
      if (cancelled || hasSpokenWelcomeRef.current) return;
      hasSpokenWelcomeRef.current = true;

      const ctx = welcomeContextRef.current;
      // Don't talk over an urgent active reminder right when opening from a notification
      if (ctx.hasActiveAlerts) return;

      const nowDate = new Date();
      const greeting = getTimeBasedGreeting(nowDate, ctx.salutationName, true);
      const weekdayVi = [
        'Chủ nhật',
        'Thứ 2',
        'Thứ 3',
        'Thứ 4',
        'Thứ 5',
        'Thứ 6',
        'Thứ 7'
      ][nowDate.getDay()];
      const todayLabel = `${weekdayVi}, ${String(nowDate.getDate()).padStart(2, '0')}/${String(
        nowDate.getMonth() + 1
      ).padStart(2, '0')}`;
      const todayShift = ctx.schedules.find((s) => isScheduleEntryToday(s, nowDate));
      const todayShiftSummary = todayShift
        ? todayShift.isCoveredByOther
          ? `${todayShift.shiftName}, có ${todayShift.coveredBy || 'đồng nghiệp'} làm hộ`
          : `${todayShift.shiftName}${todayShift.timeRange ? ` (${todayShift.timeRange})` : ''}`
        : undefined;
      const dailyQuote =
        INSPIRATIONAL_QUOTES[getDailyQuoteIndex(nowDate)] || INSPIRATIONAL_QUOTES[0];
      const spokenText = buildWelcomeSpokenText({
        greeting,
        todayLabel,
        todayShiftSummary,
        weatherSpokenSummary: ctx.weather?.spokenSummary,
        quote: dailyQuote
      });

      void speakVietnameseWelcome(spokenText).then((status) => {
        if (cancelled || status !== 'blocked') return;

        // Web browsers may block autoplay speech before first gesture — replay smoothly on first tap/key
        const onFirstInteraction = () => {
          cleanupListeners();
          if (cancelled || welcomeContextRef.current.hasActiveAlerts) return;
          const latestCtx = welcomeContextRef.current;
          const latestSpoken = buildWelcomeSpokenText({
            greeting,
            todayLabel,
            todayShiftSummary,
            weatherSpokenSummary: latestCtx.weather?.spokenSummary,
            quote: dailyQuote
          });
          void speakVietnameseWelcome(latestSpoken);
        };
        const cleanupListeners = () => {
          window.removeEventListener('pointerdown', onFirstInteraction);
          window.removeEventListener('keydown', onFirstInteraction);
        };
        fallbackCleanup = cleanupListeners;
        window.addEventListener('pointerdown', onFirstInteraction, { once: true, passive: true });
        window.addEventListener('keydown', onFirstInteraction, { once: true });
      });
    }, 1250);

    return () => {
      cancelled = true;
      window.clearTimeout(launchTimer);
      fallbackCleanup?.();
    };
  }, [welcomeVoiceEnabled]);

  // Ctrl+K shortcut to open global app search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsGlobalSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close open swipe row when switching tabs
  useEffect(() => {
    setSwipedToolId(null);
    setContextMenuState(null);
  }, [activeTab, selectedCategory]);

  // Firebase Auth & Realtime Firestore sync (tools, tasks, schedules, studySchedules, personalEvents, quickNotes, dailyReports)
  useEffect(() => {
    let unsubTools: (() => void) | null = null;
    let unsubTasks: (() => void) | null = null;
    let unsubSchedules: (() => void) | null = null;
    let unsubStudySchedules: (() => void) | null = null;
    let unsubPersonalEvents: (() => void) | null = null;
    let unsubQuickNotes: (() => void) | null = null;
    let unsubUserPref: (() => void) | null = null;
    let unsubWarrantyOrders: (() => void) | null = null;

    const cleanupListeners = () => {
      if (unsubTools) {
        unsubTools();
        unsubTools = null;
      }
      if (unsubTasks) {
        unsubTasks();
        unsubTasks = null;
      }
      if (unsubSchedules) {
        unsubSchedules();
        unsubSchedules = null;
      }
      if (unsubStudySchedules) {
        unsubStudySchedules();
        unsubStudySchedules = null;
      }
      if (unsubPersonalEvents) {
        unsubPersonalEvents();
        unsubPersonalEvents = null;
      }
      if (unsubQuickNotes) {
        unsubQuickNotes();
        unsubQuickNotes = null;
      }
      if (unsubUserPref) {
        unsubUserPref();
        unsubUserPref = null;
      }
      if (unsubWarrantyOrders) {
        unsubWarrantyOrders();
        unsubWarrantyOrders = null;
      }
    };

    const unsubscribeAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      cleanupListeners();
      setReportSyncReady(false);
      lastSyncedReportSigRef.current = '';

      if (user) {
        setIsSyncing(true);

        const toolsQuery = query(collection(db, 'tools'), where('userId', '==', user.uid));
        unsubTools = onSnapshot(
          toolsQuery,
          (snapshot) => {
            const remoteTools: ToolItem[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              remoteTools.push({
                id: docSnap.id,
                userId: data.userId,
                name: data.name,
                label: data.label || 'Công cụ',
                url: data.url,
                category: data.category || 'custom',
                icon: data.icon || 'link',
                isPinned: !!data.isPinned,
                clickCount: Number(data.clickCount) || 0,
                createdAt: data.createdAt,
                updatedAt: data.updatedAt
              });
            });

            setTools(remoteTools);
            setLastSyncedAt(formatViTimestamp(new Date()));
            setIsSyncing(false);
          },
          (error) => {
            setIsSyncing(false);
            handleFirestoreError(error, OperationType.LIST, 'tools');
          }
        );

        const tasksQuery = query(
          collection(db, 'tasks'),
          where('userId', '==', user.uid),
          limit(200)
        );
        unsubTasks = onSnapshot(
          tasksQuery,
          (snapshot) => {
            const remoteTasks: TaskItem[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              remoteTasks.push({
                id: docSnap.id,
                userId: data.userId,
                title: data.title || '',
                completed: !!data.completed,
                priority:
                  data.priority === 'high' || data.priority === 'low' ? data.priority : 'medium',
                dueDate: typeof data.dueDate === 'string' ? data.dueDate : '',
                dueTime: data.dueTime || '',
                note: data.note || '',
                createdAt: data.createdAt,
                updatedAt: data.updatedAt
              });
            });
            setTasks(remoteTasks);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'tasks');
          }
        );

        const schedulesQuery = query(
          collection(db, 'schedules'),
          where('userId', '==', user.uid),
          limit(365)
        );
        unsubSchedules = onSnapshot(
          schedulesQuery,
          (snapshot) => {
            const remoteSchedules: ScheduleEntry[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              const rawType = data.shiftType;
              const validType =
                rawType === 'morning' ||
                rawType === 'afternoon' ||
                rawType === 'full' ||
                rawType === 'off'
                  ? rawType
                  : 'other';
              remoteSchedules.push({
                id: docSnap.id,
                userId: data.userId,
                dayLabel: data.dayLabel || '',
                dateStr: data.dateStr || '',
                weekdayKey: data.weekdayKey || '',
                shiftName: data.shiftName || 'Ca làm',
                shiftType: validType,
                timeRange: data.timeRange || '',
                note: data.note || '',
                isCoveredByOther: Boolean(data.isCoveredByOther),
                coveredBy: typeof data.coveredBy === 'string' ? data.coveredBy : '',
                sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
                createdAt: data.createdAt,
                updatedAt: data.updatedAt
              });
            });
            setSchedules(remoteSchedules);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'schedules');
          }
        );

        const studyQuery = query(
          collection(db, 'studySchedules'),
          where('userId', '==', user.uid),
          limit(120)
        );
        unsubStudySchedules = onSnapshot(
          studyQuery,
          (snapshot) => {
            const remoteStudy: StudyEntry[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              const validWk = (STUDY_WEEKDAYS as readonly string[]).includes(data.weekdayKey)
                ? data.weekdayKey
                : 'T2';
              const validSession =
                data.session === 'afternoon' || data.session === 'evening'
                  ? data.session
                  : 'morning';
              const validMode =
                data.mode === 'online' || data.mode === 'exam' ? data.mode : 'offline';
              const validColor =
                data.color === 'emerald' ||
                data.color === 'amber' ||
                data.color === 'violet' ||
                data.color === 'rose' ||
                data.color === 'slate'
                  ? data.color
                  : 'cobalt';

              remoteStudy.push({
                id: docSnap.id,
                userId: data.userId,
                subject: data.subject || 'Môn học',
                weekdayKey: validWk,
                session: validSession,
                startTime: data.startTime || '',
                endTime: data.endTime || '',
                periods: data.periods || '',
                room: data.room || '',
                instructor: data.instructor || '',
                mode: validMode,
                dateStr: data.dateStr || '',
                note: data.note || '',
                color: validColor,
                sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 0,
                createdAt: data.createdAt,
                updatedAt: data.updatedAt
              });
            });
            setStudyEntries(remoteStudy);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'studySchedules');
          }
        );

        const personalEventsQuery = query(
          collection(db, 'personalEvents'),
          where('userId', '==', user.uid),
          limit(150)
        );
        unsubPersonalEvents = onSnapshot(
          personalEventsQuery,
          (snapshot) => {
            const remoteEvents: PersonalEvent[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              const validCategory: PersonalEventCategory =
                data.category === 'wedding' ||
                data.category === 'birthday' ||
                data.category === 'family' ||
                data.category === 'travel' ||
                data.category === 'health'
                  ? data.category
                  : 'other';
              const validWk = (STUDY_WEEKDAYS as readonly string[]).includes(data.weekdayKey)
                ? data.weekdayKey
                : 'T2';

              remoteEvents.push({
                id: docSnap.id,
                userId: data.userId,
                title: data.title || 'Sự kiện cá nhân',
                category: validCategory,
                dateStr: data.dateStr || '',
                weekdayKey: validWk,
                allDay: Boolean(data.allDay),
                startTime: data.startTime || '',
                endTime: data.endTime || '',
                location: data.location || '',
                repeatYearly: Boolean(data.repeatYearly),
                note: data.note || '',
                createdAt: data.createdAt,
                updatedAt: data.updatedAt
              });
            });
            setPersonalEvents(remoteEvents);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'personalEvents');
          }
        );

        const quickNotesQuery = query(
          collection(db, 'quickNotes'),
          where('userId', '==', user.uid),
          limit(150)
        );
        unsubQuickNotes = onSnapshot(
          quickNotesQuery,
          (snapshot) => {
            const remoteNotes: QuickNote[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              const validColor: QuickNoteColor =
                data.color === 'amber' ||
                data.color === 'sky' ||
                data.color === 'emerald' ||
                data.color === 'rose'
                  ? data.color
                  : 'default';

              remoteNotes.push({
                id: docSnap.id,
                userId: data.userId,
                title: typeof data.title === 'string' ? data.title : '',
                content: typeof data.content === 'string' ? data.content : '',
                color: validColor,
                isPinned: Boolean(data.isPinned),
                createdAt: data.createdAt,
                updatedAt: data.updatedAt
              });
            });
            setQuickNotes(remoteNotes);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'quickNotes');
          }
        );

        unsubUserPref = onSnapshot(
          doc(db, 'userPreferences', user.uid),
          (docSnap) => {
            if (!docSnap.exists()) return;
            const data = docSnap.data();
            const remoteName =
              typeof data.preferredName === 'string'
                ? data.preferredName.trim().slice(0, 40)
                : '';
            setPreferredName(remoteName);
            try {
              if (remoteName) {
                localStorage.setItem('toolhub_preferred_name_v1', remoteName);
              } else {
                localStorage.removeItem('toolhub_preferred_name_v1');
              }
            } catch {
              // ignore
            }
          },
          (error) => {
            handleFirestoreError(error, OperationType.GET, `userPreferences/${user.uid}`);
          }
        );

        const warrantyOrdersQuery = query(
          collection(db, 'warrantyOrders'),
          where('userId', '==', user.uid),
          limit(300)
        );
        unsubWarrantyOrders = onSnapshot(
          warrantyOrdersQuery,
          (snapshot) => {
            const remoteOrders: WarrantyOrder[] = [];
            snapshot.forEach((docSnap) => {
              const data = docSnap.data();
              const status: WarrantyStatus = isValidWarrantyStatus(data.status)
                ? data.status
                : 'repairing';
              remoteOrders.push({
                id: docSnap.id,
                userId: data.userId,
                soCode: typeof data.soCode === 'string' ? data.soCode : '',
                receivedAt: typeof data.receivedAt === 'string' ? data.receivedAt : '',
                dueAt: typeof data.dueAt === 'string' ? data.dueAt : '',
                status,
                customerContacted: Boolean(data.customerContacted),
                customerInfo: typeof data.customerInfo === 'string' ? data.customerInfo : '',
                deviceName: typeof data.deviceName === 'string' ? data.deviceName : '',
                note: typeof data.note === 'string' ? data.note : '',
                createdAt: data.createdAt,
                updatedAt: data.updatedAt
              });
            });
            setWarrantyOrders(remoteOrders);
          },
          (error) => {
            handleFirestoreError(error, OperationType.LIST, 'warrantyOrders');
          }
        );

      } else {
        setIsSyncing(false);
      }
    });

    return () => {
      unsubscribeAuth();
      cleanupListeners();
    };
  }, []);

  // Realtime Firestore sync for today's dailyReports doc (re-subscribes automatically at midnight)
  useEffect(() => {
    if (!currentUser) {
      setReportSyncReady(false);
      lastSyncedReportSigRef.current = '';
      return;
    }
    if (currentDateKey !== getTodayDateKey()) return;

    setReportSyncReady(false);
    lastSyncedReportSigRef.current = '';

    const todayKey = currentDateKey;
    const reportDocId = `${currentUser.uid}_${todayKey}`;
    const unsubDailyReport = onSnapshot(
      doc(db, 'dailyReports', reportDocId),
      (docSnap) => {
        if (currentDateKeyRef.current !== todayKey) return;
        if (docSnap.exists()) {
          const data = docSnap.data();

          // Auto-heal if an older app version accidentally carried yesterday's report into today's doc
          const expectedShortDate = getTodayShortDate();
          const hasStaleDateStr =
            typeof data.dateStr === 'string' &&
            /^\d{1,2}\/\d{1,2}$/.test(data.dateStr.trim()) &&
            data.dateStr.trim() !== expectedShortDate;
          const hasStaleShiftPrefix =
            Array.isArray(data.completedShifts) &&
            data.completedShifts.some(
              (s: unknown) =>
                typeof s === 'string' &&
                /^\d{4}-\d{2}-\d{2}_/.test(s) &&
                !s.startsWith(`${todayKey}_`)
            );
          const hasStaleReminderPrefix =
            Array.isArray(data.handledReminderIds) &&
            data.handledReminderIds.some(
              (s: unknown) =>
                typeof s === 'string' &&
                /^\d{4}-\d{2}-\d{2}_/.test(s) &&
                !s.startsWith(`${todayKey}_`)
            );
          const hasStaleInProgressPrefix =
            Array.isArray(data.inProgressTaskKeys) &&
            data.inProgressTaskKeys.some((s: unknown) => {
              if (typeof s !== 'string') return false;
              const match = s.match(/(?:^|__)(\d{4}-\d{2}-\d{2})__/);
              return Boolean(match && match[1] !== todayKey);
            });

          if (
            hasStaleDateStr ||
            hasStaleShiftPrefix ||
            hasStaleReminderPrefix ||
            hasStaleInProgressPrefix
          ) {
            const activeScope = todayReportScopeRef.current;
            const freshSlot: HourlySlot =
              activeScope.hasScheduleToday &&
              !activeScope.isOffToday &&
              activeScope.slots.length > 0
                ? getSuggestedSlotFromList(activeScope.slots)
                : getSuggestedHourlySlot();
            const freshShift: ShiftType =
              activeScope.hasScheduleToday &&
              !activeScope.isOffToday &&
              activeScope.shifts.length === 1
                ? activeScope.shifts[0]
                : getSuggestedShift();
            const freshStoreCode =
              typeof data.storeCode === 'string' && data.storeCode ? data.storeCode : '679VX';

            lastSyncedReportSigRef.current = '__auto_heal_stale_doc__';
            lastSyncedAckSigRef.current = '';
            setActiveHourlySlot(freshSlot);
            setHourlySlots(createDefaultHourlySlots());
            setActiveShift(freshShift);
            setShiftMeta({ dateStr: expectedShortDate, storeCode: freshStoreCode });
            setShiftReports(createDefaultShiftReportsByShift());
            setCompletedSlotsToday([]);
            setCompletedShiftsToday([]);
            setHandledReminderIds([]);
            setInProgressTaskKeys([]);
            setReportSyncReady(true);
            return;
          }

          const rawValidSlot: HourlySlot = (HOURLY_SLOTS as readonly number[]).includes(
            Number(data.slot)
          )
            ? (Number(data.slot) as HourlySlot)
            : getSuggestedHourlySlot();
          const rawValidShift: ShiftType = data.shift === 'morning' ? 'morning' : 'afternoon';
          const activeScope = todayReportScopeRef.current;
          const validSlot: HourlySlot =
            activeScope.hasScheduleToday &&
            !activeScope.isOffToday &&
            activeScope.slots.length > 0 &&
            !activeScope.slots.includes(rawValidSlot)
              ? getSuggestedSlotFromList(activeScope.slots)
              : rawValidSlot;
          const validShift: ShiftType =
            activeScope.hasScheduleToday &&
            !activeScope.isOffToday &&
            activeScope.shifts.length === 1
              ? activeScope.shifts[0]
              : rawValidShift;

          const nextHourlySlots = sanitizeHourlySlotsMap(data.hourlySlots, validSlot, {
            htktCount: clampReportCount(data.htktCount),
            consultExtraCount: clampReportCount(data.consultExtraCount),
            tradeInVisitCount: clampReportCount(data.tradeInVisitCount),
            tradeInSuccessCount: clampReportCount(data.tradeInSuccessCount)
          });
          const nextShiftReports = sanitizeShiftReportsByShift(data.shiftReports, validShift, {
            valuationCount: clampReportCount(data.valuationCount),
            successCount: clampReportCount(data.successCount),
            missCount: clampReportCount(data.missCount),
            returnCount: clampReportCount(data.returnCount),
            ggMapsCount: clampReportCount(data.ggMapsCount),
            buyerCount: clampReportCount(data.buyerCount),
            totalHtktCount: clampReportCount(data.totalHtktCount)
          });
          const nextShiftMeta = {
            dateStr:
              typeof data.dateStr === 'string' && data.dateStr
                ? data.dateStr
                : getTodayShortDate(),
            storeCode: typeof data.storeCode === 'string' ? data.storeCode : '679VX'
          };
          const nextCompletedSlots = Array.isArray(data.completedSlots)
            ? data.completedSlots.map((n: unknown) => Number(n)).filter((n: number) => !Number.isNaN(n))
            : [];
          const nextCompletedShifts = Array.isArray(data.completedShifts)
            ? data.completedShifts.filter((s: unknown): s is string => typeof s === 'string')
            : [];
          const nextHandledIds = Array.isArray(data.handledReminderIds)
            ? data.handledReminderIds.filter((s: unknown): s is string => typeof s === 'string')
            : [];
          const hasRemoteInProgressField = Array.isArray(data.inProgressTaskKeys);
          const nextInProgressKeys: string[] = hasRemoteInProgressField
            ? Array.from(
                new Set<string>(
                  data.inProgressTaskKeys
                    .filter((s: unknown): s is string => typeof s === 'string')
                    .map((s: string) => s.slice(0, 160))
                )
              ).slice(-100)
            : inProgressTaskKeysRef.current;

          const receivedNewRemoteAck =
            hasRemoteInProgressField &&
            nextInProgressKeys.some((k) => !inProgressTaskKeysRef.current.includes(k));
          if (receivedNewRemoteAck) {
            for (const key of nextInProgressKeys) {
              delete lastTaskAlertAtRef.current[key];
            }
            void stopVietnameseAlert();
          }

          lastSyncedReportSigRef.current = JSON.stringify({
            dateKey: todayKey,
            activeSlot: validSlot,
            hourlySlots: nextHourlySlots,
            activeShift: validShift,
            shiftMeta: nextShiftMeta,
            shiftReports: nextShiftReports,
            completedSlots: nextCompletedSlots,
            completedShifts: nextCompletedShifts,
            handledReminderIds: nextHandledIds,
            inProgressTaskKeys: hasRemoteInProgressField ? nextInProgressKeys : []
          });
          lastSyncedAckSigRef.current = JSON.stringify({
            handledReminderIds: nextHandledIds,
            inProgressTaskKeys: hasRemoteInProgressField ? nextInProgressKeys : []
          });
          setReportSyncReady(true);

          setActiveHourlySlot(validSlot);
          setHourlySlots(nextHourlySlots);
          setActiveShift(validShift);
          setShiftMeta(nextShiftMeta);
          setShiftReports(nextShiftReports);
          setCompletedSlotsToday(nextCompletedSlots);
          setCompletedShiftsToday(nextCompletedShifts);
          setHandledReminderIds(nextHandledIds);
          if (hasRemoteInProgressField) {
            setInProgressTaskKeys(nextInProgressKeys);
          }
        } else {
          setReportSyncReady(true);
        }
      },
      (error) => {
        setReportSyncReady(true);
        handleFirestoreError(error, OperationType.GET, `dailyReports/${reportDocId}`);
      }
    );

    return () => {
      unsubDailyReport();
    };
  }, [currentUser, currentDateKey]);

  // Debounced cross-device sync for today's report counters & completion progress
  useEffect(() => {
    if (!currentUser || !reportSyncReady) return;
    if (currentDateKey !== getTodayDateKey()) return;

    const todayKey = currentDateKey;
    const validSlot: HourlySlot = (HOURLY_SLOTS as readonly number[]).includes(activeHourlySlot)
      ? activeHourlySlot
      : 18;
    const validShift: ShiftType = activeShift === 'morning' ? 'morning' : 'afternoon';
    const safeCompletedSlots = Array.from(new Set(completedSlotsToday)).slice(0, 10);
    const safeCompletedShifts = Array.from(new Set(completedShiftsToday)).slice(0, 5);
    const safeHandledIds = Array.from(new Set(handledReminderIds)).slice(-20);
    const safeInProgressTaskKeys = Array.from(new Set(inProgressTaskKeys))
      .map((k) => String(k).slice(0, 160))
      .slice(-100);

    const normalizedHourlySlots = sanitizeHourlySlotsMap(hourlySlots);
    const normalizedShiftReports = sanitizeShiftReportsByShift(shiftReports);
    const normalizedShiftMeta = {
      dateStr: String(shiftMeta.dateStr || getTodayShortDate()).slice(0, 20),
      storeCode: String(shiftMeta.storeCode || '679VX').slice(0, 30)
    };
    const activeSlotCounts = normalizedHourlySlots[validSlot];
    const activeShiftCounts = normalizedShiftReports[validShift];

    const sig = JSON.stringify({
      dateKey: todayKey,
      activeSlot: validSlot,
      hourlySlots: normalizedHourlySlots,
      activeShift: validShift,
      shiftMeta: normalizedShiftMeta,
      shiftReports: normalizedShiftReports,
      completedSlots: safeCompletedSlots,
      completedShifts: safeCompletedShifts,
      handledReminderIds: safeHandledIds,
      inProgressTaskKeys: safeInProgressTaskKeys
    });
    const ackSig = JSON.stringify({
      handledReminderIds: safeHandledIds,
      inProgressTaskKeys: safeInProgressTaskKeys
    });

    if (sig === lastSyncedReportSigRef.current) return;

    const hasAnyProgress =
      safeCompletedSlots.length > 0 ||
      safeCompletedShifts.length > 0 ||
      safeHandledIds.length > 0 ||
      safeInProgressTaskKeys.length > 0 ||
      HOURLY_SLOTS.some((s) => hasHourlySlotActivity(normalizedHourlySlots[s])) ||
      hasShiftCountersActivity(normalizedShiftReports.morning) ||
      hasShiftCountersActivity(normalizedShiftReports.afternoon);

    if (!lastSyncedReportSigRef.current && !hasAnyProgress) return;

    const firestoreHourlySlots: Record<string, HourlySlotCounts> = {};
    for (const s of HOURLY_SLOTS) {
      if (s === validSlot || hasHourlySlotActivity(normalizedHourlySlots[s])) {
        firestoreHourlySlots[String(s)] = normalizedHourlySlots[s];
      }
    }

    // Sync discrete reminder confirmations almost immediately (150ms) so other devices silence right away
    const ackChanged = ackSig !== lastSyncedAckSigRef.current;
    const syncDelayMs = ackChanged ? 150 : 1000;

    const reportDocId = `${currentUser.uid}_${todayKey}`;
    const timer = window.setTimeout(async () => {
      if (getTodayDateKey() !== todayKey || currentDateKeyRef.current !== todayKey) return;
      try {
        lastSyncedReportSigRef.current = sig;
        lastSyncedAckSigRef.current = ackSig;
        await setDoc(doc(db, 'dailyReports', reportDocId), {
          userId: currentUser.uid,
          dateKey: todayKey,
          slot: validSlot,
          htktCount: activeSlotCounts.htktCount,
          consultExtraCount: activeSlotCounts.consultExtraCount,
          tradeInVisitCount: activeSlotCounts.tradeInVisitCount,
          tradeInSuccessCount: activeSlotCounts.tradeInSuccessCount,
          shift: validShift,
          dateStr: normalizedShiftMeta.dateStr,
          storeCode: normalizedShiftMeta.storeCode,
          valuationCount: activeShiftCounts.valuationCount,
          successCount: activeShiftCounts.successCount,
          missCount: activeShiftCounts.missCount,
          returnCount: activeShiftCounts.returnCount,
          ggMapsCount: activeShiftCounts.ggMapsCount,
          buyerCount: activeShiftCounts.buyerCount,
          totalHtktCount: activeShiftCounts.totalHtktCount,
          hourlySlots: firestoreHourlySlots,
          shiftReports: {
            morning: normalizedShiftReports.morning,
            afternoon: normalizedShiftReports.afternoon
          },
          completedSlots: safeCompletedSlots,
          completedShifts: safeCompletedShifts,
          handledReminderIds: safeHandledIds,
          inProgressTaskKeys: safeInProgressTaskKeys,
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        lastSyncedReportSigRef.current = '';
        lastSyncedAckSigRef.current = '';
        handleFirestoreError(err, OperationType.WRITE, `dailyReports/${reportDocId}`);
      }
    }, syncDelayMs);

    return () => window.clearTimeout(timer);
  }, [
    currentUser,
    currentDateKey,
    reportSyncReady,
    activeHourlySlot,
    hourlySlots,
    activeShift,
    shiftMeta,
    shiftReports,
    completedSlotsToday,
    completedShiftsToday,
    handledReminderIds,
    inProgressTaskKeys
  ]);

  // Save local cache fallback
  useEffect(() => {
    try {
      localStorage.setItem('toolhub_items_v2', JSON.stringify(tools));
    } catch {
      // ignore
    }
  }, [tools]);

  useEffect(() => {
    try {
      localStorage.setItem('toolhub_tasks_v1', JSON.stringify(tasks));
    } catch {
      // ignore
    }
  }, [tasks]);

  useEffect(() => {
    try {
      localStorage.setItem('toolhub_schedules_v1', JSON.stringify(schedules));
    } catch {
      // ignore
    }
  }, [schedules]);

  useEffect(() => {
    try {
      localStorage.setItem('toolhub_study_schedules_v1', JSON.stringify(studyEntries));
    } catch {
      // ignore
    }
  }, [studyEntries]);

  useEffect(() => {
    try {
      localStorage.setItem('toolhub_personal_events_v1', JSON.stringify(personalEvents));
    } catch {
      // ignore
    }
  }, [personalEvents]);

  useEffect(() => {
    try {
      localStorage.setItem('toolhub_quick_notes_v1', JSON.stringify(quickNotes));
    } catch {
      // ignore
    }
  }, [quickNotes]);

  useEffect(() => {
    try {
      localStorage.setItem('toolhub_warranty_orders_v1', JSON.stringify(warrantyOrders));
    } catch {
      // ignore
    }
  }, [warrantyOrders]);

  // Handle Android APK Google Sign-In callback (toolhub://auth#id_token=...&access_token=...)
  const lastHandledAuthUrlRef = useRef<string>('');
  useEffect(() => {
    if (!isNativeAuthPlatform()) return;

    let active = true;
    const handleIncomingAuthUrl = async (url?: string) => {
      if (!active || !url || !url.toLowerCase().startsWith('toolhub://auth')) return;
      if (lastHandledAuthUrlRef.current === url) return;
      lastHandledAuthUrlRef.current = url;

      try {
        setIsSyncing(true);
        const res = await completeNativeGoogleSignInFromUrl(url);
        if (res && active) {
          showToast(`Đã đăng nhập: ${res.user.displayName || res.user.email}`);
        }
      } catch (err) {
        if (active) {
          setIsSyncing(false);
          showToast(
            err instanceof Error && err.message
              ? `Lỗi đăng nhập Google: ${err.message}`
              : 'Đăng nhập Google chưa hoàn tất.'
          );
        }
      }
    };

    void CapacitorApp.getLaunchUrl()
      .then((launch) => {
        if (launch?.url) void handleIncomingAuthUrl(launch.url);
      })
      .catch(() => {});

    const listenerPromise = CapacitorApp.addListener('appUrlOpen', (event) => {
      if (event?.url) void handleIncomingAuthUrl(event.url);
    });

    return () => {
      active = false;
      void listenerPromise.then((handle) => handle.remove()).catch(() => {});
    };
  }, [showToast]);

  // Google Login
  const handleLogin = async () => {
    try {
      if (isNativeAuthPlatform()) {
        showToast('Đang mở Chrome để đăng nhập tài khoản Google...');
        await startNativeGoogleLogin();
        return;
      }
      setIsSyncing(true);
      const res = await loginWithGoogle();
      showToast(`Đã đăng nhập: ${res.user.displayName || res.user.email}`);
    } catch {
      setIsSyncing(false);
      showToast('Đăng nhập chưa hoàn tất hoặc bị hủy.');
    }
  };

  // Logout
  const handleLogout = async () => {
    try {
      await logoutUser();
      showToast('Đã đăng xuất tài khoản Google');
    } catch {
      showToast('Không thể đăng xuất lúc này.');
    }
  };

  // Open tool & increment click count
  const handleOpenTool = async (tool: ToolItem) => {
    const nextCount = (tool.clickCount || 0) + 1;
    setTools((prev) => prev.map((t) => (t.id === tool.id ? { ...t, clickCount: nextCount } : t)));
    if (currentUser) {
      try {
        await updateDoc(doc(db, 'tools', tool.id), { clickCount: nextCount });
      } catch {
        // Non-fatal
      }
    }
  };

  // Toggle pin
  const handleTogglePin = async (id: string) => {
    const target = tools.find((t) => t.id === id);
    if (!target) return;
    const nextState = !target.isPinned;

    if (currentUser) {
      try {
        setIsSyncing(true);
        await updateDoc(doc(db, 'tools', id), {
          isPinned: nextState,
          updatedAt: new Date().toISOString()
        });
        showToast(nextState ? `Đã ghim ${target.name}` : `Đã bỏ ghim ${target.name}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tools/${id}`);
      } finally {
        setIsSyncing(false);
      }
    } else {
      setTools((prev) => prev.map((t) => (t.id === id ? { ...t, isPinned: nextState } : t)));
      showToast(nextState ? `Đã ghim ${target.name}` : `Đã bỏ ghim ${target.name}`);
    }
  };

  // Save (Add or Edit)
  const handleSaveTool = async (toolData: Omit<ToolItem, 'id' | 'clickCount'> & { id?: string }) => {
    const now = new Date().toISOString();
    const toolId = toolData.id || `tool_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    if (toolData.category && !customCategories.includes(toolData.category)) {
      const updated = [...customCategories, toolData.category];
      setCustomCategories(updated);
      localStorage.setItem('toolhub_custom_categories_v1', JSON.stringify(updated));
    }

    if (currentUser) {
      try {
        setIsSyncing(true);
        const docRef = doc(db, 'tools', toolId);

        if (toolData.id) {
          await updateDoc(docRef, {
            name: toolData.name,
            url: toolData.url,
            label: toolData.label || 'Công cụ',
            category: toolData.category || 'custom',
            icon: toolData.icon || 'link',
            isPinned: !!toolData.isPinned,
            updatedAt: now
          });
          showToast(`Đã cập nhật: ${toolData.name}`);
        } else {
          await setDoc(docRef, {
            userId: currentUser.uid,
            name: toolData.name,
            url: toolData.url,
            label: toolData.label || 'Công cụ',
            category: toolData.category || 'custom',
            icon: toolData.icon || 'link',
            isPinned: !!toolData.isPinned,
            clickCount: 1,
            createdAt: now,
            updatedAt: now
          });
          showToast(`Đã lưu: ${toolData.name}`);
        }
        setLastSyncedAt(formatViTimestamp(new Date()));
      } catch (err) {
        handleFirestoreError(
          err,
          toolData.id ? OperationType.UPDATE : OperationType.CREATE,
          `tools/${toolId}`
        );
      } finally {
        setIsSyncing(false);
      }
    } else {
      if (toolData.id) {
        setTools((prev) =>
          prev.map((t) => (t.id === toolData.id ? { ...t, ...toolData, updatedAt: now } : t))
        );
        showToast(`Đã cập nhật: ${toolData.name}`);
      } else {
        const newTool: ToolItem = {
          id: toolId,
          name: toolData.name,
          url: toolData.url,
          label: toolData.label,
          category: toolData.category,
          icon: toolData.icon || 'link',
          isPinned: toolData.isPinned,
          clickCount: 1,
          createdAt: now,
          updatedAt: now
        };
        setTools((prev) => [newTool, ...prev]);
        showToast(`Đã lưu cục bộ: ${toolData.name}`);
      }
    }
  };

  // Delete single tool (with custom confirmation dialog)
  const requestDeleteTool = (id: string) => {
    const target = tools.find((t) => t.id === id);
    if (!target) return;

    setConfirmDialog({
      title: 'Xóa liên kết?',
      description: `Bạn có chắc muốn xóa "${target.name}" khỏi danh sách?`,
      confirmLabel: 'Xóa liên kết',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        if (currentUser) {
          try {
            setIsSyncing(true);
            await deleteDoc(doc(db, 'tools', id));
            showToast(`Đã xóa ${target.name}`);
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `tools/${id}`);
          } finally {
            setIsSyncing(false);
          }
        } else {
          setTools((prev) => prev.filter((t) => t.id !== id));
          showToast(`Đã xóa ${target.name}`);
        }
      }
    });
  };

  // Clear all tools
  const requestClearAllTools = () => {
    setConfirmDialog({
      title: 'Xóa sạch toàn bộ liên kết?',
      description: `Hành động này sẽ xóa toàn bộ ${tools.length} liên kết hiện có. Bạn nên xuất file JSON sao lưu trước khi xóa.`,
      confirmLabel: 'Xóa tất cả',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        if (currentUser) {
          try {
            setIsSyncing(true);
            for (const tool of tools) {
              await deleteDoc(doc(db, 'tools', tool.id));
            }
            showToast('Đã xóa toàn bộ liên kết trên Firebase');
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, 'tools');
          } finally {
            setIsSyncing(false);
          }
        } else {
          setTools([]);
          showToast('Đã xóa toàn bộ liên kết');
        }
      }
    });
  };

  // Copy link
  const handleCopyUrl = (url: string) => {
    triggerHaptic();
    navigator.clipboard?.writeText(url).catch(() => {});
    showToast('Đã sao chép liên kết');
  };

  const handleCopyText = (text: string, toastMsg: string) => {
    triggerHaptic();
    navigator.clipboard?.writeText(text).catch(() => {});
    showToast(toastMsg);
  };

  // --- TASKS CRUD (Firestore + local fallback) ---
  const handleAddTask = async (data: {
    title: string;
    priority: TaskPriority;
    dueDate?: string;
    dueTime?: string;
    note?: string;
  }) => {
    const cleanTitle = data.title.trim().slice(0, 200);
    if (!cleanTitle) return;
    const now = new Date().toISOString();
    const todayKey = getTodayDateKey();
    const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const cleanDueDate = normalizeTaskDueDate(data.dueDate) || todayKey;
    const cleanDue = (data.dueTime || '').trim().slice(0, 40);
    const cleanNote = (data.note || '').trim().slice(0, 300);
    const successToast =
      cleanDueDate > todayKey
        ? `Đã hẹn việc cho ${formatTaskDateLabel(cleanDueDate, todayKey)} (đến ngày sẽ tự hiện)`
        : 'Đã thêm công việc';

    if (currentUser) {
      try {
        setIsSyncing(true);
        await setDoc(doc(db, 'tasks', taskId), {
          userId: currentUser.uid,
          title: cleanTitle,
          completed: false,
          priority: data.priority,
          dueDate: cleanDueDate,
          dueTime: cleanDue,
          note: cleanNote,
          createdAt: now,
          updatedAt: now
        });
        showToast(successToast);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `tasks/${taskId}`);
      } finally {
        setIsSyncing(false);
      }
    } else {
      const newTask: TaskItem = {
        id: taskId,
        title: cleanTitle,
        completed: false,
        priority: data.priority,
        dueDate: cleanDueDate,
        dueTime: cleanDue,
        note: cleanNote,
        createdAt: now,
        updatedAt: now
      };
      setTasks((prev) => [newTask, ...prev]);
      showToast(successToast);
    }
  };

  const handleToggleTask = async (id: string) => {
    const target = tasks.find((t) => t.id === id);
    if (!target) return;
    const nextCompleted = !target.completed;
    const now = new Date().toISOString();

    if (currentUser) {
      try {
        await updateDoc(doc(db, 'tasks', id), {
          completed: nextCompleted,
          updatedAt: now
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tasks/${id}`);
      }
    } else {
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, completed: nextCompleted, updatedAt: now } : t))
      );
    }
  };

  const handleUpdateTask = async (
    id: string,
    data: { title: string; priority: TaskPriority; dueDate?: string; dueTime?: string; note?: string }
  ) => {
    const cleanTitle = data.title.trim().slice(0, 200);
    if (!cleanTitle) return;
    const now = new Date().toISOString();
    const todayKey = getTodayDateKey();
    const existingTask = tasks.find((t) => t.id === id);
    const cleanDueDate =
      data.dueDate !== undefined
        ? normalizeTaskDueDate(data.dueDate) || todayKey
        : normalizeTaskDueDate(existingTask?.dueDate) || todayKey;
    const cleanDue = (data.dueTime || '').trim().slice(0, 40);
    const cleanNote = (data.note || '').trim().slice(0, 300);

    if (currentUser) {
      try {
        setIsSyncing(true);
        await updateDoc(doc(db, 'tasks', id), {
          title: cleanTitle,
          priority: data.priority,
          dueDate: cleanDueDate,
          dueTime: cleanDue,
          note: cleanNote,
          updatedAt: now
        });
        showToast('Đã cập nhật công việc');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tasks/${id}`);
      } finally {
        setIsSyncing(false);
      }
    } else {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                title: cleanTitle,
                priority: data.priority,
                dueDate: cleanDueDate,
                dueTime: cleanDue,
                note: cleanNote,
                updatedAt: now
              }
            : t
        )
      );
      showToast('Đã cập nhật công việc');
    }
  };

  const handleDeleteTask = (id: string) => {
    const target = tasks.find((t) => t.id === id);
    if (!target) return;

    setConfirmDialog({
      title: 'Xóa công việc?',
      description: `Bạn có chắc muốn xóa công việc "${target.title}"?`,
      confirmLabel: 'Xóa công việc',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        await handleDirectDeleteTask(id);
      }
    });
  };

  const handleDirectDeleteTask = async (id: string) => {
    const target = tasks.find((t) => t.id === id);
    if (!target) return;
    if (currentUser) {
      try {
        await deleteDoc(doc(db, 'tasks', id));
        showToast('Đã xóa công việc');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tasks/${id}`);
      }
    } else {
      setTasks((prev) => prev.filter((t) => t.id !== id));
      showToast('Đã xóa công việc');
    }
  };

  const handleBulkDeleteTasks = (ids: string[], onDone?: () => void) => {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) return;

    setConfirmDialog({
      title: `Xóa ${uniqueIds.length} công việc đã chọn?`,
      description: `Bạn có chắc muốn xóa ${uniqueIds.length} công việc đang chọn khỏi danh sách?`,
      confirmLabel: `Xóa ${uniqueIds.length} việc`,
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        const idSet = new Set(uniqueIds);
        if (currentUser) {
          try {
            setIsSyncing(true);
            const batch = writeBatch(db);
            uniqueIds.forEach((id) => batch.delete(doc(db, 'tasks', id)));
            await batch.commit();
            onDone?.();
            showToast(`Đã xóa ${uniqueIds.length} công việc`);
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, 'tasks');
          } finally {
            setIsSyncing(false);
          }
        } else {
          setTasks((prev) => prev.filter((t) => !idSet.has(t.id)));
          onDone?.();
          showToast(`Đã xóa ${uniqueIds.length} công việc`);
        }
      }
    });
  };

  const handleClearCompletedTasks = () => {
    const completed = tasks.filter(
      (t) => t.completed && isTaskScheduledForToday(t, currentDateKey)
    );
    if (completed.length === 0) return;

    const completedIds = completed.map((t) => t.id);
    const idSet = new Set(completedIds);

    setConfirmDialog({
      title: 'Xóa các việc đã hoàn thành?',
      description: `Bạn có chắc muốn xóa ${completedIds.length} công việc đã hoàn thành khỏi danh sách?`,
      confirmLabel: `Xóa ${completedIds.length} việc`,
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        if (currentUser) {
          try {
            setIsSyncing(true);
            const results = await Promise.allSettled(
              completedIds.map((id) => deleteDoc(doc(db, 'tasks', id)))
            );
            const failedCount = results.filter((r) => r.status === 'rejected').length;
            setTasks((prev) => prev.filter((t) => !idSet.has(t.id)));
            if (failedCount === 0) {
              showToast(`Đã xóa ${completedIds.length} việc đã hoàn thành`);
            } else if (failedCount < completedIds.length) {
              showToast(`Đã xóa ${completedIds.length - failedCount}/${completedIds.length} việc đã hoàn thành`);
            } else {
              showToast('Không thể xóa công việc đã xong, vui lòng thử lại');
            }
          } catch (err) {
            console.error('Clear completed tasks failed:', err);
            showToast('Không thể xóa công việc đã xong, vui lòng thử lại');
          } finally {
            setIsSyncing(false);
          }
        } else {
          setTasks((prev) => prev.filter((t) => !idSet.has(t.id)));
          showToast(`Đã xóa ${completedIds.length} việc đã hoàn thành`);
        }
      }
    });
  };

  // --- WORK SCHEDULES CRUD (Firestore + local fallback) ---
  const commitSavePastedSchedule = async (
    entries: ParsedScheduleItem[],
    mode: 'replace' | 'append'
  ) => {
    const now = new Date().toISOString();
    const baseTime = Date.now();
    const startOrder = mode === 'append' ? schedules.length : 0;

    if (currentUser) {
      try {
        setIsSyncing(true);
        const batch = writeBatch(db);
        if (mode === 'replace') {
          schedules.forEach((oldItem) => {
            batch.delete(doc(db, 'schedules', oldItem.id));
          });
        }
        entries.forEach((entry, idx) => {
          const schedId = `sched_${baseTime}_${idx}_${Math.random().toString(36).substring(2, 6)}`;
          const safeOrder = Math.max(
            0,
            Math.min(1000, Math.floor(mode === 'append' ? startOrder + idx : entry.sortOrder))
          );
          batch.set(doc(db, 'schedules', schedId), {
            userId: currentUser.uid,
            dayLabel: (entry.dayLabel || `Ngày ${idx + 1}`).trim().slice(0, 60),
            dateStr: (entry.dateStr || '').trim().slice(0, 20),
            weekdayKey: (entry.weekdayKey || '').trim().slice(0, 10),
            shiftName: (entry.shiftName || 'Ca làm').trim().slice(0, 80),
            shiftType: entry.shiftType,
            timeRange: (entry.timeRange || '').trim().slice(0, 60),
            note: (entry.note || '').trim().slice(0, 200),
            sortOrder: safeOrder,
            createdAt: now,
            updatedAt: now
          });
        });
        await batch.commit();
        showToast(`Đã lưu lịch làm việc (${entries.length} ngày)`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'schedules');
      } finally {
        setIsSyncing(false);
      }
    } else {
      const created: ScheduleEntry[] = entries.map((entry, idx) => ({
        id: `sched_${baseTime}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        dayLabel: (entry.dayLabel || `Ngày ${idx + 1}`).trim().slice(0, 60),
        dateStr: (entry.dateStr || '').trim().slice(0, 20),
        weekdayKey: (entry.weekdayKey || '').trim().slice(0, 10),
        shiftName: (entry.shiftName || 'Ca làm').trim().slice(0, 80),
        shiftType: entry.shiftType,
        timeRange: (entry.timeRange || '').trim().slice(0, 60),
        note: (entry.note || '').trim().slice(0, 200),
        sortOrder: mode === 'append' ? startOrder + idx : entry.sortOrder,
        createdAt: now,
        updatedAt: now
      }));
      setSchedules((prev) => (mode === 'replace' ? created : [...prev, ...created]));
      showToast(`Đã lưu lịch làm việc (${entries.length} ngày)`);
    }
  };

  const handleSavePastedSchedule = async (
    entries: ParsedScheduleItem[],
    mode: 'replace' | 'append'
  ) => {
    if (entries.length === 0) return;
    if (mode === 'replace' && schedules.length > 0) {
      setConfirmDialog({
        title: 'Thay thế lịch làm việc cũ?',
        description: `Hành động này sẽ xóa ${schedules.length} ngày lịch làm việc cũ và thay bằng ${entries.length} ngày mới.`,
        confirmLabel: 'Thay thế lịch',
        destructive: true,
        onConfirm: async () => {
          setConfirmDialog(null);
          await commitSavePastedSchedule(entries, 'replace');
        }
      });
      return;
    }
    await commitSavePastedSchedule(entries, mode);
  };

  const handleSaveSingleSchedule = async (
    entry: Omit<ScheduleEntry, 'id'> & { id?: string }
  ) => {
    const now = new Date().toISOString();
    const schedId = entry.id || `sched_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const safeDayLabel = (entry.dayLabel || 'Ca làm việc').trim().slice(0, 60);
    const safeDateStr = (entry.dateStr || '').trim().slice(0, 20);
    const safeWeekdayKey = (entry.weekdayKey || '').trim().slice(0, 10);
    const safeShiftName = (entry.shiftName || 'Ca làm').trim().slice(0, 80);
    const safeTimeRange = (entry.timeRange || '').trim().slice(0, 60);
    const safeNote = (entry.note || '').trim().slice(0, 200);
    const safeIsCoveredByOther = Boolean(entry.isCoveredByOther);
    const safeCoveredBy = safeIsCoveredByOther ? (entry.coveredBy || '').trim().slice(0, 60) : '';
    const safeSortOrder = Math.max(0, Math.min(1000, Math.floor(Number(entry.sortOrder) || 0)));

    if (currentUser) {
      try {
        setIsSyncing(true);
        const docRef = doc(db, 'schedules', schedId);
        if (entry.id) {
          await updateDoc(docRef, {
            dayLabel: safeDayLabel,
            dateStr: safeDateStr,
            weekdayKey: safeWeekdayKey,
            shiftName: safeShiftName,
            shiftType: entry.shiftType,
            timeRange: safeTimeRange,
            note: safeNote,
            isCoveredByOther: safeIsCoveredByOther,
            coveredBy: safeCoveredBy,
            sortOrder: safeSortOrder,
            updatedAt: now
          });
          showToast(safeIsCoveredByOther ? 'Đã lưu ca người khác làm hộ' : 'Đã cập nhật ca làm việc');
        } else {
          await setDoc(docRef, {
            userId: currentUser.uid,
            dayLabel: safeDayLabel,
            dateStr: safeDateStr,
            weekdayKey: safeWeekdayKey,
            shiftName: safeShiftName,
            shiftType: entry.shiftType,
            timeRange: safeTimeRange,
            note: safeNote,
            isCoveredByOther: safeIsCoveredByOther,
            coveredBy: safeCoveredBy,
            sortOrder: safeSortOrder,
            createdAt: now,
            updatedAt: now
          });
          showToast(safeIsCoveredByOther ? 'Đã thêm ca người khác làm hộ' : 'Đã thêm ca làm việc');
        }
      } catch (err) {
        handleFirestoreError(
          err,
          entry.id ? OperationType.UPDATE : OperationType.CREATE,
          `schedules/${schedId}`
        );
      } finally {
        setIsSyncing(false);
      }
    } else {
      if (entry.id) {
        setSchedules((prev) =>
          prev.map((s) =>
            s.id === entry.id
              ? {
                  ...s,
                  dayLabel: safeDayLabel,
                  dateStr: safeDateStr,
                  weekdayKey: safeWeekdayKey,
                  shiftName: safeShiftName,
                  shiftType: entry.shiftType,
                  timeRange: safeTimeRange,
                  note: safeNote,
                  isCoveredByOther: safeIsCoveredByOther,
                  coveredBy: safeCoveredBy,
                  sortOrder: safeSortOrder,
                  updatedAt: now
                }
              : s
          )
        );
        showToast(safeIsCoveredByOther ? 'Đã lưu ca người khác làm hộ' : 'Đã cập nhật ca làm việc');
      } else {
        setSchedules((prev) => [
          ...prev,
          {
            id: schedId,
            dayLabel: safeDayLabel,
            dateStr: safeDateStr,
            weekdayKey: safeWeekdayKey,
            shiftName: safeShiftName,
            shiftType: entry.shiftType,
            timeRange: safeTimeRange,
            note: safeNote,
            isCoveredByOther: safeIsCoveredByOther,
            coveredBy: safeCoveredBy,
            sortOrder: safeSortOrder,
            createdAt: now,
            updatedAt: now
          }
        ]);
        showToast(safeIsCoveredByOther ? 'Đã thêm ca người khác làm hộ' : 'Đã thêm ca làm việc');
      }
    }
  };

  const handleDeleteSchedule = (id: string) => {
    const target = schedules.find((s) => s.id === id);
    if (!target) return;

    setConfirmDialog({
      title: 'Xóa ca làm việc?',
      description: `Bạn có chắc muốn xóa "${target.shiftName}"${
        target.dayLabel ? ` (${target.dayLabel})` : ''
      } khỏi lịch làm việc?`,
      confirmLabel: 'Xóa ca làm',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        await handleDirectDeleteSchedule(id);
      }
    });
  };

  const handleDirectDeleteSchedule = async (id: string) => {
    const target = schedules.find((s) => s.id === id);
    if (!target) return;
    if (currentUser) {
      try {
        await deleteDoc(doc(db, 'schedules', id));
        showToast('Đã xóa ca khỏi lịch');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `schedules/${id}`);
      }
    } else {
      setSchedules((prev) => prev.filter((s) => s.id !== id));
      showToast('Đã xóa ca khỏi lịch');
    }
  };

  const handleBulkDeleteSchedules = (ids: string[], onDone?: () => void) => {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) return;

    setConfirmDialog({
      title: `Xóa ${uniqueIds.length} ngày lịch làm việc?`,
      description: `Bạn có chắc muốn xóa ${uniqueIds.length} mục đã chọn khỏi lịch làm việc?`,
      confirmLabel: `Xóa ${uniqueIds.length} mục`,
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        const idSet = new Set(uniqueIds);
        if (currentUser) {
          try {
            setIsSyncing(true);
            const batch = writeBatch(db);
            uniqueIds.forEach((id) => batch.delete(doc(db, 'schedules', id)));
            await batch.commit();
            onDone?.();
            showToast(`Đã xóa ${uniqueIds.length} ca làm việc`);
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, 'schedules');
          } finally {
            setIsSyncing(false);
          }
        } else {
          setSchedules((prev) => prev.filter((s) => !idSet.has(s.id)));
          onDone?.();
          showToast(`Đã xóa ${uniqueIds.length} ca làm việc`);
        }
      }
    });
  };

  // --- STUDY SCHEDULES CRUD (Firestore + local fallback) ---
  const handleSaveSingleStudy = async (
    entry: Omit<StudyEntry, 'id'> & { id?: string }
  ) => {
    const now = new Date().toISOString();
    const studyId = entry.id || `study_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const safeSubject = (entry.subject || 'Môn học').trim().slice(0, 120);
    if (!safeSubject) return;
    const safeWk = (STUDY_WEEKDAYS as readonly string[]).includes(entry.weekdayKey)
      ? entry.weekdayKey
      : 'T2';
    const safeSession =
      entry.session === 'afternoon' || entry.session === 'evening' ? entry.session : 'morning';
    const safeMode = entry.mode === 'online' || entry.mode === 'exam' ? entry.mode : 'offline';
    const safeColor =
      entry.color === 'emerald' ||
      entry.color === 'amber' ||
      entry.color === 'violet' ||
      entry.color === 'rose' ||
      entry.color === 'slate'
        ? entry.color
        : 'cobalt';
    const safeStartTime = (entry.startTime || '').trim().slice(0, 10);
    const safeEndTime = (entry.endTime || '').trim().slice(0, 10);
    const safePeriods = (entry.periods || '').trim().slice(0, 30);
    const safeRoom = (entry.room || '').trim().slice(0, 80);
    const safeInstructor = (entry.instructor || '').trim().slice(0, 80);
    const safeDateStr = (entry.dateStr || '').trim().slice(0, 20);
    const safeNote = (entry.note || '').trim().slice(0, 240);
    const safeSortOrder = Math.max(0, Math.min(2000, Math.floor(Number(entry.sortOrder) || 0)));

    if (currentUser) {
      try {
        setIsSyncing(true);
        const docRef = doc(db, 'studySchedules', studyId);
        if (entry.id) {
          await updateDoc(docRef, {
            subject: safeSubject,
            weekdayKey: safeWk,
            session: safeSession,
            startTime: safeStartTime,
            endTime: safeEndTime,
            periods: safePeriods,
            room: safeRoom,
            instructor: safeInstructor,
            mode: safeMode,
            dateStr: safeDateStr,
            note: safeNote,
            color: safeColor,
            sortOrder: safeSortOrder,
            updatedAt: now
          });
          showToast('Đã cập nhật buổi học');
        } else {
          await setDoc(docRef, {
            userId: currentUser.uid,
            subject: safeSubject,
            weekdayKey: safeWk,
            session: safeSession,
            startTime: safeStartTime,
            endTime: safeEndTime,
            periods: safePeriods,
            room: safeRoom,
            instructor: safeInstructor,
            mode: safeMode,
            dateStr: safeDateStr,
            note: safeNote,
            color: safeColor,
            sortOrder: safeSortOrder,
            createdAt: now,
            updatedAt: now
          });
          showToast('Đã thêm môn học vào thời khóa biểu');
        }
      } catch (err) {
        handleFirestoreError(
          err,
          entry.id ? OperationType.UPDATE : OperationType.CREATE,
          `studySchedules/${studyId}`
        );
      } finally {
        setIsSyncing(false);
      }
    } else {
      if (entry.id) {
        setStudyEntries((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  subject: safeSubject,
                  weekdayKey: safeWk,
                  session: safeSession,
                  startTime: safeStartTime,
                  endTime: safeEndTime,
                  periods: safePeriods,
                  room: safeRoom,
                  instructor: safeInstructor,
                  mode: safeMode,
                  dateStr: safeDateStr,
                  note: safeNote,
                  color: safeColor,
                  sortOrder: safeSortOrder,
                  updatedAt: now
                }
              : item
          )
        );
        showToast('Đã cập nhật buổi học');
      } else {
        setStudyEntries((prev) => [
          ...prev,
          {
            id: studyId,
            subject: safeSubject,
            weekdayKey: safeWk,
            session: safeSession,
            startTime: safeStartTime,
            endTime: safeEndTime,
            periods: safePeriods,
            room: safeRoom,
            instructor: safeInstructor,
            mode: safeMode,
            dateStr: safeDateStr,
            note: safeNote,
            color: safeColor,
            sortOrder: safeSortOrder,
            createdAt: now,
            updatedAt: now
          }
        ]);
        showToast('Đã thêm môn học vào thời khóa biểu');
      }
    }
  };

  const commitSavePastedStudy = async (
    entries: ParsedStudyItem[],
    mode: 'replace' | 'append'
  ) => {
    const now = new Date().toISOString();
    const baseTime = Date.now();

    if (currentUser) {
      try {
        setIsSyncing(true);
        const batch = writeBatch(db);
        if (mode === 'replace') {
          studyEntries.forEach((oldItem) => {
            batch.delete(doc(db, 'studySchedules', oldItem.id));
          });
        }
        entries.forEach((entry, idx) => {
          const studyId = `study_${baseTime}_${idx}_${Math.random().toString(36).substring(2, 6)}`;
          const safeWk = (STUDY_WEEKDAYS as readonly string[]).includes(entry.weekdayKey)
            ? entry.weekdayKey
            : 'T2';
          batch.set(doc(db, 'studySchedules', studyId), {
            userId: currentUser.uid,
            subject: (entry.subject || 'Môn học').trim().slice(0, 120),
            weekdayKey: safeWk,
            session: entry.session,
            startTime: (entry.startTime || '').trim().slice(0, 10),
            endTime: (entry.endTime || '').trim().slice(0, 10),
            periods: (entry.periods || '').trim().slice(0, 30),
            room: (entry.room || '').trim().slice(0, 80),
            instructor: (entry.instructor || '').trim().slice(0, 80),
            mode: entry.mode,
            dateStr: (entry.dateStr || '').trim().slice(0, 20),
            note: (entry.note || '').trim().slice(0, 240),
            color: entry.color || 'cobalt',
            sortOrder: Math.max(0, Math.min(2000, Math.floor(entry.sortOrder || idx))),
            createdAt: now,
            updatedAt: now
          });
        });
        await batch.commit();
        showToast(`Đã lưu thời khóa biểu (${entries.length} buổi học)`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'studySchedules');
      } finally {
        setIsSyncing(false);
      }
    } else {
      const created: StudyEntry[] = entries.map((entry, idx) => ({
        id: `study_${baseTime}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        subject: (entry.subject || 'Môn học').trim().slice(0, 120),
        weekdayKey: (STUDY_WEEKDAYS as readonly string[]).includes(entry.weekdayKey)
          ? entry.weekdayKey
          : 'T2',
        session: entry.session,
        startTime: (entry.startTime || '').trim().slice(0, 10),
        endTime: (entry.endTime || '').trim().slice(0, 10),
        periods: (entry.periods || '').trim().slice(0, 30),
        room: (entry.room || '').trim().slice(0, 80),
        instructor: (entry.instructor || '').trim().slice(0, 80),
        mode: entry.mode,
        dateStr: (entry.dateStr || '').trim().slice(0, 20),
        note: (entry.note || '').trim().slice(0, 240),
        color: entry.color || 'cobalt',
        sortOrder: Math.max(0, Math.min(2000, Math.floor(entry.sortOrder || idx))),
        createdAt: now,
        updatedAt: now
      }));
      setStudyEntries((prev) => (mode === 'replace' ? created : [...prev, ...created]));
      showToast(`Đã lưu thời khóa biểu (${entries.length} buổi học)`);
    }
  };

  const handleSavePastedStudy = async (
    entries: ParsedStudyItem[],
    mode: 'replace' | 'append'
  ) => {
    if (entries.length === 0) return;
    if (mode === 'replace' && studyEntries.length > 0) {
      setConfirmDialog({
        title: 'Thay thế lịch học cũ?',
        description: `Hành động này sẽ xóa ${studyEntries.length} buổi học cũ và thay bằng ${entries.length} buổi học mới.`,
        confirmLabel: 'Thay thế lịch học',
        destructive: true,
        onConfirm: async () => {
          setConfirmDialog(null);
          await commitSavePastedStudy(entries, 'replace');
        }
      });
      return;
    }
    await commitSavePastedStudy(entries, mode);
  };

  const handleDeleteStudy = (id: string) => {
    const target = studyEntries.find((item) => item.id === id);
    if (!target) return;

    setConfirmDialog({
      title: 'Xóa buổi học?',
      description: `Bạn có chắc muốn xóa buổi học "${target.subject}"${
        target.dateStr ? ` (${target.dateStr})` : ''
      }?`,
      confirmLabel: 'Xóa buổi học',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        await handleDirectDeleteStudy(id);
      }
    });
  };

  const handleDirectDeleteStudy = async (id: string) => {
    const target = studyEntries.find((item) => item.id === id);
    if (!target) return;
    if (currentUser) {
      try {
        await deleteDoc(doc(db, 'studySchedules', id));
        showToast('Đã xóa buổi học');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `studySchedules/${id}`);
      }
    } else {
      setStudyEntries((prev) => prev.filter((item) => item.id !== id));
      showToast('Đã xóa buổi học');
    }
  };

  const handleBulkDeleteStudy = (ids: string[], onDone?: () => void) => {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) return;

    setConfirmDialog({
      title: `Xóa ${uniqueIds.length} buổi học đã chọn?`,
      description: `Bạn có chắc muốn xóa ${uniqueIds.length} buổi học đang chọn khỏi lịch học?`,
      confirmLabel: `Xóa ${uniqueIds.length} buổi`,
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        const idSet = new Set(uniqueIds);
        if (currentUser) {
          try {
            setIsSyncing(true);
            const batch = writeBatch(db);
            uniqueIds.forEach((id) => batch.delete(doc(db, 'studySchedules', id)));
            await batch.commit();
            onDone?.();
            showToast(`Đã xóa ${uniqueIds.length} buổi học`);
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, 'studySchedules');
          } finally {
            setIsSyncing(false);
          }
        } else {
          setStudyEntries((prev) => prev.filter((item) => !idSet.has(item.id)));
          onDone?.();
          showToast(`Đã xóa ${uniqueIds.length} buổi học`);
        }
      }
    });
  };

  // --- PERSONAL EVENTS CRUD (Firestore + local fallback) ---
  const handleSavePersonalEvent = async (
    entry: Omit<PersonalEvent, 'id'> & { id?: string }
  ) => {
    const now = new Date().toISOString();
    const eventId =
      entry.id || `event_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const safeTitle = (entry.title || '').trim().slice(0, 120);
    const safeDateStr = (entry.dateStr || '').trim().slice(0, 20);
    if (!safeTitle || !safeDateStr) return;

    const safeCategory: PersonalEventCategory =
      entry.category === 'wedding' ||
      entry.category === 'birthday' ||
      entry.category === 'family' ||
      entry.category === 'travel' ||
      entry.category === 'health'
        ? entry.category
        : 'other';
    const safeWeekdayKey = (STUDY_WEEKDAYS as readonly string[]).includes(entry.weekdayKey)
      ? entry.weekdayKey
      : 'T2';
    const safeAllDay = Boolean(entry.allDay);
    const safeStartTime = safeAllDay ? '' : (entry.startTime || '').trim().slice(0, 10);
    const safeEndTime = safeAllDay ? '' : (entry.endTime || '').trim().slice(0, 10);
    const safeLocation = (entry.location || '').trim().slice(0, 100);
    const safeRepeatYearly = Boolean(entry.repeatYearly);
    const safeNote = (entry.note || '').trim().slice(0, 240);

    if (currentUser) {
      try {
        setIsSyncing(true);
        const docRef = doc(db, 'personalEvents', eventId);
        if (entry.id) {
          await updateDoc(docRef, {
            title: safeTitle,
            category: safeCategory,
            dateStr: safeDateStr,
            weekdayKey: safeWeekdayKey,
            allDay: safeAllDay,
            startTime: safeStartTime,
            endTime: safeEndTime,
            location: safeLocation,
            repeatYearly: safeRepeatYearly,
            note: safeNote,
            updatedAt: now
          });
          showToast('Đã cập nhật sự kiện cá nhân');
        } else {
          await setDoc(docRef, {
            userId: currentUser.uid,
            title: safeTitle,
            category: safeCategory,
            dateStr: safeDateStr,
            weekdayKey: safeWeekdayKey,
            allDay: safeAllDay,
            startTime: safeStartTime,
            endTime: safeEndTime,
            location: safeLocation,
            repeatYearly: safeRepeatYearly,
            note: safeNote,
            createdAt: now,
            updatedAt: now
          });
          showToast('Đã lưu sự kiện cá nhân');
        }
      } catch (err) {
        handleFirestoreError(
          err,
          entry.id ? OperationType.UPDATE : OperationType.CREATE,
          `personalEvents/${eventId}`
        );
      } finally {
        setIsSyncing(false);
      }
    } else {
      if (entry.id) {
        setPersonalEvents((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  title: safeTitle,
                  category: safeCategory,
                  dateStr: safeDateStr,
                  weekdayKey: safeWeekdayKey,
                  allDay: safeAllDay,
                  startTime: safeStartTime,
                  endTime: safeEndTime,
                  location: safeLocation,
                  repeatYearly: safeRepeatYearly,
                  note: safeNote,
                  updatedAt: now
                }
              : item
          )
        );
        showToast('Đã cập nhật sự kiện cá nhân');
      } else {
        setPersonalEvents((prev) => [
          ...prev,
          {
            id: eventId,
            title: safeTitle,
            category: safeCategory,
            dateStr: safeDateStr,
            weekdayKey: safeWeekdayKey,
            allDay: safeAllDay,
            startTime: safeStartTime,
            endTime: safeEndTime,
            location: safeLocation,
            repeatYearly: safeRepeatYearly,
            note: safeNote,
            createdAt: now,
            updatedAt: now
          }
        ]);
        showToast('Đã lưu sự kiện cá nhân');
      }
    }
  };

  const commitSavePastedPersonalEvents = async (
    entries: ParsedPersonalEventItem[],
    mode: 'replace' | 'append'
  ) => {
    const now = new Date().toISOString();
    const baseTime = Date.now();
    const validEntries = entries.filter(
      (entry) => (entry.title || '').trim().length > 0 && (entry.dateStr || '').trim().length > 0
    );
    if (validEntries.length === 0) return;

    const sanitizeItem = (entry: ParsedPersonalEventItem) => {
      const safeCategory: PersonalEventCategory =
        entry.category === 'wedding' ||
        entry.category === 'birthday' ||
        entry.category === 'family' ||
        entry.category === 'travel' ||
        entry.category === 'health'
          ? entry.category
          : 'other';
      const safeWeekdayKey = (STUDY_WEEKDAYS as readonly string[]).includes(entry.weekdayKey)
        ? entry.weekdayKey
        : 'T2';
      const safeAllDay = Boolean(entry.allDay);
      return {
        title: entry.title.trim().slice(0, 120),
        category: safeCategory,
        dateStr: entry.dateStr.trim().slice(0, 20),
        weekdayKey: safeWeekdayKey,
        allDay: safeAllDay,
        startTime: safeAllDay ? '' : (entry.startTime || '').trim().slice(0, 10),
        endTime: safeAllDay ? '' : (entry.endTime || '').trim().slice(0, 10),
        location: (entry.location || '').trim().slice(0, 100),
        repeatYearly: Boolean(entry.repeatYearly),
        note: (entry.note || '').trim().slice(0, 240)
      };
    };

    if (currentUser) {
      try {
        setIsSyncing(true);
        const batch = writeBatch(db);
        if (mode === 'replace') {
          personalEvents.forEach((oldItem) => {
            batch.delete(doc(db, 'personalEvents', oldItem.id));
          });
        }
        validEntries.forEach((entry, idx) => {
          const eventId = `event_${baseTime}_${idx}_${Math.random().toString(36).substring(2, 6)}`;
          const safe = sanitizeItem(entry);
          batch.set(doc(db, 'personalEvents', eventId), {
            userId: currentUser.uid,
            ...safe,
            createdAt: now,
            updatedAt: now
          });
        });
        await batch.commit();
        showToast(`Đã lưu ${validEntries.length} sự kiện cá nhân`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'personalEvents');
      } finally {
        setIsSyncing(false);
      }
    } else {
      const created: PersonalEvent[] = validEntries.map((entry, idx) => ({
        id: `event_${baseTime}_${idx}_${Math.random().toString(36).substring(2, 6)}`,
        ...sanitizeItem(entry),
        createdAt: now,
        updatedAt: now
      }));
      setPersonalEvents((prev) => (mode === 'replace' ? created : [...prev, ...created]));
      showToast(`Đã lưu ${validEntries.length} sự kiện cá nhân`);
    }
  };

  const handleSavePastedPersonalEvents = async (
    entries: ParsedPersonalEventItem[],
    mode: 'replace' | 'append'
  ) => {
    if (entries.length === 0) return;
    if (mode === 'replace' && personalEvents.length > 0) {
      setConfirmDialog({
        title: 'Thay thế sự kiện cá nhân cũ?',
        description: `Hành động này sẽ xóa ${personalEvents.length} sự kiện cũ và thay bằng ${entries.length} sự kiện mới.`,
        confirmLabel: 'Thay thế sự kiện',
        destructive: true,
        onConfirm: async () => {
          setConfirmDialog(null);
          await commitSavePastedPersonalEvents(entries, 'replace');
        }
      });
      return;
    }
    await commitSavePastedPersonalEvents(entries, mode);
  };

  const handleDeletePersonalEvent = (id: string) => {
    const target = personalEvents.find((item) => item.id === id);
    if (!target) return;

    setConfirmDialog({
      title: 'Xóa sự kiện cá nhân?',
      description: `Bạn có chắc muốn xóa sự kiện "${target.title}"${
        target.dateStr ? ` (${target.dateStr})` : ''
      }?`,
      confirmLabel: 'Xóa sự kiện',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        await handleDirectDeletePersonalEvent(id);
      }
    });
  };

  const handleDirectDeletePersonalEvent = async (id: string) => {
    const target = personalEvents.find((item) => item.id === id);
    if (!target) return;
    if (currentUser) {
      try {
        await deleteDoc(doc(db, 'personalEvents', id));
        showToast('Đã xóa sự kiện cá nhân');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `personalEvents/${id}`);
      }
    } else {
      setPersonalEvents((prev) => prev.filter((item) => item.id !== id));
      showToast('Đã xóa sự kiện cá nhân');
    }
  };

  const handleBulkDeletePersonalEvents = (ids: string[], onDone?: () => void) => {
    const uniqueIds = Array.from(new Set(ids));
    if (uniqueIds.length === 0) return;

    setConfirmDialog({
      title: `Xóa ${uniqueIds.length} sự kiện đã chọn?`,
      description: `Bạn có chắc muốn xóa ${uniqueIds.length} sự kiện cá nhân đang chọn?`,
      confirmLabel: `Xóa ${uniqueIds.length} sự kiện`,
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        const idSet = new Set(uniqueIds);
        if (currentUser) {
          try {
            setIsSyncing(true);
            const batch = writeBatch(db);
            uniqueIds.forEach((id) => batch.delete(doc(db, 'personalEvents', id)));
            await batch.commit();
            onDone?.();
            showToast(`Đã xóa ${uniqueIds.length} sự kiện cá nhân`);
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, 'personalEvents');
          } finally {
            setIsSyncing(false);
          }
        } else {
          setPersonalEvents((prev) => prev.filter((item) => !idSet.has(item.id)));
          onDone?.();
          showToast(`Đã xóa ${uniqueIds.length} sự kiện cá nhân`);
        }
      }
    });
  };

  // Quick Notes CRUD
  const sanitizeQuickNoteColor = (color: QuickNoteColor): QuickNoteColor => {
    if (color === 'amber' || color === 'sky' || color === 'emerald' || color === 'rose') {
      return color;
    }
    return 'default';
  };

  const handleAddQuickNote = async (data: {
    title?: string;
    content: string;
    color: QuickNoteColor;
    isPinned?: boolean;
  }) => {
    const cleanedContent = data.content.trim().slice(0, 2000);
    if (!cleanedContent) return;
    const cleanedTitle = (data.title || '').trim().slice(0, 120);
    const cleanedColor = sanitizeQuickNoteColor(data.color);
    const isPinned = Boolean(data.isPinned);
    const nowIso = new Date().toISOString();
    const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    if (currentUser) {
      try {
        await setDoc(doc(db, 'quickNotes', noteId), {
          userId: currentUser.uid,
          title: cleanedTitle,
          content: cleanedContent,
          color: cleanedColor,
          isPinned,
          createdAt: nowIso,
          updatedAt: nowIso
        });
        showToast('Đã lưu ghi chú nhanh');
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `quickNotes/${noteId}`);
      }
    } else {
      const nextNote: QuickNote = {
        id: noteId,
        title: cleanedTitle,
        content: cleanedContent,
        color: cleanedColor,
        isPinned,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      setQuickNotes((prev) => [nextNote, ...prev]);
      showToast('Đã lưu ghi chú nhanh');
    }
  };

  const handleUpdateQuickNote = async (
    id: string,
    data: {
      title?: string;
      content: string;
      color: QuickNoteColor;
      isPinned: boolean;
    }
  ) => {
    const cleanedContent = data.content.trim().slice(0, 2000);
    if (!cleanedContent) return;
    const cleanedTitle = (data.title || '').trim().slice(0, 120);
    const cleanedColor = sanitizeQuickNoteColor(data.color);
    const isPinned = Boolean(data.isPinned);
    const nowIso = new Date().toISOString();

    if (currentUser) {
      try {
        await updateDoc(doc(db, 'quickNotes', id), {
          title: cleanedTitle,
          content: cleanedContent,
          color: cleanedColor,
          isPinned,
          updatedAt: nowIso
        });
        showToast('Đã cập nhật ghi chú');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `quickNotes/${id}`);
      }
    } else {
      setQuickNotes((prev) =>
        prev.map((note) =>
          note.id === id
            ? {
                ...note,
                title: cleanedTitle,
                content: cleanedContent,
                color: cleanedColor,
                isPinned,
                updatedAt: nowIso
              }
            : note
        )
      );
      showToast('Đã cập nhật ghi chú');
    }
  };

  const handleTogglePinQuickNote = async (id: string) => {
    const target = quickNotes.find((n) => n.id === id);
    if (!target) return;
    const nextPinned = !target.isPinned;
    const nowIso = new Date().toISOString();

    if (currentUser) {
      try {
        await updateDoc(doc(db, 'quickNotes', id), {
          isPinned: nextPinned,
          updatedAt: nowIso
        });
        showToast(nextPinned ? 'Đã ghim ghi chú lên đầu' : 'Đã bỏ ghim ghi chú');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `quickNotes/${id}`);
      }
    } else {
      setQuickNotes((prev) =>
        prev.map((note) =>
          note.id === id ? { ...note, isPinned: nextPinned, updatedAt: nowIso } : note
        )
      );
      showToast(nextPinned ? 'Đã ghim ghi chú lên đầu' : 'Đã bỏ ghim ghi chú');
    }
  };

  const handleDeleteQuickNote = (id: string) => {
    const target = quickNotes.find((n) => n.id === id);
    if (!target) return;
    const preview = (target.title || target.content).trim().slice(0, 60);

    setConfirmDialog({
      title: 'Xóa ghi chú nhanh?',
      description: `Bạn có chắc muốn xóa ghi chú "${preview}${
        (target.title || target.content).trim().length > 60 ? '…' : ''
      }"?`,
      confirmLabel: 'Xóa ghi chú',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        await handleDirectDeleteQuickNote(id);
      }
    });
  };

  const handleDirectDeleteQuickNote = async (id: string) => {
    const target = quickNotes.find((n) => n.id === id);
    if (!target) return;
    if (currentUser) {
      try {
        await deleteDoc(doc(db, 'quickNotes', id));
        showToast('Đã xóa ghi chú');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `quickNotes/${id}`);
      }
    } else {
      setQuickNotes((prev) => prev.filter((note) => note.id !== id));
      showToast('Đã xóa ghi chú');
    }
  };

  // Warranty Orders (SO) CRUD + Smart Batch Merge/Replace
  const handleSaveWarrantyOrder = async (
    data: Omit<WarrantyOrder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    const soCode = data.soCode.trim().toUpperCase().slice(0, 60);
    const receivedAt = data.receivedAt.trim().slice(0, 30);
    const dueAt = data.dueAt.trim().slice(0, 30);
    const status: WarrantyStatus = isValidWarrantyStatus(data.status) ? data.status : 'received';
    const customerContacted = Boolean(data.customerContacted);
    const customerInfo = (data.customerInfo || '').trim().slice(0, 100);
    const deviceName = (data.deviceName || '').trim().slice(0, 120);
    const note = (data.note || '').trim().slice(0, 240);
    if (!soCode || !receivedAt || !dueAt) return;

    const nowIso = new Date().toISOString();

    if (editingId) {
      if (currentUser) {
        try {
          await updateDoc(doc(db, 'warrantyOrders', editingId), {
            soCode,
            receivedAt,
            dueAt,
            status,
            customerContacted,
            customerInfo,
            deviceName,
            note,
            updatedAt: nowIso
          });
          showToast(`Đã cập nhật phiếu ${soCode}`);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `warrantyOrders/${editingId}`);
        }
      } else {
        setWarrantyOrders((prev) =>
          prev.map((item) =>
            item.id === editingId
              ? {
                  ...item,
                  soCode,
                  receivedAt,
                  dueAt,
                  status,
                  customerContacted,
                  customerInfo,
                  deviceName,
                  note,
                  updatedAt: nowIso
                }
              : item
          )
        );
        showToast(`Đã cập nhật phiếu ${soCode}`);
      }
      return;
    }

    const orderId = `wo_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    if (currentUser) {
      try {
        await setDoc(doc(db, 'warrantyOrders', orderId), {
          userId: currentUser.uid,
          soCode,
          receivedAt,
          dueAt,
          status,
          customerContacted,
          customerInfo,
          deviceName,
          note,
          createdAt: nowIso,
          updatedAt: nowIso
        });
        showToast(`Đã thêm phiếu ${soCode}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `warrantyOrders/${orderId}`);
      }
    } else {
      setWarrantyOrders((prev) => [
        {
          id: orderId,
          soCode,
          receivedAt,
          dueAt,
          status,
          customerContacted,
          customerInfo,
          deviceName,
          note,
          createdAt: nowIso,
          updatedAt: nowIso
        },
        ...prev
      ]);
      showToast(`Đã thêm phiếu ${soCode}`);
    }
  };

  const handleImportWarrantyOrders = async (
    items: Array<{
      soCode: string;
      receivedAt: string;
      dueAt: string;
      status: WarrantyStatus;
      deviceName?: string;
      customerInfo?: string;
      note?: string;
    }>,
    mode: 'merge' | 'replace'
  ) => {
    if (items.length === 0) return;
    const nowIso = new Date().toISOString();

    const executeImport = async () => {
      const existingBySo = new Map<string, WarrantyOrder>();
      warrantyOrders.forEach((o) => existingBySo.set(o.soCode.trim().toUpperCase(), o));

      if (currentUser) {
        try {
          const batch = writeBatch(db);
          if (mode === 'replace') {
            warrantyOrders.forEach((oldItem) => {
              batch.delete(doc(db, 'warrantyOrders', oldItem.id));
            });
          }

          let added = 0;
          let updated = 0;

          items.slice(0, 200).forEach((raw, idx) => {
            const soCode = raw.soCode.trim().toUpperCase().slice(0, 60);
            const receivedAt = raw.receivedAt.trim().slice(0, 30);
            const dueAt = raw.dueAt.trim().slice(0, 30);
            const status: WarrantyStatus = isValidWarrantyStatus(raw.status)
              ? raw.status
              : 'repairing';
            const deviceName = (raw.deviceName || '').trim().slice(0, 120);
            const customerInfo = (raw.customerInfo || '').trim().slice(0, 100);
            const note = (raw.note || '').trim().slice(0, 240);
            if (!soCode || !receivedAt || !dueAt) return;

            const existing = mode === 'merge' ? existingBySo.get(soCode) : undefined;
            if (existing) {
              batch.update(doc(db, 'warrantyOrders', existing.id), {
                soCode,
                receivedAt,
                dueAt,
                status,
                ...(deviceName ? { deviceName } : {}),
                ...(customerInfo ? { customerInfo } : {}),
                ...(note ? { note } : {}),
                updatedAt: nowIso
              });
              updated += 1;
            } else {
              const orderId = `wo_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
              batch.set(doc(db, 'warrantyOrders', orderId), {
                userId: currentUser.uid,
                soCode,
                receivedAt,
                dueAt,
                status,
                customerInfo,
                deviceName,
                note,
                createdAt: nowIso,
                updatedAt: nowIso
              });
              added += 1;
            }
          });

          await batch.commit();
          showToast(
            mode === 'replace'
              ? `Đã lưu ${added} phiếu bảo hành mới`
              : `Đã thêm ${added} phiếu, cập nhật ${updated} phiếu SO`
          );
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'warrantyOrders');
        }
      } else {
        let added = 0;
        let updated = 0;
        const nextMap = new Map<string, WarrantyOrder>();
        if (mode === 'merge') {
          warrantyOrders.forEach((o) => nextMap.set(o.soCode.trim().toUpperCase(), o));
        }

        items.slice(0, 200).forEach((raw, idx) => {
          const soCode = raw.soCode.trim().toUpperCase().slice(0, 60);
          const receivedAt = raw.receivedAt.trim().slice(0, 30);
          const dueAt = raw.dueAt.trim().slice(0, 30);
          const status: WarrantyStatus = isValidWarrantyStatus(raw.status)
            ? raw.status
            : 'repairing';
          const deviceName = (raw.deviceName || '').trim().slice(0, 120);
          const customerInfo = (raw.customerInfo || '').trim().slice(0, 100);
          const note = (raw.note || '').trim().slice(0, 240);
          if (!soCode || !receivedAt || !dueAt) return;

          const existing = nextMap.get(soCode);
          if (existing) {
            nextMap.set(soCode, {
              ...existing,
              receivedAt,
              dueAt,
              status,
              deviceName: deviceName || existing.deviceName || '',
              customerInfo: customerInfo || existing.customerInfo || '',
              note: note || existing.note || '',
              updatedAt: nowIso
            });
            updated += 1;
          } else {
            const orderId = `wo_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
            nextMap.set(soCode, {
              id: orderId,
              soCode,
              receivedAt,
              dueAt,
              status,
              customerInfo,
              deviceName,
              note,
              createdAt: nowIso,
              updatedAt: nowIso
            });
            added += 1;
          }
        });

        setWarrantyOrders(Array.from(nextMap.values()));
        showToast(
          mode === 'replace'
            ? `Đã lưu ${added} phiếu bảo hành mới`
            : `Đã thêm ${added} phiếu, cập nhật ${updated} phiếu SO`
        );
      }
    };

    if (mode === 'replace' && warrantyOrders.length > 0) {
      setConfirmDialog({
        title: 'Thay thế toàn bộ danh sách phiếu SO?',
        description: `Thao tác này sẽ xóa ${warrantyOrders.length} phiếu cũ và thay bằng ${items.length} phiếu vừa dán.`,
        confirmLabel: 'Thay thế',
        destructive: true,
        onConfirm: async () => {
          setConfirmDialog(null);
          await executeImport();
        }
      });
      return;
    }

    await executeImport();
  };

  const handleUpdateWarrantyStatus = async (id: string, status: WarrantyStatus) => {
    const target = warrantyOrders.find((o) => o.id === id);
    if (!target || target.status === status) return;
    const nowIso = new Date().toISOString();
    // Reset contact flag to false (Chưa LH) when newly arriving at shop
    const nextContacted = status === 'at_shop' ? false : Boolean(target.customerContacted);
    if (currentUser) {
      try {
        await updateDoc(doc(db, 'warrantyOrders', id), {
          status,
          customerContacted: nextContacted,
          updatedAt: nowIso
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `warrantyOrders/${id}`);
      }
    } else {
      setWarrantyOrders((prev) =>
        prev.map((o) =>
          o.id === id
            ? { ...o, status, customerContacted: nextContacted, updatedAt: nowIso }
            : o
        )
      );
    }
  };

  const handleToggleWarrantyContacted = async (id: string, contacted: boolean) => {
    const target = warrantyOrders.find((o) => o.id === id);
    if (!target) return;
    const nowIso = new Date().toISOString();
    if (currentUser) {
      try {
        await updateDoc(doc(db, 'warrantyOrders', id), {
          customerContacted: contacted,
          updatedAt: nowIso
        });
        showToast(
          contacted
            ? `Đã đánh dấu Đã LH khách (${target.soCode})`
            : `Đã chuyển về Chưa LH (${target.soCode})`
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `warrantyOrders/${id}`);
      }
    } else {
      setWarrantyOrders((prev) =>
        prev.map((o) =>
          o.id === id ? { ...o, customerContacted: contacted, updatedAt: nowIso } : o
        )
      );
      showToast(
        contacted
          ? `Đã đánh dấu Đã LH khách (${target.soCode})`
          : `Đã chuyển về Chưa LH (${target.soCode})`
      );
    }
  };

  const handleDeleteWarrantyOrder = (id: string) => {
    const target = warrantyOrders.find((o) => o.id === id);
    if (!target) return;
    setConfirmDialog({
      title: `Xóa phiếu ${target.soCode}?`,
      description: 'Phiếu bảo hành này sẽ bị xóa khỏi danh sách theo dõi.',
      confirmLabel: 'Xóa phiếu',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        if (currentUser) {
          try {
            await deleteDoc(doc(db, 'warrantyOrders', id));
            showToast(`Đã xóa phiếu ${target.soCode}`);
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `warrantyOrders/${id}`);
          }
        } else {
          setWarrantyOrders((prev) => prev.filter((o) => o.id !== id));
          showToast(`Đã xóa phiếu ${target.soCode}`);
        }
      }
    });
  };

  const handleClearReturnedWarranties = () => {
    const returned = warrantyOrders.filter((o) => o.status === 'returned_to_customer');
    if (returned.length === 0) return;
    setConfirmDialog({
      title: `Dọn ${returned.length} phiếu đã trả khách?`,
      description: 'Các phiếu ở trạng thái Xanh da trời · Đỏ (đã trả khách) sẽ được xóa gọn.',
      confirmLabel: 'Dọn ngay',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        if (currentUser) {
          try {
            const batch = writeBatch(db);
            returned.forEach((item) => batch.delete(doc(db, 'warrantyOrders', item.id)));
            await batch.commit();
            showToast(`Đã dọn ${returned.length} phiếu đã trả khách`);
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, 'warrantyOrders');
          }
        } else {
          setWarrantyOrders((prev) => prev.filter((o) => o.status !== 'returned_to_customer'));
          showToast(`Đã dọn ${returned.length} phiếu đã trả khách`);
        }
      }
    });
  };

  // Copy Quick Report (Hourly)
  const handleCopyHourlyReport = (slotOverride?: HourlySlot) => {
    const slotToUse = slotOverride ?? activeHourlySlot;
    const slotCounts = hourlySlots[slotToUse] || createEmptyHourlySlotCounts();
    const text = formatHourlyReport({ slot: slotToUse, ...slotCounts });
    triggerHaptic();
    navigator.clipboard?.writeText(text).catch(() => {});
    setCompletedSlotsToday((prev) => (prev.includes(slotToUse) ? prev : [...prev, slotToUse]));
    const reminderId = `${getTodayDateKey()}_hourly_${slotToUse}`;
    setHandledReminderIds((prev) => (prev.includes(reminderId) ? prev : [...prev, reminderId]));
    setActiveReminder((prev) =>
      prev && (prev.id === reminderId || prev.kind === 'hourly') ? null : prev
    );
    showToast(`Đã sao chép báo cáo khung ${slotToUse}h`);
  };

  // Copy Quick Report (Shift)
  const handleCopyShiftReport = () => {
    const text = formatShiftReport(shiftData);
    triggerHaptic();
    navigator.clipboard?.writeText(text).catch(() => {});
    const todayKey = getTodayDateKey();
    const shiftKey = `${todayKey}_${shiftData.shift}`;
    setCompletedShiftsToday((prev) => (prev.includes(shiftKey) ? prev : [...prev, shiftKey]));
    const reminderId = `${todayKey}_shift_${shiftData.shift}`;
    setHandledReminderIds((prev) => (prev.includes(reminderId) ? prev : [...prev, reminderId]));
    setActiveReminder((prev) =>
      prev && (prev.id === reminderId || prev.kind === 'shift') ? null : prev
    );
    showToast(
      `Đã sao chép nhập cũ ${shiftData.shift === 'morning' ? 'ca sáng' : 'ca chiều'}`
    );
  };

  const handleCopyFromActiveReminder = () => {
    if (!activeReminder) return;
    triggerHaptic();
    navigator.clipboard?.writeText(activeReminder.reportText).catch(() => {});

    if (activeReminder.kind === 'hourly' && activeReminder.slot) {
      const slot = activeReminder.slot;
      setCompletedSlotsToday((prev) => (prev.includes(slot) ? prev : [...prev, slot]));
    } else if (activeReminder.kind === 'shift' && activeReminder.shift) {
      const shiftKey = `${getTodayDateKey()}_${activeReminder.shift}`;
      setCompletedShiftsToday((prev) => (prev.includes(shiftKey) ? prev : [...prev, shiftKey]));
    }

    if (!activeReminder.id.startsWith('test_')) {
      setHandledReminderIds((prev) =>
        prev.includes(activeReminder.id) ? prev : [...prev, activeReminder.id]
      );
    }
    const title = activeReminder.title;
    setActiveReminder(null);
    showToast(`Đã sao chép • ${title}`);
  };

  const handleDismissReminder = () => {
    if (!activeReminder) return;
    if (!activeReminder.id.startsWith('test_')) {
      setHandledReminderIds((prev) =>
        prev.includes(activeReminder.id) ? prev : [...prev, activeReminder.id]
      );
    }
    setActiveReminder(null);
  };

  const handleConfirmTaskInProgress = (task: TaskItem) => {
    const ackKey = buildTaskAckKey(task);
    triggerHaptic();
    void stopVietnameseAlert();
    setInProgressTaskKeys((prev) => (prev.includes(ackKey) ? prev : [...prev, ackKey]));
    delete lastTaskAlertAtRef.current[ackKey];
    showToast(`Đã xác nhận đang làm: ${task.title}`);
  };

  const handleAcknowledgeUpcomingReminder = (reminder: ActiveTaskReminder) => {
    if (reminder.kind === 'task' && reminder.task) {
      handleConfirmTaskInProgress(reminder.task);
      return;
    }
    triggerHaptic();
    void stopVietnameseAlert();
    setInProgressTaskKeys((prev) =>
      prev.includes(reminder.ackKey) ? prev : [...prev, reminder.ackKey]
    );
    delete lastTaskAlertAtRef.current[reminder.ackKey];
    showToast(`Đã tắt nhắc: ${reminder.title}`);
  };

  const handleCompleteTaskFromReminder = (reminder: ActiveTaskReminder) => {
    triggerHaptic();
    void stopVietnameseAlert();
    setInProgressTaskKeys((prev) =>
      prev.includes(reminder.ackKey) ? prev : [...prev, reminder.ackKey]
    );
    delete lastTaskAlertAtRef.current[reminder.ackKey];
    if (reminder.task && !reminder.task.completed) {
      handleToggleTask(reminder.task.id);
    }
  };

  const handleTestReminder = (
    kind: 'hourly' | 'shift' | 'task' | 'study' | 'event' | 'work_shift'
  ) => {
    if (reminderConfig.soundEnabled) {
      if (kind === 'hourly' || kind === 'shift') {
        playNotificationChime();
      } else {
        playTaskReminderChime();
      }
    }
    if (hapticEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([120, 60, 120]);
      } catch {
        // ignore
      }
    }

    if (kind === 'task' || kind === 'study' || kind === 'event' || kind === 'work_shift') {
      let title = 'Có việc cần hoàn thành kìa!';
      let body = '';
      let spoken = '';
      let targetTab: AppTab = 'dashboard';

      if (kind === 'task') {
        const sampleTitle =
          tasks.find((t) => !t.completed)?.title || 'Kiểm tra máy & bàn giao cho khách';
        title = 'Có việc cần hoàn thành kìa!';
        spoken = `Có việc cần hoàn thành kìa! Còn 2 phút nữa tới hạn: ${sampleTitle}`;
        body = `Còn 2 phút: ${sampleTitle} — Mở ToolHub xác nhận "Đang làm" để tắt nhắc.`;
        targetTab = 'dashboard';
      } else if (kind === 'study') {
        const sample = studyEntries[0];
        const sampleTitle = sample?.subject || 'Đào tạo nghiệp vụ kỹ thuật (Online)';
        title = 'Sắp đến giờ học kìa!';
        spoken = `Sắp đến giờ học kìa! Còn 2 phút nữa tới buổi ${sampleTitle}`;
        body = `Còn 2 phút (${sample?.startTime || '09:00'}): ${sampleTitle}`;
        targetTab = 'study';
      } else if (kind === 'event') {
        const sample = personalEvents[0];
        const sampleTitle = sample?.title || 'Tiệc họp mặt gia đình';
        title = 'Sắp đến sự kiện kìa!';
        spoken = `Sắp đến sự kiện kìa! Còn 2 phút nữa tới ${sampleTitle}`;
        body = `Còn 2 phút (${sample?.startTime || '18:00'}): ${sampleTitle}`;
        targetTab = 'study';
      } else {
        const sample = schedules.find((s) => s.shiftType !== 'off');
        const sampleTitle = sample?.shiftName || 'Ca sáng';
        title = 'Sắp đến giờ làm việc kìa!';
        spoken = `Sắp đến giờ vào ca làm việc kìa! Còn 2 phút nữa tới ${sampleTitle}`;
        body = `Còn 2 phút (${sample?.timeRange || '08:00 - 15:00'}): ${sampleTitle}`;
        targetTab = 'dashboard';
      }

      if (reminderConfig.soundEnabled) {
        void speakVietnameseAlert(spoken);
      }
      showToast(`${title} ${body}`);
      void sendImmediateNotification({
        title,
        body,
        tag: `test_${kind}_${Date.now()}`,
        kind,
        spokenText: spoken,
        speakAloud: false,
        onClick: () => setActiveTab(targetTab)
      });
      return;
    }

    let nextReminder: ActiveReminder;
    if (kind === 'hourly') {
      const text = formatHourlyReport(hourlyData);
      nextReminder = {
        id: `test_hourly_${Date.now()}`,
        kind: 'hourly',
        title: `Bạn ơi báo cáo khung giờ ${hourlyData.slot}h đi!`,
        subtitle: `HTKT: ${hourlyData.htktCount} • Nhập cũ: ${hourlyData.tradeInSuccessCount}/${hourlyData.tradeInVisitCount}`,
        slot: hourlyData.slot,
        reportText: text
      };
    } else {
      const text = formatShiftReport(shiftData);
      nextReminder = {
        id: `test_shift_${Date.now()}`,
        kind: 'shift',
        title: `Bạn ơi báo cáo giao ca ${shiftData.shift === 'morning' ? 'ca sáng' : 'ca chiều'} đi!`,
        subtitle: `Ngày ${shiftData.dateStr || getTodayShortDate()} ${shiftData.storeCode} • Bấm sao chép gửi ngay`,
        shift: shiftData.shift,
        reportText: text
      };
    }

    if (reminderConfig.soundEnabled) {
      void speakVietnameseAlert(nextReminder.title);
    }

    setActiveReminder(nextReminder);

    if (reminderConfig.browserNotifyEnabled) {
      void sendImmediateNotification({
        title: nextReminder.title,
        body: `${nextReminder.subtitle}\nBấm để mở ToolHub và sao chép ngay.`,
        tag: nextReminder.id,
        kind: nextReminder.kind,
        spokenText: nextReminder.title,
        speakAloud: false,
        onClick: () => {
          setReportSubTab(nextReminder.kind);
          setActiveTab('reports');
        }
      });
    }
  };

  const handleRequestBrowserNotify = async () => {
    const res = await requestUnifiedNotificationPermission();
    if (res === 'granted') {
      setReminderConfig((prev) => ({ ...prev, browserNotifyEnabled: true }));
      showToast('Đã bật thông báo hệ thống cho ToolHub');
    } else if (res === 'unsupported') {
      showToast('Thiết bị/trình duyệt hiện tại không hỗ trợ thông báo hệ thống.');
    } else {
      showToast('Bạn chưa cấp quyền thông báo. Hãy bật trong cài đặt ứng dụng.');
    }
  };

  const handleSaveGithubRepo = (rawRepo: string) => {
    const cleaned = saveConfiguredGithubRepo(rawRepo);
    setGithubRepo(cleaned);
    showToast(
      cleaned
        ? `Đã lưu kho GitHub: ${cleaned}`
        : 'Đã xóa cấu hình kho GitHub'
    );
  };

  const handleManualCheckUpdate = async (overrideRepo?: string) => {
    setIsCheckingUpdate(true);
    try {
      const targetRepo = overrideRepo !== undefined ? overrideRepo : githubRepo;
      const info = await checkForAppUpdate(targetRepo);
      setAppUpdateInfo(info);
      if (info.hasUpdate) {
        setUpdateBannerDismissed(false);
        showToast(`Đã có phiên bản mới v${info.latestVersion}!`);
      } else {
        showToast(`Bạn đang dùng phiên bản mới nhất (v${APP_VERSION})`);
      }
    } finally {
      setIsCheckingUpdate(false);
    }
  };

  const handleApplyPwaUpdate = () => {
    if (updateSwFnRef.current) {
      void updateSwFnRef.current(true);
    } else {
      window.location.reload();
    }
  };

  const handleInstallApkUpdate = async (downloadUrl: string) => {
    if (isDownloadingApk) return;
    setIsDownloadingApk(true);
    setDownloadProgress(0);
    try {
      const outcome = await installNativeApkUpdate(downloadUrl, (pct) => {
        setDownloadProgress(pct);
      });
      if (outcome === 'needs_permission') {
        showToast(
          'Hãy bật "Cho phép từ nguồn này" cho ToolHub rồi bấm Cập nhật ngay một lần nữa.'
        );
      } else if (outcome === 'installing') {
        showToast('Đang mở trình cài đặt cập nhật ToolHub...');
      } else {
        window.location.href = downloadUrl;
      }
    } finally {
      setIsDownloadingApk(false);
      setDownloadProgress(0);
    }
  };

  // Share
  const handleShare = (tool: ToolItem) => {
    triggerHaptic();
    if (navigator.share) {
      navigator.share({ title: tool.name, url: tool.url }).catch(() => {});
    } else {
      handleCopyUrl(tool.url);
    }
  };

  // Sync Now (records a snapshot & updates timestamp)
  const handleSyncNow = () => {
    triggerHaptic();
    setLastSyncedAt('Vừa xong');
    recordBackupSnapshot(tools, 'auto');
    showToast('Đã đồng bộ dữ liệu lên Firebase');
  };

  // Export JSON
  const handleExportBackup = () => {
    triggerHaptic();
    const dataStr =
      'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(tools, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute('href', dataStr);
    downloadAnchor.setAttribute('download', `ToolHub_Backup_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    recordBackupSnapshot(tools, 'manual');
    showToast(`Đã xuất sao lưu JSON (${tools.length} liên kết)`);
  };

  // Restore snapshot or imported tools
  const applyRestoredTools = async (restoredList: ToolItem[], label: string) => {
    if (currentUser) {
      try {
        setIsSyncing(true);
        for (const item of restoredList) {
          const docId =
            item.id || `tool_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
          await setDoc(doc(db, 'tools', docId), {
            userId: currentUser.uid,
            name: item.name || 'Công cụ',
            url: item.url || '',
            label: item.label || 'Công cụ',
            category: item.category || 'custom',
            icon: item.icon || 'link',
            isPinned: !!item.isPinned,
            clickCount: Number(item.clickCount) || 0,
            createdAt: item.createdAt || new Date().toISOString(),
            updatedAt: new Date().toISOString()
          });
        }
        setLastSyncedAt('Vừa xong');
        showToast(`Đã khôi phục ${restoredList.length} liên kết (${label})`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'tools');
      } finally {
        setIsSyncing(false);
      }
    } else {
      setTools(restoredList);
      showToast(`Đã khôi phục ${restoredList.length} liên kết (${label})`);
    }
  };

  // Import JSON file
  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = JSON.parse(content);
        if (Array.isArray(parsed) && parsed.length > 0) {
          await applyRestoredTools(parsed, 'tệp JSON');
        } else {
          showToast('Tệp JSON không có liên kết hợp lệ.');
        }
      } catch {
        showToast('Không thể đọc tệp sao lưu JSON.');
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  };

  // Restore from local history entry
  const handleRestoreFromHistory = (record: BackupRecord) => {
    setConfirmDialog({
      title: 'Khôi phục bản sao lưu?',
      description: `Khôi phục ${record.count} liên kết từ bản lưu lúc ${record.timestamp}?`,
      confirmLabel: 'Khôi phục',
      onConfirm: async () => {
        setConfirmDialog(null);
        await applyRestoredTools(record.snapshot, record.timestamp);
      }
    });
  };

  // Context menu opener
  const handleOpenContextMenu = (e: React.MouseEvent, tool: ToolItem) => {
    setContextMenuState({
      tool,
      position: { x: e.clientX, y: e.clientY }
    });
  };

  // Derived lists
  const pinnedTools = useMemo(() => tools.filter((t) => t.isPinned), [tools]);
  const todayTasks = useMemo(
    () => tasks.filter((t) => isTaskScheduledForToday(t, currentDateKey)),
    [tasks, currentDateKey]
  );
  const pendingTasksCount = useMemo(
    () => todayTasks.filter((t) => !t.completed).length,
    [todayTasks]
  );
  const hasScheduleConflict = useMemo(
    () =>
      personalEvents.some(
        (ev) => findEventConflicts(ev, schedules, studyEntries).total > 0
      ),
    [personalEvents, schedules, studyEntries]
  );

  const filteredTools = useMemo(() => {
    const list = tools.filter((tool) => {
      if (selectedCategory !== 'all' && tool.category !== selectedCategory) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        return (
          tool.name?.toLowerCase().includes(q) ||
          tool.label?.toLowerCase().includes(q) ||
          tool.url?.toLowerCase().includes(q) ||
          (CATEGORY_NAMES[tool.category] || tool.category).toLowerCase().includes(q)
        );
      }
      return true;
    });

    if (sortBy === 'az') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    }
    if (sortBy === 'clicks') {
      return [...list].sort((a, b) => (b.clickCount || 0) - (a.clickCount || 0));
    }
    return [...list].sort((a, b) => {
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return timeB - timeA;
    });
  }, [tools, selectedCategory, searchQuery, sortBy]);

  const filteredFavorites = useMemo(() => {
    if (!favSearchQuery.trim()) return pinnedTools;
    const q = favSearchQuery.toLowerCase().trim();
    return pinnedTools.filter(
      (tool) =>
        tool.name?.toLowerCase().includes(q) ||
        tool.label?.toLowerCase().includes(q) ||
        tool.url?.toLowerCase().includes(q)
    );
  }, [pinnedTools, favSearchQuery]);

  // Dynamic category counts
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: tools.length };
    customCategories.forEach((cat) => {
      counts[cat] = 0;
    });
    tools.forEach((t) => {
      if (t.category) {
        counts[t.category] = (counts[t.category] || 0) + 1;
      }
    });
    return counts;
  }, [tools, customCategories]);

  const availableCategories = useMemo(() => {
    const keys = Object.keys(categoryCounts).filter((k) => k !== 'all');
    return ['all', ...keys];
  }, [categoryCounts]);

  const availableCategoryOptions = useMemo(
    () =>
      availableCategories.map((cat) => ({
        id: cat,
        name: CATEGORY_NAMES[cat] || cat
      })),
    [availableCategories]
  );

  const categoryNamesPreview = useMemo(() => {
    return availableCategories
      .filter((k) => k !== 'all')
      .map((k) => CATEGORY_NAMES[k] || k)
      .join(', ');
  }, [availableCategories]);

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (!customCategories.includes(trimmed)) {
      const updated = [...customCategories, trimmed];
      setCustomCategories(updated);
      localStorage.setItem('toolhub_custom_categories_v1', JSON.stringify(updated));
    }
    setSelectedCategory(trimmed);
    setNewCategoryName('');
    showToast(`Đã thêm nhóm "${trimmed}"`);
  };

  const handleRemoveCustomCategory = (catId: string) => {
    const label = CATEGORY_NAMES[catId] || catId;
    setConfirmDialog({
      title: 'Xóa nhóm phân loại?',
      description: `Bạn có chắc muốn xóa nhóm "${label}" khỏi danh sách phân loại?`,
      confirmLabel: 'Xóa nhóm',
      destructive: true,
      onConfirm: () => {
        setConfirmDialog(null);
        const updated = customCategories.filter((c) => c !== catId);
        setCustomCategories(updated);
        localStorage.setItem('toolhub_custom_categories_v1', JSON.stringify(updated));
        if (selectedCategory === catId) {
          setSelectedCategory('all');
        }
        showToast(`Đã xóa nhóm "${label}"`);
      }
    });
  };

  return (
    <div
      className={`relative min-h-screen w-full max-w-full overflow-x-clip text-light-on-background dark:text-dark-on-background flex flex-col md:flex-row transition-colors duration-150 ${
        hasCustomWallpaper ? 'has-custom-wallpaper bg-transparent' : 'soft-glass-canvas'
      }`}
    >
      {/* Full-Viewport Fixed Wallpaper Layer (Built-in Presets or Personal Photo) */}
      {hasCustomWallpaper && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none bg-light-background dark:bg-dark-background"
        >
          {backgroundConfig.mode === 'custom' && backgroundConfig.customImage ? (
            <div
              className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-[filter,transform] duration-200"
              style={{
                backgroundImage: `url("${backgroundConfig.customImage}")`,
                filter: backgroundConfig.blur > 0 ? `blur(${backgroundConfig.blur}px)` : undefined,
                transform: backgroundConfig.blur > 0 ? 'scale(1.06)' : undefined
              }}
            />
          ) : activeBgPreset?.kind === 'image' && activeBgPreset.imageUrl ? (
            <div
              className="absolute inset-0 bg-cover bg-center bg-no-repeat transition-[filter,transform] duration-200"
              style={{
                backgroundImage: `url("${activeBgPreset.imageUrl}"), ${activeBgPreset.fallbackGradient}`,
                filter: backgroundConfig.blur > 0 ? `blur(${backgroundConfig.blur}px)` : undefined,
                transform: backgroundConfig.blur > 0 ? 'scale(1.06)' : undefined
              }}
            />
          ) : activeBgPreset?.kind === 'gradient' ? (
            <div
              className="absolute inset-0 transition-[filter,transform] duration-200"
              style={{
                backgroundImage: isDark
                  ? activeBgPreset.darkGradient || activeBgPreset.fallbackGradient
                  : activeBgPreset.lightGradient || activeBgPreset.fallbackGradient,
                filter: backgroundConfig.blur > 0 ? `blur(${backgroundConfig.blur}px)` : undefined,
                transform: backgroundConfig.blur > 0 ? 'scale(1.04)' : undefined
              }}
            />
          ) : null}

          {/* Theme-aware frosted readability veil */}
          {backgroundConfig.overlayOpacity > 0 && (
            <div
              className="absolute inset-0 bg-light-background dark:bg-dark-background transition-opacity duration-150"
              style={{ opacity: backgroundConfig.overlayOpacity / 100 }}
            />
          )}
        </div>
      )}

      {/* Hidden File Input for JSON Import */}
      <input
        type="file"
        ref={fileInputRef}
        accept=".json"
        className="hidden"
        onChange={handleImportFile}
      />

      {/* Desktop Modern Collapsible Left Sidebar */}
      <SidebarNav
        collapsed={sidebarCollapsed}
        onToggleCollapse={handleToggleSidebar}
        onOpenAddModal={() => {
          triggerHaptic();
          setIsQuickAddOpen(true);
        }}
        onOpenGlobalSearch={() => setIsGlobalSearchOpen(true)}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        currentUser={currentUser}
        onLogin={handleLogin}
        isSyncing={isSyncing}
        currentTab={activeTab}
        onSelectTab={setActiveTab}
        toolsCount={tools.length}
        pinnedCount={pinnedTools.length}
        pendingTasksCount={pendingTasksCount}
        studyCount={studyEntries.length}
        eventsCount={personalEvents.length}
        hasScheduleConflict={hasScheduleConflict}
        hasActiveReminder={!!activeReminder}
      />

      {/* Right Workspace Column (Full Fluid Width) */}
      <div className="relative flex-1 min-w-0 max-w-full flex flex-col min-h-screen">
        {/* Offline Banner */}
        <OfflineIndicator />

        {/* Mobile-Only Sticky Header */}
        <HeaderBar
          currentUser={currentUser}
          isSyncing={isSyncing}
          onSelectTab={setActiveTab}
          onOpenGlobalSearch={() => setIsGlobalSearchOpen(true)}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
        />

        {/* Floating Zalo / Facebook-Style Heads-Up Push Notification */}
        <NotificationPopup
          reminder={activeReminder}
          onCopyNow={handleCopyFromActiveReminder}
          onEditNumbers={() => {
            if (!activeReminder) return;
            if (activeReminder.slot) {
              setActiveHourlySlot(activeReminder.slot);
            }
            if (activeReminder.shift) {
              setActiveShift(activeReminder.shift);
            }
            setReportSubTab(activeReminder.kind);
            setActiveTab('reports');
            setActiveReminder(null);
          }}
          onDismiss={handleDismissReminder}
        />

        {/* Persistent 2-Minute Advance Reminder Popup (Tasks, Study, Events, Work Shifts) */}
        <TaskReminderPopup
          reminders={activeTaskReminders}
          hasReportPopupAbove={!!activeReminder}
          onConfirmInProgress={handleAcknowledgeUpcomingReminder}
          onCompleteTask={handleCompleteTaskFromReminder}
          onOpenTasks={(rem) =>
            setActiveTab(rem.kind === 'study' || rem.kind === 'event' ? 'study' : 'dashboard')
          }
        />

        {/* In-App Update Notification Banner (GitHub Release APK & PWA Service Worker) */}
        {!updateBannerDismissed && (
          <AppUpdateBanner
            updateInfo={appUpdateInfo}
            pwaNeedRefresh={pwaNeedRefresh}
            isDownloadingApk={isDownloadingApk}
            downloadProgress={downloadProgress}
            onInstallApkUpdate={handleInstallApkUpdate}
            onApplyPwaUpdate={handleApplyPwaUpdate}
            onDismiss={() => {
              setUpdateBannerDismissed(true);
              setDismissedUpdateVersion(
                appUpdateInfo?.hasUpdate ? appUpdateInfo.latestVersion : 'pwa'
              );
            }}
          />
        )}

        {/* Main Content — Full Widescreen Canvas */}
        <main className="flex-1 w-full min-w-0 max-w-full px-4 sm:px-6 lg:px-8 xl:px-10 pt-4 md:pt-6 pb-[96px] md:pb-10 flex flex-col gap-5">
        {/* VIEW 1: TẤT CẢ (HOME) */}
        {activeTab === 'tools' && (
          <>
            {/* Search & Category Pills */}
            <section aria-label="Tìm kiếm và phân loại" className="flex flex-col gap-3">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <form
                  role="search"
                  onSubmit={(e) => e.preventDefault()}
                  className="hidden md:flex items-center w-full lg:w-[340px] xl:w-[380px] shrink-0 soft-glass-pill rounded-[14px] px-3.5 py-2 focus-within:border-light-primary/70 dark:focus-within:border-dark-primary/70 transition-all duration-150"
                >
                  <span
                    className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant mr-2 shrink-0"
                    aria-hidden="true"
                  >
                    search
                  </span>
                  <input
                    ref={searchInputRef}
                    type="search"
                    aria-label="Tìm công cụ hoặc tên miền"
                    placeholder="Tìm công cụ, tên miền..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-transparent border-0 p-0 text-[14px] leading-[20px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
                  />
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Xóa tìm kiếm"
                      className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface ml-1 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  ) : (
                    <kbd className="hidden md:inline-flex items-center rounded-[6px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-variant/70 dark:bg-dark-surface-variant/70 px-1.5 py-0.5 font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 ml-2">
                      Ctrl K
                    </kbd>
                  )}
                </form>

                {/* Category Pills: Horizontal scroll on mobile, clean wrap on desktop */}
                <div
                  className="-mx-4 px-4 sm:mx-0 sm:px-0 flex items-center md:flex-wrap gap-2 overflow-x-auto md:overflow-visible no-scrollbar flex-1"
                  role="tablist"
                  aria-label="Nhóm phân loại"
                >
                  {availableCategories.map((cat) => {
                    const label = CATEGORY_NAMES[cat] || cat;
                    const count = categoryCounts[cat] || 0;
                    const isSelected = selectedCategory === cat;

                    return (
                      <button
                        key={cat}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedCategory(cat)}
                        className={`inline-flex items-center px-3 py-1 rounded-full text-[13px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm'
                            : 'soft-glass-pill text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                        }`}
                      >
                        <span className="tabular-nums">
                          {label} ({count})
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => {
                      setNewCategoryName('');
                      setIsCategoryModalOpen(true);
                    }}
                    className="soft-glass-pill inline-flex items-center gap-1 px-3 py-1 rounded-full border-dashed text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:border-light-primary/60 dark:hover:border-dark-primary/60 text-[13px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                      add
                    </span>
                    <span>Nhóm</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Pinned Quick Access */}
            {!searchQuery && selectedCategory === 'all' && pinnedTools.length > 0 && (
              <PinnedQuickBar
                pinnedTools={pinnedTools}
                onOpenTool={handleOpenTool}
                onCopyUrl={handleCopyUrl}
                onContextMenu={handleOpenContextMenu}
                openInNewTab={openInNewTab}
              />
            )}

            {/* All Links List / Grid */}
            <section aria-labelledby="all-links-heading" className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <h2
                    id="all-links-heading"
                    className="text-[13px] font-semibold leading-[18px] tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
                  >
                    {selectedCategory === 'all'
                      ? 'Tất cả liên kết'
                      : CATEGORY_NAMES[selectedCategory] || selectedCategory}
                  </h2>
                  <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {filteredTools.length} mục
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="hidden md:inline text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Chuột phải để tùy chọn
                  </span>
                  <span className="md:hidden text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Vuốt trái để sửa, xóa
                  </span>
                  {tools.length > 1 && (
                    <select
                      aria-label="Sắp xếp liên kết"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'recent' | 'clicks' | 'az')}
                      className="hidden sm:block soft-glass-pill rounded-[10px] py-1 pl-2.5 pr-6 text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none cursor-pointer"
                    >
                      <option value="recent">Mới nhất</option>
                      <option value="clicks">Dùng nhiều</option>
                      <option value="az">Tên A–Z</option>
                    </select>
                  )}
                </div>
              </div>

              {filteredTools.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2.5 md:gap-3">
                  {filteredTools.map((tool) => (
                    <ToolCardItem
                      key={tool.id}
                      tool={tool}
                      onOpenTool={handleOpenTool}
                      onTogglePin={handleTogglePin}
                      onEdit={(t) => {
                        setEditingTool(t);
                        setIsAddModalOpen(true);
                      }}
                      onDelete={requestDeleteTool}
                      onContextMenu={handleOpenContextMenu}
                      isSwipedOpen={swipedToolId === tool.id}
                      onSwipeOpenChange={setSwipedToolId}
                      openInNewTab={openInNewTab}
                      onHaptic={triggerHaptic}
                    />
                  ))}
                </div>
              ) : (
                <div className="soft-glass-card rounded-[18px] py-10 px-6 text-center flex flex-col items-center justify-center gap-2.5">
                  <span className="inline-flex items-center justify-center w-11 h-11 rounded-[12px] bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container">
                    <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                      {searchQuery ? 'search_off' : 'add_link'}
                    </span>
                  </span>
                  <div className="max-w-xs">
                    <h3 className="text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                      {searchQuery ? 'Không tìm thấy liên kết' : 'Chưa có liên kết nào'}
                    </h3>
                    <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed">
                      {searchQuery
                        ? 'Thử tìm với từ khóa khác hoặc tạo liên kết mới.'
                        : 'Thêm đường dẫn tra cứu bảo hành, bảng giá thu cũ hoặc tài liệu nội bộ để mở chỉ với một chạm.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingTool(null);
                      setIsAddModalOpen(true);
                    }}
                    className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-medium hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      add
                    </span>
                    <span>Thêm liên kết mới</span>
                  </button>
                </div>
              )}
            </section>
          </>
        )}

        {/* VIEW 1.5: TỔNG QUAN (DASHBOARD — VIỆC CẦN LÀM & LỊCH LÀM VIỆC) */}
        {activeTab === 'dashboard' && (
          <DashboardView
            tasks={tasks}
            currentDateKey={currentDateKey}
            schedules={schedules}
            studyEntries={studyEntries}
            personalEvents={personalEvents}
            hourlyData={hourlyData}
            hourlySlots={hourlySlots}
            onChangeHourly={handleChangeHourly}
            onCopyHourly={handleCopyHourlyReport}
            completedSlotsToday={completedSlotsToday}
            completedShiftsToday={completedShiftsToday}
            onAddTask={handleAddTask}
            onToggleTask={handleToggleTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onBulkDeleteTasks={handleBulkDeleteTasks}
            onClearCompletedTasks={handleClearCompletedTasks}
            onSavePastedSchedule={handleSavePastedSchedule}
            onSaveSingleSchedule={handleSaveSingleSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onBulkDeleteSchedules={handleBulkDeleteSchedules}
            onSavePersonalEvent={handleSavePersonalEvent}
            onSavePastedPersonalEvents={handleSavePastedPersonalEvents}
            onDeletePersonalEvent={handleDeletePersonalEvent}
            onBulkDeletePersonalEvents={handleBulkDeletePersonalEvents}
            onOpenReports={() => {
              setReportSubTab('hourly');
              setActiveTab('reports');
            }}
            onOpenStudy={() => setActiveTab('study')}
            warrantyOrders={warrantyOrders}
            onOpenWarranty={() => {
              setReportSubTab('warranty');
              setActiveTab('reports');
            }}
            inProgressTaskKeys={inProgressTaskKeys}
            dueTaskIds={activeTaskReminders
              .filter((r) => r.kind === 'task' && Boolean(r.task))
              .map((r) => r.task!.id)}
            onConfirmTaskInProgress={handleConfirmTaskInProgress}
            userDisplayName={currentUser?.displayName}
            preferredName={preferredName}
            onSavePreferredName={async (nextRaw: string) => {
              const cleaned = (nextRaw || '').trim().slice(0, 40);
              setPreferredName(cleaned);
              try {
                if (cleaned) {
                  localStorage.setItem('toolhub_preferred_name_v1', cleaned);
                } else {
                  localStorage.removeItem('toolhub_preferred_name_v1');
                }
              } catch {
                // ignore
              }
              showToast(
                cleaned
                  ? `Đã đổi tên xưng hô thành "${cleaned}"`
                  : 'Đã đặt lại tên xưng hô mặc định'
              );
              if (currentUser) {
                try {
                  await setDoc(doc(db, 'userPreferences', currentUser.uid), {
                    userId: currentUser.uid,
                    preferredName: cleaned,
                    updatedAt: new Date().toISOString()
                  });
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.WRITE,
                    `userPreferences/${currentUser.uid}`
                  );
                }
              }
            }}
            weather={weatherData}
            weatherLoading={weatherLoading}
            weatherLocation={weatherLocation}
            onSelectWeatherLocation={(loc) => {
              setWeatherLocation(loc);
              saveWeatherLocation(loc);
              void loadWeather(loc, true);
              showToast(`Đã chuyển thời tiết sang ${loc.name}`);
            }}
            onDetectGpsLocation={async () => {
              try {
                const gpsLoc = await detectCurrentGpsLocation();
                setWeatherLocation(gpsLoc);
                saveWeatherLocation(gpsLoc);
                await loadWeather(gpsLoc, true);
                showToast(`Đã cập nhật vị trí: ${gpsLoc.name}`);
              } catch (err: any) {
                showToast(
                  err?.code === 1
                    ? 'Vui lòng cấp quyền vị trí để tự động định vị'
                    : 'Không thể lấy vị trí GPS lúc này'
                );
              }
            }}
            onRefreshWeather={() => {
              void loadWeather(weatherLocation, true);
            }}
            quickNotes={quickNotes}
            onAddQuickNote={handleAddQuickNote}
            onUpdateQuickNote={handleUpdateQuickNote}
            onTogglePinQuickNote={handleTogglePinQuickNote}
            onDeleteQuickNote={handleDeleteQuickNote}
            onCopyText={handleCopyText}
            onHaptic={triggerHaptic}
          />
        )}

        {/* VIEW 1.8: LỊCH HỌC & SỰ KIỆN CÁ NHÂN */}
        {activeTab === 'study' && (
          <StudyScheduleView
            studyEntries={studyEntries}
            workSchedules={schedules}
            personalEvents={personalEvents}
            onSaveSingleStudy={handleSaveSingleStudy}
            onSavePastedStudy={handleSavePastedStudy}
            onDeleteStudy={handleDeleteStudy}
            onBulkDeleteStudy={handleBulkDeleteStudy}
            onSavePersonalEvent={handleSavePersonalEvent}
            onSavePastedPersonalEvents={handleSavePastedPersonalEvents}
            onDeletePersonalEvent={handleDeletePersonalEvent}
            onBulkDeletePersonalEvents={handleBulkDeletePersonalEvents}
            onSaveSingleSchedule={handleSaveSingleSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onCopyText={handleCopyText}
            onHaptic={triggerHaptic}
          />
        )}

        {/* VIEW 2: YÊU THÍCH (FAVORITES / PINNED) */}
        {activeTab === 'pinned' && (
          <div className="w-full flex flex-col gap-5">
            <form
              role="search"
              onSubmit={(e) => e.preventDefault()}
              className="hidden md:flex items-center w-full lg:max-w-[440px] soft-glass-pill rounded-[14px] px-3.5 py-2 focus-within:border-light-primary/70 dark:focus-within:border-dark-primary/70 transition-all duration-150"
            >
              <span
                className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant mr-2 shrink-0"
                aria-hidden="true"
              >
                search
              </span>
              <input
                ref={searchInputRef}
                type="search"
                aria-label="Tìm trong mục yêu thích"
                placeholder="Tìm trong yêu thích..."
                value={favSearchQuery}
                onChange={(e) => setFavSearchQuery(e.target.value)}
                className="w-full bg-transparent border-0 p-0 text-[14px] leading-[20px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
              />
              {favSearchQuery && (
                <button
                  type="button"
                  onClick={() => setFavSearchQuery('')}
                  aria-label="Xóa tìm kiếm"
                  className="text-light-on-surface-variant dark:text-dark-on-surface-variant ml-1 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              )}
            </form>

            <section aria-labelledby="favorites-heading" className="flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span
                    className="material-symbols-outlined fill text-[16px] text-light-primary dark:text-dark-primary"
                    aria-hidden="true"
                  >
                    favorite
                  </span>
                  <h1
                    id="favorites-heading"
                    className="text-[13px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface"
                  >
                    Liên kết yêu thích
                  </h1>
                </div>
                <span className="text-[11px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  {filteredFavorites.length} mục
                </span>
              </div>

              {filteredFavorites.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 md:gap-3">
                  {filteredFavorites.map((tool) => (
                    <ToolCardItem
                      key={tool.id}
                      tool={tool}
                      variant="favorite"
                      onOpenTool={handleOpenTool}
                      onTogglePin={handleTogglePin}
                      onEdit={(t) => {
                        setEditingTool(t);
                        setIsAddModalOpen(true);
                      }}
                      onDelete={requestDeleteTool}
                      onContextMenu={handleOpenContextMenu}
                      isSwipedOpen={swipedToolId === tool.id}
                      onSwipeOpenChange={setSwipedToolId}
                      openInNewTab={openInNewTab}
                      onHaptic={triggerHaptic}
                    />
                  ))}
                </div>
              ) : (
                <div className="soft-glass-card flex flex-col items-center justify-center text-center py-10 px-6 rounded-[18px] gap-2">
                  <span
                    className="material-symbols-outlined text-[32px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    aria-hidden="true"
                  >
                    favorite_border
                  </span>
                  <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    {favSearchQuery ? 'Không tìm thấy liên kết yêu thích' : 'Chưa có liên kết yêu thích'}
                  </p>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs">
                    Vuốt trái trên điện thoại hoặc chuột phải trên máy tính để ghim công cụ vào mục yêu thích.
                  </p>
                </div>
              )}
            </section>
          </div>
        )}

        {/* VIEW 3: MẪU BÁO CÁO NHANH */}
        {activeTab === 'reports' && (
          <ReportsView
            hourlyData={hourlyData}
            hourlySlots={hourlySlots}
            onChangeHourly={handleChangeHourly}
            shiftData={shiftData}
            onChangeShift={handleChangeShift}
            onSyncShiftFromHourly={() => {
              handleSyncShiftFromHourly();
              showToast(
                `Đã cập nhật ${
                  activeShift === 'morning' ? 'ca sáng (10h–14h)' : 'ca chiều (16h–22h)'
                } từ khung giờ`
              );
            }}
            reminderConfig={reminderConfig}
            onChangeReminderConfig={setReminderConfig}
            completedSlotsToday={completedSlotsToday}
            completedShiftsToday={completedShiftsToday}
            todayReportScope={todayReportScope}
            onCopyHourly={handleCopyHourlyReport}
            onCopyShift={handleCopyShiftReport}
            onResetHourly={() => {
              if (!hasHourlySlotActivity(hourlyData)) {
                showToast(`Số liệu khung ${activeHourlySlot}h đã ở mức 0`);
                return;
              }
              const targetSlot = activeHourlySlot;
              const targetShift = getShiftForHourlySlot(targetSlot);
              setConfirmDialog({
                title: `Đặt lại số liệu khung ${targetSlot}h?`,
                description: `Số đếm của khung ${targetSlot}h sẽ về 0 và tự động trừ khỏi tổng ${
                  targetShift === 'morning' ? 'ca sáng' : 'ca chiều'
                }.`,
                confirmLabel: 'Đặt lại về 0',
                destructive: true,
                onConfirm: () => {
                  setConfirmDialog(null);
                  const updatedSlots: HourlySlotsMap = {
                    ...hourlySlots,
                    [targetSlot]: createEmptyHourlySlotCounts()
                  };
                  const agg = aggregateShiftFromHourlySlots(updatedSlots, targetShift);
                  setHourlySlots(updatedSlots);
                  setShiftReports((prevShifts) => ({
                    ...prevShifts,
                    [targetShift]: applyHourlyAggregateToShiftCounters(
                      prevShifts[targetShift],
                      agg
                    )
                  }));
                  showToast(`Đã đặt lại số liệu khung ${targetSlot}h về 0`);
                }
              });
            }}
            onResetShift={() => {
              if (!hasShiftCountersActivity(shiftData)) {
                showToast('Số liệu báo cáo ca đã ở mức 0');
                return;
              }
              const targetShift = activeShift;
              setConfirmDialog({
                title: 'Đặt lại số liệu báo cáo ca?',
                description: `Toàn bộ số đếm nhập cũ ${
                  targetShift === 'morning' ? 'ca sáng' : 'ca chiều'
                } sẽ được đặt về 0.`,
                confirmLabel: 'Đặt lại về 0',
                destructive: true,
                onConfirm: () => {
                  setConfirmDialog(null);
                  setShiftReports((prev) => ({
                    ...prev,
                    [targetShift]: createEmptyShiftCounters()
                  }));
                  showToast(
                    `Đã đặt lại số liệu ${targetShift === 'morning' ? 'ca sáng' : 'ca chiều'} về 0`
                  );
                }
              });
            }}
            onResetAllToday={() => {
              setConfirmDialog({
                title: 'Đặt lại toàn bộ báo cáo hôm nay?',
                description:
                  'Tất cả 7 khung giờ, số liệu ca sáng/chiều và dấu tích đã gửi hôm nay sẽ được đặt về 0.',
                confirmLabel: 'Đặt lại tất cả',
                destructive: true,
                onConfirm: () => {
                  setConfirmDialog(null);
                  const freshHourly = createDefaultHourlySlots();
                  const freshShifts = createDefaultShiftReportsByShift();
                  const freshDateStr = getTodayShortDate();
                  notifiedIdsRef.current.clear();
                  setHourlySlots(freshHourly);
                  setShiftReports(freshShifts);
                  setShiftMeta((prev) => ({ ...prev, dateStr: freshDateStr }));
                  setCompletedSlotsToday([]);
                  setCompletedShiftsToday([]);
                  setHandledReminderIds([]);
                  setActiveReminder(null);
                  // Ensure Firestore receives the reset even if local sig was empty
                  if (currentUser && !lastSyncedReportSigRef.current) {
                    lastSyncedReportSigRef.current = '__force_reset__';
                  }
                  showToast('Đã đặt lại toàn bộ báo cáo hôm nay về 0');
                }
              });
            }}
            onTestReminder={handleTestReminder}
            onRequestBrowserNotify={handleRequestBrowserNotify}
            initialSubTab={reportSubTab}
            warrantyOrders={warrantyOrders}
            onSaveWarrantyOrder={handleSaveWarrantyOrder}
            onImportWarrantyOrders={handleImportWarrantyOrders}
            onChangeWarrantyStatus={handleUpdateWarrantyStatus}
            onToggleWarrantyContacted={handleToggleWarrantyContacted}
            onDeleteWarrantyOrder={handleDeleteWarrantyOrder}
            onClearReturnedWarranties={handleClearReturnedWarranties}
            onCopyText={handleCopyText}
            onHaptic={triggerHaptic}
          />
        )}

        {/* VIEW 4: SAO LƯU (BACKUP & SYNC) */}
        {activeTab === 'backup' && (
          <BackupView
            currentUser={currentUser}
            isSyncing={isSyncing}
            lastSyncedAt={lastSyncedAt}
            toolsCount={tools.length}
            categoriesCount={Math.max(0, availableCategories.length - 1)}
            pinnedCount={pinnedTools.length}
            onSyncNow={handleSyncNow}
            onLogin={handleLogin}
            onExportBackup={handleExportBackup}
            onTriggerImport={() => fileInputRef.current?.click()}
            backupHistory={backupHistory}
            onRestoreBackup={handleRestoreFromHistory}
          />
        )}

        {/* VIEW 5: CÀI ĐẶT (SETTINGS) */}
        {activeTab === 'settings' && (
          <SettingsView
            currentUser={currentUser}
            preferredName={preferredName}
            onSavePreferredName={async (nextRaw: string) => {
              const cleaned = (nextRaw || '').trim().slice(0, 40);
              setPreferredName(cleaned);
              try {
                if (cleaned) {
                  localStorage.setItem('toolhub_preferred_name_v1', cleaned);
                } else {
                  localStorage.removeItem('toolhub_preferred_name_v1');
                }
              } catch {
                // ignore
              }
              showToast(
                cleaned
                  ? `Đã đổi tên xưng hô thành "${cleaned}"`
                  : 'Đã đặt lại tên xưng hô mặc định'
              );
              if (currentUser) {
                try {
                  await setDoc(doc(db, 'userPreferences', currentUser.uid), {
                    userId: currentUser.uid,
                    preferredName: cleaned,
                    updatedAt: new Date().toISOString()
                  });
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.WRITE,
                    `userPreferences/${currentUser.uid}`
                  );
                }
              }
            }}
            onLogin={handleLogin}
            onLogout={handleLogout}
            isDark={isDark}
            onToggleTheme={() => setIsDark((prev) => !prev)}
            glassStyle={glassStyle}
            onChangeGlassStyle={(nextStyle) => {
              if (nextStyle === glassStyle) return;
              triggerHaptic();
              setGlassStyle(nextStyle);
              showToast(
                nextStyle === 'liquid'
                  ? 'Đã bật chế độ Kính lỏng kiểu Apple'
                  : 'Đã chuyển về Kính mờ chuẩn'
              );
            }}
            isFullscreen={isFullscreen}
            onToggleFullscreen={handleToggleFullscreen}
            backgroundConfig={backgroundConfig}
            onChangeBackground={handleChangeBackground}
            onShowToast={showToast}
            openInNewTab={openInNewTab}
            onToggleOpenInNewTab={() => {
              setOpenInNewTab((prev) => {
                const next = !prev;
                localStorage.setItem('toolhub_open_new_tab_v1', String(next));
                showToast(next ? 'Đã bật mở liên kết trong tab mới' : 'Đã tắt mở trong tab mới');
                return next;
              });
            }}
            hapticEnabled={hapticEnabled}
            onToggleHaptic={() => {
              setHapticEnabled((prev) => {
                const next = !prev;
                localStorage.setItem('toolhub_haptic_v1', String(next));
                showToast(next ? 'Đã bật rung phản hồi' : 'Đã tắt rung phản hồi');
                return next;
              });
            }}
            welcomeVoiceEnabled={welcomeVoiceEnabled}
            onToggleWelcomeVoice={() => {
              setWelcomeVoiceEnabled((prev) => {
                const next = !prev;
                try {
                  localStorage.setItem('toolhub_welcome_voice_v1', String(next));
                } catch {
                  // ignore
                }
                if (!next) {
                  void stopVietnameseAlert();
                }
                showToast(
                  next
                    ? 'Đã bật tự động đọc lời chào khi mở app'
                    : 'Đã tắt tự động đọc lời chào khi mở app'
                );
                return next;
              });
            }}
            categoryNamesPreview={categoryNamesPreview || 'Bảo hành, Giá thu cũ, Nghiệp vụ'}
            onOpenCategoryManager={() => {
              setNewCategoryName('');
              setIsCategoryModalOpen(true);
            }}
            onOpenBackup={() => setActiveTab('backup')}
            onOpenFavorites={() => setActiveTab('pinned')}
            onOpenStudy={() => setActiveTab('study')}
            pinnedCount={pinnedTools.length}
            studyCount={studyEntries.length}
            eventsCount={personalEvents.length}
            toolsCount={tools.length}
            onRequestClearAll={requestClearAllTools}
            githubRepo={githubRepo}
            onSaveGithubRepo={handleSaveGithubRepo}
            appUpdateInfo={appUpdateInfo}
            isCheckingUpdate={isCheckingUpdate}
            isDownloadingApk={isDownloadingApk}
            downloadProgress={downloadProgress}
            pwaNeedRefresh={pwaNeedRefresh}
            onCheckUpdate={handleManualCheckUpdate}
            onInstallApkUpdate={handleInstallApkUpdate}
            onApplyPwaUpdate={handleApplyPwaUpdate}
            browserNotifyEnabled={reminderConfig.browserNotifyEnabled}
            onRequestNotificationPermission={handleRequestBrowserNotify}
            onTestNotification={handleTestReminder}
          />
        )}
      </main>
      </div>

      {/* Mobile-Only Fixed Bottom Navigation Bar */}
      <BottomNavBar
        currentTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAddModal={() => {
          triggerHaptic();
          setIsQuickAddOpen(true);
        }}
        pendingTasksCount={pendingTasksCount}
        hasActiveReminder={!!activeReminder}
      />

      {/* PC Right-Click Context Menu */}
      <ContextMenu
        tool={contextMenuState?.tool ?? null}
        position={contextMenuState?.position ?? null}
        onClose={() => setContextMenuState(null)}
        onOpen={handleOpenTool}
        onCopyUrl={handleCopyUrl}
        onShare={handleShare}
        onTogglePin={handleTogglePin}
        onEdit={(t) => {
          setEditingTool(t);
          setIsAddModalOpen(true);
        }}
        onDelete={requestDeleteTool}
        openInNewTab={openInNewTab}
      />

      {/* Add / Edit Link Modal */}
      <AddToolModal
        isOpen={isAddModalOpen}
        onClose={() => {
          setIsAddModalOpen(false);
          setEditingTool(null);
        }}
        onSave={handleSaveTool}
        onDelete={requestDeleteTool}
        editingTool={editingTool}
        availableCategories={availableCategoryOptions}
        defaultCategory={selectedCategory}
        isSignedIn={!!currentUser}
      />

      {/* App-Wide Global Search Modal */}
      <GlobalSearchModal
        isOpen={isGlobalSearchOpen}
        onClose={() => setIsGlobalSearchOpen(false)}
        tools={tools}
        tasks={tasks}
        schedules={schedules}
        studyEntries={studyEntries}
        personalEvents={personalEvents}
        warrantyOrders={warrantyOrders}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        onOpenTool={handleOpenTool}
        onToggleTask={handleToggleTask}
        onNavigateTab={(tab, subTab) => {
          if (subTab) setReportSubTab(subTab);
          setActiveTab(tab);
        }}
        onOpenAddTool={() => {
          setEditingTool(null);
          setIsAddModalOpen(true);
        }}
        onCopyText={handleCopyText}
        openInNewTab={openInNewTab}
        onHaptic={triggerHaptic}
      />

      {/* Universal Quick-Add Launcher Modal */}
      <QuickAddModal
        isOpen={isQuickAddOpen}
        onClose={() => setIsQuickAddOpen(false)}
        workSchedules={schedules}
        studyEntries={studyEntries}
        personalEvents={personalEvents}
        onOpenAddTool={() => {
          setEditingTool(null);
          setIsAddModalOpen(true);
        }}
        onAddTask={handleAddTask}
        onSaveSingleSchedule={handleSaveSingleSchedule}
        onSavePastedSchedule={handleSavePastedSchedule}
        onSaveSingleStudy={handleSaveSingleStudy}
        onSavePastedStudy={handleSavePastedStudy}
        onSavePersonalEvent={handleSavePersonalEvent}
        onSavePastedPersonalEvents={handleSavePastedPersonalEvents}
        onNavigateTab={(tab) => setActiveTab(tab)}
        onHaptic={triggerHaptic}
      />

      {/* Category Manager Modal */}
      <BottomSheetModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        ariaLabelledBy="cat-modal-title"
        panelClassName="sm:max-w-md md:max-w-[520px] max-h-[90vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-4"
      >
            <div className="flex items-center justify-between pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-light-primary dark:text-dark-primary text-[20px]">
                  create_new_folder
                </span>
                <h3
                  id="cat-modal-title"
                  className="font-semibold text-[14px] text-light-on-surface dark:text-dark-on-surface"
                >
                  Quản lý nhóm phân loại
                </h3>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setIsCategoryModalOpen(false)}
                className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            </div>

            <form onSubmit={handleAddCategory} className="flex items-center gap-2">
              <input
                type="text"
                autoFocus
                placeholder="Nhập tên nhóm mới..."
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                className="flex-1 bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newCategoryName.trim()}
                className="px-3.5 py-2 rounded-[12px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-medium disabled:opacity-45 cursor-pointer shrink-0"
              >
                Thêm
              </button>
            </form>

            <div className="flex flex-col divide-y divide-light-outline-variant dark:divide-dark-outline-variant max-h-56 overflow-y-auto border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px]">
              {availableCategories
                .filter((k) => k !== 'all')
                .map((cat) => {
                  const count = categoryCounts[cat] || 0;
                  const canDelete = count === 0 && customCategories.includes(cat);
                  return (
                    <div
                      key={cat}
                      className="px-3 py-2.5 flex items-center justify-between gap-2 text-[13px]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                          {CATEGORY_NAMES[cat] || cat}
                        </span>
                        <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          ({count})
                        </span>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomCategory(cat)}
                          aria-label={`Xóa nhóm ${CATEGORY_NAMES[cat] || cat}`}
                          className="text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red transition-colors cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[17px]">delete</span>
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
      </BottomSheetModal>

      {/* Custom Confirmation Dialog (replaces native confirm()) */}
      {confirmDialog && (
        <BottomSheetModal
          isOpen
          onClose={() => setConfirmDialog(null)}
          role="alertdialog"
          zIndexClass="z-[60]"
          ariaLabelledBy="confirm-dialog-title"
          panelClassName="sm:max-w-md md:max-w-[480px] max-h-[85vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-3.5"
        >
            <h3
              id="confirm-dialog-title"
              className="text-[15px] font-semibold text-light-on-surface dark:text-dark-on-surface"
            >
              {confirmDialog.title}
            </h3>
            <p className="text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant leading-relaxed">
              {confirmDialog.description}
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="px-4 py-2 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:opacity-90 cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => confirmDialog.onConfirm()}
                className={`px-4 py-2 rounded-[10px] text-[13px] font-medium text-white hover:opacity-95 cursor-pointer ${
                  confirmDialog.destructive
                    ? 'bg-delete-red'
                    : 'bg-light-primary dark:bg-dark-primary dark:text-dark-on-primary'
                }`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
        </BottomSheetModal>
      )}

      {/* Floating Mini AI Assistant */}
      <MiniAssistantWidget
        userDisplayName={currentUser?.displayName}
        preferredName={preferredName}
        onSavePreferredName={async (nextRaw: string) => {
          const cleaned = (nextRaw || '').trim().slice(0, 40);
          setPreferredName(cleaned);
          try {
            if (cleaned) {
              localStorage.setItem('toolhub_preferred_name_v1', cleaned);
            } else {
              localStorage.removeItem('toolhub_preferred_name_v1');
            }
          } catch {
            // ignore
          }
          showToast(
            cleaned
              ? `Đã đổi tên xưng hô thành "${cleaned}"`
              : 'Đã đặt lại tên xưng hô mặc định'
          );
          if (currentUser) {
            try {
              await setDoc(doc(db, 'userPreferences', currentUser.uid), {
                userId: currentUser.uid,
                preferredName: cleaned,
                updatedAt: new Date().toISOString()
              });
            } catch (err) {
              handleFirestoreError(
                err,
                OperationType.WRITE,
                `userPreferences/${currentUser.uid}`
              );
            }
          }
        }}
        weather={weatherData}
        tasks={tasks}
        schedules={schedules}
        studyEntries={studyEntries}
        personalEvents={personalEvents}
        quickNotes={quickNotes}
        todayReportSummary={(() => {
          const totals = HOURLY_SLOTS.reduce(
            (acc, slot) => {
              const s = hourlySlots[slot];
              if (!s) return acc;
              acc.htkt += s.htktCount || 0;
              acc.consult += s.consultExtraCount || 0;
              acc.tradeVisit += s.tradeInVisitCount || 0;
              acc.tradeOk += s.tradeInSuccessCount || 0;
              return acc;
            },
            { htkt: 0, consult: 0, tradeVisit: 0, tradeOk: 0 }
          );
          return `HTKT: ${totals.htkt}, Tư vấn thêm: ${totals.consult}, Thu cũ vào: ${totals.tradeVisit}, Thu cũ thành công: ${totals.tradeOk}, Đã báo ${completedSlotsToday.length} khung giờ & ${completedShiftsToday.length} ca.`;
        })()}
        onAddTask={handleAddTask}
        onUpdateTask={handleUpdateTask}
        onDeleteTaskDirect={handleDirectDeleteTask}
        onToggleTask={handleToggleTask}
        onSaveSingleSchedule={handleSaveSingleSchedule}
        onDeleteScheduleDirect={handleDirectDeleteSchedule}
        onSavePersonalEvent={handleSavePersonalEvent}
        onDeletePersonalEventDirect={handleDirectDeletePersonalEvent}
        onSaveSingleStudy={handleSaveSingleStudy}
        onDeleteStudyDirect={handleDirectDeleteStudy}
        onAddQuickNote={handleAddQuickNote}
        onUpdateQuickNote={handleUpdateQuickNote}
        onDeleteQuickNoteDirect={handleDirectDeleteQuickNote}
        onSelectWeatherLocation={(loc) => {
          setWeatherLocation(loc);
          saveWeatherLocation(loc);
          void loadWeather(loc, true);
          showToast(`Đã chuyển thời tiết sang ${loc.name}`);
        }}
        onCopyText={handleCopyText}
        onHaptic={triggerHaptic}
      />

      {/* Minimalist Soft-Glass Pill Toast Feedback */}
      <div
        role="status"
        aria-live="polite"
        className={`soft-glass-dock fixed bottom-[88px] md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-light-on-surface dark:text-dark-on-surface text-[13px] font-semibold pointer-events-none whitespace-nowrap transition-opacity duration-150 ${
          toastMessage ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {toastMessage}
      </div>
    </div>
  );
}
