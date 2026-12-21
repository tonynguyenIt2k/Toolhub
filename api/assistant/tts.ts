import { GoogleGenAI } from '@google/genai';

let cachedAudioAi: GoogleGenAI | null = null;

function getAudioAiClient(): GoogleGenAI {
  if (!cachedAudioAi) {
    cachedAudioAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 10000,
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
    const audioAi = getAudioAiClient();

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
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
    if (!audio?.data) {
      return {
        status: 502,
        body: { error: 'Không tạo được âm thanh tiếng Việt lúc này.' }
      };
    }

    return {
      status: 200,
      body: {
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav'
      }
    };
  } catch (err: any) {
    const status = Number(err?.status || err?.statusCode || 500);
    console.error('[MiniAssistant] Vietnamese TTS failed:', err?.message || err);
    if (status === 429 || /429|rate limit|resource_exhausted/i.test(String(err?.message || ''))) {
      return {
        status: 429,
        body: { error: 'Giọng đọc AI tạm hết lượt miễn phí trong ngày.' }
      };
    }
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
