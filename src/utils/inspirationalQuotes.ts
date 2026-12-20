export interface InspirationalQuote {
  id: string;
  text: string;
  author: string;
  topic: 'Nỗ lực' | 'Bình an' | 'Tập trung' | 'Học hỏi' | 'Tích cực';
}

export interface TimeGreeting {
  headline: string;
  subline: string;
  periodLabel: string;
  icon: string;
}

const MORNING_SUBLINES = [
  'Chúc bạn một buổi sáng thật nhẹ nhàng, tỉnh táo và tràn đầy năng lượng tích cực.',
  'Khởi đầu ngày mới thật vững vàng nhé — từng việc nhỏ làm tốt sẽ tạo nên một ngày tuyệt vời.',
  'Hít một hơi thật sâu, mỉm cười và bắt đầu ngày mới theo nhịp riêng của bạn.'
];

const NOON_SUBLINES = [
  'Đừng quên nghỉ ngơi và nạp năng lượng giữa trưa để buổi chiều làm việc thật hiệu quả nhé.',
  'Bạn đã đi được nửa chặng đường hôm nay rồi — thư giãn một chút rồi tiếp tục thật nhẹ nhàng.',
  'Ăn trưa ngon miệng và cho bản thân vài phút thả lỏng nhé!'
];

const AFTERNOON_SUBLINES = [
  'Giữ nhịp tập trung thật tốt cho buổi chiều nhé — bạn đang làm rất tuyệt rồi.',
  'Thêm một chút bền bỉ nữa thôi, mọi đầu việc hôm nay sẽ hoàn thành gọn gàng.',
  'Chúc buổi chiều của bạn trôi qua thật suôn sẻ và gặp nhiều điều vui.'
];

const EVENING_SUBLINES = [
  'Cảm ơn bạn vì đã cố gắng hết mình trong hôm nay. Hãy dành thời gian nghỉ ngơi thật trọn vẹn.',
  'Buổi tối bình yên nhé — khép lại những bận rộn và nạp lại năng lượng cho ngày mai.',
  'Hôm nay bạn đã vất vả rồi, nhớ thư giãn và chăm sóc bản thân nhé.'
];

const LATE_NIGHT_SUBLINES = [
  'Đã khá khuya rồi, làm gọn việc còn dang dở và nghỉ sớm để giữ gìn sức khỏe nhé.',
  'Nghỉ ngơi sớm giúp ngày mai của bạn sáng suốt và nhiều năng lượng hơn đấy.'
];

function getDaySeed(date: Date): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}

export function extractShortUserName(displayName?: string | null): string {
  if (!displayName || !displayName.trim()) return '';
  const parts = displayName.trim().split(/\s+/);
  // In Vietnamese names (e.g. "Nguyễn Văn Hùng"), the last word is the friendly given name
  return parts[parts.length - 1] || '';
}

export function resolveEffectiveSalutation(
  preferredName?: string | null,
  fallbackDisplayName?: string | null
): string {
  const custom = (preferredName || '').trim().slice(0, 40);
  if (custom) return custom;
  return extractShortUserName(fallbackDisplayName);
}

export function getTimeBasedGreeting(
  now: Date = new Date(),
  displayName?: string | null,
  exactName = false
): TimeGreeting {
  const hour = now.getHours();
  const shortName = exactName
    ? (displayName || '').trim().slice(0, 40)
    : extractShortUserName(displayName);
  const nameSuffix = shortName ? `, ${shortName}` : '';
  const seed = getDaySeed(now);

  if (hour >= 5 && hour < 11) {
    return {
      headline: `Chào buổi sáng${nameSuffix}`,
      subline: MORNING_SUBLINES[seed % MORNING_SUBLINES.length],
      periodLabel: 'Buổi sáng',
      icon: 'wb_sunny'
    };
  }
  if (hour >= 11 && hour < 14) {
    return {
      headline: `Chào buổi trưa${nameSuffix}`,
      subline: NOON_SUBLINES[seed % NOON_SUBLINES.length],
      periodLabel: 'Buổi trưa',
      icon: 'light_mode'
    };
  }
  if (hour >= 14 && hour < 18) {
    return {
      headline: `Chào buổi chiều${nameSuffix}`,
      subline: AFTERNOON_SUBLINES[seed % AFTERNOON_SUBLINES.length],
      periodLabel: 'Buổi chiều',
      icon: 'wb_twilight'
    };
  }
  if (hour >= 18 && hour < 22) {
    return {
      headline: `Chào buổi tối${nameSuffix}`,
      subline: EVENING_SUBLINES[seed % EVENING_SUBLINES.length],
      periodLabel: 'Buổi tối',
      icon: 'nights_stay'
    };
  }
  return {
    headline: `Chúc ngủ ngon${nameSuffix}`,
    subline: LATE_NIGHT_SUBLINES[seed % LATE_NIGHT_SUBLINES.length],
    periodLabel: 'Đêm muộn',
    icon: 'bedtime'
  };
}

