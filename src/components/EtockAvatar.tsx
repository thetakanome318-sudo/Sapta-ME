import React, { useState } from 'react';
import jojoCatImg from '../assets/images/jojo_black_cat_1796800920002.jpg';

interface EtockAvatarProps {
  sizeClass?: string;
  className?: string;
}

export const EtockCatFallbackSvg: React.FC<{ className?: string }> = ({
  className = 'w-full h-full',
}) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="64" height="64" rx="32" fill="#0B1324" />
    {/* Ears */}
    <path d="M15 26L18 11L29 20Z" fill="#18181B" stroke="#38BDF8" strokeWidth="2" strokeLinejoin="round" />
    <path d="M49 26L46 11L35 20Z" fill="#18181B" stroke="#38BDF8" strokeWidth="2" strokeLinejoin="round" />
    {/* Head */}
    <ellipse cx="32" cy="36" rx="19" ry="17" fill="#18181B" stroke="#38BDF8" strokeWidth="2" />
    {/* Golden Eyes */}
    <ellipse cx="24.5" cy="34" rx="3.4" ry="4" fill="#F59E0B" />
    <ellipse cx="39.5" cy="34" rx="3.4" ry="4" fill="#F59E0B" />
    <circle cx="24.5" cy="34" r="1.5" fill="#0F172A" />
    <circle cx="39.5" cy="34" r="1.5" fill="#0F172A" />
    <circle cx="25.6" cy="32.5" r="0.8" fill="#FFFFFF" />
    <circle cx="40.6" cy="32.5" r="0.8" fill="#FFFFFF" />
    {/* Nose & Smile */}
    <path d="M30 40.5L32 42.5L34 40.5Z" fill="#FB7185" />
    <path d="M27.5 44C29 45.8 31 45.5 32 43.5C33 45.5 35 45.8 36.5 44" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
    {/* Whiskers */}
    <path d="M11 36H19M12 40H19M45 36H53M45 40H52" stroke="#64748B" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export const EtockAvatar: React.FC<EtockAvatarProps> = ({
  sizeClass = 'w-10 h-10',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`${sizeClass} rounded-full overflow-hidden shrink-0 bg-slate-950 ring-2 ring-cyan-400/50 shadow-sm flex items-center justify-center ${className}`}
    >
      {imgFailed ? (
        <EtockCatFallbackSvg className="w-full h-full" />
      ) : (
        <img
          src={jojoCatImg}
          alt="ETOCK Kucing Hitam"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      )}
    </div>
  );
};

export const EtockSidebarIcon: React.FC<{
  className?: string;
  style?: React.CSSProperties;
}> = ({ className = 'w-4 h-4 shrink-0', style }) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <span
      className={`${className} inline-flex items-center justify-center rounded-full overflow-hidden bg-slate-950 ring-1 ring-cyan-400/50`}
      style={style}
    >
      {imgFailed ? (
        <EtockCatFallbackSvg className="w-full h-full" />
      ) : (
        <img
          src={jojoCatImg}
          alt="ETOCK"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      )}
    </span>
  );
};
