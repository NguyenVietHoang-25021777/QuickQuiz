import {
  BASIC_QUESTION_TYPES,
  INTERACTIVE_QUESTION_TYPES,
  QUESTION_TYPE_META,
  type QuestionType,
} from '../types/quiz';

export interface QuestionTextTemplateItem {
  type: QuestionType;
  label: string;
  group: 'basic' | 'interactive';
  isNew?: boolean;
  syntaxHint: string;
  template: string;
}

export const QUESTION_TEXT_TEMPLATES: Record<Exclude<QuestionType, 'poll'>, QuestionTextTemplateItem> = {
  single_choice: {
    type: 'single_choice',
    label: QUESTION_TYPE_META.single_choice.label,
    group: 'basic',
    syntaxHint: 'Đánh dấu đáp án đúng bằng dấu * trước chữ cái (*B.) hoặc dòng "Đáp án: B".',
    template: `Câu 1: [Trắc nghiệm] Đơn vị đo công suất trong hệ SI là gì?
A. Jun (J)
*B. Oát (W)
C. Niutơn (N)
D. Vôn (V)
Giải thích: Công suất P = A / t có đơn vị là J/s, gọi là Oát (W).`,
  },

  multi_select: {
    type: 'multi_select',
    label: QUESTION_TYPE_META.multi_select.label,
    group: 'basic',
    syntaxHint: 'Đánh dấu từ 2 phương án đúng trở lên bằng dấu * hoặc dòng "Đáp án: A, C".',
    template: `Câu 2: [Chọn nhiều] Chọn tất cả các số nguyên tố trong danh sách sau:
*A. 2
B. 4
*C. 7
D. 9
Giải thích: 2 và 7 chỉ chia hết cho 1 và chính nó.`,
  },

  true_false: {
    type: 'true_false',
    label: QUESTION_TYPE_META.true_false.label,
    group: 'basic',
    syntaxHint: 'Gồm 2 phương án Đúng / Sai và đánh dấu * hoặc dòng "Đáp án: A".',
    template: `Câu 3: [Đúng/Sai] Nước tinh khiết sôi ở 100°C tại áp suất tiêu chuẩn 1 atm.
*A. Đúng
B. Sai
Giải thích: Ở áp suất 1 atm, nhiệt độ sôi của nước nguyên chất là 100°C.`,
  },

  fill_blank: {
    type: 'fill_blank',
    label: QUESTION_TYPE_META.fill_blank.label,
    group: 'basic',
    syntaxHint: 'Không cần phương án A/B/C/D; ghi các biến thể đáp án ngăn cách bởi dấu |.',
    template: `Câu 4: [Điền chỗ trống] Kết quả của phép tính 15 × 4 bằng bao nhiêu?
Đáp án: 60 | 60.0
Giải thích: 15 nhân 4 bằng 60.`,
  },

  open_ended: {
    type: 'open_ended',
    label: QUESTION_TYPE_META.open_ended.label,
    group: 'basic',
    syntaxHint: 'Gắn nhãn [Câu hỏi mở] và tùy chọn thêm dòng "Gợi ý đáp án:".',
    template: `Câu 5: [Câu hỏi mở] Nêu hai giải pháp thiết thực giúp giảm rác thải nhựa tại trường học.
Gợi ý đáp án: Mang bình nước cá nhân, phân loại rác tại nguồn và hạn chế đồ nhựa dùng một lần.
Giải thích: Học sinh tự trình bày quan điểm và đối chiếu với gợi ý sau khi nộp.`,
  },

  fill_table: {
    type: 'fill_table',
    label: QUESTION_TYPE_META.fill_table.label,
    group: 'basic',
    isNew: true,
    syntaxHint: 'Kẻ bảng bằng dấu |; đặt ô cần học sinh điền trong ngoặc vuông [đáp án].',
    template: `Câu 6: [Điền vào bảng] Hoàn thành bảng thông tin về các nguyên tố hóa học sau:
| Nguyên tố | Ký hiệu | Nguyên tử khối |
| Hydro | [H] | 1 |
| Oxy | O | [16] |
| Cacbon | [C] | 12 |
Giải thích: Hydro có ký hiệu H, Cacbon là C và nguyên tử khối của Oxy là 16.`,
  },

  passage: {
    type: 'passage',
    label: QUESTION_TYPE_META.passage.label,
    group: 'basic',
    syntaxHint:
      'Ghi "Đoạn văn: ..." làm đề bài chung, rồi liệt kê nhiều câu hỏi liên quan bằng "Câu nhỏ 1:", "Câu nhỏ 2:", ...',
    template: `Câu 7: [Đoạn văn] Đọc đoạn văn sau và trả lời các câu hỏi bên dưới:
Đoạn văn: Năng lượng mặt trời là nguồn năng lượng tái tạo sạch, dồi dào và hầu như không phát thải khí nhà kính trong quá trình vận hành. Nhiều quốc gia đang đầu tư mạnh vào điện mặt trời áp mái để giảm phụ thuộc vào nhiên liệu hóa thạch.
Câu nhỏ 1: Theo đoạn văn trên, năng lượng mặt trời có ưu điểm nổi bật nào?
A. Chỉ dùng được vào ban đêm
*B. Sạch, tái tạo và ít phát thải khí nhà kính
C. Gây ô nhiễm tiếng ồn lớn
D. Không thể lắp đặt trên mái nhà
Câu nhỏ 2: Năng lượng mặt trời là nguồn năng lượng không thể tái tạo.
A. Đúng
*B. Sai
Câu nhỏ 3: Nhiều quốc gia đầu tư vào điện mặt trời áp mái để giảm phụ thuộc vào loại nhiên liệu nào?
Đáp án: nhiên liệu hóa thạch | hóa thạch
Giải thích: Đoạn văn nêu rõ năng lượng mặt trời là nguồn tái tạo sạch và giúp giảm phụ thuộc vào nhiên liệu hóa thạch.`,
  },

  interactive_video: {
    type: 'interactive_video',
    label: QUESTION_TYPE_META.interactive_video.label,
    group: 'basic',
    syntaxHint: 'Thêm dòng "Video: <URL YouTube/MP4>" và tùy chọn "Mốc thời gian: <giây>".',
    template: `Câu 8: [Video tương tác] Quan sát video và cho biết bước đầu tiên cần thực hiện là gì?
Video: https://www.youtube.com/watch?v=aqz-KE-bpKQ
Mốc thời gian: 10
*A. Chuẩn bị dụng cụ và kiểm tra an toàn
B. Ghi kết quả trước khi đo
C. Tắt nguồn thiết bị ngay lập tức
D. Bỏ qua bước hiệu chuẩn
Giải thích: Kiểm tra dụng cụ và an toàn luôn là bước đầu tiên trước khi thực hành.`,
  },

  drag_drop: {
    type: 'drag_drop',
    label: QUESTION_TYPE_META.drag_drop.label,
    group: 'interactive',
    syntaxHint: 'Trong dòng "Nội dung:", đặt từ cần kéo thả trong [từ đúng]; thêm "Từ gây nhiễu:" nếu muốn.',
    template: `Câu 9: [Kéo và thả] Kéo các từ thích hợp vào đúng chỗ trống trong câu sau:
Nội dung: Trái Đất quay quanh [Mặt Trời] theo quỹ đạo hình [elip].
Từ gây nhiễu: Mặt Trăng | hình vuông
Giải thích: Các hành tinh trong Hệ Mặt Trời quay quanh Mặt Trời theo quỹ đạo hình elip.`,
  },

  dropdown: {
    type: 'dropdown',
    label: QUESTION_TYPE_META.dropdown.label,
    group: 'interactive',
    syntaxHint: 'Trong dòng "Nội dung:", đặt danh sách lựa chọn trong [*đáp án đúng | nhiễu 1 | nhiễu 2].',
    template: `Câu 10: [Thả xuống] Chọn đáp án chính xác trong từng danh sách thả xuống:
Nội dung: Thủ đô của Việt Nam là [*Hà Nội | Đà Nẵng | Huế] và nằm ở vùng [*Đồng bằng sông Hồng | Tây Nguyên | Đông Nam Bộ].
Giải thích: Hà Nội là thủ đô của Việt Nam, nằm ở vùng Đồng bằng sông Hồng.`,
  },

  categorize: {
    type: 'categorize',
    label: QUESTION_TYPE_META.categorize.label,
    group: 'interactive',
    syntaxHint: 'Mỗi nhóm ghi một dòng "Nhóm <Tên nhóm>: Thẻ 1 | Thẻ 2 | Thẻ 3".',
    template: `Câu 11: [Phân loại] Phân loại các chất sau vào đúng nhóm Kim loại hoặc Phi kim:
Nhóm Kim loại: Sắt | Đồng | Nhôm
Nhóm Phi kim: Oxy | Cacbon | Lưu huỳnh
Giải thích: Sắt, Đồng, Nhôm là kim loại dẫn điện; Oxy, Cacbon, Lưu huỳnh là phi kim.`,
  },

  reorder: {
    type: 'reorder',
    label: QUESTION_TYPE_META.reorder.label,
    group: 'interactive',
    syntaxHint: 'Ghi các mục theo đúng thứ tự dưới dòng "Thứ tự:" bằng gạch đầu dòng (- ) hoặc mũi tên (->).',
    template: `Câu 12: [Sắp xếp lại] Sắp xếp các giai đoạn phát triển của bướm theo đúng thứ tự:
Thứ tự:
- Trứng
- Sâu bướm (ấu trùng)
- Nhộng
- Bướm trưởng thành
Giải thích: Bướm trải qua 4 giai đoạn biến thái hoàn toàn: Trứng → Sâu bướm → Nhộng → Bướm trưởng thành.`,
  },

  matching: {
    type: 'matching',
    label: QUESTION_TYPE_META.matching.label,
    group: 'interactive',
    syntaxHint: 'Mỗi cặp ghép đôi ghi một dòng "- Vế trái = Vế phải" (hoặc dùng dấu ->).',
    template: `Câu 13: [Ghép đôi] Ghép mỗi quốc gia với thủ đô tương ứng:
- Việt Nam = Hà Nội
- Nhật Bản = Tokyo
- Pháp = Paris
- Hàn Quốc = Seoul
Giải thích: Các thủ đô lần lượt tương ứng là Hà Nội, Tokyo, Paris và Seoul.`,
  },

  hot_text: {
    type: 'hot_text',
    label: QUESTION_TYPE_META.hot_text.label,
    group: 'interactive',
    syntaxHint: 'Trong dòng "Đoạn văn nóng:", bọc cụm đúng trong {*cụm đúng} và cụm nhiễu trong {cụm nhiễu}.',
    template: `Câu 14: [Văn bản nóng] Nhấn chọn các từ chính xác trong đoạn văn sau:
Đoạn văn nóng: Quá trình quang hợp diễn ra tại {*lục lạp} của tế bào thực vật, giải phóng khí {*O₂} thay vì khí {N₂}.
Giải thích: Quang hợp diễn ra ở lục lạp và giải phóng khí O₂.`,
  },

  match_table: {
    type: 'match_table',
    label: QUESTION_TYPE_META.match_table.label,
    group: 'interactive',
    isNew: true,
    syntaxHint: 'Khai báo "Cột: Cột 1 | Cột 2 | Cột 3", sau đó từng hàng "- Phát biểu => Tên cột đúng".',
    template: `Câu 15: [Bảng đối sánh] Chọn trạng thái vật chất phù hợp với từng đặc điểm:
Cột: Chất rắn | Chất lỏng | Chất khí
- Có hình dạng và thể tích xác định => Chất rắn
- Chiếm toàn bộ thể tích bình chứa => Chất khí
- Có thể tích xác định nhưng không có hình dạng riêng => Chất lỏng
Giải thích: Đặc điểm hình dạng và thể tích giúp phân biệt ba thể rắn, lỏng, khí.`,
  },
};

