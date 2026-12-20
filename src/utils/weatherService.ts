export interface WeatherLocation {
  name: string;
  lat: number;
  lon: number;
  isAutoGps?: boolean;
}

export type WeatherTone = 'cold' | 'cool' | 'pleasant' | 'warm' | 'hot' | 'rain';

export interface WeatherSnapshot {
  locationName: string;
  lat: number;
  lon: number;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  windSpeed: number;
  weatherCode: number;
  conditionLabel: string;
  icon: string;
  isDay: boolean;
  isRainingNow: boolean;
  maxRainProbNext6h: number;
  adviceText: string;
  spokenSummary: string;
  tone: WeatherTone;
  fetchedAt: number;
}

export const WEATHER_LOCATION_STORAGE_KEY = 'toolhub_weather_location_v1';
export const WEATHER_CACHE_STORAGE_KEY = 'toolhub_weather_cache_v1';
export const WEATHER_CACHE_TTL_MS = 20 * 60 * 1000;

export const DEFAULT_WEATHER_LOCATION: WeatherLocation = {
  name: 'Hà Nội',
  lat: 21.0285,
  lon: 105.8542,
  isAutoGps: false
};

export const VIETNAM_CITIES: WeatherLocation[] = [
  { name: 'Hà Nội', lat: 21.0285, lon: 105.8542 },
  { name: 'TP. Hồ Chí Minh', lat: 10.8231, lon: 106.6297 },
  { name: 'Đà Nẵng', lat: 16.0544, lon: 108.2022 },
  { name: 'Hải Phòng', lat: 20.8449, lon: 106.6881 },
  { name: 'Cần Thơ', lat: 10.0452, lon: 105.7469 },
  { name: 'Nha Trang', lat: 12.2388, lon: 109.1967 },
  { name: 'Đà Lạt', lat: 11.9404, lon: 108.4583 },
  { name: 'Huế', lat: 16.4637, lon: 107.5909 },
  { name: 'Bắc Ninh', lat: 21.1861, lon: 106.0763 },
  { name: 'Vinh (Nghệ An)', lat: 18.6796, lon: 105.6813 },
  { name: 'Biên Hòa', lat: 10.9574, lon: 106.8427 },
  { name: 'Thủ Dầu Một', lat: 10.9804, lon: 106.6519 }
];

const RAIN_WEATHER_CODES = new Set([
  51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99
]);

export function describeWeatherCodeVi(
  code: number,
  isDay: boolean
): { label: string; icon: string } {
  if (code === 0) {
    return {
      label: isDay ? 'Trời quang nắng' : 'Trời quang đãng',
      icon: isDay ? 'sunny' : 'clear_night'
    };
  }
  if (code === 1 || code === 2) {
    return {
      label: code === 1 ? 'Ít mây' : 'Có mây rải rác',
      icon: isDay ? 'partly_cloudy_day' : 'partly_cloudy_night'
    };
  }
  if (code === 3) {
    return { label: 'Nhiều mây', icon: 'cloud' };
  }
  if (code === 45 || code === 48) {
    return { label: 'Có sương mù', icon: 'foggy' };
  }
  if (code >= 51 && code <= 57) {
    return { label: 'Mưa phùn nhẹ', icon: 'rainy' };
  }
  if (code === 61 || code === 80) {
    return { label: 'Mưa nhẹ', icon: 'rainy' };
  }
  if (code === 63 || code === 81) {
    return { label: 'Mưa vừa', icon: 'rainy' };
  }
  if (code === 65 || code === 66 || code === 67 || code === 82) {
    return { label: 'Mưa to', icon: 'rainy' };
  }
  if (code >= 71 && code <= 77) {
    return { label: 'Trời rất lạnh', icon: 'ac_unit' };
  }
  if (code >= 95) {
    return { label: 'Mưa dông', icon: 'thunderstorm' };
  }
  return { label: 'Thời tiết ổn định', icon: isDay ? 'partly_cloudy_day' : 'partly_cloudy_night' };
}

