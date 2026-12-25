import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Database,
  FileUp,
  FolderPlus,
  Plus,
  Search,
  UserCheck,
} from 'lucide-react';
import {
  getOrCreateLocalProfile,
  saveLocalProfile,
  type LocalProfile,
} from './lib/firebase';
import {
  QUIZ_SUBJECTS,
  createEmptyQuestion,
  type CoverKey,
  type GameSession,
  type Quiz,
  type QuizAttempt,
  type QuizQuestion,
  type QuizSubject,
} from './types/quiz';
import {
  createGameSession,
  deleteQuiz,
  duplicateQuiz,
  saveQuiz,
  seedStarterQuizzesToFirebase,
  subscribeToAttempts,
  subscribeToQuizzes,
  type FirebaseServiceError,
} from './services/quizService';
import { CoverImage } from './components/CoverImage';
import { FirestoreSetupNotice } from './components/FirestoreSetupNotice';
import { QuizCard } from './components/QuizCard';
import { QuizEditor } from './components/QuizEditor';
import { QuizPlayer } from './components/QuizPlayer';
import { LiveHostRoom } from './components/LiveHostRoom';
import { HostConfigModal } from './components/HostConfigModal';
import { JoinRoomView } from './components/JoinRoomView';
import { ReportsView } from './components/ReportsView';
import { FileImportModal } from './components/FileImportModal';

function coverKeyForSubject(subject: QuizSubject): CoverKey {
  if (subject === 'Toán học' || subject === 'Tin học') return 'math';
  if (subject === 'Lịch sử') return 'history';
  if (subject === 'Ngữ văn' || subject === 'Tiếng Anh') return 'literature';
  return 'science';
}

type MainTab = 'explore' | 'library' | 'join' | 'reports';
type WorkspaceView =
  | { kind: 'tabs' }
  | { kind: 'editor'; quiz: Quiz }
  | { kind: 'player'; quiz: Quiz; session?: GameSession | null; playerName: string }
  | { kind: 'host'; session: GameSession };

