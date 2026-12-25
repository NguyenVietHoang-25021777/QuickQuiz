import * as XLSX from 'xlsx';
import {
  isNonGradableType,
  type BlankSlotConfig,
  type CategoryGroupConfig,
  type FillTableConfig,
  type HotTextSegmentConfig,
  type MatchTableConfig,
  type MatchingPairConfig,
  type PassageSubQuestion,
  type PassageSubQuestionType,
  type QuestionOption,
  type QuestionType,
  type Quiz,
  type QuizQuestion,
  type QuizSubject,
  type ReorderItemConfig,
  type TableCellConfig,
} from '../types/quiz';

export type DetectedFileFormat = 'DOCX' | 'PDF' | 'XLSX' | 'CSV' | 'TXT' | 'JSON' | 'TEXT';

export interface ParsedQuestionDraft {
  question: QuizQuestion;
  selected: boolean;
  sourceNumber: number;
  hasDetectedAnswer: boolean;
  warning?: string;
}

export interface FileParseResult {
  fileName: string;
  detectedFormat: DetectedFileFormat;
  suggestedTitle: string;
  suggestedSubject: QuizSubject;
  questions: ParsedQuestionDraft[];
  rawTextPreview: string;
  stats: {
    totalFound: number;
    withAnswers: number;
    missingAnswers: number;
    answerKeyTableMatched: number;
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

function stripDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function inferSubjectFromText(titleOrText: string): QuizSubject {
  const norm = stripDiacritics(titleOrText.slice(0, 1200));
  if (/(vat ly|quang hoc|dao dong|song anh sang|dong dien|co hoc|nhiet hoc|tu truong)/.test(norm)) {
    return 'Vật lý';
  }
  if (/(toan hoc|ham so|tich phan|hinh hoc|oxyz|phuong trinh|dao ham|luong giac|logarit)/.test(norm)) {
    return 'Toán học';
  }
  if (/(hoa hoc|este|axit|bazo|kim loai|phan ung hoa|mol|peptit|hidrocacbon)/.test(norm)) {
    return 'Hóa học';
  }
  if (/(lich su|cach mang|chien tranh|asean|trieu dai|khai quat lich su)/.test(norm)) {
    return 'Lịch sử';
  }
  if (/(ngu van|tac pham|nha tho|truyen ngan|van hoc|nghe thuat|tho ca)/.test(norm)) {
    return 'Ngữ văn';
  }
  if (/(tieng anh|english|grammar|vocabulary|choose the best answer|pronunciation)/.test(norm)) {
    return 'Tiếng Anh';
  }
  if (/(tin hoc|python|javascript|thuat toan|co so du lieu|sql|html|mang may tinh)/.test(norm)) {
    return 'Tin học';
  }
  return 'Khoa học chung';
}

function cleanTitleFromFileName(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  const spaced = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return spaced || 'Bộ câu hỏi nhập từ tệp';
}

// ---------------- ANSWER KEY TABLE EXTRACTION ----------------

function extractAnswerKeyMap(rawText: string): {
  cleanedText: string;
  keyMap: Map<number, string[]>;
} {
  const keyMap = new Map<number, string[]>();
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');

  // Look for an explicit Answer Key heading near the second half of the document
  let keySectionStart = -1;
  for (let i = Math.floor(lines.length * 0.25); i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (
      /^(bảng\s+đáp\s+án|đáp\s+án\s+(chi\s+tiết|tham\s+khảo|đề\s+thi)?|answer\s+key|keys?)\s*:?\s*$/i.test(
        trimmed
      )
    ) {
      keySectionStart = i;
      break;
    }
  }

  const parseKeyPairsFromBlock = (block: string) => {
    // Matches patterns like: "1.A", "1. A", "1A", "1-A", "1: A", "Câu 1: A, C", "1) B"
    const pairRegex =
      /(?:^|[\s|,;])(?:câu|bài|q|question)?\s*(\d{1,3})\s*(?:[.:)\-–]|\s+)\s*([A-F](?:\s*[,&+/]\s*[A-F])*)(?=$|[\s|,;])/gi;
    let match: RegExpExecArray | null;
    while ((match = pairRegex.exec(block)) !== null) {
      const qNum = Number(match[1]);
      const letters = match[2]
        .toUpperCase()
        .split(/[,&+/\s]+/)
        .filter((ch) => /^[A-F]$/.test(ch));
      if (qNum > 0 && letters.length > 0 && !keyMap.has(qNum)) {
        keyMap.set(qNum, letters);
      }
    }
  };

  if (keySectionStart !== -1) {
    const tailBlock = lines.slice(keySectionStart + 1).join('\n');
    // Only strip the tail if it doesn't contain full question prompts with A. B. C. D.
    const looksLikeFullSolutions = /\bA\.\s+\S+[\s\S]{0,120}\bB\.\s+\S+/.test(tailBlock);
    parseKeyPairsFromBlock(tailBlock);
    if (!looksLikeFullSolutions && keyMap.size >= 2) {
      return {
        cleanedText: lines.slice(0, keySectionStart).join('\n'),
        keyMap,
      };
    }
  }

  // Also check if the last 1-6 lines are a dense inline key table like "1.A 2.C 3.B 4.D 5.A"
  const keptLines: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    const compactMatches = line.match(
      /(?:^|[\s|,;])(?:câu\s*)?\d{1,3}\s*[.:)\-–]?\s*[A-F](?=$|[\s|,;])/gi
    );
    if (
      i >= Math.floor(lines.length * 0.4) &&
      compactMatches &&
      compactMatches.length >= 3 &&
      line.length < compactMatches.length * 18
    ) {
      parseKeyPairsFromBlock(line);
      continue;
    }
    keptLines.push(lines[i]);
  }

  return {
    cleanedText: keptLines.join('\n'),
    keyMap,
  };
}

// ---------------- INLINE OPTION SPLITTER ----------------

function expandInlineOptions(line: string): string[] {
  const trimmed = line.trim();
  if (!trimmed) return [];

  // Do not split pipe tables or structured interactive directive lines
  if (
    trimmed.startsWith('|') ||
    /^(?:đoạn\s*văn(?:\s*nóng)?|văn\s*bản\s*nóng|nội\s*dung|video|mốc\s*thời\s*gian|từ\s*gây\s*nhiễu|gây\s*nhiễu|nhóm\s+|thứ\s*tự|cột|gợi\s*ý\s*đáp\s*án|đáp\s*án\s*tham\s*khảo)\s*:/i.test(
      trimmed
    )
  ) {
    return [trimmed];
  }

  // Check if line contains at least two option markers like "A. ... B. ..."
  const markerRegex = /(?:^|\s{2,}|\t|(?<=\s))(\*?[A-F]\*?\s*[.)])\s+/g;
  const positions: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = markerRegex.exec(trimmed)) !== null) {
    const startIdx = m.index + m[0].indexOf(m[1]);
    positions.push(startIdx);
  }

  if (positions.length >= 2) {
    const parts: string[] = [];
    if (positions[0] > 0) {
      const prefix = trimmed.slice(0, positions[0]).trim();
      if (prefix) parts.push(prefix);
    }
    for (let i = 0; i < positions.length; i++) {
      const end = i + 1 < positions.length ? positions[i + 1] : trimmed.length;
      const chunk = trimmed.slice(positions[i], end).trim();
      if (chunk) parts.push(chunk);
    }
    return parts;
  }

  return [trimmed];
}

// ---------------- INTERACTIVE TYPE TAG & HELPERS ----------------