export const INSPIRATIONAL_QUOTES: InspirationalQuote[] = [
  {
    id: 'q1',
    text: 'Hành trình vạn dặm bắt đầu từ một bước chân.',
    author: 'Lão Tử',
    topic: 'Nỗ lực'
  },
  {
    id: 'q2',
    text: 'Không có áp lực, không có kim cương. Mỗi thử thách hôm nay là nền tảng cho sự vững vàng ngày mai.',
    author: 'Thomas Carlyle',
    topic: 'Nỗ lực'
  },
  {
    id: 'q3',
    text: 'Thở vào, tôi biết tôi đang thở vào. Thở ra, tôi mỉm cười với giây phút hiện tại.',
    author: 'Thiền sư Thích Nhất Hạnh',
    topic: 'Bình an'
  },
  {
    id: 'q4',
    text: 'Cách duy nhất để làm nên những việc tuyệt vời là yêu công việc mình đang làm.',
    author: 'Steve Jobs',
    topic: 'Tập trung'
  },
  {
    id: 'q5',
    text: 'Đừng chờ đợi cơ hội hoàn hảo, hãy nắm lấy khoảnh khắc hiện tại và làm cho nó trở nên hoàn hảo.',
    author: 'Khuyết danh',
    topic: 'Tích cực'
  },
  {
    id: 'q6',
    text: 'Thành công không phải là đích đến cuối cùng, thất bại cũng chẳng phải vực sâu; điều quan trọng là lòng can đảm để bước tiếp.',
    author: 'Winston Churchill',
    topic: 'Nỗ lực'
  },
  {
    id: 'q7',
    text: 'Mỗi ngày tiến bộ thêm 1%, sau một năm bạn sẽ trở thành phiên bản tốt hơn gấp 37 lần.',
    author: 'James Clear',
    topic: 'Học hỏi'
  },
  {
    id: 'q8',
    text: 'Kỷ luật là cây cầu nối giữa mục tiêu và thành tựu.',
    author: 'Jim Rohn',
    topic: 'Tập trung'
  },
  {
    id: 'q9',
    text: 'Sự bình yên đến từ bên trong. Đừng tìm kiếm nó ở bên ngoài.',
    author: 'Đức Phật Thích Ca',
    topic: 'Bình an'
  },
  {
    id: 'q10',
    text: 'Chỉ cần bạn không dừng lại, đi chậm một chút cũng chẳng sao cả.',
    author: 'Khổng Tử',
    topic: 'Nỗ lực'
  },
  {
    id: 'q11',
    text: 'Bạn không cần phải nhìn thấy toàn bộ cầu thang, chỉ cần bước bước đầu tiên với niềm tin.',
    author: 'Martin Luther King Jr.',
    topic: 'Tích cực'
  },
  {
    id: 'q12',
    text: 'Học hỏi là kho báu sẽ theo chủ nhân đi khắp mọi nơi.',
    author: 'Ngạn ngữ phương Đông',
    topic: 'Học hỏi'
  },
  {
    id: 'q13',
    text: 'Chất lượng cuộc sống của bạn phụ thuộc vào chất lượng những suy nghĩ của bạn.',
    author: 'Marcus Aurelius',
    topic: 'Bình an'
  },
  {
    id: 'q14',
    text: 'Làm tốt từng việc nhỏ với sự tử tế lớn, kết quả xứng đáng sẽ tự tìm đến.',
    author: 'Khuyết danh',
    topic: 'Tập trung'
  },
  {
    id: 'q15',
    text: 'Giữa những khó khăn luôn ẩn chứa cơ hội.',
    author: 'Albert Einstein',
    topic: 'Tích cực'
  },
  {
    id: 'q16',
    text: 'Không có việc gì khó, chỉ sợ lòng không bền.',
    author: 'Chủ tịch Hồ Chí Minh',
    topic: 'Nỗ lực'
  },
  {
    id: 'q17',
    text: 'Hãy biết ơn những gì bạn đang có, trong khi vẫn bền bỉ theo đuổi những điều bạn mơ ước.',
    author: 'Roy T. Bennett',
    topic: 'Bình an'
  },
  {
    id: 'q18',
    text: 'Tập trung vào điều bạn có thể kiểm soát, nhẹ lòng buông bỏ những gì nằm ngoài tầm tay.',
    author: 'Epictetus',
    topic: 'Bình an'
  },
  {
    id: 'q19',
    text: 'Nụ cười và sự chân thành là con đường ngắn nhất chạm tới lòng người.',
    author: 'Dale Carnegie',
    topic: 'Tích cực'
  },
  {
    id: 'q20',
    text: 'Đừng so sánh chương 1 của bạn với chương 20 của người khác — cứ vững vàng đi trên hành trình của riêng mình.',
    author: 'Khuyết danh',
    topic: 'Tích cực'
  },
  {
    id: 'q21',
    text: 'Thời gian tốt nhất để trồng một cái cây là 20 năm trước. Thời gian tốt thứ hai chính là ngay hôm nay.',
    author: 'Ngạn ngữ cổ',
    topic: 'Nỗ lực'
  },
  {
    id: 'q22',
    text: 'Kiên nhẫn, bền bỉ và mồ hôi là công thức bất bại dẫn đến thành công.',
    author: 'Napoleon Hill',
    topic: 'Nỗ lực'
  },
  {
    id: 'q23',
    text: 'Mỗi buổi sáng thức dậy là một cơ hội mới để viết nên một ngày tốt đẹp hơn hôm qua.',
    author: 'Khuyết danh',
    topic: 'Tích cực'
  },
  {
    id: 'q24',
    text: 'Người làm chủ được thời gian và cảm xúc của mình sẽ làm chủ được cuộc đời mình.',
    author: 'Seneca',
    topic: 'Tập trung'
  },
  {
    id: 'q25',
    text: 'Sự chuẩn bị kỹ lưỡng hôm nay là chìa khóa cho sự tự tin ngày mai.',
    author: 'Alexander Graham Bell',
    topic: 'Học hỏi'
  },
  {
    id: 'q26',
    text: 'Bắt đầu từ nơi bạn đang đứng, dùng những gì bạn đang có và làm hết sức có thể.',
    author: 'Arthur Ashe',
    topic: 'Nỗ lực'
  },
  {
    id: 'q27',
    text: 'Một tâm trí bình tĩnh mang lại sức mạnh nội tâm và sự sáng suốt trong mọi quyết định.',
    author: 'Đạt Lai Lạt Ma',
    topic: 'Bình an'
  },
  {
    id: 'q28',
    text: 'Kiến thức là sức mạnh, nhưng hành động mới là thứ biến kiến thức thành giá trị.',
    author: 'Tony Robbins',
    topic: 'Học hỏi'
  },
  {
    id: 'q29',
    text: 'Thái độ tích cực không giải quyết hết mọi vấn đề, nhưng nó giúp bạn đủ tỉnh táo để giải quyết từng vấn đề một.',
    author: 'Khuyết danh',
    topic: 'Tích cực'
  },
  {
    id: 'q30',
    text: 'Hãy làm việc trong thầm lặng và để thành quả tự lên tiếng.',
    author: 'Frank Ocean',
    topic: 'Tập trung'
  },
  {
    id: 'q31',
    text: 'Mọi chuyên gia đều từng là người mới bắt đầu.',
    author: 'Helen Hayes',
    topic: 'Học hỏi'
  },
  {
    id: 'q32',
    text: 'Đừng ngại bước chậm, chỉ ngại đứng yên một chỗ.',
    author: 'Tục ngữ phương Đông',
    topic: 'Nỗ lực'
  },
  {
    id: 'q33',
    text: 'Hạnh phúc không phải là có tất cả mọi thứ, mà là trân trọng những điều tốt đẹp đang hiện hữu ngay lúc này.',
    author: 'Khuyết danh',
    topic: 'Bình an'
  },
  {
    id: 'q34',
    text: 'Làm xong một việc quan trọng luôn giá trị hơn bắt đầu mười việc dang dở.',
    author: 'Peter Drucker',
    topic: 'Tập trung'
  },
  {
    id: 'q35',
    text: 'Năng lượng tích cực bạn trao đi hôm nay sẽ luôn tìm cách quay trở lại với bạn.',
    author: 'Khuyết danh',
    topic: 'Tích cực'
  },
  {
    id: 'q36',
    text: 'Sự tử tế chẳng tốn một xu nào, nhưng lại có thể làm bừng sáng cả một ngày của ai đó.',
    author: 'Khuyết danh',
    topic: 'Tích cực'
  }
];

