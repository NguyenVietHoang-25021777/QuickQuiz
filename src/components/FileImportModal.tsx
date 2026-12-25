import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Layers,
  Play,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BASIC_QUESTION_TYPES,
  INTERACTIVE_QUESTION_TYPES,
  OPTION_THEMES,
  POINTS_OPTIONS,
  QUESTION_TYPE_META,
  TIME_LIMIT_OPTIONS,
  getEffectivePassageSubQuestions,
  isNonGradableType,
  isOptionChoiceType,
  type QuestionType,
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
import {
  QUESTION_TEXT_TEMPLATES,
  buildAllInteractiveTemplatesText,
  downloadAllInteractiveTemplatesTxt,
} from '../utils/questionTextTemplates';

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

function InteractiveDraftSummary({ question }: { question: QuizQuestion }) {
  switch (question.type) {
    case 'passage': {
      const subs = getEffectivePassageSubQuestions(question);
      return (
        <div className="space-y-2.5 text-xs">
          {question.passageText && (
            <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE] text-[#454D5E] leading-relaxed">
              <div className="inline-flex items-center gap-1 font-semibold text-[#141824] mb-1">
                <BookOpen className="w-3.5 h-3.5 text-[#881367]" />
                Đoạn văn đề bài ({subs.length} câu hỏi nhỏ)
              </div>
              <p className="line-clamp-3 whitespace-pre-line">{question.passageText}</p>
            </div>
          )}
          <div className="space-y-1.5">
            {subs.map((sub, idx) => {
              const ansText =
                sub.type === 'fill_blank'
                  ? sub.acceptedAnswers.join(' / ')
                  : sub.options
                      .filter((o) => o.isCorrect)
                      .map((o) => o.text)
                      .join(', ');
              return (
                <div
                  key={sub.id}
                  className="px-3 py-2 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE] flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                >
                  <span className="text-[#141824] font-medium">
                    <span className="font-mono font-semibold text-[#881367] mr-1.5">
                      Câu nhỏ {idx + 1}:
                    </span>
                    {sub.prompt}
                  </span>
                  <span className="text-emerald-800 font-semibold shrink-0">
                    Đáp án: {ansText || '—'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    case 'open_ended':
      return (
        <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE] text-xs text-[#454D5E]">
          <span className="font-semibold text-[#141824]">Gợi ý đáp án: </span>
          {question.sampleAnswer?.trim() || 'Câu hỏi tự luận không chấm tự động.'}
        </div>
      );

    case 'fill_table': {
      const cfg = question.tableConfig;
      if (!cfg) return null;
      return (
        <div className="overflow-x-auto rounded-lg border border-[#E4E7EE]">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#F7F8FA] border-b border-[#E4E7EE]">
                {cfg.headers.map((h, i) => (
                  <th key={i} className="px-3 py-2 font-semibold text-[#141824]">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEFF4]">
              {cfg.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-1.5 text-[#454D5E]">
                      {cell.isBlank ? (
                        <span className="inline-block px-2 py-0.5 rounded bg-emerald-50 border border-emerald-400 text-emerald-900 font-semibold">
                          [Ô điền: {cell.value}]
                        </span>
                      ) : (
                        cell.value
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    case 'drag_drop':
    case 'dropdown': {
      const slots = question.blankSlots ?? [];
      return (
        <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE] space-y-2 text-xs">
          <p className="text-[#141824] font-medium leading-relaxed">
            {(question.blankTemplate ?? '').replace(/\[\[(\d+)\]\]/g, (_, n) => {
              const slot = slots[Number(n) - 1];
              return slot ? ` [${slot.correctAnswer}] ` : ` [[${n}]] `;
            })}
          </p>
          <div className="text-[#5A6275] space-y-0.5">
            {slots.map((s, i) => (
              <div key={s.id}>
                Chỗ trống {i + 1}: <span className="font-semibold text-emerald-800">{s.correctAnswer}</span>
                {question.type === 'dropdown' && s.options.length > 0
                  ? ` (Lựa chọn: ${s.options.join(' | ')})`
                  : ''}
              </div>
            ))}
            {question.type === 'drag_drop' && (question.extraBankItems?.length ?? 0) > 0 && (
              <div>Từ gây nhiễu: {question.extraBankItems?.join(' · ')}</div>
            )}
          </div>
        </div>
      );
    }

    case 'categorize':
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {(question.categories ?? []).map((cat) => (
            <div key={cat.id} className="p-2.5 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE]">
              <div className="font-semibold text-[#141824] mb-1">{cat.name}</div>
              <div className="text-[#454D5E]">{cat.items.join(' · ')}</div>
            </div>
          ))}
        </div>
      );

    case 'reorder':
      return (
        <ol className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE] space-y-1 text-xs text-[#141824] list-decimal list-inside tabular-nums">
          {(question.reorderItems ?? []).map((item) => (
            <li key={item.id}>{item.text}</li>
          ))}
        </ol>
      );

    case 'matching':
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {(question.matchingPairs ?? []).map((pair) => (
            <div
              key={pair.id}
              className="px-3 py-2 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE] flex items-center justify-between gap-2"
            >
              <span className="font-medium text-[#141824]">{pair.left}</span>
              <span className="text-[#881367] font-semibold shrink-0">↔</span>
              <span className="text-emerald-800 font-semibold text-right">{pair.right}</span>
            </div>
          ))}
        </div>
      );

    case 'hot_text':
      return (
        <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE] text-xs leading-relaxed flex flex-wrap items-center gap-1">
          {(question.hotTextSegments ?? []).map((seg) =>
            seg.selectable ? (
              <span
                key={seg.id}
                className={`px-2 py-0.5 rounded border font-semibold ${
                  seg.isCorrect
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                    : 'bg-white border-[#C7CDD9] text-[#454D5E]'
                }`}
              >
                {seg.text}
              </span>
            ) : (
              <span key={seg.id} className="text-[#454D5E]">
                {seg.text}
              </span>
            )
          )}
        </div>
      );

    case 'match_table': {
      const cfg = question.matchTableConfig;
      if (!cfg) return null;
      return (
        <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE] space-y-1.5 text-xs">
          <div className="text-[#5A6275]">
            Cột: <span className="font-semibold text-[#141824]">{cfg.columns.join(' | ')}</span>
          </div>
          {cfg.rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between gap-2 text-[#141824]">
              <span>• {r.prompt}</span>
              <span className="font-semibold text-emerald-800 shrink-0">
                → {cfg.columns[r.correctColIndex] ?? ''}
              </span>
            </div>
          ))}
        </div>
      );
    }

    default:
      return null;
  }
}

export function FileImportModal({
  mode,
  onConfirmImport,
  onClose,
}: FileImportModalProps) {
  const [sourceTab, setSourceTab] = useState<'file' | 'paste' | 'templates'>('file');
  const [selectedTemplateType, setSelectedTemplateType] =
    useState<Exclude<QuestionType, 'poll'>>('drag_drop');
  const [copiedTemplateType, setCopiedTemplateType] = useState<string | null>(null);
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

  const handleCopyTemplate = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTemplateType(key);
      window.setTimeout(() => setCopiedTemplateType(null), 1800);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleInsertTemplateToPaste = (text: string, append: boolean) => {
    setPasteText((prev) => {
      if (!append || !prev.trim()) return text;
      return `${prev.trim()}\n\n${text}`;
    });
    setSourceTab('paste');
    setParseError(null);
  };

  const handleParseAll15TemplatesNow = () => {
    const fullText = buildAllInteractiveTemplatesText();
    const parsed = parseQuestionsFromRawText(
      fullText,
      'QuickQuiz_Mau_15_Dang_Cau_Hoi_Tuong_Tac.txt',
      'TXT'
    );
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
          q.type === 'multi_select'
            ? q.options.map((o) =>
                o.id === optionId ? { ...o, isCorrect: !o.isCorrect } : o
              )
            : q.options.map((o) => ({ ...o, isCorrect: o.id === optionId }));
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
          points: isNonGradableType(d.question.type) ? 0 : points,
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
                  <button
                    type="button"
                    onClick={() => {
                      setSourceTab('templates');
                      setParseError(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      sourceTab === 'templates'
                        ? 'bg-white text-[#141824] shadow-sm'
                        : 'text-[#5A6275] hover:text-[#141824]'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5" />
                    Mẫu văn bản (15 dạng)
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={downloadAllInteractiveTemplatesTxt}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#0F766E]" />
                    Tải mẫu 15 dạng (.txt)
                  </button>
                  <button
                    type="button"
                    onClick={downloadExcelQuizTemplate}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#881367]" />
                    Tải mẫu Excel (.xlsx)
                  </button>
                </div>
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
              ) : sourceTab === 'paste' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="paste-quiz-text"
                      className="text-xs font-semibold text-[#454D5E]"
                    >
                      Dán trực tiếp nội dung đề thi từ Word, Google Docs hoặc văn bản (hỗ trợ đủ 15 dạng tương tác)
                    </label>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSourceTab('templates')}
                        className="text-xs font-medium text-[#5A6275] hover:text-[#141824] cursor-pointer whitespace-nowrap"
                      >
                        Xem cú pháp từng dạng
                      </button>
                      <button
                        type="button"
                        onClick={() => setPasteText(buildAllInteractiveTemplatesText())}
                        className="text-xs font-semibold text-[#881367] hover:underline cursor-pointer whitespace-nowrap"
                      >
                        Chèn mẫu đủ 15 dạng để thử
                      </button>
                    </div>
                  </div>
                  <textarea
                    id="paste-quiz-text"
                    rows={12}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder="Câu 1: [Kéo và thả] Kéo từ đúng vào chỗ trống:&#10;Nội dung: Trái Đất quay quanh [Mặt Trời] theo quỹ đạo hình [elip].&#10;Từ gây nhiễu: Mặt Trăng | hình vuông"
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
              ) : (
                /* ---------------- TAB 3: INTERACTIVE TEXT TEMPLATES (ALL 15 TYPES) ---------------- */
                <div className="space-y-4">
                  <div className="p-4 rounded-xl bg-[#F7F8FA] border border-[#E4E7EE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#141824]">
                        Thư viện mẫu văn bản tự động nhận diện (15 dạng câu hỏi)
                      </h3>
                      <p className="text-xs text-[#5A6275] mt-0.5">
                        Chọn từng dạng bên trái để xem quy tắc viết chuẩn, sao chép hoặc ghép nhiều dạng vào cùng một tệp .txt / Word.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleParseAll15TemplatesNow}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      Tách thử cả 15 dạng ngay
                    </button>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-4">
                    {/* Left Type List */}
                    <div className="rounded-xl border border-[#E4E7EE] bg-white p-3 space-y-3 max-h-[380px] overflow-y-auto">
                      <div>
                        <div className="px-2 pb-1.5 text-[11px] font-semibold text-[#5A6275]">
                          Căn bản (8 dạng)
                        </div>
                        <div className="space-y-1">
                          {(BASIC_QUESTION_TYPES as Array<Exclude<QuestionType, 'poll'>>).map(
                            (type) => {
                              const item = QUESTION_TEXT_TEMPLATES[type];
                              const active = selectedTemplateType === type;
                              return (
                                <button
                                  key={type}
                                  type="button"
                                  onClick={() => setSelectedTemplateType(type)}
                                  className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-[#FDF5FA] text-[#881367] font-semibold border border-[#881367]/30'
                                      : 'text-[#454D5E] hover:bg-[#F3F5F8] border border-transparent'
                                  }`}
                                >
                                  <span className="truncate">{item.label}</span>
                                  {item.isNew && (
                                    <span className="text-[10px] font-semibold text-[#881367] shrink-0">
                                      MỚI
                                    </span>
                                  )}
                                </button>
                              );
                            }
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#ECEFF4]">
                        <div className="px-2 pb-1.5 text-[11px] font-semibold text-[#5A6275]">
                          Tương tác & cấp độ cao hơn (7 dạng)
                        </div>
                        <div className="space-y-1">
                          {(
                            INTERACTIVE_QUESTION_TYPES as Array<Exclude<QuestionType, 'poll'>>
                          ).map((type) => {
                            const item = QUESTION_TEXT_TEMPLATES[type];
                            const active = selectedTemplateType === type;
                            return (
                              <button
                                key={type}
                                type="button"
                                onClick={() => setSelectedTemplateType(type)}
                                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                  active
                                    ? 'bg-emerald-50 text-emerald-900 font-semibold border border-emerald-500/40'
                                    : 'text-[#454D5E] hover:bg-[#F3F5F8] border border-transparent'
                                }`}
                              >
                                <span className="truncate">{item.label}</span>
                                {item.isNew && (
                                  <span className="text-[10px] font-semibold text-[#881367] shrink-0">
                                    MỚI
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Right Selected Template Detail */}
                    {(() => {
                      const activeItem = QUESTION_TEXT_TEMPLATES[selectedTemplateType];
                      const isCopied = copiedTemplateType === selectedTemplateType;
                      return (
                        <div className="rounded-xl border border-[#E4E7EE] bg-white p-5 flex flex-col justify-between gap-4">
                          <div className="space-y-3">
                            <div>
                              <div className="text-[11px] font-medium text-[#5A6275]">
                                {activeItem.group === 'interactive'
                                  ? 'Tương tác & cấp độ cao hơn'
                                  : 'Căn bản'}
                              </div>
                              <h4 className="text-base font-bold text-[#141824] mt-0.5">
                                {activeItem.label}
                              </h4>
                              <p className="text-xs text-[#454D5E] mt-1 leading-relaxed">
                                <span className="font-semibold text-[#141824]">Quy tắc: </span>
                                {activeItem.syntaxHint}
                              </p>
                            </div>

                            <pre className="p-4 rounded-xl bg-[#141824] text-slate-100 text-xs font-mono leading-relaxed whitespace-pre-wrap overflow-x-auto">
                              {activeItem.template}
                            </pre>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#ECEFF4]">
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyTemplate(
                                  activeItem.template,
                                  selectedTemplateType
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              {isCopied ? 'Đã sao chép mẫu' : 'Sao chép mẫu này'}
                            </button>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  handleInsertTemplateToPaste(activeItem.template, true)
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
                              >
                                Chèn vào ô dán
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const parsed = parseQuestionsFromRawText(
                                    activeItem.template,
                                    `Mau_${activeItem.type}.txt`,
                                    'TEXT'
                                  );
                                  applyParseResult(parsed);
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#141824] text-white hover:bg-[#23293A] cursor-pointer whitespace-nowrap"
                              >
                                <Play className="w-3.5 h-3.5" />
                                Tách thử mẫu này
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })()}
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

                      {q.type === 'interactive_video' && q.videoUrl && (
                        <div className="p-3 rounded-lg bg-[#F7F8FA] border border-[#E4E7EE] text-xs text-[#454D5E] flex flex-wrap items-center justify-between gap-2">
                          <span className="truncate">
                            <span className="font-semibold text-[#141824]">Video: </span>
                            {q.videoUrl}
                          </span>
                          {typeof q.videoTimestampSec === 'number' && q.videoTimestampSec > 0 && (
                            <span className="font-mono text-[#881367] tabular-nums shrink-0">
                              Bắt đầu: {q.videoTimestampSec}s
                            </span>
                          )}
                        </div>
                      )}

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
                      ) : isOptionChoiceType(q.type) ? (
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
                      ) : (
                        <InteractiveDraftSummary question={q} />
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