function parseExplicitTypeTag(rawTag: string): QuestionType | null {
  const norm = stripDiacritics(rawTag).replace(/[^a-z0-9/\s-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (/^(trac nghiem|1 dap an|single choice|mcq|cau hoi trac nghiem)$/.test(norm)) {
    return 'single_choice';
  }
  if (/^(chon nhieu|chon nhieu lan|nhieu dap an|multi select|multiple select)$/.test(norm)) {
    return 'multi_select';
  }
  if (/^(dung\/sai|dung sai|dung hay sai|true\/false|true false)$/.test(norm)) {
    return 'true_false';
  }
  if (/^(dien cho trong|dien vao cho trong|dien dap an|fill blank|fill in the blank)$/.test(norm)) {
    return 'fill_blank';
  }
  if (/^(cau hoi mo|tu luan|open ended|essay)$/.test(norm)) {
    return 'open_ended';
  }
  if (/^(dien vao bang|dien bang|fill table|fill in the table)$/.test(norm)) {
    return 'fill_table';
  }
  if (/^(doan van|doc hieu|passage|reading)$/.test(norm)) {
    return 'passage';
  }
  if (/^(video tuong tac|video|interactive video)$/.test(norm)) {
    return 'interactive_video';
  }
  if (/^(keo va tha|keo tha|drag drop|drag and drop)$/.test(norm)) {
    return 'drag_drop';
  }
  if (/^(tha xuong|danh sach tha xuong|dropdown|drop down)$/.test(norm)) {
    return 'dropdown';
  }
  if (/^(phan loai|categorize|classification)$/.test(norm)) {
    return 'categorize';
  }
  if (/^(sap xep lai|sap xep|reorder|order|sequence)$/.test(norm)) {
    return 'reorder';
  }
  if (/^(ghep doi|noi cap|matching|match pairs)$/.test(norm)) {
    return 'matching';
  }
  if (/^(van ban nong|hot text|hottext)$/.test(norm)) {
    return 'hot_text';
  }
  if (/^(bang doi sanh|doi sanh|match table)$/.test(norm)) {
    return 'match_table';
  }
  if (/^(khao sat|poll)$/.test(norm)) {
    return 'poll';
  }
  return null;
}

function splitListValues(raw: string): string[] {
  const delimiter = raw.includes('|') ? /\s*\|\s*/ : raw.includes(';') ? /\s*;\s*/ : /\s*,\s*/;
  return raw
    .split(delimiter)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseTimestampSeconds(raw: string): number {
  const trimmed = raw.trim();
  const mmss = trimmed.match(/^(\d{1,3}):(\d{1,2})$/);
  if (mmss) {
    return Number(mmss[1]) * 60 + Number(mmss[2]);
  }
  const num = Number(trimmed.replace(/[^\d.]/g, ''));
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : 0;
}

function parseHotTextSegments(raw: string, qId: string): HotTextSegmentConfig[] {
  const segments: HotTextSegmentConfig[] = [];
  const regex = /\{([^}]+)\}/g;
  let lastIdx = 0;
  let seq = 1;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(raw)) !== null) {
    if (m.index > lastIdx) {
      const plain = raw.slice(lastIdx, m.index).trim();
      if (plain) {
        segments.push({
          id: `${qId}_h${seq++}`,
          text: plain,
          selectable: false,
          isCorrect: false,
        });
      }
    }
    const inner = m[1].trim();
    const isCorrect = inner.startsWith('*') || inner.endsWith('*');
    const cleanText = inner.replace(/^\*+|\*+$/g, '').trim();
    if (cleanText) {
      segments.push({
        id: `${qId}_h${seq++}`,
        text: cleanText,
        selectable: true,
        isCorrect,
      });
    }
    lastIdx = regex.lastIndex;
  }
  if (lastIdx < raw.length) {
    const tail = raw.slice(lastIdx).trim();
    if (tail) {
      segments.push({
        id: `${qId}_h${seq++}`,
        text: tail,
        selectable: false,
        isCorrect: false,
      });
    }
  }
  return segments;
}

// ---------------- MAIN TEXT QUESTION SPLITTER ----------------

interface RawQuestionChunk {
  sourceNumber: number;
  lines: string[];
}

function splitIntoQuestionChunks(text: string): RawQuestionChunk[] {
  const rawLines = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim());

  const questionHeaderRegex =
    /^(?:câu\s*hỏi|câu|bài|question|q)\s*(\d{1,3})(?!\.\d)\s*(?:[.:)\-–]|$)\s*(.*)$/i;
  const numericHeaderRegex = /^(\d{1,3})\s*[.)]\s+(.+)$/;

  // First pass: check if explicit "Câu N" / "Question N" headers exist
  let explicitHeaderCount = 0;
  for (const line of rawLines) {
    if (questionHeaderRegex.test(line)) explicitHeaderCount++;
  }

  const chunks: RawQuestionChunk[] = [];
  let current: RawQuestionChunk | null = null;

  const pushCurrent = () => {
    if (current && current.lines.some((l) => l.length > 0)) {
      chunks.push(current);
    }
  };

  if (explicitHeaderCount >= 1) {
    for (const line of rawLines) {
      if (!line) continue;
      // Skip common Vietnamese exam section dividers
      if (/^(phần\s+[ivx\d]+|mã\s+đề|đề\s+(thi|kiểm\s+tra)|họ\s+và\s+tên|thời\s+gian)/i.test(line)) {
        continue;
      }
      const m = line.match(questionHeaderRegex);
      if (m) {
        pushCurrent();
        const num = Number(m[1]);
        const rest = m[2]?.trim() || '';
        current = {
          sourceNumber: num,
          lines: rest ? [rest] : [],
        };
      } else if (current) {
        current.lines.push(line);
      }
    }
    pushCurrent();
    if (chunks.length > 0) return chunks;
  }

  // Second pass: numbered lines "1. ..." / "1) ..."
  let numericHeaderCount = 0;
  for (const line of rawLines) {
    if (numericHeaderRegex.test(line)) numericHeaderCount++;
  }

  if (numericHeaderCount >= 1) {
    current = null;
    for (const line of rawLines) {
      if (!line) continue;
      const m = line.match(numericHeaderRegex);
      if (m) {
        const num = Number(m[1]);
        const rest = m[2].trim();
        // Avoid treating "1. Đáp án..." as a question if it's clearly a numbered list inside explanation
        const isFirst = !current;
        const expectedNext = current ? num === current.sourceNumber + 1 || num > current.sourceNumber : num === 1 || num <= 5;
        if (isFirst || expectedNext) {
          pushCurrent();
          current = { sourceNumber: num, lines: [rest] };
          continue;
        }
      }
      if (current) {
        current.lines.push(line);
      }
    }
    pushCurrent();
    if (chunks.length > 0) return chunks;
  }

  // Third pass: paragraph-separated blocks (blank lines between questions)
  const paragraphs = text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((p) =>
      p
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    )
    .filter((lines) => lines.length >= 2);

  paragraphs.forEach((lines, idx) => {
    const joined = lines.join('\n');
    const hasOptions = /(?:^|\n|\s)\*?[A-F]\*?\s*[.)]\s+/.test(joined);
    const hasAnswer = /(?:đáp\s*án|answer|key|gợi\s*ý\s*đáp\s*án)\s*:/i.test(joined);
    const hasInteractive =
      /(?:^|\n)(?:\[[^\]]+\]|nhóm\s+[^:]+:|thứ\s*tự\s*:|cột\s*:|nội\s*dung\s*:|đoạn\s*văn(?:\s*nóng)?\s*:|video\s*:|\|.+?\|)/i.test(
        joined
      );
    if (hasOptions || hasAnswer || hasInteractive) {
      chunks.push({ sourceNumber: idx + 1, lines });
    }
  });

  return chunks;
}

