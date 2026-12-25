import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  MessageSquare,
  Search,
  X,
  XCircle,
  BarChart3,
} from 'lucide-react';
import type { QuizAttempt } from '../types/quiz';

interface ReportsViewProps {
  attempts: QuizAttempt[];
  loading: boolean;
}

function formatDateTime(ts: number): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function ReportsView({ attempts, loading }: ReportsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedAttempt, setSelectedAttempt] = useState<QuizAttempt | null>(null);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return attempts;
    return attempts.filter(
      (a) =>
        a.quizTitle.toLowerCase().includes(q) ||
        a.playerName.toLowerCase().includes(q) ||
        (a.sessionCode && a.sessionCode.includes(q)) ||
        a.subject.toLowerCase().includes(q)
    );
  }, [attempts, searchTerm]);

  const metrics = useMemo(() => {
    if (attempts.length === 0) {
      return { total: 0, avgAccuracy: 0, avgScore: 0, maxStreak: 0 };
    }
    const avgAccuracy = Math.round(
      attempts.reduce((sum, a) => sum + a.accuracy, 0) / attempts.length
    );
    const avgScore = Math.round(
      attempts.reduce((sum, a) => sum + a.score, 0) / attempts.length
    );
    const maxStreak = Math.max(...attempts.map((a) => a.bestStreak));
    return { total: attempts.length, avgAccuracy, avgScore, maxStreak };
  }, [attempts]);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#141824]">Báo cáo & Kết quả</h1>
          <p className="text-sm text-[#5A6275] mt-1">
            Lịch sử lượt làm bài và độ chính xác được cập nhật theo thời gian thực.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#727B8E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm theo tên bài, người chơi, mã phòng..."
            className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none"
          />
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E4E7EE] p-5">
          <div className="text-xs text-[#5A6275] mb-1">Tổng lượt hoàn thành</div>
          <div className="text-2xl font-mono font-bold text-[#141824] tabular-nums">
            {metrics.total}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E4E7EE] p-5">
          <div className="text-xs text-[#5A6275] mb-1">Độ chính xác trung bình</div>
          <div className="text-2xl font-mono font-bold text-[#881367] tabular-nums">
            {metrics.avgAccuracy}%
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E4E7EE] p-5">
          <div className="text-xs text-[#5A6275] mb-1">Điểm trung bình</div>
          <div className="text-2xl font-mono font-bold text-[#141824] tabular-nums">
            {metrics.avgScore.toLocaleString('vi-VN')}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E4E7EE] p-5">
          <div className="text-xs text-[#5A6275] mb-1">Chuỗi đúng kỷ lục</div>
          <div className="text-2xl font-mono font-bold text-[#141824] tabular-nums">
            {metrics.maxStreak}
          </div>
        </div>
      </div>

      {/* Attempts Table */}
      <section className="bg-white rounded-xl border border-[#E4E7EE] overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-sm text-[#5A6275]">
            Đang tải báo cáo...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <BarChart3 className="w-8 h-8 text-[#98A0B2] mx-auto" />
            <h3 className="text-base font-semibold text-[#141824]">Chưa có dữ liệu báo cáo</h3>
            <p className="text-sm text-[#5A6275] max-w-md mx-auto">
              Khi bạn hoặc học sinh hoàn thành một bộ câu hỏi, kết quả chi tiết sẽ xuất hiện tại đây
              ngay lập tức.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#ECEFF4] bg-[#F7F8FA] text-xs font-semibold text-[#5A6275]">
                  <th className="py-3.5 px-5">Bộ câu hỏi</th>
                  <th className="py-3.5 px-5">Người chơi</th>
                  <th className="py-3.5 px-5">Hình thức</th>
                  <th className="py-3.5 px-5 text-right">Độ chính xác</th>
                  <th className="py-3.5 px-5 text-right">Điểm số</th>
                  <th className="py-3.5 px-5 text-right">Thời gian</th>
                  <th className="py-3.5 px-5 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF4] text-sm">
                {filtered.map((att) => (
                  <tr key={att.id} className="hover:bg-[#FAFBFD]">
                    <td className="py-3.5 px-5">
                      <div className="font-semibold text-[#141824] line-clamp-1">
                        {att.quizTitle}
                      </div>
                      <div className="text-xs text-[#5A6275] mt-0.5 tabular-nums">
                        {att.subject} · {formatDateTime(att.completedAt)}
                      </div>
                    </td>
                    <td className="py-3.5 px-5 font-medium text-[#141824] whitespace-nowrap">
                      {att.playerName}
                    </td>
                    <td className="py-3.5 px-5 text-xs text-[#5A6275] whitespace-nowrap font-mono tabular-nums">
                      {att.sessionCode ? `Phòng ${att.sessionCode}` : 'Tự luyện'}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono text-xs font-semibold tabular-nums whitespace-nowrap">
                      <span
                        className={
                          att.accuracy >= 80
                            ? 'text-emerald-700'
                            : att.accuracy >= 50
                              ? 'text-amber-700'
                              : 'text-rose-700'
                        }
                      >
                        {att.accuracy}%
                      </span>
                      <span className="text-[#727B8E] font-normal ml-1.5">
                        ({att.correctCount}/{att.gradableQuestions})
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono font-bold text-[#881367] tabular-nums whitespace-nowrap">
                      {att.score.toLocaleString('vi-VN')}
                    </td>
                    <td className="py-3.5 px-5 text-right font-mono text-xs text-[#5A6275] tabular-nums whitespace-nowrap">
                      {att.totalTimeSec}s
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelectedAttempt(att)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border border-[#E4E7EE] text-[#141824] hover:bg-[#F3F5F8] cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Xem
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Attempt Detail Modal */}
      {selectedAttempt && (
        <div
          className="fixed inset-0 z-50 bg-[#141824]/50 flex items-center justify-center p-4"
          onClick={() => setSelectedAttempt(null)}
        >
          <div
            className="bg-white rounded-xl border border-[#E4E7EE] max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#ECEFF4] flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[#5A6275] tabular-nums">
                  {selectedAttempt.playerName} · {formatDateTime(selectedAttempt.completedAt)}
                  {selectedAttempt.sessionCode ? ` · Phòng ${selectedAttempt.sessionCode}` : ''}
                </p>
                <h2 className="text-lg font-bold text-[#141824] mt-0.5">
                  {selectedAttempt.quizTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAttempt(null)}
                className="p-1.5 rounded-lg text-[#5A6275] hover:bg-[#F3F5F8] cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto divide-y divide-[#ECEFF4]">
              {selectedAttempt.answers.map((ans, idx) => (
                <div key={`${ans.questionId}_${idx}`} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-4">
                    <div className="space-y-1 flex-1">
                      <div className="text-xs text-[#5A6275] tabular-nums">
                        Câu {idx + 1} · {ans.timeSpentSec}s
                      </div>
                      <p className="text-sm font-semibold text-[#141824]">{ans.questionPrompt}</p>
                      {ans.textAnswer && (
                        <p className="text-xs text-[#454D5E]">
                          Câu trả lời đã nhập:{' '}
                          <span className="font-medium text-[#141824]">{ans.textAnswer}</span>
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      {ans.isPoll ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#454D5E]">
                          <MessageSquare className="w-4 h-4" />
                          Khảo sát
                        </span>
                      ) : ans.isCorrect ? (
                        <div>
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                            <CheckCircle2 className="w-4 h-4" />
                            Đúng
                          </span>
                          <div className="text-xs font-mono text-[#5A6275] tabular-nums">
                            +{ans.pointsEarned}
                          </div>
                        </div>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
                          <XCircle className="w-4 h-4" />
                          Sai
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
