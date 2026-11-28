import React, { useState } from 'react';
import { getShortTicker } from '../utils/format';

interface SymbolLogoProps {
  fullSymbol: string;
  logoid?: string;
  baseLogoid?: string;
  currencyLogoid?: string;
  size?: number;
  className?: string;
}

const COLORS = ['#2962ff', '#089981', '#f23645', '#ff9800', '#7b1fa2', '#0097a7', '#388e3c', '#5c6bc0'];

function hashColor(str: string): string {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
}

export const SymbolLogo: React.FC<SymbolLogoProps> = ({
  fullSymbol,
  logoid,
  baseLogoid,
  currencyLogoid,
  size = 28,
  className = '',
}) => {
  const [failedPrimary, setFailedPrimary] = useState(false);
  const [failedSecondary, setFailedSecondary] = useState(false);

  const ticker = getShortTicker(fullSymbol);

  // Dual overlapping badges for Forex / Crypto pairs just like ru.tradingview.com
  if (!logoid && baseLogoid && currencyLogoid && !failedPrimary && !failedSecondary) {
    const subSize = Math.round(size * 0.72);
    return (
      <span
        className={`relative inline-block shrink-0 ${className}`}
        style={{ width: size, height: size }}
      >
        <img
          src={`https://s3-symbol-logo.tradingview.com/${currencyLogoid}.svg`}
          alt=""
          onError={() => setFailedSecondary(true)}
          className="rounded-full object-cover absolute right-0 top-0 ring-1 ring-white dark:ring-[#131722]"
          style={{ width: subSize, height: subSize }}
          loading="lazy"
        />
        <img
          src={`https://s3-symbol-logo.tradingview.com/${baseLogoid}.svg`}
          alt={ticker}
          onError={() => setFailedPrimary(true)}
          className="rounded-full object-cover absolute left-0 bottom-0 ring-1 ring-white dark:ring-[#131722]"
          style={{ width: subSize, height: subSize }}
          loading="lazy"
        />
      </span>
    );
  }

  const singleLogo = logoid || baseLogoid;
  if (singleLogo && !failedPrimary) {
    return (
      <img
        src={`https://s3-symbol-logo.tradingview.com/${singleLogo}.svg`}
        alt={ticker}
        onError={() => setFailedPrimary(true)}
        className={`rounded-full object-cover shrink-0 bg-[#f0f3fa] dark:bg-[#2a2e39] ${className}`}
        style={{ width: size, height: size }}
        loading="lazy"
      />
    );
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-full text-white font-bold shrink-0 select-none ${className}`}
      style={{
        width: size,
        height: size,
        backgroundColor: hashColor(ticker),
        fontSize: Math.max(9, Math.round(size * 0.36)),
      }}
    >
      {ticker.slice(0, 2).toUpperCase()}
    </span>
  );
};
