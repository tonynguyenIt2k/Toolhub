import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { getAuthBridgeBaseUrl } from '../firebase';
import { WarrantyOrder, WarrantyStatus } from '../types';
import {
  ParsedWarrantyCandidate,
  WARRANTY_STATUS_LIST,
  WARRANTY_STATUS_MAP,
  formatWarrantyDateTime,
  formatWarrantyListForCopy,
  getWarrantyUrgency,
  parsePastedWarrantyTable,
  sortWarrantyOrders
} from '../utils/warrantyHelpers';
import { BottomSheetModal } from './BottomSheetModal';
import { SwipeableRow } from './SwipeableRow';

const MOBILE_STAGE_SHORT_LABEL: Record<WarrantyStatus, string> = {
  received: 'Tiếp nhận',
  dispatching: 'Chuyển đi',
  repairing: 'Đang BH/sửa',
  returning: 'Chuyển về',
  at_shop: 'Tại shop',
  returned_to_customer: 'Đã trả'
};

function formatCompactDateOnly(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const match = trimmed.match(/(\d{1,2}\/\d{1,2}\/\d{2,4})/);
  return match ? match[1] : trimmed;
}

export interface ImportedWarrantyItem {
  soCode: string;
  receivedAt: string;
  dueAt: string;
  status: WarrantyStatus;
  deviceName?: string;
  customerInfo?: string;
  note?: string;
}

interface ImageParsedCandidate extends ParsedWarrantyCandidate {
  deviceName?: string;
  customerInfo?: string;
  note?: string;
}

function isNativeWebViewOrigin(): boolean {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof window === 'undefined') return false;
  const { protocol, hostname } = window.location;
  if (protocol === 'capacitor:' || protocol === 'file:') return true;
  if (protocol === 'https:' && hostname === 'localhost') return true;
  return false;
}

function getWarrantyApiUrl(path: string): string {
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

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(blob);
  });
}

async function prepareImageForOcr(
  file: Blob
): Promise<{ base64: string; mimeType: string; previewDataUrl: string }> {
  const rawDataUrl = await blobToDataUrl(file);
  const rawMime = (file.type || 'image/png').toLowerCase();

  // Keep crisp lossless PNG for compact screenshots so tiny ERP fonts stay razor-sharp
  if (rawMime === 'image/png' && file.size <= 900_000) {
    const base64 = rawDataUrl.split(',')[1] || '';
    return { base64, mimeType: 'image/png', previewDataUrl: rawDataUrl };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1600;
        let { naturalWidth: w, naturalHeight: h } = img;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          const fallbackBase64 = rawDataUrl.split(',')[1] || '';
          resolve({
            base64: fallbackBase64,
            mimeType: rawMime.startsWith('image/') ? rawMime : 'image/png',
            previewDataUrl: rawDataUrl
          });
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);

        // Prefer PNG when small after resize, otherwise high-quality JPEG
        const pngUrl = canvas.toDataURL('image/png');
        const outUrl =
          pngUrl.length <= 1_400_000 ? pngUrl : canvas.toDataURL('image/jpeg', 0.9);
        const match = outUrl.match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
        resolve({
          base64: match ? match[2] : outUrl.split(',')[1] || '',
          mimeType: match ? match[1] : 'image/jpeg',
          previewDataUrl: outUrl
        });
      } catch {
        const fallbackBase64 = rawDataUrl.split(',')[1] || '';
        resolve({
          base64: fallbackBase64,
          mimeType: rawMime.startsWith('image/') ? rawMime : 'image/png',
          previewDataUrl: rawDataUrl
        });
      }
    };
    img.onerror = () => {
      const fallbackBase64 = rawDataUrl.split(',')[1] || '';
      resolve({
        base64: fallbackBase64,
        mimeType: rawMime.startsWith('image/') ? rawMime : 'image/png',
        previewDataUrl: rawDataUrl
      });
    };
    img.src = rawDataUrl;
  });
}

function extractImageBlobFromClipboard(clipboardData: DataTransfer | null): Blob | null {
  if (!clipboardData) return null;
  if (clipboardData.items && clipboardData.items.length > 0) {
    for (let i = 0; i < clipboardData.items.length; i += 1) {
      const item = clipboardData.items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const blob = item.getAsFile();
        if (blob) return blob;
      }
    }
  }
  if (clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i += 1) {
      const f = clipboardData.files[i];
      if (f.type.startsWith('image/')) return f;
    }
  }
  return null;
}

export interface WarrantyTrackerViewProps {
  orders: WarrantyOrder[];
  onSaveOrder: (
    data: Omit<WarrantyOrder, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => void;
  onImportOrders: (
    items: ImportedWarrantyItem[],
    mode: 'merge' | 'replace'
  ) => void;
  onChangeStatus: (id: string, status: WarrantyStatus) => void;
  onToggleContacted?: (id: string, contacted: boolean) => void;
  onDeleteOrder: (id: string) => void;
  onClearReturned: () => void;
  onCopyText: (text: string, toastMsg: string) => void;
  onHaptic?: () => void;
}

type FilterMode = 'all' | 'urgent' | 'in_progress' | WarrantyStatus;

const ColorPairBadge: React.FC<{ status: WarrantyStatus; compact?: boolean }> = ({
  status,
  compact = false
}) => {
  const meta = WARRANTY_STATUS_MAP[status] || WARRANTY_STATUS_MAP.repairing;
  return (
    <span
      className="inline-flex items-center shrink-0 rounded-[5px] overflow-hidden border border-black/10 dark:border-white/15"
      title={`${meta.col1Label} - ${meta.col2Label}: ${meta.description}`}
      aria-hidden="true"
    >
      <span className={`${compact ? 'w-2.5 h-3.5' : 'w-3 h-4'} ${meta.col1SwatchClass}`} />
      <span className={`${compact ? 'w-2.5 h-3.5' : 'w-3 h-4'} ${meta.col2SwatchClass}`} />
    </span>
  );
};

export const WarrantyTrackerView: React.FC<WarrantyTrackerViewProps> = ({
  orders,
  onSaveOrder,
  onImportOrders,
  onChangeStatus,
  onToggleContacted,
  onDeleteOrder,
  onClearReturned,
  onCopyText,
  onHaptic
}) => {
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showLegend, setShowLegend] = useState(false);
  const [swipedOrderId, setSwipedOrderId] = useState<string | null>(null);

  // Paste & Image OCR modal state
  const [isPasteOpen, setIsPasteOpen] = useState(false);
  const [pasteRawText, setPasteRawText] = useState('');
  const [pasteRawHtml, setPasteRawHtml] = useState('');
  const [pasteDefaultStatus, setPasteDefaultStatus] = useState<WarrantyStatus>('repairing');
  const [pasteSaveMode, setPasteSaveMode] = useState<'merge' | 'replace'>('merge');
  const [pasteStatusOverrides, setPasteStatusOverrides] = useState<Record<string, WarrantyStatus>>({});
  const [excludedSoCodes, setExcludedSoCodes] = useState<Record<string, boolean>>({});
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [lastScannedPayload, setLastScannedPayload] = useState<{
    base64: string;
    mimeType: string;
  } | null>(null);
  const [imageParsedCandidates, setImageParsedCandidates] = useState<ImageParsedCandidate[]>([]);
  const [isScanningImage, setIsScanningImage] = useState(false);
  const [imageScanError, setImageScanError] = useState('');
  const [imageScanNote, setImageScanNote] = useState('');
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const scanRequestIdRef = useRef(0);

