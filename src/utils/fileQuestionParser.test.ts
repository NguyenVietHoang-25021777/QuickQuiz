import assert from 'node:assert/strict';
import { parseQuestionsFromRawText } from './fileQuestionParser';
import {
  ORDERED_TEMPLATE_TYPES,
  buildAllInteractiveTemplatesText,
} from './questionTextTemplates';

const sampleExamText = `
ĐỀ KIỂM TRA VẬT LÝ 12 - CHƯƠNG SÓNG ÁNH SÁNG

Câu 1: Khi chiếu ánh sáng trắng qua lăng kính, tia bị lệch ít nhất là:
A. Tia đỏ    B. Tia tím    C. Tia lam    D. Tia vàng
Giải thích: Chiết suất thủy tinh với tia đỏ là nhỏ nhất.

Câu 2: Chọn tất cả bức xạ có bước sóng nhỏ hơn ánh sáng tím:
*A. Tia tử ngoại
B. Tia hồng ngoại
*C. Tia X
D. Sóng vô tuyến

Câu 3: Trong chân không, mọi ánh sáng đơn sắc truyền với cùng tốc độ c.
A. Đúng
B. Sai
Đáp án: A

Câu 4: Khoảng vân i khi a = 1mm, D = 2m, λ = 0.5μm là bao nhiêu mm?
Đáp án: 1 | 1.0
Lời giải: i = λD / a = 1 mm.

BẢNG ĐÁP ÁN
1.A   2.A,C   3.A
`;

const result = parseQuestionsFromRawText(sampleExamText, 'De_Thi_Vat_Ly_12.docx', 'DOCX');

assert.equal(result.stats.totalFound, 4, 'Should split exactly 4 questions');
assert.equal(result.suggestedSubject, 'Vật lý', 'Should infer Physics subject');

// Q1: inline A/B/C/D + answer from trailing BẢNG ĐÁP ÁN table + explanation
assert.equal(result.questions[0].question.type, 'single_choice');
assert.equal(result.questions[0].question.options.length, 4);
assert.equal(result.questions[0].question.options[0].isCorrect, true);
assert.equal(result.questions[0].question.options[1].isCorrect, false);
assert.ok(result.questions[0].question.explanation.includes('Chiết suất'));
assert.equal(result.stats.answerKeyTableMatched, 1);

// Q2: starred multi-select
assert.equal(result.questions[1].question.type, 'multi_select');
assert.equal(result.questions[1].question.options[0].isCorrect, true);
assert.equal(result.questions[1].question.options[1].isCorrect, false);
assert.equal(result.questions[1].question.options[2].isCorrect, true);

// Q3: True / False detected automatically
assert.equal(result.questions[2].question.type, 'true_false');
assert.equal(result.questions[2].question.options[0].isCorrect, true);

// Q4: Fill-in-the-blank with multiple variants
assert.equal(result.questions[3].question.type, 'fill_blank');
assert.deepEqual(result.questions[3].question.acceptedAnswers, ['1', '1.0']);
assert.ok(result.questions[3].question.explanation.includes('λD / a'));

// ---------------- TEST ALL 15 INTERACTIVE TEMPLATES ----------------
const full15Text = buildAllInteractiveTemplatesText();
const parsed15 = parseQuestionsFromRawText(
  full15Text,
  'QuickQuiz_Mau_15_Dang_Cau_Hoi_Tuong_Tac.txt',
  'TXT'
);

assert.equal(parsed15.stats.totalFound, 15, 'Should parse all 15 interactive templates');
assert.equal(parsed15.stats.missingAnswers, 0, 'Every one of the 15 templates must detect answers');

ORDERED_TEMPLATE_TYPES.forEach((expectedType, idx) => {
  const q = parsed15.questions[idx].question;
  assert.equal(
    q.type,
    expectedType,
    `Template #${idx + 1} expected type ${expectedType}, got ${q.type}`
  );
  assert.ok(q.prompt.length > 5, `Template #${idx + 1} should have non-empty prompt`);
  assert.ok(!q.prompt.startsWith('['), `Template #${idx + 1} should strip [Tag] prefix from prompt`);
});

