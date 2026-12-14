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

  const isActive = value > 0 || isEditing;

  return (
    <motion.div
      layout
      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
      className={`inline-flex items-center p-1 rounded-[12px] border transition-colors duration-150 shrink-0 ${
        isActive
          ? 'bg-[#F2F7FF] dark:bg-[#1B2A45]/60 border-[#D6E6FF] dark:border-[#60A5FA]/25'
          : 'bg-transparent border-transparent'
      }`}
    >
      <AnimatePresence initial={false}>
        {isActive && (
          <motion.div
            key="stepper-left"
            initial={{ width: 0, opacity: 0 }}
            animate={{ width: 'auto', opacity: 1 }}
            exit={{ width: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="inline-flex items-center overflow-hidden"
          >
            {/* Minus Button */}
            <motion.button
              type="button"
              aria-label={`Giảm ${label}`}
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.88 }}
              transition={{ type: 'spring', stiffness: 520, damping: 28 }}
              onClick={() => handleStep(-1)}
              className="w-8 h-8 rounded-[8px] flex items-center justify-center bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface shadow-2xs hover:text-delete-red transition-colors duration-150 shrink-0 cursor-pointer"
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
            <div className="relative w-11 h-8 flex items-center justify-center overflow-hidden shrink-0">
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
                      className="text-[15px] font-bold tabular-nums leading-none select-none text-light-primary dark:text-dark-primary"
                    >
                      {value}
                    </motion.span>
                  </AnimatePresence>
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Plus Button (stays stationary on the right edge) */}
      <motion.button
        type="button"
        aria-label={`Tăng ${label}`}
        whileHover={{ scale: 1.04 }}
        whileTap={{ scale: 0.88 }}
        transition={{ type: 'spring', stiffness: 520, damping: 28 }}
        onClick={() => handleStep(1)}
        className={`w-8 h-8 rounded-[8px] border flex items-center justify-center transition-colors duration-150 shrink-0 cursor-pointer ${
          isActive
            ? 'bg-[#DCEAFF] hover:bg-[#CCE0FF] text-[#2563EB] border-[#BDD7FF] dark:bg-[#243E6B] dark:hover:bg-[#2C4B80] dark:text-[#BFDBFE] dark:border-[#60A5FA]/35'
            : 'bg-[#EEF4FF] hover:bg-[#E0ECFF] text-[#3B76E8] border-[#D6E5FF] dark:bg-[#1C2D4A] dark:hover:bg-[#243A5E] dark:text-[#93C5FD] dark:border-[#60A5FA]/25'
        }`}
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
    </motion.div>
  );
};
