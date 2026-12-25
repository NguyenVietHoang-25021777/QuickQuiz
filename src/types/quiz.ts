export type QuestionType =
  // Căn bản (8)
  | 'single_choice'
  | 'multi_select'
  | 'true_false'
  | 'fill_blank'
  | 'open_ended'
  | 'fill_table'
  | 'passage'
  | 'interactive_video'
  // Tương tác & cấp độ cao hơn (7)
  | 'drag_drop'
  | 'dropdown'
  | 'categorize'
  | 'reorder'
  | 'matching'
  | 'hot_text'
  | 'match_table'
  // Legacy support
  | 'poll';

export interface QuestionOption {
  id: string;
  text: string;
  isCorrect: boolean;
}

export interface TableCellConfig {
  value: string;
  isBlank: boolean;
}

export interface FillTableConfig {
  headers: string[];
  rows: TableCellConfig[][];
}

export interface BlankSlotConfig {
  id: string;
  correctAnswer: string;
  options: string[]; // used by dropdown; drag_drop uses correctAnswers + extraBankItems
}

export interface CategoryGroupConfig {
  id: string;
  name: string;
  items: string[];
}

export interface ReorderItemConfig {
  id: string;
  text: string;
}

export interface MatchingPairConfig {
  id: string;
  left: string;
  right: string;
}

export interface HotTextSegmentConfig {
  id: string;
  text: string;
  selectable: boolean;
  isCorrect: boolean;
}

export interface MatchTableRowConfig {
  id: string;
  prompt: string;
  correctColIndex: number;
}

export interface MatchTableConfig {
  columns: string[];
  rows: MatchTableRowConfig[];
}

export type PassageSubQuestionType = 'single_choice' | 'multi_select' | 'true_false' | 'fill_blank';

export interface PassageSubQuestion {
  id: string;
  type: PassageSubQuestionType;
  prompt: string;
  options: QuestionOption[];
  acceptedAnswers: string[];
  explanation?: string;
}

export interface QuizQuestion {
  id: string;
  type: QuestionType;
  prompt: string;
  imageUrl?: string;
  options: QuestionOption[];
  acceptedAnswers: string[];
  timeLimit: number;
  points: number;
  explanation: string;
  // Extended interactive fields
  sampleAnswer?: string;
  passageText?: string;
  passageQuestions?: PassageSubQuestion[];
  videoUrl?: string;
  videoTimestampSec?: number;
  tableConfig?: FillTableConfig;
  blankTemplate?: string;
  blankSlots?: BlankSlotConfig[];
  extraBankItems?: string[];
  categories?: CategoryGroupConfig[];
  reorderItems?: ReorderItemConfig[];
  matchingPairs?: MatchingPairConfig[];
  hotTextSegments?: HotTextSegmentConfig[];
  matchTableConfig?: MatchTableConfig;
}

export interface PassageSubAnswer {
  selectedOptionIds?: string[];
  textAnswer?: string;
}

export interface InteractiveAnswerPayload {
  selectedOptionIds?: string[];
  textAnswer?: string;
  passageAnswers?: Record<string, PassageSubAnswer>; // key: subQuestion.id
  tableAnswers?: Record<string, string>; // key: `${rowIdx}_${colIdx}`
  blankAnswers?: Record<string, string>; // key: slot.id -> chosen text
  categoryAssignments?: Record<string, string>; // key: itemText -> categoryId
  orderedIds?: string[]; // reorder item ids
  matchedPairs?: Record<string, string>; // key: left pair.id -> right pair.id
  hotTextIds?: string[]; // selected segment ids
  matchTableSelections?: Record<string, number>; // key: row.id -> colIndex
}

export type QuizSubject =
  | 'Toán học'
  | 'Vật lý'
  | 'Hóa học'
  | 'Lịch sử'
  | 'Ngữ văn'
  | 'Tiếng Anh'
  | 'Tin học'
  | 'Khoa học chung';

export type CoverKey = 'science' | 'math' | 'history' | 'literature';