  // Add / Edit modal state
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<WarrantyOrder | null>(null);
  const [formSoCode, setFormSoCode] = useState('');
  const [formReceivedAt, setFormReceivedAt] = useState('');
  const [formDueAt, setFormDueAt] = useState('');
  const [formStatus, setFormStatus] = useState<WarrantyStatus>('received');
  const [formCustomerContacted, setFormCustomerContacted] = useState(false);
  const [formDeviceName, setFormDeviceName] = useState('');
  const [formCustomerInfo, setFormCustomerInfo] = useState('');
  const [formNote, setFormNote] = useState('');

  const now = new Date();
  const sortedOrders = useMemo(() => sortWarrantyOrders(orders, now), [orders]);

  // Summary KPIs
  const summary = useMemo(() => {
    let atShop = 0;
    let atShopUncontacted = 0;
    let urgent = 0;
    let inProgress = 0;
    let returned = 0;
    const byStatus: Record<WarrantyStatus, number> = {
      received: 0,
      dispatching: 0,
      repairing: 0,
      returning: 0,
      at_shop: 0,
      returned_to_customer: 0
    };

    for (const o of orders) {
      byStatus[o.status] = (byStatus[o.status] || 0) + 1;
      if (o.status === 'returned_to_customer') {
        returned += 1;
        continue;
      }
      if (o.status === 'at_shop') {
        atShop += 1;
        if (!o.customerContacted) {
          atShopUncontacted += 1;
        }
      } else {
        inProgress += 1;
      }
      const urg = getWarrantyUrgency(o, now);
      if (urg.isOverdue || urg.isDueSoon) {
        urgent += 1;
      }
    }

    return {
      total: orders.length,
      atShop,
      atShopUncontacted,
      urgent,
      inProgress,
      returned,
      byStatus
    };
  }, [orders]);

