import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  GripVertical,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  OPTION_THEMES,
  evaluatePassageSubQuestion,
  getEffectivePassageSubQuestions,
  normalizeAnswerText,
  type InteractiveAnswerPayload,
  type PassageSubAnswer,
  type QuizQuestion,
} from '../types/quiz';

interface InteractiveQuestionPlayerProps {
  question: QuizQuestion;
  disabled: boolean;
  onSubmit: (payload: InteractiveAnswerPayload, summaryText: string) => void;
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const copy = [...items];
  let seed = 0;
  for (let i = 0; i < seedStr.length; i++) {
    seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function splitTemplateTokens(template: string): Array<{ kind: 'text'; value: string } | { kind: 'slot'; index: number }> {
  const result: Array<{ kind: 'text'; value: string } | { kind: 'slot'; index: number }> = [];
  const regex = /\[\[(\d+)\]\]/g;
  let lastIdx = 0;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(template)) !== null) {
    if (m.index > lastIdx) {
      result.push({ kind: 'text', value: template.slice(lastIdx, m.index) });
    }
    result.push({ kind: 'slot', index: Number(m[1]) - 1 });
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < template.length) {
    result.push({ kind: 'text', value: template.slice(lastIdx) });
  }
  return result;
}

const PAIR_BADGE_COLORS = [
  'bg-[#1D4ED8] text-white',
  'bg-[#0F766E] text-white',
  'bg-[#B45309] text-white',
  'bg-[#BE123C] text-white',
  'bg-[#6D28D9] text-white',
  'bg-[#0369A1] text-white',
];

