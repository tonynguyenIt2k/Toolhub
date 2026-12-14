import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';

export const FLATICON_ANIMATED_IDS = {
  lightning: '17904762',
  tools: '8761648',
  dashboard: '16046069',
  reports: '19013039',
  pinned: '17904789',
  settings: '8121259',
  sun: '17643267',
  moon: '17643295',
  calendar: '16104380',
  check: '19009714',
  speedometer: '8721040',
  clock: '17518046',
  checklist: '17907870',
  copy: '11677427',
  clipboard: '11677637',
  bell: '11186843',
  arrowRight: '6844383',
  files: '17904583'
} as const;

export type FlaticonIconName = keyof typeof FLATICON_ANIMATED_IDS;

function getFlaticonUrls(iconId: string) {
  const prefix = iconId.slice(0, -3);
  return {
    gif: `https://cdn-icons-gif.flaticon.com/128/${prefix}/${iconId}.gif`,
    png: `https://cdn-icons-png.flaticon.com/128/${prefix}/${iconId}.png`
  };
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}

interface FlaticonAnimatedIconProps {
  name: FlaticonIconName;
  size?: number;
  className?: string;
  /** 'always' plays the Flaticon GIF continuously; 'interactive' plays when active or hovered */
  playMode?: 'always' | 'interactive';
  active?: boolean;
  /** 'surface' blends on light cards & adds a crisp light squircle in dark mode; 'badge' always sits inside a clean light pill (great on colored primary buttons) */
  tone?: 'surface' | 'badge';
}

export const FlaticonAnimatedIcon: React.FC<FlaticonAnimatedIconProps> = ({
  name,
  size = 22,
  className = '',
  playMode = 'always',
  active = false,
  tone = 'surface'
}) => {
  const [hovered, setHovered] = useState(false);
  const [gifFailed, setGifFailed] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  const iconId = FLATICON_ANIMATED_IDS[name];
  const { gif, png } = getFlaticonUrls(iconId);

  const shouldAnimate =
    !reducedMotion &&
    !gifFailed &&
    (playMode === 'always' || active || hovered);

  const src = shouldAnimate ? gif : png;

  if (tone === 'badge') {
    const boxSize = Math.max(size + 4, 20);
    return (
      <span
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{ width: boxSize, height: boxSize }}
        className={`inline-flex items-center justify-center rounded-[7px] bg-white/95 p-[2px] shadow-2xs shrink-0 overflow-hidden select-none ${className}`}
        aria-hidden="true"
      >
        <img
          src={src}
          alt=""
          width={size}
          height={size}
          loading="eager"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            if (shouldAnimate) setGifFailed(true);
          }}
          className="w-full h-full object-contain mix-blend-multiply"
        />
      </span>
    );
  }

  return (
    <span
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden select-none transition-transform duration-150 ${
        shouldAnimate
          ? 'rounded-[6px] dark:bg-white/95 dark:p-[2px] dark:rounded-[7px]'
          : 'rounded-[6px] dark:bg-white/90 dark:p-[2px] dark:rounded-[7px]'
      } ${className}`}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        width={size}
        height={size}
        loading="eager"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => {
          if (shouldAnimate) setGifFailed(true);
        }}
        className={`w-full h-full object-contain ${
          shouldAnimate ? 'mix-blend-multiply' : ''
        }`}
      />
    </span>
  );
};

interface IconProps {
  className?: string;
  size?: number;
  active?: boolean;
}

export const AnimatedBoltIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <FlaticonAnimatedIcon
    name="lightning"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedGaugeIcon: React.FC<IconProps & { pulseKey?: number }> = ({
  className = '',
  size = 24
}) => (
  <FlaticonAnimatedIcon
    name="speedometer"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedClockIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <FlaticonAnimatedIcon
    name="clock"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedCheckCircleIcon: React.FC<IconProps & { pulseKey?: number }> = ({
  className = '',
  size = 24
}) => (
  <FlaticonAnimatedIcon
    name="check"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedCalendarIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <FlaticonAnimatedIcon
    name="calendar"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedChecklistIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <FlaticonAnimatedIcon
    name="checklist"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedReportIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <FlaticonAnimatedIcon
    name="reports"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedFilesIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <FlaticonAnimatedIcon
    name="files"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedBellIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <FlaticonAnimatedIcon
    name="bell"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedCopyIcon: React.FC<IconProps & { copied?: boolean; onSolidBg?: boolean }> = ({
  className = '',
  size = 16,
  copied = false,
  onSolidBg = true
}) => (
  <FlaticonAnimatedIcon
    name={copied ? 'check' : 'copy'}
    size={size}
    playMode="always"
    tone={onSolidBg ? 'badge' : 'surface'}
    className={className}
  />
);

export const AnimatedPasteIcon: React.FC<IconProps & { onSolidBg?: boolean }> = ({
  className = '',
  size = 16,
  onSolidBg = true
}) => (
  <FlaticonAnimatedIcon
    name="clipboard"
    size={size}
    playMode="always"
    tone={onSolidBg ? 'badge' : 'surface'}
    className={className}
  />
);

export const AnimatedArrowRightIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <FlaticonAnimatedIcon
    name="arrowRight"
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedThemeIcon: React.FC<{ isDark: boolean; size?: number; className?: string }> = ({
  isDark,
  size = 20,
  className = ''
}) => (
  <FlaticonAnimatedIcon
    name={isDark ? 'sun' : 'moon'}
    size={size}
    playMode="always"
    tone="surface"
    className={className}
  />
);

export const AnimatedNavIcon: React.FC<{
  kind: 'tools' | 'dashboard' | 'reports' | 'pinned' | 'settings';
  active?: boolean;
  hovered?: boolean;
  size?: number;
  className?: string;
}> = ({ kind, active = false, hovered = false, size = 20, className = '' }) => (
  <FlaticonAnimatedIcon
    name={kind}
    size={size}
    playMode="interactive"
    active={active || hovered}
    tone="surface"
    className={className}
  />
);

export const AnimatedPlusIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    className={className}
    whileHover={{ rotate: 90 }}
    transition={{ type: 'spring', stiffness: 420, damping: 20 }}
    aria-hidden="true"
  >
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </motion.svg>
);
