import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { QuickNote, QuickNoteColor } from '../types';
import { BottomSheetModal } from './BottomSheetModal';
import { CLOSE_ROW_MENUS_EVENT } from './SwipeableRow';

interface QuickNotesSectionProps {
  notes: QuickNote[];
  onAddNote: (data: {
    title?: string;
    content: string;
    color: QuickNoteColor;
    isPinned?: boolean;
  }) => Promise<void> | void;
  onUpdateNote: (
    id: string,
    data: {
      title?: string;
      content: string;
      color: QuickNoteColor;
      isPinned: boolean;
    }
  ) => Promise<void> | void;
  onTogglePinNote: (id: string) => Promise<void> | void;
  onDeleteNote: (id: string) => Promise<void> | void;
  onCopyText: (text: string, toastMsg: string) => void;
  onHaptic: () => void;
}

const NOTE_COLOR_META: Record<
  QuickNoteColor,
  {
    label: string;
    swatch: string;
    cardClass: string;
  }
> = {
  default: {
    label: 'Mặc định',
    swatch: 'bg-slate-400 dark:bg-slate-500',
    cardClass:
      'bg-light-surface/75 dark:bg-dark-surface/75 border-light-outline-variant/85 dark:border-dark-outline-variant/85'
  },
  amber: {
    label: 'Vàng ấm',
    swatch: 'bg-amber-400',
    cardClass:
      'bg-amber-50/75 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-700/35'
  },
  sky: {
    label: 'Xanh dương',
    swatch: 'bg-sky-500',
    cardClass:
      'bg-sky-50/75 dark:bg-sky-950/30 border-sky-200/80 dark:border-sky-700/35'
  },
  emerald: {
    label: 'Xanh lá',
    swatch: 'bg-emerald-500',
    cardClass:
      'bg-emerald-50/75 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-700/35'
  },
  rose: {
    label: 'Hồng nhẹ',
    swatch: 'bg-rose-400',
    cardClass:
      'bg-rose-50/75 dark:bg-rose-950/30 border-rose-200/80 dark:border-rose-700/35'
  }
};

const COLOR_KEYS: QuickNoteColor[] = ['default', 'amber', 'sky', 'emerald', 'rose'];

