import React, { useState, useEffect, useMemo } from 'react';
import { ToolItem } from '../types';

interface AddToolModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (toolData: Omit<ToolItem, 'id' | 'clickCount'> & { id?: string }) => void;
  onDelete?: (id: string) => void;
  editingTool?: ToolItem | null;
  availableCategories?: { id: string; name: string }[];
  defaultCategory?: string;
  isSignedIn?: boolean;
}

const AVAILABLE_ICONS = [
  { id: 'verified_user', label: 'Bảo hành' },
  { id: 'sell', label: 'Bảng giá' },
  { id: 'smartphone', label: 'Điện thoại' },
  { id: 'currency_exchange', label: 'Thu cũ' },
  { id: 'build', label: 'Kỹ thuật' },
  { id: 'devices', label: 'Thiết bị' },
  { id: 'link', label: 'Liên kết' },
  { id: 'shield', label: 'Bảo mật' },
  { id: 'menu_book', label: 'Tài liệu' },
  { id: 'code', label: 'Mã nguồn' },
  { id: 'shopping_bag', label: 'Bán hàng' },
  { id: 'folder', label: 'Thư mục' }
];

export const AddToolModal: React.FC<AddToolModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onDelete,
  editingTool,
  availableCategories = [],
  defaultCategory,
  isSignedIn = false
}) => {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [label, setLabel] = useState('');
  const [category, setCategory] = useState('warranty');
  const [isAddingCustomCategory, setIsAddingCustomCategory] = useState(false);
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [icon, setIcon] = useState('verified_user');
  const [isPinned, setIsPinned] = useState(false);
  const [error, setError] = useState('');

  const mergedCategories = useMemo(() => {
    const base = [
      { id: 'warranty', name: 'Bảo hành' },
      { id: 'trade_in', name: 'Giá thu cũ' },
      { id: 'tech', name: 'Nghiệp vụ' }
    ];
    const map = new Map<string, string>();
    base.forEach((c) => map.set(c.id, c.name));
    availableCategories.forEach((c) => {
      if (c.id !== 'all') {
        map.set(c.id, c.name || c.id);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [availableCategories]);

  useEffect(() => {
    if (!isOpen) return;

    if (editingTool) {
      setName(editingTool.name);
      setUrl(editingTool.url);
      setLabel(editingTool.label || '');
      const cat = editingTool.category || 'warranty';
      if (mergedCategories.some((c) => c.id === cat)) {
        setCategory(cat);
        setIsAddingCustomCategory(false);
        setCustomCategoryInput('');
      } else {
        setCategory(cat);
        setIsAddingCustomCategory(true);
        setCustomCategoryInput(cat);
      }
      setIcon(editingTool.icon || 'verified_user');
      setIsPinned(!!editingTool.isPinned);
    } else {
      setName('');
      setUrl('');
      setLabel('');
      if (defaultCategory && defaultCategory !== 'all') {
        setCategory(defaultCategory);
      } else {
        setCategory(mergedCategories[0]?.id || 'warranty');
      }
      setIsAddingCustomCategory(false);
      setCustomCategoryInput('');
      setIcon('verified_user');
      setIsPinned(false);
    }
    setError('');
  }, [editingTool, isOpen, defaultCategory, mergedCategories]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handlePasteUrl = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text?.trim()) {
        setUrl(text.trim());
        setError('');
      }
    } catch {
      setError('Trình duyệt chưa cấp quyền dán tự động, vui lòng dán trực tiếp vào ô URL.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Vui lòng nhập tên công cụ.');
      return;
    }

    let cleanUrl = url.trim();
    if (!cleanUrl) {
      setError('Vui lòng nhập đường dẫn URL.');
      return;
    }

    if (!/^https?:\/\//i.test(cleanUrl)) {
      cleanUrl = 'https://' + cleanUrl;
    }

    try {
      new URL(cleanUrl);
    } catch {
      setError('Đường dẫn URL không hợp lệ (VD: https://samsung.com/vn)');
      return;
    }

    let finalCategory = category;
    if (isAddingCustomCategory) {
      const trimmedCustom = customCategoryInput.trim();
      if (!trimmedCustom) {
        setError('Vui lòng nhập tên nhóm phân loại mới.');
        return;
      }
      finalCategory = trimmedCustom;
    }

    const matchedCategory = mergedCategories.find((c) => c.id === finalCategory);
    const fallbackLabel = matchedCategory ? matchedCategory.name : finalCategory;

    onSave({
      id: editingTool?.id,
      name: name.trim(),
      url: cleanUrl,
      label: label.trim() || fallbackLabel,
      category: finalCategory,
      icon: icon || 'link',
      isPinned
    });

    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 sm:p-4 animate-fade-in"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-tool-modal-title"
        className="w-full h-full sm:h-auto sm:max-h-[90vh] sm:max-w-[460px] bg-light-background dark:bg-dark-background sm:rounded-[18px] sm:border sm:border-light-outline-variant sm:dark:border-dark-outline-variant shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Contextual Sticky Header (52px) */}
        <header className="h-[52px] px-4 bg-light-surface dark:bg-dark-surface border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Quay lại"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface hover:opacity-80 transition-opacity cursor-pointer"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                arrow_back
              </span>
            </button>
            <h2
              id="add-tool-modal-title"
              className="text-[15px] font-bold tracking-[-0.2px] text-light-on-surface dark:text-dark-on-surface truncate"
            >
              {editingTool ? 'Chỉnh sửa liên kết' : 'Thêm liên kết mới'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="hidden sm:inline-flex items-center justify-center w-8 h-8 rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Form Body */}
        <form id="add-tool-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-4 py-5 flex flex-col gap-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-[12px] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-[12px] font-medium text-delete-red dark:text-red-300 flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px] shrink-0" aria-hidden="true">
                error
              </span>
              <span>{error}</span>
            </div>
          )}

          {/* Card 1: Link Details */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-4 flex flex-col gap-4">
            {/* Tên công cụ */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tool-name-input"
                className="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface"
              >
                Tên công cụ
              </label>
              <input
                id="tool-name-input"
                type="text"
                autoFocus
                placeholder="VD: Check bảo hành Samsung"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] px-3 py-2 text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary transition-colors"
              />
            </div>

            {/* Đường dẫn URL */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="tool-url-input"
                  className="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface"
                >
                  Đường dẫn (URL)
                </label>
                <button
                  type="button"
                  onClick={handlePasteUrl}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-light-primary dark:text-dark-primary hover:opacity-80 transition-opacity cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    content_paste
                  </span>
                  <span>Dán nhanh</span>
                </button>
              </div>
              <div className="flex items-center w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] px-3 py-2 focus-within:border-light-primary dark:focus-within:border-dark-primary focus-within:ring-1 focus-within:ring-light-primary dark:focus-within:ring-dark-primary transition-colors">
                <span
                  className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant mr-2 shrink-0"
                  aria-hidden="true"
                >
                  link
                </span>
                <input
                  id="tool-url-input"
                  type="text"
                  inputMode="url"
                  placeholder="https://..."
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  className="w-full bg-transparent border-0 p-0 font-mono text-[12px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0"
                />
              </div>
            </div>

            {/* Nhãn hiển thị ngắn */}
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tool-label-input"
                className="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface flex items-center justify-between"
              >
                <span>Nhãn ngắn</span>
                <span className="text-[11px] font-normal text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Tùy chọn
                </span>
              </label>
              <input
                id="tool-label-input"
                type="text"
                placeholder="VD: Bảo hành, Giá thu cũ, Xiaomi VN..."
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full bg-light-background dark:bg-dark-background border border-light-outline-variant dark:border-dark-outline-variant rounded-[12px] px-3 py-2 text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:border-light-primary dark:focus:border-dark-primary focus:outline-none focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary transition-colors"
              />
            </div>
          </section>

          {/* Card 2: Category & Icon */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] p-4 flex flex-col gap-4">
            {/* Nhóm phân loại */}
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface">
                Nhóm phân loại
              </span>
              <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Chọn nhóm phân loại">
                {mergedCategories.map((cat) => {
                  const active = !isAddingCustomCategory && category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setIsAddingCustomCategory(false);
                        setCategory(cat.id);
                      }}
                      className={`inline-flex items-center px-3 py-1 rounded-full text-[13px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
                          : 'bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      {cat.name}
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    setIsAddingCustomCategory((prev) => !prev);
                    setCustomCategoryInput('');
                  }}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-[13px] font-medium border border-dashed transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                    isAddingCustomCategory
                      ? 'border-light-primary dark:border-dark-primary bg-light-primary-container dark:bg-dark-primary-container text-light-on-primary-container dark:text-dark-on-primary-container'
                      : 'border-light-outline dark:border-dark-outline text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    add
                  </span>
                  <span>Nhóm</span>
                </button>
              </div>

              {isAddingCustomCategory && (
                <div className="mt-1">
                  <input
                    type="text"
                    placeholder="Nhập tên nhóm mới (VD: Sim ghép, Tra IMEI...)"
                    value={customCategoryInput}
                    onChange={(e) => setCustomCategoryInput(e.target.value)}
                    className="w-full bg-light-background dark:bg-dark-background border border-light-primary dark:border-dark-primary rounded-[12px] px-3 py-2 text-[14px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-1 focus:ring-light-primary dark:focus:ring-dark-primary"
                  />
                </div>
              )}
            </div>

            {/* Biểu tượng */}
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-medium text-light-on-surface dark:text-dark-on-surface">
                Biểu tượng
              </span>
              <div className="grid grid-cols-6 gap-2" role="radiogroup" aria-label="Chọn biểu tượng">
                {AVAILABLE_ICONS.map((item) => {
                  const active = icon === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={item.label}
                      aria-pressed={active}
                      title={item.label}
                      onClick={() => setIcon(item.id)}
                      className={`h-11 rounded-[12px] flex items-center justify-center border transition-colors duration-150 cursor-pointer ${
                        active
                          ? 'bg-light-primary-container dark:bg-dark-primary-container border-light-primary dark:border-dark-primary text-light-on-primary-container dark:text-dark-on-primary-container'
                          : 'bg-light-background dark:bg-dark-background border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {item.id}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Card 3: Pin & Firebase Sync Options */}
          <section className="bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant rounded-[14px] divide-y divide-light-outline-variant dark:divide-dark-outline-variant">
            <div className="p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-[8px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary shrink-0">
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    push_pin
                  </span>
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                    Ghim truy cập nhanh
                  </p>
                  <p className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Hiển thị ở dải thẻ trên cùng
                  </p>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={isPinned}
                aria-label="Bật ghim truy cập nhanh"
                onClick={() => setIsPinned((prev) => !prev)}
                className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 flex items-center shrink-0 cursor-pointer ${
                  isPinned
                    ? 'bg-light-primary dark:bg-dark-primary justify-end'
                    : 'bg-light-outline dark:bg-dark-outline justify-start'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full shadow-sm ${
                    isPinned
                      ? 'bg-light-on-primary dark:bg-dark-on-primary'
                      : 'bg-light-surface dark:bg-dark-surface'
                  }`}
                />
              </button>
            </div>

            <div className="px-4 py-3 flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isSignedIn ? 'bg-sync-green' : 'bg-light-outline dark:bg-dark-outline'
                }`}
                aria-hidden="true"
              />
              <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                {isSignedIn
                  ? 'Tự động đồng bộ lên Firebase khi lưu'
                  : 'Lưu cục bộ trên thiết bị (đăng nhập để đồng bộ Firebase)'}
              </span>
            </div>
          </section>

          {/* Delete button in Edit Mode */}
          {editingTool && onDelete && (
            <div className="flex justify-center pt-1 pb-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onDelete(editingTool.id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] text-[13px] font-medium text-delete-red hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  delete
                </span>
                <span>Xóa liên kết này</span>
              </button>
            </div>
          )}
        </form>

        {/* Sticky Bottom Action Bar */}
        <footer className="bg-light-surface dark:bg-dark-surface border-t border-light-outline-variant dark:border-dark-outline-variant px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] shrink-0">
          <button
            type="submit"
            form="add-tool-form"
            className="w-full py-3 rounded-[12px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex items-center justify-center gap-1.5 text-[13px] font-medium hover:opacity-95 active:scale-[0.99] transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              check
            </span>
            <span>{editingTool ? 'Cập nhật liên kết' : 'Lưu liên kết'}</span>
          </button>
        </footer>
      </div>
    </div>
  );
};
