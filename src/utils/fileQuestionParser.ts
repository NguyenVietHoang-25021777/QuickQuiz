import * as XLSX from 'xlsx';
import {
  type QuestionOption,
  type QuestionType,
  type Quiz,
  type QuizQuestion,
  type QuizSubject,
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
    /^(?:câu\s*hỏi|câu|bài|question|q)\s*(\d{1,3})\s*(?:[.:)\-–]|$)\s*(.*)$/i;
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
    const hasAnswer = /(?:đáp\s*án|answer|key)\s*:/i.test(joined);
    if (hasOptions || hasAnswer) {
      chunks.push({ sourceNumber: idx + 1, lines });
    }
  });

  return chunks;
}

function parseSingleQuestionChunk(
  chunk: RawQuestionChunk,
  answerKeyMap: Map<number, string[]>
): { draft: ParsedQuestionDraft; usedKeyTable: boolean } | null {
  const expandedLines: string[] = [];
  for (const rawLine of chunk.lines) {
    const parts = expandInlineOptions(rawLine);
    expandedLines.push(...parts);
  }

  const promptLines: string[] = [];
  const parsedOptions: Array<{ letter: string; text: string; markedCorrect: boolean }> = [];
  const explanationLines: string[] = [];
  let inlineAnswerRaw = '';
  let inExplanation = false;

  const optionLineRegex =
    /^(?:(\*|\[x\]|\(x\)|✓|✔)\s*)?([A-F])(\*)?\s*[.)]\s*(.+)$/i;
  const answerLineRegex =
    /^(?:đáp\s*án(?:\s+đúng)?|chọn(?:\s+đáp\s+án)?|kết\s*quả|answer|correct(?:\s+answer)?|key)\s*[:\-–]\s*(.+)$/i;
  const explanationLineRegex =
    /^(?:giải\s*thích|lời\s*giải|hướng\s*dẫn(?:\s+giải)?|nhận\s*xét|explanation|solution)\s*[:\-–]\s*(.*)$/i;

  for (const line of expandedLines) {
    const expMatch = line.match(explanationLineRegex);
    if (expMatch) {
      inExplanation = true;
      if (expMatch[1]?.trim()) explanationLines.push(expMatch[1].trim());
      continue;
    }

    const ansMatch = line.match(answerLineRegex);
    if (ansMatch) {
      inlineAnswerRaw = ansMatch[1].trim();
      inExplanation = false;
      continue;
    }

    if (inExplanation) {
      explanationLines.push(line);
      continue;
    }

    const optMatch = line.match(optionLineRegex);
    if (optMatch) {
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

    if (parsedOptions.length > 0) {
      // Continuation line of the previous option
      parsedOptions[parsedOptions.length - 1].text = `${
        parsedOptions[parsedOptions.length - 1].text
      } ${line}`.trim();
    } else {
      promptLines.push(line);
    }
  }

  const prompt = promptLines.join('\n').trim();
  if (!prompt) return null;

  const qId = makeId('q');
  const explanation = explanationLines.join('\n').trim();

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

  // Case 2: Option-based question (single_choice, multi_select, true_false)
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

  const hasDetectedAnswer = correctLetters.size > 0;

  // Detect True/False
  const isTrueFalse =
    parsedOptions.length === 2 &&
    parsedOptions.every((o) => /^(dung|sai|true|false)$/.test(stripDiacritics(o.text)));

  const type: QuestionType = isTrueFalse
    ? 'true_false'
    : correctLetters.size > 1
      ? 'multi_select'
      : 'single_choice';

  const options: QuestionOption[] = parsedOptions.slice(0, 6).map((o, idx) => ({
    id: `${qId}_opt_${idx + 1}`,
    text: o.text,
    isCorrect: hasDetectedAnswer ? correctLetters.has(o.letter) : idx === 0,
  }));

  const question: QuizQuestion = {
    id: qId,
    type,
    prompt,
    options,
    acceptedAnswers: [],
    timeLimit: type === 'true_false' ? 20 : type === 'multi_select' ? 45 : 30,
    points: type === 'multi_select' ? 1500 : 1000,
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
        type === 'poll' ||
        (type === 'fill_blank'
          ? Array.isArray(q.acceptedAnswers) && q.acceptedAnswers.some((a) => a.trim())
          : Array.isArray(q.options) && q.options.some((o) => o.isCorrect));
      return {
        sourceNumber: idx + 1,
        selected: true,
        hasDetectedAnswer: hasAns,
        question: {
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
          points: type === 'poll' ? 0 : q.points ?? 1000,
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
