import assert from 'node:assert/strict';
import { parseQuestionsFromRawText } from './fileQuestionParser';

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

console.log('ALL fileQuestionParser tests PASSED (4/4 question types + inline split + key table).');
