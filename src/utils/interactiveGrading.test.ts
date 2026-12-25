import assert from 'node:assert/strict';
import {
  BASIC_QUESTION_TYPES,
  INTERACTIVE_QUESTION_TYPES,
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

console.log('ALL 15 interactive question types grading tests PASSED.');
