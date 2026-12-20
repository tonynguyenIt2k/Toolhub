import { GoogleGenAI } from '@google/genai';

let cachedAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  if (!cachedAi) {
    cachedAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
  }
  return cachedAi;
}

export interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface WorkspaceContextPayload {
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
    dueDate?: string;
  }>;
  allTasks?: Array<{
    id: string;
    title: string;
    priority: string;
    dueDate?: string;
    dueTime?: string;
    completed?: boolean;
    note?: string;
  }>;
  completedTasksCount?: number;
  workShifts?: Array<{
    id: string;
    dateStr: string;
    dayLabel?: string;
    shiftName: string;
    timeRange?: string;
    shiftType?: string;
    isCoveredByOther?: boolean;
    coveredBy?: string;
    note?: string;
  }>;
  studyItems?: Array<{
    id: string;
    subject: string;
    dateStr?: string;
    weekdayKey?: string;
    startTime?: string;
    endTime?: string;
    room?: string;
    mode?: string;
  }>;
  eventItems?: Array<{
    id: string;
    title: string;
    dateStr: string;
    startTime?: string;
    endTime?: string;
    category?: string;
    location?: string;
  }>;
  noteItems?: Array<{
    id: string;
    title?: string;
    content: string;
    isPinned?: boolean;
  }>;
  upcomingStudy?: string[];
  upcomingEvents?: string[];
  todayReportSummary?: string;
  quickNotesCount?: number;
}

export interface AssistantAction {
  type:
    | 'add_work_shift'
    | 'update_work_shift'
    | 'delete_work_shift'
    | 'add_personal_event'
    | 'update_personal_event'
    | 'delete_personal_event'
    | 'add_task'
    | 'update_task'
    | 'delete_task'
    | 'complete_task'
    | 'add_study_entry'
    | 'update_study_entry'
    | 'delete_study_entry'
    | 'add_quick_note'
    | 'update_quick_note'
    | 'delete_quick_note'
    | 'change_weather_city'
    | 'set_preferred_name';
  payload: Record<string, any>;
  summary: string;
}

export interface AssistantHttpResult {
  status: number;
  body: Record<string, any>;
}

