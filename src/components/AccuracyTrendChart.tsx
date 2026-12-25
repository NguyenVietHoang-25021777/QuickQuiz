import { useMemo, useState } from 'react';
import { TrendingUp, TrendingDown, Minus, BarChart3 } from 'lucide-react';
import type { QuizAttempt } from '../types/quiz';

export interface AccuracyPoint {
  attempt: QuizAttempt;
  attemptNumber: number;
  deltaFromPrev: number | null;
}

interface AccuracyTrendChartProps {
  attempts: QuizAttempt[];
  title?: string;
  subtitle?: string;
  compact?: boolean;
  onSelectAttempt?: (attempt: QuizAttempt) => void;
}

function formatShortDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '';
  }
}

export function buildChronologicalPoints(attempts: QuizAttempt[], maxPoints = 20): AccuracyPoint[] {
  const sorted = [...attempts].sort((a, b) => a.completedAt - b.completedAt);
  const offset = Math.max(0, sorted.length - maxPoints);
  const sliced = sorted.slice(offset);

  return sliced.map((attempt, idx) => {
    const prev = idx > 0 ? sliced[idx - 1] : offset > 0 ? sorted[offset - 1] : null;
    const deltaFromPrev = prev ? attempt.accuracy - prev.accuracy : null;
    return {
      attempt,
      attemptNumber: offset + idx + 1,
      deltaFromPrev,
    };
  });
}

function getAccuracyStrokeColor(accuracy: number): string {
  if (accuracy >= 80) return '#059669';
  if (accuracy >= 50) return '#D97706';
  return '#E11D48';
}

