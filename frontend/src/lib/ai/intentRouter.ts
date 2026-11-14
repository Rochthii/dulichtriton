/**
 * ─────────────────────────────────────────────────────────────────────────────
 * INTENT ROUTER & TRUTH ANCHOR GUARD (Single Responsibility)
 * Du Lịch Tri Tôn AI Assistant System
 * 
 * Phân luồng câu hỏi theo 4 Luồng Tối Ưu (Quad-Path Hybrid Architecture):
 * 1. SOS_EMERGENCY: Cứu hộ khẩn cấp (< 30ms)
 * 2. CACHED_HOT: Câu hỏi phổ biến trong RAM (< 50ms)
 * 3. LOCAL_POI_FAST: 80% tra cứu 149 POIs & văn hóa qua Groq LPU (< 250ms)
 * 4. REALTIME_GROUNDED_SEARCH: 20% tin tức/thời tiết qua Gemini Google Search
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { generateCanonicalSosMarkdown } from '../sosPayloadValidator';

export type QueryIntent = 'SOS_EMERGENCY' | 'CACHED_HOT' | 'LOCAL_POI_FAST' | 'REALTIME_GROUNDED_SEARCH';

export interface IntentAnalysisResult {
  intent: QueryIntent;
  confidence: number;
  reason: string;
  emergencyPayload?: string;
}

/**
 * Chuyển đổi chuỗi tiếng Việt sang dạng không dấu (accent folding / ASCII)
 */
export function removeVietnameseDiacritics(str: string): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

// 1.1 Mẫu tín hiệu khẩn cấp rõ ràng (Explicit Distress Patterns - Cả có dấu & không dấu)
const EXPLICIT_DISTRESS_PATTERNS = [
  // Cứu hộ, cứu nạn, kêu cứu
  /\b(cứu\s*hộ|cuu\s*ho|cứu\s*nạn|cuu\s*nan|cứu\s*với|cuu\s*voi|cứu\s*tôi|cuu\s*toi|cứu\s*gấp|cuu\s*gap)\b/i,
  /\b(khẩn\s*cấp|khan\s*cap|sos)\b/i,
  // Cấp cứu y tế & tai nạn
  /\b(cấp\s*cứu|cap\s*cuu|xe\s*cấp\s*cứu|xe\s*cap\s*cuu|115)\b/i,
  /\b(tai\s*nạn|tai\s*nan|té\s*xe|te\s*xe|ngã\s*xe|nga\s*xe|đâm\s*xe|dam\s*xe|lật\s*xe|lat\s*xe)\b/i,
  /\b(rắn\s*cắn|ran\s*can|ong\s*đốt|ong\s*dot|đuối\s*nước|duoi\s*nuoc|chìm\s*xuồng|chim\s*xuong)\b/i,
  // Sự cố địa hình & xe cộ vùng đèo núi
  /\b(lạc\s*đường|lac\s*duong|mất\s*tích|mat\s*tich|mắc\s*kẹt|mac\s*ket)\b/i,
  /\b(hỏng\s*xe|hong\s*xe|thủng\s*lốp|thung\s*lop|bể\s*bánh|be\s*banh|hết\s*xăng|het\s*xang)\b/i,
  /\b(sạt\s*lở|sat\s*lo|lũ\s*quét|lu\s*quet|lũ\s*rừng|lu\s*rung)\b/i,
  // Báo cháy & hỏa hoạn
  /\b(báo\s*cháy|bao\s*chay|đang\s*cháy|dang\s*chay|cháy\s*rừng|chay\s*rung|cứu\s*hỏa|cuu\s*hoa|dập\s*lửa|dap\s*lua|hỏa\s*hoạn|hoa\s*hoan|114)\b/i,
  /(cháy|chay).*?(cứu|gấp|khẩn\s*cấp|khan\s*cap|114)/i,
];

// 1.2 Mẫu cơ quan hỗ trợ khẩn cấp (Cần phân biệt với câu hỏi tìm đường / tham quan)
const INSTITUTIONAL_PATTERNS = [
  /\b(bệnh\s*viện|benh\s*vien|trung\s*tâm\s*y\s*tế|trung\s*tam\s*y\s*te)\b/i,
  /\b(công\s*an|cong\s*an|cảnh\s*sát|canh\s*sat|113)\b/i,
];

