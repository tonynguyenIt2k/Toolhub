import { GoogleGenAI } from '@google/genai';

const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] as const;
const MAX_SERVER_TTS_CACHE = 48;
const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes
const MAX_RATE_LIMIT_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours

interface CachedAudioEntry {
  audioBase64: string;
  mimeType: string;
  cachedAt: number;
}

let cachedAudioAi: GoogleGenAI | null = null;
const serverTtsCache = new Map<string, CachedAudioEntry>();
const modelCooldownUntil = new Map<string, number>();

function getAudioAiClient(): GoogleGenAI {
  if (!cachedAudioAi) {
    cachedAudioAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 12000,
        headers: { 'User-Agent': 'aistudio-build' }
      }
    });
  }
  return cachedAudioAi;
}

function applyCors(req: any, res: any): void {
  const origin = typeof req?.headers?.origin === 'string' ? req.headers.origin : '*';
  res.setHeader('Access-Control-Allow-Origin', origin || '*');
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function parseJsonBody(req: any): Record<string, any> {
  if (!req?.body) return {};
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof req.body === 'object' ? req.body : {};
}

function isRateLimitError(err: any): boolean {
  const status = Number(err?.status || err?.statusCode || 0);
  if (status === 429) return true;
  const msg = String(err?.message || err || '');
  return /\b429\b|rate limit|resource_exhausted|quota/i.test(msg);
}

function parseRetryAfterMs(message: string): number {
  const text = String(message || '');
  // Match patterns like "18h55m33s", "12m30s", "45s", "2h"
  const hmsMatch = text.match(
    /(?:retry\s+in\s+)?(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i
  );
  if (hmsMatch && (hmsMatch[1] || hmsMatch[2] || hmsMatch[3])) {
    const hours = Number(hmsMatch[1] || 0);
    const mins = Number(hmsMatch[2] || 0);
    const secs = Number(hmsMatch[3] || 0);
    const totalMs = Math.round((hours * 3600 + mins * 60 + secs) * 1000);
    if (totalMs >= 1000) {
      return Math.min(MAX_RATE_LIMIT_COOLDOWN_MS, Math.max(60_000, totalMs));
    }
  }
  return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
}

function storeServerCache(key: string, entry: CachedAudioEntry): void {
  if (serverTtsCache.has(key)) {
    serverTtsCache.delete(key);
  } else if (serverTtsCache.size >= MAX_SERVER_TTS_CACHE) {
    const oldestKey = serverTtsCache.keys().next().value;
    if (oldestKey) {
      serverTtsCache.delete(oldestKey);
    }
  }
  serverTtsCache.set(key, entry);
}

export async function processAssistantTts(
  body: Record<string, any>
): Promise<{ status: number; body: Record<string, any> }> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return {
        status: 503,
        body: { error: 'Máy chủ chưa có khóa GEMINI_API_KEY cho giọng đọc tiếng Việt.' }
      };
    }

    const rawText = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!rawText) {
      return { status: 400, body: { error: 'Thiếu nội dung cần đọc.' } };
    }

    // Keep TTS payload concise and fast for mobile playback
    const safeText = rawText.slice(0, 700);
    const cacheKey = safeText.toLowerCase();

    // 1. Return cached audio immediately (zero Gemini quota spent on repeated alerts/greetings)
    const cached = serverTtsCache.get(cacheKey);
    if (cached) {
      return {
        status: 200,
        body: {
          audioBase64: cached.audioBase64,
          mimeType: cached.mimeType,
          cached: true
        }
      };
    }

    const audioAi = getAudioAiClient();
    const now = Date.now();
    let hitRateLimit = false;
    let lastNonRateLimitError: any = null;

    // 2. Try primary TTS model, falling back to secondary TTS model if primary is rate-limited
    for (const model of TTS_MODELS) {
      const cooldownUntil = modelCooldownUntil.get(model) || 0;
      if (now < cooldownUntil) {
        hitRateLimit = true;
        continue;
      }

      try {
        const interaction = await audioAi.interactions.create({
          model,
          input: [
            {
              type: 'text',
              text: safeText,
              annotations: [
                {
                  type: 'speech_metadata',
                  style: 'Warm, natural Vietnamese assistant voice, clear and friendly pronunciation'
                }
              ]
            }
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [
              {
                language: 'vi-VN',
                voice: 'Kore'
              }
            ]
          },
          store: false
        });

        const audio = interaction.output_audio;
        if (audio?.data) {
          const mimeType = audio.mime_type || 'audio/wav';
          storeServerCache(cacheKey, {
            audioBase64: audio.data,
            mimeType,
            cachedAt: Date.now()
          });
          modelCooldownUntil.delete(model);
          return {
            status: 200,
            body: {
              audioBase64: audio.data,
              mimeType
            }
          };
        }
      } catch (err: any) {
        if (isRateLimitError(err)) {
          hitRateLimit = true;
          const retryMs = parseRetryAfterMs(String(err?.message || err || ''));
          modelCooldownUntil.set(model, Date.now() + retryMs);
          console.warn(
            `[MiniAssistant] TTS model ${model} rate-limited; cooling down for ${Math.round(
              retryMs / 60000
            )}m.`
          );
          continue;
        }
        lastNonRateLimitError = err;
        console.warn(
          `[MiniAssistant] TTS model ${model} failed, trying fallback:`,
          err?.message || err
        );
      }
    }

    if (hitRateLimit && !lastNonRateLimitError) {
      const activeExpiries = TTS_MODELS.map((m) => modelCooldownUntil.get(m) || 0).filter(
        (ts) => ts > Date.now()
      );
      const earliestExpiry =
        activeExpiries.length > 0
          ? Math.min(...activeExpiries)
          : Date.now() + DEFAULT_RATE_LIMIT_COOLDOWN_MS;
      const retryAfterSeconds = Math.max(60, Math.ceil((earliestExpiry - Date.now()) / 1000));

      return {
        status: 429,
        body: {
          error:
            'Giọng đọc AI tạm hết lượt miễn phí trong ngày. Bạn có thể nâng cấp gói trả phí trong Settings > Secrets để tăng hạn mức.',
          code: 'RATE_LIMITED',
          retryAfterSeconds
        }
      };
    }

    if (lastNonRateLimitError) {
      console.error(
        '[MiniAssistant] Vietnamese TTS failed:',
        lastNonRateLimitError?.message || lastNonRateLimitError
      );
    }

    return {
      status: 502,
      body: { error: 'Không tạo được âm thanh tiếng Việt lúc này.' }
    };
  } catch (err: any) {
    console.error('[MiniAssistant] Vietnamese TTS failed:', err?.message || err);
    return {
      status: 500,
      body: { error: 'Không thể tạo giọng đọc tiếng Việt lúc này.' }
    };
  }
}

export default async function handler(req: any, res: any) {
  try {
    applyCors(req, res);

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const result = await processAssistantTts(parseJsonBody(req));
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('[MiniAssistant] Unhandled TTS handler error:', err?.message || err);
    return res.status(500).json({ error: 'Máy chủ giọng đọc gặp lỗi đột xuất.' });
  }
}
