import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  limit,
  updateDoc,
  increment,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, ensureFirebaseAuthSession } from '../lib/firebase';
import type {
  Quiz,
  GameSession,
  SessionParticipant,
  QuizAttempt,
} from '../types/quiz';
import { buildStarterQuizzes } from '../data/starterQuizzes';

export interface FirebaseServiceError {
  code: string;
  message: string;
  isPermissionError: boolean;
  isDatabaseMissingOrTimeout: boolean;
}

const WRITE_TIMEOUT_MS = 12000;

async function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(
        `Hết thời gian chờ phản hồi từ máy chủ khi ${label}. Vui lòng kiểm tra kết nối mạng và thử lại.`
      ) as Error & { code?: string };
      err.code = 'deadline-exceeded';
      reject(err);
    }, WRITE_TIMEOUT_MS);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function normalizeFirebaseError(err: unknown): FirebaseServiceError {
  const errorObj = err as { code?: string; message?: string };
  const code = String(errorObj?.code ?? 'unknown');
  const rawMessage = String(errorObj?.message ?? '');
  const lowerMsg = rawMessage.toLowerCase();

  const isPermissionError =
    code === 'permission-denied' ||
    lowerMsg.includes('missing or insufficient permissions') ||
    lowerMsg.includes('permission_denied') ||
    lowerMsg.includes('permission denied');

  const isDatabaseMissingOrTimeout =
    code === 'not-found' ||
    code === 'deadline-exceeded' ||
    code === 'unavailable' ||
    code === 'failed-precondition' ||
    lowerMsg.includes('database (default) does not exist') ||
    lowerMsg.includes('could not reach cloud firestore');

  const isTooLarge =
    code === 'invalid-argument' &&
    (lowerMsg.includes('exceeds the maximum allowed size') || lowerMsg.includes('1,048,576'));

  if (isPermissionError) {
    return {
      code,
      isPermissionError: true,
      isDatabaseMissingOrTimeout: false,
      message: 'Hiện chưa có quyền lưu hoặc đọc dữ liệu. Vui lòng thử lại sau.',
    };
  }

  if (isTooLarge) {
    return {
      code,
      isPermissionError: false,
      isDatabaseMissingOrTimeout: false,
      message:
        'Bộ câu hỏi vượt quá giới hạn dung lượng 1MB (thường do ảnh đính kèm quá nặng). Hãy giảm bớt ảnh hoặc dùng đường dẫn ảnh URL.',
    };
  }

  if (isDatabaseMissingOrTimeout) {
    return {
      code,
      isPermissionError: false,
      isDatabaseMissingOrTimeout: true,
      message:
        'Không thể kết nối tới máy chủ lưu trữ. Vui lòng kiểm tra kết nối mạng và thử lại.',
    };
  }

  return {
    code,
    isPermissionError: false,
    isDatabaseMissingOrTimeout: false,
    message: 'Không thể đồng bộ dữ liệu lúc này. Vui lòng thử lại.',
  };
}

// Strip undefined properties, guard non-finite numbers, and wrap nested arrays for Firestore compatibility
function cleanForFirestore<T>(input: T, insideArray = false): T {
  if (Array.isArray(input)) {
    const cleanedItems = input.map((item) => cleanForFirestore(item, true));
    if (insideArray) {
      return { __nestedArray: cleanedItems } as unknown as T;
    }
    return cleanedItems as unknown as T;
  }
  if (typeof input === 'number') {
    return (Number.isFinite(input) ? input : 0) as unknown as T;
  }
  if (input !== null && typeof input === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = cleanForFirestore(v, false);
      }
    }
    return out as T;
  }
  return input;
}

function hydrateFromFirestore<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => hydrateFromFirestore(item)) as unknown as T;
  }
  if (input !== null && typeof input === 'object') {
    const record = input as Record<string, unknown>;
    if (Array.isArray(record.__nestedArray) && Object.keys(record).length === 1) {
      return hydrateFromFirestore(record.__nestedArray) as unknown as T;
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(record)) {
      out[k] = hydrateFromFirestore(v);
    }
    return out as T;
  }
  return input;
}