export function getDailyQuoteIndex(now: Date = new Date()): number {
  const seed = getDaySeed(now);
  return seed % INSPIRATIONAL_QUOTES.length;
}

export function getNextQuoteIndex(currentIndex: number): number {
  if (INSPIRATIONAL_QUOTES.length <= 1) return 0;
  let next = Math.floor(Math.random() * INSPIRATIONAL_QUOTES.length);
  if (next === currentIndex) {
    next = (currentIndex + 1) % INSPIRATIONAL_QUOTES.length;
  }
  return next;
}

function formatVietnameseTimeRangeForSpeech(raw: string): string {
  return raw
    .replace(/(\d{1,2}):00\b/g, '$1 giờ')
    .replace(/(\d{1,2}):(\d{2})\b/g, '$1 giờ $2')
    .replace(/\s*[-–—]\s*/g, ' đến ');
}

function formatVietnameseDateLabelForSpeech(todayLabel: string): string {
  // e.g. "Thứ 7, 19/12" -> "Thứ 7, ngày 19 tháng 12"
  return todayLabel.replace(/(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?/g, (_m, d, mo, y) =>
    y ? `ngày ${Number(d)} tháng ${Number(mo)} năm ${y}` : `ngày ${Number(d)} tháng ${Number(mo)}`
  );
}

/**
 * Builds a natural, warm Vietnamese spoken welcome script combining:
 * 1. Time-based greeting with user's short name
 * 2. Today's date & work shift (if any)
 * 3. Warm greeting subline
 * 4. Today's inspirational quote
 */
export function buildWelcomeSpokenText(params: {
  greeting: TimeGreeting;
  todayLabel?: string;
  todayShiftSummary?: string;
  weatherSpokenSummary?: string;
  quote?: InspirationalQuote;
}): string {
  const parts: string[] = [];

  if (params.greeting.headline) {
    parts.push(`${params.greeting.headline}.`);
  }

  if (params.todayLabel) {
    const spokenDate = formatVietnameseDateLabelForSpeech(params.todayLabel);
    if (params.todayShiftSummary && params.todayShiftSummary.trim()) {
      const spokenShift = formatVietnameseTimeRangeForSpeech(
        params.todayShiftSummary.replace(/[()]/g, ', ').replace(/\s*,\s*,/g, ',')
      );
      parts.push(`Hôm nay là ${spokenDate}, ${spokenShift}.`);
    } else {
      parts.push(`Hôm nay là ${spokenDate}.`);
    }
  }

  if (params.weatherSpokenSummary && params.weatherSpokenSummary.trim()) {
    parts.push(params.weatherSpokenSummary.trim());
  }

  if (params.greeting.subline) {
    parts.push(params.greeting.subline.replace(/[—–]/g, ', '));
  }

  if (params.quote?.text) {
    const cleanedQuote = params.quote.text.replace(/[“”"]/g, '').replace(/[—–]/g, ', ');
    parts.push(cleanedQuote);
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