// Spot-check parsed interactive structures
const byType = new Map(parsed15.questions.map((d) => [d.question.type, d.question]));
assert.equal(byType.get('open_ended')?.points, 0);
assert.ok((byType.get('open_ended')?.sampleAnswer ?? '').includes('bình nước'));
assert.equal(byType.get('fill_table')?.tableConfig?.headers.length, 3);
assert.equal(byType.get('fill_table')?.tableConfig?.rows[0][1].isBlank, true);
assert.equal(byType.get('fill_table')?.tableConfig?.rows[0][1].value, 'H');
assert.ok((byType.get('passage')?.passageText ?? '').includes('năng lượng tái tạo'));
const passageSubs = byType.get('passage')?.passageQuestions ?? [];
assert.equal(passageSubs.length, 3, 'Passage template should parse 3 linked sub-questions');
assert.equal(passageSubs[0].type, 'single_choice');
assert.equal(passageSubs[0].options.length, 4);
assert.equal(passageSubs[0].options[1].isCorrect, true);
assert.equal(passageSubs[1].type, 'true_false');
assert.equal(passageSubs[1].options[1].isCorrect, true);
assert.equal(passageSubs[2].type, 'fill_blank');
assert.ok(passageSubs[2].acceptedAnswers.includes('nhiên liệu hóa thạch'));
assert.ok((byType.get('interactive_video')?.videoUrl ?? '').includes('youtube.com'));
assert.equal(byType.get('interactive_video')?.videoTimestampSec, 10);
assert.equal(byType.get('drag_drop')?.blankSlots?.length, 2);
assert.equal(byType.get('drag_drop')?.extraBankItems?.length, 2);
assert.equal(byType.get('dropdown')?.blankSlots?.length, 2);
assert.equal(byType.get('dropdown')?.blankSlots?.[0].correctAnswer, 'Hà Nội');
assert.equal(byType.get('dropdown')?.blankSlots?.[0].options.length, 3);
assert.equal(byType.get('categorize')?.categories?.length, 2);
assert.equal(byType.get('reorder')?.reorderItems?.length, 4);
assert.equal(byType.get('matching')?.matchingPairs?.length, 4);
assert.equal(
  byType.get('hot_text')?.hotTextSegments?.filter((s) => s.selectable && s.isCorrect).length,
  2
);
assert.equal(byType.get('match_table')?.matchTableConfig?.columns.length, 3);
assert.equal(byType.get('match_table')?.matchTableConfig?.rows.length, 3);
assert.equal(byType.get('match_table')?.matchTableConfig?.rows[1].correctColIndex, 2);

// Verify tag-free natural auto-detection also works (without [Tag])
const tagFreeSample = `
Câu 1: Hoàn thành bảng nguyên tố:
| Nguyên tố | Ký hiệu |
| Hydro | [H] |

Câu 2: Phân loại động vật:
Nhóm Thú: Mèo | Chó
Nhóm Chim: Đại bàng | Vẹt

Câu 3: Chọn từ đúng trong câu:
Đoạn văn nóng: Mặt trời mọc ở hướng {*Đông} chứ không phải hướng {Tây}.
`;
const tagFreeParsed = parseQuestionsFromRawText(tagFreeSample, 'TagFree.txt', 'TEXT');
assert.equal(tagFreeParsed.stats.totalFound, 3);
assert.equal(tagFreeParsed.questions[0].question.type, 'fill_table');
assert.equal(tagFreeParsed.questions[1].question.type, 'categorize');
assert.equal(tagFreeParsed.questions[2].question.type, 'hot_text');

console.log('ALL fileQuestionParser tests PASSED (legacy 4 types + all 15 interactive templates + tag-free detection).');

