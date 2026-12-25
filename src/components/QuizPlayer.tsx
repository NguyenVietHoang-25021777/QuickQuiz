import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Flame,
  RotateCcw,
  Trophy,
  X,
  XCircle,
  MessageSquare,
} from 'lucide-react';
import {
  OPTION_THEMES,
  QUESTION_TYPE_META,
  calculateSpeedScore,
  evaluateInteractiveAnswer,
  extractYouTubeEmbedUrl,
  getEffectivePassageSubQuestions,
  isNonGradableType,
  isOptionChoiceType,
  type GameSession,
  type InteractiveAnswerPayload,
  type ParticipantAnswer,
  type Quiz,
  type QuizAttempt,
  type QuizQuestion,
  type SessionParticipant,
} from '../types/quiz';
import {
  incrementQuizPlayCount,
  saveAttempt,
  subscribeToParticipants,
  updateParticipantProgress,
} from '../services/quizService';
import { AccuracyTrendChart } from './AccuracyTrendChart';
import { InteractiveQuestionPlayer } from './InteractiveQuestionPlayer';

function formatCorrectAnswerText(q: QuizQuestion): string {
  switch (q.type) {
    case 'fill_blank':
      return q.acceptedAnswers.join(' / ');
    case 'fill_table': {
      const blanks: string[] = [];
      q.tableConfig?.rows.forEach((row) =>
        row.forEach((cell) => {
          if (cell.isBlank && cell.value.trim()) blanks.push(cell.value.trim());
        })
      );
      return blanks.join(', ');
    }
    case 'drag_drop':
    case 'dropdown':
      return (q.blankSlots ?? []).map((s, idx) => `(${idx + 1}) ${s.correctAnswer}`).join(' · ');
    case 'categorize':
      return (q.categories ?? [])
        .map((c) => `${c.name}: ${c.items.filter(Boolean).join(', ')}`)
        .join(' | ');
    case 'reorder':
      return (q.reorderItems ?? []).map((item, idx) => `${idx + 1}. ${item.text}`).join(' → ');
    case 'matching':
      return (q.matchingPairs ?? []).map((p) => `${p.left} ↔ ${p.right}`).join(' · ');
    case 'hot_text':
      return (q.hotTextSegments ?? [])
        .filter((s) => s.selectable && s.isCorrect)
        .map((s) => s.text)
        .join(', ');
    case 'match_table': {
      const cols = q.matchTableConfig?.columns ?? [];
      return (q.matchTableConfig?.rows ?? [])
        .map((r) => `${r.prompt} → ${cols[r.correctColIndex] ?? ''}`)
        .join(' · ');
    }
    case 'open_ended':
      return q.sampleAnswer?.trim() || 'Câu hỏi mở tự luận';
    case 'passage': {
      const subs = getEffectivePassageSubQuestions(q);
      return subs
        .map((sub, idx) => {
          const ansText =
            sub.type === 'fill_blank'
              ? sub.acceptedAnswers.join(' / ')
              : sub.options
                  .filter((o) => o.isCorrect)
                  .map((o) => o.text)
                  .join(', ');
          return `(${idx + 1}) ${ansText}`;
        })
        .join(' · ');
    }
    default:
      return q.options
        .filter((o) => o.isCorrect)
        .map((o) => o.text)
        .join(', ');
  }
}