function parseSingleQuestionChunk(
  chunk: RawQuestionChunk,
  answerKeyMap: Map<number, string[]>
): { draft: ParsedQuestionDraft; usedKeyTable: boolean } | null {
  const rawChunkLines = [...chunk.lines];
  if (rawChunkLines.length === 0) return null;

  // Detect optional explicit type tag like "[Kéo và thả] Prompt..." on first line
  let explicitType: QuestionType | null = null;
  const tagMatch = rawChunkLines[0].match(/^\[([^\]]+)\]\s*(.*)$/);
  if (tagMatch) {
    const detected = parseExplicitTypeTag(tagMatch[1]);
    if (detected) {
      explicitType = detected;
      const rest = tagMatch[2].trim();
      if (rest) {
        rawChunkLines[0] = rest;
      } else {
        rawChunkLines.shift();
      }
    }
  }

  const explanationLineRegex =
    /^(?:giải\s*thích|lời\s*giải|hướng\s*dẫn(?:\s+giải)?|nhận\s*xét|explanation|solution)\s*[:\-–]\s*(.*)$/i;

  // Separate trailing explanation block first so interactive parsers don't swallow it
  const bodyLines: string[] = [];
  const explanationLines: string[] = [];
  let inExplanation = false;
  for (const line of rawChunkLines) {
    const expMatch = line.match(explanationLineRegex);
    if (expMatch) {
      inExplanation = true;
      if (expMatch[1]?.trim()) explanationLines.push(expMatch[1].trim());
      continue;
    }
    if (inExplanation) {
      explanationLines.push(line);
    } else {
      bodyLines.push(line);
    }
  }

  const qId = makeId('q');
  const explanation = explanationLines.join('\n').trim();

  // ---------------- INTERACTIVE TYPE 1: FILL TABLE ----------------
  const pipeLines = bodyLines.filter((l) => l.startsWith('|') && l.includes('|', 1));
  if (
    explicitType === 'fill_table' ||
    (pipeLines.length >= 2 && pipeLines.some((l) => /\[[^\]]+\]/.test(l)))
  ) {
    const promptLines: string[] = [];
    const tableRowLines: string[] = [];
    for (const line of bodyLines) {
      if (line.startsWith('|') && line.includes('|', 1)) {
        tableRowLines.push(line);
      } else if (tableRowLines.length === 0) {
        promptLines.push(line);
      }
    }

    const parsedPipeRows = tableRowLines
      .map((line) =>
        line
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim())
      )
      .filter((cells) => cells.length >= 2 && !cells.every((c) => /^:?-+:?$/.test(c)));

    if (parsedPipeRows.length >= 2) {
      const headers = parsedPipeRows[0];
      const rows: TableCellConfig[][] = parsedPipeRows.slice(1).map((r) =>
        headers.map((_, colIdx) => {
          const rawCell = (r[colIdx] ?? '').trim();
          const blankMatch = rawCell.match(/^\[(.+)\]$/);
          if (blankMatch) {
            return { value: blankMatch[1].trim(), isBlank: true };
          }
          return { value: rawCell, isBlank: false };
        })
      );
      const hasBlank = rows.some((r) => r.some((c) => c.isBlank && c.value.length > 0));
      const tableConfig: FillTableConfig = { headers, rows };
      const prompt = promptLines.join('\n').trim() || 'Hoàn thành các ô còn trống trong bảng sau:';
      return {
        draft: {
          sourceNumber: chunk.sourceNumber,
          selected: true,
          hasDetectedAnswer: hasBlank,
          warning: hasBlank
            ? undefined
            : 'Chưa thấy ô cần điền (đặt đáp án trong ngoặc vuông [đáp án]).',
          question: {
            id: qId,
            type: 'fill_table',
            prompt,
            options: [],
            acceptedAnswers: [],
            timeLimit: 60,
            points: 1500,
            explanation,
            tableConfig,
          },
        },
        usedKeyTable: false,
      };
    }
  }

  // ---------------- INTERACTIVE TYPE 2: MATCH TABLE ----------------
  const colHeaderLine = bodyLines.find((l) => /^(?:cột|columns?)\s*:\s*(.+)$/i.test(l));
  const matchTableRowRegex = /^(?:[-•*]\s*)?(.+?)\s*(?:=>|⇒|->|→)\s*(.+)$/;
  const hasMatchTableRows = bodyLines.some((l) => matchTableRowRegex.test(l));
  if (explicitType === 'match_table' || (colHeaderLine && hasMatchTableRows)) {
    const promptLines: string[] = [];
    let columns: string[] = [];
    const rows: MatchTableConfig['rows'] = [];
    let seenStructure = false;

    for (const line of bodyLines) {
      const colMatch = line.match(/^(?:cột|columns?)\s*:\s*(.+)$/i);
      if (colMatch) {
        columns = splitListValues(colMatch[1]);
        seenStructure = true;
        continue;
      }
      const rowMatch = line.match(matchTableRowRegex);
      if (rowMatch && (seenStructure || explicitType === 'match_table')) {
        seenStructure = true;
        const rowPrompt = rowMatch[1].trim();
        const targetRaw = rowMatch[2].trim();
        let colIdx = columns.findIndex((c) => stripDiacritics(c) === stripDiacritics(targetRaw));
        if (colIdx < 0 && /^\d+$/.test(targetRaw)) {
          const num = Number(targetRaw) - 1;
          if (num >= 0 && num < columns.length) colIdx = num;
        }
        rows.push({
          id: `${qId}_mt${rows.length + 1}`,
          prompt: rowPrompt,
          correctColIndex: colIdx >= 0 ? colIdx : 0,
        });
        continue;
      }
      if (!seenStructure) {
        promptLines.push(line);
      }
    }

    if (columns.length >= 2 && rows.length >= 1) {
      const prompt = promptLines.join('\n').trim() || 'Chọn cột phù hợp cho từng phát biểu sau:';
      return {
        draft: {
          sourceNumber: chunk.sourceNumber,
          selected: true,
          hasDetectedAnswer: true,
          question: {
            id: qId,
            type: 'match_table',
            prompt,
            options: [],
            acceptedAnswers: [],
            timeLimit: 60,
            points: 1500,
            explanation,
            matchTableConfig: { columns, rows },
          },
        },
        usedKeyTable: false,
      };
    }
  }

  // ---------------- INTERACTIVE TYPE 3: CATEGORIZE ----------------
  const categoryLineRegex = /^(?:[-•*]\s*)?(?:nhóm|loại|category|group)\s+([^:]+):\s*(.+)$/i;
  const catMatches = bodyLines.filter((l) => categoryLineRegex.test(l));
  if (explicitType === 'categorize' || catMatches.length >= 2) {
    const promptLines: string[] = [];
    const categories: CategoryGroupConfig[] = [];
    for (const line of bodyLines) {
      const m = line.match(categoryLineRegex);
      if (m) {
        categories.push({
          id: `${qId}_c${categories.length + 1}`,
          name: m[1].trim(),
          items: splitListValues(m[2]),
        });
      } else if (categories.length === 0) {
        promptLines.push(line);
      }
    }
    if (categories.length >= 2) {
      const totalItems = categories.reduce((sum, c) => sum + c.items.length, 0);
      const prompt = promptLines.join('\n').trim() || 'Phân loại các thẻ sau vào đúng nhóm:';
      return {
        draft: {
          sourceNumber: chunk.sourceNumber,
          selected: true,
          hasDetectedAnswer: totalItems >= 2,
          warning: totalItems >= 2 ? undefined : 'Cần ít nhất 2 thẻ phân loại trong các nhóm.',
          question: {
            id: qId,
            type: 'categorize',
            prompt,
            options: [],
            acceptedAnswers: [],
            timeLimit: 60,
            points: 1500,
            explanation,
            categories,
          },
        },
        usedKeyTable: false,
      };
    }
  }

  // ---------------- INTERACTIVE TYPE 4: HOT TEXT ----------------
  const hotLineRegex = /^(?:đoạn\s*văn\s*nóng|văn\s*bản\s*nóng|hot\s*text)\s*:\s*(.+)$/i;
  const hasHotDirective = bodyLines.some((l) => hotLineRegex.test(l));
  const hasHotBraces = bodyLines.some((l) => /\{\*[^}]+\}/.test(l));
  if (explicitType === 'hot_text' || hasHotDirective || hasHotBraces) {
    const promptLines: string[] = [];
    const hotTextParts: string[] = [];
    let collectingHot = false;
    for (const line of bodyLines) {
      const hm = line.match(hotLineRegex);
      if (hm) {
        collectingHot = true;
        hotTextParts.push(hm[1].trim());
        continue;
      }
      if (collectingHot || /\{[^}]+\}/.test(line)) {
        collectingHot = true;
        hotTextParts.push(line);
      } else {
        promptLines.push(line);
      }
    }
    const rawHot = hotTextParts.join(' ').trim();
    const segments = parseHotTextSegments(rawHot, qId);
    const hasCorrect = segments.some((s) => s.selectable && s.isCorrect);
    if (segments.length >= 1) {
      const prompt = promptLines.join('\n').trim() || 'Nhấn chọn các từ chính xác trong đoạn văn:';
      return {
        draft: {
          sourceNumber: chunk.sourceNumber,
          selected: true,
          hasDetectedAnswer: hasCorrect,
          warning: hasCorrect
            ? undefined
            : 'Chưa thấy cụm đúng dạng {*từ đúng} trong đoạn văn nóng.',
          question: {
            id: qId,
            type: 'hot_text',
            prompt,
            options: [],
            acceptedAnswers: [],
            timeLimit: 45,
            points: 1500,
            explanation,
            hotTextSegments: segments,
          },
        },
        usedKeyTable: false,
      };
    }
  }

  // ---------------- INTERACTIVE TYPE 5 & 6: DROPDOWN & DRAG-DROP ----------------
  const contentDirectiveRegex = /^(?:nội\s*dung|văn\s*bản|câu\s*điền|template)\s*:\s*(.+)$/i;
  const distractorDirectiveRegex = /^(?:từ\s*gây\s*nhiễu|gây\s*nhiễu|nhiễu|extra)\s*:\s*(.+)$/i;
  const hasDropdownBrackets = bodyLines.some((l) => /\[[^\]|]+\|[^\]]+\]/.test(l));
  const hasContentDirective = bodyLines.some((l) => contentDirectiveRegex.test(l));
  const hasDistractorDirective = bodyLines.some((l) => distractorDirectiveRegex.test(l));

  if (
    explicitType === 'dropdown' ||
    explicitType === 'drag_drop' ||
    hasDropdownBrackets ||
    (hasContentDirective && bodyLines.some((l) => /\[[^\]]+\]/.test(l))) ||
    hasDistractorDirective
  ) {
    const promptLines: string[] = [];
    const templateLines: string[] = [];
    let extraBankItems: string[] = [];
    let inTemplate = false;

    for (const line of bodyLines) {
      const dm = line.match(distractorDirectiveRegex);
      if (dm) {
        extraBankItems = splitListValues(dm[1]);
        continue;
      }
      const cm = line.match(contentDirectiveRegex);
      if (cm) {
        inTemplate = true;
        templateLines.push(cm[1].trim());
        continue;
      }
      if (inTemplate || /\[[^\]]+\]/.test(line)) {
        inTemplate = true;
        templateLines.push(line);
      } else {
        promptLines.push(line);
      }
    }

    const rawTemplate = templateLines.join(' ').trim();
    const isDropdown =
      explicitType === 'dropdown' || (explicitType !== 'drag_drop' && /\[[^\]|]+\|[^\]]+\]/.test(rawTemplate));
    const blankSlots: BlankSlotConfig[] = [];
    let slotIdx = 0;

    const blankTemplate = rawTemplate.replace(/\[([^\]]+)\]/g, (_, inner: string) => {
      slotIdx += 1;
      const slotId = `${qId}_s${slotIdx}`;
      if (isDropdown) {
        const rawOpts = inner
          .split(/\s*\|\s*/)
          .map((o) => o.trim())
          .filter(Boolean);
        let correctAnswer = '';
        const cleanedOpts = rawOpts.map((o) => {
          const isMarked = o.startsWith('*') || o.endsWith('*');
          const clean = o.replace(/^\*+|\*+$/g, '').trim();
          if (isMarked && !correctAnswer) correctAnswer = clean;
          return clean;
        });
        if (!correctAnswer && cleanedOpts.length > 0) {
          correctAnswer = cleanedOpts[0];
        }
        blankSlots.push({
          id: slotId,
          correctAnswer,
          options: cleanedOpts,
        });
      } else {
        blankSlots.push({
          id: slotId,
          correctAnswer: inner.replace(/^\*+|\*+$/g, '').trim(),
          options: [],
        });
      }
      return `[[${slotIdx}]]`;
    });

    if (blankSlots.length > 0) {
      const prompt =
        promptLines.join('\n').trim() ||
        (isDropdown
          ? 'Chọn đáp án đúng trong mỗi danh sách thả xuống:'
          : 'Kéo các từ thích hợp vào đúng chỗ trống:');
      return {
        draft: {
          sourceNumber: chunk.sourceNumber,
          selected: true,
          hasDetectedAnswer: blankSlots.every((s) => s.correctAnswer.length > 0),
          question: {
            id: qId,
            type: isDropdown ? 'dropdown' : 'drag_drop',
            prompt,
            options: [],
            acceptedAnswers: [],
            timeLimit: 45,
            points: 1500,
            explanation,
            blankTemplate,
            blankSlots,
            extraBankItems: isDropdown ? undefined : extraBankItems,
          },
        },
        usedKeyTable: false,
      };
    }
  }

  // ---------------- INTERACTIVE TYPE 7: REORDER ----------------
  const reorderHeaderRegex = /^(?:thứ\s*tự|các\s*bước|sắp\s*xếp|order|sequence)\s*:\s*(.*)$/i;
  const hasReorderHeader = bodyLines.some((l) => reorderHeaderRegex.test(l));
  if (explicitType === 'reorder' || hasReorderHeader) {
    const promptLines: string[] = [];
    const items: ReorderItemConfig[] = [];
    let inOrderList = false;

    for (const line of bodyLines) {
      const rm = line.match(reorderHeaderRegex);
      if (rm) {
        inOrderList = true;
        const inlineVal = rm[1]?.trim();
        if (inlineVal) {
          const parts = inlineVal
            .split(/\s*(?:->|→|\||;)\s*/)
            .map((p) => p.trim())
            .filter(Boolean);
          parts.forEach((text) => items.push({ id: `${qId}_r${items.length + 1}`, text }));
        }
        continue;
      }
      const itemMatch = line.match(/^(?:[-•*]|\d+[.)])\s+(.+)$/);
      if (inOrderList || (explicitType === 'reorder' && itemMatch)) {
        inOrderList = true;
        const cleaned = (itemMatch ? itemMatch[1] : line).trim();
        if (cleaned) {
          items.push({ id: `${qId}_r${items.length + 1}`, text: cleaned });
        }
      } else {
        promptLines.push(line);
      }
    }

    if (items.length >= 2) {
      const prompt =
        promptLines.join('\n').trim() || 'Sắp xếp các mục sau theo đúng thứ tự từ trên xuống dưới:';
      return {
        draft: {
          sourceNumber: chunk.sourceNumber,
          selected: true,
          hasDetectedAnswer: true,
          question: {
            id: qId,
            type: 'reorder',
            prompt,
            options: [],
            acceptedAnswers: [],
            timeLimit: 45,
            points: 1500,
            explanation,
            reorderItems: items,
          },
        },
        usedKeyTable: false,
      };
    }
  }

  // ---------------- INTERACTIVE TYPE 8: MATCHING ----------------
  const matchPairRegex = /^(?:(?:[-•*]|ghép\s*:)\s*)?(.+?)\s*(?:<->|↔|->|→|=)\s*(.+)$/i;
  const hasStandardOptions = bodyLines.some((l) => /^\*?[A-F]\*?\s*[.)]\s+/.test(l));
  const matchingCandidateLines = bodyLines.filter(
    (l) =>
      matchPairRegex.test(l) &&
      !/^(?:đáp\s*án|answer|key|video|đoạn\s*văn|mốc\s*thời\s*gian)\s*:/i.test(l)
  );
  if (
    !hasStandardOptions &&
    (explicitType === 'matching' || matchingCandidateLines.length >= 2)
  ) {
    const promptLines: string[] = [];
    const pairs: MatchingPairConfig[] = [];
    for (const line of bodyLines) {
      if (/^(?:các\s*cặp|ghép\s*đôi)\s*:\s*$/i.test(line)) continue;
      const pm = line.match(matchPairRegex);
      if (pm && !/^(?:đáp\s*án|answer|key)\s*:/i.test(line)) {
        const left = pm[1].trim();
        const right = pm[2].trim();
        if (left && right) {
          pairs.push({ id: `${qId}_m${pairs.length + 1}`, left, right });
        }
      } else if (pairs.length === 0) {
        promptLines.push(line);
      }
    }
    if (pairs.length >= 2) {
      const prompt = promptLines.join('\n').trim() || 'Ghép mỗi mục ở cột trái với đáp án đúng ở cột phải:';
      return {
        draft: {
          sourceNumber: chunk.sourceNumber,
          selected: true,
          hasDetectedAnswer: true,
          question: {
            id: qId,
            type: 'matching',
            prompt,
            options: [],
            acceptedAnswers: [],
            timeLimit: 45,
            points: 1500,
            explanation,
            matchingPairs: pairs,
          },
        },
        usedKeyTable: false,
      };
    }
  }

  // ---------------- INTERACTIVE TYPE 9: OPEN ENDED ----------------
  const sampleAnswerRegex = /^(?:gợi\s*ý(?:\s*đáp\s*án)?|đáp\s*án\s*tham\s*khảo|đáp\s*án\s*mẫu|sample\s*answer)\s*[:\-–]\s*(.*)$/i;
  const hasSampleAnswerLine = bodyLines.some((l) => sampleAnswerRegex.test(l));
  if (!hasStandardOptions && (explicitType === 'open_ended' || hasSampleAnswerLine)) {
    const promptLines: string[] = [];
    const sampleLines: string[] = [];
    let inSample = false;
    for (const line of bodyLines) {
      const sm = line.match(sampleAnswerRegex);
      if (sm) {
        inSample = true;
        if (sm[1]?.trim()) sampleLines.push(sm[1].trim());
        continue;
      }
      if (inSample) {
        sampleLines.push(line);
      } else {
        promptLines.push(line);
      }
    }
    const prompt = promptLines.join('\n').trim();
    if (prompt) {
      return {
        draft: {
          sourceNumber: chunk.sourceNumber,
          selected: true,
          hasDetectedAnswer: true,
          question: {
            id: qId,
            type: 'open_ended',
            prompt,
            options: [],
            acceptedAnswers: [],
            timeLimit: 60,
            points: 0,
            explanation,
            sampleAnswer: sampleLines.join('\n').trim(),
          },
        },
        usedKeyTable: false,
      };
    }
  }

  // ---------------- INTERACTIVE TYPE 10: MULTI-QUESTION PASSAGE ----------------
  const passageDirectiveRegex = /^(?:đoạn\s*văn(?:\s*đọc\s*hiểu)?|bài\s*đọc|passage)\s*[:\-–]\s*(.*)$/i;
  const subQuestionHeaderRegex =
    /^(?:(?:câu\s*hỏi|câu|q)\s*\d{1,3}\.\d{1,2}|(?:câu\s*nhỏ|ý|hỏi|sub(?:\s*question)?)\s*\d{1,2})\s*[.:)\-–]\s*(.+)$/i;
  const hasPassageDirective = bodyLines.some((l) => passageDirectiveRegex.test(l));
  const hasSubQuestionHeaders = bodyLines.some((l) => subQuestionHeaderRegex.test(l));

  if (explicitType === 'passage' || hasPassageDirective || hasSubQuestionHeaders) {
    const promptLines: string[] = [];
    const passageLines: string[] = [];
    const rawSubBlocks: Array<{ prompt: string; lines: string[] }> = [];
    const legacyOptionLines: string[] = [];
    let state: 'prompt' | 'passage' | 'sub' | 'legacy_options' = 'prompt';

    const optDetectRegex = /^(?:(\*|\[x\]|\(x\)|✓|✔)\s*)?([A-F])(\*)?\s*[.)]\s*(.+)$/i;

    for (const rawLine of bodyLines) {
      const pm = rawLine.match(passageDirectiveRegex);
      if (pm && state === 'prompt') {
        state = 'passage';
        if (pm[1]?.trim()) passageLines.push(pm[1].trim());
        continue;
      }

      const sm = rawLine.match(subQuestionHeaderRegex);
      if (sm) {
        state = 'sub';
        rawSubBlocks.push({ prompt: sm[1].trim(), lines: [] });
        continue;
      }

      if (state === 'sub' && rawSubBlocks.length > 0) {
        rawSubBlocks[rawSubBlocks.length - 1].lines.push(rawLine);
        continue;
      }

      if (optDetectRegex.test(rawLine) || state === 'legacy_options') {
        state = 'legacy_options';
        legacyOptionLines.push(rawLine);
        continue;
      }

      if (state === 'passage') {
        passageLines.push(rawLine);
      } else {
        promptLines.push(rawLine);
      }
    }

    const parseSubBlock = (
      subPrompt: string,
      subRawLines: string[],
      subIdx: number
    ): { sub: PassageSubQuestion; hasAnswer: boolean } => {
      const subId = `${qId}_pq${subIdx + 1}`;
      const expanded: string[] = [];
      for (const l of subRawLines) {
        expanded.push(...expandInlineOptions(l));
      }

      const parsedOpts: Array<{ letter: string; text: string; markedCorrect: boolean }> = [];
      let subAnsRaw = '';
      const subExpLines: string[] = [];
      const optRegex = /^(?:(\*|\[x\]|\(x\)|✓|✔)\s*)?([A-F])(\*)?\s*[.)]\s*(.+)$/i;
      const ansRegex =
        /^(?:đáp\s*án(?:\s+đúng)?|chọn(?:\s+đáp\s+án)?|kết\s*quả|answer|correct(?:\s+answer)?|key)\s*[:\-–]\s*(.+)$/i;
      const expRegex = /^(?:giải\s*thích|lời\s*giải|explanation)\s*[:\-–]\s*(.*)$/i;

      for (const line of expanded) {
        const em = line.match(expRegex);
        if (em) {
          if (em[1]?.trim()) subExpLines.push(em[1].trim());
          continue;
        }
        const am = line.match(ansRegex);
        if (am) {
          subAnsRaw = am[1].trim();
          continue;
        }
        const om = line.match(optRegex);
        if (om) {
          let optText = om[4].trim();
          let trailing = false;
          if (/\s*(\*|✓|✔|\(đúng\)|\[đúng\]|\(correct\))$/i.test(optText)) {
            trailing = true;
            optText = optText.replace(/\s*(\*|✓|✔|\(đúng\)|\[đúng\]|\(correct\))$/i, '').trim();
          }
          parsedOpts.push({
            letter: om[2].toUpperCase(),
            text: optText,
            markedCorrect: Boolean(om[1]) || Boolean(om[3]) || trailing,
          });
          continue;
        }
        if (parsedOpts.length > 0) {
          parsedOpts[parsedOpts.length - 1].text = `${
            parsedOpts[parsedOpts.length - 1].text
          } ${line}`.trim();
        }
      }

      if (parsedOpts.length < 2) {
        const accepted = subAnsRaw
          ? subAnsRaw
              .split(/\s*[|;/]\s*|\s+hoặc\s+/i)
              .map((s) => s.trim())
              .filter(Boolean)
          : [];
        return {
          hasAnswer: accepted.length > 0,
          sub: {
            id: subId,
            type: 'fill_blank',
            prompt: subPrompt,
            options: [],
            acceptedAnswers: accepted.length > 0 ? accepted : [''],
            explanation: subExpLines.join(' ').trim(),
          },
        };
      }

      const correctLetters = new Set<string>();
      parsedOpts.forEach((o) => {
        if (o.markedCorrect) correctLetters.add(o.letter);
      });
      if (subAnsRaw) {
        const cleaned = subAnsRaw.replace(/^(?:đáp\s*án|chọn)\s*/i, '').replace(/\.$/, '').trim();
        if (/^[A-F](?:[\s,&+/]+(?:và\s+)?[A-F])*$/i.test(cleaned)) {
          cleaned
            .toUpperCase()
            .match(/[A-F]/g)
            ?.forEach((l) => correctLetters.add(l));
        } else {
          const norm = stripDiacritics(cleaned);
          parsedOpts.forEach((o) => {
            if (stripDiacritics(o.text) === norm) correctLetters.add(o.letter);
          });
        }
      }

      const isTF =
        parsedOpts.length === 2 &&
        parsedOpts.every((o) => /^(dung|sai|true|false)$/.test(stripDiacritics(o.text)));
      const subType: PassageSubQuestionType = isTF
        ? 'true_false'
        : correctLetters.size > 1
          ? 'multi_select'
          : 'single_choice';
      const hasAns = correctLetters.size > 0;

      return {
        hasAnswer: hasAns,
        sub: {
          id: subId,
          type: subType,
          prompt: subPrompt,
          options: parsedOpts.slice(0, 6).map((o, idx) => ({
            id: `${subId}_opt_${idx + 1}`,
            text: o.text,
            isCorrect: hasAns ? correctLetters.has(o.letter) : idx === 0,
          })),
          acceptedAnswers: [],
          explanation: subExpLines.join(' ').trim(),
        },
      };
    };

    const passageText = passageLines.join('\n').trim();
    const subsBuilt: Array<{ sub: PassageSubQuestion; hasAnswer: boolean }> =
      rawSubBlocks.length > 0
        ? rawSubBlocks.map((b, idx) => parseSubBlock(b.prompt, b.lines, idx))
        : legacyOptionLines.length >= 2
          ? [
              parseSubBlock(
                promptLines.join(' ').trim() || 'Chọn đáp án đúng theo đoạn văn trên:',
                legacyOptionLines,
                0
              ),
            ]
          : [];

    if (passageText && subsBuilt.length > 0) {
      const allHaveAns = subsBuilt.every((s) => s.hasAnswer);
      const headerPrompt =
        rawSubBlocks.length > 0
          ? promptLines.join('\n').trim() || 'Đọc đoạn văn sau và trả lời các câu hỏi bên dưới:'
          : 'Đọc đoạn văn sau và trả lời câu hỏi bên dưới:';
      return {
        draft: {
          sourceNumber: chunk.sourceNumber,
          selected: true,
          hasDetectedAnswer: allHaveAns,
          warning: allHaveAns
            ? undefined
            : 'Có câu hỏi nhỏ trong đoạn văn chưa nhận diện được đáp án đúng.',
          question: {
            id: qId,
            type: 'passage',
            prompt: headerPrompt,
            options: [],
            acceptedAnswers: [],
            timeLimit: Math.min(180, Math.max(60, subsBuilt.length * 35)),
            points: 1500,
            explanation,
            passageText,
            passageQuestions: subsBuilt.map((s) => s.sub),
          },
        },
        usedKeyTable: false,
      };
    }
  }

  // ---------------- STANDARD OPTION & MEDIA TYPES (single_choice, multi_select, true_false, fill_blank, interactive_video, poll) ----------------
  const expandedLines: string[] = [];
  for (const rawLine of bodyLines) {
    const parts = expandInlineOptions(rawLine);
    expandedLines.push(...parts);
  }

  const promptLines: string[] = [];
  const passageLines: string[] = [];
  let videoUrl = '';
  let videoTimestampSec = 0;
  let inPassage = false;
  const parsedOptions: Array<{ letter: string; text: string; markedCorrect: boolean }> = [];
  let inlineAnswerRaw = '';

  const optionLineRegex =
    /^(?:(\*|\[x\]|\(x\)|✓|✔)\s*)?([A-F])(\*)?\s*[.)]\s*(.+)$/i;
  const answerLineRegex =
    /^(?:đáp\s*án(?:\s+đúng)?|chọn(?:\s+đáp\s+án)?|kết\s*quả|answer|correct(?:\s+answer)?|key)\s*[:\-–]\s*(.+)$/i;
  const passageLineRegex = /^(?:đoạn\s*văn(?:\s*đọc\s*hiểu)?|bài\s*đọc|passage)\s*[:\-–]\s*(.*)$/i;
  const videoLineRegex = /^(?:video(?:\s*url)?|liên\s*kết\s*video)\s*[:\-–]\s*(.+)$/i;
  const timestampLineRegex = /^(?:mốc\s*thời\s*gian|thời\s*điểm|timestamp)\s*[:\-–]\s*(.+)$/i;

  for (const line of expandedLines) {
    const ansMatch = line.match(answerLineRegex);
    if (ansMatch) {
      inlineAnswerRaw = ansMatch[1].trim();
      inPassage = false;
      continue;
    }

    const optMatch = line.match(optionLineRegex);
    if (optMatch) {
      inPassage = false;
      const prefixMark = Boolean(optMatch[1]);
      const letter = optMatch[2].toUpperCase();
      const suffixMark = Boolean(optMatch[3]);
      let optText = optMatch[4].trim();
      let trailingMark = false;
      if (/\s*(\*|✓|✔|\(đúng\)|\[đúng\]|\(correct\))$/i.test(optText)) {
        trailingMark = true;
        optText = optText.replace(/\s*(\*|✓|✔|\(đúng\)|\[đúng\]|\(correct\))$/i, '').trim();
      }
      parsedOptions.push({
        letter,
        text: optText,
        markedCorrect: prefixMark || suffixMark || trailingMark,
      });
      continue;
    }

    const videoMatch = line.match(videoLineRegex);
    if (videoMatch && parsedOptions.length === 0) {
      videoUrl = videoMatch[1].trim();
      inPassage = false;
      continue;
    }

    const tsMatch = line.match(timestampLineRegex);
    if (tsMatch && parsedOptions.length === 0) {
      videoTimestampSec = parseTimestampSeconds(tsMatch[1]);
      inPassage = false;
      continue;
    }

    const passageMatch = line.match(passageLineRegex);
    if (passageMatch && parsedOptions.length === 0) {
      inPassage = true;
      if (passageMatch[1]?.trim()) passageLines.push(passageMatch[1].trim());
      continue;
    }

    if (parsedOptions.length > 0) {
      // Continuation line of the previous option
      parsedOptions[parsedOptions.length - 1].text = `${
        parsedOptions[parsedOptions.length - 1].text
      } ${line}`.trim();
    } else if (inPassage) {
      passageLines.push(line);
    } else {
      promptLines.push(line);
    }
  }

  const prompt = promptLines.join('\n').trim();
  if (!prompt) return null;

  // Case 1: Fill-in-the-blank (no A/B/C/D options found)
  if (parsedOptions.length < 2) {
    const accepted = inlineAnswerRaw
      ? inlineAnswerRaw
          .split(/\s*[|;/]\s*|\s+hoặc\s+/i)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const hasDetectedAnswer = accepted.length > 0;
    const question: QuizQuestion = {
      id: qId,
      type: 'fill_blank',
      prompt,
      options: [],
      acceptedAnswers: hasDetectedAnswer ? accepted : [''],
      timeLimit: 30,
      points: 1000,
      explanation,
    };

    return {
      draft: {
        question,
        selected: true,
        sourceNumber: chunk.sourceNumber,
        hasDetectedAnswer,
        warning: hasDetectedAnswer
          ? undefined
          : 'Chưa nhận diện được đáp án điền vào chỗ trống — vui lòng bổ sung.',
      },
      usedKeyTable: false,
    };
  }

  // Case 2: Option-based question (single_choice, multi_select, true_false, passage, interactive_video, poll)
  const correctLetters = new Set<string>();
  parsedOptions.forEach((o) => {
    if (o.markedCorrect) correctLetters.add(o.letter);
  });

  if (inlineAnswerRaw) {
    // Check if inlineAnswerRaw lists letters like "A", "A, C", "A và B", "B."
    const cleanedAns = inlineAnswerRaw
      .replace(/^(?:đáp\s*án|chọn)\s*/i, '')
      .replace(/\.$/, '')
      .trim();
    if (/^[A-F](?:[\s,&+/]+(?:và\s+)?[A-F])*$/i.test(cleanedAns)) {
      cleanedAns
        .toUpperCase()
        .match(/[A-F]/g)
        ?.forEach((l) => correctLetters.add(l));
    } else {
      // Try matching by option text (e.g. "Đáp án: Đúng")
      const normAns = stripDiacritics(cleanedAns);
      parsedOptions.forEach((o) => {
        if (stripDiacritics(o.text) === normAns) {
          correctLetters.add(o.letter);
        }
      });
    }
  }

  let usedKeyTable = false;
  if (correctLetters.size === 0 && answerKeyMap.has(chunk.sourceNumber)) {
    answerKeyMap.get(chunk.sourceNumber)?.forEach((l) => correctLetters.add(l));
    usedKeyTable = correctLetters.size > 0;
  }

  const passageText = passageLines.join('\n').trim();
  const isPoll = explicitType === 'poll';
  const hasDetectedAnswer = isPoll || correctLetters.size > 0;

  // Detect True/False
  const isTrueFalse =
    explicitType === 'true_false' ||
    (parsedOptions.length === 2 &&
      parsedOptions.every((o) => /^(dung|sai|true|false)$/.test(stripDiacritics(o.text))));

  const type: QuestionType = isPoll
    ? 'poll'
    : videoUrl || explicitType === 'interactive_video'
      ? 'interactive_video'
      : passageText || explicitType === 'passage'
        ? 'passage'
        : isTrueFalse
          ? 'true_false'
          : explicitType === 'multi_select' || correctLetters.size > 1
            ? 'multi_select'
            : 'single_choice';

  const options: QuestionOption[] = parsedOptions.slice(0, 6).map((o, idx) => ({
    id: `${qId}_opt_${idx + 1}`,
    text: o.text,
    isCorrect: isPoll ? false : hasDetectedAnswer ? correctLetters.has(o.letter) : idx === 0,
  }));

  const question: QuizQuestion = {
    id: qId,
    type,
    prompt,
    options,
    acceptedAnswers: [],
    timeLimit:
      type === 'true_false'
        ? 20
        : type === 'passage' || type === 'interactive_video'
          ? 60
          : type === 'multi_select'
            ? 45
            : 30,
    points: isPoll ? 0 : type === 'multi_select' ? 1500 : 1000,
    explanation,
    ...(type === 'passage' ? { passageText } : {}),
    ...(type === 'interactive_video' ? { videoUrl, videoTimestampSec } : {}),
  };

  return {
    draft: {
      question,
      selected: true,
      sourceNumber: chunk.sourceNumber,
      hasDetectedAnswer,
      warning: hasDetectedAnswer
        ? undefined
        : 'Chưa thấy đáp án đúng trong tệp (đang tạm chọn A — bạn có thể đổi ngay bên dưới).',
    },
    usedKeyTable,
  };
}

