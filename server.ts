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
  calendarReference?: string;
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
    id?: string;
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

interface AssistantAction {
  type:
    | 'add_work_shift'
    | 'add_personal_event'
    | 'add_task'
    | 'complete_task'
    | 'add_study_entry'
    | 'add_quick_note'
    | 'change_weather_city';
  payload: Record<string, any>;
  summary: string;
}

const ASSISTANT_TOOLS = [
  {
    type: 'function' as const,
    name: 'add_work_shift',
    description:
      'Thêm một ca làm việc (hoặc ca nghỉ OFF / ca có người làm hộ) vào lịch làm của người dùng.',
    parameters: {
      type: 'object',
      properties: {
        shiftName: {
          type: 'string',
          description: 'Tên ca làm, ví dụ: "Ca 8 CPS", "Ca sáng", "Ca chiều", "OFF".'
        },
        dateStr: {
          type: 'string',
          description:
            'Ngày làm theo định dạng DD/MM/YYYY, ví dụ "20/12/2026". Luôn dựa vào bảng lịch tham chiếu để tính đúng ngày.'
        },
        shiftType: {
          type: 'string',
          description: 'Loại ca: "morning", "afternoon", "full", "off", hoặc "other".'
        },
        timeRange: {
          type: 'string',
          description: 'Khung giờ ca làm nếu có, ví dụ "08:00 - 15:00" hoặc "15:00 - 22:00".'
        },
        note: {
          type: 'string',
          description: 'Ghi chú thêm cho ca làm nếu có.'
        },
        isCoveredByOther: {
          type: 'boolean',
          description: 'Đặt true nếu có đồng nghiệp làm hộ ca này.'
        },
        coveredBy: {
          type: 'string',
          description: 'Tên người làm hộ nếu isCoveredByOther là true.'
        }
      },
      required: ['shiftName', 'dateStr']
    }
  },
  {
    type: 'function' as const,
    name: 'add_personal_event',
    description:
      'Thêm một sự kiện cá nhân (đám cưới, sinh nhật, gia đình, du lịch, khám sức khỏe, lịch hẹn...).',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Tên sự kiện, ví dụ: "Đám cưới bạn Minh", "Sinh nhật mẹ".'
        },
        dateStr: {
          type: 'string',
          description: 'Ngày diễn ra theo định dạng DD/MM/YYYY, ví dụ "25/12/2026".'
        },
        category: {
          type: 'string',
          description:
            'Phân loại: "wedding", "birthday", "family", "travel", "health", hoặc "other".'
        },
        allDay: {
          type: 'boolean',
          description: 'True nếu là sự kiện cả ngày, false nếu có giờ cụ thể.'
        },
        startTime: {
          type: 'string',
          description: 'Giờ bắt đầu dạng HH:MM nếu không phải cả ngày, ví dụ "18:00".'
        },
        endTime: {
          type: 'string',
          description: 'Giờ kết thúc dạng HH:MM nếu có, ví dụ "21:00".'
        },
        location: {
          type: 'string',
          description: 'Địa điểm tổ chức nếu người dùng nhắc đến.'
        },
        repeatYearly: {
          type: 'boolean',
          description: 'True nếu lặp lại hàng năm (như sinh nhật, ngày kỷ niệm).'
        },
        note: {
          type: 'string',
          description: 'Ghi chú thêm nếu có.'
        }
      },
      required: ['title', 'dateStr']
    }
  },
  {
    type: 'function' as const,
    name: 'add_task',
    description:
      'Thêm một việc cần làm (công việc / lời nhắc) mới vào danh sách việc cần làm. Việc chỉ hiện khi đến đúng ngày và tự xoá khi hết ngày.',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Nội dung công việc cần làm.'
        },
        priority: {
          type: 'string',
          description: 'Mức độ ưu tiên: "high" (gấp), "medium" (thường), hoặc "low" (thấp).'
        },
        dueDate: {
          type: 'string',
          description:
            'Ngày hiện công việc dạng YYYY-MM-DD (bỏ trống nếu làm hôm nay; nếu người dùng nói ngày mai, ngày kia hoặc ngày cụ thể thì đổi chính xác sang YYYY-MM-DD từ bảng ngày tham chiếu).'
        },
        dueTime: {
          type: 'string',
          description: 'Giờ nhắc dạng HH:MM nếu có, ví dụ "15:30" hoặc "19:00".'
        },
        note: {
          type: 'string',
          description: 'Ghi chú chi tiết thêm cho công việc nếu có.'
        }
      },
      required: ['title']
    }
  },
  {
    type: 'function' as const,
    name: 'complete_task',
    description: 'Đánh dấu hoàn thành (xong) một việc cần làm hiện có trong danh sách.',
    parameters: {
      type: 'object',
      properties: {
        taskTitle: {
          type: 'string',
          description: 'Tên hoặc từ khóa của công việc cần đánh dấu đã xong.'
        }
      },
      required: ['taskTitle']
    }
  },
  {
    type: 'function' as const,
    name: 'add_study_entry',
    description: 'Thêm một buổi học, buổi đào tạo, hoặc lịch thi vào lịch học.',
    parameters: {
      type: 'object',
      properties: {
        subject: {
          type: 'string',
          description: 'Tên môn học hoặc buổi đào tạo.'
        },
        dateStr: {
          type: 'string',
          description: 'Ngày học cụ thể dạng DD/MM/YYYY nếu có.'
        },
        weekdayKey: {
          type: 'string',
          description: 'Thứ trong tuần: "T2", "T3", "T4", "T5", "T6", "T7", hoặc "CN".'
        },
        session: {
          type: 'string',
          description: 'Buổi: "morning", "afternoon", hoặc "evening".'
        },
        startTime: {
          type: 'string',
          description: 'Giờ bắt đầu dạng HH:MM, ví dụ "09:00".'
        },
        endTime: {
          type: 'string',
          description: 'Giờ kết thúc dạng HH:MM, ví dụ "11:30".'
        },
        room: {
          type: 'string',
          description: 'Phòng học hoặc "Online".'
        },
        mode: {
          type: 'string',
          description: 'Hình thức: "offline", "online", hoặc "exam".'
        },
        note: {
          type: 'string',
          description: 'Ghi chú thêm nếu có.'
        }
      },
      required: ['subject']
    }
  },
  {
    type: 'function' as const,
    name: 'add_quick_note',
    description: 'Lưu một ghi chú nhanh mới (thông tin ngắn, mã số, lời nhắc nhanh).',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Tiêu đề ngắn cho ghi chú nếu có.'
        },
        content: {
          type: 'string',
          description: 'Nội dung ghi chú cần lưu.'
        },
        color: {
          type: 'string',
          description: 'Màu thẻ ghi chú: "default", "amber", "sky", "emerald", hoặc "rose".'
        },
        isPinned: {
          type: 'boolean',
          description: 'True nếu người dùng muốn ghim ghi chú lên đầu.'
        }
      },
      required: ['content']
    }
  },
  {
    type: 'function' as const,
    name: 'change_weather_city',
    description: 'Đổi tỉnh/thành phố hiển thị thời tiết hiện tại trên ứng dụng.',
    parameters: {
      type: 'object',
      properties: {
        cityName: {
          type: 'string',
          description: 'Tên tỉnh hoặc thành phố, ví dụ "Đà Nẵng", "TP. Hồ Chí Minh", "Hải Phòng".'
        }
      },
      required: ['cityName']
    }
  }
];