  // Filtered list
  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sortedOrders.filter((order) => {
      if (filterMode === 'urgent') {
        const urg = getWarrantyUrgency(order, now);
        if (order.status === 'returned_to_customer' || (!urg.isOverdue && !urg.isDueSoon)) {
          return false;
        }
      } else if (filterMode === 'in_progress') {
        if (order.status === 'returned_to_customer' || order.status === 'at_shop') {
          return false;
        }
      } else if (filterMode !== 'all') {
        if (order.status !== filterMode) return false;
      }

      if (!q) return true;
      return (
        order.soCode.toLowerCase().includes(q) ||
        order.receivedAt.toLowerCase().includes(q) ||
        order.dueAt.toLowerCase().includes(q) ||
        (order.deviceName || '').toLowerCase().includes(q) ||
        (order.customerInfo || '').toLowerCase().includes(q) ||
        (order.note || '').toLowerCase().includes(q) ||
        (WARRANTY_STATUS_MAP[order.status]?.shortLabel || '').toLowerCase().includes(q) ||
        (order.status === 'at_shop' &&
          (order.customerContacted ? 'đã lh da lh đã liên hệ' : 'chưa lh chua lh chưa liên hệ').includes(
            q
          ))
      );
    });
  }, [sortedOrders, filterMode, searchQuery]);

  // Live parsed candidates for Paste + Image OCR Modal
  const parsedCandidates = useMemo<ImageParsedCandidate[]>(() => {
    const merged = new Map<string, ImageParsedCandidate>();
    if (pasteRawText.trim() || pasteRawHtml.trim()) {
      const textItems = parsePastedWarrantyTable(pasteRawText, pasteRawHtml, pasteDefaultStatus);
      for (const item of textItems) {
        merged.set(item.soCode, item);
      }
    }
    for (const imgItem of imageParsedCandidates) {
      merged.set(imgItem.soCode, imgItem);
    }
    const result: ImageParsedCandidate[] = [];
    for (const item of merged.values()) {
      if (excludedSoCodes[item.soCode]) continue;
      result.push({
        ...item,
        status: pasteStatusOverrides[item.soCode] || item.status
      });
    }
    return result;
  }, [
    pasteRawText,
    pasteRawHtml,
    pasteDefaultStatus,
    imageParsedCandidates,
    pasteStatusOverrides,
    excludedSoCodes
  ]);

  const runImageOcrPayload = useCallback(
    async (base64: string, mimeType: string, fallbackStatus: WarrantyStatus) => {
      const requestId = ++scanRequestIdRef.current;
      setIsScanningImage(true);
      setImageScanError('');
      setImageScanNote('');

      try {
        const res = await fetch(getWarrantyApiUrl('/api/assistant/parse-warranty-image'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            imageBase64: base64,
            mimeType,
            defaultStatus: fallbackStatus
          })
        });

        const data = await res.json().catch(() => ({}));
        if (requestId !== scanRequestIdRef.current) return;

        if (!res.ok) {
          setImageScanError(
            typeof data?.error === 'string' && data.error.trim()
              ? data.error
              : 'Không thể đọc ảnh phiếu bảo hành lúc này. Bạn thử lại nhé.'
          );
          return;
        }

        const rawOrders = Array.isArray(data?.orders) ? data.orders : [];
        const normalized: ImageParsedCandidate[] = rawOrders
          .filter((o: any) => o && typeof o.soCode === 'string' && o.soCode.trim())
          .map((o: any) => ({
            soCode: String(o.soCode).trim().toUpperCase(),
            receivedAt: String(o.receivedAt || '').trim(),
            dueAt: String(o.dueAt || o.receivedAt || '').trim(),
            status: (WARRANTY_STATUS_MAP[o.status as WarrantyStatus]
              ? o.status
              : fallbackStatus) as WarrantyStatus,
            colorDetected: Boolean(o.colorDetected),
            deviceName: typeof o.deviceName === 'string' ? o.deviceName.trim() : '',
            customerInfo: typeof o.customerInfo === 'string' ? o.customerInfo.trim() : '',
            note: typeof o.note === 'string' ? o.note.trim() : ''
          }));

        setImageParsedCandidates(normalized);
        setExcludedSoCodes({});

        if (normalized.length === 0) {
          setImageScanNote(
            typeof data?.summary === 'string' && data.summary.trim()
              ? data.summary.trim()
              : 'Không tìm thấy mã phiếu bảo hành (SO) nào trong ảnh này. Hãy dán ảnh chụp bảng danh sách SO có cột Ngày nhận · Hạn trả · Mã SO nhé.'
          );
        } else {
          setImageScanNote(
            normalized.some((item) => item.colorDetected)
              ? `AI đã đọc ${normalized.length} phiếu và tự nhận diện màu trạng thái từ ảnh.`
              : `AI đã đọc ${normalized.length} phiếu từ ảnh. Bạn có thể chọn lại màu trạng thái trước khi lưu.`
          );
        }
      } catch {
        if (requestId !== scanRequestIdRef.current) return;
        setImageScanError(
          'Không kết nối được tới máy chủ quét ảnh. Kiểm tra mạng rồi bấm "Quét lại" nhé.'
        );
      } finally {
        if (requestId === scanRequestIdRef.current) {
          setIsScanningImage(false);
        }
      }
    },
    []
  );

  const handleScanImageBlob = useCallback(
    async (blob: Blob) => {
      onHaptic?.();
      setImageScanError('');
      setImageScanNote('');
      try {
        const prepared = await prepareImageForOcr(blob);
        setImagePreviewUrl(prepared.previewDataUrl);
        setLastScannedPayload({ base64: prepared.base64, mimeType: prepared.mimeType });
        await runImageOcrPayload(prepared.base64, prepared.mimeType, pasteDefaultStatus);
      } catch {
        setImageScanError('Không đọc được tệp ảnh này. Bạn thử chụp hoặc chọn ảnh khác nhé.');
      }
    },
    [onHaptic, pasteDefaultStatus, runImageOcrPayload]
  );

  const clearScannedImage = () => {
    scanRequestIdRef.current += 1;
    setImagePreviewUrl('');
    setLastScannedPayload(null);
    setImageParsedCandidates([]);
    setIsScanningImage(false);
    setImageScanError('');
    setImageScanNote('');
    if (imageInputRef.current) {
      imageInputRef.current.value = '';
    }
  };

  // Allow Ctrl+V / Cmd+V screenshot pasting directly on the Bảo hành SO screen or inside the Paste modal
  useEffect(() => {
    const handleWindowPaste = (e: ClipboardEvent) => {
      if (isEditOpen) return;
      const imageBlob = extractImageBlobFromClipboard(e.clipboardData);
      if (!imageBlob) return;

      const activeTag = document.activeElement?.tagName?.toLowerCase();
      if (!isPasteOpen && (activeTag === 'input' || activeTag === 'textarea')) {
        return;
      }

      e.preventDefault();
      if (!isPasteOpen) {
        setPasteRawText('');
        setPasteRawHtml('');
        setPasteStatusOverrides({});
        setExcludedSoCodes({});
        setPasteSaveMode(orders.length > 0 ? 'merge' : 'replace');
        setIsPasteOpen(true);
      }
      void handleScanImageBlob(imageBlob);
    };

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [isEditOpen, isPasteOpen, orders.length, handleScanImageBlob]);

  const openAddModal = () => {
    onHaptic?.();
    setEditingOrder(null);
    setFormSoCode('SO.679VX.');
    const nowDt = new Date();
    const dueDt = new Date(nowDt.getTime() + 14 * 86400000);
    setFormReceivedAt(formatWarrantyDateTime(nowDt));
    setFormDueAt(formatWarrantyDateTime(dueDt));
    setFormStatus('received');
    setFormCustomerContacted(false);
    setFormDeviceName('');
    setFormCustomerInfo('');
    setFormNote('');
    setIsEditOpen(true);
  };

  const openEditModal = (order: WarrantyOrder) => {
    onHaptic?.();
    setEditingOrder(order);
    setFormSoCode(order.soCode);
    setFormReceivedAt(order.receivedAt);
    setFormDueAt(order.dueAt);
    setFormStatus(order.status);
    setFormCustomerContacted(Boolean(order.customerContacted));
    setFormDeviceName(order.deviceName || '');
    setFormCustomerInfo(order.customerInfo || '');
    setFormNote(order.note || '');
    setIsEditOpen(true);
  };

  const openPasteModal = (autoPickImage = false) => {
    onHaptic?.();
    setPasteRawText('');
    setPasteRawHtml('');
    setPasteStatusOverrides({});
    setExcludedSoCodes({});
    clearScannedImage();
    setPasteSaveMode(orders.length > 0 ? 'merge' : 'replace');
    setIsPasteOpen(true);
    if (autoPickImage) {
      window.setTimeout(() => {
        imageInputRef.current?.click();
      }, 120);
    }
  };

  const handleSubmitEdit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const so = formSoCode.trim().toUpperCase();
    const rec = formReceivedAt.trim();
    const due = formDueAt.trim();
    if (!so || !rec || !due) return;
    onHaptic?.();
    onSaveOrder(
      {
        soCode: so.slice(0, 60),
        receivedAt: rec.slice(0, 30),
        dueAt: due.slice(0, 30),
        status: formStatus,
        customerContacted: formStatus === 'at_shop' ? formCustomerContacted : false,
        deviceName: formDeviceName.trim().slice(0, 120),
        customerInfo: formCustomerInfo.trim().slice(0, 100),
        note: formNote.trim().slice(0, 240)
      },
      editingOrder?.id
    );
    setIsEditOpen(false);
  };

  const handleConfirmImport = () => {
    if (parsedCandidates.length === 0) return;
    onHaptic?.();
    onImportOrders(
      parsedCandidates.map((c) => ({
        soCode: c.soCode,
        receivedAt: c.receivedAt,
        dueAt: c.dueAt,
        status: c.status,
        deviceName: c.deviceName || undefined,
        customerInfo: c.customerInfo || undefined,
        note: c.note || undefined
      })),
      pasteSaveMode
    );
    setIsPasteOpen(false);
    setPasteRawText('');
    setPasteRawHtml('');
    setPasteStatusOverrides({});
    setExcludedSoCodes({});
    clearScannedImage();
  };

  const handleCopyFilteredList = () => {
    if (filteredOrders.length === 0) return;
    onHaptic?.();
    onCopyText(
      formatWarrantyListForCopy(filteredOrders),
      `Đã sao chép ${filteredOrders.length} phiếu bảo hành`
    );
  };

  return (
    <div className="flex flex-col gap-3 sm:gap-4">
      {/* KPI Filter Strip: sleek neutral surfaces, crisp tabular numerals */}
      <div className="grid grid-cols-6 sm:grid-cols-5 gap-2">
        <button
          type="button"
          onClick={() => {
            onHaptic?.();
            setFilterMode('all');
          }}
          className={`col-span-2 sm:col-span-1 rounded-[14px] border px-3 py-2.5 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/40 ${
            filterMode === 'all'
              ? 'border-light-primary/65 dark:border-dark-primary/70 bg-light-primary/[0.08] dark:bg-dark-primary/[0.14]'
              : 'soft-glass-card border-light-outline-variant/75 dark:border-white/[0.08] hover:border-light-primary/40 dark:hover:border-white/[0.16]'
          }`}
        >
          <p className="text-[11px] font-medium text-light-on-surface-variant dark:text-slate-400 truncate">
            Tất cả
          </p>
          <p className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-light-on-surface dark:text-white tabular-nums leading-tight mt-0.5">
            {summary.total}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            onHaptic?.();
            setFilterMode((prev) => (prev === 'at_shop' ? 'all' : 'at_shop'));
          }}
          className={`col-span-2 sm:col-span-1 rounded-[14px] border px-3 py-2.5 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
            filterMode === 'at_shop'
              ? 'border-emerald-500/70 bg-emerald-500/[0.12]'
              : 'soft-glass-card border-light-outline-variant/75 dark:border-white/[0.08] hover:border-emerald-500/45'
          }`}
        >
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 truncate">
            Tại shop
          </p>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <p className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-emerald-700 dark:text-emerald-300 tabular-nums leading-tight">
              {summary.atShop}
            </p>
            {summary.atShop > 0 && (
              <span
                className={`text-[10.5px] font-medium truncate ${
                  summary.atShopUncontacted > 0
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600/80 dark:text-emerald-400/80'
                }`}
              >
                {summary.atShopUncontacted > 0
                  ? `${summary.atShopUncontacted} chưa LH`
                  : 'Đã LH'}
              </span>
            )}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            onHaptic?.();
            setFilterMode((prev) => (prev === 'urgent' ? 'all' : 'urgent'));
          }}
          className={`col-span-2 sm:col-span-1 rounded-[14px] border px-3 py-2.5 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 ${
            filterMode === 'urgent'
              ? 'border-rose-500/70 bg-rose-500/[0.12]'
              : 'soft-glass-card border-light-outline-variant/75 dark:border-white/[0.08] hover:border-rose-500/45'
          }`}
        >
          <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 truncate">
            <span className="sm:hidden">Sắp/Quá hạn</span>
            <span className="hidden sm:inline">Quá hạn / Sắp hạn</span>
          </p>
          <p className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-rose-600 dark:text-rose-400 tabular-nums leading-tight mt-0.5">
            {summary.urgent}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            onHaptic?.();
            setFilterMode((prev) => (prev === 'in_progress' ? 'all' : 'in_progress'));
          }}
          className={`col-span-3 sm:col-span-1 rounded-[14px] border px-3 py-2.5 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/40 ${
            filterMode === 'in_progress'
              ? 'border-amber-500/70 bg-amber-500/[0.12]'
              : 'soft-glass-card border-light-outline-variant/75 dark:border-white/[0.08] hover:border-amber-500/45'
          }`}
        >
          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400 truncate">
            Đang bảo hành
          </p>
          <p className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-amber-700 dark:text-amber-300 tabular-nums leading-tight mt-0.5">
            {summary.inProgress}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            onHaptic?.();
            setFilterMode((prev) =>
              prev === 'returned_to_customer' ? 'all' : 'returned_to_customer'
            );
          }}
          className={`col-span-3 sm:col-span-1 rounded-[14px] border px-3 py-2.5 text-left transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400/40 ${
            filterMode === 'returned_to_customer'
              ? 'border-slate-400/60 bg-slate-500/[0.12]'
              : 'soft-glass-card border-light-outline-variant/75 dark:border-white/[0.08] hover:border-slate-400/45'
          }`}
        >
          <p className="text-[11px] font-medium text-light-on-surface-variant dark:text-slate-400 truncate">
            Đã trả khách
          </p>
          <p className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-light-on-surface dark:text-slate-200 tabular-nums leading-tight mt-0.5">
            {summary.returned}
          </p>
        </button>
      </div>

      {/* Main Card: Clean Toolbar + Segmented Filter Tabs + Order List */}
      <section className="soft-glass-card rounded-[18px] overflow-hidden flex flex-col">
        {/* Action Toolbar: Zero overflow on 360px mobile & desktop */}
        <div className="p-3 sm:p-4 border-b border-light-outline-variant/70 dark:border-white/[0.07] flex flex-col gap-2.5 sm:gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            {/* Search Bar + Compact Secondary Utility Icons (always fits cleanly) */}
            <div className="flex items-center gap-1.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-1 min-w-0 rounded-[11px] bg-light-background/90 dark:bg-[#0D131E] border border-light-outline-variant/85 dark:border-white/[0.09] px-3 h-9.5 focus-within:border-light-primary/60 dark:focus-within:border-dark-primary/70 transition-colors">
                <span
                  className="material-symbols-outlined text-[17px] text-light-on-surface-variant dark:text-slate-400 shrink-0"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm mã SO, tên máy, khách..."
                  aria-label="Tìm phiếu bảo hành"
                  className="w-full bg-transparent border-0 p-0 text-[13px] text-light-on-surface dark:text-white placeholder:text-light-on-surface-variant/70 dark:placeholder:text-slate-500 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Xóa tìm kiếm"
                    className="text-light-on-surface-variant dark:text-slate-400 hover:text-light-on-surface dark:hover:text-white cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[16px]">close</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  onHaptic?.();
                  setShowLegend((prev) => !prev);
                }}
                aria-expanded={showLegend}
                aria-label="Xem quy ước màu ERP"
                title="Quy ước màu ERP"
                className={`inline-flex items-center justify-center w-9.5 h-9.5 rounded-[11px] border transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/40 ${
                  showLegend
                    ? 'border-light-primary/50 bg-light-primary/12 text-light-primary dark:bg-dark-primary/20 dark:text-[#93C5FD]'
                    : 'border-light-outline-variant/85 dark:border-white/[0.09] bg-light-background/60 dark:bg-[#0D131E]/80 text-light-on-surface-variant dark:text-slate-400 hover:text-light-on-surface dark:hover:text-white'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  info
                </span>
              </button>

              {filteredOrders.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopyFilteredList}
                  aria-label="Sao chép danh sách phiếu"
                  title="Sao chép danh sách hiện tại"
                  className="inline-flex items-center justify-center w-9.5 h-9.5 rounded-[11px] border border-light-outline-variant/85 dark:border-white/[0.09] bg-light-background/60 dark:bg-[#0D131E]/80 text-light-on-surface-variant dark:text-slate-400 hover:text-light-primary dark:hover:text-white transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/40"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    content_copy
                  </span>
                </button>
              )}

              {summary.returned > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onHaptic?.();
                    onClearReturned();
                  }}
                  aria-label={`Xóa ${summary.returned} phiếu đã trả khách`}
                  title={`Dọn ${summary.returned} phiếu đã trả khách`}
                  className="inline-flex items-center justify-center w-9.5 h-9.5 rounded-[11px] border border-delete-red/30 text-delete-red hover:bg-delete-red/10 transition-colors shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-delete-red/40"
                >
                  <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                    delete_sweep
                  </span>
                </button>
              )}
            </div>

            {/* Primary Actions: Crisp, evenly balanced, zero clipping */}
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={() => openPasteModal(false)}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 px-3.5 rounded-[11px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12.5px] font-semibold hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/50"
                title="Dán bảng chữ hoặc bấm Ctrl+V ảnh chụp bảng SO"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  content_paste_go
                </span>
                <span className="sm:hidden">Dán SO</span>
                <span className="hidden sm:inline">Dán bảng / ảnh</span>
              </button>

              <button
                type="button"
                onClick={() => openPasteModal(true)}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 px-3.5 rounded-[11px] border border-light-outline-variant/90 dark:border-white/[0.12] bg-light-surface dark:bg-white/[0.05] text-light-on-surface dark:text-slate-100 hover:bg-light-surface-variant/80 dark:hover:bg-white/[0.09] text-[12.5px] font-semibold active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/40"
                title="Chọn ảnh chụp màn hình bảng SO để AI tự đọc mã & trạng thái"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  document_scanner
                </span>
                <span className="sm:hidden">Quét ảnh</span>
                <span className="hidden sm:inline">Quét ảnh SO</span>
              </button>

              <button
                type="button"
                onClick={openAddModal}
                aria-label="Thêm phiếu bảo hành"
                title="Thêm phiếu thủ công"
                className="inline-flex items-center justify-center gap-1 w-9.5 sm:w-auto h-9.5 sm:px-3 rounded-[11px] border border-light-outline-variant/90 dark:border-white/[0.12] bg-light-surface dark:bg-white/[0.05] text-light-on-surface dark:text-slate-100 hover:bg-light-surface-variant/80 dark:hover:bg-white/[0.09] text-[12.5px] font-semibold active:scale-[0.98] transition-all shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/40"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add
                </span>
                <span className="hidden sm:inline">Thêm</span>
              </button>
            </div>
          </div>

          {/* Clean Segmented Stage Filter Tabs (Zero color dots, clean typography) */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                onHaptic?.();
                setFilterMode('all');
              }}
              className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[9px] text-[12px] whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                filterMode === 'all'
                  ? 'bg-light-on-surface text-light-surface dark:bg-white dark:text-[#0E131D] font-semibold'
                  : 'text-light-on-surface-variant dark:text-slate-400 hover:text-light-on-surface dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] font-medium'
              }`}
            >
              <span>Tất cả</span>
              <span className="text-[11px] opacity-70 tabular-nums">{summary.total}</span>
            </button>
            {WARRANTY_STATUS_LIST.map((st) => {
              const active = filterMode === st.key;
              const cnt = summary.byStatus[st.key] || 0;
              return (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => {
                    onHaptic?.();
                    setFilterMode((prev) => (prev === st.key ? 'all' : st.key));
                  }}
                  className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[9px] text-[12px] whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    active
                      ? 'bg-light-on-surface text-light-surface dark:bg-white dark:text-[#0E131D] font-semibold'
                      : 'text-light-on-surface-variant dark:text-slate-400 hover:text-light-on-surface dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] font-medium'
                  }`}
                >
                  <span className="sm:hidden">{MOBILE_STAGE_SHORT_LABEL[st.key]}</span>
                  <span className="hidden sm:inline">{st.shortLabel}</span>
                  {cnt > 0 && (
                    <span className="text-[11px] opacity-70 tabular-nums">{cnt}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Official 6-Color Legend Drawer (only shown when user explicitly taps Info) */}
          {showLegend && (
            <div className="rounded-[12px] border border-light-outline-variant/80 dark:border-white/[0.08] bg-light-background/80 dark:bg-[#0D131E] p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-light-on-surface dark:text-white">
                  Quy ước màu ERP khi quét ảnh (Cột 1 · Cột 2)
                </p>
                <button
                  type="button"
                  onClick={() => setShowLegend(false)}
                  className="text-[11.5px] font-medium text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
                >
                  Đóng
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                {WARRANTY_STATUS_LIST.map((st) => (
                  <div
                    key={`leg-${st.key}`}
                    className="flex items-start gap-2.5 rounded-[9px] border border-light-outline-variant/65 dark:border-white/[0.06] bg-light-surface/90 dark:bg-[#131924] px-2.5 py-2"
                  >
                    <div className="pt-0.5">
                      <ColorPairBadge status={st.key} compact />
                    </div>
                    <div className="min-w-0 flex-1 text-[11.5px] leading-snug">
                      <p className="font-semibold text-light-on-surface dark:text-white">
                        {st.shortLabel}{' '}
                        <span className="font-normal text-light-on-surface-variant dark:text-slate-400">
                          ({st.col1Label} · {st.col2Label})
                        </span>
                      </p>
                      <p className="text-light-on-surface-variant dark:text-slate-400 mt-0.5">
                        {st.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Orders List / ERP Table */}
        {filteredOrders.length === 0 ? (
          <div className="px-4 py-10 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-[14px] bg-light-primary-container/70 dark:bg-dark-primary-container/60 text-light-primary dark:text-dark-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-[24px]" aria-hidden="true">
                build_circle
              </span>
            </div>
            <div className="max-w-[400px]">
              <p className="text-[14px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                {orders.length === 0
                  ? 'Chưa có phiếu bảo hành SO nào'
                  : 'Không tìm thấy phiếu phù hợp bộ lọc'}
              </p>
              <p className="text-[12.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-1 leading-relaxed">
                {orders.length === 0
                  ? 'Copy bảng SO hoặc dán trực tiếp ảnh chụp màn hình (Ctrl+V) / chọn ảnh từ máy — app tự đọc mã SO, ngày hẹn và màu trạng thái.'
                  : 'Thử xóa từ khóa tìm kiếm hoặc chọn bộ lọc "Tất cả phiếu".'}
              </p>
            </div>
            {orders.length === 0 ? (
              <div className="flex flex-wrap items-center justify-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => openPasteModal(true)}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[11px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-semibold hover:opacity-95 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    document_scanner
                  </span>
                  <span>Quét / Dán ảnh SO</span>
                </button>
                <button
                  type="button"
                  onClick={() => openPasteModal(false)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[11px] bg-[#E8F1FF] hover:bg-[#D9E8FF] text-[#0B57D0] border border-[#C7DDFC] dark:bg-[#1B2E4E] dark:text-[#8EC0FF] dark:border-[#2C4978] text-[13px] font-semibold cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    content_paste_go
                  </span>
                  <span>Dán bảng chữ</span>
                </button>
                <button
                  type="button"
                  onClick={openAddModal}
                  className="inline-flex items-center gap-1 h-9 px-3.5 rounded-[11px] bg-light-surface-variant dark:bg-dark-surface-variant text-light-on-surface dark:text-dark-on-surface text-[13px] font-semibold cursor-pointer"
                >
                  <span>+ Thêm thủ công</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setFilterMode('all');
                  setSearchQuery('');
                }}
                className="text-[12.5px] font-semibold text-light-primary dark:text-dark-primary hover:underline cursor-pointer"
              >
                Xem tất cả {orders.length} phiếu
              </button>
            )}
          </div>
        ) : (
          <div className="p-2.5 sm:p-3.5 pb-16 lg:pb-3.5 flex flex-col gap-2">
            {/* Desktop Table Column Header */}
            <div className="hidden lg:grid lg:grid-cols-[minmax(215px,1.15fr)_165px_minmax(285px,1.45fr)_120px] items-center gap-4 px-3.5 py-1.5 text-[12px] font-medium text-light-on-surface-variant dark:text-slate-400 border-b border-light-outline-variant/60 dark:border-white/[0.06]">
              <span>Mã phiếu SO</span>
              <span>Nhận - Hẹn trả</span>
              <span>Trạng thái</span>
              <span className="text-right">Thời hạn</span>
            </div>

            {filteredOrders.map((order) => {
              const meta = WARRANTY_STATUS_MAP[order.status] || WARRANTY_STATUS_MAP.repairing;
              const urgency = getWarrantyUrgency(order, now);
              const extraLine = [order.deviceName, order.customerInfo, order.note]
                .filter(Boolean)
                .join(' · ');
              const compactReceived = formatCompactDateOnly(order.receivedAt);
              const compactDue = formatCompactDateOnly(order.dueAt);
              const fullDateTitle = `Nhận: ${order.receivedAt} • Hẹn trả: ${order.dueAt}`;
              const isReturned = order.status === 'returned_to_customer';
              const isAtShop = order.status === 'at_shop';
              const isContacted = Boolean(order.customerContacted);

              const urgencyTextClass =
                urgency.tone === 'overdue'
                  ? 'text-rose-600 dark:text-rose-400 font-semibold'
                  : urgency.tone === 'soon'
                  ? 'text-amber-700 dark:text-amber-300 font-semibold'
                  : urgency.tone === 'done'
                  ? 'text-slate-500 dark:text-slate-400 font-medium'
                  : 'text-light-on-surface-variant dark:text-slate-400 font-medium';

              return (
                <SwipeableRow
                  key={order.id}
                  rowId={`warranty_${order.id}`}
                  isSwipedOpen={swipedOrderId === `warranty_${order.id}`}
                  onSwipeOpenChange={setSwipedOrderId}
                  onEdit={() => openEditModal(order)}
                  onDelete={() => onDeleteOrder(order.id)}
                  menuTitle={order.soCode}
                  menuDeleteLabel="Xóa phiếu SO"
                  openMenuOnDesktopClick
                  extraMenuItems={[
                    ...(isAtShop && onToggleContacted
                      ? [
                          {
                            label: isContacted
                              ? 'Chuyển về Chưa LH khách'
                              : 'Đánh dấu Đã LH khách',
                            icon: isContacted ? 'phone_missed' : 'check_circle',
                            iconClassName: isContacted
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-emerald-600 dark:text-emerald-400',
                            onClick: () => onToggleContacted(order.id, !isContacted)
                          }
                        ]
                      : []),
                    {
                      label: 'Sao chép mã SO',
                      icon: 'content_copy',
                      iconClassName: 'text-light-primary dark:text-dark-primary',
                      onClick: () => onCopyText(order.soCode, `Đã sao chép ${order.soCode}`),
                      dividerAfter: true
                    }
                  ]}
                  onHaptic={onHaptic}
                  containerClassName={`rounded-[14px] border ${meta.rowBorderClass}`}
                  contentClassName={`px-3.5 py-3 transition-colors md:cursor-pointer ${meta.rowSurfaceClass} ${
                    isReturned ? 'opacity-70' : ''
                  }`}
                >
                  {/* Desktop Row (Clean Linear table feel, zero color dot clutter) */}
                  <div
                    className="hidden lg:grid lg:grid-cols-[minmax(215px,1.15fr)_165px_minmax(285px,1.45fr)_120px] items-center gap-4"
                    title="Bấm chuột trái hoặc chuột phải để Sửa / Xóa phiếu"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onHaptic?.();
                            onCopyText(order.soCode, `Đã sao chép ${order.soCode}`);
                          }}
                          title="Bấm để sao chép mã SO"
                          className="font-mono text-[13.5px] font-semibold tracking-[-0.01em] text-light-on-surface dark:text-white hover:text-light-primary dark:hover:text-dark-primary truncate cursor-pointer transition-colors"
                        >
                          {order.soCode}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onHaptic?.();
                            onCopyText(order.soCode, `Đã sao chép ${order.soCode}`);
                          }}
                          aria-label={`Sao chép mã ${order.soCode}`}
                          className="w-6 h-6 rounded-[7px] inline-flex items-center justify-center text-light-on-surface-variant/75 dark:text-slate-400 hover:text-light-primary dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] shrink-0 cursor-pointer transition-colors"
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            content_copy
                          </span>
                        </button>
                      </div>
                      {extraLine && (
                        <p className="text-[12px] text-light-on-surface-variant dark:text-slate-400 truncate mt-0.5">
                          {extraLine}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0" title={fullDateTitle}>
                      <span className="font-mono text-[12.5px] tabular-nums whitespace-nowrap text-light-on-surface-variant dark:text-slate-400">
                        {compactReceived}
                        <span className="mx-1 opacity-60">-</span>
                        <span
                          className={
                            urgency.isOverdue
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'text-light-on-surface dark:text-slate-200 font-medium'
                          }
                        >
                          {compactDue}
                        </span>
                      </span>
                    </div>

                    <div className="min-w-0 flex items-center gap-2">
                      <div className="relative flex-1 min-w-0">
                        <select
                          value={order.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            onHaptic?.();
                            onChangeStatus(order.id, e.target.value as WarrantyStatus);
                          }}
                          aria-label={`Trạng thái phiếu ${order.soCode}`}
                          className={`w-full appearance-none h-8.5 pl-2.5 pr-7 rounded-[9px] border text-[12px] font-medium focus:outline-none focus:ring-2 focus:ring-light-primary/35 cursor-pointer truncate transition-colors ${meta.badgeClass}`}
                        >
                          {WARRANTY_STATUS_LIST.map((st) => (
                            <option
                              key={st.key}
                              value={st.key}
                              className="bg-light-surface text-light-on-surface dark:bg-[#131924] dark:text-white"
                            >
                              {st.shortLabel}
                            </option>
                          ))}
                        </select>
                        <span
                          className="material-symbols-outlined text-[16px] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-70"
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                      </div>

                      {isAtShop && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onHaptic?.();
                            onToggleContacted?.(order.id, !isContacted);
                          }}
                          title={
                            isContacted
                              ? 'Đã liên hệ khách · Bấm để chuyển về Chưa LH'
                              : 'Chưa liên hệ khách · Bấm để đánh dấu Đã LH'
                          }
                          className={`h-8.5 px-2.5 rounded-[9px] border inline-flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer active:scale-[0.97] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/40 ${
                            isContacted
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/22'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40 hover:bg-amber-500/24'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            {isContacted ? 'check_circle' : 'call'}
                          </span>
                          <span>{isContacted ? 'Đã LH' : 'Chưa LH'}</span>
                        </button>
                      )}
                    </div>

                    <div className="flex justify-end">
                      <span className={`text-[12px] tabular-nums whitespace-nowrap ${urgencyTextClass}`}>
                        {urgency.label}
                      </span>
                    </div>
                  </div>

                  {/* Mobile / Tablet Card (Clean 3-tier rhythm: Full SO + Urgency -> Dates -> Full-width Status + Contact Toggle) */}
                  <div className="flex lg:hidden flex-col gap-2">
                    {/* Row 1: Full SO code + unboxed semantic urgency */}
                    <div className="flex items-baseline justify-between gap-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onHaptic?.();
                          onCopyText(order.soCode, `Đã sao chép ${order.soCode}`);
                        }}
                        className="font-mono text-[13.5px] font-semibold tracking-[-0.01em] text-light-on-surface dark:text-white text-left cursor-pointer active:opacity-75 truncate"
                        title="Bấm để sao chép mã SO"
                      >
                        {order.soCode}
                      </button>
                      <span className={`text-[11.5px] tabular-nums whitespace-nowrap shrink-0 ${urgencyTextClass}`}>
                        {urgency.label}
                      </span>
                    </div>

                    {/* Row 2: Compact dates + optional extra metadata */}
                    <div className="flex items-center gap-2 min-w-0 text-[12px]" title={fullDateTitle}>
                      <span className="font-mono tabular-nums text-light-on-surface-variant dark:text-slate-400 whitespace-nowrap shrink-0">
                        {compactReceived}
                        <span className="mx-1 opacity-60">-</span>
                        <span
                          className={
                            urgency.isOverdue
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
                              : 'text-light-on-surface dark:text-slate-200 font-medium'
                          }
                        >
                          {compactDue}
                        </span>
                      </span>
                      {extraLine && (
                        <>
                          <span className="text-light-on-surface-variant/45 dark:text-slate-600 shrink-0" aria-hidden="true">
                            ·
                          </span>
                          <span className="text-light-on-surface-variant dark:text-slate-400 truncate">
                            {extraLine}
                          </span>
                        </>
                      )}
                    </div>

                    {/* Row 3: Full-width status selector + crisp Chưa LH / Đã LH button (never cramped!) */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <div className="relative flex-1 min-w-0">
                        <select
                          value={order.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            onHaptic?.();
                            onChangeStatus(order.id, e.target.value as WarrantyStatus);
                          }}
                          aria-label={`Trạng thái phiếu ${order.soCode}`}
                          className={`w-full appearance-none h-8.5 pl-2.5 pr-7 rounded-[9px] border text-[12px] font-medium focus:outline-none cursor-pointer truncate ${meta.badgeClass}`}
                        >
                          {WARRANTY_STATUS_LIST.map((st) => (
                            <option
                              key={st.key}
                              value={st.key}
                              className="bg-light-surface text-light-on-surface dark:bg-[#131924] dark:text-white"
                            >
                              {st.shortLabel}
                            </option>
                          ))}
                        </select>
                        <span
                          className="material-symbols-outlined text-[16px] pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 opacity-70"
                          aria-hidden="true"
                        >
                          expand_more
                        </span>
                      </div>

                      {isAtShop && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onHaptic?.();
                            onToggleContacted?.(order.id, !isContacted);
                          }}
                          title={
                            isContacted
                              ? 'Đã liên hệ khách · Bấm để chuyển về Chưa LH'
                              : 'Chưa liên hệ khách · Bấm để đánh dấu Đã LH'
                          }
                          className={`h-8.5 px-3 rounded-[9px] border inline-flex items-center gap-1.5 text-[12px] font-semibold whitespace-nowrap shrink-0 active:scale-[0.97] transition-all cursor-pointer ${
                            isContacted
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/35'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                          }`}
                        >
                          <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                            {isContacted ? 'check_circle' : 'call'}
                          </span>
                          <span>{isContacted ? 'Đã LH' : 'Chưa LH'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                </SwipeableRow>
              );
            })}
          </div>
        )}
      </section>

      {/* PASTE TEXT / IMAGE SCREENSHOT MODAL */}
      <BottomSheetModal
        isOpen={isPasteOpen}
        onClose={() => setIsPasteOpen(false)}
        ariaLabelledBy="paste-warranty-modal-title"
        panelClassName="w-full sm:max-w-[680px] rounded-t-[24px] sm:rounded-[22px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-4 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary"
              aria-hidden="true"
            >
              document_scanner
            </span>
            <h2
              id="paste-warranty-modal-title"
              className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface truncate"
            >
              Dán bảng hoặc ảnh chụp phiếu bảo hành (SO)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsPasteOpen(false)}
            aria-label="Đóng"
            className="w-8 h-8 rounded-[10px] inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex flex-col gap-3.5">
          {/* Image Paste / Upload Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingImage(true);
            }}
            onDragLeave={() => setIsDraggingImage(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingImage(false);
              const file = Array.from(e.dataTransfer.files || []).find((f) =>
                f.type.startsWith('image/')
              );
              if (file) {
                void handleScanImageBlob(file);
              }
            }}
            className={`rounded-[13px] border border-dashed p-3 transition-colors flex flex-col gap-2.5 ${
              isDraggingImage
                ? 'border-light-primary bg-[#E8F1FF]/70 dark:bg-[#1B2E4E]/70'
                : 'border-light-primary/45 dark:border-dark-primary/45 bg-[#F4F8FF]/80 dark:bg-[#131F34]/70'
            }`}
          >
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  void handleScanImageBlob(file);
                }
              }}
            />

            {!imagePreviewUrl ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-[10px] bg-light-primary/12 dark:bg-dark-primary/20 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0">
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      add_photo_alternate
                    </span>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface leading-snug">
                      Dán ảnh chụp màn hình (Ctrl+V) hoặc chọn ảnh từ máy
                    </p>
                    <p className="text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 leading-snug">
                      AI tự đọc ngày nhận, hạn trả, mã SO và nhận diện đúng 6 cặp màu nền trạng thái.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12.5px] font-semibold hover:opacity-95 shrink-0 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    photo_library
                  </span>
                  <span>Chọn ảnh</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface truncate">
                      Ảnh đã dán / chọn
                    </span>
                    {isScanningImage && (
                      <span className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-light-primary dark:text-dark-primary">
                        <span className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin" />
                        Đang đọc phiếu & màu...
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isScanningImage}
                      onClick={() => imageInputRef.current?.click()}
                      className="h-7 px-2.5 rounded-[8px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface text-[11.5px] font-semibold text-light-on-surface dark:text-dark-on-surface hover:border-light-primary disabled:opacity-50 cursor-pointer"
                    >
                      Đổi ảnh
                    </button>
                    {lastScannedPayload && (
                      <button
                        type="button"
                        disabled={isScanningImage}
                        onClick={() =>
                          void runImageOcrPayload(
                            lastScannedPayload.base64,
                            lastScannedPayload.mimeType,
                            pasteDefaultStatus
                          )
                        }
                        className="h-7 px-2.5 rounded-[8px] border border-light-primary/40 bg-[#E8F1FF] dark:bg-[#1B2E4E] text-[11.5px] font-semibold text-light-primary dark:text-[#8EC0FF] disabled:opacity-50 cursor-pointer"
                      >
                        Quét lại
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={clearScannedImage}
                      aria-label="Xóa ảnh"
                      className="w-7 h-7 rounded-[8px] border border-delete-red/30 text-delete-red hover:bg-delete-red/10 inline-flex items-center justify-center cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[15px]">close</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-[10px] overflow-hidden border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface max-h-[175px] flex items-center justify-center">
                  <img
                    src={imagePreviewUrl}
                    alt="Ảnh bảng phiếu bảo hành vừa dán"
                    className="max-h-[175px] w-auto object-contain"
                  />
                </div>

                {imageScanError && (
                  <p className="text-[12px] font-medium text-rose-700 dark:text-rose-300 bg-rose-500/12 border border-rose-500/30 rounded-[9px] px-2.5 py-2 leading-snug">
                    {imageScanError}
                  </p>
                )}

                {!imageScanError && imageScanNote && !isScanningImage && (
                  <p
                    className={`text-[12px] font-medium rounded-[9px] px-2.5 py-2 leading-snug border ${
                      imageParsedCandidates.length > 0
                        ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/12 border-emerald-500/30'
                        : 'text-amber-800 dark:text-amber-200 bg-amber-500/12 border-amber-500/30'
                    }`}
                  >
                    {imageScanNote}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Text / Excel Paste Box */}
          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Hoặc dán chữ copy từ Excel / ERP (cũng có thể Ctrl+V ảnh trực tiếp vào ô này)
            </label>
            <textarea
              value={pasteRawText}
              onChange={(e) => {
                setPasteRawText(e.target.value);
                if (!e.target.value.trim()) setPasteRawHtml('');
              }}
              onPaste={(e) => {
                const imgBlob = extractImageBlobFromClipboard(e.clipboardData);
                if (imgBlob) {
                  e.preventDefault();
                  void handleScanImageBlob(imgBlob);
                  return;
                }
                const html = e.clipboardData.getData('text/html');
                if (html) {
                  setPasteRawHtml(html);
                } else {
                  setPasteRawHtml('');
                }
              }}
              rows={imagePreviewUrl ? 2 : 4}
              placeholder={
                'Ví dụ:\n25/11/26 11:00\t10/12/26 10:56\tSO.679VX.26.11.000012\n14/12/26 08:42\t28/12/26 08:35\tSO.679VX.26.12.000008'
              }
              className="w-full rounded-[12px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background px-3 py-2 font-mono text-[12.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/65 focus:outline-none focus:border-light-primary dark:focus:border-dark-primary resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Trạng thái mặc định (nếu không kèm màu)
              </label>
              <select
                value={pasteDefaultStatus}
                onChange={(e) => setPasteDefaultStatus(e.target.value as WarrantyStatus)}
                className="h-9 px-2.5 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-[12.5px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
              >
                {WARRANTY_STATUS_LIST.map((st) => (
                  <option key={st.key} value={st.key}>
                    {st.shortLabel}
                  </option>
                ))}
              </select>
            </div>

            {orders.length > 0 && (
              <div className="flex flex-col gap-1">
                <label className="text-[11.5px] font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Cách lưu vào danh sách hiện có
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPasteSaveMode('merge')}
                    className={`h-9 px-2 rounded-[10px] border text-[12px] font-semibold transition-colors cursor-pointer ${
                      pasteSaveMode === 'merge'
                        ? 'border-light-primary bg-[#E8F1FF] dark:bg-[#1B2E4E] text-light-primary dark:text-[#8EC0FF]'
                        : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Gộp theo mã SO
                  </button>
                  <button
                    type="button"
                    onClick={() => setPasteSaveMode('replace')}
                    className={`h-9 px-2 rounded-[10px] border text-[12px] font-semibold transition-colors cursor-pointer ${
                      pasteSaveMode === 'replace'
                        ? 'border-delete-red bg-delete-red/12 text-delete-red'
                        : 'border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    Thay thế hết
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Live Preview */}
          {parsedCandidates.length > 0 && (
            <div className="rounded-[12px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background/70 dark:bg-dark-background/60 p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                  Đã nhận diện {parsedCandidates.length} phiếu SO
                </span>
                {parsedCandidates.some((c) => c.colorDetected) && (
                  <span className="text-[11px] font-medium text-light-primary dark:text-dark-primary">
                    Tự nhận diện màu nền
                  </span>
                )}
              </div>
              <div className="max-h-[220px] overflow-y-auto flex flex-col gap-1.5">
                {parsedCandidates.map((item) => {
                  const meta = WARRANTY_STATUS_MAP[item.status] || WARRANTY_STATUS_MAP.repairing;
                  const itemExtra = [item.deviceName, item.customerInfo, item.note]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <div
                      key={item.soCode}
                      className="rounded-[9px] border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface dark:bg-dark-surface px-2.5 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-mono text-[12.5px] font-semibold text-light-on-surface dark:text-white truncate block">
                          {item.soCode}
                        </span>
                        <p className="font-mono text-[11px] text-light-on-surface-variant dark:text-slate-400 mt-0.5 tabular-nums">
                          {formatCompactDateOnly(item.receivedAt)} - {formatCompactDateOnly(item.dueAt)}
                        </p>
                        {itemExtra && (
                          <p className="text-[11px] text-light-on-surface-variant dark:text-dark-on-surface-variant truncate mt-0.5">
                            {itemExtra}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <select
                          value={item.status}
                          onChange={(e) =>
                            setPasteStatusOverrides((prev) => ({
                              ...prev,
                              [item.soCode]: e.target.value as WarrantyStatus
                            }))
                          }
                          className={`h-7 px-2 rounded-[8px] border text-[11px] font-semibold cursor-pointer ${meta.badgeClass}`}
                        >
                          {WARRANTY_STATUS_LIST.map((st) => (
                            <option
                              key={st.key}
                              value={st.key}
                              className="bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface"
                            >
                              {st.shortLabel}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setExcludedSoCodes((prev) => ({ ...prev, [item.soCode]: true }))
                          }
                          aria-label={`Bỏ phiếu ${item.soCode}`}
                          title="Bỏ dòng này"
                          className="w-7 h-7 rounded-[7px] inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-delete-red hover:bg-delete-red/10 cursor-pointer"
                        >
                          <span className="material-symbols-outlined text-[15px]">close</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="px-4 py-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsPasteOpen(false)}
            className="h-9 px-3.5 rounded-[10px] text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={parsedCandidates.length === 0 || isScanningImage}
            onClick={handleConfirmImport}
            className="h-9 px-4 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-semibold hover:opacity-95 disabled:opacity-45 cursor-pointer"
          >
            {isScanningImage
              ? 'Đang quét ảnh...'
              : `Lưu ${parsedCandidates.length > 0 ? `${parsedCandidates.length} phiếu` : ''}`}
          </button>
        </div>
      </BottomSheetModal>

      {/* ADD / EDIT SINGLE ORDER MODAL */}
      <BottomSheetModal
        isOpen={isEditOpen}
        onClose={() => setIsEditOpen(false)}
        asForm
        onSubmit={handleSubmitEdit}
        ariaLabelledBy="edit-warranty-modal-title"
        panelClassName="w-full sm:max-w-[540px] rounded-t-[24px] sm:rounded-[22px] bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="px-4 py-3.5 border-b border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 shrink-0">
          <h2
            id="edit-warranty-modal-title"
            className="text-[15px] font-bold text-light-on-surface dark:text-dark-on-surface"
          >
            {editingOrder ? 'Cập nhật phiếu bảo hành' : 'Thêm phiếu bảo hành mới'}
          </h2>
          <button
            type="button"
            onClick={() => setIsEditOpen(false)}
            aria-label="Đóng"
            className="w-8 h-8 rounded-[10px] inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Mã phiếu SO *
            </label>
            <input
              type="text"
              required
              maxLength={60}
              value={formSoCode}
              onChange={(e) => setFormSoCode(e.target.value)}
              placeholder="VD: SO.679VX.26.12.000013"
              className="h-10 px-3 rounded-[11px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background font-mono text-[13px] font-semibold text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Ngày tiếp nhận *
              </label>
              <input
                type="text"
                required
                maxLength={30}
                value={formReceivedAt}
                onChange={(e) => setFormReceivedAt(e.target.value)}
                placeholder="DD/MM/YY HH:MM"
                className="h-10 px-3 rounded-[11px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
                Ngày hẹn trả *
              </label>
              <input
                type="text"
                required
                maxLength={30}
                value={formDueAt}
                onChange={(e) => setFormDueAt(e.target.value)}
                placeholder="DD/MM/YY HH:MM"
                className="h-10 px-3 rounded-[11px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background font-mono text-[13px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[12px] font-semibold text-light-on-surface dark:text-dark-on-surface">
              Trạng thái bảo hành
            </label>
            <div className="grid grid-cols-1 gap-1.5">
              {WARRANTY_STATUS_LIST.map((st) => {
                const selected = formStatus === st.key;
                return (
                  <button
                    key={st.key}
                    type="button"
                    onClick={() => {
                      onHaptic?.();
                      setFormStatus(st.key);
                      if (st.key !== 'at_shop') {
                        setFormCustomerContacted(false);
                      }
                    }}
                    className={`w-full text-left rounded-[10px] border px-3 py-2 flex items-start gap-2.5 transition-all cursor-pointer ${
                      selected
                        ? `${st.badgeClass} ring-1 ring-current/30`
                        : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-background/70 dark:bg-dark-background/70 hover:border-light-primary/50'
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-[18px] mt-0.5 shrink-0 ${
                        selected
                          ? 'opacity-100'
                          : 'text-light-on-surface-variant/45 dark:text-slate-500'
                      }`}
                      aria-hidden="true"
                    >
                      {selected ? 'check_circle' : 'radio_button_unchecked'}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-semibold leading-tight">
                        {st.shortLabel}
                      </p>
                      <p className="text-[11px] opacity-75 leading-snug mt-0.5">
                        {st.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {formStatus === 'at_shop' && (
            <div className="flex flex-col gap-1.5 rounded-[12px] border border-emerald-500/35 bg-emerald-500/8 p-2.5">
              <label className="text-[12px] font-semibold text-emerald-800 dark:text-emerald-200">
                Tình trạng liên hệ khách nhận máy
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onHaptic?.();
                    setFormCustomerContacted(false);
                  }}
                  className={`h-9 px-3 rounded-[9px] border inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold transition-all cursor-pointer ${
                    !formCustomerContacted
                      ? 'border-amber-500/60 bg-amber-500/20 text-amber-800 dark:text-amber-200 ring-1 ring-amber-500/30'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface/80 dark:bg-dark-surface/80 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    call
                  </span>
                  <span>Chưa LH</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onHaptic?.();
                    setFormCustomerContacted(true);
                  }}
                  className={`h-9 px-3 rounded-[9px] border inline-flex items-center justify-center gap-1.5 text-[12.5px] font-semibold transition-all cursor-pointer ${
                    formCustomerContacted
                      ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 ring-1 ring-emerald-500/30'
                      : 'border-light-outline-variant dark:border-dark-outline-variant bg-light-surface/80 dark:bg-dark-surface/80 text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    check_circle
                  </span>
                  <span>Đã LH</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Tên máy / lỗi (tùy chọn)
              </label>
              <input
                type="text"
                maxLength={120}
                value={formDeviceName}
                onChange={(e) => setFormDeviceName(e.target.value)}
                placeholder="VD: iPhone 15 Pro - sọc màn"
                className="h-9 px-3 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-[12.5px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Khách hàng / SĐT (tùy chọn)
              </label>
              <input
                type="text"
                maxLength={100}
                value={formCustomerInfo}
                onChange={(e) => setFormCustomerInfo(e.target.value)}
                placeholder="VD: Anh Nam - 098..."
                className="h-9 px-3 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-[12.5px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Ghi chú thêm (tùy chọn)
            </label>
            <input
              type="text"
              maxLength={240}
              value={formNote}
              onChange={(e) => setFormNote(e.target.value)}
              placeholder="VD: Đã gọi khách báo chiều qua lấy..."
              className="h-9 px-3 rounded-[10px] border border-light-outline-variant dark:border-dark-outline-variant bg-light-background dark:bg-dark-background text-[12.5px] text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary"
            />
          </div>
        </div>

        <div className="px-4 py-3 border-t border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsEditOpen(false)}
            className="h-9 px-3.5 rounded-[10px] text-[13px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant dark:hover:bg-dark-surface-variant cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="submit"
            className="h-9 px-4 rounded-[10px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[13px] font-semibold hover:opacity-95 cursor-pointer"
          >
            {editingOrder ? 'Lưu thay đổi' : 'Thêm phiếu'}
          </button>
        </div>
      </BottomSheetModal>
    </div>
  );
};