// ---------------- QUIZZES ----------------

export function subscribeToQuizzes(
  onData: (quizzes: Quiz[]) => void,
  onError: (err: FirebaseServiceError) => void
): Unsubscribe {
  let active = true;
  let unsub: Unsubscribe | null = null;

  void ensureFirebaseAuthSession().then(() => {
    if (!active) return;
    const q = query(collection(db, 'quizzes'), orderBy('updatedAt', 'desc'), limit(100));
    unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          ...hydrateFromFirestore(d.data() as Quiz),
          id: d.id,
        }));
        onData(list);
      },
      (err) => {
        onError(normalizeFirebaseError(err));
      }
    );
  });

  return () => {
    active = false;
    if (unsub) unsub();
  };
}

export async function saveQuiz(quiz: Quiz): Promise<Quiz> {
  await ensureFirebaseAuthSession();
  const now = Date.now();
  const id = quiz.id || `quiz_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const payload: Quiz = {
    ...quiz,
    id,
    createdAt: quiz.createdAt || now,
    updatedAt: now,
  };
  await withTimeout(
    setDoc(doc(db, 'quizzes', id), cleanForFirestore(payload)),
    'lưu bộ câu hỏi'
  );
  return payload;
}

export async function deleteQuiz(quizId: string): Promise<void> {
  await ensureFirebaseAuthSession();
  await withTimeout(deleteDoc(doc(db, 'quizzes', quizId)), 'xóa bộ câu hỏi');
}

export async function duplicateQuiz(
  source: Quiz,
  creatorId: string,
  creatorName: string
): Promise<Quiz> {
  await ensureFirebaseAuthSession();
  const now = Date.now();
  const id = `quiz_${now.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const copy: Quiz = {
    ...source,
    id,
    title: `${source.title} (Bản sao)`,
    creatorId,
    creatorName,
    playCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  await withTimeout(
    setDoc(doc(db, 'quizzes', id), cleanForFirestore(copy)),
    'nhân bản bộ câu hỏi'
  );
  return copy;
}

export async function incrementQuizPlayCount(quizId: string): Promise<void> {
  try {
    await ensureFirebaseAuthSession();
    await updateDoc(doc(db, 'quizzes', quizId), {
      playCount: increment(1),
    });
  } catch {
    // Non-critical stat increment
  }
}

export async function seedStarterQuizzesToFirebase(
  creatorId: string,
  creatorName: string
): Promise<number> {
  await ensureFirebaseAuthSession();
  const starters = buildStarterQuizzes(creatorId, creatorName);
  let count = 0;
  for (const quiz of starters) {
    await withTimeout(
      setDoc(doc(db, 'quizzes', quiz.id), cleanForFirestore(quiz)),
      'nạp bộ đề mẫu'
    );
    count += 1;
  }
  return count;
}

// ---------------- LIVE SESSIONS ----------------

function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function createGameSession(params: {
  quiz: Quiz;
  hostId: string;
  hostName: string;
  mode: 'live' | 'homework';
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showExplanation: boolean;
}): Promise<GameSession> {
  await ensureFirebaseAuthSession();
  let code = generateSixDigitCode();
  for (let attempt = 0; attempt < 5; attempt++) {
    const existing = await withTimeout(getDoc(doc(db, 'sessions', code)), 'kiểm tra mã phòng');
    if (!existing.exists()) break;
    code = generateSixDigitCode();
  }

  const session: GameSession = {
    id: code,
    quizId: params.quiz.id,
    quizTitle: params.quiz.title,
    hostId: params.hostId,
    hostName: params.hostName,
    mode: params.mode,
    status: params.mode === 'homework' ? 'active' : 'waiting',
    shuffleQuestions: params.shuffleQuestions,
    shuffleOptions: params.shuffleOptions,
    showExplanation: params.showExplanation,
    createdAt: Date.now(),
    quizSnapshot: params.quiz,
  };

  await withTimeout(
    setDoc(doc(db, 'sessions', code), cleanForFirestore(session)),
    'tạo phòng thi'
  );
  return session;
}

export async function getGameSessionByCode(code: string): Promise<GameSession | null> {
  await ensureFirebaseAuthSession();
  const cleaned = code.replace(/\D/g, '').slice(0, 6);
  if (cleaned.length !== 6) return null;
  const snap = await withTimeout(getDoc(doc(db, 'sessions', cleaned)), 'tìm phòng thi');
  if (!snap.exists()) return null;
  return { ...hydrateFromFirestore(snap.data() as GameSession), id: snap.id };
}

export function subscribeToSession(
  code: string,
  onData: (session: GameSession | null) => void,
  onError: (err: FirebaseServiceError) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, 'sessions', code),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ ...hydrateFromFirestore(snap.data() as GameSession), id: snap.id });
    },
    (err) => onError(normalizeFirebaseError(err))
  );
}

