import React, { useEffect, useState } from 'react';
import {
  INSPIRATIONAL_QUOTES,
  buildWelcomeSpokenText,
  getDailyQuoteIndex,
  getNextQuoteIndex,
  getTimeBasedGreeting,
  resolveEffectiveSalutation
} from '../utils/inspirationalQuotes';
import { speakVietnameseWelcome, stopVietnameseAlert } from '../utils/voiceAlert';
import {
  VIETNAM_CITIES,
  WeatherLocation,
  WeatherSnapshot,
  WeatherTone,
  searchCitiesVi
} from '../utils/weatherService';
import {
  getLunarDateFromDate,
  getVietnameseHolidaysForDate
} from '../utils/vietnameseLunar';

interface DailyGreetingCardProps {
  userDisplayName?: string | null;
  preferredName?: string;
  onSavePreferredName?: (name: string) => void;
  todayLabel: string;
  todayShiftSummary?: string;
  weather?: WeatherSnapshot | null;
  weatherLoading?: boolean;
  weatherLocation?: WeatherLocation;
  onSelectWeatherLocation?: (loc: WeatherLocation) => void;
  onDetectGpsLocation?: () => Promise<void> | void;
  onRefreshWeather?: () => void;
  onCopyText: (text: string, toastMsg: string) => void;
  onHaptic: () => void;
}

const WEATHER_TONE_BADGE: Record<WeatherTone, string> = {
  cold: 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30',
  cool: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 border-cyan-500/30',
  pleasant:
    'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
  warm: 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/30',
  hot: 'bg-orange-500/15 text-orange-800 dark:text-orange-300 border-orange-500/30',
  rain: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30'
};

