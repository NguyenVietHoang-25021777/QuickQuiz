import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  OPTION_THEMES,
  POINTS_OPTIONS,
  QUESTION_TYPE_META,
  TIME_LIMIT_OPTIONS,
  type QuizQuestion,
  type QuizSubject,
} from '../types/quiz';
import {
  downloadExcelQuizTemplate,
  parseQuestionsFromRawText,
  parseUploadedQuizFile,
  type FileParseResult,
  type ParsedQuestionDraft,
} from '../utils/fileQuestionParser';

interface FileImportModalProps {
  mode: 'create' | 'append';
  onConfirmImport: (payload: {
    questions: QuizQuestion[];
    suggestedTitle: string;
    suggestedSubject: QuizSubject;
    replaceExisting?: boolean;
  }) => void;
  onClose: () => void;
}

const SAMPLE_PASTE_TEXT = `Câu 1: Đơn vị đo công suất trong hệ SI là gì?
A. Jun (J)    B. Oát (W)    C. Niutơn (N)    D. Vôn (V)
Đáp án: B
Giải thích: Công suất P = A / t có đơn vị là J/s, gọi là Oát (W).

Câu 2: Chọn tất cả các ngôn ngữ lập trình phổ biến trong phát triển web:
*A. TypeScript
B. Photoshop
*C. Python
*D. JavaScript

Câu 3: Nước tinh khiết sôi ở 100°C tại áp suất tiêu chuẩn 1 atm.
A. Đúng
B. Sai
Đáp án: A

Câu 4: Giá trị của 2^5 bằng bao nhiêu?
Đáp án: 32
Giải thích: 2 × 2 × 2 × 2 × 2 = 32.`;

