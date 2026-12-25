import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { FirebaseServiceError } from '../services/quizService';

interface FirestoreSetupNoticeProps {
  error: FirebaseServiceError;
  onRetry: () => void;
  retryLabel?: string;
}

export function FirestoreSetupNotice({
  error,
  onRetry,
  retryLabel = 'Thử lại ngay',
}: FirestoreSetupNoticeProps) {
  return (
    <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-[#141824]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-amber-950">
              Chưa thể đồng bộ dữ liệu
            </h3>
            <p className="text-sm text-amber-900/90 leading-relaxed max-w-2xl">
              {error.message}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#141824] text-white hover:bg-[#23293A] transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {retryLabel}
        </button>
      </div>
    </div>
  );
}
