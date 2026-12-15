import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface BottomSheetModalProps {
  isOpen?: boolean;
  onClose: () => void;
  role?: 'dialog' | 'alertdialog';
  ariaLabelledBy?: string;
  ariaLabel?: string;
  zIndexClass?: string;
  desktopAlign?: 'center' | 'top';
  panelClassName?: string;
  asForm?: boolean;
  onSubmit?: (e: React.FormEvent<HTMLFormElement>) => void;
  children: React.ReactNode;
}

interface MobileViewportState {
  isMobile: boolean;
  top: number;
  height: number;
  keyboardOpen: boolean;
  usesVisualOffset: boolean;
}

const getInitialViewportState = (): MobileViewportState => {
  if (typeof window === 'undefined') {
    return {
      isMobile: false,
      top: 0,
      height: 800,
      keyboardOpen: false,
      usesVisualOffset: false
    };
  }
  const vv = window.visualViewport;
  const height = vv ? Math.round(vv.height) : window.innerHeight;
  const top = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;
  return {
    isMobile: window.innerWidth < 640,
    top,
    height,
    keyboardOpen: false,
    usesVisualOffset: false
  };
};

export const BottomSheetModal: React.FC<BottomSheetModalProps> = ({
  isOpen = true,
  onClose,
  role = 'dialog',
  ariaLabelledBy,
  ariaLabel,
  zIndexClass = 'z-50',
  desktopAlign = 'center',
  panelClassName = 'sm:max-w-lg md:max-w-[600px] max-h-[90vh] overflow-y-auto soft-glass-scroll p-5 pb-[max(20px,env(safe-area-inset-bottom))] sm:p-6 flex flex-col gap-4',
  asForm = false,
  onSubmit,
  children
}) => {
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isDismissing, setIsDismissing] = useState(false);
  const [viewport, setViewport] = useState<MobileViewportState>(getInitialViewportState);

  const dragStartYRef = useRef<number | null>(null);
  const dragStartTimeRef = useRef<number>(0);
  const activePointerIdRef = useRef<number | null>(null);
  const dismissTimerRef = useRef<number | null>(null);
  const maxHeightSeenRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerHeight : 800
  );
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setDragY(0);
      setIsDragging(false);
      setIsDismissing(false);
      dragStartYRef.current = null;
      activePointerIdRef.current = null;
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (dismissTimerRef.current !== null) {
        window.clearTimeout(dismissTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;

    const initialH = window.visualViewport
      ? Math.max(window.innerHeight, Math.round(window.visualViewport.height))
      : window.innerHeight;
    maxHeightSeenRef.current = Math.max(maxHeightSeenRef.current, initialH);

    const updateViewport = () => {
      const vv = window.visualViewport;
      const isMobile = window.innerWidth < 640;
      const layoutHeight = window.innerHeight;
      const vvHeight = vv ? Math.round(vv.height) : layoutHeight;
      const vvTop = vv ? Math.max(0, Math.round(vv.offsetTop)) : 0;

      if (vvHeight > maxHeightSeenRef.current) {
        maxHeightSeenRef.current = vvHeight;
      }

      const visualDiff = layoutHeight - (vvHeight + vvTop);
      const shrinkFromMax = maxHeightSeenRef.current - vvHeight;
      const keyboardOpen = isMobile && (visualDiff > 80 || shrinkFromMax > 130);
      const usesVisualOffset = isMobile && (visualDiff > 40 || vvTop > 2);

      setViewport({
        isMobile,
        top: vvTop,
        height: vvHeight,
        keyboardOpen,
        usesVisualOffset
      });
    };

    updateViewport();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', updateViewport);
    vv?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);

    return () => {
      vv?.removeEventListener('resize', updateViewport);
      vv?.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const panel = panelRef.current;
    if (!panel) return;

    const timers: number[] = [];
    const handleFocusIn = (e: FocusEvent) => {
      if (window.innerWidth >= 640) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const tag = target.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;

      const scrollTargetIntoView = () => {
        try {
          target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        } catch {
          // ignore
        }
      };

      timers.push(window.setTimeout(scrollTargetIntoView, 120));
      timers.push(window.setTimeout(scrollTargetIntoView, 320));
    };

    panel.addEventListener('focusin', handleFocusIn);
    return () => {
      panel.removeEventListener('focusin', handleFocusIn);
      timers.forEach((id) => window.clearTimeout(id));
    };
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

  if (!isOpen) return null;

  const triggerSlideOutClose = () => {
    setIsDragging(false);
    setIsDismissing(true);
    setDragY(typeof window !== 'undefined' ? window.innerHeight : 600);
    if (dismissTimerRef.current !== null) {
      window.clearTimeout(dismissTimerRef.current);
    }
    dismissTimerRef.current = window.setTimeout(() => {
      dismissTimerRef.current = null;
      onClose();
    }, 170);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isDismissing) return;
    activePointerIdRef.current = e.pointerId;
    dragStartYRef.current = e.clientY;
    dragStartTimeRef.current = Date.now();
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if pointer capture unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || dragStartYRef.current === null) return;
    const deltaY = e.clientY - dragStartYRef.current;
    setDragY(deltaY > 0 ? deltaY : 0);
  };

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerIdRef.current !== e.pointerId || dragStartYRef.current === null) return;
    const deltaY = Math.max(0, e.clientY - dragStartYRef.current);
    const elapsed = Math.max(1, Date.now() - dragStartTimeRef.current);
    const velocity = deltaY / elapsed;

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    activePointerIdRef.current = null;
    dragStartYRef.current = null;

    if (deltaY >= 70 || (deltaY >= 26 && velocity >= 0.38)) {
      triggerSlideOutClose();
    } else {
      setIsDragging(false);
      setDragY(0);
    }
  };

  const scrimOpacity = isDismissing
    ? 0
    : dragY > 0
    ? Math.max(0.18, 1 - dragY / 360)
    : 1;

  const alignmentClass =
    desktopAlign === 'top'
      ? 'items-end sm:items-start justify-center p-0 sm:pt-14 sm:px-4 sm:pb-6'
      : 'items-end sm:items-center justify-center p-0 sm:p-4';

  const containerStyle: React.CSSProperties | undefined =
    viewport.isMobile && viewport.usesVisualOffset
      ? {
          top: `${viewport.top}px`,
          height: `${viewport.height}px`,
          bottom: 'auto'
        }
      : undefined;

  const mobileMaxHeightStyle: React.CSSProperties = viewport.isMobile
    ? {
        maxHeight: `${Math.max(180, viewport.height - (viewport.keyboardOpen ? 10 : 24))}px`,
        ...(viewport.keyboardOpen ? { paddingBottom: '12px' } : {})
      }
    : {};

  const panelStyle: React.CSSProperties = {
    ...mobileMaxHeightStyle,
    ...(dragY > 0 || isDismissing
      ? {
          transform: `translateY(${dragY}px)`,
          transition: isDragging
            ? 'none'
            : isDismissing
            ? 'transform 170ms cubic-bezier(0.4, 0, 1, 1)'
            : 'transform 220ms cubic-bezier(0.2, 0, 0, 1)'
        }
      : {
          transition: isDragging ? 'none' : 'transform 220ms cubic-bezier(0.2, 0, 0, 1)'
        })
  };

  const dragHandle = (
    <div
      role="button"
      tabIndex={-1}
      aria-label="Gạt xuống để đóng"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      className="sm:hidden w-full pt-2.5 pb-2 -mt-1 flex items-center justify-center touch-none select-none cursor-grab active:cursor-grabbing shrink-0"
    >
      <span
        className={`h-1.5 rounded-full transition-all duration-150 ${
          isDragging
            ? 'w-12 bg-light-primary/70 dark:bg-dark-primary/80'
            : 'w-10 bg-light-outline/45 dark:bg-white/25'
        }`}
      />
    </div>
  );

  const sharedPanelClasses = `soft-glass-modal relative z-10 w-full rounded-t-[26px] sm:rounded-[26px] overscroll-contain animate-sheet-up sm:animate-fade-in ${panelClassName}`;

  const content = (
    <div
      style={containerStyle}
      className={`fixed inset-0 ${zIndexClass} flex ${alignmentClass}`}
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        style={{
          opacity: scrimOpacity,
          transition: isDragging ? 'none' : 'opacity 180ms ease-out'
        }}
        className="soft-glass-scrim fixed inset-0"
      />
      {asForm ? (
        <form
          ref={(el) => {
            panelRef.current = el;
          }}
          onSubmit={onSubmit}
          role={role}
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
          style={panelStyle}
          className={sharedPanelClasses}
        >
          {dragHandle}
          {children}
        </form>
      ) : (
        <div
          ref={(el) => {
            panelRef.current = el;
          }}
          role={role}
          aria-modal="true"
          aria-labelledby={ariaLabelledBy}
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
          style={panelStyle}
          className={sharedPanelClasses}
        >
          {dragHandle}
          {children}
        </div>
      )}
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
};
