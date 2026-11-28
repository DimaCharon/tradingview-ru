import React from 'react';

interface TVLogoProps {
  compact?: boolean;
  className?: string;
}

export const TVLogo: React.FC<TVLogoProps> = ({ compact = false, className = '' }) => {
  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width="32"
        height="22"
        viewBox="0 0 36 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
      >
        <path
          d="M14 22H7V11H0V4H14V22Z"
          fill="currentColor"
        />
        <path
          d="M28 22H20.5L28 4H35.5L28 22Z"
          fill="currentColor"
        />
        <circle cx="20.5" cy="7.5" r="3.5" fill="currentColor" />
      </svg>
      {!compact && (
        <span className="text-[19px] font-bold tracking-[-0.03em] leading-none">
          TradingView
        </span>
      )}
    </span>
  );
};