export default function App() {
  const [profile, setProfile] = useState<LocalProfile>(() => getOrCreateLocalProfile());
  const [editingName, setEditingName] = useState(profile.name);
  const [nameSaved, setNameSaved] = useState(false);

  const [activeTab, setActiveTab] = useState<MainTab>('explore');
  const [workspace, setWorkspace] = useState<WorkspaceView>({ kind: 'tabs' });

  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(true);
  const [loadingAttempts, setLoadingAttempts] = useState(true);
  const [firebaseError, setFirebaseError] = useState<FirebaseServiceError | null>(null);
  const [reconnectTick, setReconnectTick] = useState(0);

  const [selectedSubject, setSelectedSubject] = useState<'Tất cả' | QuizSubject>('Tất cả');
  const [searchQuery, setSearchQuery] = useState('');
  const [libraryScope, setLibraryScope] = useState<'all' | 'mine'>('all');

  const [heroJoinCode, setHeroJoinCode] = useState('');
  const [prefilledJoinCode, setPrefilledJoinCode] = useState('');

  const [hostModalQuiz, setHostModalQuiz] = useState<Quiz | null>(null);
  const [showCreateFromFileModal, setShowCreateFromFileModal] = useState(false);
  const [creatingSession, setCreatingSession] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Check URL ?join=XXXXXX on load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const joinParam = params.get('join');
    if (joinParam) {
      const cleaned = joinParam.replace(/\D/g, '').slice(0, 6);
      if (cleaned.length > 0) {
        setPrefilledJoinCode(cleaned);
        setActiveTab('join');
      }
    }
  }, []);

  // Subscribe to Firestore quizzes & attempts
  useEffect(() => {
    setLoadingQuizzes(true);
    setLoadingAttempts(true);
    setFirebaseError(null);

    const unsubQuizzes = subscribeToQuizzes(
      (list) => {
        setQuizzes(list);
        setLoadingQuizzes(false);
        setFirebaseError(null);
      },
      (err) => {
        setFirebaseError(err);
        setLoadingQuizzes(false);
      }
    );

    const unsubAttempts = subscribeToAttempts(
      (list) => {
        setAttempts(list);
        setLoadingAttempts(false);
      },
      (err) => {
        setFirebaseError((prev) => prev ?? err);
        setLoadingAttempts(false);
      }
    );

    return () => {
      unsubQuizzes();
      unsubAttempts();
    };
  }, [reconnectTick]);

  const showToast = (msg: string) => {
    setActionToast(msg);
    window.setTimeout(() => {
      setActionToast((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const handleCreateNewQuiz = () => {
    const now = Date.now();
    const blankQuiz: Quiz = {
      id: '',
      title: 'Bộ câu hỏi chưa đặt tên',
      description: '',
      subject: 'Khoa học chung',
      gradeLevel: 'THPT (Lớp 10-12)',
      coverKey: 'science',
      visibility: 'public',
      shuffleQuestions: false,
      shuffleOptions: true,
      showExplanation: true,
      creatorId: profile.id,
      creatorName: profile.name,
      questions: [createEmptyQuestion('single_choice')],
      playCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    setWorkspace({ kind: 'editor', quiz: blankQuiz });
  };

  const handleCreateQuizFromImportedFile = (payload: {
    questions: QuizQuestion[];
    suggestedTitle: string;
    suggestedSubject: QuizSubject;
  }) => {
    const now = Date.now();
    const importedQuiz: Quiz = {
      id: '',
      title: payload.suggestedTitle || 'Bộ câu hỏi nhập từ tệp',
      description: `Tạo tự động từ tệp tải lên (${payload.questions.length} câu hỏi).`,
      subject: payload.suggestedSubject,
      gradeLevel: 'THPT (Lớp 10-12)',
      coverKey: coverKeyForSubject(payload.suggestedSubject),
      visibility: 'public',
      shuffleQuestions: false,
      shuffleOptions: true,
      showExplanation: true,
      creatorId: profile.id,
      creatorName: profile.name,
      questions: payload.questions,
      playCount: 0,
      createdAt: now,
      updatedAt: now,
    };
    setShowCreateFromFileModal(false);
    setWorkspace({ kind: 'editor', quiz: importedQuiz });
  };

  const handleSaveQuiz = async (quizToSave: Quiz): Promise<Quiz> => {
    const saved = await saveQuiz({
      ...quizToSave,
      creatorId: quizToSave.creatorId || profile.id,
      creatorName: quizToSave.creatorName || profile.name,
    });
    setQuizzes((prev) => {
      const exists = prev.some((q) => q.id === saved.id);
      return exists ? prev.map((q) => (q.id === saved.id ? saved : q)) : [saved, ...prev];
    });
    if (firebaseError) {
      setFirebaseError(null);
      setReconnectTick((t) => t + 1);
    }
    return saved;
  };

  const handleSeedStarters = async () => {
    setSeeding(true);
    try {
      const count = await seedStarterQuizzesToFirebase(profile.id, profile.name);
      showToast(`Đã nạp ${count} bộ câu hỏi mẫu.`);
    } catch (err) {
      const msg = (err as { message?: string })?.message || 'Không thể nạp bộ đề mẫu.';
      showToast(msg);
    } finally {
      setSeeding(false);
    }
  };

  const handleDuplicateQuiz = async (quiz: Quiz) => {
    try {
      await duplicateQuiz(quiz, profile.id, profile.name);
      showToast(`Đã nhân bản "${quiz.title}".`);
    } catch {
      showToast('Không thể nhân bản bộ câu hỏi.');
    }
  };

  const handleDeleteQuiz = async (quiz: Quiz) => {
    try {
      await deleteQuiz(quiz.id);
      showToast(`Đã xóa "${quiz.title}".`);
    } catch {
      showToast('Không thể xóa bộ câu hỏi.');
    }
  };

  const handleConfirmHost = async (options: { mode: 'live' | 'homework' }) => {
    if (!hostModalQuiz) return;
    setCreatingSession(true);
    try {
      const session = await createGameSession({
        quiz: hostModalQuiz,
        hostId: profile.id,
        hostName: profile.name,
        mode: options.mode,
        shuffleQuestions: Boolean(hostModalQuiz.shuffleQuestions),
        shuffleOptions: hostModalQuiz.shuffleOptions ?? true,
        showExplanation: hostModalQuiz.showExplanation ?? true,
      });
      setHostModalQuiz(null);
      setWorkspace({ kind: 'host', session });
    } catch (err) {
      const msg = (err as { message?: string })?.message || 'Không thể tạo phòng thi mới.';
      showToast(msg);
    } finally {
      setCreatingSession(false);
    }
  };

  const handleHeroJoinSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = heroJoinCode.replace(/\D/g, '').slice(0, 6);
    setPrefilledJoinCode(cleaned);
    setActiveTab('join');
  };

  const handleUpdateProfileName = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = editingName.trim();
    if (!trimmed) return;
    const updated: LocalProfile = { ...profile, name: trimmed };
    setProfile(updated);
    saveLocalProfile(updated);
    setNameSaved(true);
    setTimeout(() => setNameSaved(false), 2000);
  };

  const publicQuizzes = useMemo(
    () => quizzes.filter((item) => item.visibility === 'public'),
    [quizzes]
  );

  const exploreQuizzes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return publicQuizzes.filter((item) => {
      if (selectedSubject !== 'Tất cả' && item.subject !== selectedSubject) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.creatorName.toLowerCase().includes(q)
      );
    });
  }, [publicQuizzes, selectedSubject, searchQuery]);

  const accessibleLibraryQuizzes = useMemo(
    () =>
      quizzes.filter(
        (item) => item.visibility === 'public' || item.creatorId === profile.id
      ),
    [quizzes, profile.id]
  );

  const libraryQuizzes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accessibleLibraryQuizzes.filter((item) => {
      if (libraryScope === 'mine' && item.creatorId !== profile.id) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subject.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [accessibleLibraryQuizzes, libraryScope, profile.id, searchQuery]);

  // ---------------- FULL-SCREEN WORKSPACE ROUTES ----------------

  if (workspace.kind === 'editor') {
    return (
      <QuizEditor
        initialQuiz={workspace.quiz}
        onSave={handleSaveQuiz}
        onPlayPreview={(q) =>
          setWorkspace({ kind: 'player', quiz: q, session: null, playerName: profile.name })
        }
        onBack={() => setWorkspace({ kind: 'tabs' })}
      />
    );
  }

  if (workspace.kind === 'player') {
    const priorAttemptsForQuiz = attempts.filter((a) => a.quizId === workspace.quiz.id);
    return (
      <QuizPlayer
        quiz={workspace.quiz}
        playerId={profile.id}
        playerName={workspace.playerName}
        session={workspace.session}
        previousAttempts={priorAttemptsForQuiz}
        onExit={() => setWorkspace({ kind: 'tabs' })}
      />
    );
  }

  if (workspace.kind === 'host') {
    return (
      <LiveHostRoom
        initialSession={workspace.session}
        onExit={() => setWorkspace({ kind: 'tabs' })}
      />
    );
  }

  // ---------------- MAIN APPLICATION SHELL ----------------

  const featuredQuiz = exploreQuizzes[0] ?? publicQuizzes[0] ?? null;

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#141824] flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white border-b border-[#E4E7EE]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('explore')}
            className="font-display text-xl font-bold tracking-tight text-[#141824] whitespace-nowrap shrink-0 cursor-pointer"
          >
            QuickQuiz
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav
            aria-label="Điều hướng chính"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {(
              [
                { id: 'explore', label: 'Khám phá' },
                { id: 'library', label: 'Thư viện' },
                { id: 'join', label: 'Tham gia' },
                { id: 'reports', label: 'Báo cáo' },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#881367] text-[#141824] font-semibold'
                      : 'border-transparent text-[#5A6275] hover:text-[#141824]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleCreateNewQuiz}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Tạo câu hỏi
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Điều hướng di động"
          className="md:hidden border-t border-[#ECEFF4] px-4 flex items-center justify-between gap-2 overflow-x-auto"
        >
          {(
            [
              { id: 'explore', label: 'Khám phá' },
              { id: 'library', label: 'Thư viện' },
              { id: 'join', label: 'Tham gia' },
              { id: 'reports', label: 'Báo cáo' },
            ] as const
          ).map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-2.5 px-2 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#881367] text-[#141824] font-semibold'
                    : 'border-transparent text-[#5A6275]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-8 sm:py-10">
        {actionToast && (
          <div className="mb-6 px-4 py-3 rounded-lg bg-[#141824] text-white text-xs font-medium flex items-center justify-between">
            <span>{actionToast}</span>
            <button
              type="button"
              onClick={() => setActionToast(null)}
              className="text-slate-300 hover:text-white ml-4 cursor-pointer"
            >
              Đóng
            </button>
          </div>
        )}

        {firebaseError && (
          <FirestoreSetupNotice
            error={firebaseError}
            onRetry={() => setReconnectTick((t) => t + 1)}
          />
        )}

        {/* ---------------- EXPLORE VIEW ---------------- */}
        {activeTab === 'explore' && (
          <div className="space-y-12">
            {/* 2-Column Balanced Editorial Hero */}
            <section className="grid grid-cols-1 lg:grid-cols-[1.2fr_1fr] gap-8 items-stretch">
              <div className="bg-white rounded-xl border border-[#E4E7EE] p-7 sm:p-10 flex flex-col justify-between gap-8">
                <div className="space-y-4">
                  <p className="text-xs font-medium text-[#881367]">
                    Nền tảng trắc nghiệm tương tác · Đồng bộ trực tuyến theo thời gian thực
                  </p>
                  <h1 className="text-3xl sm:text-4xl font-bold text-[#141824] leading-[1.15] tracking-tight text-balance max-w-xl">
                    Soạn bộ câu hỏi linh hoạt, tổ chức lớp học sôi nổi trong vài phút
                  </h1>
                  <p className="text-sm sm:text-base text-[#5A6275] leading-relaxed max-w-xl">
                    Tạo nhanh câu hỏi trắc nghiệm một đáp án, chọn nhiều đáp án, đúng/sai, điền chỗ
                    trống và khảo sát. Mở phòng trực tiếp bằng mã 6 chữ số và theo dõi bảng xếp hạng
                    theo thời gian thực.
                  </p>
                  <div className="pt-1 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setShowCreateFromFileModal(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] text-[#141824] hover:bg-[#ECEFF4] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <FileUp className="w-4 h-4 text-[#881367]" />
                      Tách câu hỏi từ tệp (.docx, .pdf, .xlsx)
                    </button>
                  </div>
                </div>

                {/* Inline Quick Join Bar */}
                <div className="space-y-2.5 pt-4 border-t border-[#ECEFF4]">
                  <label
                    htmlFor="hero-join-input"
                    className="block text-xs font-semibold text-[#454D5E]"
                  >
                    Có mã phòng từ giáo viên? Nhập nhanh tại đây
                  </label>
                  <form
                    onSubmit={handleHeroJoinSubmit}
                    className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                  >
                    <input
                      id="hero-join-input"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={heroJoinCode}
                      onChange={(e) =>
                        setHeroJoinCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                      }
                      placeholder="Nhập mã 6 chữ số (vd: 482915)"
                      className="flex-1 px-4 py-2.5 font-mono text-sm tracking-widest rounded-lg border border-[#D7DCE5] bg-[#F7F8FA] focus:bg-white focus:border-[#881367] focus:outline-none tabular-nums"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#141824] text-white hover:bg-[#23293A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Tham gia phòng
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </div>

              {/* Right Focal Media Card */}
              <div className="bg-white rounded-xl border border-[#E4E7EE] overflow-hidden flex flex-col">
                <div className="relative flex-1 min-h-[220px] overflow-hidden bg-[#141824]">
                  <CoverImage
                    coverKey={featuredQuiz?.coverKey ?? 'science'}
                    customCoverUrl={featuredQuiz?.customCoverUrl}
                    alt={featuredQuiz?.title ?? 'Minh họa kho câu hỏi QuickQuiz'}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex flex-col justify-end p-6 text-white">
                    <div className="text-xs text-slate-200 mb-1 tabular-nums">
                      {featuredQuiz
                        ? `Nổi bật · ${featuredQuiz.subject} · ${featuredQuiz.questions.length} câu hỏi`
                        : 'Sẵn sàng sử dụng · 5 dạng câu hỏi tương tác'}
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold leading-snug text-balance">
                      {featuredQuiz
                        ? featuredQuiz.title
                        : 'Khởi tạo kho câu hỏi đầu tiên của bạn'}
                    </h2>
                    <div className="mt-4 flex items-center gap-2.5">
                      {featuredQuiz ? (
                        <button
                          type="button"
                          onClick={() =>
                            setWorkspace({
                              kind: 'player',
                              quiz: featuredQuiz,
                              session: null,
                              playerName: profile.name,
                            })
                          }
                          className="px-4 py-2 text-xs font-semibold rounded-lg bg-white text-[#141824] hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Chơi ngay
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={seeding}
                          onClick={handleSeedStarters}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-white text-[#141824] hover:bg-slate-100 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Database className="w-3.5 h-3.5" />
                          {seeding ? 'Đang nạp mẫu...' : 'Nạp 4 bộ đề mẫu'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Filter & Search Toolbar */}
            <section className="space-y-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#141824]">
                    Kho bộ câu hỏi công khai
                  </h2>
                  <p className="text-xs text-[#5A6275] mt-0.5 tabular-nums">
                    {exploreQuizzes.length} bộ câu hỏi công khai sẵn sàng để chơi ngay
                  </p>
                </div>

                <div className="relative w-full md:w-72">
                  <Search className="w-4 h-4 text-[#727B8E] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Tìm bộ câu hỏi, môn học..."
                    className="w-full pl-9 pr-3.5 py-2 text-sm rounded-lg border border-[#D7DCE5] bg-white focus:border-[#881367] focus:outline-none"
                  />
                </div>
              </div>

              {/* Interactive Subject Filter Bar */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {(['Tất cả', ...QUIZ_SUBJECTS] as const).map((sub) => {
                  const active = selectedSubject === sub;
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => setSelectedSubject(sub)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#141824] text-white'
                          : 'bg-white border border-[#E4E7EE] text-[#454D5E] hover:bg-[#F3F5F8]'
                      }`}
                    >
                      {sub}
                    </button>
                  );
                })}
              </div>

              {/* Quiz Grid */}
              {loadingQuizzes ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="bg-white rounded-xl border border-[#E4E7EE] overflow-hidden"
                    >
                      <div className="aspect-[4/3] bg-[#ECEFF4]" />
                      <div className="p-5 space-y-3">
                        <div className="h-3 w-1/2 bg-[#ECEFF4] rounded" />
                        <div className="h-5 w-4/5 bg-[#ECEFF4] rounded" />
                        <div className="h-4 w-full bg-[#F3F5F8] rounded" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : exploreQuizzes.length === 0 ? (
                <div className="bg-white rounded-xl border border-[#E4E7EE] p-12 text-center space-y-4">
                  <FolderPlus className="w-9 h-9 text-[#98A0B2] mx-auto" />
                  <div className="space-y-1">
                    <h3 className="text-lg font-semibold text-[#141824]">
                      {publicQuizzes.length === 0
                        ? 'Hiện chưa có bộ câu hỏi công khai nào'
                        : 'Không tìm thấy bộ câu hỏi phù hợp'}
                    </h3>
                    <p className="text-sm text-[#5A6275] max-w-md mx-auto">
                      {publicQuizzes.length === 0
                        ? 'Bạn có thể nạp sẵn 4 bộ đề mẫu (Toán, Vật lý, Lịch sử, Ngữ văn) hoặc tạo bộ câu hỏi công khai mới ngay bây giờ.'
                        : 'Thử đổi từ khóa tìm kiếm hoặc chọn lại danh mục Tất cả.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={handleCreateNewQuiz}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Tạo bộ câu hỏi mới
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowCreateFromFileModal(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
                    >
                      <FileUp className="w-4 h-4 text-[#881367]" />
                      Tách từ tệp Word / PDF / Excel
                    </button>
                    {publicQuizzes.length === 0 && (
                      <button
                        type="button"
                        disabled={seeding}
                        onClick={handleSeedStarters}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        <Database className="w-4 h-4" />
                        {seeding ? 'Đang nạp mẫu...' : 'Nạp 4 bộ đề mẫu'}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {exploreQuizzes.map((quiz) => (
                    <QuizCard
                      key={quiz.id}
                      quiz={quiz}
                      onPlay={(q) =>
                        setWorkspace({
                          kind: 'player',
                          quiz: q,
                          session: null,
                          playerName: profile.name,
                        })
                      }
                      onEdit={(q) => setWorkspace({ kind: 'editor', quiz: q })}
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* ---------------- LIBRARY VIEW ---------------- */}
        {activeTab === 'library' && (
          <div className="space-y-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-[#141824]">
                  Thư viện bộ câu hỏi
                </h1>
                <p className="text-sm text-[#5A6275] mt-1">
                  Quản lý, chỉnh sửa, nhân bản bộ đề và mở phòng thi cho các bộ câu hỏi ở chế độ riêng tư.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowCreateFromFileModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] cursor-pointer whitespace-nowrap"
                >
                  <FileUp className="w-3.5 h-3.5 text-[#881367]" />
                  Tách từ tệp
                </button>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeedStarters}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] bg-white text-[#141824] hover:bg-[#F3F5F8] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Database className="w-3.5 h-3.5" />
                  {seeding ? 'Đang nạp...' : 'Nạp bộ đề mẫu'}
                </button>
                <button
                  type="button"
                  onClick={handleCreateNewQuiz}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tạo bộ mới
                </button>
              </div>
            </div>

            {/* Creator Name & Filter Strip */}
            <div className="bg-white rounded-xl border border-[#E4E7EE] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-center gap-1 p-1 bg-[#F3F5F8] rounded-lg w-fit">
                <button
                  type="button"
                  onClick={() => setLibraryScope('all')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    libraryScope === 'all'
                      ? 'bg-white text-[#141824] shadow-sm'
                      : 'text-[#5A6275] hover:text-[#141824]'
                  }`}
                >
                  Tất cả bộ đề ({accessibleLibraryQuizzes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setLibraryScope('mine')}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    libraryScope === 'mine'
                      ? 'bg-white text-[#141824] shadow-sm'
                      : 'text-[#5A6275] hover:text-[#141824]'
                  }`}
                >
                  Do tôi tạo ({quizzes.filter((q) => q.creatorId === profile.id).length})
                </button>
              </div>

              <form
                onSubmit={handleUpdateProfileName}
                className="flex items-center gap-2 text-xs"
              >
                <label htmlFor="creator-name-input" className="text-[#5A6275] whitespace-nowrap">
                  Tên tác giả:
                </label>
                <input
                  id="creator-name-input"
                  type="text"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[#D7DCE5] text-[#141824] focus:border-[#881367] focus:outline-none w-44"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#141824] text-white font-semibold hover:bg-[#23293A] cursor-pointer whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {nameSaved ? 'Đã lưu' : 'Cập nhật'}
                </button>
              </form>
            </div>

            {libraryQuizzes.length === 0 ? (
              <div className="bg-white rounded-xl border border-[#E4E7EE] p-12 text-center space-y-3">
                <p className="text-sm text-[#5A6275]">
                  Chưa có bộ câu hỏi nào trong danh sách này.
                </p>
                <button
                  type="button"
                  onClick={handleCreateNewQuiz}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tạo bộ câu hỏi đầu tiên
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {libraryQuizzes.map((quiz) => (
                  <QuizCard
                    key={quiz.id}
                    quiz={quiz}
                    showManageActions
                    onPlay={(q) =>
                      setWorkspace({
                        kind: 'player',
                        quiz: q,
                        session: null,
                        playerName: profile.name,
                      })
                    }
                    onHost={
                      quiz.visibility === 'private' ? (q) => setHostModalQuiz(q) : undefined
                    }
                    onEdit={(q) => setWorkspace({ kind: 'editor', quiz: q })}
                    onDuplicate={handleDuplicateQuiz}
                    onDelete={handleDeleteQuiz}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ---------------- JOIN VIEW ---------------- */}
        {activeTab === 'join' && (
          <JoinRoomView
            initialCode={prefilledJoinCode}
            playerId={profile.id}
            defaultPlayerName={profile.name}
            onStartSessionPlay={(session, playerName) =>
              setWorkspace({
                kind: 'player',
                quiz: session.quizSnapshot,
                session,
                playerName,
              })
            }
          />
        )}

        {/* ---------------- REPORTS VIEW ---------------- */}
        {activeTab === 'reports' && (
          <ReportsView attempts={attempts} loading={loadingAttempts} />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#E4E7EE] bg-white mt-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#5A6275]">
          <span>QuickQuiz · Nền tảng tạo bộ câu hỏi trắc nghiệm tương tác</span>
          <span>Tạo đề nhanh · Chơi trực tiếp · Báo cáo tức thì</span>
        </div>
      </footer>

      {/* Host Config Modal */}
      {hostModalQuiz && (
        <HostConfigModal
          quiz={hostModalQuiz}
          creating={creatingSession}
          onConfirm={handleConfirmHost}
          onClose={() => setHostModalQuiz(null)}
        />
      )}

      {/* Smart File Question Splitter Modal */}
      {showCreateFromFileModal && (
        <FileImportModal
          mode="create"
          onConfirmImport={handleCreateQuizFromImportedFile}
          onClose={() => setShowCreateFromFileModal(false)}
        />
      )}
    </div>
  );
}