// Từ khóa biểu thị ý định tham quan, tìm hiểu địa chỉ KHÔNG PHẢI khẩn cấp
const BENIGN_INQUIRY_PATTERNS = [
  /\b(tham\s*quan|check-in|chụp\s*ảnh|chup\s*anh|ngắm\s*cảnh|ngam\s*canh|lịch\s*sử|lich\s*su|thuyết\s*minh|thuyet\s*minh)\b/i,
  /\b(ở\s*đâu|o\s*dau|ở\s*đường\s*nào|o\s*duong\s*nao|địa\s*chỉ|dia\s*chi|ở\s*xã\s*nào|o\s*xa\s*nao|chỉ\s*đường|chi\s*duong)\b/i,
  /\b(mấy\s*giờ\s*mở\s*cửa|may\s*gio\s*mo\s*cua|giờ\s*làm\s*việc|gio\s*lam\s*viec)\b/i,
];

// Từ khóa khẳng định tính cấp bách khi nhắc đến cơ quan
const URGENCY_MODIFIERS = [
  /\b(gấp|gap|khẩn\s*cấp|khan\s*cap|cứu|cuu|cấp\s*cứu|cap\s*cuu|tai\s*nạn|tai\s*nan|hỗ\s*trợ\s*gấp|ho\s*tro\s*gap)\b/i,
  /\b(bị\s*thương|bi\s*thuong|ngộ\s*độc|ngo\s*doc|bất\s*tỉnh|bat\s*tinh|ngất\s*xỉu|ngat\s*xiu|chảy\s*máu|chay\s*mau)\b/i,
  /\b(hỗ\s*trợ|ho\s*tro|giúp|giup)\b/i,
];

// 2. Từ khóa cần thông tin thời gian thực Internet (Google Search)
// CHỈ kích hoạt khi THỰC SỰ cần live Internet data mà LocalRAG + WeatherCache không đáp ứng được.
// Các từ như "hôm nay", "bây giờ", "có mở không" → Groq + WeatherCache đủ xử lý, không cần Search.
const REALTIME_SEARCH_PATTERNS = [
  // 1. Xác nhận lịch sự kiện/lễ hội cụ thể của năm hiện tại
  /lễ hội.*năm nay.*có.*không|có tổ chức.*năm nay|năm nay có.*lễ hội/i,
  /khinh khí cầu.*năm nay|lịch bay.*khinh khí cầu|đua bò.*lịch.*năm nay/i,
  // 2. Giá vé / chi phí mới nhất (có thể thay đổi thường xuyên)
  /giá vé.*mới nhất|giá.*hiện tại.*vé|phí tham quan.*mới/i,
  // 3. Tin tức khẩn cấp / sự cố vừa xảy ra
  /tin tức.*mới|vừa xảy ra|đang xảy ra.*tai nạn|sự cố.*giao thông/i,
  // 4. Cảnh báo thời tiết/địa hình khẩn cấp
  /đường.*ngập.*chưa|sạt lở.*vừa|lũ.*hiện tại|nguy hiểm.*đường/i,
];


/**
 * Phân tích ý định câu hỏi chỉ trong < 1ms bằng High-Speed RegEx Matrix
 */