export interface Quiz {
  id: string;
  title: string;
  description: string;
  subject: QuizSubject;
  gradeLevel: string;
  coverKey?: CoverKey;
  customCoverUrl?: string;
  visibility: 'public' | 'private';
  shuffleQuestions?: boolean;
  shuffleOptions?: boolean;
  showExplanation?: boolean;
  creatorId: string;
  creatorName: string;
  questions: QuizQuestion[];
  playCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface ParticipantAnswer {
  questionId: string;
  questionPrompt: string;
  questionType: QuestionType;
  selectedOptionIds: string[];
  textAnswer?: string;
  responseSummary?: string;
  isCorrect: boolean;
  isPoll?: boolean;
  pointsEarned: number;
  timeSpentSec: number;
}

export interface GameSession {
  id: string;
  quizId: string;
  quizTitle: string;
  hostId: string;
  hostName: string;
  mode: 'live' | 'homework';
  status: 'waiting' | 'active' | 'ended';
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showExplanation: boolean;
  createdAt: number;
  quizSnapshot: Quiz;
}

export interface SessionParticipant {
  id: string;
  name: string;
  score: number;
  correctCount: number;
  totalAnswered: number;
  totalQuestions: number;
  streak: number;
  bestStreak: number;
  status: 'waiting' | 'playing' | 'finished';
  answers: ParticipantAnswer[];
  joinedAt: number;
  finishedAt?: number;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  quizTitle: string;
  subject: QuizSubject;
  sessionCode?: string;
  playerId: string;
  playerName: string;
  score: number;
  maxScore: number;
  correctCount: number;
  gradableQuestions: number;
  totalQuestions: number;
  accuracy: number;
  bestStreak: number;
  totalTimeSec: number;
  answers: ParticipantAnswer[];
  completedAt: number;
}

export const QUIZ_SUBJECTS: QuizSubject[] = [
  'Toán học',
  'Vật lý',
  'Hóa học',
  'Lịch sử',
  'Ngữ văn',
  'Tiếng Anh',
  'Tin học',
  'Khoa học chung',
];

export const GRADE_LEVELS = [
  'Tiểu học',
  'THCS (Lớp 6-9)',
  'THPT (Lớp 10-12)',
  'Đại học',
  'Kiến thức tổng hợp',
];

export interface QuestionTypeInfo {
  label: string;
  shortLabel: string;
  description: string;
  group: 'basic' | 'interactive';
  isNew?: boolean;
}

export const BASIC_QUESTION_TYPES: QuestionType[] = [
  'single_choice',
  'multi_select',
  'true_false',
  'fill_blank',
  'open_ended',
  'fill_table',
  'passage',
  'interactive_video',
];

export const INTERACTIVE_QUESTION_TYPES: QuestionType[] = [
  'drag_drop',
  'dropdown',
  'categorize',
  'reorder',
  'matching',
  'hot_text',
  'match_table',
];

export const QUESTION_TYPE_META: Record<QuestionType, QuestionTypeInfo> = {
  single_choice: {
    label: 'Câu hỏi trắc nghiệm',
    shortLabel: 'Trắc nghiệm',
    description: 'Chọn một đáp án đúng duy nhất trong các phương án cho sẵn.',
    group: 'basic',
  },
  multi_select: {
    label: 'Chọn nhiều lần',
    shortLabel: 'Chọn nhiều',
    description: 'Người chơi tích chọn tất cả các phương án chính xác.',
    group: 'basic',
  },
  true_false: {
    label: 'Đúng hay sai',
    shortLabel: 'Đúng / Sai',
    description: 'Đánh giá nhanh một nhận định là Đúng hay Sai.',
    group: 'basic',
  },
  fill_blank: {
    label: 'Điền vào chỗ trống',
    shortLabel: 'Điền trống',
    description: 'Nhập câu trả lời ngắn (tự động chuẩn hóa chữ hoa và dấu thập phân).',
    group: 'basic',
  },
  open_ended: {
    label: 'Câu hỏi mở',
    shortLabel: 'Câu hỏi mở',
    description: 'Người chơi viết câu trả lời tự luận tự do và đối chiếu đáp án gợi ý.',
    group: 'basic',
  },
  fill_table: {
    label: 'Điền vào bảng',
    shortLabel: 'Điền bảng',
    description: 'Hoàn thiện các ô dữ liệu còn thiếu trực tiếp trong bảng.',
    group: 'basic',
    isNew: true,
  },
  passage: {
    label: 'Đoạn văn',
    shortLabel: 'Đoạn văn',
    description: 'Một đoạn văn đề bài kèm nhiều câu hỏi đọc hiểu liên quan ngay bên dưới.',
    group: 'basic',
  },
  interactive_video: {
    label: 'Video tương tác',
    shortLabel: 'Video',
    description: 'Xem đoạn video nhúng và trả lời câu hỏi kiểm tra hiểu bài.',
    group: 'basic',
  },
  drag_drop: {
    label: 'Kéo và thả',
    shortLabel: 'Kéo & thả',
    description: 'Kéo các thẻ từ vựng hoặc giá trị thả vào đúng vị trí chỗ trống trong câu.',
    group: 'interactive',
  },
  dropdown: {
    label: 'Thả xuống',
    shortLabel: 'Thả xuống',
    description: 'Chọn phương án đúng từ danh sách thả xuống ngay trong câu văn.',
    group: 'interactive',
  },
  categorize: {
    label: 'Phân loại',
    shortLabel: 'Phân loại',
    description: 'Kéo hoặc chọn để xếp các mục vào đúng nhóm phân loại tương ứng.',
    group: 'interactive',
  },
  reorder: {
    label: 'Sắp xếp lại',
    shortLabel: 'Sắp xếp',
    description: 'Sắp xếp các sự kiện, bước giải hoặc giá trị theo đúng thứ tự.',
    group: 'interactive',
  },
  matching: {
    label: 'Ghép đôi',
    shortLabel: 'Ghép đôi',
    description: 'Nối từng mục ở cột trái với khái niệm tương ứng ở cột phải.',
    group: 'interactive',
  },
  hot_text: {
    label: 'Văn bản nóng',
    shortLabel: 'Văn bản nóng',
    description: 'Nhấn chọn trực tiếp các từ hoặc cụm từ chính xác trong đoạn văn.',
    group: 'interactive',
  },
  match_table: {
    label: 'Bảng đối sánh',
    shortLabel: 'Bảng đối sánh',
    description: 'Đánh dấu ô giao nhau đúng giữa từng phát biểu (hàng) và tiêu chí (cột).',
    group: 'interactive',
    isNew: true,
  },
  poll: {
    label: 'Khảo sát ý kiến',
    shortLabel: 'Khảo sát',
    description: 'Thu thập ý kiến lớp học, không chấm điểm đúng sai.',
    group: 'basic',
  },
};

export const TIME_LIMIT_OPTIONS = [10, 20, 30, 45, 60, 90, 120];
export const POINTS_OPTIONS = [500, 1000, 1500, 2000];

export const COVER_ASSETS: Record<
  CoverKey,
  { label: string; src: string; fallbackBg: string }
> = {
  science: {
    label: 'Khoa học & Thí nghiệm',
    src: '/src/assets/images/cover_science_lab_1798203136774.jpg',
    fallbackBg: 'from-[#0E3B43] to-[#164E63]',
  },
  math: {
    label: 'Toán học & Hình học',
    src: '/src/assets/images/cover_math_geometry_1798203136771.jpg',
    fallbackBg: 'from-[#1E3A5F] to-[#2B4C7E]',
  },
  history: {
    label: 'Lịch sử & Địa lý',
    src: '/src/assets/images/cover_world_history_1798203134629.jpg',
    fallbackBg: 'from-[#3B2F2F] to-[#5C4033]',
  },
  literature: {
    label: 'Ngữ văn & Nghệ thuật',
    src: '/src/assets/images/cover_literature_arts_1798203137659.jpg',
    fallbackBg: 'from-[#4A1936] to-[#6B214C]',
  },
};

export const OPTION_THEMES = [
  {
    key: 'A',
    bg: 'bg-[#1D4ED8]',
    hover: 'hover:bg-[#1E40AF]',
    softBg: 'bg-[#EFF6FF]',
    border: 'border-[#BFDBFE]',
    ring: 'ring-[#1D4ED8]',
    text: 'text-[#1E3A8A]',
  },
  {
    key: 'B',
    bg: 'bg-[#0F766E]',
    hover: 'hover:bg-[#115E59]',
    softBg: 'bg-[#F0FDFA]',
    border: 'border-[#99F6E4]',
    ring: 'ring-[#0F766E]',
    text: 'text-[#134E4A]',
  },
  {
    key: 'C',
    bg: 'bg-[#B45309]',
    hover: 'hover:bg-[#92400E]',
    softBg: 'bg-[#FFFBEB]',
    border: 'border-[#FDE68A]',
    ring: 'ring-[#B45309]',
    text: 'text-[#78350F]',
  },
  {
    key: 'D',
    bg: 'bg-[#BE123C]',
    hover: 'hover:bg-[#9F1239]',
    softBg: 'bg-[#FFF1F2]',
    border: 'border-[#FECDD3]',
    ring: 'ring-[#BE123C]',
    text: 'text-[#881337]',
  },
  {
    key: 'E',
    bg: 'bg-[#6D28D9]',
    hover: 'hover:bg-[#5B21B6]',
    softBg: 'bg-[#F5F3FF]',
    border: 'border-[#DDD6FE]',
    ring: 'ring-[#6D28D9]',
    text: 'text-[#4C1D95]',
  },
  {
    key: 'F',
    bg: 'bg-[#334155]',
    hover: 'hover:bg-[#1E293B]',
    softBg: 'bg-[#F8FAFC]',
    border: 'border-[#CBD5E1]',
    ring: 'ring-[#334155]',
    text: 'text-[#0F172A]',
  },
];

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

export function createEmptyQuestion(type: QuestionType = 'single_choice'): QuizQuestion {
  const id = uid('q');
  const base: QuizQuestion = {
    id,
    type,
    prompt: '',
    options: [],
    acceptedAnswers: [],
    timeLimit: 30,
    points: 1000,
    explanation: '',
  };

  switch (type) {
    case 'true_false':
      return {
        ...base,
        timeLimit: 20,
        options: [
          { id: `${id}_opt_1`, text: 'Đúng', isCorrect: true },
          { id: `${id}_opt_2`, text: 'Sai', isCorrect: false },
        ],
      };

    case 'fill_blank':
      return {
        ...base,
        acceptedAnswers: [''],
      };

    case 'open_ended':
      return {
        ...base,
        timeLimit: 90,
        points: 0,
        sampleAnswer: '',
      };

    case 'fill_table':
      return {
        ...base,
        timeLimit: 60,
        points: 1500,
        prompt: 'Hoàn thiện các ô còn trống trong bảng sau:',
        tableConfig: {
          headers: ['Đại lượng', 'Ký hiệu', 'Đơn vị SI'],
          rows: [
            [
              { value: 'Công suất', isBlank: false },
              { value: 'P', isBlank: true },
              { value: 'W', isBlank: false },
            ],
            [
              { value: 'Cường độ dòng điện', isBlank: false },
              { value: 'I', isBlank: false },
              { value: 'A', isBlank: true },
            ],
          ],
        },
      };

    case 'passage':
      return {
        ...base,
        timeLimit: 90,
        points: 1500,
        prompt: 'Đọc đoạn văn sau và trả lời các câu hỏi bên dưới:',
        passageText: '',
        passageQuestions: [createEmptyPassageSubQuestion('single_choice', `${id}_pq1`)],
      };

    case 'interactive_video':
      return {
        ...base,
        timeLimit: 90,
        videoUrl: '',
        videoTimestampSec: 0,
        options: [
          { id: `${id}_opt_1`, text: '', isCorrect: true },
          { id: `${id}_opt_2`, text: '', isCorrect: false },
          { id: `${id}_opt_3`, text: '', isCorrect: false },
          { id: `${id}_opt_4`, text: '', isCorrect: false },
        ],
      };

    case 'drag_drop':
      return {
        ...base,
        timeLimit: 45,
        points: 1500,
        prompt: 'Kéo thả từ thích hợp vào từng chỗ trống:',
        blankTemplate: 'Ánh sáng truyền trong chân không với tốc độ [[1]] và bước sóng ánh sáng đỏ lớn hơn ánh sáng [[2]].',
        blankSlots: [
          { id: `${id}_b1`, correctAnswer: '3×10⁸ m/s', options: [] },
          { id: `${id}_b2`, correctAnswer: 'tím', options: [] },
        ],
        extraBankItems: ['340 m/s', 'lục'],
      };

    case 'dropdown':
      return {
        ...base,
        timeLimit: 45,
        points: 1500,
        prompt: 'Chọn đáp án phù hợp trong mỗi danh sách thả xuống:',
        blankTemplate: 'Nước tinh khiết sôi ở [[1]] và đóng băng ở [[2]] tại áp suất chuẩn 1 atm.',
        blankSlots: [
          { id: `${id}_d1`, correctAnswer: '100°C', options: ['100°C', '80°C', '120°C'] },
          { id: `${id}_d2`, correctAnswer: '0°C', options: ['0°C', '-10°C', '4°C'] },
        ],
      };

    case 'categorize':
      return {
        ...base,
        timeLimit: 60,
        points: 1500,
        prompt: 'Phân loại các mục sau vào đúng nhóm tương ứng:',
        categories: [
          { id: `${id}_c1`, name: 'Nhóm 1', items: ['Mục A', 'Mục B'] },
          { id: `${id}_c2`, name: 'Nhóm 2', items: ['Mục C', 'Mục D'] },
        ],
      };

    case 'reorder':
      return {
        ...base,
        timeLimit: 45,
        points: 1500,
        prompt: 'Sắp xếp các bước sau theo đúng thứ tự từ trên xuống dưới:',
        reorderItems: [
          { id: `${id}_r1`, text: 'Bước 1' },
          { id: `${id}_r2`, text: 'Bước 2' },
          { id: `${id}_r3`, text: 'Bước 3' },
        ],
      };

    case 'matching':
      return {
        ...base,
        timeLimit: 45,
        points: 1500,
        prompt: 'Ghép mỗi khái niệm ở cột trái với đáp án đúng ở cột phải:',
        matchingPairs: [
          { id: `${id}_m1`, left: 'Hà Nội', right: 'Việt Nam' },
          { id: `${id}_m2`, left: 'Tokyo', right: 'Nhật Bản' },
          { id: `${id}_m3`, left: 'Paris', right: 'Pháp' },
        ],
      };

    case 'hot_text':
      return {
        ...base,
        timeLimit: 45,
        points: 1500,
        prompt: 'Nhấn chọn các từ hoặc cụm từ chính xác trong đoạn văn sau:',
        hotTextSegments: [
          { id: `${id}_h1`, text: 'Quang hợp xảy ra chủ yếu ở', selectable: false, isCorrect: false },
          { id: `${id}_h2`, text: 'lục lạp', selectable: true, isCorrect: true },
          { id: `${id}_h3`, text: 'của tế bào thực vật, tạo ra khí', selectable: false, isCorrect: false },
          { id: `${id}_h4`, text: 'O₂', selectable: true, isCorrect: true },
          { id: `${id}_h5`, text: 'thay vì khí', selectable: false, isCorrect: false },
          { id: `${id}_h6`, text: 'N₂', selectable: true, isCorrect: false },
        ],
      };

    case 'match_table':
      return {
        ...base,
        timeLimit: 60,
        points: 1500,
        prompt: 'Chọn cột phù hợp tương ứng với từng phát biểu bên dưới:',
        matchTableConfig: {
          columns: ['Chất rắn', 'Chất lỏng', 'Chất khí'],
          rows: [
            { id: `${id}_mt1`, prompt: 'Có hình dạng và thể tích xác định', correctColIndex: 0 },
            { id: `${id}_mt2`, prompt: 'Chiếm toàn bộ thể tích bình chứa', correctColIndex: 2 },
            { id: `${id}_mt3`, prompt: 'Có thể tích xác định nhưng không có hình dạng riêng', correctColIndex: 1 },
          ],
        },
      };

    case 'poll':
      return {
        ...base,
        points: 0,
        options: [
          { id: `${id}_opt_1`, text: '', isCorrect: false },
          { id: `${id}_opt_2`, text: '', isCorrect: false },
          { id: `${id}_opt_3`, text: '', isCorrect: false },
          { id: `${id}_opt_4`, text: '', isCorrect: false },
        ],
      };

    case 'multi_select':
    case 'single_choice':
    default:
      return {
        ...base,
        points: type === 'multi_select' ? 1500 : 1000,
        options: [
          { id: `${id}_opt_1`, text: '', isCorrect: true },
          { id: `${id}_opt_2`, text: '', isCorrect: false },
          { id: `${id}_opt_3`, text: '', isCorrect: false },
          { id: `${id}_opt_4`, text: '', isCorrect: false },
        ],
      };
  }
}

export function normalizeAnswerText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/,/g, '.');
}

