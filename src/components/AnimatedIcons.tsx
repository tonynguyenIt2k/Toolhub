import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';

export const LORDICON_CODES = {
  brand: 'fwkrbvja',      // wired-outline-409-tool (v2)
  tools: 'eouimtlu',      // system-regular-24-view-1 (v2)
  dashboard: 'cnpvyndp',  // system-regular-41-home (v2)
  reports: 'lyrrgrsl',    // system-regular-14-article
  pinned: 'jjoolpwc',     // wired-outline-20-love-heart
  settings: 'lecprnjb',   // system-regular-63-settings-cog
  calendar: 'abfverha',   // system-regular-23-calendar
  checklist: 'vdjwmfqs',  // system-regular-17-assignment
  check: 'cgzlioyf',      // 37-approve-checked-simple-outline
  analytics: 'whrxobsb',  // system-regular-10-analytics
  clock: 'qvyppzqz',      // wired-outline-45-clock-time
  copy: 'wzwygmng',       // 56-document-outline
  clipboard: 'vdjwmfqs',  // system-regular-17-assignment
  files: 'ghhwiltn',      // 245-edit-document-outline
  bell: 'vspbqszr',       // system-regular-46-notification-bell
  arrowRight: 'vduvxizq', // system-regular-161-trending-flat
  plus: 'zrkkrrpl',       // 49-plus-circle-outline
  study: 'zyzoecaw',      // system-regular-19-book (v2)
  events: 'abfverha'      // system-regular-23-calendar
} as const;

export type LordiconName = keyof typeof LORDICON_CODES;
export type LordiconTone = 'accent' | 'muted' | 'on-primary' | 'success';
export type LordiconTrigger =
  | 'hover'
  | 'click'
  | 'loop'
  | 'loop-on-hover'
  | 'morph'
  | 'in';

function useIsDarkTheme(): boolean {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const update = () => setIsDark(root.classList.contains('dark'));
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  return isDark;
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

function getLordiconColors(tone: LordiconTone, isDark: boolean): string {
  switch (tone) {
    case 'on-primary':
      return isDark
        ? 'primary:#0b1320,secondary:#1e3a8a'
        : 'primary:#ffffff,secondary:#dbeafe';
    case 'success':
      return isDark
        ? 'primary:#34d399,secondary:#34d399'
        : 'primary:#10b981,secondary:#10b981';
    case 'muted':
      return isDark
        ? 'primary:#9ba3b4,secondary:#7ab3ff'
        : 'primary:#5f6b7a,secondary:#005ac1';
    case 'accent':
    default:
      return isDark
        ? 'primary:#7ab3ff,secondary:#93c5fd'
        : 'primary:#005ac1,secondary:#3b82f6';
  }
}

interface LordIconProps {
  name: LordiconName;
  size?: number;
  tone?: LordiconTone;
  trigger?: LordiconTrigger;
  target?: string;
  delay?: number;
  stroke?: 'light' | 'regular' | 'bold';
  className?: string;
  replayKey?: string | number;
}

export const LordIcon: React.FC<LordIconProps> = ({
  name,
  size = 22,
  tone = 'accent',
  trigger = 'hover',
  target,
  delay,
  stroke = 'bold',
  className = '',
  replayKey
}) => {
  const isDark = useIsDarkTheme();
  const reducedMotion = usePrefersReducedMotion();

  const code = LORDICON_CODES[name];
  const src = `https://cdn.lordicon.com/${code}.json`;
  const colors = getLordiconColors(tone, isDark);
  const effectiveTrigger = reducedMotion && trigger === 'loop' ? 'hover' : trigger;

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 leading-none ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {React.createElement('lord-icon', {
        key: `${code}-${replayKey ?? 'static'}`,
        src,
        trigger: effectiveTrigger,
        target,
        delay: delay ? String(delay) : undefined,
        stroke,
        colors,
        style: { width: `${size}px`, height: `${size}px`, display: 'block' }
      })}
    </span>
  );
};

interface IconProps {
  className?: string;
  size?: number;
  active?: boolean;
}

export const AnimatedBoltIcon: React.FC<IconProps> = ({ className = '', size = 20 }) => (
  <LordIcon
    name="brand"
    size={size}
    tone="on-primary"
    trigger="hover"
    target="button"
    stroke="bold"
    className={className}
  />
);

export const AnimatedGaugeIcon: React.FC<IconProps & { pulseKey?: number }> = ({
  className = '',
  size = 24,
  pulseKey = 0
}) => (
  <LordIcon
    name="analytics"
    size={size}
    tone="accent"
    trigger={pulseKey > 0 ? 'in' : 'hover'}
    replayKey={pulseKey}
    stroke="bold"
    className={className}
  />
);