export function parseQuestionsFromRawText(
  rawText: string,
  fileName = 'Nội dung dán trực tiếp',
  detectedFormat: DetectedFileFormat = 'TEXT'
): FileParseResult {
  const { cleanedText, keyMap } = extractAnswerKeyMap(rawText);
  const chunks = splitIntoQuestionChunks(cleanedText);

  const drafts: ParsedQuestionDraft[] = [];
  let keyTableMatched = 0;

  for (const chunk of chunks) {
    const parsed = parseSingleQuestionChunk(chunk, keyMap);
    if (parsed) {
      drafts.push(parsed.draft);
      if (parsed.usedKeyTable) keyTableMatched++;
    }
  }

  const withAnswers = drafts.filter((d) => d.hasDetectedAnswer).length;

  return {
    fileName,
    detectedFormat,
    suggestedTitle: cleanTitleFromFileName(fileName),
    suggestedSubject: inferSubjectFromText(`${fileName}\n${rawText}`),
    questions: drafts,
    rawTextPreview: rawText,
    stats: {
      totalFound: drafts.length,
      withAnswers,
      missingAnswers: drafts.length - withAnswers,
      answerKeyTableMatched: keyTableMatched,
    },
  };
}

// ---------------- DOCX PARSER (WITH UNDERLINE / BOLD ANSWER DETECTION) ----------------