export function buildWeatherAdvice(params: {
  locationName: string;
  temperature: number;
  apparentTemperature: number;
  conditionLabel: string;
  weatherCode: number;
  isRainingNow: boolean;
  maxRainProbNext6h: number;
}): { adviceText: string; spokenSummary: string; tone: WeatherTone } {
  const {
    locationName,
    temperature,
    apparentTemperature,
    conditionLabel,
    weatherCode,
    isRainingNow,
    maxRainProbNext6h
  } = params;

  const isStorm = weatherCode >= 95;
  const feelsCold = Math.min(temperature, apparentTemperature);
  const feelsHot = Math.max(temperature, apparentTemperature);

  let tempAdviceDisplay = '';
  let tempAdviceSpoken = '';
  let tone: WeatherTone = 'pleasant';

  if (feelsCold <= 14) {
    tone = 'cold';
    tempAdviceDisplay = `Trời rất lạnh (${temperature}°C), nhớ mặc áo khoác dày, giữ ấm cổ và tay nhé.`;
    tempAdviceSpoken = `Trời rất lạnh khoảng ${temperature} độ C, nhớ mặc áo khoác dày và giữ ấm nhé.`;
  } else if (feelsCold <= 19) {
    tone = 'cold';
    tempAdviceDisplay = `Trời lạnh khoảng ${temperature}°C, nhớ mặc áo ấm khi ra ngoài nhé.`;
    tempAdviceSpoken = `Trời lạnh khoảng ${temperature} độ C, nhớ mặc áo ấm khi ra ngoài nhé.`;
  } else if (feelsCold <= 23) {
    tone = 'cool';
    tempAdviceDisplay = `Trời se lạnh ${temperature}°C, bạn nên mang thêm áo khoác mỏng cho ấm.`;
    tempAdviceSpoken = `Trời se lạnh ${temperature} độ C, bạn nên mang thêm áo khoác mỏng cho ấm.`;
  } else if (feelsHot >= 34) {
    tone = 'hot';
    tempAdviceDisplay = `Trời nắng nóng ${temperature}°C, nhớ che chắn chống nắng và uống đủ nước nhé.`;
    tempAdviceSpoken = `Trời nắng nóng ${temperature} độ C, nhớ chống nắng và uống đủ nước nhé.`;
  } else if (feelsHot >= 30) {
    tone = 'warm';
    tempAdviceDisplay = `Trời hơi oi nóng ${temperature}°C, mặc đồ thoáng mát và bổ sung nước nhé.`;
    tempAdviceSpoken = `Trời khá nóng ${temperature} độ C, nhớ mặc đồ thoáng mát và uống đủ nước nhé.`;
  } else {
    tone = 'pleasant';
    tempAdviceDisplay = `Thời tiết mát mẻ dễ chịu (${temperature}°C).`;
    tempAdviceSpoken = `Thời tiết khá mát mẻ, khoảng ${temperature} độ C.`;
  }

  let rainAdviceDisplay = '';
  let rainAdviceSpoken = '';

  if (isStorm) {
    tone = 'rain';
    rainAdviceDisplay = 'Đang có mưa dông, nhớ mang theo áo mưa hoặc ô và di chuyển cẩn thận nhé.';
    rainAdviceSpoken = 'Ngoài trời đang có mưa dông, nhớ mang theo áo mưa hoặc ô và đi lại cẩn thận nhé.';
  } else if (isRainingNow) {
    tone = 'rain';
    rainAdviceDisplay = 'Ngoài trời đang có mưa, nhớ mang theo ô hoặc áo mưa khi ra ngoài nhé.';
    rainAdviceSpoken = 'Ngoài trời đang mưa, nhớ mang theo ô hoặc áo mưa khi ra ngoài nhé.';
  } else if (maxRainProbNext6h >= 45) {
    if (tone === 'pleasant') tone = 'rain';
    rainAdviceDisplay = `Khả năng mưa khoảng ${maxRainProbNext6h}% trong vài giờ tới, nhớ mang sẵn ô hoặc áo mưa nhé.`;
    rainAdviceSpoken = `Khả năng mưa khoảng ${maxRainProbNext6h} phần trăm trong vài giờ tới, nhớ mang sẵn ô hoặc áo mưa nhé.`;
  }

  const adviceText = rainAdviceDisplay
    ? `${tempAdviceDisplay} ${rainAdviceDisplay}`
    : tempAdviceDisplay;

  const spokenSummary = [
    `Thời tiết tại ${locationName} hiện là ${conditionLabel.toLowerCase()}.`,
    tempAdviceSpoken,
    rainAdviceSpoken
  ]
    .filter(Boolean)
    .join(' ');

  return { adviceText, spokenSummary, tone };
}

export function loadWeatherLocation(): WeatherLocation {
  try {
    const raw = localStorage.getItem(WEATHER_LOCATION_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (
        parsed &&
        typeof parsed.name === 'string' &&
        typeof parsed.lat === 'number' &&
        typeof parsed.lon === 'number'
      ) {
        return parsed as WeatherLocation;
      }
    }
  } catch {
    // ignore
  }
  return DEFAULT_WEATHER_LOCATION;
}

export function saveWeatherLocation(loc: WeatherLocation): void {
  try {
    localStorage.setItem(WEATHER_LOCATION_STORAGE_KEY, JSON.stringify(loc));
  } catch {
    // ignore
  }
}

