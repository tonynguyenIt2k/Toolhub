import React from 'react';
import { motion } from 'motion/react';

const SWITCH_SPRING = {
  type: 'spring' as const,
  stiffness: 420,
  damping: 29,
  mass: 0.88
};

interface ThemeSkySwitchProps {
  isDark: boolean;
  onToggle: () => void;
  /** Compact circular orb mode for collapsed desktop sidebar rail */
  compact?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Animated Day-Sky (Sun + drifting clouds) ↔ Starry-Night (Moon + twinkling stars)
 * lever switch with a compact morphing sky-orb mode for collapsed icon rails.
 */
export const ThemeSkySwitch: React.FC<ThemeSkySwitchProps> = ({
  isDark,
  onToggle,
  compact = false,
  size = 'md',
  className = ''
}) => {
  const label = isDark ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối';

  if (compact) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={isDark}
        aria-label={label}
        title={isDark ? 'Chế độ tối (Bấm để sang sáng)' : 'Chế độ sáng (Bấm để sang tối)'}
        onClick={onToggle}
        className={`relative w-[38px] h-[38px] rounded-full overflow-hidden flex items-center justify-center shrink-0 cursor-pointer transition-transform duration-150 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-1 shadow-sm border ${
          isDark
            ? 'border-indigo-400/35 shadow-indigo-950/50'
            : 'border-sky-300/80 shadow-sky-500/20'
        } ${className}`}
      >
        {/* Day Sky Background */}
        <span
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-br from-[#38BDF8] via-[#60A5FA] to-[#93C5FD] transition-opacity duration-300 ${
            isDark ? 'opacity-0' : 'opacity-100'
          }`}
        />
        {/* Night Sky Background */}
        <span
          aria-hidden="true"
          className={`absolute inset-0 bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#312E81] transition-opacity duration-300 ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Mini Clouds (Day) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 38 38"
          className={`absolute inset-0 w-full h-full pointer-events-none transition-all duration-300 ${
            isDark ? 'opacity-0 translate-y-3' : 'opacity-95 translate-y-0'
          }`}
        >
          <g className="sky-cloud-drift">
            <circle cx="9" cy="31" r="5" fill="#FFFFFF" fillOpacity="0.88" />
            <circle cx="15" cy="32" r="6" fill="#FFFFFF" fillOpacity="0.92" />
            <circle cx="29" cy="31" r="5.5" fill="#FFFFFF" fillOpacity="0.85" />
            <circle cx="23" cy="33" r="5" fill="#FFFFFF" fillOpacity="0.9" />
          </g>
        </svg>

        {/* Mini Twinkling Stars (Night) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 38 38"
          className={`absolute inset-0 w-full h-full pointer-events-none transition-all duration-300 ${
            isDark ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-3'
          }`}
        >
          <path
            d="M9 10L9.7 11.8L11.5 12.5L9.7 13.2L9 15L8.3 13.2L6.5 12.5L8.3 11.8Z"
            fill="#FEF08A"
            className="sky-star-twinkle-1"
          />
          <circle cx="29" cy="11" r="1.2" fill="#E0E7FF" className="sky-star-twinkle-2" />
          <circle cx="27" cy="29" r="1" fill="#C7D2FE" className="sky-star-twinkle-3" />
          <circle cx="10" cy="27" r="0.9" fill="#FEF9C3" className="sky-star-twinkle-2" />
        </svg>

        {/* Morphing Sun ↔ Moon Center Orb */}
        <motion.span
          aria-hidden="true"
          animate={{ rotate: isDark ? 180 : 0, scale: isDark ? 0.96 : 1 }}
          transition={SWITCH_SPRING}
          className="relative z-10 w-[18px] h-[18px] flex items-center justify-center"
        >
          {isDark ? (
            <svg viewBox="0 0 24 24" className="w-full h-full -rotate-180 drop-shadow-[0_0_5px_rgba(226,232,240,0.65)]">
              <path
                d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"
                fill="#F8FAFC"
              />
              <circle cx="11.5" cy="14" r="1.3" fill="#CBD5E1" />
              <circle cx="14.8" cy="16.5" r="0.9" fill="#CBD5E1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-[0_0_6px_rgba(254,240,138,0.9)]">
              <circle cx="12" cy="12" r="5.4" fill="#FEF08A" />
              <circle cx="12" cy="12" r="4.2" fill="#FACC15" />
              <g stroke="#FEF9C3" strokeWidth="1.7" strokeLinecap="round">
                <line x1="12" y1="2.6" x2="12" y2="4.4" />
                <line x1="12" y1="19.6" x2="12" y2="21.4" />
                <line x1="2.6" y1="12" x2="4.4" y2="12" />
                <line x1="19.6" y1="12" x2="21.4" y2="12" />
                <line x1="5.4" y1="5.4" x2="6.7" y2="6.7" />
                <line x1="17.3" y1="17.3" x2="18.6" y2="18.6" />
                <line x1="18.6" y1="5.4" x2="17.3" y2="6.7" />
                <line x1="6.7" y1="17.3" x2="5.4" y2="18.6" />
              </g>
            </svg>
          )}
        </motion.span>
      </button>
    );
  }

  const isSmall = size === 'sm';
  const trackW = isSmall ? 56 : 62;
  const trackH = isSmall ? 28 : 30;
  const knobSize = isSmall ? 22 : 24;
  const pad = 3;
  const travelX = trackW - knobSize - pad * 2;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={label}
      title={isDark ? 'Đang ở chế độ tối' : 'Đang ở chế độ sáng'}
      onClick={onToggle}
      style={{ width: trackW, height: trackH }}
      className={`relative rounded-full overflow-hidden shrink-0 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-1 transition-shadow duration-300 border ${
        isDark
          ? 'border-indigo-400/35 shadow-[inset_0_2px_6px_rgba(2,6,23,0.65),0_2px_8px_rgba(30,27,75,0.35)]'
          : 'border-sky-300/80 shadow-[inset_0_2px_5px_rgba(14,116,144,0.22),0_2px_8px_rgba(56,189,248,0.25)]'
      } ${className}`}
    >
      {/* Day Sky Gradient Layer */}
      <span
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-r from-[#38BDF8] via-[#60A5FA] to-[#93C5FD] transition-opacity duration-300 ${
          isDark ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Night Sky Gradient Layer */}
      <span
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-r from-[#0F172A] via-[#1E1B4B] to-[#312E81] transition-opacity duration-300 ${
          isDark ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Soft Sun Atmospheric Glow (Day) */}
      <span
        aria-hidden="true"
        className={`absolute -left-2 -top-2 w-10 h-10 rounded-full bg-amber-200/35 blur-[4px] pointer-events-none transition-opacity duration-300 ${
          isDark ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Fluffy Layered Clouds (Right side in Day mode) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 62 30"
        className={`absolute inset-0 w-full h-full pointer-events-none transition-all duration-300 ease-out ${
          isDark ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'
        }`}
      >
        {/* Back cloud layer */}
        <g className="sky-cloud-drift-slow" fill="#E0F2FE" fillOpacity="0.65">
          <circle cx="38" cy="24" r="6" />
          <circle cx="46" cy="22" r="7.5" />
          <circle cx="55" cy="24" r="6.5" />
        </g>
        {/* Front bright cloud layer */}
        <g className="sky-cloud-drift" fill="#FFFFFF" fillOpacity="0.94">
          <circle cx="34" cy="27" r="5" />
          <circle cx="42" cy="25.5" r="6.2" />
          <circle cx="50.5" cy="26" r="5.8" />
          <circle cx="58" cy="23.5" r="5.5" />
          {/* Floating upper wispy puff */}
          <ellipse cx="47" cy="11.5" rx="5" ry="2.4" fillOpacity="0.72" />
          <circle cx="45.5" cy="10" r="2.2" fillOpacity="0.78" />
          <circle cx="49" cy="10.4" r="1.8" fillOpacity="0.72" />
        </g>
      </svg>

      {/* Sparkling Stars (Left side in Night mode) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 62 30"
        className={`absolute inset-0 w-full h-full pointer-events-none transition-all duration-300 ease-out ${
          isDark ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-4'
        }`}
      >
        {/* 4-point big star */}
        <path
          d="M12 6.5L13 9.2L15.7 10.2L13 11.2L12 13.9L11 11.2L8.3 10.2L11 9.2Z"
          fill="#FEF08A"
          className="sky-star-twinkle-1"
        />
        {/* 4-point medium star */}
        <path
          d="M23.5 14.5L24.2 16.3L26 17L24.2 17.7L23.5 19.5L22.8 17.7L21 17L22.8 16.3Z"
          fill="#E0E7FF"
          className="sky-star-twinkle-2"
        />
        {/* Tiny star dots */}
        <circle cx="18.5" cy="8.5" r="1.15" fill="#FDE68A" className="sky-star-twinkle-3" />
        <circle cx="9.5" cy="20.5" r="1.05" fill="#C7D2FE" className="sky-star-twinkle-2" />
        <circle cx="16.5" cy="22.5" r="1.3" fill="#FFFFFF" className="sky-star-twinkle-1" />
        <circle cx="28.5" cy="8" r="0.95" fill="#DDD6FE" className="sky-star-twinkle-3" />
      </svg>

      {/* Sliding Sun ↔ Moon Lever Knob */}
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{
          x: isDark ? travelX : 0
        }}
        transition={SWITCH_SPRING}
        style={{
          width: knobSize,
          height: knobSize,
          top: pad,
          left: pad
        }}
        className="absolute rounded-full flex items-center justify-center pointer-events-none"
      >
        {/* Sun Disk */}
        <motion.span
          initial={false}
          animate={{
            opacity: isDark ? 0 : 1,
            scale: isDark ? 0.65 : 1,
            rotate: isDark ? 90 : 0
          }}
          transition={SWITCH_SPRING}
          className="absolute inset-0 rounded-full bg-gradient-to-br from-[#FEF08A] via-[#FACC15] to-[#F59E0B] shadow-[0_0_10px_rgba(250,204,21,0.85),inset_0_1.5px_2px_rgba(255,255,255,0.85)] flex items-center justify-center"
        >
          <span className="w-[54%] h-[54%] rounded-full bg-gradient-to-br from-[#FEF9C3] to-[#FDE047] opacity-90" />
        </motion.span>

        {/* Cratered Moon Disk */}
        <motion.span
          initial={false}
          animate={{
            opacity: isDark ? 1 : 0,
            scale: isDark ? 1 : 0.65,
            rotate: isDark ? 0 : -90
          }}
          transition={SWITCH_SPRING}
          className="absolute inset-0 rounded-full bg-gradient-to-br from-[#F8FAFC] via-[#E2E8F0] to-[#CBD5E1] shadow-[0_0_10px_rgba(226,232,240,0.55),inset_-2px_-2px_4px_rgba(100,116,139,0.45),inset_1px_1px_2px_rgba(255,255,255,0.9)] overflow-hidden"
        >
          <svg viewBox="0 0 24 24" className="w-full h-full">
            <circle cx="9.2" cy="9.5" r="2.7" fill="#94A3B8" fillOpacity="0.45" />
            <circle cx="15.8" cy="14.8" r="2.1" fill="#94A3B8" fillOpacity="0.38" />
            <circle cx="14.5" cy="7.6" r="1.25" fill="#94A3B8" fillOpacity="0.35" />
          </svg>
        </motion.span>
      </motion.span>
    </button>
  );
};

interface FullscreenSwitchProps {
  isFullscreen: boolean;
  onToggle: () => void;
  /** Compact circular icon button mode for collapsed desktop sidebar rail */
  compact?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * Animated Windowed ↔ Fullscreen tactile lever switch with 4 expanding/contracting
 * corner brackets inside a spring-driven slider knob.
 */
export const FullscreenSwitch: React.FC<FullscreenSwitchProps> = ({
  isFullscreen,
  onToggle,
  compact = false,
  size = 'md',
  className = ''
}) => {
  const label = isFullscreen ? 'Thoát chế độ toàn màn hình' : 'Bật chế độ toàn màn hình';

  const renderCornerBrackets = (iconSize: number, strokeClass: string) => (
    <svg
      aria-hidden="true"
      width={iconSize}
      height={iconSize}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={strokeClass}
    >
      {/* Top-Left corner */}
      <motion.path
        d="M4.5 9V4.5H9"
        initial={false}
        animate={
          isFullscreen
            ? { x: 4, y: 4, rotate: 180 }
            : { x: 0, y: 0, rotate: 0 }
        }
        style={{ transformOrigin: '6.75px 6.75px' }}
        transition={SWITCH_SPRING}
      />
      {/* Top-Right corner */}
      <motion.path
        d="M15 4.5H19.5V9"
        initial={false}
        animate={
          isFullscreen
            ? { x: -4, y: 4, rotate: 180 }
            : { x: 0, y: 0, rotate: 0 }
        }
        style={{ transformOrigin: '17.25px 6.75px' }}
        transition={SWITCH_SPRING}
      />
      {/* Bottom-Right corner */}
      <motion.path
        d="M19.5 15V19.5H15"
        initial={false}
        animate={
          isFullscreen
            ? { x: -4, y: -4, rotate: 180 }
            : { x: 0, y: 0, rotate: 0 }
        }
        style={{ transformOrigin: '17.25px 17.25px' }}
        transition={SWITCH_SPRING}
      />
      {/* Bottom-Left corner */}
      <motion.path
        d="M9 19.5H4.5V15"
        initial={false}
        animate={
          isFullscreen
            ? { x: 4, y: -4, rotate: 180 }
            : { x: 0, y: 0, rotate: 0 }
        }
        style={{ transformOrigin: '6.75px 17.25px' }}
        transition={SWITCH_SPRING}
      />
    </svg>
  );

  if (compact) {
    return (
      <button
        type="button"
        role="switch"
        aria-checked={isFullscreen}
        aria-label={label}
        title={isFullscreen ? 'Đang toàn màn hình (Bấm để thu nhỏ)' : 'Bật toàn màn hình'}
        onClick={onToggle}
        className={`relative w-[38px] h-[38px] rounded-full flex items-center justify-center shrink-0 cursor-pointer transition-all duration-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-1 border ${
          isFullscreen
            ? 'bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] text-white border-sky-300/60 shadow-[0_3px_10px_rgba(37,99,235,0.38)]'
            : 'bg-slate-900/[0.05] hover:bg-slate-900/[0.1] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] text-light-on-surface-variant dark:text-dark-on-surface-variant border-slate-900/[0.08] dark:border-white/[0.10]'
        } ${className}`}
      >
        {renderCornerBrackets(17, 'transition-colors duration-200')}
      </button>
    );
  }

  const isSmall = size === 'sm';
  const trackW = isSmall ? 56 : 62;
  const trackH = isSmall ? 28 : 30;
  const knobSize = isSmall ? 22 : 24;
  const pad = 3;
  const travelX = trackW - knobSize - pad * 2;

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isFullscreen}
      aria-label={label}
      title={isFullscreen ? 'Đang toàn màn hình' : 'Đang ở cửa sổ nhỏ'}
      onClick={onToggle}
      style={{ width: trackW, height: trackH }}
      className={`relative rounded-full overflow-hidden shrink-0 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary focus-visible:ring-offset-1 transition-all duration-300 border ${
        isFullscreen
          ? 'border-sky-300/65 shadow-[inset_0_1.5px_5px_rgba(30,58,138,0.28),0_2px_8px_rgba(37,99,235,0.32)]'
          : 'border-slate-300/80 dark:border-white/15 shadow-[inset_0_1.5px_4px_rgba(15,23,42,0.12)] dark:shadow-[inset_0_2px_5px_rgba(0,0,0,0.45)]'
      } ${className}`}
    >
      {/* Windowed Track Background */}
      <span
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-r from-slate-200 via-slate-100 to-slate-200 dark:from-slate-800 dark:via-slate-800/95 dark:to-slate-700 transition-opacity duration-300 ${
          isFullscreen ? 'opacity-0' : 'opacity-100'
        }`}
      />

      {/* Fullscreen Active Gradient Track */}
      <span
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-r from-[#2563EB] via-[#3B82F6] to-[#0EA5E9] transition-opacity duration-300 ${
          isFullscreen ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Miniature Viewport Indicator inside Track */}
      <svg
        aria-hidden="true"
        viewBox="0 0 62 30"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        {/* Compact window hint on right side when OFF */}
        <g
          className={`transition-all duration-300 ${
            isFullscreen ? 'opacity-0 scale-90' : 'opacity-65 scale-100'
          }`}
          style={{ transformOrigin: '44px 15px' }}
        >
          <rect
            x="36"
            y="9"
            width="16"
            height="12"
            rx="2.6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="2.5 2"
            className="text-slate-500 dark:text-slate-400"
          />
        </g>

        {/* Expanded wide screen glow on left side when ON */}
        <g
          className={`transition-all duration-300 ${
            isFullscreen ? 'opacity-90 scale-100' : 'opacity-0 scale-75'
          }`}
          style={{ transformOrigin: '18px 15px' }}
        >
          <rect
            x="8"
            y="8"
            width="20"
            height="14"
            rx="3"
            fill="#FFFFFF"
            fillOpacity="0.22"
            stroke="#FFFFFF"
            strokeOpacity="0.72"
            strokeWidth="1.4"
          />
          <line
            x1="12"
            y1="12"
            x2="24"
            y2="12"
            stroke="#FFFFFF"
            strokeOpacity="0.6"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </g>
      </svg>

      {/* Spring-Driven Slider Knob */}
      <motion.span
        aria-hidden="true"
        initial={false}
        animate={{
          x: isFullscreen ? travelX : 0
        }}
        transition={SWITCH_SPRING}
        style={{
          width: knobSize,
          height: knobSize,
          top: pad,
          left: pad
        }}
        className={`absolute rounded-full flex items-center justify-center pointer-events-none transition-colors duration-200 ${
          isFullscreen
            ? 'bg-white text-[#2563EB] shadow-[0_2px_7px_rgba(15,23,42,0.3)]'
            : 'bg-white dark:bg-slate-200 text-slate-700 shadow-[0_1.5px_5px_rgba(15,23,42,0.22)]'
        }`}
      >
        {renderCornerBrackets(isSmall ? 12 : 13, 'shrink-0')}
      </motion.span>
    </button>
  );
};

interface MinimalDownloadIconProps {
  size?: number;
  downloading?: boolean;
  className?: string;
}

/**
 * Minimal animated download icon:
 * - Subtle arrow-bounce + tray-catch on parent `.group:hover` or self `:hover`
 * - Smooth vertical falling arrow loop when `downloading` is true
 * - GPU compositor-only (`transform`, `opacity`) and respects `prefers-reduced-motion`
 */
export const MinimalDownloadIcon: React.FC<MinimalDownloadIconProps> = ({
  size = 16,
  downloading = false,
  className = ''
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.15"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={`dl-minimal-icon shrink-0 overflow-visible ${
      downloading ? 'dl-minimal-downloading' : ''
    } ${className}`}
  >
    <g className="dl-minimal-arrow">
      <path d="M12 4.2v10.2" />
      <path d="M8.2 10.9L12 14.7l3.8-3.8" />
    </g>
    <g className="dl-minimal-tray">
      <path d="M4.8 16.4v1.4a2 2 0 0 0 2 2h10.4a2 2 0 0 0 2-2v-1.4" />
    </g>
  </svg>
);
