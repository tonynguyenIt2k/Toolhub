import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
});

// Audio transcription requires v1beta
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
});

interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

interface WorkspaceContextPayload {
  userName?: string;
  currentTimeLabel?: string;
  todayShift?: string;
  weather?: {
    locationName: string;
    temperature: number;
    apparentTemperature: number;
    conditionLabel: string;
    humidity: number;
    isRainingNow: boolean;
    maxRainProbNext6h: number;
    adviceText: string;
  } | null;
  pendingTasks?: Array<{
    title: string;
    priority: string;
    dueTime?: string;
  }>;
  completedTasksCount?: number;
  upcomingStudy?: string[];
  upcomingEvents?: string[];
  todayReportSummary?: string;
  quickNotesCount?: number;
}

function buildSystemInstruction(context?: WorkspaceContextPayload): string {
  const lines: string[] = [
    'Bạn là Trợ lý mini của ứng dụng ToolHub — một trợ lý cá nhân thân thiện, tinh gọn và thực tế cho nhân viên kỹ thuật / bán lẻ công nghệ tại Việt Nam.',
    'Phong cách trả lời:',
    '- Luôn dùng tiếng Việt tự nhiên, ấm áp, xưng "mình" và gọi người dùng bằng tên (nếu có) hoặc "bạn".',
    '- Trả lời ngắn gọn, rõ ý, dễ đọc trên điện thoại (ưu tiên 2–5 câu ngắn hoặc gạch đầu dòng súc tích, không viết lan man).',
    '- TUYỆT ĐỐI KHÔNG dùng ký tự định dạng Markdown như **, *, __, ### hay dấu nháy ngược; chỉ viết văn bản thuần tự nhiên, nếu cần liệt kê thì dùng dấu gạch ngang "-".',
    '- Khi hỏi về thời tiết hoặc trang phục: nêu rõ nhiệt độ thực tế từ ngữ cảnh, nhắc mặc áo ấm nếu lạnh, mang ô hoặc áo mưa nếu đang mưa / khả năng mưa cao, chống nắng uống nước nếu nắng nóng.',
    '- Khi hỏi về lịch làm, việc cần làm, lịch học, sự kiện hay báo cáo: dựa chính xác vào dữ liệu hiện tại bên dưới; nếu không có dữ liệu thì nói thẳng là chưa thấy lịch/việc đó.',
    '- Khi nhờ soạn tin nhắn gửi khách (bảo hành, báo giá, hẹn nhận máy...): viết sẵn mẫu lịch sự, ngắn gọn để sao chép gửi ngay.'
  ];

  if (context) {
    lines.push('\n--- NGỮ CẢNH HIỆN TẠI CỦA NGƯỜI DÙNG ---');
    if (context.userName) lines.push(`Tên người dùng: ${context.userName}`);
    if (context.currentTimeLabel) lines.push(`Thời gian hiện tại: ${context.currentTimeLabel}`);
    if (context.todayShift) {
      lines.push(`Ca làm hôm nay: ${context.todayShift}`);
    } else {
      lines.push('Ca làm hôm nay: Chưa có ca làm được ghi nhận.');
    }

    if (context.weather) {
      const w = context.weather;
      lines.push(
        `Thời tiết tại ${w.locationName}: ${w.temperature}°C (cảm giác ${w.apparentTemperature}°C), ${w.conditionLabel}, độ ẩm ${w.humidity}%, ${
          w.isRainingNow ? 'hiện đang có mưa' : `khả năng mưa 6 giờ tới: ${w.maxRainProbNext6h}%`
        }. Gợi ý: ${w.adviceText}`
      );
    }

    if (Array.isArray(context.pendingTasks)) {
      if (context.pendingTasks.length === 0) {
        lines.push(
          `Việc cần làm: Đã xong hết (${context.completedTasksCount ?? 0} việc hoàn thành).`
        );
      } else {
        const taskList = context.pendingTasks
          .slice(0, 10)
          .map(
            (t) =>
              `- ${t.title}${t.dueTime ? ` (nhắc lúc ${t.dueTime})` : ''}${
                t.priority === 'high' ? ' [Gấp]' : ''
              }`
          )
          .join('\n');
        lines.push(
          `Việc cần làm chưa xong (${context.pendingTasks.length} việc, đã xong ${
            context.completedTasksCount ?? 0
          }):\n${taskList}`
        );
      }
    }

    if (Array.isArray(context.upcomingStudy) && context.upcomingStudy.length > 0) {
      lines.push(`Lịch học sắp tới:\n${context.upcomingStudy.slice(0, 5).map((s) => `- ${s}`).join('\n')}`);
    }

    if (Array.isArray(context.upcomingEvents) && context.upcomingEvents.length > 0) {
      lines.push(`Sự kiện sắp tới:\n${context.upcomingEvents.slice(0, 5).map((e) => `- ${e}`).join('\n')}`);
    }

    if (context.todayReportSummary) {
      lines.push(`Báo cáo hôm nay: ${context.todayReportSummary}`);
    }

    if (typeof context.quickNotesCount === 'number') {
      lines.push(`Số ghi chú nhanh đang lưu: ${context.quickNotesCount}`);
    }
  }

  return lines.join('\n');
}