export function createEmptyPassageSubQuestion(
  type: PassageSubQuestionType = 'single_choice',
  forcedId?: string
): PassageSubQuestion {
  const id =
    forcedId || `pq_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
  if (type === 'true_false') {
    return {
      id,
      type,
      prompt: '',
      options: [
        { id: `${id}_opt_1`, text: 'Đúng', isCorrect: true },
        { id: `${id}_opt_2`, text: 'Sai', isCorrect: false },
      ],
      acceptedAnswers: [],
      explanation: '',
    };
  }
  if (type === 'fill_blank') {
    return {
      id,
      type,
      prompt: '',
      options: [],
      acceptedAnswers: [''],
      explanation: '',
    };
  }
  return {
    id,
    type,
    prompt: '',
    options: [
      { id: `${id}_opt_1`, text: '', isCorrect: true },
      { id: `${id}_opt_2`, text: '', isCorrect: false },
      { id: `${id}_opt_3`, text: '', isCorrect: false },
      { id: `${id}_opt_4`, text: '', isCorrect: false },
    ],
    acceptedAnswers: [],
    explanation: '',
  };
}

export function getEffectivePassageSubQuestions(question: QuizQuestion): PassageSubQuestion[] {
  if (question.passageQuestions && question.passageQuestions.length > 0) {
    return question.passageQuestions;
  }
  // Backward compatibility for legacy single-question passage records
  if (question.options.length >= 2) {
    return [
      {
        id: `${question.id}_pq_legacy`,
        type:
          question.options.filter((o) => o.isCorrect).length > 1
            ? 'multi_select'
            : 'single_choice',
        prompt: question.prompt,
        options: question.options,
        acceptedAnswers: [],
        explanation: question.explanation,
      },
    ];
  }
  return [];
}

export function evaluatePassageSubQuestion(
  sub: PassageSubQuestion,
  answer?: PassageSubAnswer
): boolean {
  if (!answer) return false;
  if (sub.type === 'fill_blank') {
    const normalizedInput = normalizeAnswerText(answer.textAnswer ?? '');
    const valid = sub.acceptedAnswers.map(normalizeAnswerText).filter(Boolean);
    return normalizedInput.length > 0 && valid.includes(normalizedInput);
  }
  const correctIds = sub.options
    .filter((o) => o.isCorrect)
    .map((o) => o.id)
    .sort();
  const chosenIds = [...(answer.selectedOptionIds ?? [])].sort();
  return (
    correctIds.length > 0 &&
    correctIds.length === chosenIds.length &&
    correctIds.every((id, idx) => id === chosenIds[idx])
  );
}

export function isNonGradableType(type: QuestionType): boolean {
  return type === 'poll' || type === 'open_ended';
}

export function isOptionChoiceType(type: QuestionType): boolean {
  return (
    type === 'single_choice' ||
    type === 'multi_select' ||
    type === 'true_false' ||
    type === 'interactive_video' ||
    type === 'poll'
  );
}

export function evaluateQuestionAnswer(
  question: QuizQuestion,
  selectedOptionIds: string[],
  textAnswer: string
): { isCorrect: boolean; isPoll: boolean } {
  return evaluateInteractiveAnswer(question, {
    selectedOptionIds,
    textAnswer,
  });
}

export function evaluateInteractiveAnswer(
  question: QuizQuestion,
  payload: InteractiveAnswerPayload
): { isCorrect: boolean; isPoll: boolean } {
  if (question.type === 'poll' || question.type === 'open_ended') {
    return { isCorrect: true, isPoll: true };
  }

  if (question.type === 'passage') {
    const subs = getEffectivePassageSubQuestions(question);
    if (subs.length === 0) return { isCorrect: false, isPoll: false };
    const answersMap = payload.passageAnswers ?? {};
    const allCorrect = subs.every((sub) => evaluatePassageSubQuestion(sub, answersMap[sub.id]));
    return { isCorrect: allCorrect, isPoll: false };
  }

  if (question.type === 'fill_blank') {
    const normalizedInput = normalizeAnswerText(payload.textAnswer ?? '');
    const valid = question.acceptedAnswers.map(normalizeAnswerText).filter(Boolean);
    return {
      isCorrect: normalizedInput.length > 0 && valid.includes(normalizedInput),
      isPoll: false,
    };
  }

  if (isOptionChoiceType(question.type)) {
    const correctIds = question.options
      .filter((o) => o.isCorrect)
      .map((o) => o.id)
      .sort();
    const chosenIds = [...(payload.selectedOptionIds ?? [])].sort();
    const isCorrect =
      correctIds.length > 0 &&
      correctIds.length === chosenIds.length &&
      correctIds.every((id, index) => id === chosenIds[index]);
    return { isCorrect, isPoll: false };
  }

  if (question.type === 'fill_table') {
    const cfg = question.tableConfig;
    const answers = payload.tableAnswers ?? {};
    if (!cfg) return { isCorrect: false, isPoll: false };
    let blankCount = 0;
    for (let r = 0; r < cfg.rows.length; r++) {
      for (let c = 0; c < cfg.rows[r].length; c++) {
        const cell = cfg.rows[r][c];
        if (!cell.isBlank) continue;
        blankCount++;
        const key = `${r}_${c}`;
        const userVal = normalizeAnswerText(answers[key] ?? '');
        const expected = normalizeAnswerText(cell.value);
        if (!userVal || userVal !== expected) {
          return { isCorrect: false, isPoll: false };
        }
      }
    }
    return { isCorrect: blankCount > 0, isPoll: false };
  }

  if (question.type === 'drag_drop' || question.type === 'dropdown') {
    const slots = question.blankSlots ?? [];
    const answers = payload.blankAnswers ?? {};
    if (slots.length === 0) return { isCorrect: false, isPoll: false };
    const allCorrect = slots.every(
      (slot) =>
        normalizeAnswerText(answers[slot.id] ?? '') === normalizeAnswerText(slot.correctAnswer)
    );
    return { isCorrect: allCorrect, isPoll: false };
  }

  if (question.type === 'categorize') {
    const categories = question.categories ?? [];
    const assignments = payload.categoryAssignments ?? {};
    let totalItems = 0;
    for (const cat of categories) {
      for (const item of cat.items) {
        if (!item.trim()) continue;
        totalItems++;
        if (assignments[item] !== cat.id) {
          return { isCorrect: false, isPoll: false };
        }
      }
    }
    return { isCorrect: totalItems > 0, isPoll: false };
  }

  if (question.type === 'reorder') {
    const expected = (question.reorderItems ?? []).map((i) => i.id);
    const chosen = payload.orderedIds ?? [];
    const isCorrect =
      expected.length > 0 &&
      expected.length === chosen.length &&
      expected.every((id, idx) => id === chosen[idx]);
    return { isCorrect, isPoll: false };
  }

  if (question.type === 'matching') {
    const pairs = question.matchingPairs ?? [];
    const matched = payload.matchedPairs ?? {};
    if (pairs.length === 0) return { isCorrect: false, isPoll: false };
    const allCorrect = pairs.every((p) => matched[p.id] === p.id);
    return { isCorrect: allCorrect, isPoll: false };
  }

  if (question.type === 'hot_text') {
    const correctIds = (question.hotTextSegments ?? [])
      .filter((s) => s.selectable && s.isCorrect)
      .map((s) => s.id)
      .sort();
    const chosen = [...(payload.hotTextIds ?? [])].sort();
    const isCorrect =
      correctIds.length > 0 &&
      correctIds.length === chosen.length &&
      correctIds.every((id, idx) => id === chosen[idx]);
    return { isCorrect, isPoll: false };
  }

  if (question.type === 'match_table') {
    const cfg = question.matchTableConfig;
    const selections = payload.matchTableSelections ?? {};
    if (!cfg || cfg.rows.length === 0) return { isCorrect: false, isPoll: false };
    const allCorrect = cfg.rows.every((row) => selections[row.id] === row.correctColIndex);
    return { isCorrect: allCorrect, isPoll: false };
  }

  return { isCorrect: false, isPoll: false };
}

export function extractYouTubeEmbedUrl(url: string, startSec = 0): string | null {
  const trimmed = url.trim();
  if (!trimmed) return null;
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/
  );
  if (ytMatch) {
    const startParam = startSec > 0 ? `?start=${Math.floor(startSec)}` : '';
    return `https://www.youtube.com/embed/${ytMatch[1]}${startParam}`;
  }
  return null;
}

