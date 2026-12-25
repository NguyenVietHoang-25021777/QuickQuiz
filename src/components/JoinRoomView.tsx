import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Clock, Users, AlertCircle } from 'lucide-react';
import type { GameSession, SessionParticipant } from '../types/quiz';
import {
  getGameSessionByCode,
  joinGameSession,
  subscribeToParticipants,
  subscribeToSession,
} from '../services/quizService';

interface JoinRoomViewProps {
  initialCode?: string;
  playerId: string;
  defaultPlayerName: string;
  onStartSessionPlay: (session: GameSession, playerName: string) => void;
}

export function JoinRoomView({
  initialCode = '',
  playerId,
  defaultPlayerName,
  onStartSessionPlay,
}: JoinRoomViewProps) {
  const [code, setCode] = useState(initialCode.replace(/\D/g, '').slice(0, 6));
  const [name, setName] = useState(defaultPlayerName);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [waitingSession, setWaitingSession] = useState<GameSession | null>(null);
  const [lobbyParticipants, setLobbyParticipants] = useState<SessionParticipant[]>([]);

  useEffect(() => {
    if (initialCode) {
      setCode(initialCode.replace(/\D/g, '').slice(0, 6));
    }
  }, [initialCode]);

  // Listen to session start while in waiting room
  useEffect(() => {
    if (!waitingSession) return;
    const unsubSession = subscribeToSession(
      waitingSession.id,
      (updated) => {
        if (!updated) {
          setError('Phòng thi không còn tồn tại.');
          setWaitingSession(null);
          return;
        }
        setWaitingSession(updated);
        if (updated.status === 'active') {
          onStartSessionPlay(updated, name.trim() || defaultPlayerName);
        } else if (updated.status === 'ended') {
          setError('Giáo viên đã kết thúc phòng thi này.');
          setWaitingSession(null);
        }
      },
      (err) => {
        setError(err.message);
      }
    );

    const unsubParticipants = subscribeToParticipants(
      waitingSession.id,
      (list) => setLobbyParticipants(list),
      () => {
        // Ignore transient lobby error
      }
    );

    return () => {
      unsubSession();
      unsubParticipants();
    };
  }, [waitingSession?.id, name, defaultPlayerName, onStartSessionPlay]);

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    const cleanedCode = code.replace(/\D/g, '');
    if (cleanedCode.length !== 6) {
      setError('Mã phòng gồm đúng 6 chữ số.');
      return;
    }
    const cleanName = name.trim();
    if (!cleanName) {
      setError('Vui lòng nhập tên hiển thị của bạn.');
      return;
    }

    setJoining(true);
    setError(null);
    try {
      const session = await getGameSessionByCode(cleanedCode);
      if (!session) {
        setError(`Không tìm thấy phòng thi với mã ${cleanedCode}.`);
        return;
      }
      if (session.status === 'ended') {
        setError('Phòng thi này đã kết thúc.');
        return;
      }

      await joinGameSession({
        code: session.id,
        participantId: playerId,
        name: cleanName,
        totalQuestions: session.quizSnapshot.questions.length,
        initialStatus: session.status === 'active' ? 'playing' : 'waiting',
      });

      if (session.status === 'active') {
        onStartSessionPlay(session, cleanName);
      } else {
        setWaitingSession(session);
      }
    } catch (err) {
      const msg = (err as { message?: string })?.message || 'Không thể tham gia phòng thi.';
      setError(msg);
    } finally {
      setJoining(false);
    }
  };

  if (waitingSession) {
    return (
      <div className="max-w-2xl mx-auto py-12">
        <div className="bg-white rounded-xl border border-[#E4E7EE] p-8 text-center space-y-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#881367] tabular-nums">
              Phòng {waitingSession.id.slice(0, 3)} {waitingSession.id.slice(3)} · Chủ phòng:{' '}
              {waitingSession.hostName}
            </p>
            <h1 className="text-2xl font-bold text-[#141824] text-balance">
              {waitingSession.quizTitle}
            </h1>
            <p className="text-sm text-[#5A6275] inline-flex items-center justify-center gap-1.5">
              <Clock className="w-4 h-4" />
              Bạn đã vào phòng với tên <span className="font-semibold text-[#141824]">{name}</span>.
              Đang chờ giáo viên bấm bắt đầu...
            </p>
          </div>

          <div className="pt-5 border-t border-[#ECEFF4]">
            <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[#5A6275] mb-3 tabular-nums">
              <Users className="w-4 h-4" />
              Người chơi trong phòng chờ ({lobbyParticipants.length})
            </div>
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm text-[#141824]">
              {lobbyParticipants.map((p) => (
                <span key={p.id} className={p.id === playerId ? 'font-bold text-[#881367]' : ''}>
                  {p.name}
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => setWaitingSession(null)}
              className="px-4 py-2 text-xs font-semibold rounded-lg border border-[#D7DCE5] text-[#454D5E] hover:bg-[#F3F5F8] cursor-pointer"
            >
              Rời phòng chờ
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto py-10">
      <div className="bg-white rounded-xl border border-[#E4E7EE] p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#881367]">Tham gia phòng thi trực tiếp</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#141824] text-balance">
            Nhập mã phòng 6 chữ số
          </h1>
          <p className="text-sm text-[#5A6275]">
            Kết nối thời gian thực vào phòng thi hoặc bài tập do giáo viên chia sẻ.
          </p>
        </div>

        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label
              htmlFor="join-room-code"
              className="block text-xs font-semibold text-[#454D5E] mb-1.5"
            >
              Mã tham gia (6 chữ số)
            </label>
            <input
              id="join-room-code"
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Ví dụ: 482915"
              className="w-full px-4 py-3.5 font-mono text-2xl tracking-[0.25em] text-center font-bold rounded-lg border border-[#D7DCE5] focus:border-[#881367] focus:outline-none tabular-nums"
            />
          </div>

          <div>
            <label
              htmlFor="join-player-name"
              className="block text-xs font-semibold text-[#454D5E] mb-1.5"
            >
              Tên hiển thị trên bảng xếp hạng
            </label>
            <input
              id="join-player-name"
              type="text"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nhập họ tên hoặc biệt danh của bạn"
              className="w-full px-4 py-3 text-sm rounded-lg border border-[#D7DCE5] focus:border-[#881367] focus:outline-none"
            />
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-700" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={joining || code.length < 6}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-[#881367] text-white hover:bg-[#700F55] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {joining ? 'Đang kiểm tra mã phòng...' : 'Vào phòng thi'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