interface QuizPlayerProps {
  quiz: Quiz;
  playerId: string;
  playerName: string;
  session?: GameSession | null;
  previousAttempts?: QuizAttempt[];
  onExit: () => void;
}

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function QuizPlayer({
  quiz,
  playerId,
  playerName,
  session,
  previousAttempts = [],
  onExit,
}: QuizPlayerProps) {
  const [runSeed, setRunSeed] = useState(0);

  const shouldShuffleQuestions = session
    ? session.shuffleQuestions
    : Boolean(quiz.shuffleQuestions);
  const shouldShuffleOptions = session
    ? session.shuffleOptions
    : Boolean(quiz.shuffleOptions);

  const orderedQuestions = useMemo<QuizQuestion[]>(() => {
    const base = shouldShuffleQuestions
      ? shuffleArray(quiz.questions)
      : [...quiz.questions];
    if (!shouldShuffleOptions) return base;
    return base.map((q) => {
      if (isOptionChoiceType(q.type) && q.type !== 'true_false') {
        return { ...q, options: shuffleArray(q.options) };
      }
      if (q.type === 'passage' && q.passageQuestions && q.passageQuestions.length > 0) {
        return {
          ...q,
          passageQuestions: q.passageQuestions.map((sub) =>
            sub.type === 'single_choice' || sub.type === 'multi_select'
              ? { ...sub, options: shuffleArray(sub.options) }
              : sub
          ),
        };
      }
      return q;
    });
  }, [quiz, shouldShuffleOptions, shouldShuffleQuestions, runSeed]);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [textAnswer, setTextAnswer] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [submittedState, setSubmittedState] = useState<{
    isCorrect: boolean;
    isPoll: boolean;
    pointsEarned: number;
    speedPoints: number;
    streakBonus: number;
    isOvertime: boolean;
    elapsedSec: number;
  } | null>(null);

  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [answers, setAnswers] = useState<ParticipantAnswer[]>([]);
  const [finished, setFinished] = useState(false);
  const [completedAttempt, setCompletedAttempt] = useState<QuizAttempt | null>(null);
  const [roomLeaderboard, setRoomLeaderboard] = useState<SessionParticipant[]>([]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const startedAtRef = useRef<number>(Date.now());
  const questionStartRef = useRef<number>(Date.now());
  const hasCountedPlayRef = useRef(false);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const frozenProgressRatioRef = useRef<number | null>(null);

  const currentQuestion = orderedQuestions[currentIdx];
  const showExplanation = session ? session.showExplanation : (quiz.showExplanation ?? true);

  useEffect(() => {
    if (!hasCountedPlayRef.current) {
      hasCountedPlayRef.current = true;
      incrementQuizPlayCount(quiz.id);
    }
  }, [quiz.id]);

  // Listen to live room leaderboard if in a session
  useEffect(() => {
    if (!session) return;
    return subscribeToParticipants(
      session.id,
      (list) => setRoomLeaderboard(list),
      () => {
        // Ignore silent leaderboard sync issue during play
      }
    );
  }, [session]);

  // Reset timer when advancing question
  useEffect(() => {
    if (finished || !currentQuestion) return;
    setElapsedSec(0);
    frozenProgressRatioRef.current = null;
    questionStartRef.current = Date.now();
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = 'scaleX(1)';
    }
  }, [currentIdx, finished, currentQuestion]);

  // Smooth 60fps continuous progress bar + crisp elapsed seconds ticker (never auto-skips)
  useEffect(() => {
    if (finished || !currentQuestion) return;
    const limitMs = Math.max(1000, currentQuestion.timeLimit * 1000);

    if (submittedState) {
      if (progressBarRef.current && frozenProgressRatioRef.current !== null) {
        progressBarRef.current.style.transform = `scaleX(${frozenProgressRatioRef.current})`;
      }
      return;
    }

    let rafId = 0;
    const tickFrame = () => {
      const elapsedMs = Math.max(0, Date.now() - questionStartRef.current);
      const ratio = Math.max(0, Math.min(1, (limitMs - elapsedMs) / limitMs));
      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${ratio})`;
      }
      if (ratio > 0) {
        rafId = window.requestAnimationFrame(tickFrame);
      }
    };
    rafId = window.requestAnimationFrame(tickFrame);

    const secTimer = window.setInterval(() => {
      const nextSec = Math.floor((Date.now() - questionStartRef.current) / 1000);
      setElapsedSec((prev) => (prev === nextSec ? prev : nextSec));
    }, 200);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(secTimer);
    };
  }, [finished, submittedState, currentIdx, currentQuestion]);

  // Keyboard shortcuts (1-6 for options, Enter for submit/next)
  useEffect(() => {
    if (finished || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (submittedState) {
        if (e.key === 'Enter') {
          e.preventDefault();
          handleNextQuestion();
        }
        return;
      }

      if (isTyping) return;

      if (
        currentQuestion.type === 'single_choice' ||
        currentQuestion.type === 'true_false' ||
        currentQuestion.type === 'interactive_video' ||
        currentQuestion.type === 'poll'
      ) {
        const num = Number(e.key);
        if (num >= 1 && num <= currentQuestion.options.length) {
          const opt = currentQuestion.options[num - 1];
          handleSubmitAnswer([opt.id], '');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submittedState, finished, currentQuestion, currentIdx]);

  const handleSubmitPayload = async (
    payload: InteractiveAnswerPayload,
    responseSummary?: string
  ) => {
    if (!currentQuestion || submittedState) return;
    const exactElapsedMs = Math.max(0, Date.now() - questionStartRef.current);
    const exactElapsedSec = exactElapsedMs / 1000;
    const limitMs = Math.max(1000, currentQuestion.timeLimit * 1000);
    frozenProgressRatioRef.current = Math.max(0, Math.min(1, (limitMs - exactElapsedMs) / limitMs));
    const recordedTimeSec = Math.max(1, Math.round(exactElapsedSec));

    const { isCorrect, isPoll } = evaluateInteractiveAnswer(currentQuestion, payload);

    const nextStreak = isPoll ? streak : isCorrect ? streak + 1 : 0;
    const nextBestStreak = Math.max(bestStreak, nextStreak);
    const nextCorrect = isPoll ? correctCount : isCorrect ? correctCount + 1 : correctCount;

    const scoreBreakdown =
      !isPoll && isCorrect
        ? calculateSpeedScore(
            currentQuestion.points,
            currentQuestion.timeLimit,
            exactElapsedSec,
            nextStreak
          )
        : {
            pointsEarned: 0,
            speedPoints: 0,
            streakBonus: 0,
            isOvertime: exactElapsedSec > Math.max(1, currentQuestion.timeLimit),
          };

    const pointsEarned = scoreBreakdown.pointsEarned;
    const nextScore = score + pointsEarned;
    const chosenIds = payload.selectedOptionIds ?? [];
    const chosenText = payload.textAnswer?.trim() ?? '';

    const record: ParticipantAnswer = {
      questionId: currentQuestion.id,
      questionPrompt: currentQuestion.prompt,
      questionType: currentQuestion.type,
      selectedOptionIds: chosenIds,
      textAnswer:
        currentQuestion.type === 'fill_blank' || currentQuestion.type === 'open_ended'
          ? chosenText
          : undefined,
      responseSummary: responseSummary || (chosenText ? chosenText : undefined),
      isCorrect,
      isPoll,
      pointsEarned,
      timeSpentSec: recordedTimeSec,
    };

    const nextAnswers = [...answers, record];

    setSelectedIds(chosenIds);
    setScore(nextScore);
    setStreak(nextStreak);
    setBestStreak(nextBestStreak);
    setCorrectCount(nextCorrect);
    setAnswers(nextAnswers);
    setSubmittedState({
      isCorrect,
      isPoll,
      pointsEarned,
      speedPoints: scoreBreakdown.speedPoints,
      streakBonus: scoreBreakdown.streakBonus,
      isOvertime: scoreBreakdown.isOvertime,
      elapsedSec: recordedTimeSec,
    });

    if (session) {
      const isLast = currentIdx + 1 >= orderedQuestions.length;
      try {
        await updateParticipantProgress(session.id, {
          id: playerId,
          name: playerName,
          score: nextScore,
          correctCount: nextCorrect,
          totalAnswered: nextAnswers.length,
          totalQuestions: orderedQuestions.length,
          streak: nextStreak,
          bestStreak: nextBestStreak,
          status: isLast ? 'finished' : 'playing',
          answers: nextAnswers,
          joinedAt: startedAtRef.current,
          finishedAt: isLast ? Date.now() : undefined,
        });
      } catch {
        // Keep playing locally even if transient network drop occurs
      }
    }
  };

  const handleSubmitAnswer = async (chosenIds: string[], chosenText: string) => {
    await handleSubmitPayload({ selectedOptionIds: chosenIds, textAnswer: chosenText });
  };

  const handleNextQuestion = async () => {
    if (currentIdx + 1 < orderedQuestions.length) {
      setCurrentIdx((i) => i + 1);
      setSelectedIds([]);
      setTextAnswer('');
      setElapsedSec(0);
      questionStartRef.current = Date.now();
      setSubmittedState(null);
      return;
    }

    setFinished(true);

    const gradable = orderedQuestions.filter((q) => !isNonGradableType(q.type));
    const maxScore = gradable.reduce((acc, q) => acc + q.points, 0);
    const accuracy =
      gradable.length > 0 ? Math.round((correctCount / gradable.length) * 100) : 100;
    const totalTimeSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));

    const completedAt = Date.now();
    const attemptPayload: Omit<QuizAttempt, 'id'> = {
      quizId: quiz.id,
      quizTitle: quiz.title,
      subject: quiz.subject,
      sessionCode: session?.id,
      playerId,
      playerName,
      score,
      maxScore,
      correctCount,
      gradableQuestions: gradable.length,
      totalQuestions: orderedQuestions.length,
      accuracy,
      bestStreak,
      totalTimeSec,
      answers,
      completedAt,
    };

    const localAttempt: QuizAttempt = {
      ...attemptPayload,
      id: `local_${completedAt}`,
    };
    setCompletedAttempt(localAttempt);

    try {
      const saved = await saveAttempt(attemptPayload);
      setCompletedAttempt(saved);
      setSavedNotice('Kết quả bài làm đã được lưu lại.');
    } catch {
      setSavedNotice('Đã hoàn thành bài làm (chưa thể đồng bộ kết quả lúc này).');
    }
  };

  const handleRestart = () => {
    setRunSeed((s) => s + 1);
    setCurrentIdx(0);
    setSelectedIds([]);
    setTextAnswer('');
    setElapsedSec(0);
    frozenProgressRatioRef.current = null;
    setSubmittedState(null);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setCorrectCount(0);
    setAnswers([]);
    setFinished(false);
    setCompletedAttempt(null);
    setSavedNotice(null);
    startedAtRef.current = Date.now();
    questionStartRef.current = Date.now();
  };

  if (!currentQuestion && !finished) {
    return (
      <div className="min-h-screen bg-[#111622] text-white flex flex-col items-center justify-center p-6">
        <p className="text-sm text-slate-300 mb-4">Bộ câu hỏi này chưa có câu hỏi nào.</p>
        <button
          type="button"
          onClick={onExit}
          className="px-4 py-2 text-xs font-semibold rounded-lg bg-white text-[#141824] cursor-pointer"
        >
          Quay lại
        </button>
      </div>
    );
  }

  // ---------------- SUMMARY SCREEN ----------------
  if (finished) {
    const gradableCount = orderedQuestions.filter((q) => !isNonGradableType(q.type)).length;
    const accuracy =
      gradableCount > 0 ? Math.round((correctCount / gradableCount) * 100) : 100;
    const totalTimeSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000));

    // Combine historical attempts of this quiz with the just-completed attempt (deduplicated)
    const quizHistoryAttempts = (() => {
      const priorOnly = previousAttempts.filter((a) => {
        if (completedAttempt && a.id === completedAttempt.id) return false;
        if (
          completedAttempt &&
          Math.abs(a.completedAt - completedAttempt.completedAt) < 2500 &&
          a.score === completedAttempt.score
        ) {
          return false;
        }
        return true;
      });
      return completedAttempt ? [...priorOnly, completedAttempt] : priorOnly;
    })().sort((a, b) => a.completedAt - b.completedAt);

    const prevSameQuizAttempt =
      quizHistoryAttempts.length >= 2
        ? quizHistoryAttempts[quizHistoryAttempts.length - 2]
        : null;
    const accuracyDelta = prevSameQuizAttempt ? accuracy - prevSameQuizAttempt.accuracy : null;

    return (
      <div className="min-h-screen bg-[#F7F8FA] text-[#141824] py-8 px-4 sm:px-6">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="bg-white rounded-xl border border-[#E4E7EE] p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-6 border-b border-[#ECEFF4]">
              <div>
                <p className="text-xs text-[#5A6275] mb-1">
                  Hoàn thành bài trắc nghiệm · {quiz.subject}
                  {session ? ` · Phòng ${session.id}` : ''}
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#141824] text-balance">
                  {quiz.title}
                </h1>
                {savedNotice && <p className="text-xs text-[#5A6275] mt-2">{savedNotice}</p>}
              </div>

              <div className="flex items-center gap-2.5 shrink-0">
                {!session && (
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Làm lại
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExit}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer whitespace-nowrap"
                >
                  Về trang chính
                </button>
              </div>
            </div>

            {/* 4-column KPI strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-6">
              <div className="p-4 rounded-lg bg-[#F7F8FA] border border-[#ECEFF4]">
                <div className="text-xs text-[#5A6275] mb-1">Tổng điểm</div>
                <div className="text-2xl font-mono font-bold text-[#881367] tabular-nums">
                  {score.toLocaleString('vi-VN')}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-[#F7F8FA] border border-[#ECEFF4]">
                <div className="text-xs text-[#5A6275] mb-1">Độ chính xác</div>
                <div className="text-2xl font-mono font-bold text-[#141824] tabular-nums flex items-baseline gap-2">
                  <span>{accuracy}%</span>
                  {accuracyDelta !== null && (
                    <span
                      className={`text-xs font-semibold ${
                        accuracyDelta > 0
                          ? 'text-emerald-700'
                          : accuracyDelta < 0
                            ? 'text-rose-700'
                            : 'text-[#5A6275]'
                      }`}
                    >
                      {accuracyDelta > 0 ? `+${accuracyDelta}%` : `${accuracyDelta}%`}
                    </span>
                  )}
                </div>
                <div className="text-xs text-[#5A6275] mt-0.5 tabular-nums">
                  {correctCount}/{gradableCount} câu đúng
                  {quizHistoryAttempts.length > 1
                    ? ` · Lần ${quizHistoryAttempts.length}`
                    : ''}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-[#F7F8FA] border border-[#ECEFF4]">
                <div className="text-xs text-[#5A6275] mb-1">Chuỗi đúng dài nhất</div>
                <div className="text-2xl font-mono font-bold text-[#141824] tabular-nums">
                  {bestStreak}
                </div>
              </div>
              <div className="p-4 rounded-lg bg-[#F7F8FA] border border-[#ECEFF4]">
                <div className="text-xs text-[#5A6275] mb-1">Thời gian hoàn thành</div>
                <div className="text-2xl font-mono font-bold text-[#141824] tabular-nums">
                  {totalTimeSec}s
                </div>
              </div>
            </div>
          </div>

          {/* Accuracy Progress Chart across attempts of this quiz */}
          {quizHistoryAttempts.length > 0 && (
            <AccuracyTrendChart
              attempts={quizHistoryAttempts}
              compact
              title="Tiến độ phần trăm trả lời đúng của bộ đề này"
              subtitle={
                quizHistoryAttempts.length >= 2
                  ? `So sánh qua ${quizHistoryAttempts.length} lần làm bài của "${quiz.title}"`
                  : 'Lần làm đầu tiên đã được ghi nhận — làm lại để xem biểu đồ thay đổi độ chính xác'
              }
            />
          )}

          {/* Live Room Leaderboard if playing in a session */}
          {session && roomLeaderboard.length > 0 && (
            <div className="bg-white rounded-xl border border-[#E4E7EE] p-6">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-base font-bold text-[#141824] flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#881367]" />
                  Bảng xếp hạng phòng {session.id}
                </h2>
                <span className="text-xs text-[#5A6275] tabular-nums">
                  {roomLeaderboard.length} người tham gia
                </span>
              </div>
              <div className="divide-y divide-[#ECEFF4]">
                {roomLeaderboard.map((p, index) => (
                  <div
                    key={p.id}
                    className={`py-3 px-3 flex items-center justify-between gap-4 text-sm rounded-lg ${
                      p.id === playerId ? 'bg-[#FDF5FA] font-semibold' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 text-xs font-mono font-semibold text-[#5A6275] tabular-nums">
                        #{index + 1}
                      </span>
                      <span className="truncate text-[#141824]">
                        {p.name}
                        {p.id === playerId ? ' (Bạn)' : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-6 shrink-0 text-xs font-mono tabular-nums">
                      <span className="text-[#5A6275]">
                        {p.correctCount}/{p.totalQuestions} đúng
                      </span>
                      <span className="font-bold text-[#881367] text-sm">
                        {p.score.toLocaleString('vi-VN')}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Question-by-question review */}
          <div className="bg-white rounded-xl border border-[#E4E7EE] p-6">
            <h2 className="text-base font-bold text-[#141824] mb-4">Chi tiết từng câu hỏi</h2>
            <div className="divide-y divide-[#ECEFF4]">
              {orderedQuestions.map((q, idx) => {
                const ans = answers[idx];
                const correctTexts = formatCorrectAnswerText(q);
                const userTexts = isOptionChoiceType(q.type)
                  ? q.options
                      .filter((o) => ans?.selectedOptionIds.includes(o.id))
                      .map((o) => o.text)
                      .join(', ') || '(Chưa trả lời)'
                  : ans?.responseSummary || ans?.textAnswer || '(Bỏ trống)';

                return (
                  <div key={q.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-4">
                      <div className="space-y-1.5 flex-1">
                        <div className="text-xs text-[#5A6275] tabular-nums">
                          Câu {idx + 1} · {QUESTION_TYPE_META[q.type].shortLabel} ·{' '}
                          {ans?.timeSpentSec ?? 0}s
                        </div>
                        <p className="text-sm font-semibold text-[#141824]">{q.prompt}</p>
                        <div className="text-xs text-[#454D5E] space-y-1 pt-1">
                          <div>
                            <span className="text-[#5A6275]">Câu trả lời của bạn: </span>
                            <span className="font-medium text-[#141824]">{userTexts}</span>
                          </div>
                          {!isNonGradableType(q.type) && !ans?.isCorrect && correctTexts && (
                            <div>
                              <span className="text-[#5A6275]">Đáp án đúng: </span>
                              <span className="font-semibold text-emerald-700">{correctTexts}</span>
                            </div>
                          )}
                          {q.type === 'open_ended' && q.sampleAnswer?.trim() && (
                            <div>
                              <span className="text-[#5A6275]">Đáp án tham khảo: </span>
                              <span className="font-medium text-[#141824]">{q.sampleAnswer}</span>
                            </div>
                          )}
                          {showExplanation && q.explanation && (
                            <p className="text-[#5A6275] pt-1">Giải thích: {q.explanation}</p>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        {ans?.isPoll ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#454D5E]">
                            <MessageSquare className="w-4 h-4" />
                            {q.type === 'open_ended' ? 'Tự luận' : 'Khảo sát'}
                          </span>
                        ) : ans?.isCorrect ? (
                          <div className="inline-flex flex-col items-end">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle2 className="w-4 h-4" />
                              Chính xác
                            </span>
                            <span className="text-xs font-mono text-[#5A6275] tabular-nums mt-0.5">
                              +{ans.pointsEarned} điểm
                            </span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                            <XCircle className="w-4 h-4" />
                            Chưa đúng
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ---------------- ACTIVE QUESTION STAGE ----------------
  const timeLimit = Math.max(1, currentQuestion.timeLimit);
  const timeLeft = Math.max(0, timeLimit - elapsedSec);
  const overtimeSec = Math.max(0, elapsedSec - timeLimit);
  const isOvertime = elapsedSec > timeLimit;

  return (
    <div className="min-h-screen bg-[#111622] text-white flex flex-col">
      {/* Top Play HUD */}
      <header className="border-b border-white/10 bg-[#161C2C]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="Thoát chế độ chơi"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="text-xs sm:text-sm font-medium text-slate-200 truncate tracking-wide">
              <span className="font-mono font-semibold text-white tabular-nums">
                {currentIdx + 1}/{orderedQuestions.length}
              </span>
              <span className="mx-2 text-slate-500" aria-hidden="true">
                ·
              </span>
              <span className="truncate">{quiz.title}</span>
            </div>
          </div>

          <div className="flex items-center gap-5 shrink-0 font-mono text-xs sm:text-sm tabular-nums">
            <div className="flex items-center gap-1.5 text-amber-300">
              <Flame className="w-4 h-4" />
              <span>Chuỗi {streak}</span>
            </div>
            <div className="flex items-center gap-1.5 text-white font-semibold">
              <Trophy className="w-4 h-4 text-[#E879C4]" />
              <span>{score.toLocaleString('vi-VN')}</span>
            </div>
            <div
              className={`flex items-center gap-1.5 font-semibold ${
                isOvertime && !submittedState
                  ? 'text-amber-300'
                  : timeLeft <= 5 && !submittedState
                    ? 'text-amber-400'
                    : 'text-slate-200'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>{isOvertime ? `Quá giờ +${overtimeSec}s` : `${timeLeft}s`}</span>
            </div>
          </div>
        </div>

        {/* Continuous 60fps Speed Benchmark Progress Bar */}
        <div
          className={`h-1.5 w-full overflow-hidden transition-colors ${
            isOvertime ? 'bg-amber-500/20' : 'bg-white/10'
          }`}
        >
          <div
            ref={progressBarRef}
            className={`h-full w-full origin-left will-change-transform transition-colors duration-300 ${
              timeLeft <= 5 ? 'bg-amber-400' : 'bg-[#D946EF]'
            }`}
            style={{
              transform: `scaleX(${frozenProgressRatioRef.current ?? Math.max(0, Math.min(1, timeLeft / timeLimit))})`,
            }}
          />
        </div>
      </header>

      {/* Main Stage */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 flex flex-col justify-center gap-6">
        <div className="bg-[#1A2236] border border-white/10 rounded-xl p-6 sm:p-8 text-center">
          <p className="text-xs text-slate-400 mb-3 tracking-wide">
            {QUESTION_TYPE_META[currentQuestion.type].label}
          </p>

          {currentQuestion.imageUrl && (
            <div className="mb-5 flex justify-center">
              <img
                src={currentQuestion.imageUrl}
                alt="Minh họa câu hỏi"
                referrerPolicy="no-referrer"
                className="max-h-56 rounded-lg object-contain border border-white/10"
              />
            </div>
          )}

          <h2 className="text-xl sm:text-2xl font-display font-semibold text-white leading-snug text-balance">
            {currentQuestion.prompt}
          </h2>
        </div>

        {/* Interactive Video Panel */}
        {currentQuestion.type === 'interactive_video' && currentQuestion.videoUrl && (() => {
          const ytEmbed = extractYouTubeEmbedUrl(
            currentQuestion.videoUrl,
            currentQuestion.videoTimestampSec
          );
          return (
            <div className="bg-[#161D2F] border border-white/12 rounded-xl overflow-hidden">
              {ytEmbed ? (
                <div className="aspect-video w-full bg-black">
                  <iframe
                    src={ytEmbed}
                    title="Video tương tác"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                </div>
              ) : (
                <video
                  src={currentQuestion.videoUrl}
                  controls
                  className="w-full max-h-80 bg-black"
                />
              )}
            </div>
          );
        })()}

        {/* Answer Area */}
        {currentQuestion.type === 'fill_blank' ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!submittedState && textAnswer.trim()) {
                handleSubmitAnswer([], textAnswer);
              }
            }}
            className="bg-[#1A2236] border border-white/10 rounded-xl p-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
          >
            <input
              type="text"
              autoFocus
              disabled={Boolean(submittedState)}
              value={textAnswer}
              onChange={(e) => setTextAnswer(e.target.value)}
              placeholder="Nhập câu trả lời của bạn..."
              className="flex-1 px-4 py-3.5 text-base rounded-lg bg-[#111622] border border-white/20 text-white placeholder:text-slate-400 focus:border-[#E879C4] focus:outline-none disabled:opacity-70"
            />
            {!submittedState && (
              <button
                type="submit"
                disabled={!textAnswer.trim()}
                className="px-6 py-3.5 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors whitespace-nowrap cursor-pointer"
              >
                Gửi đáp án
              </button>
            )}
          </form>
        ) : isOptionChoiceType(currentQuestion.type) ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {currentQuestion.options.map((opt, idx) => {
                const theme = OPTION_THEMES[idx % OPTION_THEMES.length];
                const isSelected = selectedIds.includes(opt.id);

                let cardStyle = `${theme.bg} ${theme.hover} border-white/15 text-white`;
                if (submittedState) {
                  if (currentQuestion.type === 'poll') {
                    cardStyle = isSelected
                      ? `${theme.bg} border-white text-white ring-2 ring-white`
                      : 'bg-[#1A2236] border-white/10 text-slate-400 opacity-60';
                  } else if (opt.isCorrect) {
                    cardStyle = 'bg-emerald-700 border-emerald-400 text-white ring-2 ring-emerald-400';
                  } else if (isSelected && !opt.isCorrect) {
                    cardStyle = 'bg-rose-800 border-rose-400 text-white';
                  } else {
                    cardStyle = 'bg-[#1A2236] border-white/10 text-slate-400 opacity-50';
                  }
                } else if (currentQuestion.type === 'multi_select' && isSelected) {
                  cardStyle = `${theme.bg} border-white text-white ring-2 ring-white`;
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={Boolean(submittedState)}
                    onClick={() => {
                      if (currentQuestion.type === 'multi_select') {
                        setSelectedIds((prev) =>
                          prev.includes(opt.id)
                            ? prev.filter((id) => id !== opt.id)
                            : [...prev, opt.id]
                        );
                      } else {
                        handleSubmitAnswer([opt.id], '');
                      }
                    }}
                    className={`min-h-[84px] rounded-xl border p-4 text-left flex items-center gap-3.5 transition-all duration-150 cursor-pointer disabled:cursor-default ${cardStyle}`}
                  >
                    <span className="w-8 h-8 rounded-lg bg-black/25 font-mono text-sm font-semibold flex items-center justify-center shrink-0">
                      {theme.key}
                    </span>
                    <span className="text-base font-medium leading-snug flex-1">{opt.text}</span>
                    {submittedState && currentQuestion.type !== 'poll' && opt.isCorrect && (
                      <CheckCircle2 className="w-5 h-5 text-emerald-200 shrink-0" />
                    )}
                    {submittedState &&
                      currentQuestion.type !== 'poll' &&
                      isSelected &&
                      !opt.isCorrect && <XCircle className="w-5 h-5 text-rose-200 shrink-0" />}
                  </button>
                );
              })}
            </div>

            {currentQuestion.type === 'multi_select' && !submittedState && (
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={() => handleSubmitAnswer(selectedIds, '')}
                  className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer"
                >
                  Xác nhận {selectedIds.length} phương án đã chọn
                </button>
              </div>
            )}
          </div>
        ) : (
          <InteractiveQuestionPlayer
            key={currentQuestion.id}
            question={currentQuestion}
            disabled={Boolean(submittedState)}
            onSubmit={(payload, summaryText) => handleSubmitPayload(payload, summaryText)}
          />
        )}

        {/* Immediate Feedback Bar */}
        {submittedState && (
          <div
            className={`rounded-xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              submittedState.isPoll
                ? 'bg-[#1A2236] border-white/20 text-white'
                : submittedState.isCorrect
                  ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-50'
                  : 'bg-rose-950/90 border-rose-500/60 text-rose-50'
            }`}
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {submittedState.isPoll ? (
                  <>
                    <MessageSquare className="w-4 h-4 text-slate-300" />
                    <span>
                      {currentQuestion.type === 'open_ended'
                        ? 'Đã ghi nhận câu trả lời tự luận của bạn'
                        : 'Đã ghi nhận lựa chọn khảo sát của bạn'}
                    </span>
                  </>
                ) : submittedState.isCorrect ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="tabular-nums">
                      {submittedState.isOvertime
                        ? `Chính xác (quá mốc thời gian · ${submittedState.elapsedSec}s) · +${submittedState.pointsEarned.toLocaleString('vi-VN')} điểm`
                        : `Chính xác (${submittedState.elapsedSec}s) · +${submittedState.pointsEarned.toLocaleString('vi-VN')} điểm${
                            submittedState.streakBonus > 0
                              ? ` (gồm +${submittedState.streakBonus} thưởng chuỗi)`
                              : ''
                          }`}
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-rose-400" />
                    <span>Chưa chính xác</span>
                  </>
                )}
              </div>

              {currentQuestion.type === 'open_ended' && currentQuestion.sampleAnswer?.trim() && (
                <p className="text-xs text-slate-200/90 leading-relaxed max-w-2xl">
                  Đáp án tham khảo: {currentQuestion.sampleAnswer}
                </p>
              )}

              {!submittedState.isPoll &&
                !submittedState.isCorrect &&
                !isOptionChoiceType(currentQuestion.type) && (
                  <p className="text-xs text-rose-200 leading-relaxed max-w-2xl">
                    Đáp án đúng: {formatCorrectAnswerText(currentQuestion)}
                  </p>
                )}

              {showExplanation && currentQuestion.explanation && (
                <p className="text-xs text-slate-200/90 leading-relaxed max-w-2xl">
                  {currentQuestion.explanation}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={handleNextQuestion}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg bg-white text-[#141824] hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {currentIdx + 1 < orderedQuestions.length ? 'Câu tiếp theo' : 'Xem kết quả'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