function formatNoteTime(iso?: string): string {
  if (!iso) return 'Vừa xong';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Vừa xong';
  const now = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const isToday =
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear();
  if (isToday) return `Hôm nay ${hh}:${mm}`;
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mo} ${hh}:${mm}`;
}

export const QuickNotesSection: React.FC<QuickNotesSectionProps> = ({
  notes,
  onAddNote,
  onUpdateNote,
  onTogglePinNote,
  onDeleteNote,
  onCopyText,
  onHaptic
}) => {
  const [titleInput, setTitleInput] = useState('');
  const [contentInput, setContentInput] = useState('');
  const [selectedColor, setSelectedColor] = useState<QuickNoteColor>('default');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'pinned'>('all');
  const [showAllNotes, setShowAllNotes] = useState(false);

  // Edit modal state
  const [editingNote, setEditingNote] = useState<QuickNote | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editColor, setEditColor] = useState<QuickNoteColor>('default');
  const [editPinned, setEditPinned] = useState(false);

  // Floating customization menu state (opened via left-click on any note card)
  const [noteMenu, setNoteMenu] = useState<{
    noteId: string;
    x: number;
    y: number;
  } | null>(null);
  const noteMenuRef = useRef<HTMLDivElement>(null);

  const activeMenuNote = useMemo(
    () => (noteMenu ? notes.find((n) => n.id === noteMenu.noteId) || null : null),
    [noteMenu, notes]
  );

  const closeNoteMenu = useCallback(() => {
    setNoteMenu(null);
  }, []);

  useEffect(() => {
    if (!noteMenu || !activeMenuNote) return;

    window.dispatchEvent(new CustomEvent(CLOSE_ROW_MENUS_EVENT, { detail: 'quick_note_menu' }));

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeNoteMenu();
    };
    const handleScroll = () => closeNoteMenu();
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (noteMenuRef.current && noteMenuRef.current.contains(target)) {
        return;
      }
      // Let clicking the same card toggle cleanly inside onClick without double-firing
      const clickedCard = target?.closest<HTMLElement>('[data-quick-note-id]');
      if (clickedCard?.dataset.quickNoteId === noteMenu.noteId) {
        return;
      }
      closeNoteMenu();
    };
    const handleOtherMenuOpen = (e: Event) => {
      const custom = e as CustomEvent<string | undefined>;
      if (custom.detail !== 'quick_note_menu') {
        closeNoteMenu();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('mousedown', handleClickOutside);
    window.addEventListener(CLOSE_ROW_MENUS_EVENT, handleOtherMenuOpen);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener(CLOSE_ROW_MENUS_EVENT, handleOtherMenuOpen);
    };
  }, [noteMenu, activeMenuNote, closeNoteMenu]);

  const handleOpenNoteMenu = (
    note: QuickNote,
    e: React.MouseEvent<HTMLElement>
  ) => {
    e.preventDefault();
    e.stopPropagation();
    onHaptic();

    if (noteMenu && noteMenu.noteId === note.id && e.type === 'click') {
      closeNoteMenu();
      return;
    }

    let x = e.clientX;
    let y = e.clientY;
    if (x === 0 && y === 0) {
      const rect = e.currentTarget.getBoundingClientRect();
      x = Math.round(rect.left + rect.width / 2);
      y = Math.round(rect.top + Math.min(rect.height, 64));
    }

    setNoteMenu({ noteId: note.id, x, y });
  };

  const pinnedCount = useMemo(() => notes.filter((n) => n.isPinned).length, [notes]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...notes]
      .filter((n) => {
        if (filterMode === 'pinned' && !n.isPinned) return false;
        if (!q) return true;
        return (
          (n.title || '').toLowerCase().includes(q) ||
          n.content.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        const timeA = new Date(a.updatedAt || a.createdAt || 0).getTime();
        const timeB = new Date(b.updatedAt || b.createdAt || 0).getTime();
        return timeB - timeA;
      });
  }, [notes, searchQuery, filterMode]);

  const visibleNotes = useMemo(() => {
    if (showAllNotes || searchQuery.trim() || filteredNotes.length <= 8) {
      return filteredNotes;
    }
    return filteredNotes.slice(0, 8);
  }, [filteredNotes, showAllNotes, searchQuery]);

  const handleSubmitQuickNote = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanedContent = contentInput.trim();
    if (!cleanedContent) return;
    onHaptic();
    await onAddNote({
      title: titleInput.trim() || undefined,
      content: cleanedContent,
      color: selectedColor,
      isPinned: false
    });
    setTitleInput('');
    setContentInput('');
    setSelectedColor('default');
  };

  const openEditModal = (note: QuickNote) => {
    onHaptic();
    setEditingNote(note);
    setEditTitle(note.title || '');
    setEditContent(note.content);
    setEditColor(note.color || 'default');
    setEditPinned(Boolean(note.isPinned));
  };

  const handleSaveEditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNote || !editContent.trim()) return;
    onHaptic();
    await onUpdateNote(editingNote.id, {
      title: editTitle.trim() || undefined,
      content: editContent.trim(),
      color: editColor,
      isPinned: editPinned
    });
    setEditingNote(null);
  };

  return (
    <section
      aria-labelledby="quick-notes-heading"
      className="soft-glass-card rounded-[20px] overflow-hidden flex flex-col"
    >
      {/* Header Bar */}
      <div className="px-4 py-3 border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-[10px] bg-amber-500/12 text-amber-600 dark:text-amber-400 shrink-0">
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              sticky_note_2
            </span>
          </span>
          <div className="min-w-0">
            <h2
              id="quick-notes-heading"
              className="text-[14px] font-semibold tracking-[-0.1px] text-light-on-surface dark:text-dark-on-surface truncate"
            >
              Ghi chú nhanh
            </h2>
            <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {notes.length > 0
                ? `${notes.length} ghi chú${pinnedCount > 0 ? ` · ${pinnedCount} đã ghim` : ''}`
                : 'Lưu nhanh ý tưởng, SĐT khách, mã đơn hoặc việc cần nhớ'}
            </p>
          </div>
        </div>

        {/* Search & Filter (shown once at least 1 note exists) */}
        {notes.length > 0 && (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-48">
              <span
                className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              >
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm ghi chú..."
                className="w-full h-8 pl-8 pr-3 rounded-[10px] bg-light-background/80 dark:bg-dark-background/70 border border-light-outline-variant dark:border-dark-outline-variant text-[12px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center p-0.5 rounded-[10px] bg-light-background/80 dark:bg-dark-background/70 border border-light-outline-variant/80 dark:border-dark-outline-variant/80 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onHaptic();
                  setFilterMode('all');
                }}
                className={`px-2.5 h-7 rounded-[8px] text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === 'all'
                    ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => {
                  onHaptic();
                  setFilterMode('pinned');
                }}
                className={`px-2.5 h-7 rounded-[8px] text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filterMode === 'pinned'
                    ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-xs'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                Đã ghim
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Inline Quick-Compose Area */}
      <form
        onSubmit={handleSubmitQuickNote}
        className="px-4 py-3 border-b border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-white/30 dark:bg-white/[0.02] flex flex-col gap-2"
      >
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={titleInput}
            onChange={(e) => setTitleInput(e.target.value)}
            maxLength={120}
            placeholder="Tiêu đề ngắn (tùy chọn)..."
            className="sm:w-56 shrink-0 bg-light-surface/90 dark:bg-dark-surface/85 border border-light-outline-variant dark:border-dark-outline-variant rounded-[11px] px-3 py-2 text-[12.5px] font-medium text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/80 dark:placeholder:text-dark-on-surface-variant/80 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
          />
          <textarea
            value={contentInput}
            onChange={(e) => setContentInput(e.target.value)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                void handleSubmitQuickNote();
              }
            }}
            rows={2}
            maxLength={2000}
            placeholder="Viết ghi chú nhanh tại đây... (Ctrl+Enter để lưu ngay)"
            className="flex-1 min-w-0 resize-none bg-light-surface/90 dark:bg-dark-surface/85 border border-light-outline-variant dark:border-dark-outline-variant rounded-[11px] px-3 py-2 text-[13px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/80 dark:placeholder:text-dark-on-surface-variant/80 focus:border-light-primary dark:focus:border-dark-primary focus:outline-none leading-relaxed"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          {/* Subtle Color Selector */}
          <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Màu thẻ ghi chú">
            {COLOR_KEYS.map((colorKey) => {
              const meta = NOTE_COLOR_META[colorKey];
              const isSelected = selectedColor === colorKey;
              return (
                <button
                  key={colorKey}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={meta.label}
                  title={meta.label}
                  onClick={() => {
                    onHaptic();
                    setSelectedColor(colorKey);
                  }}
                  className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                    isSelected
                      ? 'ring-2 ring-offset-1 ring-light-primary dark:ring-dark-primary ring-offset-light-surface dark:ring-offset-dark-surface scale-110'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <span className={`w-3.5 h-3.5 rounded-full ${meta.swatch}`} />
                </button>
              );
            })}
          </div>

          <button
            type="submit"
            disabled={!contentInput.trim()}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-semibold hover:opacity-95 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              add
            </span>
            <span>Lưu ghi chú</span>
          </button>
        </div>
      </form>

      {/* Notes Grid / Empty State */}
      <div className="p-4">
        {visibleNotes.length > 0 ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {visibleNotes.map((note) => {
                const colorMeta = NOTE_COLOR_META[note.color] || NOTE_COLOR_META.default;
                const isMenuActive = noteMenu?.noteId === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    data-quick-note-id={note.id}
                    aria-haspopup="menu"
                    aria-expanded={isMenuActive}
                    onClick={(e) => handleOpenNoteMenu(note, e)}
                    onContextMenu={(e) => handleOpenNoteMenu(note, e)}
                    className={`group text-left rounded-[14px] border p-3.5 flex flex-col justify-between gap-2.5 transition-all duration-150 cursor-pointer hover:border-light-primary/50 dark:hover:border-dark-primary/50 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/60 dark:focus-visible:ring-dark-primary/60 ${colorMeta.cardClass} ${
                      isMenuActive
                        ? 'ring-2 ring-light-primary/55 dark:ring-dark-primary/55 border-light-primary/60 dark:border-dark-primary/60'
                        : ''
                    }`}
                  >
                    <div className="min-w-0 w-full flex-1 flex flex-col gap-1">
                      {note.title && (
                        <h3 className="text-[13.5px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug line-clamp-1">
                          {note.title}
                        </h3>
                      )}
                      <p className="text-[12.5px] text-light-on-surface/90 dark:text-dark-on-surface/90 whitespace-pre-wrap break-words leading-relaxed line-clamp-5">
                        {note.content}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08] w-full flex items-center justify-between gap-2">
                      <span className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums truncate">
                        {formatNoteTime(note.updatedAt || note.createdAt)}
                        {note.isPinned ? ' · Đã ghim' : ''}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {filteredNotes.length > 8 && !searchQuery.trim() && (
              <button
                type="button"
                onClick={() => {
                  onHaptic();
                  setShowAllNotes((prev) => !prev);
                }}
                className="mt-3 w-full py-2 rounded-[10px] border border-dashed border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary/50 dark:hover:border-dark-primary/50 text-[12px] font-medium text-light-primary dark:text-dark-primary flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {showAllNotes ? 'expand_less' : 'expand_more'}
                </span>
                <span>
                  {showAllNotes
                    ? 'Thu gọn bớt ghi chú'
                    : `Xem tất cả ${filteredNotes.length} ghi chú`}
                </span>
              </button>
            )}
          </>
        ) : (
          <div className="py-5 text-center flex flex-col items-center gap-1">
            <p className="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface">
              {notes.length === 0
                ? 'Chưa có ghi chú nhanh nào'
                : filterMode === 'pinned'
                ? 'Chưa có ghi chú nào được ghim'
                : 'Không tìm thấy ghi chú phù hợp'}
            </p>
            <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {notes.length === 0
                ? 'Nhập nhanh vào ô phía trên để lưu ý tưởng, mã đơn hay ghi nhớ cá nhân và đồng bộ tự động.'
                : 'Thử đổi từ khóa tìm kiếm hoặc chuyển về xem Tất cả.'}
            </p>
          </div>
        )}
      </div>

      {/* Edit Quick Note Modal */}
      <BottomSheetModal
        isOpen={Boolean(editingNote)}
        onClose={() => setEditingNote(null)}
        ariaLabelledBy="edit-quick-note-title"
        asForm
        onSubmit={handleSaveEditNote}
        panelClassName="sm:max-w-lg max-h-[90vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-3.5"
      >
        <div className="flex items-center justify-between pb-2.5 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-light-primary dark:text-dark-primary text-[20px]">
              sticky_note_2
            </span>
            <h3
              id="edit-quick-note-title"
              className="font-semibold text-[15px] text-light-on-surface dark:text-dark-on-surface"
            >
              Chỉnh sửa ghi chú
            </h3>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={() => setEditingNote(null)}
            className="hidden sm:flex w-7 h-7 rounded-full items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Tiêu đề (tùy chọn)
          </label>
          <input
            type="text"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
            maxLength={120}
            placeholder="Nhập tiêu đề..."
            className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[11px] px-3 py-2 text-[13.5px] font-medium text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Nội dung ghi chú
          </label>
          <textarea
            value={editContent}
            onChange={(e) => setEditContent(e.target.value)}
            rows={6}
            maxLength={2000}
            required
            className="w-full resize-y bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[11px] px-3 py-2 text-[13.5px] text-light-on-surface dark:text-dark-on-surface focus:border-light-primary dark:focus:border-dark-primary focus:outline-none leading-relaxed"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            {COLOR_KEYS.map((colorKey) => {
              const meta = NOTE_COLOR_META[colorKey];
              const isSelected = editColor === colorKey;
              return (
                <button
                  key={colorKey}
                  type="button"
                  aria-label={meta.label}
                  onClick={() => setEditColor(colorKey)}
                  className={`w-6 h-6 rounded-full flex items-center justify-center cursor-pointer ${
                    isSelected
                      ? 'ring-2 ring-offset-1 ring-light-primary dark:ring-dark-primary ring-offset-light-surface dark:ring-offset-dark-surface'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                >
                  <span className={`w-4 h-4 rounded-full ${meta.swatch}`} />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setEditPinned((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-[9px] text-[12px] font-medium border transition-colors cursor-pointer ${
              editPinned
                ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/30'
                : 'bg-light-background dark:bg-dark-background text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              push_pin
            </span>
            <span>{editPinned ? 'Đang ghim' : 'Ghim lên đầu'}</span>
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant/80 dark:border-dark-outline-variant/80">
          <button
            type="button"
            onClick={() => setEditingNote(null)}
            className="h-9 px-4 rounded-[10px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface text-[12.5px] font-medium cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={!editContent.trim()}
            className="h-9 px-4 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12.5px] font-semibold hover:opacity-95 disabled:opacity-45 cursor-pointer"
          >
            Lưu thay đổi
          </button>
        </div>
      </BottomSheetModal>

      {/* Floating Left-Click Customization Menu for Quick Notes */}
      {noteMenu &&
        activeMenuNote &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const menuWidth = 224;
            const menuHeight = 266;
            const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
            const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
            const left = Math.min(Math.max(8, noteMenu.x), vw - menuWidth - 8);
            const top = Math.min(Math.max(8, noteMenu.y), vh - menuHeight - 8);
            const menuHeading =
              activeMenuNote.title?.trim() ||
              activeMenuNote.content.split('\n')[0]?.trim() ||
              'Ghi chú';

            return (
              <div
                ref={noteMenuRef}
                role="menu"
                aria-label={`Tùy chỉnh ghi chú ${menuHeading}`}
                style={{ top, left }}
                className="soft-glass-modal fixed z-50 w-[224px] rounded-[18px] p-1.5 flex flex-col gap-0.5 animate-fade-in"
              >
                <div className="px-2.5 py-1.5 border-b border-light-outline-variant dark:border-dark-outline-variant mb-0.5">
                  <p className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                    {menuHeading}
                  </p>
                </div>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onHaptic();
                    const fullText = activeMenuNote.title
                      ? `${activeMenuNote.title}\n${activeMenuNote.content}`
                      : activeMenuNote.content;
                    onCopyText(fullText, 'Đã sao chép ghi chú');
                    closeNoteMenu();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-[17px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                    aria-hidden="true"
                  >
                    content_copy
                  </span>
                  <span>Sao chép nội dung</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onHaptic();
                    void onTogglePinNote(activeMenuNote.id);
                    closeNoteMenu();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-[17px] text-pin-amber"
                    aria-hidden="true"
                  >
                    {activeMenuNote.isPinned ? 'keep_off' : 'push_pin'}
                  </span>
                  <span>{activeMenuNote.isPinned ? 'Bỏ ghim' : 'Ghim lên đầu'}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    closeNoteMenu();
                    openEditModal(activeMenuNote);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors text-left cursor-pointer"
                >
                  <span
                    className="material-symbols-outlined text-[17px] text-edit-blue dark:text-dark-primary"
                    aria-hidden="true"
                  >
                    edit
                  </span>
                  <span>Chỉnh sửa</span>
                </button>

                {/* Quick Color Switcher */}
                <div className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                  <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Màu thẻ
                  </span>
                  <div className="flex items-center gap-1.5">
                    {COLOR_KEYS.map((colorKey) => {
                      const meta = NOTE_COLOR_META[colorKey];
                      const isSelected = (activeMenuNote.color || 'default') === colorKey;
                      return (
                        <button
                          key={colorKey}
                          type="button"
                          aria-label={`Đổi màu ${meta.label}`}
                          title={meta.label}
                          onClick={() => {
                            onHaptic();
                            if (activeMenuNote.color !== colorKey) {
                              void onUpdateNote(activeMenuNote.id, {
                                title: activeMenuNote.title,
                                content: activeMenuNote.content,
                                color: colorKey,
                                isPinned: Boolean(activeMenuNote.isPinned)
                              });
                            }
                            closeNoteMenu();
                          }}
                          className={`w-5 h-5 rounded-full flex items-center justify-center transition-transform cursor-pointer ${
                            isSelected
                              ? 'ring-2 ring-offset-1 ring-light-primary dark:ring-dark-primary ring-offset-light-surface dark:ring-offset-dark-surface scale-110'
                              : 'opacity-80 hover:opacity-100 hover:scale-105'
                          }`}
                        >
                          <span className={`w-3.5 h-3.5 rounded-full ${meta.swatch}`} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="my-0.5 h-px bg-light-outline-variant dark:bg-dark-outline-variant" />

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onHaptic();
                    closeNoteMenu();
                    void onDeleteNote(activeMenuNote.id);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-[10px] text-[13px] font-medium text-delete-red hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors text-left cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    delete
                  </span>
                  <span>Xóa ghi chú</span>
                </button>
              </div>
            );
          })(),
          document.body
        )}
    </section>
  );
};
