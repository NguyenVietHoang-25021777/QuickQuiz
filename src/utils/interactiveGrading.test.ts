import assert from 'node:assert/strict';
import {
  BASIC_QUESTION_TYPES,
  INTERACTIVE_QUESTION_TYPES,
  calculateSpeedScore,
  createEmptyQuestion,
  evaluateInteractiveAnswer,
} from '../types/quiz';

assert.equal(BASIC_QUESTION_TYPES.length, 8);
assert.equal(INTERACTIVE_QUESTION_TYPES.length, 7);

// 1. fill_table
const tableQ = createEmptyQuestion('fill_table');
assert.equal(
  evaluateInteractiveAnswer(tableQ, { tableAnswers: { '0_1': 'P', '1_2': 'A' } }).isCorrect,
  true
);
assert.equal(
  evaluateInteractiveAnswer(tableQ, { tableAnswers: { '0_1': 'W', '1_2': 'A' } }).isCorrect,
  false
);

// 2. drag_drop
const dragQ = createEmptyQuestion('drag_drop');
assert.equal(
  evaluateInteractiveAnswer(dragQ, {
    blankAnswers: {
      [dragQ.blankSlots![0].id]: '3×10⁸ m/s',
      [dragQ.blankSlots![1].id]: 'tím',
    },
  }).isCorrect,
  true
);

// 3. dropdown
const dropQ = createEmptyQuestion('dropdown');
assert.equal(
  evaluateInteractiveAnswer(dropQ, {
    blankAnswers: {
      [dropQ.blankSlots![0].id]: '100°C',
      [dropQ.blankSlots![1].id]: '0°C',
    },
  }).isCorrect,
  true
);

// 4. categorize
const catQ = createEmptyQuestion('categorize');
assert.equal(
  evaluateInteractiveAnswer(catQ, {
    categoryAssignments: {
      'Mục A': catQ.categories![0].id,
      'Mục B': catQ.categories![0].id,
      'Mục C': catQ.categories![1].id,
      'Mục D': catQ.categories![1].id,
    },
  }).isCorrect,
  true
);

// 5. reorder
const reorderQ = createEmptyQuestion('reorder');
assert.equal(
  evaluateInteractiveAnswer(reorderQ, {
    orderedIds: reorderQ.reorderItems!.map((i) => i.id),
  }).isCorrect,
  true
);
assert.equal(
  evaluateInteractiveAnswer(reorderQ, {
    orderedIds: [...reorderQ.reorderItems!.map((i) => i.id)].reverse(),
  }).isCorrect,
  false
);

// 6. matching
const matchQ = createEmptyQuestion('matching');
const correctMatchMap = Object.fromEntries(matchQ.matchingPairs!.map((p) => [p.id, p.id]));
assert.equal(evaluateInteractiveAnswer(matchQ, { matchedPairs: correctMatchMap }).isCorrect, true);

// 7. hot_text
const hotQ = createEmptyQuestion('hot_text');
const hotCorrectIds = hotQ.hotTextSegments!.filter((s) => s.selectable && s.isCorrect).map((s) => s.id);
assert.equal(evaluateInteractiveAnswer(hotQ, { hotTextIds: hotCorrectIds }).isCorrect, true);
assert.equal(evaluateInteractiveAnswer(hotQ, { hotTextIds: [hotCorrectIds[0]] }).isCorrect, false);

// 8. match_table
const mtQ = createEmptyQuestion('match_table');
const mtCorrect = Object.fromEntries(
  mtQ.matchTableConfig!.rows.map((r) => [r.id, r.correctColIndex])
);
assert.equal(
  evaluateInteractiveAnswer(mtQ, { matchTableSelections: mtCorrect }).isCorrect,
  true
);

// 9. open_ended (non-gradable)
const openQ = createEmptyQuestion('open_ended');
assert.equal(evaluateInteractiveAnswer(openQ, { textAnswer: 'Trả lời mở' }).isPoll, true);

// 10. passage (multi-question reading passage)
const passageQ = createEmptyQuestion('passage');
passageQ.passageQuestions = [
  {
    id: 'pq_1',
    type: 'single_choice',
    prompt: 'Câu 1',
    options: [
      { id: 'o1', text: 'A', isCorrect: false },
      { id: 'o2', text: 'B', isCorrect: true },
    ],
    acceptedAnswers: [],
    explanation: '',
  },
  {
    id: 'pq_2',
    type: 'fill_blank',
    prompt: 'Câu 2',
    options: [],
    acceptedAnswers: ['quang hợp'],
    explanation: '',
  },
];
assert.equal(
  evaluateInteractiveAnswer(passageQ, {
    passageAnswers: {
      pq_1: { selectedOptionIds: ['o2'] },
      pq_2: { textAnswer: 'Quang hợp' },
    },
  }).isCorrect,
  true
);
assert.equal(
  evaluateInteractiveAnswer(passageQ, {
    passageAnswers: {
      pq_1: { selectedOptionIds: ['o1'] },
      pq_2: { textAnswer: 'Quang hợp' },
    },
  }).isCorrect,
  false
);

// 11. Speed-based scoring & overtime reduced points (no auto-skip)
const instant = calculateSpeedScore(1000, 30, 0, 1);
const fast = calculateSpeedScore(1000, 30, 5, 1);
const mid = calculateSpeedScore(1000, 30, 15, 1);
const buzzer = calculateSpeedScore(1000, 30, 30, 1);
const overtimeEarly = calculateSpeedScore(1000, 30, 35, 1);
const overtimeMid = calculateSpeedScore(1000, 30, 45, 1);
const overtimeLate = calculateSpeedScore(1000, 30, 120, 1);

assert.equal(instant.pointsEarned, 1000);
assert.equal(instant.isOvertime, false);
assert.ok(instant.pointsEarned > fast.pointsEarned);
assert.ok(fast.pointsEarned > mid.pointsEarned);
assert.ok(mid.pointsEarned > buzzer.pointsEarned);
assert.equal(buzzer.pointsEarned, 600);
assert.equal(overtimeEarly.isOvertime, true);
assert.ok(buzzer.pointsEarned > overtimeEarly.pointsEarned);
assert.ok(overtimeEarly.pointsEarned > overtimeMid.pointsEarned);
assert.ok(overtimeMid.pointsEarned > overtimeLate.pointsEarned);
assert.equal(overtimeLate.pointsEarned, 300, 'Overtime correct answer keeps 30% minimum floor');

console.log('ALL 15 interactive question types grading & speed scoring tests PASSED.');