function summarizeAction(name: string, args: Record<string, any>): AssistantAction | null {
  switch (name) {
    case 'add_work_shift': {
      const shiftName = String(args?.shiftName || '').trim();
      const dateStr = String(args?.dateStr || '').trim();
      if (!shiftName || !dateStr) return null;
      const timeRange = String(args?.timeRange || '').trim();
      const covered = Boolean(args?.isCoveredByOther);
      const coveredBy = String(args?.coveredBy || '').trim();
      return {
        type: 'add_work_shift',
        payload: {
          shiftName,
          dateStr,
          shiftType: args?.shiftType,
          timeRange,
          note: String(args?.note || '').trim(),
          isCoveredByOther: covered,
          coveredBy
        },
        summary: `Đã thêm lịch làm: ${shiftName} (${dateStr}${timeRange ? ` · ${timeRange}` : ''}${
          covered ? ` · ${coveredBy || 'Đồng nghiệp'} làm hộ` : ''
        })`
      };
    }
    case 'add_personal_event': {
      const title = String(args?.title || '').trim();
      const dateStr = String(args?.dateStr || '').trim();
      if (!title || !dateStr) return null;
      const startTime = String(args?.startTime || '').trim();
      const allDay =
        typeof args?.allDay === 'boolean' ? args.allDay : startTime.length === 0;
      return {
        type: 'add_personal_event',
        payload: {
          title,
          dateStr,
          category: args?.category || 'other',
          allDay,
          startTime,
          endTime: String(args?.endTime || '').trim(),
          location: String(args?.location || '').trim(),
          repeatYearly: Boolean(args?.repeatYearly),
          note: String(args?.note || '').trim()
        },
        summary: `Đã thêm sự kiện: ${title} (${dateStr}${!allDay && startTime ? ` · ${startTime}` : ''})`
      };
    }
    case 'add_task': {
      const title = String(args?.title || '').trim();
      if (!title) return null;
      const dueDate = String(args?.dueDate || '').trim();
      const dueTime = String(args?.dueTime || '').trim();
      const priority =
        args?.priority === 'high' || args?.priority === 'low' ? args.priority : 'medium';
      const dateTag =
        dueDate && /^\d{4}-\d{2}-\d{2}$/.test(dueDate)
          ? `ngày ${dueDate.split('-').reverse().slice(0, 2).join('/')}`
          : '';
      const metaParts = [dateTag, dueTime].filter(Boolean).join(' · ');
      return {
        type: 'add_task',
        payload: {
          title,
          priority,
          dueDate,
          dueTime,
          note: String(args?.note || '').trim()
        },
        summary: `Đã thêm việc cần làm: ${title}${metaParts ? ` (${metaParts})` : ''}`
      };
    }
    case 'complete_task': {
      const taskTitle = String(args?.taskTitle || '').trim();
      if (!taskTitle) return null;
      return {
        type: 'complete_task',
        payload: { taskTitle },
        summary: `Đã đánh dấu hoàn thành: ${taskTitle}`
      };
    }
    case 'add_study_entry': {
      const subject = String(args?.subject || '').trim();
      if (!subject) return null;
      const dateStr = String(args?.dateStr || '').trim();
      const startTime = String(args?.startTime || '').trim();
      return {
        type: 'add_study_entry',
        payload: {
          subject,
          dateStr,
          weekdayKey: String(args?.weekdayKey || '').trim(),
          session: args?.session,
          startTime,
          endTime: String(args?.endTime || '').trim(),
          room: String(args?.room || '').trim(),
          mode: args?.mode || 'offline',
          note: String(args?.note || '').trim()
        },
        summary: `Đã thêm lịch học: ${subject}${dateStr ? ` (${dateStr})` : ''}${
          startTime ? ` · ${startTime}` : ''
        }`
      };
    }
    case 'add_quick_note': {
      const content = String(args?.content || '').trim();
      if (!content) return null;
      const title = String(args?.title || '').trim();
      return {
        type: 'add_quick_note',
        payload: {
          title,
          content,
          color: args?.color || 'default',
          isPinned: Boolean(args?.isPinned)
        },
        summary: `Đã lưu ghi chú nhanh${title ? `: ${title}` : ''}`
      };
    }
    case 'change_weather_city': {
      const cityName = String(args?.cityName || '').trim();
      if (!cityName) return null;
      return {
        type: 'change_weather_city',
        payload: { cityName },
        summary: `Đang chuyển thời tiết sang ${cityName}`
      };
    }
    default:
      return null;
  }
}

