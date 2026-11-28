export interface QuoteData {
  fullSymbol: string;
  symbol: string;
  description: string;
  logoid?: string;
  baseLogoid?: string;
  currencyLogoid?: string;
  close: number | null;
  change: number | null;
  changeAbs: number | null;
  volume: number | null;
  currency?: string;
  recommend?: number | null;
  high?: number | null;
  low?: number | null;
  open?: number | null;
  marketCap?: number | null;
  pe?: number | null;
  divYield?: number | null;
  sector?: string;
  type?: string;
  exchange?: string;
}

export interface SearchSymbolItem {
  fullSymbol: string;
  symbol: string;
  description: string;
  exchange: string;
  type: string;
  country?: string;
  currency?: string;
  logoid?: string;
  baseLogoid?: string;
  currencyLogoid?: string;
}

export type FlagColor = 'none' | 'red' | 'blue' | 'green' | 'orange' | 'purple';

export interface WatchlistEntry {
  fullSymbol: string;
  label?: string;
  flag?: FlagColor;
}

export interface WatchlistGroup {
  id: string;
  name: string;
  symbols: WatchlistEntry[];
}

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: 'crossing_up' | 'crossing_down' | 'greater' | 'less';
  targetPrice: number;
  message: string;
  active: boolean;
  triggered: boolean;
  triggeredAt?: string;
  createdAt: string;
}

export interface PaperPosition {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  qty: number;
  entryPrice: number;
  stopLoss?: number;
  takeProfit?: number;
  openedAt: string;
}

export interface PaperOrder {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  orderType: 'market' | 'limit' | 'stop';
  qty: number;
  price: number;
  stopLoss?: number;
  takeProfit?: number;
  status: 'filled' | 'working' | 'cancelled';
  pnl?: number;
  createdAt: string;
}

export interface CommunityIdea {
  id: string;
  title: string;
  summary: string;
  fullText: string;
  symbol: string;
  symbolShort: string;
  logoid?: string;
  baseLogoid?: string;
  currencyLogoid?: string;
  direction: 'long' | 'short' | 'neutral';
  category: 'crypto' | 'stocks-ru' | 'stocks-us' | 'forex' | 'futures' | 'indices';
  author: string;
  authorBadge?: 'PRO' | 'MOD' | 'WIZARD';
  editorsPick?: boolean;
  timeframe: string;
  publishedAt: string;
  likes: number;
  likedByMe?: boolean;
  comments: { id: string; author: string; text: string; time: string }[];
  videoDuration?: string;
}

export interface PineScriptItem {
  id: string;
  title: string;
  description: string;
  author: string;
  type: 'Индикатор' | 'Стратегия' | 'Библиотека';
  editorsPick?: boolean;
  likes: number;
  comments: number;
  studyId?: string;
  code: string;
}

export type ChartLayoutMode = '1' | '2v' | '2h' | '4';

export interface ChartPaneConfig {
  id: string;
  symbol: string;
  interval: string;
  style: string;
  studies: string[];
  compareSymbols: string[];
}

export interface UserProfile {
  loggedIn: boolean;
  username: string;
  email: string;
  plan: 'Basic' | 'Essential' | 'Plus' | 'Premium';
}