export async function updateSessionStatus(
  code: string,
  status: GameSession['status']
): Promise<void> {
  await ensureFirebaseAuthSession();
  await withTimeout(updateDoc(doc(db, 'sessions', code), { status }), 'cập nhật trạng thái phòng');
}

export async function joinGameSession(params: {
  code: string;
  participantId: string;
  name: string;
  totalQuestions: number;
  initialStatus: 'waiting' | 'playing';
}): Promise<SessionParticipant> {
  await ensureFirebaseAuthSession();
  const participant: SessionParticipant = {
    id: params.participantId,
    name: params.name.trim(),
    score: 0,
    correctCount: 0,
    totalAnswered: 0,
    totalQuestions: params.totalQuestions,
    streak: 0,
    bestStreak: 0,
    status: params.initialStatus,
    answers: [],
    joinedAt: Date.now(),
  };
  await withTimeout(
    setDoc(
      doc(db, 'sessions', params.code, 'participants', params.participantId),
      cleanForFirestore(participant)
    ),
    'tham gia phòng thi'
  );
  return participant;
}

export async function updateParticipantProgress(
  code: string,
  participant: SessionParticipant
): Promise<void> {
  await ensureFirebaseAuthSession();
  await setDoc(
    doc(db, 'sessions', code, 'participants', participant.id),
    cleanForFirestore(participant)
  );
}

export function subscribeToParticipants(
  code: string,
  onData: (participants: SessionParticipant[]) => void,
  onError: (err: FirebaseServiceError) => void
): Unsubscribe {
  const q = collection(db, 'sessions', code, 'participants');
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((d) => ({ ...hydrateFromFirestore(d.data() as SessionParticipant), id: d.id }))
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
          return a.joinedAt - b.joinedAt;
        });
      onData(list);
    },
    (err) => onError(normalizeFirebaseError(err))
  );
}

export async function listRecentSessions(): Promise<GameSession[]> {
  await ensureFirebaseAuthSession();
  const q = query(collection(db, 'sessions'), orderBy('createdAt', 'desc'), limit(20));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ ...hydrateFromFirestore(d.data() as GameSession), id: d.id }));
}

// ---------------- ATTEMPTS & REPORTS ----------------

export async function saveAttempt(attempt: Omit<QuizAttempt, 'id'>): Promise<QuizAttempt> {
  await ensureFirebaseAuthSession();
  const id = `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const payload: QuizAttempt = { ...attempt, id };
  await withTimeout(
    setDoc(doc(db, 'attempts', id), cleanForFirestore(payload)),
    'lưu kết quả làm bài'
  );
  return payload;
}

export function subscribeToAttempts(
  onData: (attempts: QuizAttempt[]) => void,
  onError: (err: FirebaseServiceError) => void
): Unsubscribe {
  let active = true;
  let unsub: Unsubscribe | null = null;

  void ensureFirebaseAuthSession().then(() => {
    if (!active) return;
    const q = query(collection(db, 'attempts'), orderBy('completedAt', 'desc'), limit(100));
    unsub = onSnapshot(
      q,
      (snapshot) => {
        const list = snapshot.docs.map((d) => ({
          ...hydrateFromFirestore(d.data() as QuizAttempt),
          id: d.id,
        }));
        onData(list);
      },
      (err) => {
        onError(normalizeFirebaseError(err));
      }
    );
  });

  return () => {
    active = false;
    if (unsub) unsub();
  };
}
