import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  MessageSquare,
  Search,
  TrendingDown,
  TrendingUp,
  Minus,
  X,
  XCircle,
  BarChart3,
} from 'lucide-react';
import type { QuizAttempt } from '../types/quiz';
import { AccuracyTrendChart } from './AccuracyTrendChart';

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
  const [selectedQuizFilter, setSelectedQuizFilter] = useState<string>('ALL');
  const [selectedAttempt, setSelectedAttempt] = useState<QuizAttempt | null>(null);

  // Unique quizzes present in attempts so users can track accuracy progression per quiz
  const quizOptions = useMemo(() => {
    const map = new Map<string, { id: string; title: string; count: number }>();
    for (const att of attempts) {
      const key = att.quizId || att.quizTitle;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { id: key, title: att.quizTitle, count: 1 });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [attempts]);

  // Compute chronological attempt index and delta vs previous attempt of the SAME quiz
  const attemptProgressionMap = useMemo(() => {
    const byQuiz = new Map<string, QuizAttempt[]>();
    for (const att of attempts) {
      const key = att.quizId || att.quizTitle;
      const list = byQuiz.get(key) ?? [];
      list.push(att);
      byQuiz.set(key, list);
    }
    const meta = new Map<string, { attemptNumber: number; delta: number | null }>();
    byQuiz.forEach((list) => {
      const chronological = [...list].sort((a, b) => a.completedAt - b.completedAt);
      chronological.forEach((att, idx) => {
        const prev = idx > 0 ? chronological[idx - 1] : null;
        meta.set(att.id, {
          attemptNumber: idx + 1,
          delta: prev ? att.accuracy - prev.accuracy : null,
        });
      });
    });
    return meta;
  }, [attempts]);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return attempts.filter((a) => {
      const quizKey = a.quizId || a.quizTitle;
      if (selectedQuizFilter !== 'ALL' && quizKey !== selectedQuizFilter) return false;
      if (!q) return true;
      return (
        a.quizTitle.toLowerCase().includes(q) ||
        a.playerName.toLowerCase().includes(q) ||
        (a.sessionCode && a.sessionCode.includes(q)) ||
        a.subject.toLowerCase().includes(q)
      );
    });
  }, [attempts, searchTerm, selectedQuizFilter]);

  const metrics = useMemo(() => {
    if (filtered.length === 0) {
      return { total: 0, avgAccuracy: 0, avgScore: 0, maxStreak: 0 };
    }
    const avgAccuracy = Math.round(
      filtered.reduce((sum, a) => sum + a.accuracy, 0) / filtered.length
    );
    const avgScore = Math.round(
      filtered.reduce((sum, a) => sum + a.score, 0) / filtered.length
    );
    const maxStreak = Math.max(...filtered.map((a) => a.bestStreak));
    return { total: filtered.length, avgAccuracy, avgScore, maxStreak };
  }, [filtered]);

  const selectedQuizMeta = quizOptions.find((q) => q.id === selectedQuizFilter);

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#141824]">Báo cáo & Kết quả</h1>
          <p className="text-sm text-[#5A6275] mt-1">
            Lịch sử lượt làm bài và độ chính xác được cập nhật theo thời gian thực.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full sm:w-auto">
          {quizOptions.length > 0 && (
            <select
              value={selectedQuizFilter}
              onChange={(e) => setSelectedQuizFilter(e.target.value)}
              aria-label="Lọc theo bộ câu hỏi"
              className="px-3 py-2 text-sm rounded-lg border border-[#D7DCE5] bg-white text-[#141824] focus:border-[#881367] focus:outline-none sm:max-w-[230px]"
            >
              <option value="ALL">Tất cả bộ câu hỏi ({attempts.length})</option>
              {quizOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.title} ({opt.count} lần)
                </option>
              ))}
            </select>
          )}
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-[#727B8E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Tìm tên bài, người chơi, mã phòng..."
              className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none"
            />
          </div>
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

      {/* Accuracy Progress Chart */}
      {!loading && (
        <AccuracyTrendChart
          attempts={filtered}
          title={
            selectedQuizMeta
              ? `Biểu đồ tỷ lệ đúng · ${selectedQuizMeta.title}`
              : 'Biểu đồ theo dõi tỷ lệ trả lời đúng qua từng lần làm'
          }
          subtitle={
            selectedQuizMeta
              ? `Theo dõi sự thay đổi độ chính xác qua ${filtered.length} lần làm bộ đề này`
              : `Theo dõi ${Math.min(filtered.length, 20)} lần làm gần nhất · Chọn từng bộ câu hỏi phía trên để so sánh riêng`
          }
          onSelectAttempt={(att) => setSelectedAttempt(att)}
        />
      )}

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
                  <th className="py-3.5 px-5 text-right">Thay đổi</th>
                  <th className="py-3.5 px-5 text-right">Điểm số</th>
                  <th className="py-3.5 px-5 text-right">Thời gian</th>
                  <th className="py-3.5 px-5 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFF4] text-sm">
                {filtered.map((att) => {
                  const prog = attemptProgressionMap.get(att.id);
                  return (
                    <tr key={att.id} className="hover:bg-[#FAFBFD]">
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-[#141824] line-clamp-1">
                          {att.quizTitle}
                        </div>
                        <div className="text-xs text-[#5A6275] mt-0.5 tabular-nums">
                          {prog ? `Lần ${prog.attemptNumber} · ` : ''}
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
                      <td className="py-3.5 px-5 text-right font-mono text-xs tabular-nums whitespace-nowrap">
                        {prog?.delta === null || prog?.delta === undefined ? (
                          <span className="text-[#727B8E]">Lần đầu</span>
                        ) : prog.delta > 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                            <TrendingUp className="w-3.5 h-3.5" />+{prog.delta}%
                          </span>
                        ) : prog.delta < 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-rose-700">
                            <TrendingDown className="w-3.5 h-3.5" />
                            {prog.delta}%
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-[#5A6275]">
                            <Minus className="w-3.5 h-3.5" />
                            0%
                          </span>
                        )}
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
                  );
                })}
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