function extractLinesFromDocxHtml(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const lines: string[] = [];

  const blocks = doc.body.querySelectorAll('p, li, tr');
  blocks.forEach((el) => {
    // Avoid double-reading <p> inside <tr> or <li>
    if (el.tagName === 'P' && el.closest('li, td, th')) return;

    if (el.tagName === 'TR') {
      const cells = Array.from(el.querySelectorAll('td, th'))
        .map((c) => c.textContent?.replace(/\s+/g, ' ').trim() || '')
        .filter(Boolean);
      if (cells.length > 0) {
        lines.push(cells.join('  '));
      }
      return;
    }

    const rawText = (el.textContent || '').replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    if (!rawText) return;

    // Detect if an option marker (A., B., C., D.) is underlined (<u>) — the standard Vietnamese Word answer key convention!
    let enhancedLine = rawText;
    const underlinedNodes = Array.from(el.querySelectorAll('u'));
    if (underlinedNodes.length > 0) {
      const underlinedTexts = underlinedNodes
        .map((n) => (n.textContent || '').trim())
        .filter(Boolean);

      for (const uText of underlinedTexts) {
        const markerMatch = uText.match(/^([A-F])\s*[.)]?$/i);
        if (markerMatch) {
          const letter = markerMatch[1].toUpperCase();
          enhancedLine = enhancedLine.replace(
            new RegExp(`(^|\\s)(${letter}\\s*[.)])`, 'g'),
            '$1*$2'
          );
        } else if (/^[A-F]\s*[.)]\s+\S+/.test(uText) && underlinedTexts.length === 1) {
          const letter = uText[0].toUpperCase();
          enhancedLine = enhancedLine.replace(
            new RegExp(`(^|\\s)(${letter}\\s*[.)])`),
            '$1*$2'
          );
        }
      }
    }

    lines.push(enhancedLine);
  });

  return lines.join('\n');
}

