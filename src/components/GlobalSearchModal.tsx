import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BottomSheetModal } from './BottomSheetModal';
import {
  PersonalEvent,
  ScheduleEntry,
  StudyEntry,
  TaskItem,
  ToolItem,
  WarrantyOrder
} from '../types';
import { CATEGORY_NAMES } from '../data/defaultTools';
import { WEEKDAY_DISPLAY } from '../utils/scheduleParser';
import { STUDY_SESSION_SHORT, formatStudyTimeRange } from '../utils/studyParser';
import {
  EVENT_CATEGORY_MAP,
  formatEventTimeDisplay,
  getEffectiveEventDate,
  getEventCountdownBadge
} from '../utils/eventHelpers';
import {
  formatTaskDateLabel,
  getEffectiveTaskDateKey,
  isTaskExpired,
  isTaskFuture,
  isTaskScheduledForToday
} from '../utils/taskReminderHelpers';
import {
  WARRANTY_STATUS_MAP,
  getWarrantyUrgency,
  sortWarrantyOrders
} from '../utils/warrantyHelpers';
import { AppTab } from './HeaderBar';

type SearchScope = 'all' | 'tools' | 'warranty' | 'tasks' | 'schedules' | 'study' | 'events';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  tools: ToolItem[];
  tasks: TaskItem[];
  schedules: ScheduleEntry[];
  studyEntries: StudyEntry[];
  personalEvents: PersonalEvent[];
  warrantyOrders?: WarrantyOrder[];
  isDark: boolean;
  onToggleTheme: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onOpenTool: (tool: ToolItem) => void;
  onToggleTask: (id: string) => void;
  onNavigateTab: (tab: AppTab, reportSubTab?: 'hourly' | 'shift' | 'warranty') => void;
  onOpenAddTool: () => void;
  onCopyText?: (text: string, toastMsg: string) => void;
  openInNewTab: boolean;
  onHaptic: () => void;
}

function formatCompactWarrantyDate(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  const match = trimmed.match(/(\d{1,2}\/\d{1,2}\/\d{2,4})/);
  return match ? match[1] : trimmed;
}

