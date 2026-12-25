import { useState } from 'react';
import {
  AlignLeft,
  ArrowUpDown,
  BookOpen,
  CheckCheck,
  CheckSquare,
  ChevronDownSquare,
  Columns3,
  Grid2x2,
  Hand,
  Highlighter,
  Link2,
  PenLine,
  PlaySquare,
  Table2,
  ToggleLeft,
  X,
  type LucideIcon,
} from 'lucide-react';
import {
  BASIC_QUESTION_TYPES,
  INTERACTIVE_QUESTION_TYPES,
  QUESTION_TYPE_META,
  type QuestionType,
} from '../types/quiz';

interface QuestionTypePickerModalProps {
  mode: 'add' | 'switch';
  currentType?: QuestionType;
  onSelect: (type: QuestionType) => void;
  onClose: () => void;
}

const TYPE_ICONS: Record<QuestionType, LucideIcon> = {
  single_choice: CheckSquare,
  multi_select: CheckCheck,
  true_false: ToggleLeft,
  fill_blank: PenLine,
  open_ended: AlignLeft,
  fill_table: Table2,
  passage: BookOpen,
  interactive_video: PlaySquare,
  drag_drop: Hand,
  dropdown: ChevronDownSquare,
  categorize: Columns3,
  reorder: ArrowUpDown,
  matching: Link2,
  hot_text: Highlighter,
  match_table: Grid2x2,
  poll: AlignLeft,
};

