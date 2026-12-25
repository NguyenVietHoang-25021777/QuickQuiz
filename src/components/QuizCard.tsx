import { useState } from 'react';
import { Play, Radio, Pencil, Copy, Trash2 } from 'lucide-react';
import type { Quiz } from '../types/quiz';
import { CoverImage } from './CoverImage';

interface QuizCardProps {
  quiz: Quiz;
  showManageActions?: boolean;
  onPlay: (quiz: Quiz) => void;
  onHost?: (quiz: Quiz) => void;
  onEdit: (quiz: Quiz) => void;
  onDuplicate?: (quiz: Quiz) => void;
  onDelete?: (quiz: Quiz) => void;
}

export function QuizCard({
  quiz,
  showManageActions = false,
  onPlay,
  onHost,
  onEdit,
  onDuplicate,
  onDelete,
}: QuizCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <article className="group bg-white rounded-xl border border-[#E4E7EE] overflow-hidden flex flex-col transition-all duration-150 hover:border-[#C7CDD9] hover:shadow-sm">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#ECEFF4]">
        <CoverImage
          coverKey={quiz.coverKey}
          customCoverUrl={quiz.customCoverUrl}
          alt={quiz.title}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>

      <div className="p-5 flex-1 flex flex-col">
        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-xs text-[#5A6275] mb-2 tabular-nums">
          <span className="font-medium text-[#881367]">{quiz.subject}</span>
          <span aria-hidden="true">·</span>
          <span>{quiz.questions.length} câu hỏi</span>
          <span aria-hidden="true">·</span>
          <span>{quiz.playCount} lượt chơi</span>
          {showManageActions && (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={
                  quiz.visibility === 'private'
                    ? 'font-semibold text-amber-700'
                    : 'font-medium text-emerald-700'
                }
              >
                {quiz.visibility === 'private' ? 'Riêng tư' : 'Công khai'}
              </span>
            </>
          )}
        </div>

        <h3 className="text-base font-semibold text-[#141824] leading-snug line-clamp-2 mb-1.5">
          {quiz.title}
        </h3>

        <p className="text-sm text-[#5A6275] leading-relaxed line-clamp-2 mb-4 flex-1">
          {quiz.description || `Bộ câu hỏi ${quiz.subject} dành cho ${quiz.gradeLevel}.`}
        </p>

        <div className="text-xs text-[#727B8E] mb-4 flex items-center gap-2">
          <span className="truncate">{quiz.creatorName}</span>
          <span aria-hidden="true">·</span>
          <span className="shrink-0">{quiz.gradeLevel}</span>
        </div>

        <div className="pt-3.5 border-t border-[#ECEFF4] flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPlay(quiz)}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            Chơi ngay
          </button>

          {onHost && (
            <button
              type="button"
              onClick={() => onHost(quiz)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5 text-[#881367]" />
              Mở phòng
            </button>
          )}

          <button
            type="button"
            onClick={() => onEdit(quiz)}
            title="Chỉnh sửa bộ câu hỏi"
            aria-label="Chỉnh sửa bộ câu hỏi"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E4E7EE] text-[#454D5E] hover:text-[#141824] hover:bg-[#F3F5F8] transition-colors shrink-0 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
        </div>

        {showManageActions && (
          <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
            {onDuplicate && (
              <button
                type="button"
                onClick={() => onDuplicate(quiz)}
                className="inline-flex items-center gap-1 text-[#5A6275] hover:text-[#141824] py-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                Nhân bản
              </button>
            )}
            {onDelete && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1 text-[#5A6275] hover:text-[#BE123C] py-1 transition-colors whitespace-nowrap cursor-pointer ml-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa
              </button>
            )}
            {onDelete && confirmDelete && (
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-[#BE123C] font-medium">Xóa bộ này?</span>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDelete(false);
                    onDelete(quiz);
                  }}
                  className="px-2 py-1 rounded bg-[#BE123C] text-white font-medium hover:bg-[#9F1239] cursor-pointer"
                >
                  Xóa
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1 rounded border border-[#D7DCE5] text-[#454D5E] hover:bg-[#F3F5F8] cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
