import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';

interface StepperControlProps {
  label: string;
  value: number;
  onChange: (nextVal: number) => void;
  onHaptic?: () => void;
}

export const StepperControl: React.FC<StepperControlProps> = ({
  label,
  value,
  onChange,
  onHaptic
}) => {
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const [plusPulse, setPlusPulse] = useState(0);
  const [minusPulse, setMinusPulse] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isEditing) {
      setDraft(String(value));
    }
  }, [value, isEditing]);

  useEffect(() => {
    if (isEditing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [isEditing]);

  const handleStep = (delta: 1 | -1) => {
    const next = Math.max(0, Math.min(9999, value + delta));
    if (next === value) return;
    setDirection(delta);
    if (delta > 0) {
      setPlusPulse((n) => n + 1);
    } else {
      setMinusPulse((n) => n + 1);
    }
    onHaptic?.();
    onChange(next);
  };

  const commitDraft = () => {
    const parsed = parseInt(draft, 10);
    const next = Number.isNaN(parsed) || parsed < 0 ? 0 : Math.min(9999, parsed);
    if (next !== value) {
      setDirection(next > value ? 1 : -1);
      onChange(next);
    }
    setDraft(String(next));
    setIsEditing(false);
  };

  return (
    <div
      className={`inline-flex items-center p-1 rounded-[12px] border transition-colors duration-150 shrink-0 ${
        value > 0
          ? 'bg-light-primary-container/55 dark:bg-dark-primary-container/40 border-light-primary/25 dark:border-dark-primary/30'
          : 'bg-light-surface-variant/80 dark:bg-dark-surface-variant/80 border-light-outline-variant/80 dark:border-dark-outline-variant'
      }`}
    >
      {/* Minus Button */}
      <motion.button
        type="button"
        aria-label={`Giảm ${label}`}
        disabled={value <= 0}
        whileHover={value > 0 ? { scale: 1.04 } : undefined}
        whileTap={value > 0 ? { scale: 0.88 } : undefined}
        transition={{ type: 'spring', stiffness: 520, damping: 28 }}
        onClick={() => handleStep(-1)}
        className={`w-8 h-8 rounded-[8px] flex items-center justify-center transition-colors duration-150 cursor-pointer ${
          value > 0
            ? 'bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-2xs hover:text-delete-red'
            : 'bg-transparent text-light-outline dark:text-dark-outline opacity-45 cursor-not-allowed'
        }`}
      >
        <motion.svg
          key={minusPulse}
          initial={minusPulse > 0 ? { scaleX: 0.65 } : false}
          animate={{ scaleX: 1 }}
          transition={{ type: 'spring', stiffness: 600, damping: 24 }}
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M5 12h14" />
        </motion.svg>
      </motion.button>

      {/* Center Animated Value Display / Direct Tap-to-Edit */}
      <div className="relative w-11 h-8 flex items-center justify-center overflow-hidden">
        {isEditing ? (
          <input
            ref={inputRef}
            type="number"
            min={0}
            max={9999}
            inputMode="numeric"
            aria-label={label}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitDraft}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitDraft();
              if (e.key === 'Escape') {
                setDraft(String(value));
                setIsEditing(false);
              }
            }}
            className="no-number-spin w-full h-full bg-light-surface dark:bg-dark-surface rounded-[7px] text-center text-[14px] font-bold tabular-nums text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary/40 dark:focus:ring-dark-primary/40"
          />
        ) : (
          <button
            type="button"
            aria-label={`Nhập số cho ${label}, hiện tại ${value}`}
            title="Chạm để nhập số trực tiếp"
            onClick={() => setIsEditing(true)}
            className="w-full h-full flex items-center justify-center rounded-[7px] hover:bg-light-surface/60 dark:hover:bg-dark-surface/50 transition-colors cursor-text"
          >
            <AnimatePresence mode="popLayout" initial={false} custom={direction}>
              <motion.span
                key={value}
                custom={direction}
                initial={{ y: direction > 0 ? 12 : -12, opacity: 0, scale: 0.86 }}
                animate={{ y: 0, opacity: 1, scale: 1 }}
                exit={{ y: direction > 0 ? -12 : 12, opacity: 0, scale: 0.86 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className={`text-[15px] font-bold tabular-nums leading-none select-none ${
                  value > 0
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                }`}
              >
                {value}
              </motion.span>
            </AnimatePresence>
          </button>
        )}
      </div>

      {/* Plus Button */}
      <motion.button
        type="button"
        aria-label={`Tăng ${label}`}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.88 }}
        transition={{ type: 'spring', stiffness: 520, damping: 28 }}
        onClick={() => handleStep(1)}
        className="w-8 h-8 rounded-[8px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-2xs flex items-center justify-center hover:opacity-95 cursor-pointer"
      >
        <motion.svg
          key={plusPulse}
          initial={plusPulse > 0 ? { rotate: -90, scale: 0.7 } : false}
          animate={{ rotate: 0, scale: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 22 }}
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14" />
          <path d="M5 12h14" />
        </motion.svg>
      </motion.button>
    </div>
  );
};