export interface SpeedScoreResult {
  pointsEarned: number;
  speedPoints: number;
  streakBonus: number;
  isOvertime: boolean;
}

/**
 * Converts response time into points using `timeLimitSec` as the speed benchmark.
 * - Within `timeLimitSec`: scales smoothly from 100% (instant) down to 60% (at the limit) + streak bonus.
 * - After `timeLimitSec` (overtime): question stays open; correct answers still earn reduced points
 *   scaling from 50% down to a guaranteed 30% floor (no streak bonus).
 */
export function calculateSpeedScore(
  basePoints: number,
  timeLimitSec: number,
  elapsedSec: number,
  nextStreak = 1
): SpeedScoreResult {
  const safeLimit = Math.max(1, timeLimitSec);
  const safeElapsed = Math.max(0, elapsedSec);
  const isOvertime = safeElapsed > safeLimit;

  if (basePoints <= 0) {
    return { pointsEarned: 0, speedPoints: 0, streakBonus: 0, isOvertime };
  }

  if (!isOvertime) {
    const remainingRatio = Math.max(0, Math.min(1, (safeLimit - safeElapsed) / safeLimit));
    const speedPoints = Math.round(basePoints * (0.6 + 0.4 * remainingRatio));
    const streakBonus =
      nextStreak >= 6 ? 300 : nextStreak >= 4 ? 200 : nextStreak >= 2 ? 100 : 0;
    return {
      pointsEarned: speedPoints + streakBonus,
      speedPoints,
      streakBonus,
      isOvertime: false,
    };
  }

  const overtimeRatio = Math.min(1, (safeElapsed - safeLimit) / safeLimit);
  const speedPoints = Math.round(basePoints * (0.5 - 0.2 * overtimeRatio));
  return {
    pointsEarned: speedPoints,
    speedPoints,
    streakBonus: 0,
    isOvertime: true,
  };
}