function cleanPlainReply(text: string): string {
  return text
    .replace(/\*\*([\s\S]*?)\*\*/g, '$1')
    .replace(/__([\s\S]*?)__/g, '$1')
    .replace(/(^|\n)\s*\*\s+/g, '$1- ')
    .replace(/(^|\n)\s*#{1,6}\s+/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*{2,}/g, '')
    .trim();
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/assistant/transcribe', async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(503).json({
          error: 'Chưa cấu hình khóa API cho nhận diện giọng nói trên máy chủ.'
        });
      }

      const audioBase64 =
        typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
      const rawMime =
        typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'audio/webm';
      const cleanMime = rawMime.split(';')[0].trim() || 'audio/webm';

      if (!audioBase64) {
        return res.status(400).json({ error: 'Không có dữ liệu âm thanh để nhận diện.' });
      }
      if (audioBase64.length > 7_500_000) {
        return res.status(413).json({ error: 'Đoạn ghi âm quá dài, vui lòng nói ngắn hơn.' });
      }

      const interaction = await audioAi.interactions.create({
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
        return res.status(422).json({
          error: 'Không nghe rõ giọng nói, bạn thử nói gần mic hơn nhé.'
        });
      }

      return res.json({ text: transcript });
    } catch (err: any) {
      const status = Number(err?.status || err?.statusCode || 500);
      console.error('[MiniAssistant] Audio transcription failed:', err?.message || err);
      if (status === 429) {
        return res.status(429).json({
          error: 'Dịch vụ nhận diện giọng nói đang bận, bạn thử lại sau vài giây nhé.'
        });
      }
      return res.status(500).json({
        error: 'Không thể chuyển giọng nói thành văn bản lúc này.'
      });
    }
  });

  app.post('/api/assistant/chat', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error: 'Trợ lý AI chưa được cấu hình khóa API trên máy chủ.'
        });
      }

      const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (!rawMessage) {
        return res.status(400).json({ error: 'Vui lòng nhập nội dung cần hỏi.' });
      }
      if (rawMessage.length > 2000) {
        return res.status(400).json({ error: 'Tin nhắn quá dài (tối đa 2000 ký tự).' });
      }

      const rawHistory: ChatHistoryTurn[] = Array.isArray(req.body?.history)
        ? req.body.history
            .filter(
              (item: any) =>
                item &&
                (item.role === 'user' || item.role === 'assistant') &&
                typeof item.text === 'string' &&
                item.text.trim().length > 0
            )
            .slice(-10)
            .map((item: any) => ({
              role: item.role,
              text: item.text.trim().slice(0, 1500)
            }))
        : [];

      const context =
        req.body?.context && typeof req.body.context === 'object'
          ? (req.body.context as WorkspaceContextPayload)
          : undefined;

      const inputSteps = [
        ...rawHistory.map((turn) =>
          turn.role === 'assistant'
            ? {
                type: 'model_output' as const,
                content: [{ type: 'text' as const, text: turn.text }]
              }
            : {
                type: 'user_input' as const,
                content: [{ type: 'text' as const, text: turn.text }]
              }
        ),
        {
          type: 'user_input' as const,
          content: [{ type: 'text' as const, text: rawMessage }]
        }
      ];

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputSteps,
        system_instruction: buildSystemInstruction(context),
        generation_config: { thinking_level: 'low' },
        store: false
      });

      const rawReply = extractInteractionText(interaction);
      const reply = cleanPlainReply(rawReply);
      if (!reply) {
        return res.status(502).json({
          error: 'Trợ lý chưa tạo được câu trả lời, bạn thử hỏi lại nhé.'
        });
      }

      return res.json({ reply });
    } catch (err: any) {
      const status = Number(err?.status || err?.statusCode || 500);
      console.error('[MiniAssistant] Gemini interaction failed:', err?.message || err);

      if (status === 429) {
        return res.status(429).json({
          error: 'Trợ lý đang bận vì quá nhiều yêu cầu, bạn chờ vài giây rồi thử lại nhé.'
        });
      }
      if (status === 401 || status === 403) {
        return res.status(403).json({
          error: 'Không có quyền truy cập dịch vụ AI trên máy chủ.'
        });
      }
      return res.status(500).json({
        error: 'Không thể kết nối Trợ lý mini lúc này. Bạn thử lại sau vài giây nhé.'
      });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false
      },
      appType: 'spa'
    });

    // Serve a clean no-WebSocket Vite client shim since HMR is disabled in preview
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {}
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (!url.startsWith('.') && !url.startsWith('/'))) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.local');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + hash;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`ToolHub server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