export function loadCachedWeather(expectedLoc?: WeatherLocation): WeatherSnapshot | null {
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as WeatherSnapshot;
    if (!parsed || typeof parsed.temperature !== 'number' || typeof parsed.fetchedAt !== 'number') {
      return null;
    }
    if (expectedLoc) {
      const sameCoords =
        Math.abs(parsed.lat - expectedLoc.lat) < 0.08 &&
        Math.abs(parsed.lon - expectedLoc.lon) < 0.08;
      if (!sameCoords) return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedWeather(snapshot: WeatherSnapshot): void {
  try {
    localStorage.setItem(WEATHER_CACHE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // ignore
  }
}

export function isWeatherCacheFresh(snapshot: WeatherSnapshot | null): boolean {
  if (!snapshot) return false;
  return Date.now() - snapshot.fetchedAt < WEATHER_CACHE_TTL_MS;
}

export async function fetchWeatherForLocation(
  location: WeatherLocation
): Promise<WeatherSnapshot> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(location.lat)}` +
    `&longitude=${encodeURIComponent(location.lon)}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,rain,weather_code,wind_speed_10m,is_day` +
    `&hourly=precipitation_probability,weather_code,temperature_2m` +
    `&forecast_days=1&timezone=auto`;

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Không thể tải thời tiết (${response.status})`);
  }
  const data = await response.json();
  const current = data?.current;
  if (!current || typeof current.temperature_2m !== 'number') {
    throw new Error('Dữ liệu thời tiết không hợp lệ');
  }

  const temperature = Math.round(Number(current.temperature_2m));
  const apparentTemperature = Math.round(
    typeof current.apparent_temperature === 'number' ? current.apparent_temperature : temperature
  );
  const humidity = Math.round(Number(current.relative_humidity_2m ?? 70));
  const windSpeed = Math.round(Number(current.wind_speed_10m ?? 0));
  const weatherCode = Number(current.weather_code ?? 0);
  const isDay = Number(current.is_day ?? 1) === 1;
  const precipitationNow = Number(current.precipitation ?? 0) + Number(current.rain ?? 0);
  const isRainingNow = precipitationNow > 0.1 || RAIN_WEATHER_CODES.has(weatherCode);

  // Compute max rain probability over the next 6 hours from hourly forecast
  let maxRainProbNext6h = isRainingNow ? 80 : 0;
  const hourlyTimes: string[] = Array.isArray(data?.hourly?.time) ? data.hourly.time : [];
  const hourlyProbs: number[] = Array.isArray(data?.hourly?.precipitation_probability)
    ? data.hourly.precipitation_probability
    : [];

  if (hourlyTimes.length > 0 && hourlyProbs.length > 0) {
    const currentHourPrefix =
      typeof current.time === 'string' ? current.time.slice(0, 13) : '';
    let startIdx = currentHourPrefix
      ? hourlyTimes.findIndex((t) => t.startsWith(currentHourPrefix))
      : -1;
    if (startIdx < 0) {
      startIdx = Math.min(new Date().getHours(), Math.max(0, hourlyTimes.length - 1));
    }
    const endIdx = Math.min(hourlyProbs.length, startIdx + 6);
    for (let i = startIdx; i < endIdx; i++) {
      const p = Number(hourlyProbs[i] ?? 0);
      if (Number.isFinite(p) && p > maxRainProbNext6h) {
        maxRainProbNext6h = Math.round(p);
      }
    }
  }

  const { label: conditionLabel, icon } = describeWeatherCodeVi(weatherCode, isDay);
  const { adviceText, spokenSummary, tone } = buildWeatherAdvice({
    locationName: location.name,
    temperature,
    apparentTemperature,
    conditionLabel,
    weatherCode,
    isRainingNow,
    maxRainProbNext6h
  });

  const snapshot: WeatherSnapshot = {
    locationName: location.name,
    lat: location.lat,
    lon: location.lon,
    temperature,
    apparentTemperature,
    humidity,
    windSpeed,
    weatherCode,
    conditionLabel,
    icon,
    isDay,
    isRainingNow,
    maxRainProbNext6h,
    adviceText,
    spokenSummary,
    tone,
    fetchedAt: Date.now()
  };

  saveCachedWeather(snapshot);
  return snapshot;
}

export async function searchCitiesVi(query: string): Promise<WeatherLocation[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    trimmed
  )}&count=6&language=vi&format=json`;
  const res = await fetch(url);
  if (!res.ok) return [];
  const data = await res.json();
  if (!Array.isArray(data?.results)) return [];
  return data.results
    .filter((item: any) => typeof item?.latitude === 'number' && typeof item?.longitude === 'number')
    .map((item: any) => {
      const parts = [item.name, item.admin1, item.country].filter(
        (v, idx, arr) => typeof v === 'string' && v.trim() && arr.indexOf(v) === idx
      );
      return {
        name: parts.slice(0, 2).join(', ') || item.name || 'Khu vực',
        lat: Number(item.latitude),
        lon: Number(item.longitude),
        isAutoGps: false
      } as WeatherLocation;
    });
}

export async function detectCurrentGpsLocation(): Promise<WeatherLocation> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Thiết bị không hỗ trợ định vị GPS');
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: false,
      timeout: 9000,
      maximumAge: 10 * 60 * 1000
    });
  });

  const lat = Number(position.coords.latitude.toFixed(4));
  const lon = Number(position.coords.longitude.toFixed(4));
  let placeName = 'Vị trí hiện tại';

  try {
    const revUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=vi`;
    const revRes = await fetch(revUrl);
    if (revRes.ok) {
      const revData = await revRes.json();
      const city =
        revData?.city ||
        revData?.locality ||
        revData?.principalSubdivision ||
        '';
      if (typeof city === 'string' && city.trim()) {
        placeName = city.trim();
      }
    }
  } catch {
    // Keep fallback placeName
  }

  return {
    name: placeName,
    lat,
    lon,
    isAutoGps: true
  };
}
