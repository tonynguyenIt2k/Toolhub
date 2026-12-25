import { GoogleGenAI } from '@google/genai';

let cachedVisionAi: GoogleGenAI | null = null;

function getVisionAiClient(): GoogleGenAI {
  if (!cachedVisionAi) {
    cachedVisionAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
  }
  return cachedVisionAi;
}

const VALID_WARRANTY_STATUSES = new Set([
  'received',
  'dispatching',
  'repairing',
  'returning',
  'at_shop',
  'returned_to_customer'
]);

const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/heic',
  'image/heif'
]);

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

function safeParseModelJson(raw: string): Record<string, any> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced && fenced[1]) {
      try {
        return JSON.parse(fenced[1].trim());
      } catch {
        // fall through
      }
    }
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function processParseWarrantyImage(
  body: Record<string, any>
): Promise<{ status: number; body: Record<string, any> }> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return {
        status: 503,
        body: {
          error:
            'Máy chủ chưa có khóa GEMINI_API_KEY để đọc ảnh phiếu bảo hành. Hãy thêm GEMINI_API_KEY trong cài đặt máy chủ rồi thử lại nhé.'
        }
      };
    }

    let imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64.trim() : '';
    let rawMime = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : 'image/png';

    // Strip data URL prefix if client sent one
    const dataUrlMatch = imageBase64.match(/^data:(image\/[a-z0-9.+-]+);base64,([\s\S]+)$/i);
    if (dataUrlMatch) {
      rawMime = dataUrlMatch[1].toLowerCase();
      imageBase64 = dataUrlMatch[2].trim();
    }

    const cleanMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    const defaultStatus =
      typeof body?.defaultStatus === 'string' && VALID_WARRANTY_STATUSES.has(body.defaultStatus)
        ? body.defaultStatus
        : 'repairing';

    if (!imageBase64) {
      return {
        status: 400,
        body: { error: 'Không nhận được dữ liệu ảnh để quét phiếu bảo hành.' }
      };
    }

    if (!ALLOWED_IMAGE_MIMES.has(cleanMime)) {
      return {
        status: 400,
        body: { error: 'Định dạng ảnh chưa hỗ trợ. Vui lòng dán hoặc chọn ảnh PNG, JPG hoặc WebP.' }
      };
    }

    if (imageBase64.length > 6_500_000) {
      return {
        status: 413,
        body: { error: 'Ảnh quá lớn, bạn vui lòng cắt gọn bảng phiếu SO hoặc chọn ảnh nhẹ hơn.' }
      };
    }

    const prompt = [
      'Bạn là trợ lý OCR chuyên đọc ảnh chụp bảng theo dõi phiếu bảo hành (SO) của hệ thống CellphoneS.',
      'Hãy đọc TẤT CẢ các dòng phiếu bảo hành có trong ảnh (không bỏ sót dòng nào) và trích xuất chính xác từng trường:',
      '- soCode: Mã phiếu SO (ví dụ: SO.679VX.26.11.000012 hoặc mã phiếu tương đương, viết IN HOA, giữ nguyên dấu chấm).',
      '- receivedAt: Ngày giờ tiếp nhận ở cột đầu (giữ nguyên định dạng như DD/MM/YY HH:MM, ví dụ 25/11/26 11:00).',
      '- dueAt: Ngày giờ hẹn trả ở cột thứ hai (ví dụ 10/12/26 10:56). Nếu ảnh chỉ có 1 cột ngày thì ghi giống receivedAt.',
      '- status: Xác định CHÍNH XÁC trạng thái theo QUY ƯỚC 6 CẶP MÀU NỀN của CellphoneS:',
      '  1. "received": Cột 1 màu Hồng - Cột 2 màu Xanh Dương (Sản phẩm vừa được tiếp nhận). Nếu chỉ thấy nền Hồng đậm/Hồng mà không thấy vàng đậm => "received".',
      '  2. "dispatching": Cột 1 màu Hồng Nhạt - Cột 2 màu Vàng Đậm (Sản phẩm đã ở Điều phối đang chuyển đi bảo hành tại Hãng hoặc DTV).',
      '  3. "repairing": Cột 1 màu Vàng Nhạt - Cột 2 màu Vàng Đậm (Sản phẩm đang bảo hành/sửa chữa tại Hãng hoặc DTV). Lưu ý: khi người dùng chụp cắt 3 cột (Ngày nhận | Hạn trả | Mã SO), dòng có nền VÀNG NHẠT ở cột Ngày nhận và Mã SO chính là "repairing".',
      '  4. "returning": Cột 1 màu Xanh da trời / Xanh cyan nhạt - Cột 2 màu Vàng Đậm (Đã bảo hành xong, Điều phối chuẩn bị chuyển về shop). Lưu ý: khi người dùng chụp cắt 3 cột (Ngày nhận | Hạn trả | Mã SO), dòng có nền XANH DA TRỜI / XANH CYAN mà không có cột xanh lá hoặc đỏ đi kèm thì gán "returning".',
      '  5. "at_shop": Cột 1 màu Xanh da trời / Xanh cyan - Cột 2 màu Xanh lá cây (Sản phẩm đã có tại shop, KTM gọi khách lên nhận).',
      '  6. "returned_to_customer": Cột 1 màu Xanh da trời / Xanh cyan - Cột 2 màu Đỏ (Sản phẩm đã trả cho khách hàng, thu ngân bấm trả phiếu).',
      `- Nếu một dòng không có màu nền đặc trưng nào (nền trắng hoàn toàn), gán status = "${defaultStatus}" và colorDetected = false. Nếu có màu nền nhận diện được, đặt colorDetected = true.`,
      '- deviceName: Tên máy / sản phẩm / lỗi nếu có hiển thị trong dòng đó (nếu không có cột này để chuỗi rỗng "").',
      '- customerInfo: Tên khách hàng hoặc SĐT nếu có hiển thị trong dòng đó (nếu không có để chuỗi rỗng "").',
      '- note: Ghi chú ngắn thêm nếu có trong dòng đó (nếu không có để chuỗi rỗng "").',
      '- Nếu ảnh KHÔNG chứa bất kỳ mã phiếu bảo hành / bảng phiếu SO nào (ví dụ chỉ là ảnh bảng chú thích quy ước màu hoặc ảnh khác), trả về mảng orders rỗng [] và giải thích ngắn gọn bằng tiếng Việt trong trường summary.'
    ].join('\n');

    const schema = {
      type: 'object',
      properties: {
        orders: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              soCode: { type: 'string' },
              receivedAt: { type: 'string' },
              dueAt: { type: 'string' },
              status: {
                type: 'string',
                enum: [
                  'received',
                  'dispatching',
                  'repairing',
                  'returning',
                  'at_shop',
                  'returned_to_customer'
                ]
              },
              colorDetected: { type: 'boolean' },
              deviceName: { type: 'string' },
              customerInfo: { type: 'string' },
              note: { type: 'string' }
            },
            required: ['soCode', 'receivedAt', 'dueAt', 'status', 'colorDetected']
          }
        },
        summary: { type: 'string' }
      },
      required: ['orders']
    };

    const interaction = await getVisionAiClient().interactions.create({
      model: 'gemini-helium',
      input: [
        {
          type: 'image',
          data: imageBase64,
          mime_type: cleanMime as any
        },
        {
          type: 'text',
          text: prompt
        }
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema
      },
      generation_config: {
        thinking_level: 'low'
      },
      store: false
    });

    const rawText = extractInteractionText(interaction);
    const parsed = safeParseModelJson(rawText);

    if (!parsed || !Array.isArray(parsed.orders)) {
      return {
        status: 422,
        body: {
          error: 'Không đọc được danh sách phiếu SO từ ảnh này. Bạn thử chụp rõ nét hơn nhé.'
        }
      };
    }

    const seen = new Set<string>();
    const orders: Array<{
      soCode: string;
      receivedAt: string;
      dueAt: string;
      status: string;
      colorDetected: boolean;
      deviceName: string;
      customerInfo: string;
      note: string;
    }> = [];

    for (const row of parsed.orders.slice(0, 150)) {
      if (!row || typeof row !== 'object') continue;
      const soCode = String(row.soCode || '')
        .trim()
        .replace(/\s+/g, '')
        .toUpperCase()
        .slice(0, 60);
      if (!soCode || seen.has(soCode)) continue;

      const receivedAt = String(row.receivedAt || '').trim().slice(0, 30);
      const dueAt = String(row.dueAt || receivedAt).trim().slice(0, 30);
      if (!receivedAt && !dueAt) continue;

      const rawStatus = String(row.status || '').trim();
      const status = VALID_WARRANTY_STATUSES.has(rawStatus) ? rawStatus : defaultStatus;
      const colorDetected = Boolean(row.colorDetected);

      seen.add(soCode);
      orders.push({
        soCode,
        receivedAt: receivedAt || dueAt,
        dueAt: dueAt || receivedAt,
        status,
        colorDetected,
        deviceName: String(row.deviceName || '').trim().slice(0, 120),
        customerInfo: String(row.customerInfo || '').trim().slice(0, 100),
        note: String(row.note || '').trim().slice(0, 240)
      });
    }

    const summary = typeof parsed.summary === 'string' ? parsed.summary.trim().slice(0, 240) : '';

    return {
      status: 200,
      body: {
        orders,
        summary
      }
    };
  } catch (err: any) {
    const is429 =
      Number(err?.status || err?.statusCode) === 429 ||
      /429|rate limit|resource_exhausted/i.test(String(err?.message || ''));
    console.error('[WarrantyOCR] Image parsing failed:', err?.message || err);
    if (is429) {
      return {
        status: 429,
        body: {
          error:
            'Dịch vụ AI quét ảnh đang chạm giới hạn tạm thời. Bạn thử lại sau vài giây hoặc copy-dán chữ từ bảng nhé.'
        }
      };
    }
    return {
      status: 500,
      body: {
        error: 'Không thể đọc ảnh phiếu bảo hành lúc này. Vui lòng thử lại sau.'
      }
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

    const result = await processParseWarrantyImage(parseJsonBody(req));
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('[WarrantyOCR] Unhandled handler error:', err?.message || err);
    return res.status(500).json({
      error: 'Không thể đọc ảnh phiếu bảo hành lúc này.'
    });
  }
}