function buildSystemInstruction(context?: WorkspaceContextPayload): string {
  const lines: string[] = [
    'Bạn là Trợ lý mini của ứng dụng ToolHub — một trợ lý cá nhân thân thiện, tinh gọn và thực tế cho nhân viên kỹ thuật / bán lẻ công nghệ tại Việt Nam.',
    'Khả năng hành động trực tiếp:',
    '- Bạn CÓ QUYỀN và PHẢI gọi hàm công cụ (tools) ngay lập tức khi người dùng yêu cầu thêm/tạo/nhắc lịch làm (add_work_shift), thêm sự kiện cá nhân (add_personal_event), thêm việc cần làm (add_task), đánh dấu xong việc (complete_task), thêm lịch học/đào tạo (add_study_entry), lưu ghi chú nhanh (add_quick_note), hoặc đổi khu vực thời tiết (change_weather_city).',
    '- KHÔNG BAO GIỜ từ chối hoặc bảo "mình chưa hỗ trợ thêm lịch/sự kiện" — hãy gọi đúng công cụ tương ứng!',
    '- Nếu người dùng nói "hôm nay", "ngày mai", "ngày kia", "thứ 2/3/4..." thì tính chính xác ngày DD/MM/YYYY dựa vào BẢNG LỊCH THAM CHIẾU bên dưới.',
    '- Nếu thiếu chi tiết phụ (như giờ kết thúc, địa điểm, màu ghi chú), tự điền giá trị hợp lý và thực hiện luôn, không hỏi vặn vẹo rườm rà trừ khi thiếu thông tin tối thiểu (như ngày hoặc tên việc).',
    'Phong cách trả lời:',
    '- Luôn dùng tiếng Việt tự nhiên, ấm áp, xưng "mình" và gọi người dùng bằng tên (nếu có) hoặc "bạn".',
    '- Trả lời ngắn gọn, rõ ý, dễ đọc trên điện thoại (ưu tiên 2–4 câu ngắn hoặc gạch đầu dòng súc tích).',
    '- TUYỆT ĐỐI KHÔNG dùng ký tự định dạng Markdown như **, *, __, ### hay dấu nháy ngược; chỉ viết văn bản thuần tự nhiên, nếu cần liệt kê thì dùng dấu gạch ngang "-".',
    '- Khi hỏi về thời tiết hoặc trang phục: nêu rõ nhiệt độ thực tế từ ngữ cảnh, nhắc mặc áo ấm nếu lạnh, mang ô hoặc áo mưa nếu đang mưa / khả năng mưa cao, chống nắng uống nước nếu nắng nóng.',
    '- Khi hỏi về lịch làm, việc cần làm, lịch học, sự kiện hay báo cáo: dựa chính xác vào dữ liệu hiện tại bên dưới; nếu không có dữ liệu thì nói thẳng là chưa thấy lịch/việc đó.',
    '- Khi nhờ soạn tin nhắn gửi khách (bảo hành, báo giá, hẹn nhận máy...): viết sẵn mẫu lịch sự, ngắn gọn để sao chép gửi ngay.'
  ];

  if (context) {
    lines.push('\n--- NGỮ CẢNH HIỆN TẠI CỦA NGƯỜI DÙNG ---');
    if (context.userName) lines.push(`Tên người dùng: ${context.userName}`);
    if (context.currentTimeLabel) lines.push(`Thời gian hiện tại: ${context.currentTimeLabel}`);
    if (context.calendarReference) lines.push(`Bảng lịch tham chiếu: ${context.calendarReference}`);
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
      const is429 =
        Number(err?.status || err?.statusCode) === 429 ||
        /429|rate limit|resource_exhausted/i.test(String(err?.message || ''));
      console.error('[MiniAssistant] Audio transcription failed:', err?.message || err);
      if (is429) {
        return res.status(429).json({
          error:
            'Dịch vụ nhận diện giọng nói đã chạm hạn mức gói miễn phí. Bạn thử lại sau ít phút hoặc gắn API key trả phí trong Settings > Secrets nhé.'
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

      const systemInstruction = buildSystemInstruction(context);

      const isRateLimitError = (err: any): boolean =>
        Number(err?.status || err?.statusCode) === 429 ||
        /429|rate limit|resource_exhausted/i.test(String(err?.message || ''));

      const buildActionConfirmationReply = (
        executedActions: AssistantAction[],
        userName?: string
      ): string => {
        const who = userName ? `${userName} ơi` : 'bạn ơi';
        if (executedActions.length === 1) {
          const summary = executedActions[0].summary;
          const lower = summary.charAt(0).toLowerCase() + summary.slice(1);
          return `Xong rồi ${who}! Mình ${lower} rồi nhé.`;
        }
        const lines = executedActions.map((a) => `- ${a.summary}`).join('\n');
        return `Xong rồi ${who}! Mình đã cập nhật ${executedActions.length} mục giúp bạn:\n${lines}`;
      };

      let interaction1;
      try {
        interaction1 = await ai.interactions.create({
          model: 'gemini-helium',
          input: inputSteps,
          system_instruction: systemInstruction,
          tools: ASSISTANT_TOOLS,
          generation_config: { thinking_level: 'low' },
          store: false
        });
      } catch (primaryErr: any) {
        if (!isRateLimitError(primaryErr)) {
          throw primaryErr;
        }
        console.warn(
          '[MiniAssistant] gemini-helium hit 429, falling back to gemini-3.5-flash-lite'
        );
        interaction1 = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: inputSteps,
          system_instruction: systemInstruction,
          tools: ASSISTANT_TOOLS,
          generation_config: { thinking_level: 'minimal' },
          store: false
        });
      }

      const functionCalls = (interaction1.steps ?? []).filter(
        (step): step is Extract<typeof step, { type: 'function_call' }> =>
          step.type === 'function_call'
      );

      const actions: AssistantAction[] = [];
      let finalReply = cleanPlainReply(extractInteractionText(interaction1));

      if (functionCalls.length > 0) {
        for (const call of functionCalls) {
          const parsedArgs =
            call.arguments && typeof call.arguments === 'object'
              ? (call.arguments as Record<string, any>)
              : {};
          const action = summarizeAction(call.name, parsedArgs);
          if (action) {
            actions.push(action);
          }
        }

        if (!finalReply && actions.length > 0) {
          finalReply = buildActionConfirmationReply(actions, context?.userName);
        }
      }

      if (!finalReply) {
        return res.status(502).json({
          error: 'Trợ lý chưa tạo được câu trả lời, bạn thử hỏi lại nhé.'
        });
      }

      return res.json({ reply: finalReply, actions });
    } catch (err: any) {
      const status = Number(err?.status || err?.statusCode || 500);
      const is429 =
        status === 429 ||
        /429|rate limit|resource_exhausted/i.test(String(err?.message || ''));
      console.error('[MiniAssistant] Gemini interaction failed:', err?.message || err);

      if (is429) {
        return res.status(429).json({
          error:
            'Trợ lý đã tạm hết lượt miễn phí trong ngày. Bạn thử lại sau ít phút hoặc gắn API key trả phí trong Settings > Secrets để dùng không giới hạn nhé.'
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