export function routeQueryIntent(userQuery: string): IntentAnalysisResult {
  const clean = (userQuery || '').trim();
  const lower = clean.toLowerCase();
  const unaccented = removeVietnameseDiacritics(lower);

  // ── LUỒNG 1: SOS KHẨN CẤP (< 30ms) ─────────────────────────────────────────
  // 1.1 Khớp trực tiếp các mẫu kêu cứu rõ ràng (hỗ trợ cả tiếng Việt có dấu & không dấu)
  for (const pattern of EXPLICIT_DISTRESS_PATTERNS) {
    if (pattern.test(lower) || pattern.test(unaccented)) {
      return {
        intent: 'SOS_EMERGENCY',
        confidence: 1.0,
        reason: `Matched explicit emergency distress pattern: ${pattern}`,
        emergencyPayload: generateCanonicalSosMarkdown(),
      };
    }
  }

  // 1.2 Khớp các cơ quan cứu hộ (Bệnh viện / Công an) nhưng LOẠI TRỪ câu hỏi tham quan / hỏi đường đơn thuần
  for (const instPattern of INSTITUTIONAL_PATTERNS) {
    if (instPattern.test(lower) || instPattern.test(unaccented)) {
      const isBenignInquiry = BENIGN_INQUIRY_PATTERNS.some((p) => p.test(lower) || p.test(unaccented));
      const hasUrgency = URGENCY_MODIFIERS.some((p) => p.test(lower) || p.test(unaccented));

      // Nếu có dấu hiệu tham quan / hỏi thông tin địa điểm và KHÔNG CÓ yếu tố cấp bách -> Bỏ qua SOS
      if (isBenignInquiry && !hasUrgency) {
        continue;
      }

      // Ngược lại, kích hoạt SOS hỗ trợ khẩn cấp
      return {
        intent: 'SOS_EMERGENCY',
        confidence: 0.95,
        reason: `Matched institutional emergency contact pattern: ${instPattern}`,
        emergencyPayload: generateCanonicalSosMarkdown(),
      };
    }
  }

  // ── LUỒNG 4: THỜI GIAN THỰC & GOOGLE SEARCH (<5%) ───────────────────────
  // Chỉ kích hoạt cho xác nhận sự kiện năm nay, giá vé mới nhất, tin tức/sự cố khẩn.
  for (const pattern of REALTIME_SEARCH_PATTERNS) {
    if (pattern.test(lower)) {
      return {
        intent: 'REALTIME_GROUNDED_SEARCH',
        confidence: 0.95,
        reason: `Requires real-time Internet search: ${pattern}`,
      };
    }
  }

  // ── LUỒNG 3: TRA CỨU TĨNH 149 POIS, ẨM THỰC, LỊCH TRÌNH (>95%) ─────────
  // Mọi câu hỏi còn lại (kể cả "hôm nay", "bây giờ", "có mở không"...) → Groq LPU + WeatherCache
  return {
    intent: 'LOCAL_POI_FAST',
    confidence: 0.9,
    reason: 'Standard POI, Food, Culture, Itinerary lookup. Route to high-speed LPU.',
  };
}

/**
 * MỎ NEO CHÂN LÝ (TRUTH ANCHOR) — VIỆC 3: Mở rộng RegEx ngữ nghĩa biến thể
 * Kiểm duyệt và thanh lọc phản hồi từ LLM/Google Search trước khi trả về cho người dùng
 */
