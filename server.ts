import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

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
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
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

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputSteps,
        system_instruction: buildSystemInstruction(context),
        generation_config: { thinking_level: 'low' },
        store: false
      });

      const reply = extractInteractionText(interaction);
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

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ToolHub server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