export function FileImportModal({
  mode,
  onConfirmImport,
  onClose,
}: FileImportModalProps) {
  const [sourceTab, setSourceTab] = useState<'file' | 'paste'>('file');
  const [pasteText, setPasteText] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [result, setResult] = useState<FileParseResult | null>(null);
  const [drafts, setDrafts] = useState<ParsedQuestionDraft[]>([]);
  const [showRawEditor, setShowRawEditor] = useState(false);
  const [rawEditableText, setRawEditableText] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(false);
  const [bulkTime, setBulkTime] = useState<number>(30);
  const [bulkPoints, setBulkPoints] = useState<number>(1000);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const applyParseResult = (res: FileParseResult) => {
    setResult(res);
    setDrafts(res.questions);
    setRawEditableText(res.rawTextPreview);
    setShowRawEditor(false);
    if (res.questions.length === 0) {
      setParseError(
        'Chưa tách được câu hỏi nào từ tệp này. Bạn có thể bấm "Chỉnh sửa văn bản gốc" để kiểm tra định dạng Câu 1 / A. B. C. D.'
      );
    } else {
      setParseError(null);
    }
  };

  const processFile = async (file: File) => {
    setParsing(true);
    setParseError(null);
    try {
      const parsed = await parseUploadedQuizFile(file);
      applyParseResult(parsed);
    } catch (err) {
      const msg =
        (err as { message?: string })?.message ||
        'Không thể đọc tệp này. Vui lòng kiểm tra lại định dạng tệp.';
      setParseError(msg);
    } finally {
      setParsing(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processFile(file);
    }
  };

  const handleParsePastedText = () => {
    if (!pasteText.trim()) {
      setParseError('Vui lòng dán nội dung câu hỏi trước khi tách.');
      return;
    }
    const parsed = parseQuestionsFromRawText(pasteText, 'Bộ câu hỏi từ văn bản', 'TEXT');
    applyParseResult(parsed);
  };

  const handleReParseRawText = () => {
    if (!result) return;
    const reparsed = parseQuestionsFromRawText(
      rawEditableText,
      result.fileName,
      result.detectedFormat
    );
    applyParseResult(reparsed);
  };

  const toggleDraftSelected = (idx: number) => {
    setDrafts((prev) =>
      prev.map((d, i) => (i === idx ? { ...d, selected: !d.selected } : d))
    );
  };

  const toggleAllSelected = (selected: boolean) => {
    setDrafts((prev) => prev.map((d) => ({ ...d, selected })));
  };

  const updateDraftPrompt = (idx: number, prompt: string) => {
    setDrafts((prev) =>
      prev.map((d, i) =>
        i === idx ? { ...d, question: { ...d.question, prompt } } : d
      )
    );
  };

  const toggleDraftOptionCorrect = (draftIdx: number, optionId: string) => {
    setDrafts((prev) =>
      prev.map((d, i) => {
        if (i !== draftIdx) return d;
        const q = d.question;
        if (q.type === 'poll') return d;
        const nextOptions =
          q.type === 'single_choice' || q.type === 'true_false'
            ? q.options.map((o) => ({ ...o, isCorrect: o.id === optionId }))
            : q.options.map((o) =>
                o.id === optionId ? { ...o, isCorrect: !o.isCorrect } : o
              );
        return {
          ...d,
          hasDetectedAnswer: nextOptions.some((o) => o.isCorrect),
          warning: undefined,
          question: { ...q, options: nextOptions },
        };
      })
    );
  };

  const updateDraftFillBlankAnswer = (draftIdx: number, raw: string) => {
    const answers = raw
      .split(/\s*[|;/]\s*/)
      .map((s) => s.trim())
      .filter(Boolean);
    setDrafts((prev) =>
      prev.map((d, i) =>
        i === draftIdx
          ? {
              ...d,
              hasDetectedAnswer: answers.length > 0,
              warning: answers.length > 0 ? undefined : 'Cần ít nhất 1 đáp án điền vào chỗ trống.',
              question: {
                ...d.question,
                acceptedAnswers: answers.length > 0 ? answers : [raw],
              },
            }
          : d
      )
    );
  };

  const removeDraft = (idx: number) => {
    setDrafts((prev) => prev.filter((_, i) => i !== idx));
  };

  const applyBulkSettings = (time: number, points: number) => {
    setBulkTime(time);
    setBulkPoints(points);
    setDrafts((prev) =>
      prev.map((d) => ({
        ...d,
        question: {
          ...d.question,
          timeLimit: time,
          points: d.question.type === 'poll' ? 0 : points,
        },
      }))
    );
  };

  const selectedDrafts = drafts.filter((d) => d.selected);
  const missingAnswerCount = selectedDrafts.filter((d) => !d.hasDetectedAnswer).length;

  const handleConfirm = () => {
    if (!result || selectedDrafts.length === 0) return;
    onConfirmImport({
      questions: selectedDrafts.map((d) => d.question),
      suggestedTitle: result.suggestedTitle,
      suggestedSubject: result.suggestedSubject,
      replaceExisting: mode === 'append' ? replaceExisting : false,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#141824]/55 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-xl border border-[#E4E7EE] max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#ECEFF4] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#141824]">
              Tự động nhận diện & tách câu hỏi từ tệp
            </h2>
            <p className="text-xs text-[#5A6275] mt-0.5">
              Hỗ trợ Word (.docx), PDF (.pdf), Excel (.xlsx, .csv), văn bản (.txt) và dán trực tiếp.
            </p>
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

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!result ? (
            <>
              {/* Source Switcher */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#F3F5F8] rounded-lg">
                  <button
                    type="button"
                    onClick={() => {
                      setSourceTab('file');
                      setParseError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      sourceTab === 'file'
                        ? 'bg-white text-[#141824] shadow-sm'
                        : 'text-[#5A6275] hover:text-[#141824]'
                    }`}
                  >
                    <FileUp className="w-3.5 h-3.5" />
                    Tải tệp từ máy
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSourceTab('paste');
                      setParseError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      sourceTab === 'paste'
                        ? 'bg-white text-[#141824] shadow-sm'
                        : 'text-[#5A6275] hover:text-[#141824]'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Dán văn bản đề thi
                  </button>
                </div>

                <button
                  type="button"
                  onClick={downloadExcelQuizTemplate}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 text-[#881367]" />
                  Tải file mẫu Excel (.xlsx)
                </button>
              </div>

              {sourceTab === 'file' ? (
                <div className="space-y-4">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`rounded-xl border-2 border-dashed p-10 text-center transition-colors cursor-pointer ${
                      isDragging
                        ? 'border-[#881367] bg-[#FDF5FA]'
                        : 'border-[#D7DCE5] bg-[#F7F8FA] hover:border-[#881367]/60'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".docx,.pdf,.xlsx,.xls,.csv,.txt,.md,.json"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <Upload className="w-9 h-9 text-[#881367] mx-auto mb-3" />
                    <h3 className="text-base font-semibold text-[#141824]">
                      {parsing
                        ? 'Đang đọc và tự động tách câu hỏi...'
                        : 'Kéo thả tệp đề thi vào đây hoặc nhấn để chọn tệp'}
                    </h3>
                    <p className="text-xs text-[#5A6275] mt-1.5">
                      .DOCX · .PDF · .XLSX / .CSV · .TXT · .JSON
                    </p>
                  </div>

                  {/* Smart Detection Capabilities Guide */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
                    <div className="p-4 rounded-xl border border-[#ECEFF4] bg-white space-y-1">
                      <div className="text-xs font-semibold text-[#141824] flex items-center gap-1.5">
                        <FileText className="w-4 h-4 text-[#881367]" />
                        Word (.docx) & PDF (.pdf)
                      </div>
                      <p className="text-xs text-[#5A6275] leading-relaxed">
                        Tự tách câu theo mẫu Câu 1, 1., tự tách phương án A/B/C/D cùng dòng, nhận diện
                        gạch chân trong Word và ghép tự động Bảng đáp án ở cuối đề.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl border border-[#ECEFF4] bg-white space-y-1">
                      <div className="text-xs font-semibold text-[#141824] flex items-center gap-1.5">
                        <FileSpreadsheet className="w-4 h-4 text-[#0F766E]" />
                        Excel (.xlsx) & CSV
                      </div>
                      <p className="text-xs text-[#5A6275] leading-relaxed">
                        Tự nhận diện cột Câu hỏi, A, B, C, D, Đáp án đúng, Thời gian, Điểm và Giải
                        thích — hỗ trợ cả 1 đáp án, nhiều đáp án và điền chỗ trống.
                      </p>
                    </div>
                    <div className="p-4 rounded-xl border border-[#ECEFF4] bg-white space-y-1">
                      <div className="text-xs font-semibold text-[#141824] flex items-center gap-1.5">
                        <Check className="w-4 h-4 text-[#1D4ED8]" />
                        Nhận diện đáp án linh hoạt
                      </div>
                      <p className="text-xs text-[#5A6275] leading-relaxed">
                        Hỗ trợ dấu sao (*A.), dòng "Đáp án: B", đáp án nhiều lựa chọn ("Đáp án: A, C")
                        và bảng đáp án dạng "1.A 2.C 3.B".
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="paste-quiz-text"
                      className="text-xs font-semibold text-[#454D5E]"
                    >
                      Dán trực tiếp nội dung đề thi từ Word, Google Docs hoặc văn bản
                    </label>
                    <button
                      type="button"
                      onClick={() => setPasteText(SAMPLE_PASTE_TEXT)}
                      className="text-xs font-semibold text-[#881367] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      Chèn văn bản mẫu để thử
                    </button>
                  </div>
                  <textarea
                    id="paste-quiz-text"
                    rows={11}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder="Câu 1: Nội dung câu hỏi...&#10;A. Phương án 1&#10;*B. Phương án đúng&#10;C. Phương án 3&#10;D. Phương án 4&#10;Giải thích: ..."
                    className="w-full p-4 text-sm font-mono leading-relaxed rounded-xl border border-[#D7DCE5] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none resize-y"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleParsePastedText}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer whitespace-nowrap"
                    >
                      Tự động tách câu hỏi
                    </button>
                  </div>
                </div>
              )}

              {parseError && (
                <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-700" />
                  <span>{parseError}</span>
                </div>
              )}
            </>
          ) : (
            /* ---------------- STEP 2: REVIEW & QUICK-EDIT SPLIT QUESTIONS ---------------- */
            <div className="space-y-5">
              {/* Summary & Toolbar */}
              <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EE] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-[#5A6275] tabular-nums">
                    <span className="font-semibold text-[#881367]">{result.detectedFormat}</span>
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-medium text-[#141824]">{result.fileName}</span>
                    <span className="mx-2" aria-hidden="true">
                      ·
                    </span>
                    <span>Môn gợi ý: {result.suggestedSubject}</span>
                  </div>
                  <div className="text-sm font-semibold text-[#141824] tabular-nums">
                    Đã tách được {drafts.length} câu hỏi · Đang chọn {selectedDrafts.length} câu
                    {result.stats.answerKeyTableMatched > 0
                      ? ` · Ghép ${result.stats.answerKeyTableMatched} câu từ bảng đáp án`
                      : ''}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRawEditor((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#ECEFF4] cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {showRawEditor ? 'Ẩn văn bản gốc' : 'Chỉnh văn bản & tách lại'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResult(null);
                      setDrafts([]);
                      setParseError(null);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#454D5E] hover:bg-[#ECEFF4] cursor-pointer whitespace-nowrap"
                  >
                    Chọn tệp khác
                  </button>
                </div>
              </div>

              {parseError && (
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-950 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 text-amber-700" />
                  <span>{parseError}</span>
                </div>
              )}

              {showRawEditor && (
                <div className="p-4 rounded-xl border border-[#D7DCE5] bg-white space-y-3">
                  <label className="block text-xs font-semibold text-[#454D5E]">
                    Văn bản đã trích xuất (chỉnh sửa nếu PDF bị ngắt dòng lạ, rồi bấm Tách lại)
                  </label>
                  <textarea
                    rows={8}
                    value={rawEditableText}
                    onChange={(e) => setRawEditableText(e.target.value)}
                    className="w-full p-3 text-xs font-mono rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleReParseRawText}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#141824] text-white hover:bg-[#23293A] cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Tách lại câu hỏi
                    </button>
                  </div>
                </div>
              )}

              {/* Bulk Controls */}
              {drafts.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2 border-b border-[#ECEFF4] text-xs">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => toggleAllSelected(true)}
                      className="font-semibold text-[#881367] hover:underline cursor-pointer"
                    >
                      Chọn tất cả
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAllSelected(false)}
                      className="font-medium text-[#5A6275] hover:text-[#141824] cursor-pointer"
                    >
                      Bỏ chọn tất cả
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <label className="inline-flex items-center gap-1.5 text-[#5A6275]">
                      <span>Thời gian chung:</span>
                      <select
                        value={bulkTime}
                        onChange={(e) => applyBulkSettings(Number(e.target.value), bulkPoints)}
                        className="px-2 py-1 rounded border border-[#D7DCE5] bg-white text-[#141824] font-mono tabular-nums"
                      >
                        {TIME_LIMIT_OPTIONS.map((t) => (
                          <option key={t} value={t}>
                            {t}s
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[#5A6275]">
                      <span>Điểm chung:</span>
                      <select
                        value={bulkPoints}
                        onChange={(e) => applyBulkSettings(bulkTime, Number(e.target.value))}
                        className="px-2 py-1 rounded border border-[#D7DCE5] bg-white text-[#141824] font-mono tabular-nums"
                      >
                        {POINTS_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p} điểm
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              )}

              {/* Extracted Question Cards */}
              <div className="space-y-3.5">
                {drafts.map((draft, idx) => {
                  const q = draft.question;
                  return (
                    <div
                      key={q.id}
                      className={`rounded-xl border p-4 space-y-3 transition-colors ${
                        draft.selected
                          ? 'bg-white border-[#D7DCE5]'
                          : 'bg-[#F7F8FA] border-[#ECEFF4] opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <label className="flex items-center gap-2.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.selected}
                            onChange={() => toggleDraftSelected(idx)}
                            className="w-4 h-4 accent-[#881367]"
                          />
                          <span className="text-xs font-semibold text-[#141824] tabular-nums">
                            Câu {idx + 1}
                          </span>
                          <span className="text-xs text-[#5A6275]">
                            · {QUESTION_TYPE_META[q.type].shortLabel} · {q.timeLimit}s
                          </span>
                        </label>

                        <button
                          type="button"
                          onClick={() => removeDraft(idx)}
                          className="p-1 rounded text-[#727B8E] hover:text-[#BE123C] hover:bg-rose-50 cursor-pointer"
                          aria-label="Xóa câu này khỏi danh sách nhập"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {draft.warning && (
                        <div className="text-xs text-amber-800 flex items-center gap-1.5">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-700" />
                          <span>{draft.warning}</span>
                        </div>
                      )}

                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) => updateDraftPrompt(idx, e.target.value)}
                        className="w-full px-3 py-2 text-sm font-medium text-[#141824] rounded-lg border border-[#E4E7EE] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none resize-y"
                      />

                      {q.type === 'fill_blank' ? (
                        <div className="flex items-center gap-2 text-xs">
                          <span className="text-[#5A6275] shrink-0 font-medium">
                            Đáp án chấp nhận:
                          </span>
                          <input
                            type="text"
                            value={q.acceptedAnswers.join(' | ')}
                            onChange={(e) => updateDraftFillBlankAnswer(idx, e.target.value)}
                            placeholder="Nhập đáp án đúng (ngăn cách nhiều biến thể bằng |)"
                            className="flex-1 px-3 py-1.5 rounded-lg border border-[#D7DCE5] text-[#141824] focus:border-[#881367] focus:outline-none"
                          />
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oIdx) => {
                            const theme = OPTION_THEMES[oIdx % OPTION_THEMES.length];
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => toggleDraftOptionCorrect(idx, opt.id)}
                                className={`px-3 py-2 rounded-lg border text-left text-xs flex items-center gap-2 transition-colors cursor-pointer ${
                                  opt.isCorrect
                                    ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-semibold'
                                    : 'bg-[#F7F8FA] border-[#E4E7EE] text-[#454D5E] hover:border-[#C7CDD9]'
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 rounded text-[11px] font-mono font-semibold flex items-center justify-center shrink-0 text-white ${theme.bg}`}
                                >
                                  {theme.key}
                                </span>
                                <span className="flex-1 line-clamp-2">{opt.text}</span>
                                {opt.isCorrect && (
                                  <Check className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {q.explanation && (
                        <p className="text-xs text-[#5A6275]">Giải thích: {q.explanation}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-[#ECEFF4] bg-[#F7F8FA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#5A6275]">
            {result ? (
              mode === 'append' ? (
                <label className="inline-flex items-center gap-2 cursor-pointer text-[#141824] font-medium">
                  <input
                    type="checkbox"
                    checked={replaceExisting}
                    onChange={(e) => setReplaceExisting(e.target.checked)}
                    className="w-4 h-4 accent-[#881367]"
                  />
                  Thay thế toàn bộ câu hiện tại trong bộ đề
                </label>
              ) : missingAnswerCount > 0 ? (
                <span className="text-amber-800">
                  Lưu ý: Có {missingAnswerCount} câu chưa thấy đáp án trong tệp gốc (bạn có thể nhấn
                  chọn đáp án ngay hoặc sửa tiếp trong trình soạn).
                </span>
              ) : (
                <span>Nhấn vào từng phương án nếu muốn điều chỉnh nhanh đáp án đúng.</span>
              )
            ) : (
              <span>Tệp được xử lý trực tiếp trên trình duyệt, nhanh và bảo mật.</span>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#454D5E] hover:bg-[#ECEFF4] cursor-pointer"
            >
              Hủy
            </button>
            {result && (
              <button
                type="button"
                disabled={selectedDrafts.length === 0}
                onClick={handleConfirm}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                {mode === 'create'
                  ? `Tạo bộ đề với ${selectedDrafts.length} câu`
                  : replaceExisting
                    ? `Thay thế bằng ${selectedDrafts.length} câu`
                    : `Thêm ${selectedDrafts.length} câu vào bộ đề`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
