import { useState, useRef, useEffect, type ChangeEvent, type DragEvent } from 'react';
import {
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Check,
  Clipboard,
  Copy,
  Download,
  FileUp,
  ImagePlus,
  Play,
  Plus,
  Save,
  Settings,
  Trash2,
  Upload,
  X,
  AlertCircle,
  Layers,
} from 'lucide-react';
import {
  COVER_ASSETS,
  GRADE_LEVELS,
  OPTION_THEMES,
  POINTS_OPTIONS,
  QUESTION_TYPE_META,
  QUIZ_SUBJECTS,
  TIME_LIMIT_OPTIONS,
  createEmptyQuestion,
  getEffectivePassageSubQuestions,
  isNonGradableType,
  isOptionChoiceType,
  type CoverKey,
  type QuestionType,
  type Quiz,
  type QuizQuestion,
  type QuizSubject,
} from '../types/quiz';
import { CoverImage } from './CoverImage';
import { FileImportModal } from './FileImportModal';
import { FirestoreSetupNotice } from './FirestoreSetupNotice';
import { InteractiveQuestionEditor } from './InteractiveQuestionEditor';
import { QuestionTypePickerModal } from './QuestionTypePickerModal';
import { normalizeFirebaseError, type FirebaseServiceError } from '../services/quizService';

function getQuestionValidationError(q: QuizQuestion, index: number): string | null {
  if (!q.prompt.trim()) {
    return `Câu ${index + 1} chưa có nội dung câu hỏi.`;
  }

  switch (q.type) {
    case 'open_ended':
      return null;

    case 'fill_blank':
      return q.acceptedAnswers.some((a) => a.trim().length > 0)
        ? null
        : `Câu ${index + 1} cần ít nhất 1 đáp án điền vào chỗ trống.`;

    case 'fill_table': {
      const hasBlankWithAnswer =
        q.tableConfig?.rows.some((row) =>
          row.some((cell) => cell.isBlank && cell.value.trim().length > 0)
        ) ?? false;
      return hasBlankWithAnswer
        ? null
        : `Câu ${index + 1} cần ít nhất 1 ô trống có đáp án trong bảng.`;
    }

    case 'drag_drop': {
      const slots = q.blankSlots ?? [];
      if (!q.blankTemplate?.trim() || slots.length === 0) {
        return `Câu ${index + 1} cần đoạn văn bản chứa chỗ trống [[1]] và ít nhất 1 vị trí kéo thả.`;
      }
      if (slots.some((s) => !s.correctAnswer.trim())) {
        return `Câu ${index + 1} cần nhập đầy đủ đáp án đúng cho mọi chỗ trống.`;
      }
      return null;
    }

    case 'dropdown': {
      const slots = q.blankSlots ?? [];
      if (!q.blankTemplate?.trim() || slots.length === 0) {
        return `Câu ${index + 1} cần đoạn văn bản chứa [[1]] và ít nhất 1 danh sách thả xuống.`;
      }
      if (
        slots.some(
          (s) =>
            !s.correctAnswer.trim() ||
            s.options.filter((opt) => opt.trim().length > 0).length < 2
        )
      ) {
        return `Câu ${index + 1} cần mỗi menu thả xuống có ít nhất 2 lựa chọn và 1 đáp án đúng.`;
      }
      return null;
    }

    case 'categorize': {
      const validCats = (q.categories ?? []).filter((c) => c.name.trim().length > 0);
      const totalItems = validCats.reduce(
        (sum, c) => sum + c.items.filter((i) => i.trim().length > 0).length,
        0
      );
      if (validCats.length < 2 || totalItems < 2) {
        return `Câu ${index + 1} cần ít nhất 2 nhóm có tên và tối thiểu 2 thẻ phân loại.`;
      }
      return null;
    }

    case 'reorder': {
      const validItems = (q.reorderItems ?? []).filter((item) => item.text.trim().length > 0);
      return validItems.length >= 2
        ? null
        : `Câu ${index + 1} cần ít nhất 2 mục có nội dung để sắp xếp.`;
    }

    case 'matching': {
      const validPairs = (q.matchingPairs ?? []).filter(
        (p) => p.left.trim().length > 0 && p.right.trim().length > 0
      );
      return validPairs.length >= 2
        ? null
        : `Câu ${index + 1} cần ít nhất 2 cặp ghép đôi đầy đủ vế trái và vế phải.`;
    }

    case 'hot_text': {
      const hasCorrectSegment = (q.hotTextSegments ?? []).some(
        (s) => s.selectable && s.isCorrect && s.text.trim().length > 0
      );
      return hasCorrectSegment
        ? null
        : `Câu ${index + 1} cần ít nhất 1 cụm từ được đánh dấu là đáp án đúng.`;
    }

    case 'match_table': {
      const validCols =
        q.matchTableConfig?.columns.filter((c) => c.trim().length > 0).length ?? 0;
      const validRows =
        q.matchTableConfig?.rows.filter((r) => r.prompt.trim().length > 0).length ?? 0;
      if (validCols < 2 || validRows < 1) {
        return `Câu ${index + 1} cần ít nhất 2 cột và 1 hàng phát biểu trong bảng đối sánh.`;
      }
      return null;
    }

    case 'passage': {
      if (!q.passageText?.trim()) {
        return `Câu ${index + 1} chưa nhập nội dung đoạn văn đề bài.`;
      }
      const subs = getEffectivePassageSubQuestions(q);
      if (subs.length === 0) {
        return `Câu ${index + 1} (Đoạn văn) cần ít nhất 1 câu hỏi liên quan bên dưới.`;
      }
      for (let sIdx = 0; sIdx < subs.length; sIdx++) {
        const sub = subs[sIdx];
        if (!sub.prompt.trim()) {
          return `Bài ${index + 1} — Câu ${sIdx + 1} chưa nhập nội dung câu hỏi.`;
        }
        if (sub.type === 'fill_blank') {
          if (!sub.acceptedAnswers.some((a) => a.trim().length > 0)) {
            return `Bài ${index + 1} — Câu ${sIdx + 1} cần ít nhất 1 đáp án điền chỗ trống.`;
          }
        } else {
          const filledSub = sub.options.filter((o) => o.text.trim().length > 0);
          if (filledSub.length < 2) {
            return `Bài ${index + 1} — Câu ${sIdx + 1} cần ít nhất 2 phương án có nội dung.`;
          }
          if (!sub.options.some((o) => o.isCorrect && o.text.trim().length > 0)) {
            return `Bài ${index + 1} — Câu ${sIdx + 1} cần đánh dấu ít nhất 1 đáp án đúng.`;
          }
        }
      }
      return null;
    }

    case 'interactive_video': {
      if (!q.videoUrl?.trim()) {
        return `Câu ${index + 1} chưa nhập đường dẫn video tương tác.`;
      }
      break;
    }

    default:
      break;
  }

  // Standard option choice validation (single_choice, multi_select, true_false, passage, interactive_video, poll)
  const filled = q.options.filter((o) => o.text.trim().length > 0);
  if (filled.length < 2) {
    return `Câu ${index + 1} cần ít nhất 2 phương án có nội dung.`;
  }
  if (q.type !== 'poll' && !q.options.some((o) => o.isCorrect && o.text.trim().length > 0)) {
    return `Câu ${index + 1} cần đánh dấu ít nhất 1 đáp án đúng.`;
  }
  return null;
}