export const DailyGreetingCard: React.FC<DailyGreetingCardProps> = ({
  userDisplayName,
  preferredName = '',
  onSavePreferredName,
  todayLabel,
  todayShiftSummary,
  weather,
  weatherLoading = false,
  weatherLocation,
  onSelectWeatherLocation,
  onDetectGpsLocation,
  onRefreshWeather,
  onCopyText,
  onHaptic
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const [quoteIdx, setQuoteIdx] = useState<number>(() => getDailyQuoteIndex(new Date()));
  const [isSwapping, setIsSwapping] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Inline salutation editor state
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(preferredName);

  // Inline location picker state
  const [isLocationPickerOpen, setIsLocationPickerOpen] = useState(false);
  const [cityQuery, setCityQuery] = useState('');
  const [searchResults, setSearchResults] = useState<WeatherLocation[]>([]);
  const [isSearchingCity, setIsSearchingCity] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);

  useEffect(() => {
    if (!isEditingName) {
      setNameDraft(preferredName);
    }
  }, [preferredName, isEditingName]);

  // Refresh greeting clock every 5 minutes so morning -> noon -> afternoon -> evening stays live
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 5 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Debounced Open-Meteo geocoding search
  useEffect(() => {
    const trimmed = cityQuery.trim();
    if (!isLocationPickerOpen || trimmed.length < 2) {
      setSearchResults([]);
      setIsSearchingCity(false);
      return;
    }
    let cancelled = false;
    setIsSearchingCity(true);
    const timer = window.setTimeout(() => {
      void searchCitiesVi(trimmed)
        .then((res) => {
          if (!cancelled) setSearchResults(res);
        })
        .catch(() => {
          if (!cancelled) setSearchResults([]);
        })
        .finally(() => {
          if (!cancelled) setIsSearchingCity(false);
        });
    }, 280);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cityQuery, isLocationPickerOpen]);

  const effectiveSalutation = resolveEffectiveSalutation(preferredName, userDisplayName);
  const greeting = getTimeBasedGreeting(now, effectiveSalutation, true);
  const quote = INSPIRATIONAL_QUOTES[quoteIdx] || INSPIRATIONAL_QUOTES[0];
  const todayLunar = getLunarDateFromDate(now);
  const todayHolidays = getVietnameseHolidaysForDate(now, todayLunar);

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
      weatherSpokenSummary: weather?.spokenSummary,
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

  const handlePickLocation = (loc: WeatherLocation) => {
    onHaptic();
    onSelectWeatherLocation?.(loc);
    setIsLocationPickerOpen(false);
    setCityQuery('');
    setSearchResults([]);
  };

  const handleDetectGps = async () => {
    if (!onDetectGpsLocation || isDetectingGps) return;
    onHaptic();
    setIsDetectingGps(true);
    try {
      await onDetectGpsLocation();
      setIsLocationPickerOpen(false);
    } finally {
      setIsDetectingGps(false);
    }
  };

  const weatherBadgeStyle = weather
    ? WEATHER_TONE_BADGE[weather.tone]
    : WEATHER_TONE_BADGE.pleasant;

  return (
    <section
      aria-label="Lời chào, thời tiết và cảm hứng hôm nay"
      className="soft-glass-card rounded-[20px] p-4 sm:px-5 sm:py-4 flex flex-col gap-3.5"
    >
      {/* Top Row: Greeting & Inspirational Quote */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 lg:gap-6">
        {/* Left: Time-aware Vietnamese Greeting */}
        <div className="flex items-start gap-3 min-w-0 lg:max-w-[46%]">
          <div className="w-10 h-10 rounded-[13px] bg-light-primary-container/80 dark:bg-dark-primary-container/80 text-light-primary dark:text-dark-primary flex items-center justify-center shrink-0 mt-0.5">
            <span className="material-symbols-outlined text-[21px]" aria-hidden="true">
              {greeting.icon}
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5">
              <div className="inline-flex items-center gap-1 min-w-0">
                <h1 className="text-[16px] sm:text-[18px] font-bold tracking-[-0.25px] text-light-on-surface dark:text-dark-on-surface leading-snug">
                  {greeting.headline}
                </h1>
                {onSavePreferredName && (
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic();
                      setNameDraft(preferredName);
                      setIsEditingName((prev) => !prev);
                    }}
                    title="Sửa tên xưng hô"
                    aria-label="Sửa tên xưng hô"
                    className={`w-6 h-6 rounded-[7px] inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                      isEditingName
                        ? 'text-light-primary dark:text-dark-primary bg-light-primary-container/75 dark:bg-dark-primary-container/70'
                        : 'text-light-on-surface-variant/75 dark:text-dark-on-surface-variant/75 hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-variant/70 dark:hover:bg-dark-surface-variant/70'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      edit
                    </span>
                  </button>
                )}
              </div>
              <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {todayLabel}
                {' · '}
                <span
                  className="text-amber-800/90 dark:text-amber-300/90 font-medium"
                  title={todayLunar.fullLabel}
                >
                  {todayLunar.compactDateLabel}
                </span>
                {todayShiftSummary ? ` · ${todayShiftSummary}` : ''}
              </span>
            </div>
            {todayHolidays.length > 0 && (
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {todayHolidays.map((hol) => (
                  <span
                    key={hol.id}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[7px] border text-[11px] font-semibold ${
                      hol.isPublicHoliday
                        ? 'border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300'
                        : 'border-orange-500/30 bg-orange-500/10 text-orange-700 dark:text-orange-300'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      celebration
                    </span>
                    <span>{hol.name}</span>
                  </span>
                ))}
              </div>
            )}
            {isEditingName && onSavePreferredName && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onHaptic();
                  onSavePreferredName(nameDraft.trim().slice(0, 40));
                  setIsEditingName(false);
                }}
                className="mt-1.5 flex items-center gap-1.5 flex-wrap"
              >
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={40}
                  autoFocus
                  placeholder="VD: Anh Hùng, Sếp, Hùng..."
                  aria-label="Tên xưng hô mong muốn"
                  className="h-8 min-w-[150px] flex-1 max-w-[220px] px-2.5 rounded-[9px] bg-light-surface/90 dark:bg-dark-surface/90 border border-light-outline-variant dark:border-dark-outline-variant text-[12.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/65 focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
                <button
                  type="submit"
                  className="h-8 px-2.5 rounded-[9px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-medium hover:opacity-95 active:scale-[0.97] transition-all cursor-pointer shrink-0"
                >
                  Lưu
                </button>
                {preferredName && (
                  <button
                    type="button"
                    onClick={() => {
                      onHaptic();
                      onSavePreferredName('');
                      setNameDraft('');
                      setIsEditingName(false);
                    }}
                    className="h-8 px-2 rounded-[9px] bg-light-surface-variant/85 dark:bg-dark-surface-variant/85 text-[11.5px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors cursor-pointer shrink-0"
                  >
                    Mặc định
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(preferredName);
                    setIsEditingName(false);
                  }}
                  aria-label="Hủy sửa tên xưng hô"
                  className="h-8 w-8 rounded-[9px] inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-variant/70 dark:hover:bg-dark-surface-variant/70 transition-colors cursor-pointer shrink-0"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </form>
            )}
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
              title={isSpeaking ? 'Dừng đọc lời chào' : 'Phát lời chào và thời tiết'}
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
      </div>

      {/* Bottom Weather & Outfit/Rain Advice Strip */}
      <div className="border-t border-light-outline-variant/65 dark:border-dark-outline-variant/65 pt-3 flex flex-col gap-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          {/* Weather Metrics + Location Selector Trigger */}
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[12px] border text-[13px] font-bold tabular-nums shrink-0 ${weatherBadgeStyle}`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {weather ? weather.icon : 'partly_cloudy_day'}
              </span>
              <span>{weather ? `${weather.temperature}°C` : '--°C'}</span>
              {weather && (
                <span className="text-[11.5px] font-medium opacity-90">
                  · {weather.conditionLabel}
                </span>
              )}
            </div>

            {weather && (weather.isRainingNow || weather.maxRainProbNext6h >= 25) && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[10px] text-[11.5px] font-medium bg-indigo-500/12 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25 tabular-nums shrink-0">
                <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                  umbrella
                </span>
                {weather.isRainingNow
                  ? 'Đang mưa'
                  : `Mưa ${weather.maxRainProbNext6h}%`}
              </span>
            )}

            <button
              type="button"
              onClick={() => {
                onHaptic();
                setIsLocationPickerOpen((prev) => !prev);
              }}
              aria-expanded={isLocationPickerOpen}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-[10px] text-[12px] font-medium text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface hover:bg-light-surface-variant/75 dark:hover:bg-dark-surface-variant/75 transition-colors cursor-pointer"
              title="Đổi khu vực thời tiết"
            >
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                location_on
              </span>
              <span className="max-w-[150px] truncate">
                {weather?.locationName || weatherLocation?.name || 'Hà Nội'}
              </span>
              <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                {isLocationPickerOpen ? 'expand_less' : 'expand_more'}
              </span>
            </button>
          </div>

          {/* Friendly Clothing / Umbrella Advice + Refresh */}
          <div className="flex items-start sm:items-center justify-between sm:justify-end gap-2 min-w-0 flex-1">
            <p className="text-[12.5px] leading-snug text-light-on-surface dark:text-dark-on-surface sm:text-right">
              {weather
                ? weather.adviceText
                : weatherLoading
                  ? 'Đang cập nhật thời tiết khu vực của bạn...'
                  : 'Chạm nút làm mới để xem dự báo thời tiết và gợi ý trang phục.'}
            </p>
            {onRefreshWeather && (
              <button
                type="button"
                onClick={() => {
                  onHaptic();
                  onRefreshWeather();
                }}
                disabled={weatherLoading}
                title="Cập nhật thời tiết"
                aria-label="Cập nhật thời tiết ngay"
                className="w-7 h-7 rounded-[9px] inline-flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-primary dark:hover:text-dark-primary hover:bg-light-surface-variant/80 dark:hover:bg-dark-surface-variant/80 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                <span
                  className={`material-symbols-outlined text-[16px] ${
                    weatherLoading ? 'animate-spin' : ''
                  }`}
                  aria-hidden="true"
                >
                  refresh
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Inline Weather Location Picker */}
        {isLocationPickerOpen && (
          <div className="rounded-[14px] border border-light-outline-variant/80 dark:border-dark-outline-variant/80 bg-light-surface/75 dark:bg-dark-surface/75 p-3 flex flex-col gap-2.5">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="flex items-center flex-1 gap-2 rounded-[11px] bg-light-background/90 dark:bg-dark-background/90 border border-light-outline-variant dark:border-dark-outline-variant px-2.5 py-1.5">
                <span
                  className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="text"
                  value={cityQuery}
                  onChange={(e) => setCityQuery(e.target.value)}
                  placeholder="Tìm tỉnh / thành phố (VD: Hải Dương, Thanh Hóa...)"
                  className="w-full bg-transparent border-0 p-0 text-[12.5px] text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant dark:placeholder:text-dark-on-surface-variant focus:outline-none"
                />
                {cityQuery && (
                  <button
                    type="button"
                    onClick={() => setCityQuery('')}
                    aria-label="Xóa từ khóa"
                    className="text-light-on-surface-variant dark:text-dark-on-surface-variant cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-[15px]">close</span>
                  </button>
                )}
              </div>

              {onDetectGpsLocation && (
                <button
                  type="button"
                  onClick={handleDetectGps}
                  disabled={isDetectingGps}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[11px] bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary text-[12px] font-semibold shrink-0 hover:opacity-95 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
                >
                  <span
                    className={`material-symbols-outlined text-[15px] ${
                      isDetectingGps ? 'animate-spin' : ''
                    }`}
                    aria-hidden="true"
                  >
                    {isDetectingGps ? 'progress_activity' : 'my_location'}
                  </span>
                  <span>{isDetectingGps ? 'Đang định vị...' : 'Dùng vị trí GPS'}</span>
                </button>
              )}
            </div>

            {cityQuery.trim().length >= 2 ? (
              <div className="flex flex-wrap gap-1.5">
                {isSearchingCity ? (
                  <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Đang tìm khu vực...
                  </span>
                ) : searchResults.length > 0 ? (
                  searchResults.map((loc) => (
                    <button
                      key={`${loc.name}-${loc.lat}-${loc.lon}`}
                      type="button"
                      onClick={() => handlePickLocation(loc)}
                      className="px-2.5 py-1 rounded-[9px] text-[12px] font-medium bg-light-surface-variant/85 dark:bg-dark-surface-variant/85 text-light-on-surface dark:text-dark-on-surface hover:bg-light-primary-container dark:hover:bg-dark-primary-container hover:text-light-primary dark:hover:text-dark-primary transition-colors cursor-pointer"
                    >
                      {loc.name}
                    </button>
                  ))
                ) : (
                  <span className="text-[12px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    Không tìm thấy khu vực phù hợp.
                  </span>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {VIETNAM_CITIES.map((city) => {
                  const isSelected =
                    (weatherLocation?.name || weather?.locationName) === city.name;
                  return (
                    <button
                      key={city.name}
                      type="button"
                      onClick={() => handlePickLocation(city)}
                      className={`px-2.5 py-1 rounded-[9px] text-[12px] font-medium transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-light-primary-container dark:bg-dark-primary-container text-light-primary dark:text-dark-primary font-semibold'
                          : 'bg-light-surface-variant/75 dark:bg-dark-surface-variant/75 text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                      }`}
                    >
                      {city.name}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