function MiniQuestionPreview({ type }: { type: QuestionType }) {
  switch (type) {
    case 'single_choice':
    case 'multi_select':
      return (
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-[#141824]">
            {type === 'single_choice'
              ? 'Thủ đô của Việt Nam là thành phố nào?'
              : 'Chọn tất cả các số nguyên tố dưới đây:'}
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {(type === 'single_choice'
              ? ['Hà Nội', 'Đà Nẵng', 'Huế', 'Cần Thơ']
              : ['2', '4', '7', '9']
            ).map((item, idx) => (
              <div
                key={item}
                className={`px-2.5 py-2 rounded-md border font-medium ${
                  idx === 0 || (type === 'multi_select' && idx === 2)
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                    : 'bg-white border-[#E4E7EE] text-[#454D5E]'
                }`}
              >
                {String.fromCharCode(65 + idx)}. {item}
              </div>
            ))}
          </div>
        </div>
      );

    case 'true_false':
      return (
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-[#141824]">
            Ánh sáng truyền trong chân không với vận tốc không đổi.
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
            <div className="py-2.5 rounded-md bg-emerald-50 border border-emerald-400 text-emerald-900 text-center">
              Đúng
            </div>
            <div className="py-2.5 rounded-md bg-white border border-[#E4E7EE] text-[#454D5E] text-center">
              Sai
            </div>
          </div>
        </div>
      );

    case 'fill_blank':
      return (
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-[#141824]">
            Việt Nam gia nhập ASEAN vào năm nào?
          </div>
          <div className="px-3 py-2 rounded-md border border-[#881367] bg-white font-mono text-xs text-[#141824]">
            1995
          </div>
        </div>
      );

    case 'open_ended':
      return (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#141824]">
            Nêu cảm nhận ngắn của bạn về ý nghĩa của hiện tượng quang hợp.
          </div>
          <div className="p-2.5 rounded-md border border-[#D7DCE5] bg-white text-[11px] text-[#727B8E] min-h-[56px]">
            Người chơi gõ câu trả lời tự luận tự do tại đây...
          </div>
        </div>
      );

    case 'fill_table':
      return (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-[#141824]">Hoàn thiện bảng đơn vị đo:</div>
          <div className="grid grid-cols-3 text-[11px] border border-[#D7DCE5] rounded-md overflow-hidden">
            <div className="bg-[#ECEFF4] px-2 py-1 font-semibold">Đại lượng</div>
            <div className="bg-[#ECEFF4] px-2 py-1 font-semibold">Ký hiệu</div>
            <div className="bg-[#ECEFF4] px-2 py-1 font-semibold">Đơn vị</div>
            <div className="bg-white px-2 py-1.5 border-t border-[#ECEFF4]">Công suất</div>
            <div className="bg-[#FDF5FA] px-2 py-1.5 border-t border-[#ECEFF4] text-[#881367] font-mono">
              [ P ]
            </div>
            <div className="bg-white px-2 py-1.5 border-t border-[#ECEFF4]">W</div>
          </div>
        </div>
      );

    case 'passage':
      return (
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="p-2.5 rounded-md bg-white border border-[#E4E7EE] text-[#454D5E] leading-relaxed">
            <div className="text-[10px] font-semibold text-[#881367] mb-1">Đoạn văn đề bài</div>
            “Năng lượng mặt trời là nguồn tái tạo sạch và giảm phát thải khí nhà kính…”
          </div>
          <div className="space-y-1.5">
            <div className="p-1.5 rounded bg-white border border-[#E4E7EE] space-y-1">
              <div className="font-semibold text-[#141824]">Câu 1: Ưu điểm nổi bật?</div>
              <div className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-400 text-emerald-900">
                A. Tái tạo & sạch
              </div>
            </div>
            <div className="p-1.5 rounded bg-white border border-[#E4E7EE] space-y-1">
              <div className="font-semibold text-[#141824]">Câu 2: Đúng hay sai?</div>
              <div className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-400 text-emerald-900">
                B. Sai
              </div>
            </div>
          </div>
        </div>
      );

    case 'interactive_video':
      return (
        <div className="space-y-2">
          <div className="aspect-video rounded-md bg-[#141824] flex flex-col items-center justify-center text-white/90 text-[11px]">
            <PlaySquare className="w-6 h-6 mb-1 text-[#E879C4]" />
            <span>Video nhúng YouTube / MP4</span>
          </div>
          <div className="text-[11px] font-medium text-[#454D5E]">
            Xem đoạn video và chọn đáp án đúng ngay bên dưới.
          </div>
        </div>
      );

    case 'drag_drop':
      return (
        <div className="space-y-2.5 text-[11px]">
          <div className="leading-loose text-[#141824]">
            Nước sôi ở{' '}
            <span className="inline-block px-2 py-0.5 rounded border border-dashed border-[#0F766E] bg-teal-50 text-teal-900 font-semibold">
              100°C
            </span>{' '}
            và đóng băng ở{' '}
            <span className="inline-block px-2 py-0.5 rounded border border-dashed border-[#0F766E] bg-white text-[#727B8E]">
              [ thả vào đây ]
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['0°C', '80°C', '100°C'].map((w) => (
              <span
                key={w}
                className="px-2 py-1 rounded border border-[#D7DCE5] bg-white font-medium text-[#141824]"
              >
                {w}
              </span>
            ))}
          </div>
        </div>
      );

    case 'dropdown':
      return (
        <div className="text-xs leading-loose text-[#141824]">
          Trái Đất quay quanh{' '}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#0F766E] bg-teal-50 text-teal-900 font-semibold">
            Mặt Trời ▾
          </span>{' '}
          theo quỹ đạo{' '}
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-[#D7DCE5] bg-white text-[#454D5E]">
            Chọn... ▾
          </span>
        </div>
      );

    case 'categorize':
      return (
        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="p-2 rounded-md bg-white border border-[#D7DCE5] space-y-1">
            <div className="font-semibold text-[#0F766E]">Kim loại</div>
            <div className="px-2 py-1 rounded bg-teal-50 text-teal-900">Sắt (Fe)</div>
          </div>
          <div className="p-2 rounded-md bg-white border border-[#D7DCE5] space-y-1">
            <div className="font-semibold text-[#1D4ED8]">Phi kim</div>
            <div className="px-2 py-1 rounded bg-blue-50 text-blue-900">Oxy (O₂)</div>
          </div>
        </div>
      );

    case 'reorder':
      return (
        <div className="space-y-1.5 text-[11px]">
          {['1. Xác định bài toán', '2. Thiết kế thuật toán', '3. Cài đặt & kiểm thử'].map((s) => (
            <div
              key={s}
              className="px-2.5 py-1.5 rounded-md bg-white border border-[#D7DCE5] flex items-center justify-between font-medium text-[#141824]"
            >
              <span>{s}</span>
              <ArrowUpDown className="w-3 h-3 text-[#727B8E]" />
            </div>
          ))}
        </div>
      );

    case 'matching':
      return (
        <div className="space-y-1.5 text-[11px]">
          {[
            ['Hà Nội', 'Việt Nam'],
            ['Tokyo', 'Nhật Bản'],
          ].map(([l, r], idx) => (
            <div key={l} className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
              <div className="px-2 py-1.5 rounded bg-white border border-[#D7DCE5] font-medium">
                {idx + 1}. {l}
              </div>
              <span className="text-[#0F766E] font-bold">↔</span>
              <div className="px-2 py-1.5 rounded bg-teal-50 border border-teal-300 text-teal-900 font-medium">
                {r}
              </div>
            </div>
          ))}
        </div>
      );

    case 'hot_text':
      return (
        <div className="text-xs leading-loose text-[#141824]">
          Quang hợp diễn ra tại{' '}
          <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-500 text-emerald-950 font-semibold">
            lục lạp
          </span>{' '}
          và giải phóng khí{' '}
          <span className="px-1.5 py-0.5 rounded bg-emerald-100 border border-emerald-500 text-emerald-950 font-semibold">
            O₂
          </span>{' '}
          thay vì{' '}
          <span className="px-1.5 py-0.5 rounded bg-white border border-[#D7DCE5] text-[#5A6275]">
            N₂
          </span>
          .
        </div>
      );

    case 'match_table':
      return (
        <div className="grid grid-cols-[1.4fr_1fr_1fr] text-[11px] border border-[#D7DCE5] rounded-md overflow-hidden">
          <div className="bg-[#ECEFF4] px-2 py-1 font-semibold">Phát biểu</div>
          <div className="bg-[#ECEFF4] px-2 py-1 font-semibold text-center">Rắn</div>
          <div className="bg-[#ECEFF4] px-2 py-1 font-semibold text-center">Khí</div>
          <div className="bg-white px-2 py-1.5 border-t border-[#ECEFF4]">Hình dạng cố định</div>
          <div className="bg-white px-2 py-1.5 border-t border-[#ECEFF4] text-center text-[#0F766E] font-bold">
            ●
          </div>
          <div className="bg-white px-2 py-1.5 border-t border-[#ECEFF4] text-center text-[#C7CDD9]">
            ○
          </div>
        </div>
      );

    default:
      return null;
  }
}

export function QuestionTypePickerModal({
  mode,
  currentType,
  onSelect,
  onClose,
}: QuestionTypePickerModalProps) {
  const [hoveredType, setHoveredType] = useState<QuestionType>(currentType ?? 'single_choice');
  const activeMeta = QUESTION_TYPE_META[hoveredType];

  const renderTypeButton = (type: QuestionType) => {
    const meta = QUESTION_TYPE_META[type];
    const Icon = TYPE_ICONS[type];
    const isInteractive = meta.group === 'interactive';
    const isHovered = hoveredType === type;
    const isCurrent = currentType === type;

    return (
      <button
        key={type}
        type="button"
        onMouseEnter={() => setHoveredType(type)}
        onFocus={() => setHoveredType(type)}
        onClick={() => onSelect(type)}
        className={`group flex items-center gap-3 p-2.5 rounded-xl border text-left transition-all duration-150 cursor-pointer ${
          isHovered || isCurrent
            ? isInteractive
              ? 'border-[#0F766E] bg-[#F0FDFA]'
              : 'border-[#881367] bg-[#FDF5FA]'
            : 'border-transparent hover:border-[#E4E7EE] hover:bg-[#F7F8FA]'
        }`}
      >
        <span
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
            isInteractive
              ? 'bg-[#DCFCE7] text-[#0F766E]'
              : 'bg-[#FCE7F3] text-[#881367]'
          }`}
        >
          <Icon className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex items-center gap-1.5">
          <span className="text-sm font-semibold text-[#141824] truncate">{meta.label}</span>
          {meta.isNew && (
            <span className="text-[10px] font-semibold text-[#881367] shrink-0">Mới</span>
          )}
        </div>
      </button>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141824]/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-[#E4E7EE] max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#ECEFF4] flex items-center justify-between gap-4">
          <div className="flex items-baseline gap-3 flex-wrap">
            <h2 className="text-lg font-bold text-[#141824]">
              {mode === 'add' ? 'Các loại câu hỏi' : 'Đổi loại câu hỏi'}
            </h2>
            <span className="text-xs text-[#5A6275]">Di chuột vào từng loại để xem trước</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5A6275] hover:bg-[#F3F5F8] cursor-pointer"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Left Picker Grid + Right Live Preview */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-[1.55fr_1fr]">
          <div className="p-6 space-y-6">
            <div>
              <h3 className="text-xs font-semibold text-[#5A6275] mb-3">Căn bản</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {BASIC_QUESTION_TYPES.map(renderTypeButton)}
              </div>
            </div>

            <div className="pt-5 border-t border-[#ECEFF4]">
              <h3 className="text-xs font-semibold text-[#5A6275] mb-3">
                Tương tác & cấp độ cao hơn
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {INTERACTIVE_QUESTION_TYPES.map(renderTypeButton)}
              </div>
            </div>
          </div>

          {/* Right Live Hover Preview Panel */}
          <aside className="border-t lg:border-t-0 lg:border-l border-[#ECEFF4] bg-[#F7F8FA] p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div>
                <div className="text-xs text-[#5A6275] mb-1">
                  {activeMeta.group === 'basic' ? 'Căn bản' : 'Tương tác & cấp độ cao hơn'}
                </div>
                <h3 className="text-base font-bold text-[#141824]">{activeMeta.label}</h3>
                <p className="text-xs text-[#5A6275] leading-relaxed mt-1">
                  {activeMeta.description}
                </p>
              </div>

              <div className="rounded-xl border border-[#E4E7EE] bg-[#FAFBFD] p-4">
                <div className="text-[11px] font-medium text-[#727B8E] mb-3">Xem trước nhanh</div>
                <MiniQuestionPreview type={hoveredType} />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelect(hoveredType)}
              className="w-full py-2.5 px-4 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] transition-colors cursor-pointer"
            >
              {mode === 'add'
                ? `Thêm câu "${activeMeta.label}"`
                : `Chuyển sang "${activeMeta.label}"`}
            </button>
          </aside>
        </div>
      </div>
    </div>
  );
}
