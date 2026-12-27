import React from 'react';

interface Props {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  className?: string;
}

export const BrandCrest: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg
    viewBox="0 0 128 128"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="rvLogoBg" cx="50%" cy="35%" r="70%">
        <stop offset="0%" stopColor="#17382B" />
        <stop offset="100%" stopColor="#0C100F" />
      </radialGradient>
      <linearGradient id="rvLogoGold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F5DC8E" />
        <stop offset="52%" stopColor="#C9A25B" />
        <stop offset="100%" stopColor="#9A7638" />
      </linearGradient>
    </defs>
    <rect width="128" height="128" rx="26" fill="url(#rvLogoBg)" />
    <circle cx="64" cy="64" r="50" fill="none" stroke="url(#rvLogoGold)" strokeWidth="2.5" strokeOpacity="0.9" />
    <circle cx="64" cy="64" r="44" fill="none" stroke="url(#rvLogoGold)" strokeWidth="1" strokeOpacity="0.45" />
    <polygon points="64,21 69,30 64,39 59,30" fill="url(#rvLogoGold)" />
    <path
      d="M29 48h19.5c8 0 13.5 4.8 13.5 12.2 0 5.6-3.2 9.9-8.3 11.4L63 90h-9.4l-8.1-17h-7.3v17H29V48zm9.2 17.8h9.6c3.2 0 5.2-2.1 5.2-5.4 0-3.2-2-5.1-5.2-5.1h-9.6v10.5z"
      fill="url(#rvLogoGold)"
    />
    <path
      d="M62 48h9.8l10.2 31.2L92.2 48H102L86.4 90h-8.9L62 48z"
      fill="url(#rvLogoGold)"
    />
    <rect x="49" y="96" width="30" height="2" rx="1" fill="url(#rvLogoGold)" fillOpacity="0.65" />
  </svg>
);

export const BrandLogo: React.FC<Props> = ({
  size = 'md',
  showText = true,
  className = '',
}) => {
  const iconClass =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-8 h-8';
  const textClass =
    size === 'sm' ? 'text-xl' : size === 'lg' ? 'text-3xl' : 'text-2xl';

  return (
    <span className={`inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${className}`}>
      <BrandCrest className={`${iconClass} rounded-lg shrink-0 shadow-md`} />
      {showText && (
        <span className={`font-display ${textClass} font-bold tracking-tight text-[#C9A25B]`}>
          Rvision Casino
        </span>
      )}
    </span>
  );
};