function normalizeSearchText(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function matchesQuery(fields: (string | undefined | null)[], normQuery: string): boolean {
  if (!normQuery) return true;
  const tokens = normQuery.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeSearchText(fields.filter(Boolean).join(' '));
  return tokens.every((tok) => haystack.includes(tok));
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  tools,
  tasks,
  schedules,
  studyEntries,
  personalEvents,
  warrantyOrders = [],
  isDark,
  onToggleTheme,
  isFullscreen = false,
  onToggleFullscreen,
  onOpenTool,
  onToggleTask,
  onNavigateTab,
  onOpenAddTool,
  onCopyText,
  openInNewTab,
  onHaptic
}) => {
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setScope('all');
      const id = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const normQuery = useMemo(() => normalizeSearchText(query), [query]);

  const matchedTools = useMemo(() => {
    if (scope !== 'all' && scope !== 'tools') return [];
    const list = tools.filter((t) =>
      matchesQuery([t.name, t.url, t.label, CATEGORY_NAMES[t.category] || t.category], normQuery)
    );
    return normQuery ? list.slice(0, 12) : list.slice(0, 4);
  }, [tools, normQuery, scope]);

  const matchedWarrantyOrders = useMemo(() => {
    if (scope !== 'all' && scope !== 'warranty') return [];
    const sorted = sortWarrantyOrders(warrantyOrders);
    const list = sorted.filter((order) => {
      const meta = WARRANTY_STATUS_MAP[order.status] || WARRANTY_STATUS_MAP.repairing;
      const contactKeywords =
        order.status === 'at_shop'
          ? order.customerContacted
            ? 'da lh da lien he'
            : 'chua lh chua lien he'
          : '';
      return matchesQuery(
        [
          order.soCode,
          order.receivedAt,
          order.dueAt,
          order.deviceName,
          order.customerInfo,
          order.note,
          meta.shortLabel,
          contactKeywords
        ],
        normQuery
      );
    });
    if (normQuery) return list.slice(0, 12);
    if (scope === 'warranty') return list.slice(0, 12);
    const now = new Date();
    return list
      .filter((o) => {
        if (o.status === 'returned_to_customer') return false;
        if (o.status === 'at_shop') return true;
        const urg = getWarrantyUrgency(o, now);
        return urg.isOverdue || urg.isDueSoon;
      })
      .slice(0, 2);
  }, [warrantyOrders, normQuery, scope]);

  const matchedTasks = useMemo(() => {
    if (scope !== 'all' && scope !== 'tasks') return [];
    const activeTasks = tasks.filter((t) => !isTaskExpired(t));
    const list = activeTasks.filter((t) =>
      matchesQuery([t.title, t.note, t.dueTime, t.dueDate], normQuery)
    );
    return normQuery
      ? list.slice(0, 10)
      : list.filter((t) => isTaskScheduledForToday(t) && !t.completed).slice(0, 3);
  }, [tasks, normQuery, scope]);

  const matchedSchedules = useMemo(() => {
    if (scope !== 'all' && scope !== 'schedules') return [];
    const list = schedules.filter((s) =>
      matchesQuery(
        [
          s.dayLabel,
          s.dateStr,
          s.weekdayKey,
          WEEKDAY_DISPLAY[s.weekdayKey || ''],
          s.shiftName,
          s.timeRange,
          s.note
        ],
        normQuery
      )
    );
    return normQuery ? list.slice(0, 8) : [];
  }, [schedules, normQuery, scope]);

  const matchedStudy = useMemo(() => {
    if (scope !== 'all' && scope !== 'study') return [];
    const list = studyEntries.filter((st) =>
      matchesQuery(
        [
          st.subject,
          st.room,
          st.instructor,
          st.dateStr,
          st.periods,
          st.note,
          WEEKDAY_DISPLAY[st.weekdayKey],
          st.mode
        ],
        normQuery
      )
    );
    return normQuery ? list.slice(0, 8) : [];
  }, [studyEntries, normQuery, scope]);

  const matchedEvents = useMemo(() => {
    if (scope !== 'all' && scope !== 'events') return [];
    const list = personalEvents.filter((ev) => {
      const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
      return matchesQuery(
        [
          ev.title,
          ev.location,
          ev.dateStr,
          ev.note,
          cat.label,
          cat.shortLabel,
          WEEKDAY_DISPLAY[ev.weekdayKey]
        ],
        normQuery
      );
    });
    return normQuery ? list.slice(0, 8) : list.slice(0, 2);
  }, [personalEvents, normQuery, scope]);

  const quickActions = useMemo(() => {
    const allActions: {
      id: string;
      label: string;
      subtitle: string;
      icon: string;
      keywords: string;
      run: () => void;
    }[] = [
      {
        id: 'nav_tools',
        label: 'Tất cả liên kết',
        subtitle: `${tools.length} công cụ đã lưu`,
        icon: 'apps',
        keywords: 'lien ket cong cu trang chu home tools',
        run: () => onNavigateTab('tools')
      },
      {
        id: 'nav_dashboard',
        label: 'Tổng quan & Lịch làm việc',
        subtitle: 'Việc cần làm, lịch ca làm, đếm nhanh',
        icon: 'dashboard',
        keywords: 'tong quan viec can lam lich lam viec ca lam dashboard',
        run: () => onNavigateTab('dashboard')
      },
      {
        id: 'nav_study',
        label: 'Lịch học & Sự kiện cá nhân',
        subtitle: `${studyEntries.length} buổi học · ${personalEvents.length} sự kiện`,
        icon: 'school',
        keywords: 'lich hoc su kien ca nhan cuoi hoi sinh nhat lich tong hop',
        run: () => onNavigateTab('study')
      },
      {
        id: 'nav_report_hourly',
        label: 'Báo cáo theo giờ (10h – 22h)',
        subtitle: 'Đếm HTKT, tư vấn thêm, thu cũ theo khung giờ',
        icon: 'schedule',
        keywords: 'bao cao theo gio htkt thu cu 10h 12h 14h 16h 18h 20h 22h',
        run: () => onNavigateTab('reports', 'hourly')
      },
      {
        id: 'nav_report_shift',
        label: 'Báo cáo nhập cũ ca sáng / chiều',
        subtitle: 'Tự động cộng tổng HTKT & thu cũ theo ca',
        icon: 'summarize',
        keywords: 'bao cao nhap cu ca sang ca chieu dinh gia gg maps',
        run: () => onNavigateTab('reports', 'shift')
      },
      {
        id: 'nav_report_warranty',
        label: 'Phiếu bảo hành (SO)',
        subtitle: `${warrantyOrders.filter((o) => o.status !== 'returned_to_customer').length} phiếu đang theo dõi`,
        icon: 'build_circle',
        keywords: 'bao hanh phieu so sua chua goi khach chua lh da lh warranty',
        run: () => onNavigateTab('reports', 'warranty')
      },
      {
        id: 'nav_pinned',
        label: 'Liên kết yêu thích',
        subtitle: 'Các công cụ đã ghim truy cập nhanh',
        icon: 'favorite',
        keywords: 'yeu thich ghim pinned favorites',
        run: () => onNavigateTab('pinned')
      },
      {
        id: 'nav_settings',
        label: 'Cài đặt & Tài khoản',
        subtitle: 'Đăng nhập Google, sao lưu, giao diện',
        icon: 'settings',
        keywords: 'cai dat tai khoan dang nhap sao luu backup settings',
        run: () => onNavigateTab('settings')
      },
      {
        id: 'act_add_tool',
        label: 'Thêm liên kết mới',
        subtitle: 'Lưu nhanh công cụ vào ToolHub',
        icon: 'add_link',
        keywords: 'them lien ket moi tao add link',
        run: () => onOpenAddTool()
      },
      {
        id: 'act_theme',
        label: isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối',
        subtitle: 'Đổi giao diện Sáng / Tối ngay lập tức',
        icon: isDark ? 'light_mode' : 'dark_mode',
        keywords: 'che do toi sang dark mode light theme giao dien',
        run: () => onToggleTheme()
      },
      ...(onToggleFullscreen
        ? [
            {
              id: 'act_fullscreen',
              label: isFullscreen ? 'Thoát toàn màn hình' : 'Hiển thị toàn màn hình',
              subtitle: isFullscreen ? 'Thu nhỏ lại khung trình duyệt' : 'Mở rộng ứng dụng full màn hình',
              icon: isFullscreen ? 'fullscreen_exit' : 'fullscreen',
              keywords: 'toan man hinh full man fullscreen f11 phong to thu nho',
              run: () => onToggleFullscreen()
            }
          ]
        : [])
    ];

    if (scope !== 'all') return [];
    if (!normQuery) return allActions.slice(0, 6);
    return allActions.filter((a) => matchesQuery([a.label, a.subtitle, a.keywords], normQuery));
  }, [
    tools.length,
    studyEntries.length,
    personalEvents.length,
    warrantyOrders,
    isDark,
    isFullscreen,
    normQuery,
    scope,
    onNavigateTab,
    onOpenAddTool,
    onToggleTheme,
    onToggleFullscreen
  ]);

  const totalResults =
    matchedTools.length +
    matchedWarrantyOrders.length +
    matchedTasks.length +
    matchedSchedules.length +
    matchedStudy.length +
    matchedEvents.length +
    quickActions.length;

  const scopeTabs: { id: SearchScope; label: string }[] = [
    { id: 'all', label: 'Tất cả' },
    { id: 'tools', label: 'Liên kết' },
    { id: 'warranty', label: 'Bảo hành' },
    { id: 'tasks', label: 'Việc làm' },
    { id: 'schedules', label: 'Lịch làm' },
    { id: 'study', label: 'Lịch học' },
    { id: 'events', label: 'Sự kiện' }
  ];

  if (!isOpen) return null;

  return (
    <BottomSheetModal
      isOpen={isOpen}
      onClose={onClose}
      desktopAlign="top"
      ariaLabel="Tìm kiếm toàn ứng dụng"
      panelClassName="sm:max-w-xl md:max-w-2xl lg:max-w-[780px] max-h-[88vh] sm:max-h-[85vh] flex flex-col overflow-hidden pb-[env(safe-area-inset-bottom,0px)] sm:pb-0"
    >
        {/* Top Search Input Row */}
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 bg-white/40 dark:bg-white/[0.04] border-b border-white/65 dark:border-white/10 flex items-center gap-3">
          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full soft-glass-active text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
            <span
              className="material-symbols-outlined text-[19px] sm:text-[20px]"
              aria-hidden="true"
            >
              search
            </span>
          </span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Tìm liên kết, mã SO, việc làm, lịch làm, lịch học, sự kiện..."
            aria-label="Nhập từ khóa tìm kiếm toàn app"
            className="flex-1 min-w-0 bg-transparent text-[14.5px] sm:text-[16px] font-medium text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/75 dark:placeholder:text-dark-on-surface-variant/70 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="Xóa từ khóa"
              className="w-7 h-7 rounded-full flex items-center justify-center bg-white/55 dark:bg-white/[0.08] border border-white/75 dark:border-white/12 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                close
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="hidden sm:inline-flex px-3 py-1.5 rounded-full bg-white/58 dark:bg-white/[0.08] border border-white/80 dark:border-white/12 text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-white/80 dark:hover:bg-white/[0.14] hover:text-light-on-surface dark:hover:text-dark-on-surface transition-all shrink-0 cursor-pointer"
          >
            Đóng
          </button>
        </div>

        {/* Scope Filter Bar */}
        <div className="px-4 py-2.5 border-b border-white/55 dark:border-white/[0.08] bg-white/25 dark:bg-white/[0.02] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {scopeTabs.map((tab) => {
            const active = scope === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  onHaptic();
                  setScope(tab.id);
                }}
                className={`px-3 py-1.5 rounded-full text-[12px] font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'soft-glass-active text-light-primary dark:text-dark-primary'
                    : 'bg-white/48 dark:bg-white/[0.06] border border-white/75 dark:border-white/10 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-white/75 dark:hover:bg-white/[0.11] hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Results Scroll Area */}
        <div className="flex-1 overflow-y-auto soft-glass-scroll p-3.5 flex flex-col gap-3">
          {totalResults === 0 ? (
            <div className="soft-glass-subcard rounded-[20px] py-10 px-4 text-center flex flex-col items-center gap-2">
              <span className="w-12 h-12 rounded-full bg-white/55 dark:bg-white/[0.07] border border-white/80 dark:border-white/12 flex items-center justify-center mb-1">
                <span
                  className="material-symbols-outlined text-[26px] text-light-on-surface-variant/75 dark:text-dark-on-surface-variant/75"
                  aria-hidden="true"
                >
                  search_off
                </span>
              </span>
              <p className="text-[13.5px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Không tìm thấy kết quả cho &ldquo;{query}&rdquo;
              </p>
              <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Thử tìm theo tên công cụ, mã SO, ngày (VD: 16/01), tên ca hoặc môn học.
              </p>
            </div>
          ) : (
            <>
              {/* 1. Tools / Links */}
              {matchedTools.length > 0 && (
                <div className="soft-glass-subcard rounded-[18px] p-1.5">
                  <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Liên kết ({matchedTools.length})
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {matchedTools.map((tool) => {
                      let host = tool.url;
                      try {
                        host = new URL(tool.url).hostname.replace(/^www\./, '');
                      } catch {
                        // keep raw
                      }
                      const badge = tool.label?.trim() || CATEGORY_NAMES[tool.category] || tool.category;
                      return (
                        <a
                          key={tool.id}
                          href={tool.url}
                          target={openInNewTab ? '_blank' : '_self'}
                          rel={openInNewTab ? 'noopener noreferrer' : undefined}
                          onClick={() => {
                            onHaptic();
                            onOpenTool(tool);
                            onClose();
                          }}
                          className="flex items-center gap-2.5 px-2.5 py-2 rounded-[13px] hover:bg-white/65 dark:hover:bg-white/[0.08] transition-all no-underline group"
                        >
                          <span className="w-8 h-8 rounded-[10px] bg-light-primary/12 dark:bg-dark-primary/18 border border-light-primary/20 dark:border-dark-primary/25 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              {tool.icon || 'link'}
                            </span>
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[13.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                                {tool.name}
                              </span>
                              {badge && (
                                <span className="text-[10.5px] font-medium px-2 py-0.5 rounded-full bg-white/65 dark:bg-white/[0.08] border border-white/80 dark:border-white/10 text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
                                  {badge}
                                </span>
                              )}
                            </div>
                            <p className="font-mono text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                              {host}
                            </p>
                          </div>
                          <span
                            className="material-symbols-outlined text-[16px] text-light-on-surface-variant/65 dark:text-dark-on-surface-variant/65 group-hover:text-light-primary dark:group-hover:text-dark-primary transition-colors shrink-0"
                            aria-hidden="true"
                          >
                            open_in_new
                          </span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 1b. Warranty SO Orders */}
              {matchedWarrantyOrders.length > 0 && (
                <div className="soft-glass-subcard rounded-[18px] p-1.5">
                  <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Phiếu bảo hành SO ({matchedWarrantyOrders.length})
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {matchedWarrantyOrders.map((order) => {
                      const meta = WARRANTY_STATUS_MAP[order.status] || WARRANTY_STATUS_MAP.repairing;
                      const urgency = getWarrantyUrgency(order);
                      const isAtShop = order.status === 'at_shop';
                      const isContacted = Boolean(order.customerContacted);
                      const dateRange = [
                        formatCompactWarrantyDate(order.receivedAt),
                        formatCompactWarrantyDate(order.dueAt)
                      ]
                        .filter(Boolean)
                        .join(' - ');
                      const extraLine = [order.deviceName, order.customerInfo, order.note]
                        .filter(Boolean)
                        .join(' · ');

                      const iconToneClass = isAtShop
                        ? 'bg-emerald-500/12 border-emerald-500/20 text-emerald-600 dark:text-emerald-400'
                        : urgency.tone === 'overdue'
                        ? 'bg-rose-500/12 border-rose-500/20 text-rose-600 dark:text-rose-400'
                        : urgency.tone === 'soon'
                        ? 'bg-amber-500/12 border-amber-500/20 text-amber-600 dark:text-amber-400'
                        : 'bg-light-primary/12 dark:bg-dark-primary/18 border-light-primary/20 dark:border-dark-primary/25 text-light-primary dark:text-dark-primary';

                      const urgencyTextClass =
                        urgency.tone === 'overdue'
                          ? 'text-rose-600 dark:text-rose-400 font-semibold'
                          : urgency.tone === 'soon'
                          ? 'text-amber-600 dark:text-amber-400 font-semibold'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant font-medium';

                      return (
                        <div
                          key={order.id}
                          className="flex items-center gap-2 px-2.5 py-2 rounded-[13px] hover:bg-white/65 dark:hover:bg-white/[0.08] transition-all group"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onHaptic();
                              onNavigateTab('reports', 'warranty');
                              onClose();
                            }}
                            className="min-w-0 flex-1 flex items-center gap-2.5 text-left cursor-pointer"
                          >
                            <span
                              className={`w-8 h-8 rounded-[10px] border flex items-center justify-center shrink-0 ${iconToneClass}`}
                            >
                              <span
                                className="material-symbols-outlined text-[18px]"
                                aria-hidden="true"
                              >
                                build_circle
                              </span>
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2 min-w-0">
                                <span className="font-mono text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate tabular-nums">
                                  {order.soCode}
                                </span>
                                {urgency.label && (
                                  <span
                                    className={`text-[11px] shrink-0 whitespace-nowrap tabular-nums ${urgencyTextClass}`}
                                  >
                                    {urgency.label}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
                                <span>{meta.shortLabel}</span>
                                {isAtShop && (
                                  <span
                                    className={
                                      isContacted
                                        ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                        : 'text-amber-600 dark:text-amber-400 font-semibold'
                                    }
                                  >
                                    {' · '}
                                    {isContacted ? 'Đã LH' : 'Chưa LH'}
                                  </span>
                                )}
                                {dateRange ? ` · ${dateRange}` : ''}
                                {extraLine ? ` · ${extraLine}` : ''}
                              </p>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onHaptic();
                              if (onCopyText) {
                                onCopyText(order.soCode, `Đã chép mã ${order.soCode}`);
                              } else {
                                navigator.clipboard?.writeText(order.soCode).catch(() => {});
                              }
                            }}
                            aria-label={`Sao chép mã ${order.soCode}`}
                            title="Sao chép mã SO"
                            className="w-7 h-7 rounded-[8px] flex items-center justify-center text-light-on-surface-variant/75 dark:text-dark-on-surface-variant/75 hover:text-light-primary dark:hover:text-dark-primary hover:bg-white/70 dark:hover:bg-white/[0.1] transition-colors shrink-0 cursor-pointer"
                          >
                            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                              content_copy
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 2. Personal Events */}
              {matchedEvents.length > 0 && (
                <div className="soft-glass-subcard rounded-[18px] p-1.5">
                  <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Sự kiện cá nhân ({matchedEvents.length})
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {matchedEvents.map((ev) => {
                      const cat = EVENT_CATEGORY_MAP[ev.category] || EVENT_CATEGORY_MAP.other;
                      const eff = getEffectiveEventDate(ev);
                      const badge = getEventCountdownBadge(ev);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => {
                            onHaptic();
                            onNavigateTab('study');
                            onClose();
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[13px] hover:bg-white/65 dark:hover:bg-white/[0.08] transition-all text-left cursor-pointer"
                        >
                          <span className="w-8 h-8 rounded-[10px] bg-rose-500/12 border border-rose-500/20 text-rose-500 dark:text-rose-400 flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              celebration
                            </span>
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                              {ev.title}
                            </p>
                            <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
                              {eff ? `${eff.weekdayKey} (${eff.shortDate})` : ev.dateStr} · {formatEventTimeDisplay(ev)}
                              {badge ? ` · ${badge.label}` : ''} · {cat.shortLabel}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 3. Tasks */}
              {matchedTasks.length > 0 && (
                <div className="soft-glass-subcard rounded-[18px] p-1.5">
                  <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Việc cần làm ({matchedTasks.length})
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {matchedTasks.map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-[13px] hover:bg-white/65 dark:hover:bg-white/[0.08] transition-all"
                      >
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={task.completed}
                          aria-label={task.completed ? `Bỏ hoàn thành ${task.title}` : `Hoàn thành ${task.title}`}
                          onClick={() => {
                            onHaptic();
                            onToggleTask(task.id);
                          }}
                          className={`w-5 h-5 rounded-[6px] border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                            task.completed
                              ? 'bg-light-primary dark:bg-dark-primary border-light-primary dark:border-dark-primary text-light-on-primary dark:text-dark-on-primary'
                              : 'border-light-outline/70 dark:border-dark-outline/70 bg-white/65 dark:bg-white/[0.08]'
                          }`}
                        >
                          {task.completed && (
                            <svg
                              width="13"
                              height="13"
                              viewBox="0 0 16 16"
                              fill="none"
                              aria-hidden="true"
                              className="block shrink-0"
                            >
                              <path
                                d="M3.2 8.4L6.4 11.6L12.8 4.8"
                                stroke="currentColor"
                                strokeWidth="2.3"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onHaptic();
                            onNavigateTab('dashboard');
                            onClose();
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <p
                              className={`text-[13.5px] truncate ${
                                task.completed
                                  ? 'line-through text-light-on-surface-variant dark:text-dark-on-surface-variant'
                                  : 'font-medium text-light-on-surface dark:text-dark-on-surface'
                              }`}
                            >
                              {task.title}
                            </p>
                            {isTaskFuture(task) && (
                              <span className="inline-flex items-center px-1.5 py-0.5 rounded-[6px] bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[#0B57D0] dark:text-[#8EC0FF] text-[10px] font-semibold shrink-0">
                                {formatTaskDateLabel(getEffectiveTaskDateKey(task))}
                              </span>
                            )}
                          </div>
                          {(task.dueTime || task.note) && (
                            <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                              {task.dueTime ? `${task.dueTime}` : ''}
                              {task.dueTime && task.note ? ' · ' : ''}
                              {task.note || ''}
                            </p>
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. Work Schedules */}
              {matchedSchedules.length > 0 && (
                <div className="soft-glass-subcard rounded-[18px] p-1.5">
                  <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Lịch làm việc ({matchedSchedules.length})
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {matchedSchedules.map((sh) => (
                      <button
                        key={sh.id}
                        type="button"
                        onClick={() => {
                          onHaptic();
                          onNavigateTab('dashboard');
                          onClose();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[13px] hover:bg-white/65 dark:hover:bg-white/[0.08] transition-all text-left cursor-pointer"
                      >
                        <span className="w-8 h-8 rounded-[10px] bg-amber-500/12 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            calendar_month
                          </span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                            {sh.dayLabel.replace(/Chủ nhật/gi, 'CN')} · {sh.shiftName}
                          </p>
                          <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
                            {sh.timeRange || 'Ca làm việc'}
                            {sh.note ? ` · ${sh.note}` : ''}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 5. Study Schedules */}
              {matchedStudy.length > 0 && (
                <div className="soft-glass-subcard rounded-[18px] p-1.5">
                  <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Lịch học ({matchedStudy.length})
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {matchedStudy.map((st) => {
                      const timeStr = formatStudyTimeRange(st);
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => {
                            onHaptic();
                            onNavigateTab('study');
                            onClose();
                          }}
                          className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[13px] hover:bg-white/65 dark:hover:bg-white/[0.08] transition-all text-left cursor-pointer"
                        >
                          <span className="w-8 h-8 rounded-[10px] bg-light-primary/12 dark:bg-dark-primary/18 border border-light-primary/20 dark:border-dark-primary/25 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              school
                            </span>
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-[13.5px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                              {st.subject}
                            </p>
                            <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate tabular-nums">
                              {WEEKDAY_DISPLAY[st.weekdayKey] || st.weekdayKey}
                              {st.dateStr ? ` (${st.dateStr})` : ''} · {STUDY_SESSION_SHORT[st.session]}
                              {timeStr ? ` ${timeStr}` : ''}
                              {st.room ? ` · ${st.room}` : ''}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* 6. Quick Actions & Navigation */}
              {quickActions.length > 0 && (
                <div className="soft-glass-subcard rounded-[18px] p-1.5">
                  <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {normQuery ? 'Trang & Thao tác nhanh' : 'Đi nhanh đến'}
                  </div>
                  <div className="flex flex-col gap-0.5">
                    {quickActions.map((act) => (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => {
                          onHaptic();
                          act.run();
                          onClose();
                        }}
                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[13px] hover:bg-white/65 dark:hover:bg-white/[0.08] transition-all text-left cursor-pointer group"
                      >
                        <span className="w-8 h-8 rounded-[10px] bg-white/60 dark:bg-white/[0.08] border border-white/80 dark:border-white/10 text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center shrink-0">
                          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                            {act.icon}
                          </span>
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="text-[13.5px] font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                            {act.label}
                          </p>
                          <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                            {act.subtitle}
                          </p>
                        </div>
                        <span
                          className="material-symbols-outlined text-[16px] text-light-on-surface-variant/60 dark:text-dark-on-surface-variant/60 group-hover:translate-x-0.5 transition-transform shrink-0"
                          aria-hidden="true"
                        >
                          arrow_forward
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Subtle Frosted Footer Bar */}
        <div className="hidden sm:flex items-center justify-between px-4 py-2 bg-white/30 dark:bg-white/[0.03] border-t border-white/55 dark:border-white/[0.08] text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0">
          <span>Gõ tên công cụ, mã SO, ngày (VD: 16/01), tên ca hoặc môn học</span>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded-[5px] bg-white/60 dark:bg-white/[0.08] border border-white/80 dark:border-white/12 font-mono text-[10px]">
              ESC
            </kbd>
            <span>để đóng</span>
          </span>
        </div>
    </BottomSheetModal>
  );
};
