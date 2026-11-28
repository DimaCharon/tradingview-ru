export function formatPrice(val: number | null | undefined, currency?: string): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const abs = Math.abs(val);
  let digits = 2;
  if (abs >= 10000) digits = 1;
  else if (abs >= 1000) digits = 2;
  else if (abs < 2) digits = 4;
  else if (abs < 20) digits = 3;
  if (currency === 'RUB' && abs >= 1000) digits = 1;
  return new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(val);
}

export function formatPercent(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const sign = val > 0 ? '+' : val < 0 ? '−' : '';
  return `${sign}${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(val))}%`;
}

export function formatSigned(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const sign = val > 0 ? '+' : val < 0 ? '−' : '';
  const abs = Math.abs(val);
  const digits = abs < 2 ? 4 : abs < 50 ? 2 : 2;
  return `${sign}${new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(abs)}`;
}

export function formatCompact(val: number | null | undefined): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const abs = Math.abs(val);
  if (abs >= 1e12) return `${(val / 1e12).toFixed(2).replace('.', ',')} T`;
  if (abs >= 1e9) return `${(val / 1e9).toFixed(2).replace('.', ',')} B`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(2).replace('.', ',')} M`;
  if (abs >= 1e3) return `${(val / 1e3).toFixed(1).replace('.', ',')} K`;
  return new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 }).format(val);
}

export function getTechRating(recommend: number | null | undefined): {
  label: string;
  colorClass: string;
  bgClass: string;
} {
  if (recommend === null || recommend === undefined) {
    return { label: 'Нейтрально', colorClass: 'text-tv-lightMuted dark:text-tv-darkMuted', bgClass: 'bg-gray-500/10' };
  }
  if (recommend >= 0.5) {
    return { label: 'Активно покупать', colorClass: 'text-[#089981]', bgClass: 'bg-[#089981]/15' };
  }
  if (recommend >= 0.1) {
    return { label: 'Покупать', colorClass: 'text-[#089981]', bgClass: 'bg-[#089981]/10' };
  }
  if (recommend <= -0.5) {
    return { label: 'Активно продавать', colorClass: 'text-[#f23645]', bgClass: 'bg-[#f23645]/15' };
  }
  if (recommend <= -0.1) {
    return { label: 'Продавать', colorClass: 'text-[#f23645]', bgClass: 'bg-[#f23645]/10' };
  }
  return { label: 'Нейтрально', colorClass: 'text-tv-lightMuted dark:text-tv-darkMuted', bgClass: 'bg-gray-500/10' };
}

export function getShortTicker(fullSymbol: string): string {
  return fullSymbol.includes(':') ? fullSymbol.split(':')[1] : fullSymbol;
}

export function getExchange(fullSymbol: string): string {
  return fullSymbol.includes(':') ? fullSymbol.split(':')[0] : '';
}

// Maps exchange-restricted index/futures tickers to 100% embeddable official TradingView widget symbols
const EMBED_SYMBOL_MAP: Record<string, string> = {
  'SP:SPX': 'FOREXCOM:SPXUSD',
  'NASDAQ:NDX': 'FOREXCOM:NSXUSD',
  'FTSE:UKX': 'FOREXCOM:UKXGBP',
  'TVC:NI225': 'FOREXCOM:JP225',
  'NYMEX:CL1!': 'TVC:USOIL',
  'TVC:GOLD': 'OANDA:XAUUSD',
  'TVC:SILVER': 'OANDA:XAGUSD',
};

export function getWidgetChartSymbol(fullSymbol: string): string {
  return EMBED_SYMBOL_MAP[fullSymbol] || fullSymbol;
}

