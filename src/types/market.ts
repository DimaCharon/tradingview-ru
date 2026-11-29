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

export type SubscriptionPlan = 'Basic' | 'Essential' | 'Plus' | 'Premium';
export type AccountRole = 'admin' | 'user';

export type AiApiScope =
  | 'pine:validate'
  | 'pine:backtest'
  | 'scripts:read'
  | 'scripts:write'
  | 'market:read';

export interface UserAccount {
  id: string;
  username: string;
  email: string;
  passwordHash: string;
  role: AccountRole;
  plan: SubscriptionPlan;
  bio?: string;
  avatarColor?: string;
  createdAt: string;
  lastLoginAt: string;
}

export interface UserProfile {
  id: string;
  loggedIn: boolean;
  username: string;
  email: string;
  role: AccountRole;
  plan: SubscriptionPlan;
  bio?: string;
  avatarColor?: string;
  createdAt?: string;
}

export interface PendingSubscriptionGrant {
  id: string;
  email: string;
  plan: SubscriptionPlan;
  grantedBy: string;
  grantedAt: string;
  note?: string;
}

export interface AiApiKey {
  id: string;
  name: string;
  key: string;
  prefix: string;
  scopes: AiApiScope[];
  active: boolean;
  createdBy: string;
  createdAt: string;
  lastUsedAt?: string;
  requestCount: number;
  rateLimitPerMin: number;
  expiresAt?: string;
}

export interface AiVerificationLog {
  id: string;
  timestamp: string;
  keyId: string;
  keyName: string;
  endpoint: string;
  symbol: string;
  interval: string;
  scriptTitle: string;
  ok: boolean;
  compatibleWithTV: boolean;
  errorsCount: number;
  warningsCount: number;
  netProfitPct?: number;
  winRatePct?: number;
  totalTrades?: number;
  execTimeMs: number;
  source: 'api-server' | 'browser-bridge' | 'playground';
}

export interface AiVerifyIndicatorRequest {
  code: string;
  symbol?: string;
  interval?: string;
  inputOverrides?: Record<string, any>;
  autoFix?: boolean;
}

export interface AiVerifyIndicatorResponse {
  ok: boolean;
  status: number;
  error?: string;
  checkedAt: string;
  source: 'api-server' | 'browser-bridge' | 'playground';
  symbol?: string;
  interval?: string;
  candlesCount?: number;
  candlesSource?: string;
  script?: {
    title: string;
    shorttitle: string;
    scriptType: 'indicator' | 'strategy';
    version: number;
    overlay: boolean;
    plotsCount: number;
    markersCount: number;
    inputsCount: number;
    inputs: { id: string; varName: string; title: string; type: string; defval: any }[];
  };
  validation?: {
    compatibleWithTradingView: boolean;
    errorsCount: number;
    warningsCount: number;
    issues: { line: number; severity: string; message: string; fixHint?: string }[];
    autoFixedCode?: string;
  };
  backtest?: {
    initialCapital: number;
    finalEquity: number;
    netProfit: number;
    netProfitPct: number;
    totalTrades: number;
    winningTrades: number;
    losingTrades: number;
    winRatePct: number;
    profitFactor: number;
    maxDrawdownPct: number;
    sharpeRatio: number;
    buyAndHoldPct: number;
    recentTrades: any[];
  } | null;
  logs?: string[];
  execTimeMs?: number;
}
