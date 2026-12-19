import React, { useEffect, useState } from 'react';
import {
  INSPIRATIONAL_QUOTES,
  buildWelcomeSpokenText,
  getDailyQuoteIndex,
  getNextQuoteIndex,
  getTimeBasedGreeting
} from '../utils/inspirationalQuotes';
import { speakVietnameseWelcome, stopVietnameseAlert } from '../utils/voiceAlert';

interface DailyGreetingCardProps {
  userDisplayName?: string | null;
  todayLabel: string;
  todayShiftSummary?: string;
  onCopyText: (text: string, toastMsg: string) => void;
  onHaptic: () => void;
}

export const DailyGreetingCard: React.FC<DailyGreetingCardProps> = ({
  userDisplayName,
  todayLabel,
  todayShiftSummary,
  onCopyText,
  onHaptic
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [quoteIdx, setQuoteIdx] = useState<number>(() => getDailyQuoteIndex(new Date()));
  const [isSwapping, setIsSwapping] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Refresh greeting clock every 5 minutes so morning -> noon -> afternoon -> evening stays live
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const greeting = getTimeBasedGreeting(now, userDisplayName);
  const quote = INSPIRATIONAL_QUOTES[quoteIdx] || INSPIRATIONAL_QUOTES[0];

  const handleToggleSpeak = () => {
    onHaptic();
    if (isSpeaking) {
      setIsSpeaking(false);
      void stopVietnameseAlert();
      return;
    }
    const spokenText = buildWelcomeSpokenText({
      greeting,
      todayLabel,
      todayShiftSummary,
      quote
    });
    setIsSpeaking(true);
    void speakVietnameseWelcome(spokenText, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false)
    }).then((status) => {
      if (status !== 'spoken') {
        setIsSpeaking(false);
      }
    });
  };

  const handleShuffleQuote = () => {
    onHaptic();
    setIsSwapping(true);
    window.setTimeout(() => {
      setQuoteIdx((prev) => getNextQuoteIndex(prev));
      setIsSwapping(false);
    }, 110);
  };

  const handleCopyQuote = () => {
    onHaptic();
    onCopyText(`“${quote.text}” — ${quote.author}`, 'Đã sao chép câu nói truyền cảm hứng');
  };

  return (
    <section
      aria-label="Lời chào và cảm hứng hôm nay"
      className="soft-glass-card rounded-[20px] p-4 sm:px-5 sm:py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 lg:gap-6"
    >
      {/* Left: Time-aware Vietnamese Greeting */}
      <div className="flex items-start gap-3 min-w-0 lg:max-w-[46%]">
        <div className="w-10 h-10 rounded-[13px] bg-light-primary-container/80 dark:bg-dark-primary-container/80 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0 mt-0.5">
          <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
            {greeting.icon}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
            <h1 className="text-[16px] sm:text-[18px] font-bold tracking-[-0.25px] text-light-on-surface dark:text-dark-on-surface leading-snug">
              {greeting.headline}
            </h1>
            <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {todayLabel}
              {todayShiftSummary ? ` · ${todayShiftSummary}` : ''}
            </span>
          </div>
          <p className="text-[12.5px] sm:text-[13px] text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5 leading-relaxed">
            {greeting.subline}
          </p>
        </div>
      </div>

      {/* Subtle Divider on Desktop / Hairline on Mobile */}
      <div
        aria-hidden="true"
        className="h-px w-full lg:h-11 lg:w-px bg-light-outline-variant/80 dark:bg-dark-outline-variant/80 shrink-0"
      />

      {/* Right: Inspirational Quote + Speak, Shuffle & Copy Controls */}
      <div className="flex items-start justify-between gap-3 min-w-0 flex-1">
        <div
          className={`min-w-0 flex-1 transition-all duration-150 ${
            isSwapping ? 'opacity-0 translate-y-0.5' : 'opacity-100 translate-y-0'
          }`}
        >
          <p className="text-[13px] sm:text-[13.5px] font-medium text-light-on-surface dark:text-dark-on-surface leading-relaxed">
            “{quote.text}”
          </p>
          <div className="flex items-center gap-1.5 mt-1 text-[11.5px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
            <span className="font-medium text-light-primary dark:text-dark-primary">
              {quote.author}
            </span>
            <span aria-hidden="true">·</span>
            <span>{quote.topic}</span>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0 mt-0.5">
          <button
            type="button"
            onClick={handleToggleSpeak}
            title={isSpeaking ? 'Dừng đọc lời chào' : 'Phát lời chào mừng'}
            aria-label={isSpeaking ? 'Dừng đọc lời chào' : 'Phát lời chào mừng bằng giọng nói'}
            className={`w-8 h-8 rounded-[10px] inline-flex items-center justify-center active:scale-[0.95] transition-all cursor-pointer ${
              isSpeaking
                ? 'text-light-primary dark:text-dark-primary bg-light-primary-container/80 dark:bg-dark-primary-container/70'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isSpeaking ? 'stop_circle' : 'volume_up'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleShuffleQuote}
            title="Đổi câu nói khác"
            aria-label="Đổi câu nói truyền cảm hứng khác"
            className="w-8 h-8 rounded-[10px] inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80 active:scale-[0.95] transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              autorenew
            </span>
          </button>
          <button
            type="button"
            onClick={handleCopyQuote}
            title="Sao chép câu nói"
            aria-label="Sao chép câu nói truyền cảm hứng"
            className="w-8 h-8 rounded-[10px] inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80 active:scale-[0.95] transition-all cursor-pointer"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              content_copy
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
