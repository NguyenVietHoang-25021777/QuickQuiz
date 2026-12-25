import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Link2,
  Play,
  Square,
  Trophy,
  Users,
  BarChart3,
} from 'lucide-react';
import { isNonGradableType, type GameSession, type SessionParticipant } from '../types/quiz';
import {
  normalizeFirebaseError,
  subscribeToParticipants,
  subscribeToSession,
  updateSessionStatus,
  type FirebaseServiceError,
} from '../services/quizService';

interface LiveHostRoomProps {
  initialSession: GameSession;
  onExit: () => void;
}

export function LiveHostRoom({ initialSession, onExit }: LiveHostRoomProps) {
  const [session, setSession] = useState<GameSession>(initialSession);
  const [participants, setParticipants] = useState<SessionParticipant[]>([]);
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'questions'>('leaderboard');
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState<FirebaseServiceError | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  useEffect(() => {
    const unsubSession = subscribeToSession(
      initialSession.id,
      (s) => {
        if (s) setSession(s);
      },
      (err) => setError(err)
    );
    const unsubParticipants = subscribeToParticipants(
      initialSession.id,
      (list) => setParticipants(list),
      (err) => setError(err)
    );
    return () => {
      unsubSession();
      unsubParticipants();
    };
  }, [initialSession.id]);

  const formattedCode = `${session.id.slice(0, 3)} ${session.id.slice(3)}`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(session.id);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleCopyLink = async () => {
    try {
      const url = `${window.location.origin}${window.location.pathname}?join=${session.id}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleChangeStatus = async (status: GameSession['status']) => {
    setUpdatingStatus(true);
    try {
      await updateSessionStatus(session.id, status);
    } catch (err) {
      setError(normalizeFirebaseError(err));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const statusText =
    session.status === 'waiting'
      ? 'Đang chờ người chơi vào phòng'
      : session.status === 'active'
        ? 'Phiên thi đang diễn ra'
        : 'Phiên thi đã kết thúc';

  const gradableQuestions = session.quizSnapshot.questions.filter((q) => !isNonGradableType(q.type));
  const finishedCount = participants.filter((p) => p.status === 'finished').length;
  const avgAccuracy = (() => {
    if (participants.length === 0 || gradableQuestions.length === 0) return 0;
    const totalAnsweredGradable = participants.reduce(
      (sum, p) => sum + p.answers.filter((a) => !a.isPoll).length,
      0
    );
    if (totalAnsweredGradable === 0) return 0;
    const totalCorrect = participants.reduce((sum, p) => sum + p.correctCount, 0);
    return Math.round((totalCorrect / totalAnsweredGradable) * 100);
  })();

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#141824] pb-16">
      <div className="bg-white border-b border-[#E4E7EE]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#E4E7EE] text-[#454D5E] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Rời phòng điều khiển
          </button>

          <div className="text-xs sm:text-sm font-medium text-[#454D5E] truncate">
            {session.quizTitle} · {statusText}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {session.status === 'waiting' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleChangeStatus('active')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                Bắt đầu ngay
              </button>
            )}
            {session.status === 'active' && (
              <button
                type="button"
                disabled={updatingStatus}
                onClick={() => handleChangeStatus('ended')}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#141824] text-white hover:bg-[#23293A] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5" />
                Kết thúc phiên
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        {error && (
          <div className="p-4 rounded-xl border border-rose-300 bg-rose-50 text-xs text-rose-900">
            {error.message}
          </div>
        )}

        {/* Room Join Code Banner */}
        <section className="bg-white rounded-xl border border-[#E4E7EE] p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-6 items-center">
          <div>
            <p className="text-xs font-medium text-[#5A6275] mb-1.5">
              Mã tham gia phòng thi · {session.mode === 'live' ? 'Chế độ trực tiếp' : 'Bài tập tự làm'}
            </p>
            <div className="font-mono text-4xl sm:text-5xl font-bold tracking-wider text-[#141824] tabular-nums mb-4">
              {formattedCode}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleCopyCode}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#141824] text-white hover:bg-[#23293A] cursor-pointer whitespace-nowrap"
              >
                {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedCode ? 'Đã sao chép mã' : 'Sao chép mã'}
              </button>
              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
                {copiedLink ? 'Đã sao chép liên kết' : 'Sao chép liên kết tham gia'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="p-4 rounded-lg bg-[#F7F8FA] border border-[#ECEFF4]">
              <div className="text-xs text-[#5A6275] mb-1">Người tham gia</div>
              <div className="text-2xl font-mono font-bold text-[#141824] tabular-nums">
                {participants.length}
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#F7F8FA] border border-[#ECEFF4]">
              <div className="text-xs text-[#5A6275] mb-1">Đã nộp bài</div>
              <div className="text-2xl font-mono font-bold text-[#141824] tabular-nums">
                {finishedCount}
              </div>
            </div>
            <div className="p-4 rounded-lg bg-[#F7F8FA] border border-[#ECEFF4]">
              <div className="text-xs text-[#5A6275] mb-1">Chính xác TB</div>
              <div className="text-2xl font-mono font-bold text-[#881367] tabular-nums">
                {avgAccuracy}%
              </div>
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex items-center gap-1 p-1 bg-[#ECEFF4] rounded-lg w-fit">
          <button
            type="button"
            onClick={() => setActiveTab('leaderboard')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'leaderboard'
                ? 'bg-white text-[#141824] shadow-sm'
                : 'text-[#5A6275] hover:text-[#141824]'
            }`}
          >
            <Trophy className="w-3.5 h-3.5" />
            Bảng xếp hạng ({participants.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('questions')}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'questions'
                ? 'bg-white text-[#141824] shadow-sm'
                : 'text-[#5A6275] hover:text-[#141824]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            Phân tích từng câu ({session.quizSnapshot.questions.length})
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === 'leaderboard' ? (
          <section className="bg-white rounded-xl border border-[#E4E7EE] overflow-hidden">
            {participants.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Users className="w-8 h-8 text-[#98A0B2] mx-auto" />
                <h3 className="text-base font-semibold text-[#141824]">
                  Chưa có người chơi nào tham gia
                </h3>
                <p className="text-sm text-[#5A6275] max-w-md mx-auto">
                  Chia sẻ mã <span className="font-mono font-semibold">{formattedCode}</span> hoặc
                  mở một tab mới vào mục Tham gia để kiểm tra bảng xếp hạng trực tiếp.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#ECEFF4] bg-[#F7F8FA] text-xs font-semibold text-[#5A6275]">
                      <th className="py-3.5 px-5">Hạng</th>
                      <th className="py-3.5 px-5">Người chơi</th>
                      <th className="py-3.5 px-5">Trạng thái</th>
                      <th className="py-3.5 px-5 text-right">Tiến độ</th>
                      <th className="py-3.5 px-5 text-right">Đúng</th>
                      <th className="py-3.5 px-5 text-right">Chuỗi tốt nhất</th>
                      <th className="py-3.5 px-5 text-right">Điểm số</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFF4] text-sm">
                    {participants.map((p, idx) => (
                      <tr key={p.id} className="hover:bg-[#FAFBFD]">
                        <td className="py-3.5 px-5 font-mono text-xs font-semibold text-[#5A6275] tabular-nums">
                          #{idx + 1}
                        </td>
                        <td className="py-3.5 px-5 font-semibold text-[#141824]">{p.name}</td>
                        <td className="py-3.5 px-5 text-xs text-[#5A6275]">
                          {p.status === 'finished'
                            ? 'Đã hoàn thành'
                            : p.status === 'playing'
                              ? 'Đang làm bài'
                              : 'Đang chờ bắt đầu'}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono text-xs text-[#454D5E] tabular-nums">
                          {p.totalAnswered}/{p.totalQuestions}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono text-xs text-emerald-700 font-semibold tabular-nums">
                          {p.correctCount}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono text-xs text-[#454D5E] tabular-nums">
                          {p.bestStreak}
                        </td>
                        <td className="py-3.5 px-5 text-right font-mono font-bold text-[#881367] tabular-nums">
                          {p.score.toLocaleString('vi-VN')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        ) : (
          <section className="space-y-3">
            {session.quizSnapshot.questions.map((q, idx) => {
              const responses = participants
                .map((p) => p.answers.find((a) => a.questionId === q.id))
                .filter(Boolean);
              const correctRes = responses.filter((r) => r?.isCorrect).length;
              const pct =
                responses.length > 0 ? Math.round((correctRes / responses.length) * 100) : 0;

              return (
                <div
                  key={q.id}
                  className="bg-white rounded-xl border border-[#E4E7EE] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="space-y-1 flex-1">
                    <div className="text-xs text-[#5A6275] tabular-nums">
                      Câu {idx + 1} · {responses.length} lượt trả lời
                    </div>
                    <p className="text-sm font-semibold text-[#141824]">{q.prompt}</p>
                  </div>
                  <div className="w-full sm:w-52 shrink-0">
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums mb-1.5">
                      <span className="text-[#5A6275]">
                        {isNonGradableType(q.type)
                          ? q.type === 'open_ended'
                            ? 'Tự luận'
                            : 'Khảo sát'
                          : 'Tỷ lệ đúng'}
                      </span>
                      <span className="font-semibold text-[#141824]">
                        {isNonGradableType(q.type) ? `${responses.length} phản hồi` : `${pct}%`}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[#ECEFF4] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isNonGradableType(q.type)
                            ? 'bg-[#1D4ED8]'
                            : pct >= 70
                              ? 'bg-emerald-600'
                              : pct >= 40
                                ? 'bg-amber-600'
                                : 'bg-rose-600'
                        }`}
                        style={{
                          width: `${isNonGradableType(q.type) ? (responses.length > 0 ? 100 : 0) : pct}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