async function parseDocxFile(file: File): Promise<FileParseResult> {
  const mammoth = await import('mammoth');
  const arrayBuffer = await file.arrayBuffer();
  const htmlResult = await mammoth.convertToHtml(
    { arrayBuffer },
    {
      styleMap: ['u => u', 'b => strong'],
    }
  );
  const extractedText = extractLinesFromDocxHtml(htmlResult.value);
  return parseQuestionsFromRawText(extractedText, file.name, 'DOCX');
}

// ---------------- PDF PARSER ----------------

async function parsePdfFile(file: File): Promise<FileParseResult> {
  const [pdfjs, workerModule] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;

  const pageTexts: string[] = [];
  for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    type PositionedItem = { str: string; x: number; y: number };
    const items: PositionedItem[] = [];

    for (const raw of content.items) {
      if ('str' in raw && typeof raw.str === 'string' && raw.str.trim().length > 0) {
        const transform = raw.transform as number[];
        items.push({
          str: raw.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
        });
      }
    }

    // Group items by similar Y coordinate (tolerance 4px)
    items.sort((a, b) => {
      if (Math.abs(b.y - a.y) > 4) return b.y - a.y;
      return a.x - b.x;
    });

    const lines: string[] = [];
    let currentLineY: number | null = null;
    let currentLineParts: PositionedItem[] = [];

    const flushLine = () => {
      if (currentLineParts.length === 0) return;
      currentLineParts.sort((a, b) => a.x - b.x);
      let lineStr = '';
      for (let i = 0; i < currentLineParts.length; i++) {
        const cur = currentLineParts[i];
        if (i > 0) {
          const prev = currentLineParts[i - 1];
          const gap = cur.x - prev.x;
          lineStr += gap > 45 ? '   ' : ' ';
        }
        lineStr += cur.str;
      }
      lines.push(lineStr.replace(/\s{4,}/g, '   ').trim());
    };

    for (const item of items) {
      if (currentLineY === null || Math.abs(item.y - currentLineY) > 4) {
        flushLine();
        currentLineY = item.y;
        currentLineParts = [item];
      } else {
        currentLineParts.push(item);
      }
    }
    flushLine();
    pageTexts.push(lines.join('\n'));
  }

  const fullText = pageTexts.join('\n\n');
  return parseQuestionsFromRawText(fullText, file.name, 'PDF');
}