interface QuizEditorProps {
  initialQuiz: Quiz;
  onSave: (quiz: Quiz) => Promise<Quiz>;
  onPlayPreview: (quiz: Quiz) => void;
  onBack: () => void;
}

export function QuizEditor({
  initialQuiz,
  onSave,
  onPlayPreview,
  onBack,
}: QuizEditorProps) {
  const [quiz, setQuiz] = useState<Quiz>(() => ({
    ...initialQuiz,
    questions:
      initialQuiz.questions.length > 0
        ? initialQuiz.questions
        : [createEmptyQuestion('single_choice')],
  }));
  const [activeIndex, setActiveIndex] = useState(0);
  const [typePickerMode, setTypePickerMode] = useState<'add' | 'switch' | null>(null);
  const [settingsModalMode, setSettingsModalMode] = useState<'settings' | 'confirm-save' | null>(
    null
  );
  const [showFileImportModal, setShowFileImportModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [saveFirebaseError, setSaveFirebaseError] = useState<FirebaseServiceError | null>(null);
  const [saveNotice, setSaveNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [showImageInput, setShowImageInput] = useState(false);
  const [isImageDragging, setIsImageDragging] = useState(false);
  const [imageNotice, setImageNotice] = useState<{ type: 'success' | 'info'; text: string } | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);
  const imageNoticeTimerRef = useRef<number | null>(null);

  const activeQuestion = quiz.questions[activeIndex] ?? quiz.questions[0];

  const updateQuestion = (updater: (q: QuizQuestion) => QuizQuestion) => {
    setQuiz((prev) => ({
      ...prev,
      questions: prev.questions.map((q, idx) => (idx === activeIndex ? updater(q) : q)),
    }));
  };

  const handleAddQuestion = (type: QuestionType) => {
    const fresh = createEmptyQuestion(type);
    setQuiz((prev) => ({
      ...prev,
      questions: [...prev.questions, fresh],
    }));
    setActiveIndex(quiz.questions.length);
    setTypePickerMode(null);
    setShowImageInput(false);
  };

  const handleDuplicateQuestion = (idx: number) => {
    const src = quiz.questions[idx];
    const newId = `q_${Math.random().toString(36).slice(2, 9)}${Date.now().toString(36).slice(-4)}`;
    const copy: QuizQuestion = {
      ...src,
      id: newId,
      options: src.options.map((opt, oIdx) => ({
        ...opt,
        id: `${newId}_opt_${oIdx + 1}`,
      })),
      acceptedAnswers: [...src.acceptedAnswers],
      passageQuestions: src.passageQuestions?.map((sub, pIdx) => {
        const subId = `${newId}_pq${pIdx + 1}`;
        return {
          ...sub,
          id: subId,
          options: sub.options.map((opt, oIdx) => ({
            ...opt,
            id: `${subId}_opt_${oIdx + 1}`,
          })),
          acceptedAnswers: [...sub.acceptedAnswers],
        };
      }),
      tableConfig: src.tableConfig
        ? {
            headers: [...src.tableConfig.headers],
            rows: src.tableConfig.rows.map((row) => row.map((cell) => ({ ...cell }))),
          }
        : undefined,
      blankSlots: src.blankSlots?.map((slot, sIdx) => ({
        ...slot,
        id: `${newId}_s${sIdx + 1}`,
        options: [...slot.options],
      })),
      extraBankItems: src.extraBankItems ? [...src.extraBankItems] : undefined,
      categories: src.categories?.map((cat, cIdx) => ({
        ...cat,
        id: `${newId}_c${cIdx + 1}`,
        items: [...cat.items],
      })),
      reorderItems: src.reorderItems?.map((item, rIdx) => ({
        ...item,
        id: `${newId}_r${rIdx + 1}`,
      })),
      matchingPairs: src.matchingPairs?.map((pair, mIdx) => ({
        ...pair,
        id: `${newId}_m${mIdx + 1}`,
      })),
      hotTextSegments: src.hotTextSegments?.map((seg, hIdx) => ({
        ...seg,
        id: `${newId}_h${hIdx + 1}`,
      })),
      matchTableConfig: src.matchTableConfig
        ? {
            columns: [...src.matchTableConfig.columns],
            rows: src.matchTableConfig.rows.map((row, mtIdx) => ({
              ...row,
              id: `${newId}_mt${mtIdx + 1}`,
            })),
          }
        : undefined,
    };
    const next = [...quiz.questions];
    next.splice(idx + 1, 0, copy);
    setQuiz((prev) => ({ ...prev, questions: next }));
    setActiveIndex(idx + 1);
  };

  const handleDeleteQuestion = (idx: number) => {
    if (quiz.questions.length <= 1) return;
    const next = quiz.questions.filter((_, i) => i !== idx);
    setQuiz((prev) => ({ ...prev, questions: next }));
    setActiveIndex(Math.max(0, Math.min(activeIndex, next.length - 1)));
  };

  const handleMoveQuestion = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= quiz.questions.length) return;
    const next = [...quiz.questions];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    setQuiz((prev) => ({ ...prev, questions: next }));
    setActiveIndex(target);
  };

  const handleChangeQuestionType = (nextType: QuestionType) => {
    updateQuestion((q) => {
      if (q.type === nextType) return q;
      const template = createEmptyQuestion(nextType);
      const canReuseOptions =
        isOptionChoiceType(nextType) &&
        isOptionChoiceType(q.type) &&
        nextType !== 'true_false' &&
        q.type !== 'true_false' &&
        q.options.length >= 2;

      if (canReuseOptions) {
        const mappedOptions = q.options.map((opt, idx) => ({
          ...opt,
          isCorrect:
            nextType === 'poll'
              ? false
              : nextType === 'multi_select'
                ? opt.isCorrect
                : idx === Math.max(0, q.options.findIndex((o) => o.isCorrect)),
        }));
        return {
          ...template,
          ...q,
          type: nextType,
          options: mappedOptions,
          passageText:
            nextType === 'passage' ? q.passageText ?? template.passageText : q.passageText,
          videoUrl:
            nextType === 'interactive_video' ? q.videoUrl ?? template.videoUrl : q.videoUrl,
          videoTimestampSec:
            nextType === 'interactive_video'
              ? q.videoTimestampSec ?? template.videoTimestampSec
              : q.videoTimestampSec,
          points: isNonGradableType(nextType) ? 0 : q.points || template.points,
        };
      }

      return {
        ...template,
        id: q.id,
        prompt: q.prompt.trim() ? q.prompt : template.prompt,
        imageUrl: q.imageUrl,
        explanation: q.explanation,
        timeLimit: q.timeLimit,
        points: isNonGradableType(nextType) ? 0 : q.points || template.points,
      };
    });
    setTypePickerMode(null);
  };

  const handleToggleCorrect = (optionId: string) => {
    updateQuestion((q) => {
      if (q.type === 'poll') return q;
      if (q.type === 'multi_select') {
        return {
          ...q,
          options: q.options.map((opt) =>
            opt.id === optionId ? { ...opt, isCorrect: !opt.isCorrect } : opt
          ),
        };
      }
      return {
        ...q,
        options: q.options.map((opt) => ({
          ...opt,
          isCorrect: opt.id === optionId,
        })),
      };
    });
  };

  const handleOptionTextChange = (optionId: string, text: string) => {
    updateQuestion((q) => ({
      ...q,
      options: q.options.map((opt) => (opt.id === optionId ? { ...opt, text } : opt)),
    }));
  };

  const handleAddOption = () => {
    updateQuestion((q) => {
      if (q.options.length >= 6) return q;
      return {
        ...q,
        options: [
          ...q.options,
          {
            id: `${q.id}_opt_${Date.now().toString(36)}`,
            text: '',
            isCorrect: false,
          },
        ],
      };
    });
  };

  const handleRemoveOption = (optionId: string) => {
    updateQuestion((q) => {
      if (q.options.length <= 2) return q;
      const filtered = q.options.filter((opt) => opt.id !== optionId);
      if (
        isOptionChoiceType(q.type) &&
        q.type !== 'poll' &&
        !filtered.some((opt) => opt.isCorrect)
      ) {
        filtered[0] = { ...filtered[0], isCorrect: true };
      }
      return { ...q, options: filtered };
    });
  };

  const showTemporaryImageNotice = (type: 'success' | 'info', text: string) => {
    setImageNotice({ type, text });
    if (imageNoticeTimerRef.current) {
      window.clearTimeout(imageNoticeTimerRef.current);
    }
    imageNoticeTimerRef.current = window.setTimeout(() => {
      setImageNotice(null);
    }, 3200);
  };

  useEffect(() => {
    return () => {
      if (imageNoticeTimerRef.current) {
        window.clearTimeout(imageNoticeTimerRef.current);
      }
    };
  }, []);

  const applyImageBlobToQuestion = (blob: Blob, targetQuestionId: string, noticeText: string) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 900;
        const scale = Math.min(1, maxWidth / Math.max(1, img.width));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const compressed = canvas.toDataURL('image/jpeg', 0.8);
        setQuiz((prev) => ({
          ...prev,
          questions: prev.questions.map((q) =>
            q.id === targetQuestionId ? { ...q, imageUrl: compressed } : q
          ),
        }));
        setShowImageInput(false);
        showTemporaryImageNotice('success', noticeText);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(blob);
  };

  const handleImageUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeQuestion) return;
    applyImageBlobToQuestion(file, activeQuestion.id, 'Đã tải ảnh minh họa.');
    e.target.value = '';
  };

  const handleImageDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsImageDragging(false);
    if (!activeQuestion) return;
    const droppedFile = Array.from(e.dataTransfer.files).find((f) =>
      f.type.startsWith('image/')
    );
    if (droppedFile) {
      applyImageBlobToQuestion(droppedFile, activeQuestion.id, 'Đã thêm ảnh từ thao tác kéo thả.');
    }
  };

  const handlePasteFromClipboardButton = async () => {
    if (!activeQuestion) return;
    if (!navigator.clipboard || typeof navigator.clipboard.read !== 'function') {
      showTemporaryImageNotice(
        'info',
        'Hãy nhấn trực tiếp Ctrl+V (hoặc Cmd+V) trên bàn phím để dán ảnh.'
      );
      return;
    }
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imageType = item.types.find((t) => t.startsWith('image/'));
        if (imageType) {
          const blob = await item.getType(imageType);
          applyImageBlobToQuestion(blob, activeQuestion.id, 'Đã dán ảnh từ bảng nhớ tạm.');
          return;
        }
      }
      showTemporaryImageNotice(
        'info',
        'Bảng nhớ tạm chưa có hình ảnh. Hãy sao chép ảnh rồi nhấn Ctrl+V.'
      );
    } catch {
      showTemporaryImageNotice(
        'info',
        'Hãy nhấn trực tiếp Ctrl+V (hoặc Cmd+V) trên bàn phím để dán ảnh.'
      );
    }
  };

  // Global Ctrl+V / Cmd+V listener for pasting images directly into the active question
  useEffect(() => {
    if (typePickerMode || settingsModalMode || showFileImportModal || !activeQuestion) return;

    const handleWindowPaste = (e: ClipboardEvent) => {
      const clipboardData = e.clipboardData;
      if (!clipboardData) return;

      let imageFile: File | null = null;
      if (clipboardData.items) {
        for (let i = 0; i < clipboardData.items.length; i++) {
          const item = clipboardData.items[i];
          if (item.kind === 'file' && item.type.startsWith('image/')) {
            imageFile = item.getAsFile();
            if (imageFile) break;
          }
        }
      }
      if (!imageFile && clipboardData.files) {
        for (let i = 0; i < clipboardData.files.length; i++) {
          const file = clipboardData.files[i];
          if (file.type.startsWith('image/')) {
            imageFile = file;
            break;
          }
        }
      }

      if (!imageFile) return;

      e.preventDefault();
      applyImageBlobToQuestion(
        imageFile,
        activeQuestion.id,
        'Đã dán ảnh minh họa bằng Ctrl+V.'
      );
    };

    window.addEventListener('paste', handleWindowPaste);
    return () => window.removeEventListener('paste', handleWindowPaste);
  }, [activeQuestion, typePickerMode, settingsModalMode, showFileImportModal]);

  const validateQuestionsOnly = (): string | null => {
    for (let i = 0; i < quiz.questions.length; i++) {
      const err = getQuestionValidationError(quiz.questions[i], i);
      if (err) {
        setActiveIndex(i);
        return err;
      }
    }
    return null;
  };

  const validateQuiz = (): string | null => {
    if (!quiz.title.trim()) return 'Vui lòng nhập tên bộ câu hỏi trước khi lưu.';
    return validateQuestionsOnly();
  };

  const handleRequestSave = () => {
    const questionErr = validateQuestionsOnly();
    if (questionErr) {
      setSaveNotice({ type: 'error', text: questionErr });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setSaveNotice(null);
    setSettingsModalMode('confirm-save');
  };

  const handleSaveToFirebase = async () => {
    const validationErr = validateQuiz();
    if (validationErr) {
      setSaveNotice({ type: 'error', text: validationErr });
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setSaving(true);
    setSaveNotice(null);
    setSaveFirebaseError(null);
    try {
      const cleanedQuiz: Quiz = {
        ...quiz,
        title: quiz.title.trim(),
        description: quiz.description.trim(),
        shuffleQuestions: Boolean(quiz.shuffleQuestions),
        shuffleOptions: quiz.shuffleOptions ?? true,
        showExplanation: quiz.showExplanation ?? true,
        questions: quiz.questions.map((q) => ({
          ...q,
          prompt: q.prompt.trim(),
          explanation: q.explanation.trim(),
          options: isOptionChoiceType(q.type)
            ? q.options
                .filter((o) => o.text.trim().length > 0)
                .map((o) => ({
                  ...o,
                  text: o.text.trim(),
                }))
            : [],
          acceptedAnswers:
            q.type === 'fill_blank'
              ? q.acceptedAnswers.map((a) => a.trim()).filter(Boolean)
              : [],
          passageQuestions:
            q.type === 'passage'
              ? getEffectivePassageSubQuestions(q).map((sub) => ({
                  ...sub,
                  prompt: sub.prompt.trim(),
                  explanation: (sub.explanation ?? '').trim(),
                  options:
                    sub.type === 'fill_blank'
                      ? []
                      : sub.options
                          .filter((o) => o.text.trim().length > 0)
                          .map((o) => ({ ...o, text: o.text.trim() })),
                  acceptedAnswers:
                    sub.type === 'fill_blank'
                      ? sub.acceptedAnswers.map((a) => a.trim()).filter(Boolean)
                      : [],
                }))
              : q.passageQuestions,
        })),
      };
      const saved = await onSave(cleanedQuiz);
      setQuiz(saved);
      const timeLabel = new Intl.DateTimeFormat('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date());
      setLastSavedAt(timeLabel);
      setSettingsModalMode(null);
      setSaveNotice({
        type: 'success',
        text: `Đã lưu bộ câu hỏi (${
          saved.visibility === 'private' ? 'Riêng tư trong Thư viện' : 'Công khai trong Khám phá'
        }) thành công lúc ${timeLabel}.`,
      });
    } catch (err) {
      const normalized = normalizeFirebaseError(err);
      setSettingsModalMode(null);
      setSaveFirebaseError(normalized);
      setSaveNotice({ type: 'error', text: normalized.message });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(quiz, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${quiz.title.trim().replace(/\s+/g, '_') || 'quickquiz'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<Quiz>;
        if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
          setSaveNotice({ type: 'error', text: 'Tệp JSON không có danh sách câu hỏi hợp lệ.' });
          return;
        }
        setQuiz((prev) => ({
          ...prev,
          title: parsed.title || prev.title,
          description: parsed.description ?? prev.description,
          subject: (parsed.subject as QuizSubject) || prev.subject,
          gradeLevel: parsed.gradeLevel || prev.gradeLevel,
          questions: parsed.questions as QuizQuestion[],
        }));
        setActiveIndex(0);
        setSettingsModalMode(null);
        setSaveNotice({ type: 'success', text: 'Đã nhập bộ câu hỏi từ tệp JSON.' });
      } catch {
        setSaveNotice({ type: 'error', text: 'Không thể đọc tệp JSON này.' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const questionIssuesCount = quiz.questions.filter(
    (q, idx) => getQuestionValidationError(q, idx) !== null
  ).length;

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col">
      {/* Studio Top Bar */}
      <div className="sticky top-0 z-30 bg-white border-b border-[#E4E7EE]">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E7EE] text-[#454D5E] hover:text-[#141824] hover:bg-[#F3F5F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Thoát
            </button>

            <div className="min-w-0 flex items-center gap-2">
              <input
                type="text"
                value={quiz.title}
                onChange={(e) => setQuiz((prev) => ({ ...prev, title: e.target.value }))}
                placeholder="Nhập tên bộ câu hỏi..."
                aria-label="Tên bộ câu hỏi"
                className="font-display font-semibold text-base sm:text-lg text-[#141824] bg-transparent border-b border-transparent hover:border-[#D7DCE5] focus:border-[#881367] focus:outline-none px-1 py-0.5 truncate w-48 sm:w-80"
              />
              <button
                type="button"
                onClick={() => setSettingsModalMode('settings')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#5A6275] hover:text-[#141824] hover:bg-[#F3F5F8] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Thiết lập</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden xl:inline text-xs text-[#5A6275] tabular-nums mr-1">
              {quiz.subject} · {quiz.questions.length} câu hỏi
              {lastSavedAt ? ` · Đã lưu ${lastSavedAt}` : ''}
            </span>

            <button
              type="button"
              onClick={() => setShowFileImportModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5 text-[#881367]" />
              Tách từ tệp
            </button>

            <button
              type="button"
              onClick={() => {
                const err = validateQuiz();
                if (err) {
                  setSaveNotice({ type: 'error', text: err });
                  return;
                }
                onPlayPreview(quiz);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              Chơi thử
            </button>

            <button
              type="button"
              disabled={saving}
              onClick={handleRequestSave}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Đang lưu...' : 'Lưu bộ câu hỏi'}
            </button>
          </div>
        </div>

        {saveNotice && (
          <div
            className={`px-6 py-2.5 text-xs font-medium flex items-center justify-between ${
              saveNotice.type === 'success'
                ? 'bg-emerald-50 text-emerald-900 border-t border-emerald-200'
                : 'bg-rose-50 text-rose-900 border-t border-rose-200'
            }`}
          >
            <div className="max-w-[1440px] mx-auto w-full flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                {saveNotice.type === 'success' ? (
                  <Check className="w-4 h-4 text-emerald-700" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-700" />
                )}
                {saveNotice.text}
              </span>
              <button
                type="button"
                onClick={() => setSaveNotice(null)}
                className="p-0.5 hover:opacity-75 cursor-pointer"
                aria-label="Đóng thông báo"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {saveFirebaseError && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-5">
          <FirestoreSetupNotice
            error={saveFirebaseError}
            onRetry={handleSaveToFirebase}
            retryLabel="Thử lưu lại"
          />
        </div>
      )}

      {/* 3-Column Studio Body */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-[260px_1fr_290px]">
        {/* Left Question Navigator */}
        <aside className="bg-white border-b lg:border-b-0 lg:border-r border-[#E4E7EE] flex flex-col">
          <div className="p-4 border-b border-[#ECEFF4] flex items-center justify-between">
            <span className="text-xs font-semibold text-[#454D5E] tabular-nums">
              Danh sách câu hỏi ({quiz.questions.length})
            </span>
            <button
              type="button"
              onClick={() => setTypePickerMode('add')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Thêm câu
            </button>
          </div>

          <div className="p-3 space-y-2 overflow-y-auto max-h-[300px] lg:max-h-[calc(100vh-140px)]">
            {quiz.questions.map((q, idx) => {
              const isSelected = idx === activeIndex;
              const isIncomplete = getQuestionValidationError(q, idx) !== null;

              return (
                <div
                  key={q.id}
                  onClick={() => {
                    setActiveIndex(idx);
                    setShowImageInput(false);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveIndex(idx);
                    }
                  }}
                  className={`rounded-lg p-3 border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#881367] bg-[#FDF5FA]'
                      : 'border-[#E4E7EE] bg-white hover:border-[#C7CDD9]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-semibold text-[#141824] tabular-nums">
                      Câu {idx + 1}
                    </span>
                    <span className="text-[11px] text-[#5A6275] truncate">
                      {QUESTION_TYPE_META[q.type].shortLabel}
                    </span>
                  </div>

                  <p className="text-xs text-[#454D5E] line-clamp-2 min-h-[2rem]">
                    {q.prompt.trim() || 'Chưa nhập nội dung câu hỏi...'}
                  </p>

                  <div className="mt-2 pt-2 border-t border-[#ECEFF4] flex items-center justify-between text-[11px] text-[#5A6275] tabular-nums">
                    <span>
                      {q.timeLimit}s {isIncomplete ? '· Chưa hoàn tất' : ''}
                    </span>

                    <div
                      className="flex items-center gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleMoveQuestion(idx, -1)}
                        disabled={idx === 0}
                        title="Di chuyển lên"
                        className="p-1 rounded hover:bg-[#ECEFF4] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveQuestion(idx, 1)}
                        disabled={idx === quiz.questions.length - 1}
                        title="Di chuyển xuống"
                        className="p-1 rounded hover:bg-[#ECEFF4] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDuplicateQuestion(idx)}
                        title="Nhân bản câu hỏi"
                        className="p-1 rounded hover:bg-[#ECEFF4] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(idx)}
                        disabled={quiz.questions.length <= 1}
                        title="Xóa câu hỏi"
                        className="p-1 rounded hover:bg-rose-100 hover:text-rose-700 disabled:opacity-30 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center Wayground Editing Stage */}
        <main className="p-5 sm:p-8 flex flex-col gap-6">
          {/* Prompt Box */}
          <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="text-xs text-[#5A6275] tabular-nums">
                <span className="font-semibold text-[#141824]">Câu hỏi {activeIndex + 1}</span>
                <span className="mx-2" aria-hidden="true">
                  ·
                </span>
                <span>{QUESTION_TYPE_META[activeQuestion.type].label}</span>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
                <span className="hidden sm:inline text-[11px] text-[#7A8294] mr-1">
                  Hỗ trợ Ctrl+V dán ảnh
                </span>
                <button
                  type="button"
                  onClick={() => setShowImageInput((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[#E4E7EE] text-[#454D5E] hover:bg-[#F3F5F8] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {activeQuestion.imageUrl ? 'Đổi ảnh' : 'Thêm ảnh minh họa'}
                </button>
              </div>
            </div>

            {imageNotice && (
              <div
                className={`mb-3 px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-between gap-2 ${
                  imageNotice.type === 'success'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    : 'bg-[#F7F8FA] border border-[#E4E7EE] text-[#454D5E]'
                }`}
              >
                <span>{imageNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setImageNotice(null)}
                  className="p-0.5 text-current opacity-60 hover:opacity-100 cursor-pointer"
                  aria-label="Đóng thông báo ảnh"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {showImageInput && (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsImageDragging(true);
                }}
                onDragLeave={() => setIsImageDragging(false)}
                onDrop={handleImageDrop}
                className={`mb-4 p-3.5 rounded-lg border-2 border-dashed transition-colors space-y-2.5 ${
                  isImageDragging
                    ? 'bg-[#FDF5FA] border-[#881367]'
                    : 'bg-[#F7F8FA] border-[#D7DCE5]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#454D5E]">
                  <span>
                    Nhấn <kbd className="px-1.5 py-0.5 rounded bg-white border border-[#D7DCE5] font-mono text-[11px] font-semibold text-[#141824]">Ctrl+V</kbd> để dán ảnh trực tiếp, kéo thả ảnh vào đây hoặc chọn từ máy
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handlePasteFromClipboardButton}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#881367]/30 bg-[#FDF5FA] text-[#881367] hover:bg-[#F9E6F3] whitespace-nowrap cursor-pointer"
                    >
                      <Clipboard className="w-3.5 h-3.5" />
                      Dán ảnh
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#ECEFF4] whitespace-nowrap cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Tải ảnh
                    </button>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && imageUrlInput.trim()) {
                        e.preventDefault();
                        updateQuestion((q) => ({ ...q, imageUrl: imageUrlInput.trim() }));
                        setImageUrlInput('');
                        setShowImageInput(false);
                        showTemporaryImageNotice('success', 'Đã chèn ảnh từ đường dẫn.');
                      }
                    }}
                    placeholder="Hoặc dán đường dẫn ảnh (https://...) rồi nhấn Enter"
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-[#D7DCE5] bg-white focus:outline-none focus:border-[#881367]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!imageUrlInput.trim()) return;
                      updateQuestion((q) => ({ ...q, imageUrl: imageUrlInput.trim() }));
                      setImageUrlInput('');
                      setShowImageInput(false);
                      showTemporaryImageNotice('success', 'Đã chèn ảnh từ đường dẫn.');
                    }}
                    className="px-3 py-2 text-xs font-semibold rounded-lg bg-[#141824] text-white hover:bg-[#23293A] whitespace-nowrap cursor-pointer"
                  >
                    Chèn URL
                  </button>
                </div>
              </div>
            )}

            {activeQuestion.imageUrl && (
              <div className="mb-4 relative rounded-lg overflow-hidden border border-[#E4E7EE] bg-[#F7F8FA] max-h-60 flex items-center justify-center">
                <img
                  src={activeQuestion.imageUrl}
                  alt="Ảnh minh họa câu hỏi"
                  referrerPolicy="no-referrer"
                  className="max-h-60 object-contain"
                />
                <button
                  type="button"
                  onClick={() => updateQuestion((q) => ({ ...q, imageUrl: undefined }))}
                  className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-[#141824]/80 text-white hover:bg-[#141824] cursor-pointer"
                  aria-label="Xóa ảnh"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <textarea
              value={activeQuestion.prompt}
              onChange={(e) => updateQuestion((q) => ({ ...q, prompt: e.target.value }))}
              rows={activeQuestion.type === 'passage' ? 2 : 3}
              placeholder={
                activeQuestion.type === 'passage'
                  ? 'Nhập tiêu đề / yêu cầu chung cho bài đọc (ví dụ: Đọc đoạn văn sau và trả lời các câu hỏi bên dưới)...'
                  : 'Nhập nội dung câu hỏi của bạn tại đây...'
              }
              className="w-full text-lg font-medium text-[#141824] placeholder:text-[#98A0B2] bg-[#F7F8FA] rounded-lg border border-[#E4E7EE] focus:bg-white focus:border-[#881367] focus:outline-none p-4 resize-y leading-relaxed"
            />
          </section>

          {/* Interactive & Media Panel (all interactive types + passage + interactive_video) */}
          <InteractiveQuestionEditor question={activeQuestion} onChange={updateQuestion} />

          {/* Standard Answer Options / Fill Blank Stage */}
          {(activeQuestion.type === 'fill_blank' || isOptionChoiceType(activeQuestion.type)) && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#141824]">
                {activeQuestion.type === 'fill_blank'
                  ? 'Các đáp án được chấp nhận'
                  : activeQuestion.type === 'poll'
                    ? 'Các lựa chọn khảo sát (không chấm đúng sai)'
                    : activeQuestion.type === 'multi_select'
                      ? 'Các phương án (nhấn biểu tượng dấu tích để chọn nhiều đáp án đúng)'
                      : 'Các phương án (nhấn biểu tượng dấu tích để chọn 1 đáp án đúng)'}
              </h2>

              {activeQuestion.type !== 'fill_blank' &&
                activeQuestion.type !== 'true_false' &&
                activeQuestion.options.length < 6 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#881367] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Thêm phương án
                  </button>
                )}
            </div>

            {activeQuestion.type === 'fill_blank' ? (
              <div className="bg-white rounded-xl border border-[#E4E7EE] p-5 space-y-3">
                <p className="text-xs text-[#5A6275]">
                  Hệ thống tự động bỏ qua chữ hoa/thường và chuẩn hóa dấu phẩy/chấm thập phân (ví
                  dụ 2,5 tương đương 2.5).
                </p>
                {activeQuestion.acceptedAnswers.map((ans, idx) => (
                  <div key={idx} className="flex items-center gap-2.5">
                    <span className="w-7 h-7 rounded-md bg-[#141824] text-white text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={ans}
                      onChange={(e) =>
                        updateQuestion((q) => ({
                          ...q,
                          acceptedAnswers: q.acceptedAnswers.map((v, i) =>
                            i === idx ? e.target.value : v
                          ),
                        }))
                      }
                      placeholder={
                        idx === 0 ? 'Đáp án chính xác...' : 'Biến thể chấp nhận khác (tùy chọn)...'
                      }
                      className="flex-1 px-3.5 py-2.5 text-sm rounded-lg border border-[#D7DCE5] focus:border-[#881367] focus:outline-none"
                    />
                    {activeQuestion.acceptedAnswers.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          updateQuestion((q) => ({
                            ...q,
                            acceptedAnswers: q.acceptedAnswers.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-2 rounded-lg text-[#5A6275] hover:text-[#BE123C] hover:bg-rose-50 cursor-pointer"
                        aria-label="Xóa đáp án"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    updateQuestion((q) => ({
                      ...q,
                      acceptedAnswers: [...q.acceptedAnswers, ''],
                    }))
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#141824] hover:bg-[#F3F5F8] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Thêm biến thể đáp án
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {activeQuestion.options.map((opt, idx) => {
                  const theme = OPTION_THEMES[idx % OPTION_THEMES.length];
                  const isCorrect = opt.isCorrect && activeQuestion.type !== 'poll';
                  return (
                    <div
                      key={opt.id}
                      className={`rounded-xl border p-4 transition-colors ${
                        isCorrect
                          ? 'bg-emerald-50/70 border-emerald-500 ring-1 ring-emerald-500/20'
                          : 'bg-white border-[#E4E7EE]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-7 h-7 rounded-md ${theme.bg} text-white text-xs font-mono font-semibold flex items-center justify-center shrink-0`}
                          >
                            {theme.key}
                          </span>
                          {activeQuestion.type !== 'poll' && (
                            <button
                              type="button"
                              onClick={() => handleToggleCorrect(opt.id)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                                isCorrect
                                  ? 'bg-emerald-700 text-white'
                                  : 'bg-[#F3F5F8] text-[#454D5E] hover:bg-[#E4E7EE]'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" />
                              {isCorrect ? 'Đáp án đúng' : 'Đánh dấu đúng'}
                            </button>
                          )}
                        </div>

                        {activeQuestion.type !== 'true_false' &&
                          activeQuestion.options.length > 2 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveOption(opt.id)}
                              className="p-1.5 rounded-md text-[#727B8E] hover:text-[#BE123C] hover:bg-rose-50 cursor-pointer"
                              aria-label="Xóa phương án"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                      </div>

                      <textarea
                        value={opt.text}
                        readOnly={activeQuestion.type === 'true_false'}
                        onChange={(e) => handleOptionTextChange(opt.id, e.target.value)}
                        rows={2}
                        placeholder={`Nhập phương án ${theme.key}...`}
                        className="w-full text-sm text-[#141824] placeholder:text-[#98A0B2] bg-[#F7F8FA] rounded-lg border border-[#E4E7EE] focus:bg-white focus:border-[#881367] focus:outline-none p-3 resize-none"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </section>
          )}

          {/* Explanation */}
          <section className="bg-white rounded-xl border border-[#E4E7EE] p-5">
            <label
              htmlFor="question-explanation"
              className="block text-xs font-semibold text-[#454D5E] mb-2"
            >
              Giải thích đáp án (hiển thị sau khi người chơi trả lời — tùy chọn)
            </label>
            <textarea
              id="question-explanation"
              value={activeQuestion.explanation}
              onChange={(e) => updateQuestion((q) => ({ ...q, explanation: e.target.value }))}
              rows={2}
              placeholder="Thêm gợi ý, công thức hoặc lý do vì sao đáp án này chính xác..."
              className="w-full text-sm text-[#141824] placeholder:text-[#98A0B2] bg-[#F7F8FA] rounded-lg border border-[#E4E7EE] focus:bg-white focus:border-[#881367] focus:outline-none p-3 resize-y"
            />
          </section>
        </main>

        {/* Right Inspector Panel */}
        <aside className="bg-white border-t lg:border-t-0 lg:border-l border-[#E4E7EE] p-5 space-y-6">
          <div>
            <h3 className="text-xs font-semibold text-[#454D5E] mb-2.5">Loại câu hỏi</h3>
            <div className="rounded-xl border border-[#E4E7EE] bg-[#F7F8FA] p-3.5 space-y-2.5">
              <div>
                <div className="text-[11px] font-medium text-[#5A6275]">
                  {QUESTION_TYPE_META[activeQuestion.type].group === 'interactive'
                    ? 'Tương tác & cấp độ cao hơn'
                    : 'Căn bản'}
                </div>
                <div className="text-sm font-bold text-[#141824] mt-0.5">
                  {QUESTION_TYPE_META[activeQuestion.type].label}
                </div>
                <p className="text-xs text-[#5A6275] leading-relaxed mt-1">
                  {QUESTION_TYPE_META[activeQuestion.type].description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTypePickerMode('switch')}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-white border border-[#D7DCE5] text-[#141824] hover:border-[#881367] hover:text-[#881367] transition-colors cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5" />
                Đổi loại câu hỏi (15 dạng)
              </button>
            </div>
          </div>

          <div className="pt-5 border-t border-[#ECEFF4]">
            <h3 className="text-xs font-semibold text-[#454D5E] mb-2.5">
              Thời gian trả lời (giây)
            </h3>
            <div className="grid grid-cols-4 gap-1.5">
              {TIME_LIMIT_OPTIONS.map((sec) => {
                const active = activeQuestion.timeLimit === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => updateQuestion((q) => ({ ...q, timeLimit: sec }))}
                    className={`py-2 text-xs font-mono font-medium rounded-lg transition-colors tabular-nums cursor-pointer ${
                      active
                        ? 'bg-[#141824] text-white'
                        : 'bg-[#F7F8FA] text-[#454D5E] hover:bg-[#ECEFF4]'
                    }`}
                  >
                    {sec}s
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-[#5A6275] mt-2 leading-relaxed">
              Mốc quy đổi điểm theo tốc độ — trả lời càng nhanh điểm càng cao; quá giờ vẫn trả lời được với điểm thấp hơn.
            </p>
          </div>

          <div className="pt-5 border-t border-[#ECEFF4]">
            <h3 className="text-xs font-semibold text-[#454D5E] mb-2.5">Điểm chuẩn</h3>
            {isNonGradableType(activeQuestion.type) ? (
              <p className="text-xs text-[#5A6275]">
                {activeQuestion.type === 'open_ended'
                  ? 'Câu hỏi mở tự luận không chấm đúng/sai tự động (0 điểm chuẩn).'
                  : 'Câu khảo sát không cộng điểm đúng sai (0 điểm).'}
              </p>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {POINTS_OPTIONS.map((pts) => {
                  const active = activeQuestion.points === pts;
                  return (
                    <button
                      key={pts}
                      type="button"
                      onClick={() => updateQuestion((q) => ({ ...q, points: pts }))}
                      className={`py-2 text-xs font-mono font-medium rounded-lg transition-colors tabular-nums cursor-pointer ${
                        active
                          ? 'bg-[#141824] text-white'
                          : 'bg-[#F7F8FA] text-[#454D5E] hover:bg-[#ECEFF4]'
                      }`}
                    >
                      {pts} điểm
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="pt-5 border-t border-[#ECEFF4] space-y-2">
            <h3 className="text-xs font-semibold text-[#454D5E]">Kiểm tra chất lượng bộ đề</h3>
            <p className="text-xs text-[#5A6275] leading-relaxed tabular-nums">
              {questionIssuesCount === 0
                ? `Tất cả ${quiz.questions.length} câu hỏi đã đầy đủ nội dung và sẵn sàng xuất bản.`
                : `Còn ${questionIssuesCount}/${quiz.questions.length} câu hỏi chưa đủ nội dung hoặc đáp án đúng.`}
            </p>
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E7EE] text-[#454D5E] hover:bg-[#F3F5F8] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Xuất JSON
              </button>
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E7EE] text-[#454D5E] hover:bg-[#F3F5F8] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Nhập JSON
              </button>
              <input
                ref={jsonInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportJson}
                className="hidden"
              />
            </div>
          </div>
        </aside>
      </div>

      {/* Quiz Settings / Final Save Review Modal */}
      {settingsModalMode && (
        <div
          className="fixed inset-0 z-50 bg-[#141824]/50 flex items-center justify-center p-4"
          onClick={() => {
            if (!saving) setSettingsModalMode(null);
          }}
        >
          <div
            className="bg-white rounded-xl border border-[#E4E7EE] max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#ECEFF4]">
              <div>
                <h2 className="text-lg font-bold text-[#141824]">
                  {settingsModalMode === 'confirm-save'
                    ? 'Kiểm tra thiết lập trước khi lưu'
                    : 'Thiết lập bộ câu hỏi'}
                </h2>
                {settingsModalMode === 'confirm-save' && (
                  <p className="text-xs text-[#5A6275] mt-1">
                    Chỉnh sửa lần cuối tên bộ đề, môn học, chế độ hiển thị và ảnh bìa rồi bấm xác nhận để lưu.
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setSettingsModalMode(null)}
                className="p-1.5 rounded-lg text-[#5A6275] hover:bg-[#F3F5F8] disabled:opacity-50 cursor-pointer"
                aria-label="Đóng thiết lập"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {settingsModalMode === 'confirm-save' && saveNotice?.type === 'error' && (
              <div className="px-3.5 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{saveNotice.text}</span>
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#454D5E] mb-1.5">
                  Tên bộ câu hỏi
                </label>
                <input
                  type="text"
                  value={quiz.title}
                  onChange={(e) => setQuiz((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D7DCE5] focus:border-[#881367] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#454D5E] mb-1.5">
                  Mô tả ngắn
                </label>
                <textarea
                  rows={2}
                  value={quiz.description}
                  onChange={(e) => setQuiz((prev) => ({ ...prev, description: e.target.value }))}
                  placeholder="Mô tả mục tiêu ôn tập hoặc phạm vi kiến thức..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#D7DCE5] focus:border-[#881367] focus:outline-none resize-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#454D5E] mb-1.5">
                    Môn học
                  </label>
                  <select
                    value={quiz.subject}
                    onChange={(e) =>
                      setQuiz((prev) => ({ ...prev, subject: e.target.value as QuizSubject }))
                    }
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none"
                  >
                    {QUIZ_SUBJECTS.map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#454D5E] mb-1.5">
                    Cấp học / Đối tượng
                  </label>
                  <select
                    value={quiz.gradeLevel}
                    onChange={(e) => setQuiz((prev) => ({ ...prev, gradeLevel: e.target.value }))}
                    className="w-full px-3 py-2.5 text-sm rounded-lg border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none"
                  >
                    {GRADE_LEVELS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#454D5E] mb-1.5">
                  Chế độ hiển thị
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'public', label: 'Công khai trong Khám phá' },
                      { id: 'private', label: 'Riêng tư trong Thư viện' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setQuiz((prev) => ({ ...prev, visibility: opt.id }))}
                      className={`px-3 py-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        quiz.visibility === opt.id
                          ? 'border-[#881367] bg-[#FDF5FA] text-[#881367]'
                          : 'border-[#E4E7EE] text-[#454D5E] hover:bg-[#F7F8FA]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-[#5A6275] mt-1.5 leading-relaxed">
                  {quiz.visibility === 'public'
                    ? 'Hiển thị tại mục Khám phá để mọi người có thể vào chơi ngay.'
                    : 'Chỉ lưu trong Thư viện của bạn, không hiện ở Khám phá và có nút Mở phòng thi bằng mã 6 chữ số.'}
                </p>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#ECEFF4]">
                <label className="block text-xs font-semibold text-[#454D5E]">
                  Tùy chọn làm bài
                </label>

                <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[#141824]">Trộn thứ tự câu hỏi</div>
                    <div className="text-xs text-[#5A6275]">
                      Mỗi lượt chơi nhận thứ tự câu hỏi khác nhau.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(quiz.shuffleQuestions)}
                    onChange={(e) =>
                      setQuiz((prev) => ({ ...prev, shuffleQuestions: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#881367] cursor-pointer"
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
                    checked={quiz.shuffleOptions ?? true}
                    onChange={(e) =>
                      setQuiz((prev) => ({ ...prev, shuffleOptions: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#881367] cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                  <div>
                    <div className="text-sm font-medium text-[#141824]">
                      Hiển thị giải thích sau mỗi câu
                    </div>
                    <div className="text-xs text-[#5A6275]">
                      Giúp người chơi hiểu ngay đáp án khi hoàn thành từng câu.
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={quiz.showExplanation ?? true}
                    onChange={(e) =>
                      setQuiz((prev) => ({ ...prev, showExplanation: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#881367] cursor-pointer"
                  />
                </label>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#454D5E] mb-2">
                  Ảnh bìa chủ đề
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(Object.keys(COVER_ASSETS) as CoverKey[]).map((key) => {
                    const selected = quiz.coverKey === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() =>
                          setQuiz((prev) => ({ ...prev, coverKey: key, customCoverUrl: '' }))
                        }
                        className={`rounded-lg overflow-hidden border-2 transition-all cursor-pointer text-left ${
                          selected ? 'border-[#881367]' : 'border-transparent hover:border-[#C7CDD9]'
                        }`}
                      >
                        <div className="aspect-[4/3] w-full overflow-hidden">
                          <CoverImage coverKey={key} alt={COVER_ASSETS[key].label} />
                        </div>
                        <div className="px-2 py-1.5 text-[11px] font-medium text-[#141824] truncate bg-[#F7F8FA]">
                          {COVER_ASSETS[key].label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#ECEFF4] flex items-center justify-end gap-2.5">
              {settingsModalMode === 'confirm-save' ? (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setSettingsModalMode(null)}
                    className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#454D5E] hover:bg-[#F3F5F8] disabled:opacity-50 cursor-pointer"
                  >
                    Quay lại chỉnh sửa
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={async () => {
                      await handleSaveToFirebase();
                    }}
                    className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] disabled:opacity-60 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {saving ? 'Đang lưu...' : 'Xác nhận & Lưu bộ câu hỏi'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setSettingsModalMode(null)}
                  className="px-5 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer"
                >
                  Áp dụng thiết lập
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {showFileImportModal && (
        <FileImportModal
          mode="append"
          onConfirmImport={({ questions, suggestedTitle, suggestedSubject, replaceExisting }) => {
            setQuiz((prev) => {
              const onlyEmptyPlaceholder =
                prev.questions.length === 1 && !prev.questions[0].prompt.trim();
              const nextQuestions =
                replaceExisting || onlyEmptyPlaceholder
                  ? questions
                  : [...prev.questions, ...questions];
              const isDefaultTitle =
                !prev.title.trim() || prev.title === 'Bộ câu hỏi chưa đặt tên';
              return {
                ...prev,
                title: isDefaultTitle && suggestedTitle ? suggestedTitle : prev.title,
                subject:
                  isDefaultTitle && suggestedSubject ? suggestedSubject : prev.subject,
                questions: nextQuestions,
              };
            });
            setActiveIndex(0);
            setShowFileImportModal(false);
            setSaveNotice({
              type: 'success',
              text: `Đã nhập ${questions.length} câu hỏi từ tệp. Bấm "Lưu bộ câu hỏi" để lưu lại.`,
            });
          }}
          onClose={() => setShowFileImportModal(false)}
        />
      )}

      {typePickerMode && (
        <QuestionTypePickerModal
          mode={typePickerMode}
          currentType={activeQuestion.type}
          onSelect={(selectedType) => {
            if (typePickerMode === 'add') {
              handleAddQuestion(selectedType);
            } else {
              handleChangeQuestionType(selectedType);
            }
          }}
          onClose={() => setTypePickerMode(null)}
        />
      )}
    </div>
  );
}