export function AccuracyTrendChart({
  attempts,
  title = 'Biểu đồ tỷ lệ trả lời đúng qua từng lần làm',
  subtitle,
  compact = false,
  onSelectAttempt,
}: AccuracyTrendChartProps) {
  const points = useMemo(() => buildChronologicalPoints(attempts, 20), [attempts]);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const summary = useMemo(() => {
    if (points.length === 0) {
      return { latest: null as AccuracyPoint | null, best: 0, overallDelta: null as number | null };
    }
    const latest = points[points.length - 1];
    const best = Math.max(...points.map((p) => p.attempt.accuracy));
    const overallDelta =
      points.length >= 2 ? latest.attempt.accuracy - points[0].attempt.accuracy : null;
    return { latest, best, overallDelta };
  }, [points]);

  if (points.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-[#E4E7EE] p-6 text-center space-y-2">
        <BarChart3 className="w-7 h-7 text-[#98A0B2] mx-auto" />
        <p className="text-sm font-semibold text-[#141824]">{title}</p>
        <p className="text-xs text-[#5A6275]">
          Hoàn thành ít nhất 1 lượt làm bài để bắt đầu theo dõi biểu đồ độ chính xác.
        </p>
      </div>
    );
  }

  const resolvedIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < points.length
      ? activeIndex
      : points.length - 1;
  const focusedPoint = points[resolvedIndex];

  // SVG coordinate system
  const svgWidth = 760;
  const svgHeight = compact ? 200 : 240;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 22;
  const padBottom = 34;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const getX = (idx: number) => {
    if (points.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (points.length - 1)) * plotW;
  };
  const getY = (accuracy: number) => {
    const clamped = Math.max(0, Math.min(100, accuracy));
    return padTop + ((100 - clamped) / 100) * plotH;
  };

  const coords = points.map((p, idx) => ({
    x: getX(idx),
    y: getY(p.attempt.accuracy),
    point: p,
    idx,
  }));

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    coords.length >= 2
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + plotH).toFixed(1)} Z`
      : '';

  const yTicks = [0, 25, 50, 75, 100];
  const latestDelta = summary.latest?.deltaFromPrev ?? null;

  return (
    <section className="bg-white rounded-xl border border-[#E4E7EE] p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#141824]">{title}</h2>
          <p className="text-xs text-[#5A6275] mt-0.5 tabular-nums">
            {subtitle ||
              `Theo dõi ${points.length} lần làm gần nhất · Di chuột hoặc nhấn vào từng điểm để xem chi tiết`}
          </p>
        </div>

        {/* Summary Trend Metrics */}
        <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums shrink-0">
          <div>
            <span className="text-[#5A6275] block">Lần gần nhất</span>
            <span className="font-mono font-bold text-sm text-[#141824]">
              {summary.latest?.attempt.accuracy ?? 0}%
            </span>
          </div>

          <div>
            <span className="text-[#5A6275] block">So với lần trước</span>
            {latestDelta === null ? (
              <span className="font-mono font-semibold text-sm text-[#5A6275]">Lần đầu</span>
            ) : latestDelta > 0 ? (
              <span className="inline-flex items-center gap-0.5 font-mono font-bold text-sm text-emerald-700">
                <TrendingUp className="w-3.5 h-3.5" />+{latestDelta}%
              </span>
            ) : latestDelta < 0 ? (
              <span className="inline-flex items-center gap-0.5 font-mono font-bold text-sm text-rose-700">
                <TrendingDown className="w-3.5 h-3.5" />
                {latestDelta}%
              </span>
            ) : (
              <span className="inline-flex items-center gap-0.5 font-mono font-semibold text-sm text-[#5A6275]">
                <Minus className="w-3.5 h-3.5" />
                0%
              </span>
            )}
          </div>

          <div>
            <span className="text-[#5A6275] block">Cao nhất</span>
            <span className="font-mono font-bold text-sm text-[#881367]">{summary.best}%</span>
          </div>
        </div>
      </div>

      {/* Responsive SVG Line & Area Chart */}
      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto min-w-[440px] select-none"
          role="img"
          aria-label={title}
        >
          <defs>
            <linearGradient id="accuracyAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#881367" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#881367" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Y-Axis Gridlines */}
          {yTicks.map((tick) => {
            const y = getY(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={svgWidth - padRight}
                  y2={y}
                  stroke={tick === 0 ? '#D7DCE5' : '#ECEFF4'}
                  strokeDasharray={tick === 0 ? undefined : '4 4'}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize="11"
                  fill="#727B8E"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* Area Fill */}
          {areaPath && <path d={areaPath} fill="url(#accuracyAreaGrad)" />}

          {/* Trend Line */}
          {coords.length >= 2 && (
            <path
              d={linePath}
              fill="none"
              stroke="#881367"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Active vertical guide */}
          {coords[resolvedIndex] && (
            <line
              x1={coords[resolvedIndex].x}
              y1={padTop}
              x2={coords[resolvedIndex].x}
              y2={padTop + plotH}
              stroke="#881367"
              strokeOpacity={0.25}
              strokeDasharray="3 3"
              strokeWidth={1.5}
            />
          )}

          {/* Data Nodes + X-axis labels */}
          {coords.map(({ x, y, point, idx }) => {
            const isFocused = idx === resolvedIndex;
            const nodeColor = getAccuracyStrokeColor(point.attempt.accuracy);
            const showXLabel =
              points.length <= 10 ||
              idx === 0 ||
              idx === points.length - 1 ||
              idx % Math.ceil(points.length / 8) === 0 ||
              isFocused;

            return (
              <g
                key={`${point.attempt.id || point.attempt.completedAt}_${idx}`}
                className="cursor-pointer"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  setActiveIndex(idx);
                  if (onSelectAttempt) onSelectAttempt(point.attempt);
                }}
              >
                {/* Invisible hit target for easy hover/click */}
                <circle cx={x} cy={y} r={16} fill="transparent" />

                {/* Value label above focused or sparse points */}
                {(isFocused || points.length <= 8) && (
                  <text
                    x={x}
                    y={Math.max(12, y - 10)}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight={isFocused ? 700 : 600}
                    fill={isFocused ? '#141824' : '#5A6275'}
                    fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
                  >
                    {point.attempt.accuracy}%
                  </text>
                )}

                {/* Visible node dot */}
                <circle
                  cx={x}
                  cy={y}
                  r={isFocused ? 6.5 : 4.5}
                  fill={nodeColor}
                  stroke="#FFFFFF"
                  strokeWidth={2}
                />

                {/* X-axis label */}
                {showXLabel && (
                  <text
                    x={x}
                    y={svgHeight - 10}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight={isFocused ? 700 : 500}
                    fill={isFocused ? '#141824' : '#727B8E'}
                  >
                    Lần {point.attemptNumber}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Focused Attempt Detail Bar */}
      {focusedPoint && (
        <div className="rounded-lg bg-[#F7F8FA] border border-[#ECEFF4] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
            <span className="font-mono font-bold text-[#881367] tabular-nums">
              Lần {focusedPoint.attemptNumber}
            </span>
            <span className="font-semibold text-[#141824] truncate max-w-[260px]">
              {focusedPoint.attempt.quizTitle}
            </span>
            <span className="text-[#727B8E] tabular-nums">
              · {formatShortDate(focusedPoint.attempt.completedAt)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums shrink-0">
            <span className="font-bold text-[#141824]">
              Đúng {focusedPoint.attempt.accuracy}% ({focusedPoint.attempt.correctCount}/
              {focusedPoint.attempt.gradableQuestions})
            </span>
            {focusedPoint.deltaFromPrev !== null && (
              <span
                className={`font-semibold ${
                  focusedPoint.deltaFromPrev > 0
                    ? 'text-emerald-700'
                    : focusedPoint.deltaFromPrev < 0
                      ? 'text-rose-700'
                      : 'text-[#5A6275]'
                }`}
              >
                {focusedPoint.deltaFromPrev > 0
                  ? `+${focusedPoint.deltaFromPrev}%`
                  : `${focusedPoint.deltaFromPrev}%`}{' '}
                so với lần trước
              </span>
            )}
            <span className="text-[#5A6275]">
              {focusedPoint.attempt.score.toLocaleString('vi-VN')} điểm
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
