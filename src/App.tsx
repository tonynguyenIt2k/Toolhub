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
  logoutUser,
  handleFirestoreError,
  OperationType
} from './firebase';
import { ToolItem, TaskItem, TaskPriority, ScheduleEntry, StudyEntry } from './types';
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
import { ReportsView } from './components/ReportsView';
import { DashboardView } from './components/DashboardView';
import { StudyScheduleView } from './components/StudyScheduleView';
import { NotificationPopup } from './components/NotificationPopup';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ParsedScheduleItem } from './utils/scheduleParser';
import { ParsedStudyItem, STUDY_WEEKDAYS } from './utils/studyParser';
import {
  playNotificationChime,
  sendNativeOSNotification,
  updateAppBadge
} from './utils/notificationSound';
import {
  HOURLY_SLOTS,
  HourlySlot,
  HourlyReportData,
  ShiftReportData,
  ReportReminderConfig,
  ActiveReminder,
  DEFAULT_REMINDER_CONFIG,
  createDefaultHourlyData,
  createDefaultShiftData,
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

  // Navigation & Filters
  const [activeTab, setActiveTab] = useState<AppTab>('tools');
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

  // Quick Report Templates & Scheduled Reminders State (auto-resets daily while preserving storeCode)
  const [hourlyData, setHourlyData] = useState<HourlyReportData>(() => {
    try {
      const saved = localStorage.getItem('toolhub_hourly_report_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.dateKey === getTodayDateKey() && parsed?.data) {
          return parsed.data;
        }
      }
    } catch {
      // ignore
    }
    return createDefaultHourlyData();
  });

  const [shiftData, setShiftData] = useState<ShiftReportData>(() => {
    const savedStore = localStorage.getItem('toolhub_store_code_v1') || '679VX';
    try {
      const saved = localStorage.getItem('toolhub_shift_report_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.dateKey === getTodayDateKey() && parsed?.data) {
          return parsed.data;
        }
      }
    } catch {
      // ignore
    }
    return createDefaultShiftData(savedStore);
  });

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

  const [activeReminder, setActiveReminder] = useState<ActiveReminder | null>(null);
  const [reportSubTab, setReportSubTab] = useState<'hourly' | 'shift'>('hourly');
  const notifiedIdsRef = useRef<Set<string>>(new Set());
  const [reportSyncReady, setReportSyncReady] = useState<boolean>(false);
  const lastSyncedReportSigRef = useRef<string>('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('toolhub_sidebar_collapsed_v1') === 'true';
    } catch {
      return false;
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

  // Persist report state
  useEffect(() => {
    try {
      localStorage.setItem(
        'toolhub_hourly_report_v1',
        JSON.stringify({ dateKey: getTodayDateKey(), data: hourlyData })
      );
    } catch {
      // ignore
    }
  }, [hourlyData]);

  useEffect(() => {
    try {
      localStorage.setItem('toolhub_store_code_v1', shiftData.storeCode || '679VX');
      localStorage.setItem(
        'toolhub_shift_report_v1',
        JSON.stringify({ dateKey: getTodayDateKey(), data: shiftData })
      );
    } catch {
      // ignore
    }
  }, [shiftData]);

  useEffect(() => {
    try {
      localStorage.setItem('toolhub_reminder_config_v1', JSON.stringify(reminderConfig));
    } catch {
      // ignore
    }
  }, [reminderConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'toolhub_completed_slots_v1',
        JSON.stringify({ dateKey: getTodayDateKey(), slots: completedSlotsToday })
      );
    } catch {
      // ignore
    }
  }, [completedSlotsToday]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'toolhub_completed_shifts_v1',
        JSON.stringify({ dateKey: getTodayDateKey(), shifts: completedShiftsToday })
      );
    } catch {
      // ignore
    }
  }, [completedShiftsToday]);

  useEffect(() => {
    try {
      localStorage.setItem(
        'toolhub_handled_reminders_v1',
        JSON.stringify({ dateKey: getTodayDateKey(), ids: handledReminderIds })
      );
    } catch {
      // ignore
    }
  }, [handledReminderIds]);

  // Sync browser tab title & PWA icon badge when a reminder is active (like Zalo / Facebook unread badge)
  useEffect(() => {
    const baseTitle = 'ToolHub - Tra Cứu & Quản Lý Liên Kết';
    if (activeReminder) {
      document.title = `(1) ${activeReminder.title} — ToolHub`;
      updateAppBadge(1);
    } else {
      document.title = baseTitle;
      updateAppBadge(0);
    }
    return () => {
      document.title = baseTitle;
    };
  }, [activeReminder]);

  // Scheduled Reminder Clock Checker (every 15s)
  useEffect(() => {
    const checkSchedule = () => {
      const due = findDueReminder(
        new Date(),
        reminderConfig,
        hourlyData,
        shiftData,
        handledReminderIds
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
          }
          if (hapticEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
            try {
              navigator.vibrate([120, 60, 120]);
            } catch {
              // ignore
            }
          }

          if (reminderConfig.browserNotifyEnabled) {
            sendNativeOSNotification(
              due.title,
              `${due.subtitle}\nBấm để mở ToolHub và sao chép ngay.`,
              due.id,
              () => {
                setReportSubTab(due.kind);
                setActiveTab('reports');
              }
            );
          }
        }
      } else {
        setActiveReminder((prev) => (prev && prev.id.startsWith('test_') ? prev : null));
      }
    };

    checkSchedule();
    const timer = window.setInterval(checkSchedule, 15000);
    return () => window.clearInterval(timer);
  }, [reminderConfig, hourlyData, shiftData, handledReminderIds, hapticEnabled]);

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

  // Ctrl+K shortcut to focus search
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (activeTab !== 'tools' && activeTab !== 'pinned') {
          setActiveTab('tools');
        }
        window.setTimeout(() => searchInputRef.current?.focus(), 20);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab]);

  // Close open swipe row when switching tabs
  useEffect(() => {
    setSwipedToolId(null);
    setContextMenuState(null);
  }, [activeTab, selectedCategory]);

  // Firebase Auth & Realtime Firestore sync (tools, tasks, schedules, studySchedules, dailyReports)
  useEffect(() => {
    let unsubTools: (() => void) | null = null;
    let unsubTasks: (() => void) | null = null;
    let unsubSchedules: (() => void) | null = null;
    let unsubStudySchedules: (() => void) | null = null;
    let unsubDailyReport: (() => void) | null = null;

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
      if (unsubDailyReport) {
        unsubDailyReport();
        unsubDailyReport = null;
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
          limit(100)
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

        const todayKey = getTodayDateKey();
        const reportDocId = `${user.uid}_${todayKey}`;
        unsubDailyReport = onSnapshot(
          doc(db, 'dailyReports', reportDocId),
          (docSnap) => {
            if (docSnap.exists()) {
              const data = docSnap.data();
              const validSlot: HourlySlot = (HOURLY_SLOTS as readonly number[]).includes(
                Number(data.slot)
              )
                ? (Number(data.slot) as HourlySlot)
                : createDefaultHourlyData().slot;
              const validShift = data.shift === 'morning' ? 'morning' : 'afternoon';

              const nextHourly: HourlyReportData = {
                slot: validSlot,
                htktCount: Math.max(0, Number(data.htktCount) || 0),
                consultExtraCount: Math.max(0, Number(data.consultExtraCount) || 0),
                tradeInVisitCount: Math.max(0, Number(data.tradeInVisitCount) || 0),
                tradeInSuccessCount: Math.max(0, Number(data.tradeInSuccessCount) || 0)
              };
              const nextShift: ShiftReportData = {
                shift: validShift,
                dateStr: typeof data.dateStr === 'string' && data.dateStr ? data.dateStr : getTodayShortDate(),
                storeCode: typeof data.storeCode === 'string' ? data.storeCode : '679VX',
                valuationCount: Math.max(0, Number(data.valuationCount) || 0),
                successCount: Math.max(0, Number(data.successCount) || 0),
                missCount: Math.max(0, Number(data.missCount) || 0),
                returnCount: Math.max(0, Number(data.returnCount) || 0),
                ggMapsCount: Math.max(0, Number(data.ggMapsCount) || 0),
                buyerCount: Math.max(0, Number(data.buyerCount) || 0),
                totalHtktCount: Math.max(0, Number(data.totalHtktCount) || 0)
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

              lastSyncedReportSigRef.current = JSON.stringify({
                dateKey: todayKey,
                hourly: nextHourly,
                shift: nextShift,
                completedSlots: nextCompletedSlots,
                completedShifts: nextCompletedShifts,
                handledReminderIds: nextHandledIds
              });
              setReportSyncReady(true);

              setHourlyData(nextHourly);
              setShiftData(nextShift);
              setCompletedSlotsToday(nextCompletedSlots);
              setCompletedShiftsToday(nextCompletedShifts);
              setHandledReminderIds(nextHandledIds);
            } else {
              setReportSyncReady(true);
            }
          },
          (error) => {
            setReportSyncReady(true);
            handleFirestoreError(error, OperationType.GET, `dailyReports/${reportDocId}`);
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

  // Debounced cross-device sync for today's report counters & completion progress
  useEffect(() => {
    if (!currentUser || !reportSyncReady) return;

    const todayKey = getTodayDateKey();
    const clampCount = (v: number) => Math.max(0, Math.min(10000, Math.floor(Number(v) || 0)));
    const validSlot: HourlySlot = (HOURLY_SLOTS as readonly number[]).includes(hourlyData.slot)
      ? hourlyData.slot
      : 18;
    const safeCompletedSlots = Array.from(new Set(completedSlotsToday)).slice(0, 10);
    const safeCompletedShifts = Array.from(new Set(completedShiftsToday)).slice(0, 5);
    const safeHandledIds = Array.from(new Set(handledReminderIds)).slice(-20);

    const normalizedHourly: HourlyReportData = {
      slot: validSlot,
      htktCount: clampCount(hourlyData.htktCount),
      consultExtraCount: clampCount(hourlyData.consultExtraCount),
      tradeInVisitCount: clampCount(hourlyData.tradeInVisitCount),
      tradeInSuccessCount: clampCount(hourlyData.tradeInSuccessCount)
    };
    const normalizedShift: ShiftReportData = {
      shift: shiftData.shift === 'morning' ? 'morning' : 'afternoon',
      dateStr: (shiftData.dateStr || getTodayShortDate()).slice(0, 20),
      storeCode: (shiftData.storeCode || '679VX').slice(0, 30),
      valuationCount: clampCount(shiftData.valuationCount),
      successCount: clampCount(shiftData.successCount),
      missCount: clampCount(shiftData.missCount),
      returnCount: clampCount(shiftData.returnCount),
      ggMapsCount: clampCount(shiftData.ggMapsCount),
      buyerCount: clampCount(shiftData.buyerCount),
      totalHtktCount: clampCount(shiftData.totalHtktCount)
    };

    const sig = JSON.stringify({
      dateKey: todayKey,
      hourly: normalizedHourly,
      shift: normalizedShift,
      completedSlots: safeCompletedSlots,
      completedShifts: safeCompletedShifts,
      handledReminderIds: safeHandledIds
    });

    if (sig === lastSyncedReportSigRef.current) return;

    const hasAnyProgress =
      safeCompletedSlots.length > 0 ||
      safeCompletedShifts.length > 0 ||
      safeHandledIds.length > 0 ||
      normalizedHourly.htktCount > 0 ||
      normalizedHourly.consultExtraCount > 0 ||
      normalizedHourly.tradeInVisitCount > 0 ||
      normalizedHourly.tradeInSuccessCount > 0 ||
      normalizedShift.valuationCount > 0 ||
      normalizedShift.successCount > 0 ||
      normalizedShift.missCount > 0 ||
      normalizedShift.returnCount > 0 ||
      normalizedShift.ggMapsCount > 0 ||
      normalizedShift.buyerCount > 0 ||
      normalizedShift.totalHtktCount > 0;

    if (!lastSyncedReportSigRef.current && !hasAnyProgress) return;

    const reportDocId = `${currentUser.uid}_${todayKey}`;
    const timer = window.setTimeout(async () => {
      try {
        lastSyncedReportSigRef.current = sig;
        await setDoc(doc(db, 'dailyReports', reportDocId), {
          userId: currentUser.uid,
          dateKey: todayKey,
          slot: normalizedHourly.slot,
          htktCount: normalizedHourly.htktCount,
          consultExtraCount: normalizedHourly.consultExtraCount,
          tradeInVisitCount: normalizedHourly.tradeInVisitCount,
          tradeInSuccessCount: normalizedHourly.tradeInSuccessCount,
          shift: normalizedShift.shift,
          dateStr: normalizedShift.dateStr,
          storeCode: normalizedShift.storeCode,
          valuationCount: normalizedShift.valuationCount,
          successCount: normalizedShift.successCount,
          missCount: normalizedShift.missCount,
          returnCount: normalizedShift.returnCount,
          ggMapsCount: normalizedShift.ggMapsCount,
          buyerCount: normalizedShift.buyerCount,
          totalHtktCount: normalizedShift.totalHtktCount,
          completedSlots: safeCompletedSlots,
          completedShifts: safeCompletedShifts,
          handledReminderIds: safeHandledIds,
          updatedAt: new Date().toISOString()
        });
      } catch (err) {
        lastSyncedReportSigRef.current = '';
        handleFirestoreError(err, OperationType.WRITE, `dailyReports/${reportDocId}`);
      }
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [currentUser, reportSyncReady, hourlyData, shiftData, completedSlotsToday, completedShiftsToday, handledReminderIds]);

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

  // Google Login
  const handleLogin = async () => {
    try {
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
    dueTime?: string;
    note?: string;
  }) => {
    const cleanTitle = data.title.trim().slice(0, 200);
    if (!cleanTitle) return;
    const now = new Date().toISOString();
    const taskId = `task_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const cleanDue = (data.dueTime || '').trim().slice(0, 40);
    const cleanNote = (data.note || '').trim().slice(0, 300);

    if (currentUser) {
      try {
        setIsSyncing(true);
        await setDoc(doc(db, 'tasks', taskId), {
          userId: currentUser.uid,
          title: cleanTitle,
          completed: false,
          priority: data.priority,
          dueTime: cleanDue,
          note: cleanNote,
          createdAt: now,
          updatedAt: now
        });
        showToast('Đã thêm công việc');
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
        dueTime: cleanDue,
        note: cleanNote,
        createdAt: now,
        updatedAt: now
      };
      setTasks((prev) => [newTask, ...prev]);
      showToast('Đã thêm công việc');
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
    data: { title: string; priority: TaskPriority; dueTime?: string; note?: string }
  ) => {
    const cleanTitle = data.title.trim().slice(0, 200);
    if (!cleanTitle) return;
    const now = new Date().toISOString();
    const cleanDue = (data.dueTime || '').trim().slice(0, 40);
    const cleanNote = (data.note || '').trim().slice(0, 300);

    if (currentUser) {
      try {
        setIsSyncing(true);
        await updateDoc(doc(db, 'tasks', id), {
          title: cleanTitle,
          priority: data.priority,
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

  const handleDeleteTask = async (id: string) => {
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

  const handleClearCompletedTasks = async () => {
    const completed = tasks.filter((t) => t.completed);
    if (completed.length === 0) return;

    if (currentUser) {
      try {
        setIsSyncing(true);
        const batch = writeBatch(db);
        completed.forEach((t) => batch.delete(doc(db, 'tasks', t.id)));
        await batch.commit();
        showToast(`Đã xóa ${completed.length} việc đã hoàn thành`);
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, 'tasks');
      } finally {
        setIsSyncing(false);
      }
    } else {
      setTasks((prev) => prev.filter((t) => !t.completed));
      showToast(`Đã xóa ${completed.length} việc đã hoàn thành`);
    }
  };

  // --- WORK SCHEDULES CRUD (Firestore + local fallback) ---
  const handleSavePastedSchedule = async (
    entries: ParsedScheduleItem[],
    mode: 'replace' | 'append'
  ) => {
    if (entries.length === 0) return;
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
            sortOrder: safeSortOrder,
            updatedAt: now
          });
          showToast('Đã cập nhật ca làm việc');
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
            sortOrder: safeSortOrder,
            createdAt: now,
            updatedAt: now
          });
          showToast('Đã thêm ca làm việc');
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
                  sortOrder: safeSortOrder,
                  updatedAt: now
                }
              : s
          )
        );
        showToast('Đã cập nhật ca làm việc');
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
            sortOrder: safeSortOrder,
            createdAt: now,
            updatedAt: now
          }
        ]);
        showToast('Đã thêm ca làm việc');
      }
    }
  };

  const handleDeleteSchedule = async (id: string) => {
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

  const requestClearSchedule = () => {
    setConfirmDialog({
      title: 'Xóa toàn bộ lịch làm việc?',
      description: `Bạn có chắc muốn xóa tất cả ${schedules.length} ngày trong lịch làm việc hiện tại?`,
      confirmLabel: 'Xóa lịch',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        if (currentUser) {
          try {
            setIsSyncing(true);
            const batch = writeBatch(db);
            schedules.forEach((s) => batch.delete(doc(db, 'schedules', s.id)));
            await batch.commit();
            showToast('Đã xóa toàn bộ lịch làm việc');
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, 'schedules');
          } finally {
            setIsSyncing(false);
          }
        } else {
          setSchedules([]);
          showToast('Đã xóa toàn bộ lịch làm việc');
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

  const handleSavePastedStudy = async (
    entries: ParsedStudyItem[],
    mode: 'replace' | 'append'
  ) => {
    if (entries.length === 0) return;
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

  const handleDeleteStudy = async (id: string) => {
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

  const requestClearStudy = () => {
    setConfirmDialog({
      title: 'Xóa toàn bộ thời khóa biểu?',
      description: `Bạn có chắc muốn xóa tất cả ${studyEntries.length} buổi học hiện có?`,
      confirmLabel: 'Xóa lịch học',
      destructive: true,
      onConfirm: async () => {
        setConfirmDialog(null);
        if (currentUser) {
          try {
            setIsSyncing(true);
            const batch = writeBatch(db);
            studyEntries.forEach((item) => batch.delete(doc(db, 'studySchedules', item.id)));
            await batch.commit();
            showToast('Đã xóa toàn bộ lịch học');
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, 'studySchedules');
          } finally {
            setIsSyncing(false);
          }
        } else {
          setStudyEntries([]);
          showToast('Đã xóa toàn bộ lịch học');
        }
      }
    });
  };

  // Copy Quick Report (Hourly)
  const handleCopyHourlyReport = (slotOverride?: HourlySlot) => {
    const slotToUse = slotOverride ?? hourlyData.slot;
    const text = formatHourlyReport({ ...hourlyData, slot: slotToUse });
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

  const handleTestReminder = (kind: 'hourly' | 'shift') => {
    if (reminderConfig.soundEnabled) {
      playNotificationChime();
    }
    if (hapticEnabled && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate([120, 60, 120]);
      } catch {
        // ignore
      }
    }

    let nextReminder: ActiveReminder;
    if (kind === 'hourly') {
      const text = formatHourlyReport(hourlyData);
      nextReminder = {
        id: `test_hourly_${Date.now()}`,
        kind: 'hourly',
        title: `Đến giờ báo cáo khung ${hourlyData.slot}h`,
        subtitle: `HTKT: ${hourlyData.htktCount} • Nhập cũ: ${hourlyData.tradeInSuccessCount}/${hourlyData.tradeInVisitCount}`,
        slot: hourlyData.slot,
        reportText: text
      };
    } else {
      const text = formatShiftReport(shiftData);
      nextReminder = {
        id: `test_shift_${Date.now()}`,
        kind: 'shift',
        title: `Nhắc báo cáo nhập cũ ${shiftData.shift === 'morning' ? 'ca sáng' : 'ca chiều'}`,
        subtitle: `Ngày ${shiftData.dateStr || getTodayShortDate()} ${shiftData.storeCode} • Bấm sao chép gửi ngay`,
        shift: shiftData.shift,
        reportText: text
      };
    }

    setActiveReminder(nextReminder);

    if (reminderConfig.browserNotifyEnabled) {
      sendNativeOSNotification(
        nextReminder.title,
        `${nextReminder.subtitle}\nBấm để mở ToolHub và sao chép ngay.`,
        nextReminder.id,
        () => {
          setReportSubTab(nextReminder.kind);
          setActiveTab('reports');
        }
      );
    }
  };

  const handleRequestBrowserNotify = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Trình duyệt không hỗ trợ thông báo hệ thống.');
      return;
    }
    try {
      const perm = await Notification.requestPermission();
      if (perm === 'granted') {
        setReminderConfig((prev) => ({ ...prev, browserNotifyEnabled: true }));
        showToast('Đã bật thông báo nhắc nhở trình duyệt');
      } else {
        showToast('Bạn chưa cấp quyền thông báo trình duyệt.');
      }
    } catch {
      showToast('Không thể yêu cầu quyền thông báo.');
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
  const pendingTasksCount = useMemo(() => tasks.filter((t) => !t.completed).length, [tasks]);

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
    const updated = customCategories.filter((c) => c !== catId);
    setCustomCategories(updated);
    localStorage.setItem('toolhub_custom_categories_v1', JSON.stringify(updated));
    if (selectedCategory === catId) {
      setSelectedCategory('all');
    }
    showToast(`Đã xóa nhóm "${CATEGORY_NAMES[catId] || catId}"`);
  };

  return (
    <div className="min-h-screen w-full bg-light-background dark:bg-dark-background text-light-on-background dark:text-dark-on-background flex flex-col md:flex-row transition-colors duration-150">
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
          setEditingTool(null);
          setIsAddModalOpen(true);
        }}
        isDark={isDark}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        currentUser={currentUser}
        onLogin={handleLogin}
        isSyncing={isSyncing}
        currentTab={activeTab}
        onSelectTab={setActiveTab}
        toolsCount={tools.length}
        pinnedCount={pinnedTools.length}
        pendingTasksCount={pendingTasksCount}
        studyCount={studyEntries.length}
        hasActiveReminder={!!activeReminder}
      />

      {/* Right Workspace Column (Full Fluid Width) */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Offline Banner */}
        <OfflineIndicator />

        {/* Mobile-Only Sticky Header */}
        <HeaderBar
          onOpenAddModal={() => {
            setEditingTool(null);
            setIsAddModalOpen(true);
          }}
          isDark={isDark}
          onToggleTheme={() => setIsDark((prev) => !prev)}
          currentUser={currentUser}
          onLogin={handleLogin}
          isSyncing={isSyncing}
          currentTab={activeTab}
          onSelectTab={setActiveTab}
          pinnedCount={pinnedTools.length}
          pendingTasksCount={pendingTasksCount}
          hasActiveReminder={!!activeReminder}
        />

        {/* Floating Zalo / Facebook-Style Heads-Up Push Notification */}
        <NotificationPopup
          reminder={activeReminder}
          onCopyNow={handleCopyFromActiveReminder}
          onEditNumbers={() => {
            if (!activeReminder) return;
            if (activeReminder.slot) {
              setHourlyData((prev) => ({ ...prev, slot: activeReminder.slot! }));
            }
            if (activeReminder.shift) {
              setShiftData((prev) => ({ ...prev, shift: activeReminder.shift! }));
            }
            setReportSubTab(activeReminder.kind);
            setActiveTab('reports');
            setActiveReminder(null);
          }}
          onDismiss={handleDismissReminder}
        />

        {/* Main Content — Full Widescreen Canvas */}
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 xl:px-10 pt-4 md:pt-6 pb-[96px] md:pb-10 flex flex-col gap-5">
        {/* VIEW 1: TẤT CẢ (HOME) */}
        {activeTab === 'tools' && (
          <>
            {/* Search & Category Pills */}
            <section aria-label="Tìm kiếm và phân loại" className="flex flex-col gap-3">
              <div className="flex flex-col lg:flex-row lg:items-center gap-3">
                <form
                  role="search"
                  onSubmit={(e) => e.preventDefault()}
                  className="flex items-center w-full lg:w-[340px] xl:w-[380px] shrink-0 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] px-3 py-2 focus-within:border-light-primary dark:focus-within:border-dark-primary transition-colors duration-150"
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
                    <kbd className="hidden md:inline-flex items-center rounded-[6px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-1.5 py-0.5 font-mono text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0 ml-2">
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
                        className={`inline-flex items-center px-3 py-1 rounded-full text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                          isSelected
                            ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                            : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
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
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-light-surface dark:bg-dark-surface border border-dashed border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:border-light-primary dark:hover:border-dark-primary text-[13px] font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer"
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
                      className="hidden sm:block bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[8px] py-1 pl-2.5 pr-6 text-[12px] font-medium text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none cursor-pointer"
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
                <div className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] py-10 px-6 text-center flex flex-col items-center justify-center gap-2.5">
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
            schedules={schedules}
            studyEntries={studyEntries}
            hourlyData={hourlyData}
            onChangeHourly={setHourlyData}
            onCopyHourly={handleCopyHourlyReport}
            completedSlotsToday={completedSlotsToday}
            completedShiftsToday={completedShiftsToday}
            onAddTask={handleAddTask}
            onToggleTask={handleToggleTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onClearCompletedTasks={handleClearCompletedTasks}
            onSavePastedSchedule={handleSavePastedSchedule}
            onSaveSingleSchedule={handleSaveSingleSchedule}
            onDeleteSchedule={handleDeleteSchedule}
            onRequestClearSchedule={requestClearSchedule}
            onOpenReports={() => setActiveTab('reports')}
            onOpenStudy={() => setActiveTab('study')}
            onCopyText={handleCopyText}
            onHaptic={triggerHaptic}
          />
        )}

        {/* VIEW 1.8: LỊCH HỌC & THỜI KHÓA BIỂU */}
        {activeTab === 'study' && (
          <StudyScheduleView
            studyEntries={studyEntries}
            workSchedules={schedules}
            onSaveSingleStudy={handleSaveSingleStudy}
            onSavePastedStudy={handleSavePastedStudy}
            onDeleteStudy={handleDeleteStudy}
            onRequestClearStudy={requestClearStudy}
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
              className="flex items-center w-full lg:max-w-[440px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] px-3 py-2 focus-within:border-light-primary dark:focus-within:border-dark-primary transition-colors duration-150"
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
                <div className="flex flex-col items-center justify-center text-center py-10 px-6 bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] gap-2">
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
            onChangeHourly={setHourlyData}
            shiftData={shiftData}
            onChangeShift={setShiftData}
            reminderConfig={reminderConfig}
            onChangeReminderConfig={setReminderConfig}
            completedSlotsToday={completedSlotsToday}
            completedShiftsToday={completedShiftsToday}
            onCopyHourly={handleCopyHourlyReport}
            onCopyShift={handleCopyShiftReport}
            onResetHourly={() => {
              setHourlyData((prev) => ({
                ...createDefaultHourlyData(),
                slot: prev.slot
              }));
              showToast('Đã đặt lại số liệu khung giờ về 0');
            }}
            onResetShift={() => {
              setShiftData((prev) => ({
                ...createDefaultShiftData(prev.storeCode),
                shift: prev.shift,
                dateStr: prev.dateStr
              }));
              showToast('Đã đặt lại số liệu báo cáo ca về 0');
            }}
            onTestReminder={handleTestReminder}
            onRequestBrowserNotify={handleRequestBrowserNotify}
            initialSubTab={reportSubTab}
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
            onLogin={handleLogin}
            onLogout={handleLogout}
            isDark={isDark}
            onToggleTheme={() => setIsDark((prev) => !prev)}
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
            toolsCount={tools.length}
            onRequestClearAll={requestClearAllTools}
          />
        )}
      </main>
      </div>

      {/* Mobile-Only Fixed Bottom Navigation Bar */}
      <BottomNavBar
        currentTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenAddModal={() => {
          setEditingTool(null);
          setIsAddModalOpen(true);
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
        availableCategories={availableCategories.map((cat) => ({
          id: cat,
          name: CATEGORY_NAMES[cat] || cat
        }))}
        defaultCategory={selectedCategory}
        isSignedIn={!!currentUser}
      />

      {/* Category Manager Modal */}
      {isCategoryModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 animate-fade-in"
          onClick={() => setIsCategoryModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cat-modal-title"
            className="w-full max-w-sm bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[18px] p-5 shadow-xl flex flex-col gap-4"
            onClick={(e) => e.stopPropagation()}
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
                className="w-7 h-7 rounded-full flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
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
          </div>
        </div>
      )}

      {/* Custom Confirmation Dialog (replaces native confirm()) */}
      {confirmDialog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 animate-fade-in"
          onClick={() => setConfirmDialog(null)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            className="w-full max-w-sm bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[18px] p-5 shadow-xl flex flex-col gap-3"
            onClick={(e) => e.stopPropagation()}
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
          </div>
        </div>
      )}

      {/* Minimalist Pill Toast Feedback */}
      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-[84px] md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-light-on-surface dark:bg-dark-on-surface text-light-surface dark:text-dark-surface text-[13px] font-medium shadow-lg pointer-events-none whitespace-nowrap transition-opacity duration-150 ${
          toastMessage ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {toastMessage}
      </div>
    </div>
  );
}