export function InteractiveQuestionPlayer({
  question,
  disabled,
  onSubmit,
}: InteractiveQuestionPlayerProps) {
  // Open ended
  const [openText, setOpenText] = useState('');

  // Passage (multiple sub-questions underneath shared reading passage)
  const [passageAnswers, setPassageAnswers] = useState<Record<string, PassageSubAnswer>>({});

  // Fill table
  const [tableAnswers, setTableAnswers] = useState<Record<string, string>>({});

  // Drag & drop + Dropdown
  const [blankAnswers, setBlankAnswers] = useState<Record<string, string>>({});
  const [pickedChip, setPickedChip] = useState<string | null>(null);

  // Categorize
  const [categoryAssignments, setCategoryAssignments] = useState<Record<string, string>>({});
  const [pickedCatItem, setPickedCatItem] = useState<string | null>(null);

  // Reorder
  const initialReorderIds = useMemo(() => {
    const items = question.reorderItems ?? [];
    const shuffled = deterministicShuffle(items, `${question.id}_ord`);
    // Ensure not already identical if >= 2 items
    if (
      shuffled.length >= 2 &&
      shuffled.every((it, i) => it.id === items[i].id)
    ) {
      [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    }
    return shuffled.map((i) => i.id);
  }, [question.id, question.reorderItems]);
  const [orderedIds, setOrderedIds] = useState<string[]>(initialReorderIds);
  const [draggedOrderIdx, setDraggedOrderIdx] = useState<number | null>(null);

  // Matching
  const shuffledRightPairs = useMemo(
    () => deterministicShuffle(question.matchingPairs ?? [], `${question.id}_match`),
    [question.id, question.matchingPairs]
  );
  const [activeLeftId, setActiveLeftId] = useState<string | null>(null);
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});

  // Hot text
  const [hotTextIds, setHotTextIds] = useState<string[]>([]);

  // Match table
  const [matchTableSelections, setMatchTableSelections] = useState<Record<string, number>>({});

  // Derived banks
  const dragBank = useMemo(() => {
    if (question.type !== 'drag_drop') return [];
    const all = [
      ...(question.blankSlots ?? []).map((s) => s.correctAnswer).filter(Boolean),
      ...(question.extraBankItems ?? []).filter(Boolean),
    ];
    return deterministicShuffle(all, `${question.id}_bank`);
  }, [question.id, question.type, question.blankSlots, question.extraBankItems]);

  const allCategoryItems = useMemo(() => {
    if (question.type !== 'categorize') return [];
    const items = (question.categories ?? [])
      .flatMap((c) => c.items)
      .filter((s) => s.trim().length > 0);
    return deterministicShuffle(items, `${question.id}_cat`);
  }, [question.id, question.type, question.categories]);

  // ---------------- 0. PASSAGE (1 reading passage + multiple questions underneath) ----------------
  if (question.type === 'passage') {
    const subs = getEffectivePassageSubQuestions(question);

    const setSubSelection = (subId: string, optionId: string, isMulti: boolean) => {
      if (disabled) return;
      setPassageAnswers((prev) => {
        const cur = prev[subId]?.selectedOptionIds ?? [];
        const nextIds = isMulti
          ? cur.includes(optionId)
            ? cur.filter((id) => id !== optionId)
            : [...cur, optionId]
          : [optionId];
        return {
          ...prev,
          [subId]: { ...prev[subId], selectedOptionIds: nextIds },
        };
      });
    };

    const setSubText = (subId: string, text: string) => {
      if (disabled) return;
      setPassageAnswers((prev) => ({
        ...prev,
        [subId]: { ...prev[subId], textAnswer: text },
      }));
    };

    const answeredCount = subs.filter((sub) => {
      const a = passageAnswers[sub.id];
      if (!a) return false;
      if (sub.type === 'fill_blank') return Boolean(a.textAnswer?.trim());
      return (a.selectedOptionIds?.length ?? 0) > 0;
    }).length;

    const allAnswered = subs.length > 0 && answeredCount === subs.length;

    return (
      <div className="space-y-5">
        {/* Shared Reading Passage */}
        {question.passageText && (
          <div className="bg-[#161D2F] border border-white/15 rounded-xl p-5 sm:p-6 space-y-2.5 text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                <BookOpen className="w-4 h-4 text-[#E879C4]" />
                Đoạn văn đề bài
              </div>
              <span className="text-xs text-slate-400 tabular-nums">
                {subs.length} câu hỏi bên dưới
              </span>
            </div>
            <div className="max-h-72 overflow-y-auto text-sm sm:text-base text-slate-100 leading-relaxed whitespace-pre-line pr-2">
              {question.passageText}
            </div>
          </div>
        )}

        {/* All Questions Underneath */}
        <div className="space-y-4">
          {subs.map((sub, sIdx) => {
            const subAns = passageAnswers[sub.id];
            const subIsCorrect = disabled ? evaluatePassageSubQuestion(sub, subAns) : false;
            const selectedIds = subAns?.selectedOptionIds ?? [];

            return (
              <div
                key={sub.id}
                className={`rounded-xl border p-5 space-y-3.5 text-left transition-colors ${
                  disabled
                    ? subIsCorrect
                      ? 'bg-emerald-950/35 border-emerald-500/50'
                      : 'bg-rose-950/35 border-rose-500/50'
                    : 'bg-[#1A2236] border-white/12'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-slate-400 tabular-nums">
                      Câu {sIdx + 1}/{subs.length} ·{' '}
                      {sub.type === 'multi_select'
                        ? 'Chọn nhiều đáp án'
                        : sub.type === 'true_false'
                          ? 'Đúng / Sai'
                          : sub.type === 'fill_blank'
                            ? 'Điền vào chỗ trống'
                            : 'Chọn 1 đáp án'}
                    </div>
                    <h3 className="text-base font-semibold text-white leading-snug">
                      {sub.prompt}
                    </h3>
                  </div>

                  {disabled && (
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                        subIsCorrect ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {subIsCorrect ? (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          Đúng
                        </>
                      ) : (
                        <>
                          <XCircle className="w-4 h-4" />
                          Chưa đúng
                        </>
                      )}
                    </span>
                  )}
                </div>

                {sub.type === 'fill_blank' ? (
                  <div className="space-y-1.5">
                    <input
                      type="text"
                      disabled={disabled}
                      value={subAns?.textAnswer ?? ''}
                      onChange={(e) => setSubText(sub.id, e.target.value)}
                      placeholder="Nhập câu trả lời cho câu này..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#111622] border border-white/20 text-white placeholder:text-slate-400 focus:border-[#E879C4] focus:outline-none disabled:opacity-75"
                    />
                    {disabled && !subIsCorrect && (
                      <p className="text-xs text-emerald-300">
                        Đáp án đúng: {sub.acceptedAnswers.join(' / ')}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {sub.options.map((opt, oIdx) => {
                      const theme = OPTION_THEMES[oIdx % OPTION_THEMES.length];
                      const isSelected = selectedIds.includes(opt.id);

                      let btnStyle =
                        'bg-[#111622] border-white/15 text-slate-100 hover:border-white/40';
                      if (disabled) {
                        if (opt.isCorrect) {
                          btnStyle =
                            'bg-emerald-800/80 border-emerald-400 text-white ring-1 ring-emerald-400';
                        } else if (isSelected && !opt.isCorrect) {
                          btnStyle = 'bg-rose-900/80 border-rose-400 text-white';
                        } else {
                          btnStyle = 'bg-[#111622]/60 border-white/10 text-slate-400 opacity-60';
                        }
                      } else if (isSelected) {
                        btnStyle = `${theme.bg} border-white text-white ring-2 ring-white/80`;
                      }

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            setSubSelection(sub.id, opt.id, sub.type === 'multi_select')
                          }
                          className={`rounded-lg border px-3.5 py-3 text-left text-sm flex items-center gap-3 transition-all cursor-pointer disabled:cursor-default ${btnStyle}`}
                        >
                          <span
                            className={`w-7 h-7 rounded-md text-xs font-mono font-semibold flex items-center justify-center shrink-0 ${
                              isSelected || (disabled && opt.isCorrect)
                                ? 'bg-black/25 text-white'
                                : `${theme.bg} text-white`
                            }`}
                          >
                            {theme.key}
                          </span>
                          <span className="flex-1 leading-snug">{opt.text}</span>
                          {disabled && opt.isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-200 shrink-0" />
                          )}
                          {disabled && isSelected && !opt.isCorrect && (
                            <XCircle className="w-4 h-4 text-rose-200 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {disabled && sub.explanation && (
                  <p className="text-xs text-slate-300 leading-relaxed pt-1">
                    Giải thích: {sub.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Submit Bar */}
        {!disabled && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-slate-300 tabular-nums">
              Đã trả lời {answeredCount}/{subs.length} câu
            </span>
            <button
              type="button"
              disabled={!allAnswered}
              onClick={() => {
                const summary = subs
                  .map((sub, idx) => {
                    const a = passageAnswers[sub.id];
                    if (sub.type === 'fill_blank') {
                      return `(${idx + 1}) ${a?.textAnswer?.trim() || '—'}`;
                    }
                    const chosenTexts = sub.options
                      .filter((o) => a?.selectedOptionIds?.includes(o.id))
                      .map((o) => o.text)
                      .join(', ');
                    return `(${idx + 1}) ${chosenTexts || '—'}`;
                  })
                  .join(' · ');
                onSubmit({ passageAnswers }, summary);
              }}
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
            >
              Xác nhận {subs.length} câu trả lời
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 1. OPEN ENDED ----------------
  if (question.type === 'open_ended') {
    return (
      <div className="bg-[#1A2236] border border-white/10 rounded-xl p-6 space-y-4">
        <textarea
          rows={4}
          disabled={disabled}
          value={openText}
          onChange={(e) => setOpenText(e.target.value)}
          placeholder="Nhập câu trả lời của bạn tại đây..."
          className="w-full p-4 text-sm sm:text-base rounded-lg bg-[#111622] border border-white/20 text-white placeholder:text-slate-400 focus:border-[#E879C4] focus:outline-none disabled:opacity-75"
        />
        {disabled && question.sampleAnswer && (
          <div className="p-4 rounded-lg bg-white/5 border border-white/15 text-xs sm:text-sm text-slate-200 space-y-1">
            <div className="font-semibold text-white">Đáp án gợi ý từ giáo viên:</div>
            <p className="leading-relaxed whitespace-pre-wrap">{question.sampleAnswer}</p>
          </div>
        )}
        {!disabled && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={!openText.trim()}
              onClick={() =>
                onSubmit({ textAnswer: openText.trim() }, openText.trim())
              }
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Gửi câu trả lời
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 2. FILL TABLE ----------------
  if (question.type === 'fill_table' && question.tableConfig) {
    const cfg = question.tableConfig;
    const totalBlanks = cfg.rows.reduce(
      (sum, r) => sum + r.filter((c) => c.isBlank).length,
      0
    );
    const filledBlanks = Object.values(tableAnswers).filter((v) => v.trim().length > 0).length;

    return (
      <div className="bg-[#1A2236] border border-white/10 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                {cfg.headers.map((h, i) => (
                  <th
                    key={i}
                    className="py-3 px-4 text-left font-semibold text-slate-200 bg-[#111622] border border-white/15"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cfg.rows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => {
                    const key = `${rIdx}_${cIdx}`;
                    const userVal = tableAnswers[key] ?? '';
                    const isRight =
                      disabled &&
                      cell.isBlank &&
                      normalizeAnswerText(userVal) === normalizeAnswerText(cell.value);
                    return (
                      <td
                        key={cIdx}
                        className="p-3 border border-white/15 bg-[#161D2F] text-slate-100"
                      >
                        {cell.isBlank ? (
                          <div className="space-y-1">
                            <input
                              type="text"
                              disabled={disabled}
                              value={userVal}
                              onChange={(e) =>
                                setTableAnswers((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              placeholder="Điền đáp án..."
                              className={`w-full px-3 py-2 text-sm rounded-lg bg-[#111622] border focus:outline-none ${
                                disabled
                                  ? isRight
                                    ? 'border-emerald-400 text-emerald-200'
                                    : 'border-rose-400 text-rose-200'
                                  : 'border-[#E879C4]/60 text-white focus:border-[#E879C4]'
                              }`}
                            />
                            {disabled && !isRight && (
                              <div className="text-xs text-emerald-300">
                                Đúng: {cell.value}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span>{cell.value}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!disabled && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={filledBlanks < totalBlanks}
              onClick={() =>
                onSubmit(
                  { tableAnswers },
                  `Đã điền ${filledBlanks}/${totalBlanks} ô bảng`
                )
              }
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Xác nhận bảng ({filledBlanks}/{totalBlanks} ô)
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 3. DRAG & DROP ----------------
  if (question.type === 'drag_drop') {
    const slots = question.blankSlots ?? [];
    const tokens = splitTemplateTokens(question.blankTemplate ?? '');
    const usedValues = Object.values(blankAnswers);
    // Compute remaining available chips respecting duplicates
    const remainingCounts = new Map<string, number>();
    dragBank.forEach((v) => remainingCounts.set(v, (remainingCounts.get(v) ?? 0) + 1));
    usedValues.forEach((v) => {
      const curr = remainingCounts.get(v) ?? 0;
      if (curr > 0) remainingCounts.set(v, curr - 1);
    });

    const placeValueInSlot = (slotId: string, val: string) => {
      if (disabled) return;
      setBlankAnswers((prev) => ({ ...prev, [slotId]: val }));
      setPickedChip(null);
    };

    const filledCount = slots.filter((s) => Boolean(blankAnswers[s.id])).length;

    return (
      <div className="bg-[#1A2236] border border-white/10 rounded-xl p-6 space-y-6">
        <div className="text-base sm:text-lg leading-[2.4] text-slate-100">
          {tokens.map((tok, i) => {
            if (tok.kind === 'text') return <span key={i}>{tok.value}</span>;
            const slot = slots[tok.index];
            if (!slot) return null;
            const val = blankAnswers[slot.id];
            const isRight =
              disabled &&
              normalizeAnswerText(val ?? '') === normalizeAnswerText(slot.correctAnswer);

            return (
              <span key={slot.id} className="inline-flex items-center align-middle mx-1.5">
                <button
                  type="button"
                  disabled={disabled}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dropped = e.dataTransfer.getData('text/plain');
                    if (dropped) placeValueInSlot(slot.id, dropped);
                  }}
                  onClick={() => {
                    if (disabled) return;
                    if (pickedChip) {
                      placeValueInSlot(slot.id, pickedChip);
                    } else if (val) {
                      setBlankAnswers((prev) => {
                        const next = { ...prev };
                        delete next[slot.id];
                        return next;
                      });
                    }
                  }}
                  className={`min-w-[110px] px-3 py-1 rounded-lg border-2 text-sm font-semibold transition-colors cursor-pointer ${
                    disabled
                      ? isRight
                        ? 'border-emerald-400 bg-emerald-900/50 text-emerald-100'
                        : 'border-rose-400 bg-rose-900/50 text-rose-100'
                      : val
                        ? 'border-[#E879C4] bg-[#881367] text-white'
                        : pickedChip
                          ? 'border-dashed border-amber-300 bg-amber-400/15 text-amber-200'
                          : 'border-dashed border-white/35 bg-[#111622] text-slate-400'
                  }`}
                >
                  {val || `Ô trống ${tok.index + 1}`}
                </button>
                {disabled && !isRight && (
                  <span className="ml-1.5 text-xs font-medium text-emerald-300">
                    ({slot.correctAnswer})
                  </span>
                )}
              </span>
            );
          })}
        </div>

        {/* Word Bank */}
        {!disabled && (
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-300">
              <span>
                Kéo thẻ thả vào ô trống (hoặc nhấn chọn một thẻ rồi nhấn vào ô trống):
              </span>
              {filledCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setBlankAnswers({});
                    setPickedChip(null);
                  }}
                  className="inline-flex items-center gap-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Đặt lại
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2.5">
              {dragBank.map((chip, idx) => {
                const avail = remainingCounts.get(chip) ?? 0;
                // Track how many times this chip appeared before idx so duplicates stay accurate
                const priorCount = dragBank.slice(0, idx).filter((c) => c === chip).length;
                const isAvailable = priorCount < avail;
                const isPicked = pickedChip === chip;

                return (
                  <button
                    key={`${chip}_${idx}`}
                    type="button"
                    draggable={isAvailable}
                    disabled={!isAvailable}
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', chip);
                      setPickedChip(chip);
                    }}
                    onClick={() => setPickedChip(isPicked ? null : chip)}
                    className={`px-3.5 py-2 rounded-lg border text-sm font-semibold transition-all cursor-pointer ${
                      !isAvailable
                        ? 'opacity-25 border-white/10 bg-white/5 text-slate-500 cursor-default'
                        : isPicked
                          ? 'border-amber-300 bg-amber-400 text-[#141824]'
                          : 'border-white/25 bg-[#111622] text-white hover:border-[#E879C4]'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {!disabled && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={filledCount < slots.length}
              onClick={() =>
                onSubmit(
                  { blankAnswers },
                  slots.map((s) => blankAnswers[s.id] ?? '').join(' · ')
                )
              }
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Xác nhận ({filledCount}/{slots.length})
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 4. DROPDOWN ----------------
  if (question.type === 'dropdown') {
    const slots = question.blankSlots ?? [];
    const tokens = splitTemplateTokens(question.blankTemplate ?? '');
    const filledCount = slots.filter((s) => Boolean(blankAnswers[s.id])).length;

    return (
      <div className="bg-[#1A2236] border border-white/10 rounded-xl p-6 space-y-6">
        <div className="text-base sm:text-lg leading-[2.5] text-slate-100">
          {tokens.map((tok, i) => {
            if (tok.kind === 'text') return <span key={i}>{tok.value}</span>;
            const slot = slots[tok.index];
            if (!slot) return null;
            const val = blankAnswers[slot.id] ?? '';
            const opts = deterministicShuffle(
              slot.options.filter((o) => o.trim().length > 0),
              `${question.id}_${slot.id}`
            );
            const isRight =
              disabled &&
              normalizeAnswerText(val) === normalizeAnswerText(slot.correctAnswer);

            return (
              <span key={slot.id} className="inline-flex items-center align-middle mx-1.5">
                <select
                  disabled={disabled}
                  value={val}
                  onChange={(e) =>
                    setBlankAnswers((prev) => ({ ...prev, [slot.id]: e.target.value }))
                  }
                  className={`px-3 py-1.5 rounded-lg border text-sm font-semibold bg-[#111622] focus:outline-none cursor-pointer ${
                    disabled
                      ? isRight
                        ? 'border-emerald-400 text-emerald-200'
                        : 'border-rose-400 text-rose-200'
                      : 'border-[#E879C4]/70 text-white focus:border-[#E879C4]'
                  }`}
                >
                  <option value="">-- Chọn --</option>
                  {opts.map((o, oi) => (
                    <option key={oi} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
                {disabled && !isRight && (
                  <span className="ml-1.5 text-xs font-medium text-emerald-300">
                    ({slot.correctAnswer})
                  </span>
                )}
              </span>
            );
          })}
        </div>

        {!disabled && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={filledCount < slots.length}
              onClick={() =>
                onSubmit(
                  { blankAnswers },
                  slots.map((s) => blankAnswers[s.id] ?? '').join(' · ')
                )
              }
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Xác nhận ({filledCount}/{slots.length})
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 5. CATEGORIZE ----------------
  if (question.type === 'categorize') {
    const categories = question.categories ?? [];
    const unassignedItems = allCategoryItems.filter((item) => !categoryAssignments[item]);
    const assignedCount = Object.keys(categoryAssignments).length;

    const assignItem = (item: string, catId: string) => {
      if (disabled) return;
      setCategoryAssignments((prev) => ({ ...prev, [item]: catId }));
      setPickedCatItem(null);
    };

    const unassignItem = (item: string) => {
      if (disabled) return;
      setCategoryAssignments((prev) => {
        const next = { ...prev };
        delete next[item];
        return next;
      });
    };

    return (
      <div className="bg-[#1A2236] border border-white/10 rounded-xl p-6 space-y-5">
        {!disabled && (
          <div className="space-y-2.5">
            <div className="text-xs text-slate-300">
              Kéo từng thẻ vào đúng nhóm (hoặc nhấn chọn thẻ rồi nhấn vào nhóm bên dưới):
            </div>
            <div className="min-h-[48px] p-3 rounded-lg bg-[#111622] border border-white/10 flex flex-wrap gap-2">
              {unassignedItems.length === 0 ? (
                <span className="text-xs text-slate-400">
                  Đã phân loại hết tất cả các mục!
                </span>
              ) : (
                unassignedItems.map((item) => {
                  const picked = pickedCatItem === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', item);
                        setPickedCatItem(item);
                      }}
                      onClick={() => setPickedCatItem(picked ? null : item)}
                      className={`px-3 py-1.5 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                        picked
                          ? 'border-amber-300 bg-amber-400 text-[#141824]'
                          : 'border-white/25 bg-[#1A2236] text-white hover:border-[#E879C4]'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {categories.map((cat) => {
            const placed = allCategoryItems.filter((it) => categoryAssignments[it] === cat.id);
            return (
              <div
                key={cat.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const item = e.dataTransfer.getData('text/plain');
                  if (item) assignItem(item, cat.id);
                }}
                onClick={() => {
                  if (pickedCatItem) assignItem(pickedCatItem, cat.id);
                }}
                className={`p-4 rounded-xl border-2 min-h-[130px] transition-colors ${
                  pickedCatItem
                    ? 'border-dashed border-amber-300/80 bg-[#111622] cursor-pointer'
                    : 'border-white/15 bg-[#111622]'
                }`}
              >
                <div className="text-sm font-bold text-white mb-3 pb-2 border-b border-white/10">
                  {cat.name}
                </div>
                <div className="flex flex-wrap gap-2">
                  {placed.map((item) => {
                    const isRight = disabled && cat.items.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        disabled={disabled}
                        onClick={(e) => {
                          e.stopPropagation();
                          unassignItem(item);
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-default ${
                          disabled
                            ? isRight
                              ? 'bg-emerald-900/60 border-emerald-400 text-emerald-100'
                              : 'bg-rose-900/60 border-rose-400 text-rose-100'
                            : 'bg-[#881367] border-[#E879C4] text-white hover:bg-[#700F55]'
                        }`}
                      >
                        <span>{item}</span>
                        {disabled &&
                          (isRight ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-rose-300" />
                          ))}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {!disabled && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={assignedCount < allCategoryItems.length}
              onClick={() =>
                onSubmit(
                  { categoryAssignments },
                  `Đã phân loại ${assignedCount}/${allCategoryItems.length} mục`
                )
              }
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Xác nhận phân loại ({assignedCount}/{allCategoryItems.length})
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 6. REORDER ----------------
  if (question.type === 'reorder') {
    const items = question.reorderItems ?? [];
    const byId = new Map(items.map((it) => [it.id, it]));

    const move = (idx: number, dir: -1 | 1) => {
      if (disabled) return;
      const target = idx + dir;
      if (target < 0 || target >= orderedIds.length) return;
      const next = [...orderedIds];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      setOrderedIds(next);
    };

    return (
      <div className="bg-[#1A2236] border border-white/10 rounded-xl p-6 space-y-4">
        <p className="text-xs text-slate-300">
          Kéo thả hoặc bấm nút mũi tên để xếp các mục theo đúng thứ tự từ trên xuống dưới:
        </p>

        <div className="space-y-2.5">
          {orderedIds.map((id, idx) => {
            const item = byId.get(id);
            if (!item) return null;
            const correctIdx = items.findIndex((x) => x.id === id);
            const isRightPos = disabled && correctIdx === idx;

            return (
              <div
                key={id}
                draggable={!disabled}
                onDragStart={() => setDraggedOrderIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (disabled || draggedOrderIdx === null || draggedOrderIdx === idx) return;
                  const next = [...orderedIds];
                  const [moved] = next.splice(draggedOrderIdx, 1);
                  next.splice(idx, 0, moved);
                  setOrderedIds(next);
                  setDraggedOrderIdx(null);
                }}
                className={`p-3.5 rounded-xl border flex items-center gap-3 transition-colors ${
                  disabled
                    ? isRightPos
                      ? 'bg-emerald-950/70 border-emerald-400 text-emerald-100'
                      : 'bg-rose-950/70 border-rose-400 text-rose-100'
                    : 'bg-[#111622] border-white/15 text-white hover:border-[#E879C4]'
                }`}
              >
                <GripVertical className="w-4 h-4 text-slate-400 shrink-0" />
                <span className="w-7 h-7 rounded-md bg-white/10 font-mono text-xs font-semibold flex items-center justify-center shrink-0 tabular-nums">
                  {idx + 1}
                </span>
                <span className="flex-1 text-sm sm:text-base font-medium">{item.text}</span>

                {disabled ? (
                  <span className="text-xs font-mono tabular-nums shrink-0">
                    {isRightPos ? 'Đúng vị trí' : `Đúng: #${correctIdx + 1}`}
                  </span>
                ) : (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => move(idx, -1)}
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                      aria-label="Di chuyển lên"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === orderedIds.length - 1}
                      onClick={() => move(idx, 1)}
                      className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-30 cursor-pointer"
                      aria-label="Di chuyển xuống"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {!disabled && (
          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() =>
                onSubmit(
                  { orderedIds },
                  orderedIds.map((id) => byId.get(id)?.text ?? '').join(' → ')
                )
              }
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] transition-colors cursor-pointer"
            >
              Xác nhận thứ tự
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 7. MATCHING ----------------
  if (question.type === 'matching') {
    const pairs = question.matchingPairs ?? [];
    const matchedCount = Object.keys(matchedPairs).length;

    // Reverse lookup rightId -> leftIndex for badge display
    const rightToLeftIndex = new Map<string, number>();
    pairs.forEach((p, idx) => {
      const rId = matchedPairs[p.id];
      if (rId) rightToLeftIndex.set(rId, idx);
    });

    const handleRightClick = (rightId: string) => {
      if (disabled) return;
      if (!activeLeftId) {
        // Unpair if already paired
        const ownerEntry = Object.entries(matchedPairs).find(([, r]) => r === rightId);
        if (ownerEntry) {
          setMatchedPairs((prev) => {
            const next = { ...prev };
            delete next[ownerEntry[0]];
            return next;
          });
        }
        return;
      }

      setMatchedPairs((prev) => {
        const next = { ...prev };
        // Remove previous owner of this rightId
        for (const [lId, rId] of Object.entries(next)) {
          if (rId === rightId) delete next[lId];
        }
        next[activeLeftId] = rightId;
        return next;
      });
      setActiveLeftId(null);
    };

    return (
      <div className="bg-[#1A2236] border border-white/10 rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between text-xs text-slate-300">
          <span>Nhấn chọn một thẻ ở cột trái, sau đó nhấn thẻ tương ứng ở cột phải để ghép đôi:</span>
          {!disabled && matchedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setMatchedPairs({});
                setActiveLeftId(null);
              }}
              className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Ghép lại
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Left column */}
          <div className="space-y-2.5">
            {pairs.map((p, idx) => {
              const isSelected = activeLeftId === p.id;
              const isPaired = Boolean(matchedPairs[p.id]);
              const isRight = disabled && matchedPairs[p.id] === p.id;
              const badgeColor = PAIR_BADGE_COLORS[idx % PAIR_BADGE_COLORS.length];

              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => setActiveLeftId(isSelected ? null : p.id)}
                  className={`w-full p-3.5 rounded-xl border text-left flex items-center gap-3 transition-all cursor-pointer disabled:cursor-default ${
                    disabled
                      ? isRight
                        ? 'bg-emerald-950/70 border-emerald-400 text-emerald-100'
                        : 'bg-rose-950/70 border-rose-400 text-rose-100'
                      : isSelected
                        ? 'bg-amber-400/20 border-amber-300 text-white ring-2 ring-amber-300'
                        : isPaired
                          ? 'bg-[#111622] border-[#E879C4] text-white'
                          : 'bg-[#111622] border-white/15 text-slate-100 hover:border-white/40'
                  }`}
                >
                  <span
                    className={`w-7 h-7 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 ${
                      isPaired || isSelected ? badgeColor : 'bg-white/10 text-slate-300'
                    }`}
                  >
                    {idx + 1}
                  </span>
                  <span className="text-sm font-medium flex-1">{p.left}</span>
                </button>
              );
            })}
          </div>

          {/* Right column (shuffled) */}
          <div className="space-y-2.5">
            {shuffledRightPairs.map((rp) => {
              const pairedLeftIdx = rightToLeftIndex.get(rp.id);
              const isPaired = pairedLeftIdx !== undefined;
              const badgeColor = isPaired
                ? PAIR_BADGE_COLORS[pairedLeftIdx % PAIR_BADGE_COLORS.length]
                : '';

              return (
                <button
                  key={rp.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleRightClick(rp.id)}
                  className={`w-full p-3.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer disabled:cursor-default ${
                    activeLeftId
                      ? 'bg-[#111622] border-dashed border-amber-300/70 text-white hover:bg-amber-400/15'
                      : isPaired
                        ? 'bg-[#111622] border-[#E879C4] text-white'
                        : 'bg-[#111622] border-white/15 text-slate-100 hover:border-white/40'
                  }`}
                >
                  <span className="text-sm font-medium flex-1">{rp.right}</span>
                  {isPaired && (
                    <span
                      className={`w-7 h-7 rounded-md font-mono text-xs font-bold flex items-center justify-center shrink-0 ${badgeColor}`}
                    >
                      {pairedLeftIdx + 1}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {!disabled && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={matchedCount < pairs.length}
              onClick={() =>
                onSubmit(
                  { matchedPairs },
                  `Đã ghép ${matchedCount}/${pairs.length} cặp`
                )
              }
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Xác nhận ghép đôi ({matchedCount}/{pairs.length})
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 8. HOT TEXT ----------------
  if (question.type === 'hot_text') {
    const segments = question.hotTextSegments ?? [];

    return (
      <div className="bg-[#1A2236] border border-white/10 rounded-xl p-6 space-y-5">
        <p className="text-xs text-slate-300">
          Nhấn chọn trực tiếp các cụm từ được đánh khung trong đoạn văn bên dưới:
        </p>

        <div className="p-5 rounded-xl bg-[#111622] border border-white/10 flex flex-wrap items-center gap-2 text-base sm:text-lg leading-relaxed">
          {segments.map((seg) => {
            if (!seg.selectable) {
              return (
                <span key={seg.id} className="text-slate-200">
                  {seg.text}
                </span>
              );
            }
            const selected = hotTextIds.includes(seg.id);

            let cls =
              'border-white/25 bg-white/10 text-white hover:border-[#E879C4] hover:bg-white/15';
            if (disabled) {
              if (seg.isCorrect && selected) {
                cls = 'border-emerald-400 bg-emerald-700 text-white';
              } else if (seg.isCorrect && !selected) {
                cls = 'border-dashed border-emerald-400 bg-emerald-950/70 text-emerald-200';
              } else if (!seg.isCorrect && selected) {
                cls = 'border-rose-400 bg-rose-800 text-white';
              } else {
                cls = 'border-white/10 bg-white/5 text-slate-400';
              }
            } else if (selected) {
              cls = 'border-[#E879C4] bg-[#881367] text-white ring-2 ring-[#E879C4]/50';
            }

            return (
              <button
                key={seg.id}
                type="button"
                disabled={disabled}
                onClick={() =>
                  setHotTextIds((prev) =>
                    prev.includes(seg.id)
                      ? prev.filter((id) => id !== seg.id)
                      : [...prev, seg.id]
                  )
                }
                className={`px-3 py-1 rounded-lg border font-semibold transition-all cursor-pointer disabled:cursor-default ${cls}`}
              >
                {seg.text}
              </button>
            );
          })}
        </div>

        {!disabled && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={hotTextIds.length === 0}
              onClick={() =>
                onSubmit(
                  { hotTextIds },
                  segments
                    .filter((s) => hotTextIds.includes(s.id))
                    .map((s) => s.text)
                    .join(', ')
                )
              }
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Xác nhận ({hotTextIds.length} cụm đã chọn)
            </button>
          </div>
        )}
      </div>
    );
  }

  // ---------------- 9. MATCH TABLE ----------------
  if (question.type === 'match_table' && question.matchTableConfig) {
    const cfg = question.matchTableConfig;
    const answeredCount = Object.keys(matchTableSelections).length;

    return (
      <div className="bg-[#1A2236] border border-white/10 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="py-3 px-4 text-left font-semibold text-slate-200 bg-[#111622] border border-white/15 min-w-[200px]">
                  Phát biểu
                </th>
                {cfg.columns.map((col, idx) => (
                  <th
                    key={idx}
                    className="py-3 px-4 text-center font-semibold text-slate-200 bg-[#111622] border border-white/15 min-w-[110px]"
                  >
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cfg.rows.map((row) => {
                const chosenCol = matchTableSelections[row.id];
                return (
                  <tr key={row.id}>
                    <td className="p-3.5 border border-white/15 bg-[#161D2F] text-white font-medium">
                      {row.prompt}
                    </td>
                    {cfg.columns.map((_, cIdx) => {
                      const isChosen = chosenCol === cIdx;
                      const isCorrectCol = row.correctColIndex === cIdx;

                      let cellBg = 'bg-[#161D2F] hover:bg-white/10';
                      if (disabled) {
                        if (isCorrectCol) cellBg = 'bg-emerald-950/80';
                        else if (isChosen && !isCorrectCol) cellBg = 'bg-rose-950/80';
                      } else if (isChosen) {
                        cellBg = 'bg-[#881367]/35';
                      }

                      return (
                        <td
                          key={cIdx}
                          onClick={() => {
                            if (disabled) return;
                            setMatchTableSelections((prev) => ({ ...prev, [row.id]: cIdx }));
                          }}
                          className={`p-3 border border-white/15 text-center transition-colors ${
                            disabled ? 'cursor-default' : 'cursor-pointer'
                          } ${cellBg}`}
                        >
                          <span
                            className={`inline-flex w-6 h-6 rounded-full items-center justify-center border-2 ${
                              disabled && isCorrectCol
                                ? 'border-emerald-400 bg-emerald-600 text-white'
                                : disabled && isChosen && !isCorrectCol
                                  ? 'border-rose-400 bg-rose-700 text-white'
                                  : isChosen
                                    ? 'border-[#E879C4] bg-[#881367] text-white'
                                    : 'border-white/30 bg-transparent'
                            }`}
                          >
                            {((disabled && isCorrectCol) || isChosen) && (
                              <span className="w-2.5 h-2.5 rounded-full bg-white" />
                            )}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {!disabled && (
          <div className="flex justify-end">
            <button
              type="button"
              disabled={answeredCount < cfg.rows.length}
              onClick={() =>
                onSubmit(
                  { matchTableSelections },
                  `Đã chọn ${answeredCount}/${cfg.rows.length} hàng`
                )
              }
              className="px-6 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#A11A7B] disabled:opacity-40 transition-colors cursor-pointer"
            >
              Xác nhận bảng đối sánh ({answeredCount}/{cfg.rows.length})
            </button>
          </div>
        )}
      </div>
    );
  }

  return null;
}