export const ORDERED_TEMPLATE_TYPES: Array<Exclude<QuestionType, 'poll'>> = [
  ...(BASIC_QUESTION_TYPES as Array<Exclude<QuestionType, 'poll'>>),
  ...(INTERACTIVE_QUESTION_TYPES as Array<Exclude<QuestionType, 'poll'>>),
];

export function buildAllInteractiveTemplatesText(): string {
  const header = [
    'MẪU VĂN BẢN TỰ ĐỘNG NHẬN DIỆN 15 DẠNG CÂU HỎI TƯƠNG TÁC - QUICKQUIZ',
    'Hướng dẫn: Copy hoặc chỉnh sửa nội dung từng câu rồi dán vào mục "Dán văn bản đề thi" hoặc tải lên dưới dạng .txt / .docx.',
    '',
  ].join('\n');

  const body = ORDERED_TEMPLATE_TYPES.map(
    (type) => QUESTION_TEXT_TEMPLATES[type].template
  ).join('\n\n');

  return `${header}\n${body}\n`;
}

export function downloadAllInteractiveTemplatesTxt(): void {
  const content = buildAllInteractiveTemplatesText();
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'QuickQuiz_Mau_15_Dang_Cau_Hoi_Tuong_Tac.txt';
  a.click();
  URL.revokeObjectURL(url);
}
