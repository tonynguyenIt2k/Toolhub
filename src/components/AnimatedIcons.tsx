import React from 'react';
import { motion } from 'motion/react';

interface IconProps {
  className?: string;
  size?: number;
  active?: boolean;
}

export const AnimatedBoltIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    whileHover={{ scale: 1.12, rotate: -6 }}
    transition={{ type: 'spring', stiffness: 450, damping: 20 }}
    aria-hidden="true"
  >
    <motion.path
      d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"
      fill="currentColor"
      fillOpacity="0.18"
      initial={{ pathLength: 0.85 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.45, ease: 'easeOut' }}
    />
  </motion.svg>
);

export const AnimatedGaugeIcon: React.FC<IconProps & { pulseKey?: number }> = ({
  className = '',
  size = 19,
  pulseKey = 0
}) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    whileHover={{ scale: 1.08 }}
    aria-hidden="true"
  >
    <path d="M3.34 19a10 10 0 1 1 17.32 0" />
    <motion.path
      key={pulseKey}
      d="M12 14l4-4"
      style={{ originX: '12px', originY: '14px' }}
      initial={pulseKey > 0 ? { rotate: -35 } : { rotate: -20 }}
      animate={{ rotate: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 18 }}
    />
    <circle cx="12" cy="14" r="1.6" fill="currentColor" stroke="none" />
  </motion.svg>
);

export const AnimatedCheckCircleIcon: React.FC<IconProps & { pulseKey?: number }> = ({
  className = '',
  size = 19,
  pulseKey = 0
}) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    whileHover={{ scale: 1.08 }}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" />
    <motion.path
      key={pulseKey}
      d="M8.5 12.5l2.3 2.3 4.8-5.2"
      initial={{ pathLength: 0, opacity: 0.4 }}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
    />
  </motion.svg>
);

export const AnimatedCalendarIcon: React.FC<IconProps> = ({ className = '', size = 19 }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    whileHover={{ y: -1, scale: 1.06 }}
    transition={{ type: 'spring', stiffness: 420, damping: 20 }}
    aria-hidden="true"
  >
    <rect x="3" y="4.5" width="18" height="16.5" rx="3" />
    <path d="M8 2.5v3.5" />
    <path d="M16 2.5v3.5" />
    <path d="M3 10h18" />
    <motion.rect
      x="8"
      y="13.5"
      width="3.2"
      height="3.2"
      rx="0.8"
      fill="currentColor"
      stroke="none"
      initial={{ scale: 0.6, opacity: 0.5 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 360, damping: 18 }}
    />
  </motion.svg>
);

export const AnimatedChecklistIcon: React.FC<IconProps> = ({ className = '', size = 19 }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    whileHover={{ scale: 1.07 }}
    aria-hidden="true"
  >
    <motion.path
      d="M4 7l2 2 3.5-3.5"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
    />
    <path d="M13 7h7" />
    <motion.path
      d="M4 15l2 2 3.5-3.5"
      initial={{ pathLength: 0 }}
      animate={{ pathLength: 1 }}
      transition={{ duration: 0.3, delay: 0.1, ease: 'easeOut' }}
    />
    <path d="M13 15h7" />
  </motion.svg>
);

export const AnimatedCopyIcon: React.FC<IconProps & { copied?: boolean }> = ({
  className = '',
  size = 15,
  copied = false
}) => (
  <motion.svg
    key={copied ? 'copied' : 'copy'}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    initial={{ scale: 0.75, opacity: 0.6 }}
    animate={{ scale: 1, opacity: 1 }}
    transition={{ type: 'spring', stiffness: 500, damping: 24 }}
    aria-hidden="true"
  >
    {copied ? (
      <motion.path
        d="M5 13l4.2 4.2L19 7.5"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.24, ease: 'easeOut' }}
      />
    ) : (
      <>
        <rect x="9" y="9" width="11" height="11" rx="2.2" />
        <path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5V4.5A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" />
      </>
    )}
  </motion.svg>
);

export const AnimatedPasteIcon: React.FC<IconProps> = ({ className = '', size = 16 }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    whileHover={{ y: -1 }}
    transition={{ type: 'spring', stiffness: 450, damping: 20 }}
    aria-hidden="true"
  >
    <rect x="8" y="2.5" width="8" height="3.5" rx="1" />
    <path d="M16 4h2a2 2 0 0 1 2 2v13.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
    <path d="M9 12h6" />
    <path d="M9 16h4" />
  </motion.svg>
);

export const AnimatedArrowRightIcon: React.FC<IconProps> = ({ className = '', size = 18 }) => (
  <motion.svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.1"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5 12h14" />
    <path d="M13 6l6 6-6 6" />
  </motion.svg>
);

export const AnimatedThemeIcon: React.FC<{ isDark: boolean; size?: number; className?: string }> = ({
  isDark,
  size = 18,
  className = ''
}) => (
  <motion.svg
    key={isDark ? 'sun' : 'moon'}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    initial={{ rotate: -65, scale: 0.65, opacity: 0 }}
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
  kind: 'tools' | 'dashboard' | 'reports' | 'pinned' | 'settings';
  active?: boolean;
  size?: number;
  className?: string;
}> = ({ kind, active = false, size = 18, className = '' }) => {
  const animProps = {
    animate: active ? { scale: [0.88, 1.08, 1] } : { scale: 1 },
    transition: { duration: 0.24, ease: [0.16, 1, 0.3, 1] as const }
  };

  if (kind === 'tools') {
    return (
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        {...animProps}
        aria-hidden="true"
      >
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.16 : 0} />
        <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
        <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.16 : 0} />
      </motion.svg>
    );
  }

  if (kind === 'dashboard') {
    return (
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        {...animProps}
        aria-hidden="true"
      >
        <rect x="3.5" y="3.5" width="7.5" height="10" rx="2" fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.16 : 0} />
        <rect x="13.5" y="3.5" width="7" height="6" rx="2" />
        <rect x="13.5" y="12" width="7" height="8.5" rx="2" fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.16 : 0} />
        <rect x="3.5" y="16" width="7.5" height="4.5" rx="1.6" />
      </motion.svg>
    );
  }

  if (kind === 'reports') {
    return (
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        {...animProps}
        aria-hidden="true"
      >
        <rect x="4.5" y="3.5" width="15" height="17" rx="2.5" fill={active ? 'currentColor' : 'none'} fillOpacity={active ? 0.12 : 0} />
        <path d="M8.5 9h7" />
        <path d="M8.5 13h7" />
        <path d="M8.5 17h4.5" />
      </motion.svg>
    );
  }

  if (kind === 'pinned') {
    return (
      <motion.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.2 : 0}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        {...animProps}
        aria-hidden="true"
      >
        <path d="M12 20.5s-7.5-4.7-9.2-9.2C1.6 8 3.8 4.5 7.4 4.5c2 0 3.5 1.1 4.6 2.6 1.1-1.5 2.6-2.6 4.6-2.6 3.6 0 5.8 3.5 4.6 6.8-1.7 4.5-9.2 9.2-9.2 9.2z" />
      </motion.svg>
    );
  }

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      animate={active ? { rotate: 45 } : { rotate: 0 }}
      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09c-.66 0-1.25.4-1.51 1z" />
    </motion.svg>
  );
};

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