// ---------------- SPREADSHEET (XLSX / CSV) PARSER ----------------

function parseSpreadsheetFile(file: File, arrayBuffer: ArrayBuffer): FileParseResult {
  const format: DetectedFileFormat = file.name.toLowerCase().endsWith('.csv') ? 'CSV' : 'XLSX';
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });

  if (rows.length === 0) {
    return {
      fileName: file.name,
      detectedFormat: format,
      suggestedTitle: cleanTitleFromFileName(file.name),
      suggestedSubject: inferSubjectFromText(file.name),
      questions: [],
      rawTextPreview: '',
      stats: { totalFound: 0, withAnswers: 0, missingAnswers: 0, answerKeyTableMatched: 0 },
    };
  }

  const headerRow = rows[0].map((c) => stripDiacritics(String(c ?? '')));

  const findCol = (patterns: RegExp[]): number => {
    for (let i = 0; i < headerRow.length; i++) {
      if (patterns.some((p) => p.test(headerRow[i]))) return i;
    }
    return -1;
  };

  let promptCol = findCol([/^(cau hoi|noi dung|question|prompt|de bai)/]);
  const typeCol = findCol([/^(loai|dang|type)/]);
  const optCols = [
    findCol([/^(dap an a|phuong an a|lua chon a|option a|option 1|choice 1|a)$/]),
    findCol([/^(dap an b|phuong an b|lua chon b|option b|option 2|choice 2|b)$/]),
    findCol([/^(dap an c|phuong an c|lua chon c|option c|option 3|choice 3|c)$/]),
    findCol([/^(dap an d|phuong an d|lua chon d|option d|option 4|choice 4|d)$/]),
    findCol([/^(dap an e|phuong an e|lua chon e|option e|option 5|choice 5|e)$/]),
    findCol([/^(dap an f|phuong an f|lua chon f|option f|option 6|choice 6|f)$/]),
  ];
  let answerCol = findCol([/^(dap an dung|dap an|ket qua|correct|answer|key)/]);
  const explanationCol = findCol([/^(giai thich|loi giai|huong dan|explanation)/]);
  const timeCol = findCol([/^(thoi gian|time|giay|seconds)/]);
  const pointsCol = findCol([/^(diem|points|score)/]);

  // If no header matched, assume standard positional columns: [Prompt, A, B, C, D, Correct, Explanation]
  let startRow = 1;
  if (promptCol === -1) {
    startRow = 0;
    promptCol = 0;
    optCols[0] = 1;
    optCols[1] = 2;
    optCols[2] = 3;
    optCols[3] = 4;
    answerCol = 5;
  }

  const drafts: ParsedQuestionDraft[] = [];
  const rawPreviewLines: string[] = [];

  for (let r = startRow; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const prompt = String(row[promptCol] ?? '').trim();
    if (!prompt) continue;

    rawPreviewLines.push(`Câu ${drafts.length + 1}: ${prompt}`);

    const rawType = typeCol >= 0 ? stripDiacritics(String(row[typeCol] ?? '')) : '';
    const optionTexts = optCols
      .map((colIdx) => (colIdx >= 0 ? String(row[colIdx] ?? '').trim() : ''))
      .filter((t) => t.length > 0);
    const rawAnswer = answerCol >= 0 ? String(row[answerCol] ?? '').trim() : '';
    const explanation = explanationCol >= 0 ? String(row[explanationCol] ?? '').trim() : '';
    const parsedTime = timeCol >= 0 ? Number(row[timeCol]) : NaN;
    const parsedPoints = pointsCol >= 0 ? Number(row[pointsCol]) : NaN;

    const qId = makeId('q');
    const timeLimit = !Number.isNaN(parsedTime) && parsedTime >= 5 && parsedTime <= 300 ? parsedTime : 30;
    const points = !Number.isNaN(parsedPoints) && parsedPoints >= 0 && parsedPoints <= 5000 ? parsedPoints : 1000;

    if (
      optionTexts.length < 2 ||
      /dien|fill|short/.test(rawType)
    ) {
      const accepted = rawAnswer
        ? rawAnswer
            .split(/\s*[|;/]\s*/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];
      const hasAns = accepted.length > 0;
      drafts.push({
        sourceNumber: drafts.length + 1,
        selected: true,
        hasDetectedAnswer: hasAns,
        warning: hasAns ? undefined : 'Chưa có đáp án trong cột Đáp án đúng.',
        question: {
          id: qId,
          type: 'fill_blank',
          prompt,
          options: [],
          acceptedAnswers: hasAns ? accepted : [''],
          timeLimit,
          points,
          explanation,
        },
      });
      continue;
    }

    const correctIdxSet = new Set<number>();
    if (rawAnswer) {
      const tokens = rawAnswer
        .split(/[,;&+/]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      for (const tok of tokens) {
        if (/^[A-F]$/i.test(tok)) {
          const idx = tok.toUpperCase().charCodeAt(0) - 65;
          if (idx >= 0 && idx < optionTexts.length) correctIdxSet.add(idx);
        } else if (/^[1-6]$/.test(tok)) {
          const idx = Number(tok) - 1;
          if (idx >= 0 && idx < optionTexts.length) correctIdxSet.add(idx);
        } else {
          const matchIdx = optionTexts.findIndex(
            (opt) => stripDiacritics(opt) === stripDiacritics(tok)
          );
          if (matchIdx >= 0) correctIdxSet.add(matchIdx);
        }
      }
    }

    const isPoll = /khao sat|poll/.test(rawType);
    const isTF =
      /dung.*sai|true.*false/.test(rawType) ||
      (optionTexts.length === 2 &&
        optionTexts.every((t) => /^(dung|sai|true|false)$/.test(stripDiacritics(t))));
    const type: QuestionType = isPoll
      ? 'poll'
      : isTF
        ? 'true_false'
        : correctIdxSet.size > 1 || /nhieu|multi/.test(rawType)
          ? 'multi_select'
          : 'single_choice';

    const hasAns = isPoll || correctIdxSet.size > 0;
    const options: QuestionOption[] = optionTexts.slice(0, 6).map((text, idx) => ({
      id: `${qId}_opt_${idx + 1}`,
      text,
      isCorrect: isPoll ? false : hasAns ? correctIdxSet.has(idx) : idx === 0,
    }));

    drafts.push({
      sourceNumber: drafts.length + 1,
      selected: true,
      hasDetectedAnswer: hasAns,
      warning: hasAns ? undefined : 'Chưa thấy đáp án đúng — đang tạm chọn phương án A.',
      question: {
        id: qId,
        type,
        prompt,
        options,
        acceptedAnswers: [],
        timeLimit,
        points: isPoll ? 0 : points,
        explanation,
      },
    });
  }

  const withAnswers = drafts.filter((d) => d.hasDetectedAnswer).length;

  return {
    fileName: file.name,
    detectedFormat: format,
    suggestedTitle: cleanTitleFromFileName(file.name),
    suggestedSubject: inferSubjectFromText(`${file.name}\n${rawPreviewLines.join('\n')}`),
    questions: drafts,
    rawTextPreview: rawPreviewLines.join('\n'),
    stats: {
      totalFound: drafts.length,
      withAnswers,
      missingAnswers: drafts.length - withAnswers,
      answerKeyTableMatched: 0,
    },
  };
}