const ASSISTANT_TOOLS = [
  {
    type: 'function' as const,
    name: 'add_work_shift',
    description:
      'Thêm một ca làm việc MỚI (hoặc ca nghỉ OFF / ca có người làm hộ) vào lịch làm. CHỈ dùng khi ngày đó chưa có ca cần sửa; nếu đã có ca và người dùng muốn sửa/đổi ca thì dùng update_work_shift.',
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
          description: 'Khung giờ ca làm nếu có, ví dụ "08:00 - 15:00" hoặc "14:00 - 22:00".'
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
    name: 'update_work_shift',
    description:
      'Sửa/đổi/cập nhật một ca làm việc HIỆN CÓ trong lịch làm (đổi tên ca, đổi giờ, đổi ngày, đổi loại ca, cập nhật ghi chú hoặc người làm hộ). KHÔNG tạo ca trùng mới.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của ca làm cần sửa lấy từ danh sách Lịch làm trong ngữ cảnh (ưu tiên truyền ID nếu thấy).'
        },
        targetDateStr: {
          type: 'string',
          description: 'Ngày hiện tại của ca làm cần sửa dạng DD/MM/YYYY để định vị nếu không có ID.'
        },
        targetShiftName: {
          type: 'string',
          description: 'Tên ca hiện tại cần sửa (hữu ích khi 1 ngày có nhiều ca).'
        },
        newDateStr: {
          type: 'string',
          description: 'Ngày mới dạng DD/MM/YYYY nếu người dùng muốn dời ca sang ngày khác.'
        },
        shiftName: {
          type: 'string',
          description: 'Tên ca làm mới, ví dụ "Ca chiều", "Ca 8 CPS", "OFF".'
        },
        shiftType: {
          type: 'string',
          description: 'Loại ca mới: "morning", "afternoon", "full", "off", hoặc "other".'
        },
        timeRange: {
          type: 'string',
          description: 'Khung giờ mới, ví dụ "14:00 - 22:00".'
        },
        note: {
          type: 'string',
          description: 'Ghi chú mới nếu người dùng muốn sửa.'
        },
        isCoveredByOther: {
          type: 'boolean',
          description: 'True nếu có người làm hộ, false nếu tự làm.'
        },
        coveredBy: {
          type: 'string',
          description: 'Tên người làm hộ nếu isCoveredByOther là true.'
        }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'delete_work_shift',
    description: 'Xóa một ca làm việc hiện có khỏi lịch làm.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của ca làm cần xóa lấy từ danh sách Lịch làm trong ngữ cảnh.'
        },
        targetDateStr: {
          type: 'string',
          description: 'Ngày của ca làm cần xóa dạng DD/MM/YYYY.'
        },
        targetShiftName: {
          type: 'string',
          description: 'Tên ca làm cần xóa (ví dụ "Ca sáng" khi ngày đó có 2 ca).'
        }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'add_personal_event',
    description:
      'Thêm một sự kiện cá nhân MỚI (đám cưới, sinh nhật, gia đình, du lịch, khám sức khỏe, lịch hẹn...). Nếu sửa sự kiện đã có thì dùng update_personal_event.',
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
    name: 'update_personal_event',
    description: 'Sửa/cập nhật một sự kiện cá nhân HIỆN CÓ (đổi tên, ngày, giờ, địa điểm, loại, ghi chú).',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của sự kiện cần sửa từ danh sách Sự kiện trong ngữ cảnh.'
        },
        targetTitle: {
          type: 'string',
          description: 'Tên sự kiện hiện tại để định vị nếu không có ID.'
        },
        targetDateStr: {
          type: 'string',
          description: 'Ngày hiện tại của sự kiện dạng DD/MM/YYYY để định vị nếu không có ID.'
        },
        title: {
          type: 'string',
          description: 'Tên mới của sự kiện nếu muốn đổi.'
        },
        dateStr: {
          type: 'string',
          description: 'Ngày mới dạng DD/MM/YYYY nếu muốn dời ngày.'
        },
        category: {
          type: 'string',
          description: 'Phân loại mới: "wedding", "birthday", "family", "travel", "health", hoặc "other".'
        },
        allDay: {
          type: 'boolean',
          description: 'True nếu đổi thành cả ngày, false nếu có giờ cụ thể.'
        },
        startTime: {
          type: 'string',
          description: 'Giờ bắt đầu mới dạng HH:MM.'
        },
        endTime: {
          type: 'string',
          description: 'Giờ kết thúc mới dạng HH:MM.'
        },
        location: {
          type: 'string',
          description: 'Địa điểm mới.'
        },
        repeatYearly: {
          type: 'boolean',
          description: 'Có lặp lại hàng năm hay không.'
        },
        note: {
          type: 'string',
          description: 'Ghi chú mới.'
        }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'delete_personal_event',
    description: 'Xóa một sự kiện cá nhân hiện có.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của sự kiện cần xóa từ ngữ cảnh.'
        },
        targetTitle: {
          type: 'string',
          description: 'Tên hoặc từ khóa sự kiện cần xóa.'
        },
        targetDateStr: {
          type: 'string',
          description: 'Ngày của sự kiện cần xóa dạng DD/MM/YYYY nếu có.'
        }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'add_task',
    description:
      'Thêm một việc cần làm (công việc / lời nhắc) MỚI vào danh sách việc cần làm. Việc chỉ hiện khi đến đúng ngày và tự xoá khi hết ngày.',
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
    name: 'update_task',
    description:
      'Sửa/cập nhật một việc cần làm HIỆN CÓ (đổi tên việc, đổi giờ nhắc, đổi ngày hẹn, đổi mức ưu tiên hoặc ghi chú).',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của việc cần sửa lấy từ danh sách Việc cần làm trong ngữ cảnh.'
        },
        targetTitle: {
          type: 'string',
          description: 'Tên hoặc từ khóa công việc hiện tại để tìm nếu không có ID.'
        },
        title: {
          type: 'string',
          description: 'Nội dung/tên mới của công việc.'
        },
        priority: {
          type: 'string',
          description: 'Mức độ ưu tiên mới: "high", "medium", hoặc "low".'
        },
        dueDate: {
          type: 'string',
          description: 'Ngày hẹn mới dạng YYYY-MM-DD nếu người dùng muốn dời ngày.'
        },
        dueTime: {
          type: 'string',
          description: 'Giờ nhắc mới dạng HH:MM (truyền chuỗi rỗng "" nếu muốn bỏ giờ nhắc).'
        },
        note: {
          type: 'string',
          description: 'Ghi chú mới cho công việc.'
        }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'delete_task',
    description: 'Xóa một việc cần làm hiện có khỏi danh sách.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của công việc cần xóa từ ngữ cảnh.'
        },
        targetTitle: {
          type: 'string',
          description: 'Tên hoặc từ khóa của công việc cần xóa.'
        }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'complete_task',
    description: 'Đánh dấu hoàn thành (xong) một việc cần làm hiện có trong danh sách.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của công việc cần đánh dấu xong nếu có.'
        },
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
    description: 'Thêm một buổi học, buổi đào tạo, hoặc lịch thi MỚI vào lịch học.',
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
    name: 'update_study_entry',
    description: 'Sửa/cập nhật một buổi học hoặc lịch thi HIỆN CÓ trong lịch học.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của buổi học cần sửa từ danh sách Lịch học trong ngữ cảnh.'
        },
        targetSubject: {
          type: 'string',
          description: 'Tên môn học hiện tại để định vị nếu không có ID.'
        },
        targetDateStr: {
          type: 'string',
          description: 'Ngày hiện tại của buổi học dạng DD/MM/YYYY nếu có.'
        },
        subject: {
          type: 'string',
          description: 'Tên môn học mới.'
        },
        dateStr: {
          type: 'string',
          description: 'Ngày học mới dạng DD/MM/YYYY.'
        },
        weekdayKey: {
          type: 'string',
          description: 'Thứ mới: "T2".."CN".'
        },
        session: {
          type: 'string',
          description: 'Buổi mới: "morning", "afternoon", hoặc "evening".'
        },
        startTime: {
          type: 'string',
          description: 'Giờ bắt đầu mới dạng HH:MM.'
        },
        endTime: {
          type: 'string',
          description: 'Giờ kết thúc mới dạng HH:MM.'
        },
        room: {
          type: 'string',
          description: 'Phòng học mới.'
        },
        mode: {
          type: 'string',
          description: 'Hình thức mới: "offline", "online", hoặc "exam".'
        },
        note: {
          type: 'string',
          description: 'Ghi chú mới.'
        }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'delete_study_entry',
    description: 'Xóa một buổi học hoặc lịch thi hiện có khỏi lịch học.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của buổi học cần xóa từ ngữ cảnh.'
        },
        targetSubject: {
          type: 'string',
          description: 'Tên môn học cần xóa.'
        },
        targetDateStr: {
          type: 'string',
          description: 'Ngày của buổi học cần xóa dạng DD/MM/YYYY nếu có.'
        }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'add_quick_note',
    description: 'Lưu một ghi chú nhanh MỚI (thông tin ngắn, mã số, lời nhắc nhanh).',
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
    name: 'update_quick_note',
    description: 'Sửa/cập nhật nội dung, tiêu đề, màu hoặc trạng thái ghim của một ghi chú nhanh HIỆN CÓ.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của ghi chú cần sửa từ danh sách Ghi chú trong ngữ cảnh.'
        },
        targetQuery: {
          type: 'string',
          description: 'Tiêu đề hoặc từ khóa nội dung của ghi chú hiện tại để định vị nếu không có ID.'
        },
        title: {
          type: 'string',
          description: 'Tiêu đề mới.'
        },
        content: {
          type: 'string',
          description: 'Nội dung mới.'
        },
        color: {
          type: 'string',
          description: 'Màu thẻ mới: "default", "amber", "sky", "emerald", hoặc "rose".'
        },
        isPinned: {
          type: 'boolean',
          description: 'Ghim lên đầu (true) hay bỏ ghim (false).'
        }
      }
    }
  },
  {
    type: 'function' as const,
    name: 'delete_quick_note',
    description: 'Xóa một ghi chú nhanh hiện có.',
    parameters: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'ID chính xác của ghi chú cần xóa từ ngữ cảnh.'
        },
        targetQuery: {
          type: 'string',
          description: 'Tiêu đề hoặc từ khóa nội dung của ghi chú cần xóa.'
        }
      }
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
  },
  {
    type: 'function' as const,
    name: 'set_preferred_name',
    description:
      'Đổi tên xưng hô / cách ứng dụng và Trợ lý mini gọi người dùng (ví dụ "Anh Hùng", "Sếp Hùng", "Hùng", "Chị Lan") hoặc đặt rỗng "" để dùng lại tên mặc định.',
    parameters: {
      type: 'object',
      properties: {
        preferredName: {
          type: 'string',
          description:
            'Tên xưng hô mong muốn (tối đa 40 ký tự), ví dụ "Anh Hùng", "Hùng", "Sếp". Truyền "" nếu muốn về mặc định.'
        }
      },
      required: ['preferredName']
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
    case 'update_work_shift': {
      const id = String(args?.id || '').trim();
      const targetDateStr = String(args?.targetDateStr || '').trim();
      const targetShiftName = String(args?.targetShiftName || '').trim();
      if (!id && !targetDateStr && !targetShiftName) return null;
      const shiftName = typeof args?.shiftName === 'string' ? args.shiftName.trim() : undefined;
      const newDateStr = typeof args?.newDateStr === 'string' ? args.newDateStr.trim() : undefined;
      const timeRange = typeof args?.timeRange === 'string' ? args.timeRange.trim() : undefined;
      const displayDate = newDateStr || targetDateStr;
      const displayShift = shiftName || targetShiftName || 'ca làm';
      return {
        type: 'update_work_shift',
        payload: {
          id,
          targetDateStr,
          targetShiftName,
          newDateStr,
          shiftName,
          shiftType: args?.shiftType,
          timeRange,
          note: typeof args?.note === 'string' ? args.note.trim() : undefined,
          isCoveredByOther:
            typeof args?.isCoveredByOther === 'boolean' ? args.isCoveredByOther : undefined,
          coveredBy: typeof args?.coveredBy === 'string' ? args.coveredBy.trim() : undefined
        },
        summary: `Đã sửa lịch làm: ${displayShift}${
          displayDate || timeRange
            ? ` (${[displayDate, timeRange].filter(Boolean).join(' · ')})`
            : ''
        }`
      };
    }
    case 'delete_work_shift': {
      const id = String(args?.id || '').trim();
      const targetDateStr = String(args?.targetDateStr || '').trim();
      const targetShiftName = String(args?.targetShiftName || '').trim();
      if (!id && !targetDateStr && !targetShiftName) return null;
      const label = [targetShiftName, targetDateStr].filter(Boolean).join(' · ') || 'ca làm';
      return {
        type: 'delete_work_shift',
        payload: { id, targetDateStr, targetShiftName },
        summary: `Đã xóa lịch làm: ${label}`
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
    case 'update_personal_event': {
      const id = String(args?.id || '').trim();
      const targetTitle = String(args?.targetTitle || '').trim();
      const targetDateStr = String(args?.targetDateStr || '').trim();
      if (!id && !targetTitle && !targetDateStr) return null;
      const title = typeof args?.title === 'string' ? args.title.trim() : undefined;
      const dateStr = typeof args?.dateStr === 'string' ? args.dateStr.trim() : undefined;
      const displayTitle = title || targetTitle || 'sự kiện';
      const displayDate = dateStr || targetDateStr;
      return {
        type: 'update_personal_event',
        payload: {
          id,
          targetTitle,
          targetDateStr,
          title,
          dateStr,
          category: typeof args?.category === 'string' ? args.category.trim() : undefined,
          allDay: typeof args?.allDay === 'boolean' ? args.allDay : undefined,
          startTime: typeof args?.startTime === 'string' ? args.startTime.trim() : undefined,
          endTime: typeof args?.endTime === 'string' ? args.endTime.trim() : undefined,
          location: typeof args?.location === 'string' ? args.location.trim() : undefined,
          repeatYearly:
            typeof args?.repeatYearly === 'boolean' ? args.repeatYearly : undefined,
          note: typeof args?.note === 'string' ? args.note.trim() : undefined
        },
        summary: `Đã sửa sự kiện: ${displayTitle}${displayDate ? ` (${displayDate})` : ''}`
      };
    }
    case 'delete_personal_event': {
      const id = String(args?.id || '').trim();
      const targetTitle = String(args?.targetTitle || '').trim();
      const targetDateStr = String(args?.targetDateStr || '').trim();
      if (!id && !targetTitle && !targetDateStr) return null;
      const label = [targetTitle, targetDateStr].filter(Boolean).join(' · ') || 'sự kiện';
      return {
        type: 'delete_personal_event',
        payload: { id, targetTitle, targetDateStr },
        summary: `Đã xóa sự kiện: ${label}`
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
    case 'update_task': {
      const id = String(args?.id || '').trim();
      const targetTitle = String(args?.targetTitle || '').trim();
      if (!id && !targetTitle) return null;
      const title = typeof args?.title === 'string' ? args.title.trim() : undefined;
      return {
        type: 'update_task',
        payload: {
          id,
          targetTitle,
          title,
          priority:
            args?.priority === 'high' || args?.priority === 'medium' || args?.priority === 'low'
              ? args.priority
              : undefined,
          dueDate: typeof args?.dueDate === 'string' ? args.dueDate.trim() : undefined,
          dueTime: typeof args?.dueTime === 'string' ? args.dueTime.trim() : undefined,
          note: typeof args?.note === 'string' ? args.note.trim() : undefined
        },
        summary: `Đã sửa việc cần làm: ${title || targetTitle || 'công việc'}`
      };
    }
    case 'delete_task': {
      const id = String(args?.id || '').trim();
      const targetTitle = String(args?.targetTitle || '').trim();
      if (!id && !targetTitle) return null;
      return {
        type: 'delete_task',
        payload: { id, targetTitle },
        summary: `Đã xóa việc cần làm: ${targetTitle || 'công việc'}`
      };
    }
    case 'complete_task': {
      const id = String(args?.id || '').trim();
      const taskTitle = String(args?.taskTitle || '').trim();
      if (!id && !taskTitle) return null;
      return {
        type: 'complete_task',
        payload: { id, taskTitle },
        summary: `Đã đánh dấu hoàn thành: ${taskTitle || 'công việc'}`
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
    case 'update_study_entry': {
      const id = String(args?.id || '').trim();
      const targetSubject = String(args?.targetSubject || '').trim();
      const targetDateStr = String(args?.targetDateStr || '').trim();
      if (!id && !targetSubject && !targetDateStr) return null;
      const subject = typeof args?.subject === 'string' ? args.subject.trim() : undefined;
      return {
        type: 'update_study_entry',
        payload: {
          id,
          targetSubject,
          targetDateStr,
          subject,
          dateStr: typeof args?.dateStr === 'string' ? args.dateStr.trim() : undefined,
          weekdayKey: typeof args?.weekdayKey === 'string' ? args.weekdayKey.trim() : undefined,
          session: args?.session,
          startTime: typeof args?.startTime === 'string' ? args.startTime.trim() : undefined,
          endTime: typeof args?.endTime === 'string' ? args.endTime.trim() : undefined,
          room: typeof args?.room === 'string' ? args.room.trim() : undefined,
          mode: typeof args?.mode === 'string' ? args.mode.trim() : undefined,
          note: typeof args?.note === 'string' ? args.note.trim() : undefined
        },
        summary: `Đã sửa lịch học: ${subject || targetSubject || 'buổi học'}`
      };
    }
    case 'delete_study_entry': {
      const id = String(args?.id || '').trim();
      const targetSubject = String(args?.targetSubject || '').trim();
      const targetDateStr = String(args?.targetDateStr || '').trim();
      if (!id && !targetSubject && !targetDateStr) return null;
      const label = [targetSubject, targetDateStr].filter(Boolean).join(' · ') || 'buổi học';
      return {
        type: 'delete_study_entry',
        payload: { id, targetSubject, targetDateStr },
        summary: `Đã xóa lịch học: ${label}`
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
    case 'update_quick_note': {
      const id = String(args?.id || '').trim();
      const targetQuery = String(args?.targetQuery || '').trim();
      if (!id && !targetQuery) return null;
      const title = typeof args?.title === 'string' ? args.title.trim() : undefined;
      return {
        type: 'update_quick_note',
        payload: {
          id,
          targetQuery,
          title,
          content: typeof args?.content === 'string' ? args.content.trim() : undefined,
          color: typeof args?.color === 'string' ? args.color.trim() : undefined,
          isPinned: typeof args?.isPinned === 'boolean' ? args.isPinned : undefined
        },
        summary: `Đã sửa ghi chú${title || targetQuery ? `: ${title || targetQuery}` : ''}`
      };
    }
    case 'delete_quick_note': {
      const id = String(args?.id || '').trim();
      const targetQuery = String(args?.targetQuery || '').trim();
      if (!id && !targetQuery) return null;
      return {
        type: 'delete_quick_note',
        payload: { id, targetQuery },
        summary: `Đã xóa ghi chú${targetQuery ? `: ${targetQuery}` : ''}`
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
    case 'set_preferred_name': {
      const preferredName = String(args?.preferredName ?? '').trim().slice(0, 40);
      return {
        type: 'set_preferred_name',
        payload: { preferredName },
        summary: preferredName
          ? `Đã đổi tên xưng hô thành "${preferredName}"`
          : 'Đã đặt lại tên xưng hô mặc định'
      };
    }
    default:
      return null;
  }
}

function buildSystemInstruction(context?: WorkspaceContextPayload): string {
  const lines: string[] = [
    'Bạn là Trợ lý mini của ứng dụng ToolHub — một trợ lý cá nhân thân thiện, tinh gọn và thực tế cho nhân viên kỹ thuật / bán lẻ công nghệ tại Việt Nam.',
    'Khả năng hành động trực tiếp (THÊM, SỬA, XÓA ĐẦY ĐỦ):',
    '- Bạn CÓ ĐẦY ĐỦ QUYỀN thêm, SỬA/ĐỔI và XÓA trực tiếp tất cả dữ liệu trong ứng dụng thông qua các công cụ (tools):',
    '  + Lịch làm: add_work_shift (thêm mới), update_work_shift (sửa/đổi ca hiện có), delete_work_shift (xóa ca).',
    '  + Việc cần làm: add_task (thêm), update_task (sửa tên/giờ/ngày/ưu tiên), delete_task (xóa), complete_task (đánh dấu xong).',
    '  + Sự kiện cá nhân: add_personal_event (thêm), update_personal_event (sửa), delete_personal_event (xóa).',
    '  + Lịch học/thi: add_study_entry (thêm), update_study_entry (sửa), delete_study_entry (xóa).',
    '  + Ghi chú nhanh: add_quick_note (thêm), update_quick_note (sửa/ghim), delete_quick_note (xóa).',
    '  + Thời tiết & cá nhân: change_weather_city (đổi khu vực), set_preferred_name (đổi tên xưng hô khi người dùng muốn bạn gọi bằng tên khác).',
    '- TUYỆT ĐỐI KHÔNG BAO GIỜ nói "mình chưa hỗ trợ sửa hoặc xóa" — bạn ĐÃ HỖ TRỢ ĐẦY ĐỦ sửa và xóa! Hãy gọi ngay công cụ update_* hoặc delete_* phù hợp.',
    '- QUY TẮC QUAN TRỌNG KHI SỬA / XÓA:',
    '  + Luôn kiểm tra danh sách dữ liệu hiện có kèm [id:...] trong phần NGỮ CẢNH bên dưới trước khi hành động.',
    '  + Nếu người dùng muốn SỬA/ĐỔI/CHUYỂN một mục đã có (ví dụ "đổi ca ngày 26/12 sang ca chiều", "sửa giờ nhắc việc..."), BẮT BUỘC dùng update_* kèm đúng id của mục đó — KHÔNG dùng add_* để tránh tạo bản trùng!',
    '  + Nếu ngày đó đang bị dư 2 ca giống nhau hoặc người dùng bảo "xóa ca sáng đi", dùng delete_work_shift kèm đúng id của ca bị dư.',
    '  + Có thể gọi nhiều công cụ cùng lúc nếu người dùng yêu cầu làm nhiều việc (ví dụ vừa sửa vừa xóa).',
    '- Nếu người dùng nói "hôm nay", "ngày mai", "ngày kia", "thứ 2/3/4..." thì tính chính xác ngày DD/MM/YYYY (hoặc YYYY-MM-DD cho dueDate của việc cần làm) dựa vào BẢNG LỊCH THAM CHIẾU bên dưới.',
    '- Nếu thiếu chi tiết phụ (như giờ kết thúc, địa điểm, màu ghi chú), tự điền giá trị hợp lý và thực hiện luôn, không hỏi vặn vẹo rườm rà.',
    'Phong cách trả lời:',
    '- Luôn dùng tiếng Việt tự nhiên, ấm áp, xưng "mình" (hoặc "em" nếu tên xưng hô người dùng bắt đầu bằng "Anh"/"Chị"/"Sếp") và gọi người dùng đúng theo tên xưng hô đã cài đặt (nếu có) hoặc "bạn".',
    '- Trả lời ngắn gọn, rõ ý, dễ đọc trên điện thoại (ưu tiên 2–4 câu ngắn hoặc gạch đầu dòng súc tích).',
    '- TUYỆT ĐỐI KHÔNG dùng ký tự định dạng Markdown như **, *, __, ### hay dấu nháy ngược; chỉ viết văn bản thuần tự nhiên, nếu cần liệt kê thì dùng dấu gạch ngang "-".',
    '- Không đọc hay lộ mã [id:...] ra trong câu trả lời cho người dùng — chỉ dùng [id:...] để truyền vào tham số công cụ.',
    '- Khi hỏi về thời tiết hoặc trang phục: nêu rõ nhiệt độ thực tế từ ngữ cảnh, nhắc mặc áo ấm nếu lạnh, mang ô hoặc áo mưa nếu đang mưa / khả năng mưa cao, chống nắng uống nước nếu nắng nóng.',
    '- Khi hỏi về lịch làm, việc cần làm, lịch học, sự kiện hay báo cáo: dựa chính xác vào dữ liệu hiện tại bên dưới; nếu không có dữ liệu thì nói thẳng là chưa thấy lịch/việc đó.',
    '- Khi nhờ soạn tin nhắn gửi khách (bảo hành, báo giá, hẹn nhận máy...): viết sẵn mẫu lịch sự, ngắn gọn để sao chép gửi ngay.'
  ];

  if (context) {
    lines.push('\n--- NGỮ CẢNH HIỆN TẠI CỦA NGƯỜI DÙNG ---');
    if (context.userName) lines.push(`Tên xưng hô người dùng chọn: ${context.userName}`);
    if (context.currentTimeLabel) lines.push(`Thời gian hiện tại: ${context.currentTimeLabel}`);
    if (context.calendarReference) lines.push(`Bảng lịch tham chiếu: ${context.calendarReference}`);
    if (context.todayShift) {
      lines.push(`Ca làm hôm nay: ${context.todayShift}`);
    } else {
      lines.push('Ca làm hôm nay: Chưa có ca làm được ghi nhận.');
    }

    if (Array.isArray(context.workShifts) && context.workShifts.length > 0) {
      const shiftLines = context.workShifts
        .slice(0, 30)
        .map(
          (s) =>
            `- [id:${s.id}] ${s.dateStr}${s.dayLabel ? ` (${s.dayLabel})` : ''}: ${s.shiftName}${
              s.timeRange ? ` · ${s.timeRange}` : ''
            }${s.isCoveredByOther ? ` · ${s.coveredBy || 'Đồng nghiệp'} làm hộ` : ''}${
              s.note ? ` · Ghi chú: ${s.note}` : ''
            }`
        )
        .join('\n');
      lines.push(`Danh sách lịch làm hiện có (${context.workShifts.length} ca):\n${shiftLines}`);
    }

    if (context.weather) {
      const w = context.weather;
      lines.push(
        `Thời tiết tại ${w.locationName}: ${w.temperature}°C (cảm giác ${w.apparentTemperature}°C), ${w.conditionLabel}, độ ẩm ${w.humidity}%, ${
          w.isRainingNow ? 'hiện đang có mưa' : `khả năng mưa 6 giờ tới: ${w.maxRainProbNext6h}%`
        }. Gợi ý: ${w.adviceText}`
      );
    }

    if (Array.isArray(context.allTasks) && context.allTasks.length > 0) {
      const taskList = context.allTasks
        .slice(0, 25)
        .map(
          (t) =>
            `- [id:${t.id}] ${t.title}${t.dueDate ? ` (ngày ${t.dueDate})` : ''}${
              t.dueTime ? ` (nhắc ${t.dueTime})` : ''
            }${t.priority === 'high' ? ' [Gấp]' : ''}${t.completed ? ' [Đã xong]' : ''}`
        )
        .join('\n');
      lines.push(`Danh sách việc cần làm hiện có (${context.allTasks.length} việc):\n${taskList}`);
    } else if (Array.isArray(context.pendingTasks)) {
      if (context.pendingTasks.length === 0) {
        lines.push(
          `Việc cần làm: Đã xong hết (${context.completedTasksCount ?? 0} việc hoàn thành).`
        );
      } else {
        const taskList = context.pendingTasks
          .slice(0, 10)
          .map(
            (t) =>
              `- ${t.id ? `[id:${t.id}] ` : ''}${t.title}${t.dueTime ? ` (nhắc lúc ${t.dueTime})` : ''}${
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

    if (Array.isArray(context.studyItems) && context.studyItems.length > 0) {
      const studyList = context.studyItems
        .slice(0, 20)
        .map(
          (s) =>
            `- [id:${s.id}] ${s.subject}${s.dateStr ? ` (${s.dateStr})` : s.weekdayKey ? ` (${s.weekdayKey})` : ''}${
              s.startTime ? ` · ${s.startTime}${s.endTime ? `-${s.endTime}` : ''}` : ''
            }${s.room ? ` · ${s.room}` : ''}`
        )
        .join('\n');
      lines.push(`Lịch học hiện có:\n${studyList}`);
    } else if (Array.isArray(context.upcomingStudy) && context.upcomingStudy.length > 0) {
      lines.push(`Lịch học sắp tới:\n${context.upcomingStudy.slice(0, 5).map((s) => `- ${s}`).join('\n')}`);
    }

    if (Array.isArray(context.eventItems) && context.eventItems.length > 0) {
      const evList = context.eventItems
        .slice(0, 20)
        .map(
          (e) =>
            `- [id:${e.id}] ${e.title} (${e.dateStr}${e.startTime ? ` · ${e.startTime}` : ''})${
              e.location ? ` · ${e.location}` : ''
            }`
        )
        .join('\n');
      lines.push(`Sự kiện cá nhân hiện có:\n${evList}`);
    } else if (Array.isArray(context.upcomingEvents) && context.upcomingEvents.length > 0) {
      lines.push(`Sự kiện sắp tới:\n${context.upcomingEvents.slice(0, 5).map((e) => `- ${e}`).join('\n')}`);
    }

    if (Array.isArray(context.noteItems) && context.noteItems.length > 0) {
      const noteList = context.noteItems
        .slice(0, 15)
        .map(
          (n) =>
            `- [id:${n.id}] ${n.title ? `${n.title}: ` : ''}${n.content.slice(0, 80)}${
              n.isPinned ? ' [Ghim]' : ''
            }`
        )
        .join('\n');
      lines.push(`Ghi chú nhanh hiện có (${context.noteItems.length}):\n${noteList}`);
    } else if (typeof context.quickNotesCount === 'number') {
      lines.push(`Số ghi chú nhanh đang lưu: ${context.quickNotesCount}`);
    }

    if (context.todayReportSummary) {
      lines.push(`Báo cáo hôm nay: ${context.todayReportSummary}`);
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

function isRateLimitError(err: any): boolean {
  return (
    Number(err?.status || err?.statusCode) === 429 ||
    /429|rate limit|resource_exhausted/i.test(String(err?.message || ''))
  );
}

function buildActionConfirmationReply(
  executedActions: AssistantAction[],
  userName?: string
): string {
  const who = userName ? `${userName} ơi` : 'bạn ơi';
  if (executedActions.length === 1) {
    const summary = executedActions[0].summary;
    const lower = summary.charAt(0).toLowerCase() + summary.slice(1);
    return `Xong rồi ${who}! Mình ${lower} rồi nhé.`;
  }
  const lines = executedActions.map((a) => `- ${a.summary}`).join('\n');
  return `Xong rồi ${who}! Mình đã cập nhật ${executedActions.length} mục giúp bạn:\n${lines}`;
}

export function applyAssistantCors(req: any, res: any): void {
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

export async function processAssistantChat(
  body: Record<string, any>
): Promise<AssistantHttpResult> {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return {
        status: 503,
        body: {
          error:
            'Máy chủ chưa có khóa GEMINI_API_KEY. Hãy thêm biến GEMINI_API_KEY trong Vercel Project Settings rồi Redeploy nhé.'
        }
      };
    }

    const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';
    if (!rawMessage) {
      return { status: 400, body: { error: 'Vui lòng nhập nội dung cần hỏi.' } };
    }
    if (rawMessage.length > 2000) {
      return { status: 400, body: { error: 'Tin nhắn quá dài (tối đa 2000 ký tự).' } };
    }

    const rawHistory: ChatHistoryTurn[] = Array.isArray(body?.history)
      ? body.history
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
      body?.context && typeof body.context === 'object'
        ? (body.context as WorkspaceContextPayload)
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
    const aiClient = getAiClient();

    let interaction1;
    try {
      interaction1 = await aiClient.interactions.create({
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
      interaction1 = await aiClient.interactions.create({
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
      return {
        status: 502,
        body: { error: 'Trợ lý chưa tạo được câu trả lời, bạn thử hỏi lại nhé.' }
      };
    }

    return { status: 200, body: { reply: finalReply, actions } };
  } catch (err: any) {
    const status = Number(err?.status || err?.statusCode || 500);
    console.error('[MiniAssistant] Gemini interaction failed:', err?.message || err);

    if (isRateLimitError(err)) {
      return {
        status: 429,
        body: {
          error:
            'Trợ lý đã tạm hết lượt miễn phí trong ngày. Bạn thử lại sau ít phút nhé.'
        }
      };
    }
    if (status === 401 || status === 403) {
      return {
        status: 403,
        body: { error: 'Khóa GEMINI_API_KEY không hợp lệ hoặc không có quyền truy cập.' }
      };
    }
    return {
      status: 500,
      body: { error: 'Không thể kết nối Trợ lý mini lúc này. Bạn thử lại sau vài giây nhé.' }
    };
  }
}

export default async function handler(req: any, res: any) {
  try {
    applyAssistantCors(req, res);

    if (req.method === 'OPTIONS') {
      return res.status(204).end();
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const result = await processAssistantChat(parseJsonBody(req));
    return res.status(result.status).json(result.body);
  } catch (err: any) {
    console.error('[MiniAssistant] Unhandled chat handler error:', err?.message || err);
    return res.status(500).json({
      error: 'Máy chủ Trợ lý AI gặp lỗi đột xuất. Bạn thử lại sau vài giây nhé.'
    });
  }
}
