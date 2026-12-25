import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  OPTION_THEMES,
  createEmptyPassageSubQuestion,
  extractYouTubeEmbedUrl,
  getEffectivePassageSubQuestions,
  type BlankSlotConfig,
  type CategoryGroupConfig,
  type FillTableConfig,
  type HotTextSegmentConfig,
  type MatchTableConfig,
  type MatchingPairConfig,
  type PassageSubQuestion,
  type PassageSubQuestionType,
  type QuizQuestion,
  type ReorderItemConfig,
} from '../types/quiz';

interface InteractiveQuestionEditorProps {
  question: QuizQuestion;
  onChange: (updater: (q: QuizQuestion) => QuizQuestion) => void;
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
}

export function InteractiveQuestionEditor({
  question,
  onChange,
}: InteractiveQuestionEditorProps) {
  const [hotRawInput, setHotRawInput] = useState('');
  const [newBankItem, setNewBankItem] = useState('');

  // ---------------- OPEN ENDED ----------------
  if (question.type === 'open_ended') {
    return (
      <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#141824]">Đáp án tham khảo / Gợi ý chấm</h2>
          <span className="text-xs text-[#5A6275]">Câu hỏi mở tự luận</span>
        </div>
        <textarea
          rows={4}
          value={question.sampleAnswer ?? ''}
          onChange={(e) => onChange((q) => ({ ...q, sampleAnswer: e.target.value }))}
          placeholder="Nhập câu trả lời mẫu hoặc các ý chính để học sinh tự đối chiếu sau khi nộp..."
          className="w-full text-sm text-[#141824] placeholder:text-[#98A0B2] bg-[#F7F8FA] rounded-lg border border-[#E4E7EE] focus:bg-white focus:border-[#881367] focus:outline-none p-3.5 resize-y"
        />
      </section>
    );
  }

  // ---------------- PASSAGE (1 reading passage + multiple sub-questions underneath) ----------------
  if (question.type === 'passage') {
    const subQuestions = getEffectivePassageSubQuestions(question);
    const wordCount = (question.passageText ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

    const setSubQuestions = (nextSubs: PassageSubQuestion[]) => {
      onChange((q) => ({
        ...q,
        options: [],
        passageQuestions: nextSubs,
      }));
    };

    const updateSub = (
      subId: string,
      updater: (sub: PassageSubQuestion) => PassageSubQuestion
    ) => {
      setSubQuestions(subQuestions.map((s) => (s.id === subId ? updater(s) : s)));
    };

    const handleAddSub = (subType: PassageSubQuestionType = 'single_choice') => {
      const fresh = createEmptyPassageSubQuestion(subType);
      setSubQuestions([...subQuestions, fresh]);
    };

    const handleDuplicateSub = (idx: number) => {
      const src = subQuestions[idx];
      const newId = makeId('pq');
      const copy: PassageSubQuestion = {
        ...src,
        id: newId,
        options: src.options.map((o, oIdx) => ({ ...o, id: `${newId}_opt_${oIdx + 1}` })),
        acceptedAnswers: [...src.acceptedAnswers],
      };
      const next = [...subQuestions];
      next.splice(idx + 1, 0, copy);
      setSubQuestions(next);
    };

    const handleMoveSub = (idx: number, dir: -1 | 1) => {
      const target = idx + dir;
      if (target < 0 || target >= subQuestions.length) return;
      const next = [...subQuestions];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      setSubQuestions(next);
    };

    const handleDeleteSub = (idx: number) => {
      if (subQuestions.length <= 1) return;
      setSubQuestions(subQuestions.filter((_, i) => i !== idx));
    };

    const handleChangeSubType = (sub: PassageSubQuestion, nextType: PassageSubQuestionType) => {
      if (sub.type === nextType) return;
      const fresh = createEmptyPassageSubQuestion(nextType, sub.id);
      if (
        (nextType === 'single_choice' || nextType === 'multi_select') &&
        (sub.type === 'single_choice' || sub.type === 'multi_select') &&
        sub.options.length >= 2
      ) {
        const mappedOpts = sub.options.map((o, idx) => ({
          ...o,
          isCorrect:
            nextType === 'multi_select'
              ? o.isCorrect
              : idx === Math.max(0, sub.options.findIndex((opt) => opt.isCorrect)),
        }));
        updateSub(sub.id, () => ({ ...sub, type: nextType, options: mappedOpts }));
        return;
      }
      updateSub(sub.id, () => ({
        ...fresh,
        prompt: sub.prompt,
        explanation: sub.explanation,
      }));
    };

    const subTypeOptions: Array<{ value: PassageSubQuestionType; label: string }> = [
      { value: 'single_choice', label: 'Trắc nghiệm (1 đáp án)' },
      { value: 'multi_select', label: 'Chọn nhiều đáp án' },
      { value: 'true_false', label: 'Đúng / Sai' },
      { value: 'fill_blank', label: 'Điền vào chỗ trống' },
    ];

    return (
      <div className="space-y-5">
        {/* Reading Passage Body */}
        <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="passage-text" className="text-sm font-semibold text-[#141824]">
              Đoạn văn đề bài (Ngữ liệu đọc hiểu)
            </label>
            <span className="text-xs text-[#5A6275] tabular-nums">
              {wordCount} từ · Dùng chung cho {subQuestions.length} câu hỏi bên dưới
            </span>
          </div>
          <textarea
            id="passage-text"
            rows={6}
            value={question.passageText ?? ''}
            onChange={(e) => onChange((q) => ({ ...q, passageText: e.target.value }))}
            placeholder="Nhập hoặc dán đoạn văn, bài thơ, tài liệu lịch sử hoặc dữ kiện khoa học làm đề bài chung..."
            className="w-full text-sm text-[#141824] placeholder:text-[#98A0B2] bg-[#F7F8FA] rounded-lg border border-[#E4E7EE] focus:bg-white focus:border-[#881367] focus:outline-none p-4 resize-y leading-relaxed"
          />
        </section>

        {/* Multiple Sub-Questions Linked to Passage */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#141824] tabular-nums">
                Các câu hỏi liên quan đến đoạn văn ({subQuestions.length})
              </h2>
              <p className="text-xs text-[#5A6275] mt-0.5">
                Thêm bao nhiêu câu hỏi tùy ý cho cùng một đoạn văn đề bài ở trên.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleAddSub('single_choice')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm câu hỏi
            </button>
          </div>

          <div className="space-y-4">
            {subQuestions.map((sub, sIdx) => (
              <div
                key={sub.id}
                className="bg-white rounded-xl border border-[#D7DCE5] p-5 space-y-4"
              >
                {/* Sub-question header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECEFF4]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-[#141824] text-white text-xs font-mono font-semibold tabular-nums">
                      Câu nhỏ {sIdx + 1}
                    </span>
                    <select
                      value={sub.type}
                      onChange={(e) =>
                        handleChangeSubType(sub, e.target.value as PassageSubQuestionType)
                      }
                      aria-label={`Loại câu nhỏ ${sIdx + 1}`}
                      className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] text-[#141824] focus:bg-white focus:border-[#881367] focus:outline-none"
                    >
                      {subTypeOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={sIdx === 0}
                      onClick={() => handleMoveSub(sIdx, -1)}
                      title="Di chuyển lên"
                      className="p-1.5 rounded-md text-[#5A6275] hover:bg-[#F3F5F8] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={sIdx === subQuestions.length - 1}
                      onClick={() => handleMoveSub(sIdx, 1)}
                      title="Di chuyển xuống"
                      className="p-1.5 rounded-md text-[#5A6275] hover:bg-[#F3F5F8] disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateSub(sIdx)}
                      title="Nhân bản câu nhỏ"
                      className="p-1.5 rounded-md text-[#5A6275] hover:bg-[#F3F5F8] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={subQuestions.length <= 1}
                      onClick={() => handleDeleteSub(sIdx)}
                      title="Xóa câu nhỏ"
                      className="p-1.5 rounded-md text-[#5A6275] hover:text-[#BE123C] hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Sub-question prompt */}
                <textarea
                  rows={2}
                  value={sub.prompt}
                  onChange={(e) =>
                    updateSub(sub.id, (prev) => ({ ...prev, prompt: e.target.value }))
                  }
                  placeholder={`Nhập nội dung câu hỏi nhỏ ${sIdx + 1} liên quan đến đoạn văn trên...`}
                  className="w-full text-sm font-medium text-[#141824] placeholder:text-[#98A0B2] bg-[#F7F8FA] rounded-lg border border-[#E4E7EE] focus:bg-white focus:border-[#881367] focus:outline-none p-3 resize-y"
                />

                {/* Sub-question answer editor */}
                {sub.type === 'fill_blank' ? (
                  <div className="space-y-2.5">
                    <div className="text-xs font-semibold text-[#454D5E]">
                      Đáp án điền vào chỗ trống được chấp nhận
                    </div>
                    {sub.acceptedAnswers.map((ans, aIdx) => (
                      <div key={aIdx} className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded bg-[#141824] text-white text-[11px] font-mono font-semibold flex items-center justify-center shrink-0">
                          {aIdx + 1}
                        </span>
                        <input
                          type="text"
                          value={ans}
                          onChange={(e) =>
                            updateSub(sub.id, (prev) => ({
                              ...prev,
                              acceptedAnswers: prev.acceptedAnswers.map((v, i) =>
                                i === aIdx ? e.target.value : v
                              ),
                            }))
                          }
                          placeholder={aIdx === 0 ? 'Đáp án chính xác...' : 'Biến thể chấp nhận khác...'}
                          className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#D7DCE5] focus:border-[#881367] focus:outline-none"
                        />
                        {sub.acceptedAnswers.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSub(sub.id, (prev) => ({
                                ...prev,
                                acceptedAnswers: prev.acceptedAnswers.filter((_, i) => i !== aIdx),
                              }))
                            }
                            className="p-1.5 rounded text-[#5A6275] hover:text-[#BE123C] hover:bg-rose-50 cursor-pointer"
                            aria-label="Xóa đáp án"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        updateSub(sub.id, (prev) => ({
                          ...prev,
                          acceptedAnswers: [...prev.acceptedAnswers, ''],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#881367] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Thêm biến thể đáp án
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#5A6275]">
                        {sub.type === 'multi_select'
                          ? 'Nhấn dấu tích để chọn nhiều đáp án đúng'
                          : 'Nhấn dấu tích để chọn 1 đáp án đúng'}
                      </span>
                      {sub.type !== 'true_false' && sub.options.length < 6 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSub(sub.id, (prev) => ({
                              ...prev,
                              options: [
                                ...prev.options,
                                {
                                  id: `${prev.id}_opt_${Date.now().toString(36)}`,
                                  text: '',
                                  isCorrect: false,
                                },
                              ],
                            }))
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#881367] hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Thêm phương án
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {sub.options.map((opt, oIdx) => {
                        const theme = OPTION_THEMES[oIdx % OPTION_THEMES.length];
                        return (
                          <div
                            key={opt.id}
                            className={`rounded-lg border p-3 space-y-2 transition-colors ${
                              opt.isCorrect
                                ? 'bg-emerald-50/70 border-emerald-500'
                                : 'bg-[#F7F8FA] border-[#E4E7EE]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`w-6 h-6 rounded ${theme.bg} text-white text-[11px] font-mono font-semibold flex items-center justify-center shrink-0`}
                                >
                                  {theme.key}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSub(sub.id, (prev) => ({
                                      ...prev,
                                      options:
                                        prev.type === 'multi_select'
                                          ? prev.options.map((o) =>
                                              o.id === opt.id
                                                ? { ...o, isCorrect: !o.isCorrect }
                                                : o
                                            )
                                          : prev.options.map((o) => ({
                                              ...o,
                                              isCorrect: o.id === opt.id,
                                            })),
                                    }))
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold transition-colors cursor-pointer ${
                                    opt.isCorrect
                                      ? 'bg-emerald-700 text-white'
                                      : 'bg-white border border-[#D7DCE5] text-[#454D5E] hover:bg-[#ECEFF4]'
                                  }`}
                                >
                                  <Check className="w-3 h-3" />
                                  {opt.isCorrect ? 'Đáp án đúng' : 'Chọn đúng'}
                                </button>
                              </div>

                              {sub.type !== 'true_false' && sub.options.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSub(sub.id, (prev) => {
                                      const nextOpts = prev.options.filter((o) => o.id !== opt.id);
                                      if (!nextOpts.some((o) => o.isCorrect) && nextOpts.length > 0) {
                                        nextOpts[0] = { ...nextOpts[0], isCorrect: true };
                                      }
                                      return { ...prev, options: nextOpts };
                                    })
                                  }
                                  className="p-1 rounded text-[#727B8E] hover:text-[#BE123C] hover:bg-rose-50 cursor-pointer"
                                  aria-label="Xóa phương án"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>

                            <input
                              type="text"
                              readOnly={sub.type === 'true_false'}
                              value={opt.text}
                              onChange={(e) =>
                                updateSub(sub.id, (prev) => ({
                                  ...prev,
                                  options: prev.options.map((o) =>
                                    o.id === opt.id ? { ...o, text: e.target.value } : o
                                  ),
                                }))
                              }
                              placeholder={`Nhập phương án ${theme.key}...`}
                              className="w-full px-3 py-2 text-xs text-[#141824] placeholder:text-[#98A0B2] bg-white rounded-md border border-[#E4E7EE] focus:border-[#881367] focus:outline-none"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Optional per-sub-question explanation */}
                <input
                  type="text"
                  value={sub.explanation ?? ''}
                  onChange={(e) =>
                    updateSub(sub.id, (prev) => ({ ...prev, explanation: e.target.value }))
                  }
                  placeholder={`Giải thích riêng cho câu nhỏ ${sIdx + 1} (tùy chọn)...`}
                  className="w-full px-3 py-2 text-xs text-[#454D5E] placeholder:text-[#98A0B2] bg-[#F7F8FA] rounded-lg border border-[#E4E7EE] focus:bg-white focus:border-[#881367] focus:outline-none"
                />
              </div>
            ))}
          </div>

          {/* Bottom Add Sub-Question Bar */}
          <div className="rounded-xl border border-dashed border-[#C7CDD9] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#5A6275]">
              Thêm nhanh câu hỏi mới gắn với đoạn văn này:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => handleAddSub('single_choice')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#FDF5FA] border border-[#881367]/30 text-[#881367] hover:bg-[#881367] hover:text-white transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Trắc nghiệm
              </button>
              <button
                type="button"
                onClick={() => handleAddSub('multi_select')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Chọn nhiều
              </button>
              <button
                type="button"
                onClick={() => handleAddSub('true_false')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Đúng / Sai
              </button>
              <button
                type="button"
                onClick={() => handleAddSub('fill_blank')}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Điền chỗ trống
              </button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  // ---------------- INTERACTIVE VIDEO (extra panel rendered above standard options) ----------------
  if (question.type === 'interactive_video') {
    const embedUrl = extractYouTubeEmbedUrl(
      question.videoUrl ?? '',
      question.videoTimestampSec ?? 0
    );
    const isDirectVideo =
      Boolean(question.videoUrl?.trim()) && !embedUrl && /\.(mp4|webm|ogg)(\?|$)/i.test(question.videoUrl ?? '');

    return (
      <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#454D5E] mb-1.5">
              Đường dẫn video YouTube hoặc tệp MP4
            </label>
            <input
              type="url"
              value={question.videoUrl ?? ''}
              onChange={(e) => onChange((q) => ({ ...q, videoUrl: e.target.value }))}
              placeholder="https://www.youtube.com/watch?v=... hoặc https://.../video.mp4"
              className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#454D5E] mb-1.5">
              Bắt đầu tại (giây)
            </label>
            <input
              type="number"
              min={0}
              value={question.videoTimestampSec ?? 0}
              onChange={(e) =>
                onChange((q) => ({ ...q, videoTimestampSec: Math.max(0, Number(e.target.value) || 0) }))
              }
              className="w-full px-3 py-2.5 text-sm font-mono tabular-nums rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none"
            />
          </div>
        </div>

        {embedUrl ? (
          <div className="aspect-video rounded-lg overflow-hidden border border-[#E4E7EE] bg-black">
            <iframe
              src={embedUrl}
              title="Xem trước video tương tác"
              className="w-full h-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
        ) : isDirectVideo ? (
          <video
            src={question.videoUrl}
            controls
            className="w-full max-h-64 rounded-lg border border-[#E4E7EE] bg-black"
          />
        ) : (
          <div className="p-4 rounded-lg bg-[#F7F8FA] border border-[#ECEFF4] text-xs text-[#5A6275]">
            Dán đường dẫn YouTube (ví dụ `https://youtu.be/...`) để xem trước video ngay tại đây.
          </div>
        )}
      </section>
    );
  }

  // ---------------- FILL TABLE ----------------
  if (question.type === 'fill_table') {
    const cfg: FillTableConfig = question.tableConfig ?? {
      headers: ['Cột 1', 'Cột 2'],
      rows: [[{ value: '', isBlank: false }, { value: '', isBlank: true }]],
    };

    const setTable = (next: FillTableConfig) => onChange((q) => ({ ...q, tableConfig: next }));

    return (
      <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#141824]">Thiết kế bảng cần điền</h2>
            <p className="text-xs text-[#5A6275] mt-0.5">
              Nhập nội dung đúng vào từng ô, rồi bấm nút “Đặt ô trống” ở những ô muốn học sinh tự điền.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                setTable({
                  headers: [...cfg.headers, `Cột ${cfg.headers.length + 1}`],
                  rows: cfg.rows.map((r) => [...r, { value: '', isBlank: false }]),
                })
              }
              disabled={cfg.headers.length >= 5}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm cột
            </button>
            <button
              type="button"
              onClick={() =>
                setTable({
                  headers: cfg.headers,
                  rows: [
                    ...cfg.rows,
                    cfg.headers.map((_, idx) => ({ value: '', isBlank: idx === cfg.headers.length - 1 })),
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#141824] text-white hover:bg-[#23293A] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm hàng
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                {cfg.headers.map((h, cIdx) => (
                  <th key={cIdx} className="p-1.5 bg-[#F7F8FA] border border-[#E4E7EE]">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={h}
                        onChange={(e) => {
                          const nextHeaders = cfg.headers.map((val, i) =>
                            i === cIdx ? e.target.value : val
                          );
                          setTable({ ...cfg, headers: nextHeaders });
                        }}
                        className="w-full px-2 py-1 font-semibold bg-white rounded border border-[#D7DCE5] focus:border-[#881367] focus:outline-none"
                      />
                      {cfg.headers.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setTable({
                              headers: cfg.headers.filter((_, i) => i !== cIdx),
                              rows: cfg.rows.map((r) => r.filter((_, i) => i !== cIdx)),
                            })
                          }
                          className="p-1 text-[#727B8E] hover:text-rose-700 cursor-pointer"
                          title="Xóa cột"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="w-9 border border-[#E4E7EE] bg-[#F7F8FA]" />
              </tr>
            </thead>
            <tbody>
              {cfg.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={cIdx}
                      className={`p-2 border border-[#E4E7EE] align-top ${
                        cell.isBlank ? 'bg-[#FDF5FA]' : 'bg-white'
                      }`}
                    >
                      <input
                        type="text"
                        value={cell.value}
                        onChange={(e) => {
                          const nextRows = cfg.rows.map((r, ri) =>
                            ri === rIdx
                              ? r.map((c, ci) =>
                                  ci === cIdx ? { ...c, value: e.target.value } : c
                                )
                              : r
                          );
                          setTable({ ...cfg, rows: nextRows });
                        }}
                        placeholder={cell.isBlank ? 'Đáp án cần điền...' : 'Nội dung cố định...'}
                        className="w-full px-2.5 py-1.5 text-xs rounded border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none mb-1.5"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextRows = cfg.rows.map((r, ri) =>
                            ri === rIdx
                              ? r.map((c, ci) =>
                                  ci === cIdx ? { ...c, isBlank: !c.isBlank } : c
                                )
                              : r
                          );
                          setTable({ ...cfg, rows: nextRows });
                        }}
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded cursor-pointer ${
                          cell.isBlank
                            ? 'bg-[#881367] text-white'
                            : 'bg-[#F3F5F8] text-[#5A6275] hover:bg-[#E4E7EE]'
                        }`}
                      >
                        {cell.isBlank ? 'Ô cần điền' : 'Đặt ô trống'}
                      </button>
                    </td>
                  ))}
                  <td className="p-1.5 border border-[#E4E7EE] text-center">
                    {cfg.rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setTable({
                            ...cfg,
                            rows: cfg.rows.filter((_, i) => i !== rIdx),
                          })
                        }
                        className="p-1 text-[#727B8E] hover:text-rose-700 cursor-pointer"
                        title="Xóa hàng"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  // ---------------- DRAG & DROP / DROPDOWN ----------------
  if (question.type === 'drag_drop' || question.type === 'dropdown') {
    const slots: BlankSlotConfig[] = question.blankSlots ?? [];
    const template = question.blankTemplate ?? '';
    const isDropdown = question.type === 'dropdown';

    const handleInsertBlank = () => {
      const nextNum = slots.length + 1;
      const newSlot: BlankSlotConfig = {
        id: makeId('slot'),
        correctAnswer: '',
        options: isDropdown ? ['', '', ''] : [],
      };
      onChange((q) => ({
        ...q,
        blankTemplate: `${q.blankTemplate ?? ''}${(q.blankTemplate ?? '').endsWith(' ') || !(q.blankTemplate ?? '') ? '' : ' '}[[${nextNum}]]`,
        blankSlots: [...(q.blankSlots ?? []), newSlot],
      }));
    };

    const handleRemoveBlank = (idx: number) => {
      if (slots.length <= 1) return;
      const numToRemove = idx + 1;
      // Remove [[num]] and renumber subsequent placeholders cleanly
      let nextTemplate = template.replace(new RegExp(`\\[\\[${numToRemove}\\]\\]`, 'g'), '');
      for (let k = numToRemove + 1; k <= slots.length; k++) {
        nextTemplate = nextTemplate.replace(new RegExp(`\\[\\[${k}\\]\\]`, 'g'), `[[${k - 1}]]`);
      }
      onChange((q) => ({
        ...q,
        blankTemplate: nextTemplate.replace(/\s{2,}/g, ' ').trim(),
        blankSlots: (q.blankSlots ?? []).filter((_, i) => i !== idx),
      }));
    };

    return (
      <section className="space-y-4">
        <div className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#141824]">
                Câu văn có vị trí chỗ trống (dùng ký hiệu [[1]], [[2]]...)
              </h2>
              <p className="text-xs text-[#5A6275] mt-0.5">
                {isDropdown
                  ? 'Mỗi vị trí [[1]], [[2]] sẽ hiển thị thành một danh sách thả xuống ngay trong câu.'
                  : 'Mỗi vị trí [[1]], [[2]] sẽ hiển thị thành một ô để học sinh kéo thẻ đáp án thả vào.'}
              </p>
            </div>
            <button
              type="button"
              onClick={handleInsertBlank}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Chèn chỗ trống [[{slots.length + 1}]]
            </button>
          </div>

          <textarea
            rows={3}
            value={template}
            onChange={(e) => onChange((q) => ({ ...q, blankTemplate: e.target.value }))}
            placeholder="Ví dụ: Ánh sáng truyền trong chân không với tốc độ [[1]]..."
            className="w-full text-sm font-medium text-[#141824] bg-[#F7F8FA] rounded-lg border border-[#E4E7EE] focus:bg-white focus:border-[#881367] focus:outline-none p-3.5 leading-relaxed"
          />
        </div>

        <div className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#141824]">
            Đáp án cho từng chỗ trống
          </h3>
          {slots.map((slot, idx) => (
            <div
              key={slot.id}
              className="p-3.5 rounded-lg bg-[#F7F8FA] border border-[#ECEFF4] space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono font-semibold text-[#881367]">
                  Chỗ trống [[{idx + 1}]]
                </span>
                {slots.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveBlank(idx)}
                    className="text-xs text-[#5A6275] hover:text-rose-700 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa
                  </button>
                )}
              </div>

              {isDropdown ? (
                <div className="space-y-2">
                  <div className="text-xs text-[#5A6275]">
                    Nhập các phương án trong menu thả xuống và đánh dấu 1 đáp án đúng:
                  </div>
                  {(slot.options.length > 0 ? slot.options : ['', '']).map((optText, oIdx) => {
                    const isCorrect =
                      optText.trim().length > 0 && optText === slot.correctAnswer;
                    return (
                      <div key={oIdx} className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onChange((q) => ({
                              ...q,
                              blankSlots: (q.blankSlots ?? []).map((s, si) =>
                                si === idx ? { ...s, correctAnswer: optText } : s
                              ),
                            }))
                          }
                          className={`px-2.5 py-1.5 rounded text-xs font-semibold shrink-0 cursor-pointer ${
                            isCorrect
                              ? 'bg-emerald-700 text-white'
                              : 'bg-white border border-[#D7DCE5] text-[#5A6275] hover:bg-[#ECEFF4]'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5 inline mr-1" />
                          {isCorrect ? 'Đúng' : 'Chọn đúng'}
                        </button>
                        <input
                          type="text"
                          value={optText}
                          onChange={(e) => {
                            const nextVal = e.target.value;
                            onChange((q) => ({
                              ...q,
                              blankSlots: (q.blankSlots ?? []).map((s, si) => {
                                if (si !== idx) return s;
                                const nextOpts = s.options.map((v, vi) =>
                                  vi === oIdx ? nextVal : v
                                );
                                return {
                                  ...s,
                                  options: nextOpts,
                                  correctAnswer:
                                    s.correctAnswer === optText ? nextVal : s.correctAnswer,
                                };
                              }),
                            }));
                          }}
                          placeholder={`Lựa chọn ${oIdx + 1}...`}
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none"
                        />
                        {slot.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              onChange((q) => ({
                                ...q,
                                blankSlots: (q.blankSlots ?? []).map((s, si) =>
                                  si === idx
                                    ? {
                                        ...s,
                                        options: s.options.filter((_, vi) => vi !== oIdx),
                                      }
                                    : s
                                ),
                              }))
                            }
                            className="p-1 text-[#727B8E] hover:text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() =>
                      onChange((q) => ({
                        ...q,
                        blankSlots: (q.blankSlots ?? []).map((s, si) =>
                          si === idx ? { ...s, options: [...s.options, ''] } : s
                        ),
                      }))
                    }
                    className="text-xs font-semibold text-[#881367] hover:underline cursor-pointer"
                  >
                    + Thêm lựa chọn thả xuống
                  </button>
                </div>
              ) : (
                <input
                  type="text"
                  value={slot.correctAnswer}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      blankSlots: (q.blankSlots ?? []).map((s, si) =>
                        si === idx ? { ...s, correctAnswer: e.target.value } : s
                      ),
                    }))
                  }
                  placeholder={`Thẻ đáp án đúng cho [[${idx + 1}]]...`}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none"
                />
              )}
            </div>
          ))}

          {!isDropdown && (
            <div className="pt-3 border-t border-[#ECEFF4] space-y-2">
              <div className="text-xs font-semibold text-[#454D5E]">
                Thẻ gây nhiễu (tùy chọn — xuất hiện thêm trong ngân hàng kéo thả)
              </div>
              <div className="flex flex-wrap gap-2">
                {(question.extraBankItems ?? []).map((item, idx) => (
                  <span
                    key={`${item}_${idx}`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F3F5F8] border border-[#D7DCE5] text-xs text-[#141824]"
                  >
                    {item}
                    <button
                      type="button"
                      onClick={() =>
                        onChange((q) => ({
                          ...q,
                          extraBankItems: (q.extraBankItems ?? []).filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-[#727B8E] hover:text-rose-700 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newBankItem}
                  onChange={(e) => setNewBankItem(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newBankItem.trim()) {
                      e.preventDefault();
                      onChange((q) => ({
                        ...q,
                        extraBankItems: [...(q.extraBankItems ?? []), newBankItem.trim()],
                      }));
                      setNewBankItem('');
                    }
                  }}
                  placeholder="Nhập từ gây nhiễu rồi bấm Thêm..."
                  className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#D7DCE5] focus:border-[#881367] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newBankItem.trim()) return;
                    onChange((q) => ({
                      ...q,
                      extraBankItems: [...(q.extraBankItems ?? []), newBankItem.trim()],
                    }));
                    setNewBankItem('');
                  }}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] cursor-pointer"
                >
                  Thêm thẻ nhiễu
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    );
  }

  // ---------------- CATEGORIZE ----------------
  if (question.type === 'categorize') {
    const categories: CategoryGroupConfig[] = question.categories ?? [];

    return (
      <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#141824]">Các nhóm phân loại & mục thuộc nhóm</h2>
            <p className="text-xs text-[#5A6275] mt-0.5">
              Khi chơi, tất cả các mục sẽ được xáo trộn để học sinh phân loại vào đúng nhóm.
            </p>
          </div>
          {categories.length < 4 && (
            <button
              type="button"
              onClick={() =>
                onChange((q) => ({
                  ...q,
                  categories: [
                    ...(q.categories ?? []),
                    {
                      id: makeId('cat'),
                      name: `Nhóm ${(q.categories ?? []).length + 1}`,
                      items: [''],
                    },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm nhóm
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {categories.map((cat, cIdx) => (
            <div
              key={cat.id}
              className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EE] space-y-3"
            >
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={cat.name}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      categories: (q.categories ?? []).map((c, i) =>
                        i === cIdx ? { ...c, name: e.target.value } : c
                      ),
                    }))
                  }
                  placeholder={`Tên nhóm ${cIdx + 1}...`}
                  className="flex-1 px-3 py-2 text-sm font-semibold rounded-lg border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none"
                />
                {categories.length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange((q) => ({
                        ...q,
                        categories: (q.categories ?? []).filter((_, i) => i !== cIdx),
                      }))
                    }
                    className="p-2 text-[#727B8E] hover:text-rose-700 cursor-pointer"
                    title="Xóa nhóm"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {cat.items.map((item, iIdx) => (
                  <div key={iIdx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={item}
                      onChange={(e) =>
                        onChange((q) => ({
                          ...q,
                          categories: (q.categories ?? []).map((c, ci) =>
                            ci === cIdx
                              ? {
                                  ...c,
                                  items: c.items.map((val, ii) =>
                                    ii === iIdx ? e.target.value : val
                                  ),
                                }
                              : c
                          ),
                        }))
                      }
                      placeholder={`Mục ${iIdx + 1} thuộc nhóm này...`}
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none"
                    />
                    {cat.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onChange((q) => ({
                            ...q,
                            categories: (q.categories ?? []).map((c, ci) =>
                              ci === cIdx
                                ? { ...c, items: c.items.filter((_, ii) => ii !== iIdx) }
                                : c
                            ),
                          }))
                        }
                        className="p-1 text-[#727B8E] hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    onChange((q) => ({
                      ...q,
                      categories: (q.categories ?? []).map((c, ci) =>
                        ci === cIdx ? { ...c, items: [...c.items, ''] } : c
                      ),
                    }))
                  }
                  className="text-xs font-semibold text-[#881367] hover:underline cursor-pointer"
                >
                  + Thêm mục vào nhóm
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    );
  }

  // ---------------- REORDER ----------------
  if (question.type === 'reorder') {
    const items: ReorderItemConfig[] = question.reorderItems ?? [];

    const moveItem = (idx: number, dir: -1 | 1) => {
      const target = idx + dir;
      if (target < 0 || target >= items.length) return;
      const next = [...items];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      onChange((q) => ({ ...q, reorderItems: next }));
    };

    return (
      <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#141824]">
              Danh sách theo THỨ TỰ ĐÚNG (từ trên xuống dưới)
            </h2>
            <p className="text-xs text-[#5A6275] mt-0.5">
              Hệ thống sẽ tự động xáo trộn thứ tự khi người chơi làm bài.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onChange((q) => ({
                ...q,
                reorderItems: [
                  ...(q.reorderItems ?? []),
                  { id: makeId('ord'), text: '' },
                ],
              }))
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm mục
          </button>
        </div>

        <div className="space-y-2.5">
          {items.map((item, idx) => (
            <div key={item.id} className="flex items-center gap-2.5">
              <span className="w-7 h-7 rounded-md bg-[#141824] text-white text-xs font-mono font-semibold flex items-center justify-center shrink-0 tabular-nums">
                {idx + 1}
              </span>
              <input
                type="text"
                value={item.text}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    reorderItems: (q.reorderItems ?? []).map((it, i) =>
                      i === idx ? { ...it, text: e.target.value } : it
                    ),
                  }))
                }
                placeholder={`Nội dung ở vị trí thứ ${idx + 1}...`}
                className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none"
              />
              <button
                type="button"
                disabled={idx === 0}
                onClick={() => moveItem(idx, -1)}
                className="p-2 rounded-lg border border-[#E4E7EE] text-[#454D5E] hover:bg-[#F3F5F8] disabled:opacity-30 cursor-pointer"
                aria-label="Lên"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={idx === items.length - 1}
                onClick={() => moveItem(idx, 1)}
                className="p-2 rounded-lg border border-[#E4E7EE] text-[#454D5E] hover:bg-[#F3F5F8] disabled:opacity-30 cursor-pointer"
                aria-label="Xuống"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              {items.length > 2 && (
                <button
                  type="button"
                  onClick={() =>
                    onChange((q) => ({
                      ...q,
                      reorderItems: (q.reorderItems ?? []).filter((_, i) => i !== idx),
                    }))
                  }
                  className="p-2 rounded-lg text-[#727B8E] hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                  aria-label="Xóa"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </section>
    );
  }

  // ---------------- MATCHING ----------------
  if (question.type === 'matching') {
    const pairs: MatchingPairConfig[] = question.matchingPairs ?? [];

    return (
      <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#141824]">Các cặp ghép đôi đúng</h2>
            <p className="text-xs text-[#5A6275] mt-0.5">
              Nhập mỗi cặp tương ứng trên cùng một hàng; cột phải sẽ tự động xáo trộn khi chơi.
            </p>
          </div>
          {pairs.length < 6 && (
            <button
              type="button"
              onClick={() =>
                onChange((q) => ({
                  ...q,
                  matchingPairs: [
                    ...(q.matchingPairs ?? []),
                    { id: makeId('pair'), left: '', right: '' },
                  ],
                }))
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm cặp
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {pairs.map((pair, idx) => (
            <div
              key={pair.id}
              className="grid grid-cols-[auto_1fr_auto_1fr_auto] items-center gap-2.5"
            >
              <span className="w-6 text-xs font-mono font-semibold text-[#5A6275] tabular-nums">
                {idx + 1}.
              </span>
              <input
                type="text"
                value={pair.left}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    matchingPairs: (q.matchingPairs ?? []).map((p, i) =>
                      i === idx ? { ...p, left: e.target.value } : p
                    ),
                  }))
                }
                placeholder={`Vế trái ${idx + 1}...`}
                className="px-3 py-2 text-sm rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none"
              />
              <span className="text-xs font-bold text-[#0F766E]">↔</span>
              <input
                type="text"
                value={pair.right}
                onChange={(e) =>
                  onChange((q) => ({
                    ...q,
                    matchingPairs: (q.matchingPairs ?? []).map((p, i) =>
                      i === idx ? { ...p, right: e.target.value } : p
                    ),
                  }))
                }
                placeholder={`Đáp án ghép ${idx + 1}...`}
                className="px-3 py-2 text-sm rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none"
              />
              {pairs.length > 2 ? (
                <button
                  type="button"
                  onClick={() =>
                    onChange((q) => ({
                      ...q,
                      matchingPairs: (q.matchingPairs ?? []).filter((_, i) => i !== idx),
                    }))
                  }
                  className="p-1.5 text-[#727B8E] hover:text-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              ) : (
                <span className="w-7" />
              )}
            </div>
          ))}
        </div>
      </section>
    );
  }

  // ---------------- HOT TEXT ----------------
  if (question.type === 'hot_text') {
    const segments: HotTextSegmentConfig[] = question.hotTextSegments ?? [];

    const handleSplitIntoWords = () => {
      const trimmed = hotRawInput.trim();
      if (!trimmed) return;
      const parts = trimmed.split(/\s+/).filter(Boolean);
      const next: HotTextSegmentConfig[] = parts.map((word) => ({
        id: makeId('ht'),
        text: word,
        selectable: true,
        isCorrect: false,
      }));
      onChange((q) => ({ ...q, hotTextSegments: next }));
      setHotRawInput('');
    };

    const cycleSegmentState = (idx: number) => {
      onChange((q) => ({
        ...q,
        hotTextSegments: (q.hotTextSegments ?? []).map((seg, i) => {
          if (i !== idx) return seg;
          if (!seg.selectable) return { ...seg, selectable: true, isCorrect: false };
          if (!seg.isCorrect) return { ...seg, selectable: true, isCorrect: true };
          return { ...seg, selectable: false, isCorrect: false };
        }),
      }));
    };

    return (
      <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-semibold text-[#141824]">Đoạn văn bản nóng (Hot Text)</h2>
          <p className="text-xs text-[#5A6275]">
            Nhấn vào từng cụm từ bên dưới để chuyển đổi trạng thái:{' '}
            <span className="font-semibold text-[#454D5E]">Văn bản thường</span> →{' '}
            <span className="font-semibold text-[#1D4ED8]">Có thể bấm (sai)</span> →{' '}
            <span className="font-semibold text-emerald-700">Đáp án đúng</span>.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={hotRawInput}
            onChange={(e) => setHotRawInput(e.target.value)}
            placeholder="Nhập nhanh câu mới rồi bấm Tách thành cụm từ..."
            className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleSplitIntoWords}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#141824] text-white hover:bg-[#23293A] cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Tách thành cụm từ
          </button>
        </div>

        {/* Interactive Clickable Token Strip */}
        <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EE] flex flex-wrap gap-2 leading-relaxed">
          {segments.map((seg, idx) => (
            <button
              key={seg.id}
              type="button"
              onClick={() => cycleSegmentState(idx)}
              className={`px-2.5 py-1.5 rounded-lg text-sm border transition-colors cursor-pointer ${
                seg.selectable && seg.isCorrect
                  ? 'bg-emerald-100 border-emerald-500 text-emerald-950 font-semibold'
                  : seg.selectable
                    ? 'bg-blue-50 border-blue-400 text-blue-950 font-medium'
                    : 'bg-transparent border-transparent text-[#454D5E] hover:border-[#D7DCE5] hover:bg-white'
              }`}
            >
              {seg.text}
            </button>
          ))}
        </div>

        {/* Fine-tune individual segments */}
        <div className="space-y-2 pt-2 border-t border-[#ECEFF4]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#5A6275]">Chỉnh sửa từng cụm từ</span>
            <button
              type="button"
              onClick={() =>
                onChange((q) => ({
                  ...q,
                  hotTextSegments: [
                    ...(q.hotTextSegments ?? []),
                    { id: makeId('ht'), text: 'cụm từ mới', selectable: true, isCorrect: false },
                  ],
                }))
              }
              className="text-xs font-semibold text-[#881367] hover:underline cursor-pointer"
            >
              + Thêm cụm từ
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {segments.map((seg, idx) => (
              <div key={seg.id} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={seg.text}
                  onChange={(e) =>
                    onChange((q) => ({
                      ...q,
                      hotTextSegments: (q.hotTextSegments ?? []).map((s, i) =>
                        i === idx ? { ...s, text: e.target.value } : s
                      ),
                    }))
                  }
                  className="flex-1 px-2.5 py-1.5 text-xs rounded border border-[#D7DCE5] focus:border-[#881367] focus:outline-none"
                />
                {segments.length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange((q) => ({
                        ...q,
                        hotTextSegments: (q.hotTextSegments ?? []).filter((_, i) => i !== idx),
                      }))
                    }
                    className="p-1 text-[#727B8E] hover:text-rose-700 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  // ---------------- MATCH TABLE (Bảng đối sánh) ----------------
  if (question.type === 'match_table') {
    const cfg: MatchTableConfig = question.matchTableConfig ?? {
      columns: ['Cột 1', 'Cột 2'],
      rows: [{ id: makeId('mt'), prompt: '', correctColIndex: 0 }],
    };

    const setMatchTable = (next: MatchTableConfig) =>
      onChange((q) => ({ ...q, matchTableConfig: next }));

    return (
      <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#141824]">Ma trận bảng đối sánh</h2>
            <p className="text-xs text-[#5A6275] mt-0.5">
              Nhập từng phát biểu ở cột trái và chọn đúng 1 cột tương ứng cho mỗi hàng.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {cfg.columns.length < 5 && (
              <button
                type="button"
                onClick={() =>
                  setMatchTable({
                    ...cfg,
                    columns: [...cfg.columns, `Tiêu chí ${cfg.columns.length + 1}`],
                  })
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm cột
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setMatchTable({
                  ...cfg,
                  rows: [
                    ...cfg.rows,
                    { id: makeId('mt'), prompt: '', correctColIndex: 0 },
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm hàng
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr>
                <th className="p-2 bg-[#F7F8FA] border border-[#E4E7EE] text-left font-semibold text-[#454D5E] min-w-[200px]">
                  Phát biểu / Mục cần đối sánh
                </th>
                {cfg.columns.map((col, cIdx) => (
                  <th key={cIdx} className="p-1.5 bg-[#F7F8FA] border border-[#E4E7EE] min-w-[110px]">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={col}
                        onChange={(e) =>
                          setMatchTable({
                            ...cfg,
                            columns: cfg.columns.map((val, i) =>
                              i === cIdx ? e.target.value : val
                            ),
                          })
                        }
                        className="w-full px-2 py-1 font-semibold text-center bg-white rounded border border-[#D7DCE5] focus:border-[#881367] focus:outline-none"
                      />
                      {cfg.columns.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            setMatchTable({
                              columns: cfg.columns.filter((_, i) => i !== cIdx),
                              rows: cfg.rows.map((r) => ({
                                ...r,
                                correctColIndex:
                                  r.correctColIndex >= cfg.columns.length - 1
                                    ? 0
                                    : r.correctColIndex,
                              })),
                            })
                          }
                          className="p-0.5 text-[#727B8E] hover:text-rose-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </th>
                ))}
                <th className="w-9 border border-[#E4E7EE] bg-[#F7F8FA]" />
              </tr>
            </thead>
            <tbody>
              {cfg.rows.map((row, rIdx) => (
                <tr key={row.id}>
                  <td className="p-2 border border-[#E4E7EE] bg-white">
                    <input
                      type="text"
                      value={row.prompt}
                      onChange={(e) =>
                        setMatchTable({
                          ...cfg,
                          rows: cfg.rows.map((r, i) =>
                            i === rIdx ? { ...r, prompt: e.target.value } : r
                          ),
                        })
                      }
                      placeholder={`Phát biểu ${rIdx + 1}...`}
                      className="w-full px-2.5 py-1.5 rounded border border-[#D7DCE5] focus:border-[#881367] focus:outline-none"
                    />
                  </td>
                  {cfg.columns.map((_, cIdx) => {
                    const selected = row.correctColIndex === cIdx;
                    return (
                      <td
                        key={cIdx}
                        onClick={() =>
                          setMatchTable({
                            ...cfg,
                            rows: cfg.rows.map((r, i) =>
                              i === rIdx ? { ...r, correctColIndex: cIdx } : r
                            ),
                          })
                        }
                        className={`p-2 border border-[#E4E7EE] text-center cursor-pointer transition-colors ${
                          selected ? 'bg-emerald-50' : 'bg-white hover:bg-[#F7F8FA]'
                        }`}
                      >
                        <span
                          className={`inline-flex w-6 h-6 rounded-full items-center justify-center border ${
                            selected
                              ? 'bg-emerald-700 border-emerald-700 text-white'
                              : 'border-[#C7CDD9] bg-white'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5" />}
                        </span>
                      </td>
                    );
                  })}
                  <td className="p-1.5 border border-[#E4E7EE] text-center">
                    {cfg.rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setMatchTable({
                            ...cfg,
                            rows: cfg.rows.filter((_, i) => i !== rIdx),
                          })
                        }
                        className="p-1 text-[#727B8E] hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  }

  return null;
}
