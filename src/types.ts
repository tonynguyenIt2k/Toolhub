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
  sortOrder?: number;
  createdAt?: string;
  updatedAt?: string;
}
