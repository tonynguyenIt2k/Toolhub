export type BackgroundMode = 'default' | 'preset' | 'custom';

export interface BackgroundPreset {
  id: string;
  name: string;
  kind: 'image' | 'gradient';
  imageUrl?: string;
  lightGradient?: string;
  darkGradient?: string;
  fallbackGradient: string;
}

export interface BackgroundConfig {
  mode: BackgroundMode;
  presetId: string;
  customImage: string;
  blur: number; // 0 - 16 px
  overlayOpacity: number; // 0 - 70 %
}

export const BACKGROUND_STORAGE_KEY = 'toolhub_background_config_v1';

export const DEFAULT_BACKGROUND_CONFIG: BackgroundConfig = {
  mode: 'default',
  presetId: 'ocean-silk',
  customImage: '',
  blur: 0,
  overlayOpacity: 24
};

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'ocean-silk',
    name: 'Lụa kính xanh',
    kind: 'image',
    imageUrl: '/wallpapers/ocean-silk.jpg',
    fallbackGradient: 'linear-gradient(135deg, #E8F3FF 0%, #CFE3FC 50%, #F4F8FF 100%)'
  },
  {
    id: 'misty-alpine',
    name: 'Núi sương sớm',
    kind: 'image',
    imageUrl: '/wallpapers/misty-alpine.jpg',
    fallbackGradient: 'linear-gradient(180deg, #DCE7F2 0%, #8FA3B8 60%, #435365 100%)'
  },
  {
    id: 'warm-dunes',
    name: 'Đồi cát nắng sớm',
    kind: 'image',
    imageUrl: '/wallpapers/warm-dunes.jpg',
    fallbackGradient: 'linear-gradient(160deg, #FBF3E7 0%, #E8C9A4 55%, #C99D73 100%)'
  },
  {
    id: 'night-aurora',
    name: 'Cực quang hồ đêm',
    kind: 'image',
    imageUrl: '/wallpapers/night-aurora.jpg',
    fallbackGradient: 'linear-gradient(180deg, #1E2942 0%, #244656 45%, #0D131F 100%)'
  },
  {
    id: 'soft-sky',
    name: 'Bầu trời pastel',
    kind: 'gradient',
    lightGradient:
      'radial-gradient(at 15% 15%, rgba(191, 219, 254, 0.85) 0%, transparent 55%), radial-gradient(at 85% 20%, rgba(221, 214, 254, 0.72) 0%, transparent 52%), radial-gradient(at 50% 90%, rgba(224, 242, 254, 0.85) 0%, transparent 58%), linear-gradient(135deg, #F5F9FF 0%, #EEF4FF 100%)',
    darkGradient:
      'radial-gradient(at 15% 15%, rgba(30, 58, 138, 0.45) 0%, transparent 55%), radial-gradient(at 85% 20%, rgba(49, 46, 129, 0.40) 0%, transparent 52%), radial-gradient(at 50% 90%, rgba(15, 118, 110, 0.25) 0%, transparent 58%), linear-gradient(135deg, #0B101B 0%, #111827 100%)',
    fallbackGradient: 'linear-gradient(135deg, #DBEAFE 0%, #EDE9FE 55%, #E0F2FE 100%)'
  },
  {
    id: 'mint-breeze',
    name: 'Sương bạc hà',
    kind: 'gradient',
    lightGradient:
      'radial-gradient(at 20% 25%, rgba(209, 250, 229, 0.85) 0%, transparent 55%), radial-gradient(at 80% 75%, rgba(207, 250, 254, 0.80) 0%, transparent 55%), linear-gradient(145deg, #F2FBF8 0%, #ECFEFF 100%)',
    darkGradient:
      'radial-gradient(at 20% 25%, rgba(6, 78, 59, 0.42) 0%, transparent 55%), radial-gradient(at 80% 75%, rgba(21, 94, 117, 0.38) 0%, transparent 55%), linear-gradient(145deg, #0A1315 0%, #0F1722 100%)',
    fallbackGradient: 'linear-gradient(145deg, #D1FAE5 0%, #CFFAFE 100%)'
  },
  {
    id: 'peach-dawn',
    name: 'Bình minh dịu',
    kind: 'gradient',
    lightGradient:
      'radial-gradient(at 15% 20%, rgba(254, 215, 170, 0.65) 0%, transparent 55%), radial-gradient(at 85% 80%, rgba(254, 205, 211, 0.60) 0%, transparent 55%), linear-gradient(135deg, #FFFBF5 0%, #FFF5F5 100%)',
    darkGradient:
      'radial-gradient(at 15% 20%, rgba(124, 45, 18, 0.35) 0%, transparent 55%), radial-gradient(at 85% 80%, rgba(136, 19, 55, 0.32) 0%, transparent 55%), linear-gradient(135deg, #141016 0%, #19131D 100%)',
    fallbackGradient: 'linear-gradient(135deg, #FED7AA 0%, #FECDD3 100%)'
  }
];

export function loadBackgroundConfig(): BackgroundConfig {
  try {
    const raw = localStorage.getItem(BACKGROUND_STORAGE_KEY);
    if (!raw) return DEFAULT_BACKGROUND_CONFIG;
    const parsed = JSON.parse(raw);
    const mode: BackgroundMode =
      parsed?.mode === 'preset' || parsed?.mode === 'custom' ? parsed.mode : 'default';
    const presetId =
      typeof parsed?.presetId === 'string' &&
      BACKGROUND_PRESETS.some((p) => p.id === parsed.presetId)
        ? parsed.presetId
        : DEFAULT_BACKGROUND_CONFIG.presetId;
    const customImage = typeof parsed?.customImage === 'string' ? parsed.customImage : '';
    const blur =
      typeof parsed?.blur === 'number' && !Number.isNaN(parsed.blur)
        ? Math.max(0, Math.min(16, Math.round(parsed.blur)))
        : DEFAULT_BACKGROUND_CONFIG.blur;
    const overlayOpacity =
      typeof parsed?.overlayOpacity === 'number' && !Number.isNaN(parsed.overlayOpacity)
        ? Math.max(0, Math.min(70, Math.round(parsed.overlayOpacity)))
        : DEFAULT_BACKGROUND_CONFIG.overlayOpacity;

    // If custom mode was saved without an image, fall back cleanly to default
    if (mode === 'custom' && !customImage) {
      return { ...DEFAULT_BACKGROUND_CONFIG, presetId, blur, overlayOpacity };
    }

    return { mode, presetId, customImage, blur, overlayOpacity };
  } catch {
    return DEFAULT_BACKGROUND_CONFIG;
  }
}

export function saveBackgroundConfig(config: BackgroundConfig): boolean {
  try {
    localStorage.setItem(BACKGROUND_STORAGE_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

/**
 * Resizes and compresses a user-selected personal photo so it renders crisply
 * on desktop/mobile screens while staying compact enough for localStorage.
 */
export function compressWallpaperImage(file: File, maxDimension = 1920): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc file ảnh'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        // Try crisp quality first, then step down if still heavy for localStorage
        let dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        if (dataUrl.length > 1_800_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
        if (dataUrl.length > 2_400_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.60);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}