// ---------------- JSON PARSER ----------------

function parseJsonFile(file: File, text: string): FileParseResult {
  const parsed = JSON.parse(text) as Partial<Quiz> | QuizQuestion[];
  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.questions)
      ? parsed.questions
      : [];

  const drafts: ParsedQuestionDraft[] = rawList
    .filter((q) => q && typeof q.prompt === 'string' && q.prompt.trim().length > 0)
    .map((q, idx) => {
      const qId = makeId('q');
      const type: QuestionType = q.type || 'single_choice';
      const hasAns =
        isNonGradableType(type) ||
        (type === 'fill_blank'
          ? Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.some((a) => a.trim())
          : type === 'passage'
            ? Boolean(q.passageText?.trim() && ((q.passageQuestions?.length ?? 0) > 0 || (q.options?.length ?? 0) >= 2))
            : type === 'fill_table'
            ? Boolean(q.tableConfig?.rows?.length)
            : type === 'drag_drop' || type === 'dropdown'
              ? Boolean(q.blankSlots?.length)
              : type === 'categorize'
                ? Boolean(q.categories?.length)
                : type === 'reorder'
                  ? Boolean(q.reorderItems?.length)
                  : type === 'matching'
                    ? Boolean(q.matchingPairs?.length)
                    : type === 'hot_text'
                      ? Boolean(q.hotTextSegments?.length)
                      : type === 'match_table'
                        ? Boolean(q.matchTableConfig?.rows?.length)
                        : Array.isArray(q.options) && q.options.some((o) => o.isCorrect));
      return {
        sourceNumber: idx + 1,
        selected: true,
        hasDetectedAnswer: hasAns,
        question: {
          ...q,
          id: qId,
          type,
          prompt: q.prompt.trim(),
          imageUrl: q.imageUrl,
          options: Array.isArray(q.options)
            ? q.options.map((o, oIdx) => ({
                id: `${qId}_opt_${oIdx + 1}`,
                text: String(o.text || '').trim(),
                isCorrect: Boolean(o.isCorrect),
              }))
            : [],
          acceptedAnswers: Array.isArray(q.acceptedAnswers) ? q.acceptedAnswers : [],
          timeLimit: q.timeLimit || 30,
          points: isNonGradableType(type) ? 0 : q.points ?? 1000,
          explanation: q.explanation || '',
        },
      };
    });

  const withAnswers = drafts.filter((d) => d.hasDetectedAnswer).length;
  const titleFromJson = !Array.isArray(parsed) && parsed?.title ? parsed.title : cleanTitleFromFileName(file.name);

  return {
    fileName: file.name,
    detectedFormat: 'JSON',
    suggestedTitle: titleFromJson,
    suggestedSubject:
      (!Array.isArray(parsed) && parsed?.subject) || inferSubjectFromText(titleFromJson),
    questions: drafts,
    rawTextPreview: text.slice(0, 4000),
    stats: {
      totalFound: drafts.length,
      withAnswers,
      missingAnswers: drafts.length - withAnswers,
      answerKeyTableMatched: 0,
    },
  };
}

// ---------------- UNIFIED FILE ENTRY POINT ----------------

export async function parseUploadedQuizFile(file: File): Promise<FileParseResult> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.docx')) {
    return parseDocxFile(file);
  }
  if (lower.endsWith('.pdf')) {
    return parsePdfFile(file);
  }
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv')) {
    const buffer = await file.arrayBuffer();
    return parseSpreadsheetFile(file, buffer);
  }
  if (lower.endsWith('.json')) {
    const text = await file.text();
    return parseJsonFile(file, text);
  }
  if (lower.endsWith('.txt') || lower.endsWith('.md') || file.type.startsWith('text/')) {
    const text = await file.text();
    return parseQuestionsFromRawText(text, file.name, 'TXT');
  }

  throw new Error(
    'Định dạng tệp chưa được hỗ trợ. Vui lòng chọn tệp .docx, .pdf, .xlsx, .csv, .txt hoặc .json.'
  );
}

// ---------------- DOWNLOAD EXCEL TEMPLATE ----------------

export function downloadExcelQuizTemplate(): void {
  const rows = [
    [
      'Câu hỏi',
      'Loại',
      'Đáp án A',
      'Đáp án B',
      'Đáp án C',
      'Đáp án D',
      'Đáp án đúng',
      'Thời gian',
      'Điểm',
      'Giải thích',
    ],
    [
      'Thủ đô của Việt Nam là thành phố nào?',
      '1 đáp án',
      'Hà Nội',
      'TP. Hồ Chí Minh',
      'Đà Nẵng',
      'Huế',
      'A',
      20,
      1000,
      'Hà Nội là thủ đô của nước Cộng hòa xã hội chủ nghĩa Việt Nam.',
    ],
    [
      'Chọn tất cả các số nguyên tố trong các số sau:',
      'Nhiều đáp án',
      '2',
      '4',
      '7',
      '9',
      'A, C',
      30,
      1500,
      '2 và 7 chỉ chia hết cho 1 và chính nó.',
    ],
    [
      'Trái Đất quay quanh Mặt Trời theo quỹ đạo hình elip.',
      'Đúng / Sai',
      'Đúng',
      'Sai',
      '',
      '',
      'A',
      15,
      1000,
      'Theo định luật I Kepler, các hành tinh chuyển động trên quỹ đạo elip.',
    ],
    [
      'Kết quả của phép tính 15 x 4 bằng bao nhiêu?',
      'Điền đáp án',
      '',
      '',
      '',
      '',
      '60',
      25,
      1000,
      '15 nhân 4 bằng 60.',
    ],
  ];

  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!cols'] = [
    { wch: 44 },
    { wch: 14 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 10 },
    { wch: 10 },
    { wch: 36 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'CauHoi');
  XLSX.writeFile(wb, 'QuickQuiz_Mau_Cau_Hoi.xlsx');
}
