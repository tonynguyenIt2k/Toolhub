export interface ToolItem {
  id: string;
  userId?: string;
  name: string;        // Tên công cụ (VD: Check bảo hành Xiaomi DGCare)
  label: string;       // Nhãn nút (VD: Xiaomi VN, Giá thu cũ, 6060)
  url: string;         // Đường dẫn URL (VD: https://www.mi.com/vn/support)
  category: string;    // Nhóm phân loại
  icon?: string;       // Tên icon Material Symbols Outlined
  isPinned?: boolean;  // Đã ghim lên đầu
  clickCount: number;  // Số lượt bấm
  createdAt?: string;
  updatedAt?: string;
}

export type CategoryFilter = 'all' | 'pinned' | string;

export type TaskPriority = 'low' | 'medium' | 'high';

export interface TaskItem {
  id: string;
  userId?: string;
  title: string;
  completed: boolean;
  priority: TaskPriority;
  dueDate?: string; // YYYY-MM-DD (ngày hiện việc; đến ngày mới hiện, hết ngày tự xoá)
  dueTime?: string;
  note?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type ShiftCategory = 'morning' | 'afternoon' | 'full' | 'off' | 'other';

export interface ScheduleEntry {
  id: string;
  userId?: string;
  dayLabel: string;
  dateStr?: string;
  weekdayKey?: string;
  shiftName: string;
  shiftType: ShiftCategory;
  timeRange?: string;
  note?: string;
  isCoveredByOther?: boolean;
  coveredBy?: string;
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type StudySession = 'morning' | 'afternoon' | 'evening';
export type StudyMode = 'offline' | 'online' | 'exam';
export type StudyColor = 'cobalt' | 'emerald' | 'amber' | 'violet' | 'rose' | 'slate';

export interface StudyEntry {
  id: string;
  userId?: string;
  subject: string;       // Tên môn học (VD: Lập trình Web)
  weekdayKey: string;    // T2..T7, CN
  session: StudySession; // morning | afternoon | evening
  startTime?: string;    // VD: 07:30
  endTime?: string;      // VD: 10:00
  periods?: string;      // VD: Tiết 1 - 3
  room?: string;         // Phòng học hoặc link Online (VD: A2-304)
  instructor?: string;   // Giảng viên
  mode: StudyMode;       // offline | online | exam
  dateStr?: string;      // Ngày cụ thể (DD/MM) nếu là lịch thi hoặc học bù
  note?: string;         // Ghi chú thêm
  color?: StudyColor;    // Màu nhấn phân biệt môn
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}

export type PersonalEventCategory =
  | 'wedding'
  | 'birthday'
  | 'family'
  | 'travel'
  | 'health'
  | 'other';

export interface PersonalEvent {
  id: string;
  userId?: string;
  title: string;                   // VD: Đám cưới bạn Minh, Sinh nhật mẹ
  category: PersonalEventCategory; // wedding | birthday | family | travel | health | other
  dateStr: string;                 // DD/MM/YYYY
  weekdayKey: string;              // T2..T7, CN
  allDay: boolean;                 // Sự kiện cả ngày hay theo khung giờ
  startTime?: string;              // VD: 11:00
  endTime?: string;                // VD: 14:00
  location?: string;               // Địa điểm (VD: Nhà hàng White Palace)
  repeatYearly?: boolean;          // Lặp lại hàng năm (sinh nhật, kỷ niệm...)
  note?: string;                   // Ghi chú (xin nghỉ, quà tặng, tiền mừng...)
  createdAt?: string;
  updatedAt?: string;
}

export type QuickNoteColor = 'default' | 'amber' | 'sky' | 'emerald' | 'rose';

export interface QuickNote {
  id: string;
  userId?: string;
  title?: string;
  content: string;
  color: QuickNoteColor;
  isPinned: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type WarrantyStatus =
  | 'received'
  | 'dispatching'
  | 'repairing'
  | 'returning'
  | 'at_shop'
  | 'returned_to_customer';

export interface WarrantyOrder {
  id: string;
  userId?: string;
  soCode: string;          // VD: SO.679VX.26.12.000013
  receivedAt: string;      // VD: 20/12/26 21:01
  dueAt: string;           // VD: 17/01/27 20:35
  status: WarrantyStatus;  // 6 trạng thái màu chuẩn CellphoneS
  customerContacted?: boolean; // Khi ở trạng thái "at_shop": false = Chưa LH, true = Đã LH
  customerInfo?: string;   // Tên khách / SĐT (tùy chọn)
  deviceName?: string;     // Tên máy / lỗi (tùy chọn)
  note?: string;           // Ghi chú thêm (tùy chọn)
  createdAt?: string;
  updatedAt?: string;
}