export const AnimatedClockIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <LordIcon
    name="clock"
    size={size}
    tone="accent"
    trigger="loop"
    delay={2800}
    stroke="bold"
    className={className}
  />
);

export const AnimatedCheckCircleIcon: React.FC<IconProps & { pulseKey?: number }> = ({
  className = '',
  size = 24,
  pulseKey = 0
}) => (
  <LordIcon
    name="check"
    size={size}
    tone="accent"
    trigger={pulseKey > 0 ? 'in' : 'hover'}
    replayKey={pulseKey}
    stroke="bold"
    className={className}
  />
);

export const AnimatedCalendarIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <LordIcon
    name="calendar"
    size={size}
    tone="accent"
    trigger="hover"
    stroke="bold"
    className={className}
  />
);

export const AnimatedStudyIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <LordIcon
    name="study"
    size={size}
    tone="accent"
    trigger="hover"
    stroke="bold"
    className={className}
  />
);

export const AnimatedChecklistIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <LordIcon
    name="checklist"
    size={size}
    tone="accent"
    trigger="hover"
    stroke="bold"
    className={className}
  />
);

export const AnimatedReportIcon: React.FC<IconProps> = ({ className = '', size = 24 }) => (
  <LordIcon
    name="reports"
    size={size}
    tone="accent"
    trigger="hover"
    target="button"
    stroke="bold"
    className={className}
  />
);

export const AnimatedFilesIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <LordIcon
    name="files"
    size={size}
    tone="accent"
    trigger="hover"
    stroke="bold"
    className={className}
  />
);

export const AnimatedBellIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <LordIcon
    name="bell"
    size={size}
    tone="accent"
    trigger="loop"
    delay={2600}
    stroke="bold"
    className={className}
  />
);

export const AnimatedCopyIcon: React.FC<IconProps & { copied?: boolean; onSolidBg?: boolean }> = ({
  className = '',
  size = 18,
  copied = false,
  onSolidBg = true
}) => (
  <LordIcon
    name={copied ? 'check' : 'copy'}
    size={size}
    tone={onSolidBg ? 'on-primary' : copied ? 'success' : 'accent'}
    trigger={copied ? 'in' : 'hover'}
    target="button"
    replayKey={copied ? 'copied' : 'idle'}
    stroke="bold"
    className={className}
  />
);

export const AnimatedPasteIcon: React.FC<IconProps & { onSolidBg?: boolean }> = ({
  className = '',
  size = 18,
  onSolidBg = true
}) => (
  <LordIcon
    name="clipboard"
    size={size}
    tone={onSolidBg ? 'on-primary' : 'accent'}
    trigger="hover"
    target="button"
    stroke="bold"
    className={className}
  />
);

export const AnimatedArrowRightIcon: React.FC<IconProps> = ({ className = '', size = 22 }) => (
  <LordIcon
    name="arrowRight"
    size={size}
    tone="accent"
    trigger="hover"
    target="button"
    stroke="bold"
    className={className}
  />
);

export const AnimatedThemeIcon: React.FC<{ isDark: boolean; size?: number; className?: string }> = ({
  isDark,
  size = 19,
  className = ''
}) => (
  <motion.svg
    key={isDark ? 'sun' : 'moon'}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    initial={{ rotate: -70, scale: 0.6, opacity: 0 }}
    animate={{ rotate: 0, scale: 1, opacity: 1 }}
    transition={{ type: 'spring', stiffness: 420, damping: 22 }}
    aria-hidden="true"
  >
    {isDark ? (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2" />
        <path d="M12 20v2" />
        <path d="M4.93 4.93l1.41 1.41" />
        <path d="M17.66 17.66l1.41 1.41" />
        <path d="M2 12h2" />
        <path d="M20 12h2" />
        <path d="M6.34 17.66l-1.41 1.41" />
        <path d="M19.07 4.93l-1.41 1.41" />
      </>
    ) : (
      <path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z" />
    )}
  </motion.svg>
);

export const AnimatedNavIcon: React.FC<{
  kind: 'tools' | 'dashboard' | 'study' | 'events' | 'reports' | 'pinned' | 'settings';
  active?: boolean;
  hovered?: boolean;
  size?: number;
  className?: string;
}> = ({ kind, active = false, size = 20, className = '' }) => (
  <LordIcon
    name={kind}
    size={size}
    tone={active ? 'accent' : 'muted'}
    trigger="hover"
    target="button"
    stroke="bold"
    className={className}
  />
);

export const AnimatedPlusIcon: React.FC<IconProps & { onSolidBg?: boolean }> = ({
  className = '',
  size = 15
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.7"
    strokeLinecap="round"
    className={`shrink-0 transition-transform duration-200 ease-out group-hover:rotate-90 ${className}`}
    aria-hidden="true"
  >
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </svg>
);
