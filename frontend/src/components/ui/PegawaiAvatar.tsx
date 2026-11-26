import { useState } from 'react';
import { getInitials, sanitizeCustomAvatar } from '@/utils/formatter';

interface PegawaiAvatarProps {
  nama?: string;
  src?: string;
  className?: string;
  textClassName?: string;
}

export const PegawaiAvatar = ({
  nama,
  src,
  className = 'w-10 h-10',
  textClassName = 'text-xs',
}: PegawaiAvatarProps) => {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const customSrc = sanitizeCustomAvatar(src);
  const showImage = Boolean(customSrc && failedSrc !== customSrc);

  if (showImage && customSrc) {
    return (
      <img
        src={customSrc}
        alt={nama || 'Foto Profil'}
        onError={() => setFailedSrc(customSrc)}
        className={`rounded-full object-cover shrink-0 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={nama || 'Inisial Pegawai'}
      className={`rounded-full shrink-0 flex items-center justify-center bg-[#ECF2FF] text-[#4A75F2] border border-[#5D87FF]/25 font-bold select-none ${className} ${textClassName}`}
    >
      {getInitials(nama)}
    </div>
  );
};