export function applyTruthAnchor(generatedText: string): string {
  let text = generatedText;

  // 1. Sửa "gà nướng" → "gà đốt" trong mọi bối cảnh Ô Thum / lá chúc
  //    RegEx ngữ nghĩa: bắt bất kỳ biến thể nào của "gà + nướng" khi có yếu tố Ô Thum / Hồ Ô Thum / lá chúc
  text = text.replace(
    /gà\s+(\w+\s+){0,3}nướng(\s+\w+){0,4}(ô\s*thum|o\s*thum|lá\s*chúc|thát\s*sơn)/gi,
    (match) => match.replace(/nướng/gi, 'đốt')
  );
  // Bắt chiều ngược: "nướng ... ô thum"
  text = text.replace(
    /(nướng)(\s+\w+){0,4}(ô\s*thum|hồ\s*ô\s*thum)/gi,
    (match) => match.replace(/nướng/gi, 'đốt')
  );
  // Trường hợp trực tiếp
  text = text.replace(/gà nướng ô thum/gi, 'Gà đốt Ô Thum');
  text = text.replace(/gà nướng lá chúc/gi, 'Gà đốt lá chúc');
  text = text.replace(/gà nướng than hồng/gi, 'Gà đốt than hồng');
  text = text.replace(/gà nướng thủ công/gi, 'Gà đốt thủ công');
  text = text.replace(/gà nướng truyền thống/gi, 'Gà đốt truyền thống');

  // 2. Sửa lỗi bún cá Tri Tôn bị mô tả sai (nấu mắm / bún nước lèo)
  if (/bún cá/i.test(text)) {
    text = text.replace(/mắm cá linh/gi, 'nghệ tươi và củ ngải bún');
    text = text.replace(/bún nước lèo/gi, 'bún cá củ ngải Khmer');
    text = text.replace(/nước dùng mắm/gi, 'nước dùng xương ống thanh ngọt');
    text = text.replace(/nấu bằng mắm/gi, 'nấu bằng nghệ tươi và củ ngải bún giã nhuyễn');
  }

  // 3. Sửa lỗi chính tả bản địa: "trái trúc", "lá trúc" -> "trái chúc", "lá chúc"
  text = text.replace(/trái trúc/gi, 'trái chúc');
  text = text.replace(/lá trúc/gi, 'lá chúc');
  text = text.replace(/cây trúc bảy núi/gi, 'cây chúc Bảy Núi');

  // 4. Loại bỏ các tên quán ảo không có thật
  text = text.replace(
    /quán sáu búp|quán rô thum|quán tuấn tới|quán mười hai|quán tám lúa/gi,
    'quán gà đốt Ô Thum bản địa'
  );

  // 5. Sửa nhầm địa giới hành chính xã
  //    Quán gà đốt ven hồ thuộc XÃ Ô LÂM, không phải TT. Tri Tôn
  text = text.replace(
    /(gà đốt|gà nướng|ô thum)[^.]{0,50}(thị trấn tri tôn|tt\. tri tôn)/gi,
    (match) => match.replace(/thị trấn tri tôn|tt\. tri tôn/gi, 'Xã Ô Lâm, Tri Tôn')
  );

  // 6. Deterministic Evidence Link Injection (Nếu chưa có link trong text)
  if (!text.includes('google.com/maps') && !text.includes('Tôi chỉ hỗ trợ các nội dung liên quan')) {
    const knownSpots = [
      { name: 'Hồ Tà Pạ', query: 'Hồ+Tà+Pạ+Xã+Núi+Tô+Tri+Tôn+An+Giang', tag: 'hotapa' },
      { name: 'Gà Đốt Ô Thum', query: 'Gà+Đốt+Ô+Thum+Xã+Ô+Lâm+Tri+Tôn+An+Giang', tag: 'gadotothum' },
      { name: 'Đồi Tức Dụp', query: 'Khu+du+lịch+Đồi+Tức+Dụp+Xã+An+Tức+Tri+Tôn+An+Giang', tag: 'doitucdup' },
      { name: 'Chùa Xvayton', query: 'Chùa+Xvayton+Thị+trấn+Tri+Tôn+An+Giang', tag: 'chuaxvayton' },
      { name: 'Chùa Xà Tón', query: 'Chùa+Xvayton+Thị+trấn+Tri+Tôn+An+Giang', tag: 'chuaxvayton' },
      { name: 'Cổng Trời Koh Kas', query: 'Cổng+Trời+Koh+Kas+Xã+Châu+Lăng+Tri+Tôn+An+Giang', tag: 'congtroikohkas' },
      { name: 'Cổng Trời Tri Tôn', query: 'Cổng+Trời+Koh+Kas+Xã+Châu+Lăng+Tri+Tôn+An+Giang', tag: 'congtroikohkas' },
      { name: 'Núi Cô Tô', query: 'Núi+Cô+Tô+Xã+Cô+Tô+Tri+Tôn+An+Giang', tag: 'nuicoto' },
      { name: 'Hồ Soài Chek', query: 'Hồ+Soài+Chek+Xã+Núi+Tô+Tri+Tôn+An+Giang', tag: 'hosoaichek' },
      { name: 'Con Đường Tơ Lụa', query: 'Con+Đường+Tơ+Lụa+Xã+Núi+Tô+Tri+Tôn+An+Giang', tag: 'conduongtoluatriton' },
      { name: 'Đu Đủ Đâm Rina', query: 'Đu+Đủ+Đâm+Rina+Xã+Châu+Lăng+Tri+Tôn+An+Giang', tag: 'dududamrina' },
    ];

    const matchedSpot = knownSpots.find((s) => text.toLowerCase().includes(s.name.toLowerCase()));
    if (matchedSpot) {
      text += `\n\n[📍 Chỉ đường Google Maps](https://www.google.com/maps/search/?api=1&query=${matchedSpot.query})  •  [▶ Xem TikTok Video](https://www.tiktok.com/tag/${matchedSpot.tag})`;
    }
  }

  return text;
}
