import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { COVER_ASSETS, type CoverKey } from '../types/quiz';

interface CoverImageProps {
  coverKey: CoverKey;
  customCoverUrl?: string;
  alt: string;
  className?: string;
}

export function CoverImage({
  coverKey,
  customCoverUrl,
  alt,
  className = 'w-full h-full object-cover',
}: CoverImageProps) {
  const [failed, setFailed] = useState(false);
  const asset = COVER_ASSETS[coverKey] ?? COVER_ASSETS.science;
  const src = customCoverUrl && customCoverUrl.trim() ? customCoverUrl : asset.src;

  if (failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br ${asset.fallbackBg} flex flex-col items-center justify-center text-white/85 p-4 text-center`}
      >
        <BookOpen className="w-7 h-7 mb-2 opacity-80" />
        <span className="text-xs font-medium tracking-tight">{asset.label}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
