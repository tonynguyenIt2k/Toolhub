import { GoogleGenAI } from '@google/genai';

let cachedAudioAi: GoogleGenAI | null = null;

// Audio transcription requires v1beta
function getAudioAiClient(): GoogleGenAI {
  if (!cachedAudioAi) {
    cachedAudioAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
  }
  return cachedAudioAi;
}

function extractInteractionText(interaction: any): string {
  if (typeof interaction?.output_text === 'string' && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  if (Array.isArray(interaction?.steps)) {
    const modelSteps = interaction.steps.filter((s: any) => s?.type === 'model_output');
    const lastStep = modelSteps[modelSteps.length - 1];
    if (Array.isArray(lastStep?.content)) {
      const parts = lastStep.content
        .filter((c: any) => c?.type === 'text' && typeof c?.text === 'string')
        .map((c: any) => c.text.trim())
        .filter(Boolean);
      if (parts.length > 0) {
        return parts.join('\n');
      }
    }
  }
  return '';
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

export async function processAssistantTranscribe(
  body: Record<string, any>
): Promise<{ status: number; body: Record<string, any> }> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return {
        status: 503,
        body: {
          error:
            'Máy chủ chưa có khóa GEMINI_API_KEY cho nhận diện giọng nói. Hãy thêm biến GEMINI_API_KEY trong Vercel Project Settings rồi Redeploy nhé.'
        }
      };
    }

    const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim() : 'audio/webm';
    const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';

    if (!audioBase64) {
      return {
        status: 400,
        body: { error: 'Không có dữ liệu âm thanh để nhận diện.' }
      };
    }
    if (audioBase64.length > 7_500_000) {
      return {
        status: 413,
        body: { error: 'Đoạn ghi âm quá dài, vui lòng nói ngắn hơn.' }
      };
    }

    const interaction = await getAudioAiClient().interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: cleanMime as any
        },
        {
          type: 'text',
          text: 'Chép chính xác lời nói tiếng Việt trong đoạn ghi âm này thành văn bản thuần. Chỉ trả về nội dung người nói, không thêm lời mở đầu hay giải thích.'
        }
      ],
      store: false
    });

    const transcript = extractInteractionText(interaction);
    if (!transcript) {
      return {
        status: 422,
        body: { error: 'Không nghe rõ giọng nói, bạn thử nói gần mic hơn nhé.' }
      };
    }

    return { status: 200, body: { text: transcript } };
  } catch (err: any) {
    const is429 =
      Number(err?.status || err?.statusCode) === 429 ||
      /429|rate limit|resource_exhausted/i.test(String(err?.message || ''));
    console.error('[MiniAssistant] Audio transcription failed:', err?.message || err);
    if (is429) {
      return {
        status: 429,
        body: {
          error:
            'Dịch vụ nhận diện giọng nói đã chạm hạn mức gói miễn phí. Bạn thử lại sau ít phút nhé.'
        }
      };
    }
    return {
      status: 500,
      body: { error: 'Không thể chuyển giọng nói thành văn bản lúc này.' }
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

    const result = await processAssistantTranscribe(parseJsonBody(req));
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('[MiniAssistant] Unhandled transcribe handler error:', err?.message || err);
    return res.status(500).json({
      error: 'Không thể chuyển giọng nói thành văn bản lúc này.'
    });
  }
}
