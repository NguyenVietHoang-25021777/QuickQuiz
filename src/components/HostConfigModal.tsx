import { useState } from 'react';
import { Radio, X } from 'lucide-react';
import type { Quiz } from '../types/quiz';

interface HostConfigModalProps {
  quiz: Quiz;
  creating: boolean;
  onConfirm: (options: {
    mode: 'live' | 'homework';
    shuffleQuestions: boolean;
    shuffleOptions: boolean;
    showExplanation: boolean;
  }) => void;
  onClose: () => void;
}

export function HostConfigModal({
  quiz,
  creating,
  onConfirm,
  onClose,
}: HostConfigModalProps) {
  const [mode, setMode] = useState<'live' | 'homework'>('live');
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [showExplanation, setShowExplanation] = useState(true);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141824]/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-[#E4E7EE] max-w-lg w-full p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#ECEFF4]">
          <div>
            <p className="text-xs text-[#5A6275] mb-0.5">
              Tổ chức phòng thi · {quiz.questions.length} câu hỏi
            </p>
            <h2 className="text-lg font-bold text-[#141824]">{quiz.title}</h2>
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

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-[#454D5E] mb-2">
              Hình thức tổ chức
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setMode('live')}
                className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  mode === 'live'
                    ? 'border-[#881367] bg-[#FDF5FA]'
                    : 'border-[#E4E7EE] hover:bg-[#F7F8FA]'
                }`}
              >
                <div className="text-xs font-semibold text-[#141824]">Phòng thi trực tiếp</div>
                <div className="text-[11px] text-[#5A6275] mt-1 leading-snug">
                  Người chơi nhập mã vào phòng chờ và đồng loạt bắt đầu khi bạn bấm nút.
                </div>
              </button>
              <button
                type="button"
                onClick={() => setMode('homework')}
                className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                  mode === 'homework'
                    ? 'border-[#881367] bg-[#FDF5FA]'
                    : 'border-[#E4E7EE] hover:bg-[#F7F8FA]'
                }`}
              >
                <div className="text-xs font-semibold text-[#141824]">Giao bài tự làm</div>
                <div className="text-[11px] text-[#5A6275] mt-1 leading-snug">
                  Người chơi nhập mã và làm bài ngay lập tức theo tốc độ riêng.
                </div>
              </button>
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#ECEFF4]">
            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-[#141824]">Trộn thứ tự câu hỏi</div>
                <div className="text-xs text-[#5A6275]">
                  Mỗi người chơi nhận thứ tự câu hỏi khác nhau.
                </div>
              </div>
              <input
                type="checkbox"
                checked={shuffleQuestions}
                onChange={(e) => setShuffleQuestions(e.target.checked)}
                className="w-4 h-4 accent-[#881367]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-[#141824]">Trộn thứ tự phương án</div>
                <div className="text-xs text-[#5A6275]">
                  Đảo vị trí các đáp án A, B, C, D cho câu trắc nghiệm.
                </div>
              </div>
              <input
                type="checkbox"
                checked={shuffleOptions}
                onChange={(e) => setShuffleOptions(e.target.checked)}
                className="w-4 h-4 accent-[#881367]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-[#141824]">
                  Hiển thị giải thích sau mỗi câu
                </div>
                <div className="text-xs text-[#5A6275]">
                  Giúp học sinh hiểu ngay đáp án khi hoàn thành từng câu.
                </div>
              </div>
              <input
                type="checkbox"
                checked={showExplanation}
                onChange={(e) => setShowExplanation(e.target.checked)}
                className="w-4 h-4 accent-[#881367]"
              />
            </label>
          </div>
        </div>

        <div className="pt-4 border-t border-[#ECEFF4] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#454D5E] hover:bg-[#F3F5F8] cursor-pointer"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={creating}
            onClick={() =>
              onConfirm({ mode, shuffleQuestions, shuffleOptions, showExplanation })
            }
            className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Radio className="w-3.5 h-3.5" />
            {creating ? 'Đang tạo phòng...' : 'Tạo mã phòng'}
          </button>
        </div>
      </div>
    </div>
  );
}
