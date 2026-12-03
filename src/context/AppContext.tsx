import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  QuoteData,
  WatchlistGroup,
  FlagColor,
  PriceAlert,
  PaperPosition,
  PaperOrder,
  CommunityIdea,
  ChartLayoutMode,
  ChartPaneConfig,
  UserProfile,
  UserAccount,
  AccountRole,
  SubscriptionPlan,
  PendingSubscriptionGrant,
  AiApiKey,
  AiApiScope,
  AiVerificationLog,
  AiVerifyIndicatorRequest,
  AiVerifyIndicatorResponse,
} from '../types/market';
import { CATALOG_SYMBOLS, DEFAULT_WATCHLISTS, SYMBOL_LOOKUP } from '../data/catalog';
import { INITIAL_IDEAS } from '../data/ideas';
import {
  OHLCVCandle,
  PineExecutionResult,
  PineScriptLayer,
  SavedPineScript,
} from '../engine/pine/types';
import { executePineScript } from '../engine/pine/runtime';
import { applyInputsToPineCode } from '../engine/pine/validator';
import { PINE_LAB_TEMPLATES } from '../engine/pine/templates';
import {
  fetchCandlesSmart,
  fetchQuotesSmart,
  isStaticHosting,
  mergeCandlesHistory,
} from '../utils/clientData';
import {
  buildOpenApiSpec,
  createDefaultAccounts,
  DEFAULT_TRAINER_ID,
  createDefaultAiKeys,
  executeAiVerifyRequest,
  generateAiApiKey,
  hashPassword,
  verifyPassword,
} from '../utils/aiBridge';

function readRouteFromLocation(): { pathname: string; search: string } {
  if (typeof window === 'undefined') return { pathname: '/', search: '' };
  if (isStaticHosting()) {
    const rawHash = window.location.hash.replace(/^#/, '');
    if (rawHash) {
      const [p, q] = rawHash.split('?');
      return { pathname: p.startsWith('/') ? p : `/${p}`, search: q ? `?${q}` : '' };
    }
    // Strip repo subpath like /tradingview-ru or /tradingview-ru/
    const parts = window.location.pathname.split('/').filter(Boolean);
    const known = new Set(['chart', 'markets', 'screener', 'heatmap', 'calendar', 'ideas', 'scripts', 'brokers', 'demo', 'pricing', 'symbols', 'account', 'binary']);
    if (parts.length >= 2 && known.has(parts[1])) {
      return { pathname: '/' + parts.slice(1).join('/'), search: window.location.search || '' };
    }
    return { pathname: '/', search: window.location.search || '' };
  }
  return { pathname: window.location.pathname || '/', search: window.location.search || '' };
}

interface ToastItem {
  id: string;
  title: string;
  message?: string;
  type?: 'info' | 'success' | 'danger' | 'alert';
}

interface AppContextValue {
  // Navigation
  pathname: string;
  searchParams: URLSearchParams;
  navigate: (to: string) => void;
  openChart: (symbol: string) => void;
  openSymbolPage: (symbol: string) => void;

  // Theme
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  setTheme: (t: 'dark' | 'light') => void;

  // Live Quotes
  quotes: Record<string, QuoteData>;
  getPrice: (fullSymbol: string) => number;
  refreshQuotes: (extraSymbols?: string[]) => Promise<void>;
  updateLiveQuote: (fullSymbol: string, price: number, changePct?: number) => void;

  // Multi-Chart Workspace
  chartLayout: ChartLayoutMode;
  setChartLayout: (m: ChartLayoutMode) => void;
  chartPanes: ChartPaneConfig[];
  activePaneIndex: number;
  setActivePaneIndex: (i: number) => void;
  activePane: ChartPaneConfig;
  updateActivePane: (patch: Partial<ChartPaneConfig>) => void;
  addStudyToActivePane: (studyId: string) => void;
  removeStudyFromActivePane: (studyId: string) => void;

  // Pine Script Studio & Real OHLCV Engine
  chartEngineMode: 'pine' | 'tv-embed';
  setChartEngineMode: (m: 'pine' | 'tv-embed') => void;
  candles: OHLCVCandle[];
  visibleCandles: OHLCVCandle[];
  candlesSource: string;
  candlesLoading: boolean;
  candlesLoadingMore: boolean;
  candlesHasMore: boolean;
  reloadCandles: () => Promise<void>;
  loadMoreCandles: () => Promise<number>;
  appendLiveBar: (bar: OHLCVCandle) => void;
  barReplayIndex: number | null;
  setBarReplayIndex: React.Dispatch<React.SetStateAction<number | null>>;
  pineLayers: PineScriptLayer[];
  activePineLayerId: string;
  setActivePineLayerId: (id: string) => void;
  pineResults: Record<string, PineExecutionResult>;
  addPineLayer: (name: string, code: string, savedScriptId?: string) => string;
  updatePineLayerCode: (id: string, code: string, name?: string) => void;
  togglePineLayerVisible: (id: string) => void;
  removePineLayer: (id: string) => void;
  reorderPineLayer: (id: string, direction: 'up' | 'down') => void;
  duplicatePineLayer: (id: string) => void;
  setPineInputOverride: (layerId: string, inputId: string, value: any) => void;
  setPineInputOverridesBatch: (layerId: string, overrides: Record<string, any>) => void;
  resetPineInputOverrides: (layerId: string) => void;
  commitPineInputsToCode: (layerId: string) => void;
  openScriptInPineLab: (name: string, code: string, symbol?: string) => void;
  pineSettingsLayerId: string | null;
  setPineSettingsLayerId: (id: string | null) => void;
  // Personal Saved Scripts ("Мои скрипты")
  savedScripts: SavedPineScript[];
  saveScriptToLibrary: (name: string, code: string, existingId?: string) => SavedPineScript;
  createBlankScript: (type: 'indicator' | 'strategy') => void;
  renameSavedScript: (id: string, name: string) => void;
  duplicateSavedScript: (id: string) => void;
  deleteSavedScript: (id: string) => void;

  // Watchlists
  watchlists: WatchlistGroup[];
  activeWatchlistId: string;
  setActiveWatchlistId: (id: string) => void;
  addSymbolToWatchlist: (fullSymbol: string) => void;
  removeSymbolFromWatchlist: (fullSymbol: string) => void;
  cycleSymbolFlag: (fullSymbol: string) => void;
  createWatchlist: (name: string) => void;

  // Alerts
  alerts: PriceAlert[];
  addAlert: (alert: Omit<PriceAlert, 'id' | 'createdAt' | 'triggered'>) => void;
  deleteAlert: (id: string) => void;
  toggleAlert: (id: string) => void;

  // Paper Trading
  paperBalance: number;
  paperPositions: PaperPosition[];
  paperOrders: PaperOrder[];
  placePaperOrder: (params: {
    symbol: string;
    side: 'buy' | 'sell';
    orderType: 'market' | 'limit' | 'stop';
    qty: number;
    limitPrice?: number;
    stopLoss?: number;
    takeProfit?: number;
  }) => void;
  closePaperPosition: (id: string) => void;
  cancelPaperOrder: (id: string) => void;
  resetPaperAccount: (startingBalance?: number) => void;

  // Community Ideas
  ideas: CommunityIdea[];
  toggleIdeaLike: (id: string) => void;
  addIdeaComment: (ideaId: string, text: string) => void;
  publishIdea: (idea: Omit<CommunityIdea, 'id' | 'publishedAt' | 'likes' | 'comments'>) => void;

  // Accounts, Auth, Admin & AI API System
  accounts: UserAccount[];
  pendingGrants: PendingSubscriptionGrant[];
  user: UserProfile;
  isAdmin: boolean;
  loginWithCredentials: (identifier: string, password: string) => { ok: boolean; error?: string };
  registerAccount: (username: string, email: string, password: string) => { ok: boolean; error?: string };
  loginDemo: (username: string, email: string) => void;
  logout: () => void;
  updateProfile: (patch: { username?: string; bio?: string; avatarColor?: string }) => { ok: boolean; error?: string };
  changePassword: (currentPassword: string, newPassword: string) => { ok: boolean; error?: string };
  adminCreateUser: (params: {
    username: string;
    email: string;
    password: string;
    role: AccountRole;
    plan: SubscriptionPlan;
  }) => { ok: boolean; error?: string };
  adminUpdateUser: (id: string, patch: { role?: AccountRole; plan?: SubscriptionPlan }) => void;
  adminDeleteUser: (id: string) => void;
  adminGrantSubscription: (
    targetIdOrEmail: string,
    plan: SubscriptionPlan,
    note?: string
  ) => { ok: boolean; mode?: 'applied' | 'pending'; message: string };
  adminRevokePendingGrant: (id: string) => void;
  // AI API Keys & Indicator Verification Logs (Admin)
  aiApiKeys: AiApiKey[];
  aiLogs: AiVerificationLog[];
  createAiApiKey: (params: {
    name: string;
    scopes: AiApiScope[];
    rateLimitPerMin: number;
    expiresInDays?: number;
  }) => AiApiKey | null;
  toggleAiApiKey: (id: string) => void;
  deleteAiApiKey: (id: string) => void;
  runAiIndicatorVerify: (
    apiKey: string,
    request: AiVerifyIndicatorRequest,
    source?: 'api-server' | 'browser-bridge' | 'playground'
  ) => Promise<AiVerifyIndicatorResponse>;
  clearAiLogs: () => void;
  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;
  searchTargetMode: 'chart' | 'symbol' | 'watchlist' | 'compare';
  openSearchModal: (mode?: 'chart' | 'symbol' | 'watchlist' | 'compare') => void;
  authOpen: boolean;
  setAuthOpen: (v: boolean) => void;
  publishIdeaOpen: boolean;
  setPublishIdeaOpen: (v: boolean) => void;
  selectedIdea: CommunityIdea | null;
  setSelectedIdea: (idea: CommunityIdea | null) => void;
  toasts: ToastItem[];
  pushToast: (title: string, message?: string, type?: ToastItem['type']) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

function loadLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const FLAG_CYCLE: FlagColor[] = ['none', 'red', 'blue', 'green', 'orange', 'purple'];

const DEFAULT_PANES: ChartPaneConfig[] = [
  { id: 'pane-0', symbol: 'BINANCE:BTCUSDT', interval: '60', style: '1', studies: [], compareSymbols: [] },
  { id: 'pane-1', symbol: 'NASDAQ:NVDA', interval: 'D', style: '1', studies: [], compareSymbols: [] },
  { id: 'pane-2', symbol: 'FX_IDC:USDRUB', interval: 'D', style: '1', studies: [], compareSymbols: [] },
  { id: 'pane-3', symbol: 'TVC:GOLD', interval: '240', style: '1', studies: [], compareSymbols: [] },
];

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [urlState, setUrlState] = useState(() => readRouteFromLocation());

  const [theme, setThemeState] = useState<'dark' | 'light'>(() => loadLS('tv_ru_theme', 'light'));
  const [quotes, setQuotes] = useState<Record<string, QuoteData>>(() => {
    const initial: Record<string, QuoteData> = {};
    for (const s of CATALOG_SYMBOLS) {
      initial[s.fullSymbol] = {
        fullSymbol: s.fullSymbol,
        symbol: s.symbol,
        description: s.nameRu,
        logoid: s.logoid,
        baseLogoid: s.baseLogoid,
        currencyLogoid: s.currencyLogoid,
        close: s.fallbackPrice,
        change: s.fallbackChange,
        changeAbs: (s.fallbackPrice * s.fallbackChange) / 100,
        volume: null,
        currency: s.currency,
        exchange: s.exchange,
      };
    }
    return initial;
  });

  const [chartLayout, setChartLayout] = useState<ChartLayoutMode>(() => loadLS('tv_ru_layout', '1'));
  const [chartPanes, setChartPanes] = useState<ChartPaneConfig[]>(() => loadLS('tv_ru_panes', DEFAULT_PANES));
  const [activePaneIndex, setActivePaneIndex] = useState(0);

  const [watchlists, setWatchlists] = useState<WatchlistGroup[]>(() => loadLS('tv_ru_watchlists', DEFAULT_WATCHLISTS));
  const [activeWatchlistId, setActiveWatchlistId] = useState<string>(() => loadLS('tv_ru_active_wl', 'main'));

  const [alerts, setAlerts] = useState<PriceAlert[]>(() =>
    loadLS('tv_ru_alerts', [
      {
        id: 'al-1',
        symbol: 'RUS:SBER',
        condition: 'crossing_up',
        targetPrice: 295,
        message: 'Сбербанк пробил 295 ₽ — проверить пробой сопротивления',
        active: true,
        triggered: false,
        createdAt: 'Сегодня, 10:15',
      },
      {
        id: 'al-2',
        symbol: 'BINANCE:BTCUSDT',
        condition: 'crossing_down',
        targetPrice: 58000,
        message: 'BTC тест зоны ликвидности $58,000',
        active: true,
        triggered: false,
        createdAt: 'Сегодня, 09:30',
      },
    ])
  );

  const [paperBalance, setPaperBalance] = useState<number>(() => loadLS('tv_ru_paper_bal', 100000));
  const [paperPositions, setPaperPositions] = useState<PaperPosition[]>(() =>
    loadLS('tv_ru_paper_pos', [
      {
        id: 'pos-demo-1',
        symbol: 'NASDAQ:NVDA',
        side: 'buy',
        qty: 50,
        entryPrice: 146.2,
        stopLoss: 138,
        takeProfit: 165,
        openedAt: 'Вчера, 16:40',
      },
      {
        id: 'pos-demo-2',
        symbol: 'BINANCE:BTCUSDT',
        side: 'buy',
        qty: 0.25,
        entryPrice: 59840,
        stopLoss: 57500,
        takeProfit: 64500,
        openedAt: 'Сегодня, 08:12',
      },
    ])
  );
  const [paperOrders, setPaperOrders] = useState<PaperOrder[]>(() =>
    loadLS('tv_ru_paper_ord', [
      {
        id: 'ord-demo-1',
        symbol: 'NASDAQ:NVDA',
        side: 'buy',
        orderType: 'market',
        qty: 50,
        price: 146.2,
        status: 'filled',
        createdAt: 'Вчера, 16:40',
      },
      {
        id: 'ord-demo-2',
        symbol: 'BINANCE:BTCUSDT',
        side: 'buy',
        orderType: 'market',
        qty: 0.25,
        price: 59840,
        status: 'filled',
        createdAt: 'Сегодня, 08:12',
      },
    ])
  );

  const [ideas, setIdeas] = useState<CommunityIdea[]>(() => loadLS('tv_ru_ideas', INITIAL_IDEAS));

  // Full Account System (pre-seeded Admin account with max existing plan 'Premium')
  const [accounts, setAccounts] = useState<UserAccount[]>(() => {
    const saved = loadLS<UserAccount[]>('tv_ru_accounts_v1', []);
    const defaults = createDefaultAccounts();
    const merged = [...saved];
    if (!merged.some(a => a.role === 'admin')) merged.unshift(defaults[0]);
    if (!merged.some(a => a.id === DEFAULT_TRAINER_ID)) merged.push(defaults[1]);
    return merged;
  });

  const [sessionAccountId, setSessionAccountId] = useState<string | null>(() => {
    const raw = localStorage.getItem('tv_ru_session_id_v1');
    if (!raw || raw === '__logged_out__') return null;
    return raw;
  });

  const [pendingGrants, setPendingGrants] = useState<PendingSubscriptionGrant[]>(() =>
    loadLS<PendingSubscriptionGrant[]>('tv_ru_pending_grants_v1', [])
  );

  // Brute-force login protection state
  const [loginLockState, setLoginLockState] = useState<{ fails: number; lockUntil: number }>({
    fails: 0,
    lockUntil: 0,
  });

  const activeAccount = useMemo(
    () => (sessionAccountId ? accounts.find((a) => a.id === sessionAccountId) || null : null),
    [accounts, sessionAccountId]
  );

  const user: UserProfile = useMemo(() => {
    if (!activeAccount) {
      return {
        id: 'guest',
        loggedIn: false,
        username: 'Гость',
        email: '',
        role: 'user',
        plan: 'Basic',
      };
    }
    return {
      id: activeAccount.id,
      loggedIn: true,
      username: activeAccount.username,
      email: activeAccount.email,
      role: activeAccount.role,
      plan: activeAccount.plan,
      bio: activeAccount.bio,
      avatarColor: activeAccount.avatarColor,
      createdAt: activeAccount.createdAt,
    };
  }, [activeAccount]);

  const isAdmin = user.loggedIn && user.role === 'admin';

  // AI API Keys & Verification Audit Logs
  const [aiApiKeys, setAiApiKeys] = useState<AiApiKey[]>(() => {
    const saved = loadLS<AiApiKey[]>('tv_ru_ai_keys_v1', []);
    return saved.length > 0 ? saved : createDefaultAiKeys();
  });
  const [aiLogs, setAiLogs] = useState<AiVerificationLog[]>(() =>
    loadLS<AiVerificationLog[]>('tv_ru_ai_logs_v1', [])
  );

  useEffect(() => {
    try {
      localStorage.setItem('tv_ru_accounts_v1', JSON.stringify(accounts));
    } catch {}
  }, [accounts]);

  useEffect(() => {
    try {
      localStorage.setItem('tv_ru_session_id_v1', sessionAccountId ?? '__logged_out__');
    } catch {}
  }, [sessionAccountId]);

  useEffect(() => {
    try {
      localStorage.setItem('tv_ru_pending_grants_v1', JSON.stringify(pendingGrants));
    } catch {}
  }, [pendingGrants]);

  useEffect(() => {
    try {
      localStorage.setItem('tv_ru_ai_keys_v1', JSON.stringify(aiApiKeys));
    } catch {}
    // Authenticated admin sync to Express backend (only if admin secret configured in sessionStorage)
    const adminSecret = sessionStorage.getItem('tv_ru_admin_secret') || '';
    if (!isStaticHosting() && isAdmin && adminSecret) {
      fetch('/api/admin/sync-keys', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Secret': adminSecret,
        },
        body: JSON.stringify({ keys: aiApiKeys }),
      }).catch(() => {});
    }
  }, [aiApiKeys, isAdmin]);

  useEffect(() => {
    try {
      localStorage.setItem('tv_ru_ai_logs_v1', JSON.stringify(aiLogs.slice(0, 100)));
    } catch {}
  }, [aiLogs]);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTargetMode, setSearchTargetMode] = useState<'chart' | 'symbol' | 'watchlist' | 'compare'>('chart');
  const [authOpen, setAuthOpen] = useState(false);
  const [publishIdeaOpen, setPublishIdeaOpen] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState<CommunityIdea | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((title: string, message?: string, type: ToastItem['type'] = 'info') => {
    const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  // Theme sync
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('tv_ru_theme', JSON.stringify(theme));
  }, [theme]);

  const setTheme = useCallback((t: 'dark' | 'light') => setThemeState(t), []);
  const toggleTheme = useCallback(() => setThemeState((p) => (p === 'dark' ? 'light' : 'dark')), []);

  // Persist user data
  useEffect(() => { localStorage.setItem('tv_ru_layout', JSON.stringify(chartLayout)); }, [chartLayout]);
  useEffect(() => { localStorage.setItem('tv_ru_panes', JSON.stringify(chartPanes)); }, [chartPanes]);
  useEffect(() => { localStorage.setItem('tv_ru_watchlists', JSON.stringify(watchlists)); }, [watchlists]);
  useEffect(() => { localStorage.setItem('tv_ru_active_wl', JSON.stringify(activeWatchlistId)); }, [activeWatchlistId]);
  useEffect(() => { localStorage.setItem('tv_ru_alerts', JSON.stringify(alerts)); }, [alerts]);
  useEffect(() => { localStorage.setItem('tv_ru_paper_bal', JSON.stringify(paperBalance)); }, [paperBalance]);
  useEffect(() => { localStorage.setItem('tv_ru_paper_pos', JSON.stringify(paperPositions)); }, [paperPositions]);
  useEffect(() => { localStorage.setItem('tv_ru_paper_ord', JSON.stringify(paperOrders)); }, [paperOrders]);
  useEffect(() => { localStorage.setItem('tv_ru_ideas', JSON.stringify(ideas)); }, [ideas]);
  useEffect(() => { localStorage.setItem('tv_ru_user', JSON.stringify(user)); }, [user]);

  // Router sync (supports both standard History API & GitHub Pages hash routing)
  useEffect(() => {
    const onRouteChange = () => {
      setUrlState(readRouteFromLocation());
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  // Global Ctrl+K shortcut for TradingView symbol search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchTargetMode('chart');
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setAuthOpen(false);
        setPublishIdeaOpen(false);
        setSelectedIdea(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const searchParams = useMemo(() => new URLSearchParams(urlState.search), [urlState.search]);

  const navigate = useCallback((to: string) => {
    const normalized = to.startsWith('/') ? to : `/${to}`;
    const [pathPart, queryPart] = normalized.split('?');
    const nextSearch = queryPart ? `?${queryPart}` : '';
    if (isStaticHosting()) {
      window.location.hash = `#${normalized}`;
    } else {
      window.history.pushState({}, '', normalized);
    }
    setUrlState({ pathname: pathPart || '/', search: nextSearch });
    if (!pathPart.startsWith('/chart')) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, []);

  // Sync ?symbol= query param when entering /chart
  useEffect(() => {
    if (urlState.pathname === '/chart') {
      const sym = new URLSearchParams(urlState.search).get('symbol');
      if (sym) {
        setChartPanes((prev) =>
          prev.map((p, idx) => (idx === activePaneIndex ? { ...p, symbol: sym } : p))
        );
      }
    }
  }, [urlState.pathname, urlState.search]);

  const activePane = chartPanes[activePaneIndex] || chartPanes[0];

  const updateActivePane = useCallback(
    (patch: Partial<ChartPaneConfig>) => {
      setChartPanes((prev) =>
        prev.map((pane, i) => (i === activePaneIndex ? { ...pane, ...patch } : pane))
      );
    },
    [activePaneIndex]
  );

  const addStudyToActivePane = useCallback(
    (studyId: string) => {
      setChartPanes((prev) =>
        prev.map((pane, i) => {
          if (i !== activePaneIndex) return pane;
          if (pane.studies.includes(studyId)) return pane;
          return { ...pane, studies: [...pane.studies, studyId] };
        })
      );
    },
    [activePaneIndex]
  );

  const removeStudyFromActivePane = useCallback(
    (studyId: string) => {
      setChartPanes((prev) =>
        prev.map((pane, i) => {
          if (i !== activePaneIndex) return pane;
          return { ...pane, studies: pane.studies.filter((s) => s !== studyId) };
        })
      );
    },
    [activePaneIndex]
  );

  const openChart = useCallback(
    (symbol: string) => {
      setChartPanes((prev) =>
        prev.map((p, i) => (i === activePaneIndex ? { ...p, symbol } : p))
      );
      navigate(`/chart?symbol=${encodeURIComponent(symbol)}`);
    },
    [activePaneIndex, navigate]
  );

  const openSymbolPage = useCallback(
    (symbol: string) => {
      navigate(`/symbols/${encodeURIComponent(symbol)}`);
    },
    [navigate]
  );

  // Batch fetch LIVE quotes from Express -> scanner.tradingview.com
  const refreshQuotes = useCallback(async (extraSymbols: string[] = []) => {
    const allSyms = new Set<string>([
      ...CATALOG_SYMBOLS.map((s) => s.fullSymbol),
      ...watchlists.flatMap((w) => w.symbols.map((e) => e.fullSymbol)),
      ...chartPanes.map((p) => p.symbol),
      ...paperPositions.map((p) => p.symbol),
      ...alerts.map((a) => a.symbol),
      ...extraSymbols,
    ]);
    try {
      const liveQuotes = await fetchQuotesSmart(Array.from(allSyms));
      if (liveQuotes && Object.keys(liveQuotes).length > 0) {
        setQuotes((prev) => {
          const merged = { ...prev };
          for (const [k, q] of Object.entries<QuoteData>(liveQuotes)) {
            const cat = SYMBOL_LOOKUP[k];
            merged[k] = {
              ...prev[k],
              ...q,
              description: cat?.nameRu || q.description || prev[k]?.description || k,
              logoid: q.logoid || cat?.logoid || prev[k]?.logoid,
              baseLogoid: q.baseLogoid || cat?.baseLogoid || prev[k]?.baseLogoid,
              currencyLogoid: q.currencyLogoid || cat?.currencyLogoid || prev[k]?.currencyLogoid,
            };
          }
          return merged;
        });
      }
    } catch {
      // Keep cached/fallback quotes cleanly
    }
  }, [watchlists, chartPanes, paperPositions, alerts]);

  const updateLiveQuote = useCallback((fullSymbol: string, price: number, changePct?: number) => {
    if (!Number.isFinite(price) || price <= 0) return;
    setQuotes((prev) => {
      const existing = prev[fullSymbol];
      const cat = SYMBOL_LOOKUP[fullSymbol];
      const openRef = existing?.open && existing.open > 0 ? existing.open : existing?.close || price;
      const computedChg =
        typeof changePct === 'number' && Number.isFinite(changePct)
          ? changePct
          : openRef > 0
          ? ((price - openRef) / openRef) * 100
          : existing?.change ?? 0;
      return {
        ...prev,
        [fullSymbol]: {
          ...(existing || {
            fullSymbol,
            symbol: fullSymbol.includes(':') ? fullSymbol.split(':')[1] : fullSymbol,
            description: cat?.nameRu || fullSymbol,
            currency: cat?.currency || 'USD',
            exchange: fullSymbol.includes(':') ? fullSymbol.split(':')[0] : '',
            logoid: cat?.logoid,
            baseLogoid: cat?.baseLogoid,
            currencyLogoid: cat?.currencyLogoid,
            volume: null,
            changeAbs: null,
          }),
          close: price,
          change: computedChg,
          changeAbs: openRef > 0 ? price - openRef : existing?.changeAbs ?? null,
          high: existing?.high ? Math.max(existing.high, price) : price,
          low: existing?.low ? Math.min(existing.low, price) : price,
        },
      };
    });
  }, []);

  useEffect(() => {
    refreshQuotes();
    const timer = setInterval(() => refreshQuotes(), 10_000);
    return () => clearInterval(timer);
  }, [refreshQuotes]);

  // Evaluate live alerts whenever quotes update
  useEffect(() => {
    setAlerts((prev) => {
      let changed = false;
      const next = prev.map((al) => {
        if (!al.active || al.triggered) return al;
        const q = quotes[al.symbol];
        if (!q?.close) return al;
        const hit =
          (al.condition === 'crossing_up' || al.condition === 'greater')
            ? q.close >= al.targetPrice
            : q.close <= al.targetPrice;
        if (hit) {
          changed = true;
          pushToast(
            `Оповещение: ${al.symbol}`,
            `${al.message || `Цена достигла ${al.targetPrice}`} (тек. ${q.close})`,
            'alert'
          );
          return { ...al, triggered: true, triggeredAt: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) };
        }
        return al;
      });
      return changed ? next : prev;
    });
  }, [quotes, pushToast]);

  const getPrice = useCallback(
    (fullSymbol: string) => {
      return quotes[fullSymbol]?.close ?? SYMBOL_LOOKUP[fullSymbol]?.fallbackPrice ?? 100;
    },
    [quotes]
  );

  // Watchlist actions
  const addSymbolToWatchlist = useCallback(
    (fullSymbol: string) => {
      setWatchlists((prev) =>
        prev.map((w) => {
          if (w.id !== activeWatchlistId) return w;
          if (w.symbols.some((s) => s.fullSymbol === fullSymbol)) return w;
          return { ...w, symbols: [{ fullSymbol, flag: 'none' }, ...w.symbols] };
        })
      );
      refreshQuotes([fullSymbol]);
      pushToast('Добавлено в котировки', fullSymbol, 'success');
    },
    [activeWatchlistId, refreshQuotes, pushToast]
  );

  const removeSymbolFromWatchlist = useCallback(
    (fullSymbol: string) => {
      setWatchlists((prev) =>
        prev.map((w) =>
          w.id === activeWatchlistId
            ? { ...w, symbols: w.symbols.filter((s) => s.fullSymbol !== fullSymbol) }
            : w
        )
      );
    },
    [activeWatchlistId]
  );

  const cycleSymbolFlag = useCallback(
    (fullSymbol: string) => {
      setWatchlists((prev) =>
        prev.map((w) =>
          w.id === activeWatchlistId
            ? {
                ...w,
                symbols: w.symbols.map((s) => {
                  if (s.fullSymbol !== fullSymbol) return s;
                  const idx = FLAG_CYCLE.indexOf(s.flag || 'none');
                  return { ...s, flag: FLAG_CYCLE[(idx + 1) % FLAG_CYCLE.length] };
                }),
              }
            : w
        )
      );
    },
    [activeWatchlistId]
  );

  const createWatchlist = useCallback((name: string) => {
    const id = `wl-${Date.now()}`;
    setWatchlists((prev) => [...prev, { id, name, symbols: [{ fullSymbol: 'RUS:SBER', flag: 'none' }] }]);
    setActiveWatchlistId(id);
    pushToast('Список создан', name, 'success');
  }, [pushToast]);

  // Alert actions
  const addAlert = useCallback(
    (alert: Omit<PriceAlert, 'id' | 'createdAt' | 'triggered'>) => {
      const next: PriceAlert = {
        ...alert,
        id: `al-${Date.now()}`,
        triggered: false,
        createdAt: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      };
      setAlerts((prev) => [next, ...prev]);
      pushToast('Оповещение создано', `${alert.symbol} @ ${alert.targetPrice}`, 'success');
    },
    [pushToast]
  );

  const deleteAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const toggleAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, active: !a.active, triggered: false } : a)));
  }, []);

  // Paper trading actions
  const placePaperOrder = useCallback(
    (params: {
      symbol: string;
      side: 'buy' | 'sell';
      orderType: 'market' | 'limit' | 'stop';
      qty: number;
      limitPrice?: number;
      stopLoss?: number;
      takeProfit?: number;
    }) => {
      const marketPrice = getPrice(params.symbol);
      const execPrice = params.orderType === 'market' ? marketPrice : params.limitPrice || marketPrice;
      const nowStr = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });

      if (params.orderType === 'market') {
        const pos: PaperPosition = {
          id: `pos-${Date.now()}`,
          symbol: params.symbol,
          side: params.side,
          qty: params.qty,
          entryPrice: execPrice,
          stopLoss: params.stopLoss,
          takeProfit: params.takeProfit,
          openedAt: `Сегодня, ${nowStr}`,
        };
        setPaperPositions((prev) => [pos, ...prev]);
        setPaperOrders((prev) => [
          {
            id: `ord-${Date.now()}`,
            symbol: params.symbol,
            side: params.side,
            orderType: 'market',
            qty: params.qty,
            price: execPrice,
            stopLoss: params.stopLoss,
            takeProfit: params.takeProfit,
            status: 'filled',
            createdAt: `Сегодня, ${nowStr}`,
          },
          ...prev,
        ]);
        pushToast(
          `Заявка исполнена (${params.side === 'buy' ? 'Покупка' : 'Продажа'})`,
          `${params.symbol} · ${params.qty} шт. по ${execPrice.toFixed(2)}`,
          params.side === 'buy' ? 'success' : 'danger'
        );
      } else {
        setPaperOrders((prev) => [
          {
            id: `ord-${Date.now()}`,
            symbol: params.symbol,
            side: params.side,
            orderType: params.orderType,
            qty: params.qty,
            price: execPrice,
            stopLoss: params.stopLoss,
            takeProfit: params.takeProfit,
            status: 'working',
            createdAt: `Сегодня, ${nowStr}`,
          },
          ...prev,
        ]);
        pushToast(
          `Лимитная заявка размещена`,
          `${params.symbol} · ${params.side === 'buy' ? 'Покупка' : 'Продажа'} ${params.qty} @ ${execPrice}`,
          'info'
        );
      }
    },
    [getPrice, pushToast]
  );

  const closePaperPosition = useCallback(
    (id: string) => {
      const pos = paperPositions.find((p) => p.id === id);
      if (!pos) return;
      const cur = getPrice(pos.symbol);
      const pnl = (pos.side === 'buy' ? cur - pos.entryPrice : pos.entryPrice - cur) * pos.qty;
      setPaperBalance((b) => +(b + pnl).toFixed(2));
      setPaperPositions((prev) => prev.filter((p) => p.id !== id));
      setPaperOrders((prev) => [
        {
          id: `ord-close-${Date.now()}`,
          symbol: pos.symbol,
          side: pos.side === 'buy' ? 'sell' : 'buy',
          orderType: 'market',
          qty: pos.qty,
          price: cur,
          status: 'filled',
          pnl,
          createdAt: `Сегодня, ${new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}`,
        },
        ...prev,
      ]);
      pushToast(
        `Позиция закрыта: ${pos.symbol}`,
        `Результат: ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} USD`,
        pnl >= 0 ? 'success' : 'danger'
      );
    },
    [paperPositions, getPrice, pushToast]
  );

  const cancelPaperOrder = useCallback((id: string) => {
    setPaperOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: 'cancelled' } : o)));
  }, []);

  const resetPaperAccount = useCallback(
    (startingBalance = 100000) => {
      const safeBal = Math.max(100, Math.min(100_000_000, Number(startingBalance) || 100000));
      setPaperBalance(safeBal);
      setPaperPositions([]);
      setPaperOrders([]);
      pushToast(
        'Демо-счёт обновлён',
        `Виртуальный баланс установлен: $${safeBal.toLocaleString('en-US')}`,
        'info'
      );
    },
    [pushToast]
  );

  // Community ideas
  const toggleIdeaLike = useCallback((id: string) => {
    setIdeas((prev) =>
      prev.map((idea) =>
        idea.id === id
          ? {
              ...idea,
              likedByMe: !idea.likedByMe,
              likes: idea.likedByMe ? idea.likes - 1 : idea.likes + 1,
            }
          : idea
      )
    );
  }, []);

  const addIdeaComment = useCallback(
    (ideaId: string, text: string) => {
      const author = user.loggedIn ? user.username : 'Гость_RU';
      const newComment = { id: `c-${Date.now()}`, author, text, time: 'Только что' };
      setIdeas((prev) =>
        prev.map((idea) =>
          idea.id === ideaId ? { ...idea, comments: [...idea.comments, newComment] } : idea
        )
      );
      setSelectedIdea((prev) =>
        prev && prev.id === ideaId ? { ...prev, comments: [...prev.comments, newComment] } : prev
      );
    },
    [user]
  );

  const publishIdea = useCallback(
    (idea: Omit<CommunityIdea, 'id' | 'publishedAt' | 'likes' | 'comments'>) => {
      const next: CommunityIdea = {
        ...idea,
        id: `idea-${Date.now()}`,
        publishedAt: 'Только что',
        likes: 1,
        likedByMe: true,
        comments: [],
      };
      setIdeas((prev) => [next, ...prev]);
      pushToast('Идея опубликована!', idea.title, 'success');
    },
    [pushToast]
  );

  // ==================== ACCOUNTS, AUTH, ADMIN & AI API SYSTEM ====================
  const loginWithCredentials = useCallback(
    (identifier: string, password: string): { ok: boolean; error?: string } => {
      const nowMs = Date.now();
      if (loginLockState.lockUntil > nowMs) {
        const sec = Math.ceil((loginLockState.lockUntil - nowMs) / 1000);
        return {
          ok: false,
          error: `Слишком много неудачных попыток. Повторите через ${sec} сек.`,
        };
      }
      const needle = identifier.trim().toLowerCase();
      if (!needle || !password) {
        return { ok: false, error: 'Введите email/логин и пароль.' };
      }
      const found = accounts.find(
        (a) => a.email.toLowerCase() === needle || a.username.toLowerCase() === needle
      );
      if (!found || !verifyPassword(password, found.passwordHash)) {
        const nextFails = loginLockState.fails + 1;
        if (nextFails >= 5) {
          setLoginLockState({ fails: 0, lockUntil: nowMs + 60_000 });
          return {
            ok: false,
            error: 'Слишком много неудачных попыток входа. Повторите через 60 сек.',
          };
        }
        setLoginLockState({ fails: nextFails, lockUntil: 0 });
        return { ok: false, error: 'Неверный логин/email или пароль.' };
      }
      setLoginLockState({ fails: 0, lockUntil: 0 });
      const now = new Date().toISOString();
      setAccounts((prev) =>
        prev.map((a) => (a.id === found.id ? { ...a, lastLoginAt: now } : a))
      );
      setSessionAccountId(found.id);
      setAuthOpen(false);
      if (found.id === DEFAULT_TRAINER_ID) navigate('/binary');
      pushToast(
        `С возвращением, ${found.username}!`,
        `Тариф ${found.plan}`,
        'success'
      );
      return { ok: true };
    },
    [accounts, loginLockState, pushToast, navigate]
  );

  const registerAccount = useCallback(
    (username: string, email: string, password: string): { ok: boolean; error?: string } => {
      const cleanName = username.trim();
      const cleanEmail = email.trim().toLowerCase();
      if (cleanName.length < 2) return { ok: false, error: 'Имя должно содержать минимум 2 символа.' };
      if (!cleanEmail.includes('@')) return { ok: false, error: 'Укажите корректный email.' };
      if (password.length < 6) return { ok: false, error: 'Пароль должен быть не короче 6 символов.' };
      if (accounts.some((a) => a.email.toLowerCase() === cleanEmail)) {
        return { ok: false, error: 'Аккаунт с таким email уже существует.' };
      }
      if (accounts.some((a) => a.username.toLowerCase() === cleanName.toLowerCase())) {
        return { ok: false, error: 'Это имя пользователя уже занято.' };
      }
      // Check if Admin pre-granted a subscription for this email!
      const pending = pendingGrants.find((g) => g.email.toLowerCase() === cleanEmail);
      const assignedPlan: SubscriptionPlan = pending ? pending.plan : 'Basic';
      if (pending) {
        setPendingGrants((prev) => prev.filter((g) => g.id !== pending.id));
      }

      const now = new Date().toISOString();
      const colors = ['#2962ff', '#089981', '#7e57c2', '#f57c00', '#e91e63'];
      const next: UserAccount = {
        id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        username: cleanName,
        email: cleanEmail,
        passwordHash: hashPassword(password),
        role: 'user',
        plan: assignedPlan,
        bio: '',
        avatarColor: colors[accounts.length % colors.length],
        createdAt: now,
        lastLoginAt: now,
      };
      setAccounts((prev) => [...prev, next]);
      setSessionAccountId(next.id);
      setAuthOpen(false);
      pushToast(`Аккаунт ${cleanName} создан!`, `Тариф ${assignedPlan} активирован`, 'success');
      return { ok: true };
    },
    [accounts, pendingGrants, pushToast]
  );

  const loginDemo = useCallback(
    (username: string, email: string) => {
      const existing = accounts.find(
        (a) =>
          a.role !== 'admin' &&
          (a.email.toLowerCase() === email.trim().toLowerCase() ||
            a.username.toLowerCase() === username.trim().toLowerCase())
      );
      if (existing) {
        setSessionAccountId(existing.id);
        setAuthOpen(false);
        return;
      }
      registerAccount(username || 'Trader_RU', email || 'trader@tradingview.ru', 'trader1234');
    },
    [accounts, registerAccount]
  );

  const logout = useCallback(() => {
    setSessionAccountId(null);
    pushToast('Вы вышли из аккаунта', 'Войдите снова в любой момент', 'info');
  }, [pushToast]);

  const updateProfile = useCallback(
    (patch: { username?: string; bio?: string; avatarColor?: string }): { ok: boolean; error?: string } => {
      if (!activeAccount) return { ok: false, error: 'Необходимо войти в аккаунт.' };
      if (patch.username) {
        const clean = patch.username.trim();
        if (clean.length < 2) return { ok: false, error: 'Имя должно быть не короче 2 символов.' };
        if (
          accounts.some(
            (a) => a.id !== activeAccount.id && a.username.toLowerCase() === clean.toLowerCase()
          )
        ) {
          return { ok: false, error: 'Имя пользователя уже занято.' };
        }
      }
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === activeAccount.id
            ? {
                ...a,
                username: patch.username ? patch.username.trim() : a.username,
                bio: patch.bio !== undefined ? patch.bio : a.bio,
                avatarColor: patch.avatarColor || a.avatarColor,
              }
            : a
        )
      );
      pushToast('Профиль обновлён', undefined, 'success');
      return { ok: true };
    },
    [activeAccount, accounts, pushToast]
  );

  const changePassword = useCallback(
    (currentPassword: string, newPassword: string): { ok: boolean; error?: string } => {
      if (!activeAccount) return { ok: false, error: 'Необходимо войти в аккаунт.' };
      if (!verifyPassword(currentPassword, activeAccount.passwordHash)) {
        return { ok: false, error: 'Текущий пароль указан неверно.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'Новый пароль должен содержать минимум 6 символов.' };
      }
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === activeAccount.id ? { ...a, passwordHash: hashPassword(newPassword) } : a
        )
      );
      pushToast('Пароль успешно изменён', 'Новый хеш сохранён в аккаунте', 'success');
      return { ok: true };
    },
    [activeAccount, pushToast]
  );

  const adminCreateUser = useCallback(
    (params: {
      username: string;
      email: string;
      password: string;
      role: AccountRole;
      plan: SubscriptionPlan;
    }): { ok: boolean; error?: string } => {
      if (!isAdmin) return { ok: false, error: 'Только для администратора.' };
      const cleanName = params.username.trim();
      const cleanEmail = params.email.trim().toLowerCase();
      if (cleanName.length < 2 || !cleanEmail.includes('@') || params.password.length < 6) {
        return { ok: false, error: 'Проверьте имя (≥2), email и пароль (≥6 символов).' };
      }
      if (accounts.some((a) => a.email.toLowerCase() === cleanEmail || a.username.toLowerCase() === cleanName.toLowerCase())) {
        return { ok: false, error: 'Пользователь с таким именем или email уже существует.' };
      }
      const now = new Date().toISOString();
      const next: UserAccount = {
        id: `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        username: cleanName,
        email: cleanEmail,
        passwordHash: hashPassword(params.password),
        role: params.role,
        plan: params.plan,
        avatarColor: params.role === 'admin' ? '#2962ff' : '#089981',
        createdAt: now,
        lastLoginAt: now,
      };
      setAccounts((prev) => [...prev, next]);
      pushToast('Пользователь создан', `${cleanName} (${params.plan})`, 'success');
      return { ok: true };
    },
    [isAdmin, accounts, pushToast]
  );

  const adminUpdateUser = useCallback(
    (id: string, patch: { role?: AccountRole; plan?: SubscriptionPlan }) => {
      if (!isAdmin) return;
      setAccounts((prev) =>
        prev.map((a) =>
          a.id === id
            ? {
                ...a,
                role: a.id === activeAccount?.id ? 'admin' : patch.role ?? a.role,
                plan: patch.plan ?? a.plan,
              }
            : a
        )
      );
      pushToast('Права/подписка пользователя обновлены', undefined, 'success');
    },
    [isAdmin, activeAccount, pushToast]
  );

  const adminDeleteUser = useCallback(
    (id: string) => {
      if (!isAdmin || id === activeAccount?.id) return;
      setAccounts((prev) => prev.filter((a) => a.id !== id));
      pushToast('Аккаунт удалён', undefined, 'info');
    },
    [isAdmin, activeAccount, pushToast]
  );

  // Grant subscription by User ID or Email (applies immediately if found, or saves pending grant by Email!)
  const adminGrantSubscription = useCallback(
    (
      targetIdOrEmail: string,
      plan: SubscriptionPlan,
      note?: string
    ): { ok: boolean; mode?: 'applied' | 'pending'; message: string } => {
      if (!isAdmin) return { ok: false, message: 'Доступно только администратору.' };
      const needle = targetIdOrEmail.trim();
      if (!needle) return { ok: false, message: 'Укажите ID пользователя или Email.' };
      const lower = needle.toLowerCase();

      const match = accounts.find(
        (a) =>
          a.id.toLowerCase() === lower ||
          a.email.toLowerCase() === lower ||
          a.username.toLowerCase() === lower
      );

      if (match) {
        setAccounts((prev) =>
          prev.map((a) => (a.id === match.id ? { ...a, plan } : a))
        );
        const msg = `Подписка ${plan} выдана пользователю ${match.username} (${match.email}, ID: ${match.id})`;
        pushToast(`Подписка ${plan} выдана!`, `${match.username} · ${match.email}`, 'success');
        return { ok: true, mode: 'applied', message: msg };
      }

      // If it looks like an email and user hasn't registered yet -> store pending auto-grant
      if (lower.includes('@')) {
        const grant: PendingSubscriptionGrant = {
          id: `grant-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          email: lower,
          plan,
          grantedBy: user.username,
          grantedAt: new Date().toISOString(),
          note: note?.trim() || undefined,
        };
        setPendingGrants((prev) => [grant, ...prev.filter((g) => g.email.toLowerCase() !== lower)]);
        const msg = `Подписка ${plan} зарезервирована за ${lower} — активируется автоматически при регистрации.`;
        pushToast(`Подписка ${plan} зарезервирована`, lower, 'success');
        return { ok: true, mode: 'pending', message: msg };
      }

      return {
        ok: false,
        message: `Пользователь с ID «${needle}» не найден. Проверьте ID или укажите email для отложенной выдачи.`,
      };
    },
    [isAdmin, accounts, user.username, pushToast]
  );

  const adminRevokePendingGrant = useCallback(
    (id: string) => {
      if (!isAdmin) return;
      setPendingGrants((prev) => prev.filter((g) => g.id !== id));
      pushToast('Отложенная выдача отменена', undefined, 'info');
    },
    [isAdmin, pushToast]
  );

  // ==================== ADMIN AI API KEYS & VERIFICATION ENGINE ====================
  const createAiApiKey = useCallback(
    (params: {
      name: string;
      scopes: AiApiScope[];
      rateLimitPerMin: number;
      expiresInDays?: number;
    }): AiApiKey | null => {
      if (!isAdmin) {
        pushToast('Доступ запрещён', 'Выпуск API-ключей доступен только Администратору', 'danger');
        return null;
      }
      const key = generateAiApiKey();
      const item: AiApiKey = {
        id: `aikey-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: params.name.trim() || 'AI Agent Key',
        key,
        prefix: `${key.slice(0, 18)}...${key.slice(-4)}`,
        scopes: params.scopes.length > 0 ? params.scopes : ['pine:validate', 'pine:backtest'],
        active: true,
        createdBy: user.username,
        createdAt: new Date().toISOString(),
        requestCount: 0,
        rateLimitPerMin: params.rateLimitPerMin || 60,
        expiresAt: params.expiresInDays
          ? new Date(Date.now() + params.expiresInDays * 86400_000).toISOString()
          : undefined,
      };
      setAiApiKeys((prev) => [item, ...prev]);
      pushToast('API-ключ для ИИ выпущен!', `${item.name} (${item.prefix})`, 'success');
      return item;
    },
    [isAdmin, user.username, pushToast]
  );

  const toggleAiApiKey = useCallback(
    (id: string) => {
      if (!isAdmin) return;
      setAiApiKeys((prev) => prev.map((k) => (k.id === id ? { ...k, active: !k.active } : k)));
    },
    [isAdmin]
  );

  const deleteAiApiKey = useCallback(
    (id: string) => {
      if (!isAdmin) return;
      setAiApiKeys((prev) => prev.filter((k) => k.id !== id));
      pushToast('API-ключ отозван и удалён', undefined, 'info');
    },
    [isAdmin, pushToast]
  );

  const runAiIndicatorVerify = useCallback(
    async (
      apiKey: string,
      request: AiVerifyIndicatorRequest,
      source: 'api-server' | 'browser-bridge' | 'playground' = 'playground'
    ): Promise<AiVerifyIndicatorResponse> => {
      const { response, matchedKey, logEntry } = await executeAiVerifyRequest({
        apiKey,
        request,
        issuedKeys: aiApiKeys,
        source,
      });
      if (matchedKey) {
        const now = new Date().toISOString();
        setAiApiKeys((prev) =>
          prev.map((k) =>
            k.id === matchedKey.id
              ? { ...k, requestCount: k.requestCount + 1, lastUsedAt: now }
              : k
          )
        );
      }
      if (logEntry) {
        setAiLogs((prev) => [logEntry, ...prev].slice(0, 100));
      }
      return response;
    },
    [aiApiKeys]
  );

  const clearAiLogs = useCallback(() => {
    setAiLogs([]);
    pushToast('Журнал проверок ИИ очищен', undefined, 'info');
  }, [pushToast]);

  const openSearchModal = useCallback((mode: 'chart' | 'symbol' | 'watchlist' | 'compare' = 'chart') => {
    setSearchTargetMode(mode);
    setSearchOpen(true);
  }, []);

  // ==================== PINE SCRIPT STUDIO & REAL OHLCV ENGINE ====================
  const DEFAULT_PINE_LAYERS: PineScriptLayer[] = useMemo(
    () => [
      {
        id: 'layer-main-strategy',
        name: PINE_LAB_TEMPLATES[0].name,
        code: PINE_LAB_TEMPLATES[0].code,
        visible: true,
        inputOverrides: {},
      },
      {
        id: 'layer-sub-rsi',
        name: PINE_LAB_TEMPLATES[3].name,
        code: PINE_LAB_TEMPLATES[3].code,
        visible: true,
        inputOverrides: {},
      },
    ],
    []
  );

  const [chartEngineMode, setChartEngineMode] = useState<'pine' | 'tv-embed'>(() =>
    loadLS('tv_ru_engine_mode', 'pine')
  );
  const [pineLayers, setPineLayers] = useState<PineScriptLayer[]>(() =>
    loadLS('tv_ru_pine_layers', DEFAULT_PINE_LAYERS)
  );
  const [activePineLayerId, setActivePineLayerId] = useState<string>(
    () => pineLayers[0]?.id || 'layer-main-strategy'
  );
  const [pineSettingsLayerId, setPineSettingsLayerId] = useState<string | null>(null);
  const [candles, setCandles] = useState<OHLCVCandle[]>([]);
  const [candlesSource, setCandlesSource] = useState<string>('');
  const [candlesLoading, setCandlesLoading] = useState<boolean>(false);
  const [candlesLoadingMore, setCandlesLoadingMore] = useState<boolean>(false);
  const [candlesHasMore, setCandlesHasMore] = useState<boolean>(true);
  const [barReplayIndex, setBarReplayIndex] = useState<number | null>(null);

  const candlesRef = useRef<OHLCVCandle[]>([]);
  candlesRef.current = candles;
  const activeSeriesKeyRef = useRef<string>('');
  const loadingMoreRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem('tv_ru_engine_mode', JSON.stringify(chartEngineMode));
    } catch {}
  }, [chartEngineMode]);

  useEffect(() => {
    try {
      localStorage.setItem('tv_ru_pine_layers', JSON.stringify(pineLayers));
    } catch {}
  }, [pineLayers]);

  const reloadCandles = useCallback(async () => {
    const sym = activePane.symbol;
    const iv = activePane.interval;
    const reqKey = `${sym}|${iv}|${Date.now()}`;
    activeSeriesKeyRef.current = reqKey;
    loadingMoreRef.current = false;
    setCandlesLoading(true);
    setCandlesLoadingMore(false);
    setCandlesHasMore(true);
    try {
      const fallbackP = quotes[sym]?.close || SYMBOL_LOOKUP[sym]?.fallbackPrice || 100;
      const data = await fetchCandlesSmart(sym, iv, fallbackP);
      if (activeSeriesKeyRef.current !== reqKey) return;
      const initialBars = Array.isArray(data.candles) ? mergeCandlesHistory(data.candles, []) : [];
      setCandles(initialBars);
      setCandlesSource(data.source || '');
      setCandlesHasMore(Boolean(data.hasMore) && initialBars.length > 0);
      setBarReplayIndex(null);
    } catch {
      // keep existing candles on transient error
    } finally {
      if (activeSeriesKeyRef.current === reqKey) {
        setCandlesLoading(false);
      }
    }
  }, [activePane.symbol, activePane.interval]);

  const loadMoreCandles = useCallback(async (): Promise<number> => {
    if (loadingMoreRef.current || !candlesHasMore) return 0;
    const current = candlesRef.current;
    if (!current.length || current.length >= 25_000) {
      if (current.length >= 25_000) setCandlesHasMore(false);
      return 0;
    }

    const sym = activePane.symbol;
    const iv = activePane.interval;
    const capturedKey = activeSeriesKeyRef.current;
    const oldestTime = current[0].time;

    loadingMoreRef.current = true;
    setCandlesLoadingMore(true);
    try {
      const fallbackP = quotes[sym]?.close || SYMBOL_LOOKUP[sym]?.fallbackPrice || 100;
      const data = await fetchCandlesSmart(sym, iv, fallbackP, oldestTime);
      if (activeSeriesKeyRef.current !== capturedKey) return 0;

      const older = Array.isArray(data.candles)
        ? data.candles.filter((c) => c.time < oldestTime)
        : [];

      if (!older.length) {
        setCandlesHasMore(false);
        return 0;
      }

      const prevFirst = candlesRef.current[0]?.time ?? oldestTime;
      const trulyOlder = older.filter((c) => c.time < prevFirst);
      const addedCount = trulyOlder.length;

      if (addedCount === 0) {
        setCandlesHasMore(false);
        return 0;
      }

      setCandles((prev) => mergeCandlesHistory(trulyOlder, prev));
      if (data.source) setCandlesSource(data.source);
      if (!data.hasMore) {
        setCandlesHasMore(false);
      }
      return addedCount;
    } catch {
      return 0;
    } finally {
      loadingMoreRef.current = false;
      if (activeSeriesKeyRef.current === capturedKey) {
        setCandlesLoadingMore(false);
      }
    }
  }, [activePane.symbol, activePane.interval, candlesHasMore]);

  const appendLiveBar = useCallback((bar: OHLCVCandle) => {
    if (!Number.isFinite(bar.time) || !Number.isFinite(bar.close) || bar.close <= 0) return;
    setCandles((prev) => {
      if (!prev.length) return [bar];
      const last = prev[prev.length - 1];
      if (bar.time === last.time) {
        const next = prev.slice();
        next[next.length - 1] = {
          ...last,
          high: Math.max(last.high, bar.high),
          low: Math.min(last.low, bar.low),
          close: bar.close,
          volume: Math.max(last.volume || 0, bar.volume || 0),
        };
        return next;
      }
      if (bar.time > last.time) {
        return [...prev, bar];
      }
      return prev;
    });
  }, []);

  useEffect(() => {
    if (urlState.pathname === '/chart' || chartEngineMode === 'pine') {
      reloadCandles();
    }
  }, [urlState.pathname, chartEngineMode, reloadCandles]);

  const visibleCandles = useMemo(() => {
    if (barReplayIndex === null || barReplayIndex >= candles.length) return candles;
    return candles.slice(0, Math.max(20, barReplayIndex));
  }, [candles, barReplayIndex]);

  const pineResults = useMemo(() => {
    const out: Record<string, PineExecutionResult> = {};
    for (const layer of pineLayers) {
      out[layer.id] = executePineScript(layer.code, visibleCandles, {
        symbol: activePane.symbol,
        interval: activePane.interval,
        inputOverrides: layer.inputOverrides,
      });
    }
    return out;
  }, [pineLayers, visibleCandles, activePane.symbol, activePane.interval]);

  const addPineLayer = useCallback(
    (name: string, code: string, savedScriptId?: string) => {
      const id = `pine-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const next: PineScriptLayer = {
        id,
        name,
        code,
        visible: true,
        inputOverrides: {},
        savedScriptId,
      };
      setPineLayers((prev) => [...prev, next]);
      setActivePineLayerId(id);
      setChartEngineMode('pine');
      pushToast('Скрипт Pine добавлен на график', name, 'success');
      return id;
    },
    [pushToast]
  );

  const updatePineLayerCode = useCallback((id: string, code: string, name?: string) => {
    setPineLayers((prev) =>
      prev.map((l) => (l.id === id ? { ...l, code, name: name ?? l.name } : l))
    );
  }, []);

  const togglePineLayerVisible = useCallback((id: string) => {
    setPineLayers((prev) => prev.map((l) => (l.id === id ? { ...l, visible: !l.visible } : l)));
  }, []);

  const removePineLayer = useCallback(
    (id: string) => {
      setPineLayers((prev) => {
        const filtered = prev.filter((l) => l.id !== id);
        if (activePineLayerId === id && filtered.length) {
          setActivePineLayerId(filtered[0].id);
        }
        return filtered;
      });
      if (pineSettingsLayerId === id) setPineSettingsLayerId(null);
    },
    [activePineLayerId, pineSettingsLayerId]
  );

  const reorderPineLayer = useCallback((id: string, direction: 'up' | 'down') => {
    setPineLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      if (idx < 0) return prev;
      const target = direction === 'up' ? idx - 1 : idx + 1;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }, []);

  const duplicatePineLayer = useCallback(
    (id: string) => {
      const src = pineLayers.find((l) => l.id === id);
      if (!src) return;
      const newId = `pine-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const copy: PineScriptLayer = {
        ...src,
        id: newId,
        name: `${src.name} (копия)`,
        inputOverrides: { ...src.inputOverrides },
      };
      setPineLayers((prev) => [...prev, copy]);
      setActivePineLayerId(newId);
      pushToast('Слой индикатора клонирован', copy.name, 'info');
    },
    [pineLayers, pushToast]
  );

  // Personal Saved Scripts Library ("Мои скрипты")
  const [savedScripts, setSavedScripts] = useState<SavedPineScript[]>(() =>
    loadLS<SavedPineScript[]>('tv_ru_saved_scripts', [
      {
        id: 'my-default-1',
        name: 'Моя стратегия EMA + RSI',
        code: PINE_LAB_TEMPLATES[0].code,
        scriptType: 'strategy',
        updatedAt: Date.now(),
      },
      {
        id: 'my-default-2',
        name: 'Мой осциллятор RSI Pro',
        code: PINE_LAB_TEMPLATES[3].code,
        scriptType: 'indicator',
        updatedAt: Date.now() - 3600_000,
      },
    ])
  );

  useEffect(() => {
    try {
      localStorage.setItem('tv_ru_saved_scripts', JSON.stringify(savedScripts));
    } catch {}
  }, [savedScripts]);

  const saveScriptToLibrary = useCallback(
    (name: string, code: string, existingId?: string): SavedPineScript => {
      const detectedType: 'indicator' | 'strategy' = /\bstrategy\s*\(/.test(code)
        ? 'strategy'
        : 'indicator';
      const cleanName = name.trim() || 'Мой скрипт Pine v6';
      const now = Date.now();
      let savedObj: SavedPineScript = {
        id: existingId || `my-${now}-${Math.random().toString(36).slice(2, 5)}`,
        name: cleanName,
        code,
        scriptType: detectedType,
        updatedAt: now,
      };
      setSavedScripts((prev) => {
        const exists = existingId && prev.some((s) => s.id === existingId);
        if (exists) {
          return prev.map((s) => (s.id === existingId ? savedObj : s));
        }
        return [savedObj, ...prev];
      });
      pushToast('Скрипт сохранён в «Мои скрипты»', cleanName, 'success');
      return savedObj;
    },
    [pushToast]
  );

  const createBlankScript = useCallback(
    (type: 'indicator' | 'strategy') => {
      const idx = savedScripts.length + 1;
      const name =
        type === 'strategy' ? `Новая стратегия #${idx}` : `Новый индикатор #${idx}`;
      const code =
        type === 'strategy'
          ? `//@version=6
strategy("${name}", overlay=true, initial_capital=100000, default_qty_type=strategy.percent_of_equity, default_qty_value=20, commission_value=0.05)

fastLen = input.int(10, "Быстрая EMA", minval=2, maxval=100)
slowLen = input.int(26, "Медленная EMA", minval=5, maxval=200)

fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)

if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.entry("Short", strategy.short)

plot(fast, "EMA Быстрая", color=#2962ff, linewidth=2)
plot(slow, "EMA Медленная", color=#ff9800, linewidth=2)`
          : `//@version=6
indicator("${name}", overlay=true)

len = input.int(20, "Период EMA", minval=2, maxval=200)
src = input.source(close, "Источник цены")

ma = ta.ema(src, len)
plot(ma, "Моя EMA", color=#2962ff, linewidth=2)`;

      const saved = saveScriptToLibrary(name, code);
      addPineLayer(saved.name, saved.code, saved.id);
    },
    [savedScripts.length, saveScriptToLibrary, addPineLayer]
  );

  const renameSavedScript = useCallback((id: string, name: string) => {
    const clean = name.trim();
    if (!clean) return;
    setSavedScripts((prev) =>
      prev.map((s) => (s.id === id ? { ...s, name: clean, updatedAt: Date.now() } : s))
    );
    setPineLayers((prev) =>
      prev.map((l) => (l.savedScriptId === id ? { ...l, name: clean } : l))
    );
  }, []);

  const duplicateSavedScript = useCallback(
    (id: string) => {
      const src = savedScripts.find((s) => s.id === id);
      if (!src) return;
      saveScriptToLibrary(`${src.name} (копия)`, src.code);
    },
    [savedScripts, saveScriptToLibrary]
  );

  const deleteSavedScript = useCallback(
    (id: string) => {
      setSavedScripts((prev) => prev.filter((s) => s.id !== id));
      pushToast('Скрипт удалён из библиотеки', undefined, 'info');
    },
    [pushToast]
  );

  const setPineInputOverride = useCallback((layerId: string, inputId: string, value: any) => {
    setPineLayers((prev) =>
      prev.map((l) =>
        l.id === layerId
          ? { ...l, inputOverrides: { ...l.inputOverrides, [inputId]: value } }
          : l
      )
    );
  }, []);

  const setPineInputOverridesBatch = useCallback(
    (layerId: string, overrides: Record<string, any>) => {
      setPineLayers((prev) =>
        prev.map((l) =>
          l.id === layerId
            ? { ...l, inputOverrides: { ...l.inputOverrides, ...overrides } }
            : l
        )
      );
    },
    []
  );

  const resetPineInputOverrides = useCallback((layerId: string) => {
    setPineLayers((prev) =>
      prev.map((l) => (l.id === layerId ? { ...l, inputOverrides: {} } : l))
    );
  }, []);

  const commitPineInputsToCode = useCallback(
    (layerId: string) => {
      const layer = pineLayers.find((l) => l.id === layerId);
      const res = pineResults[layerId];
      if (!layer || !res) return;
      const updated = applyInputsToPineCode(layer.code, res.inputs, layer.inputOverrides);
      setPineLayers((prev) =>
        prev.map((l) => (l.id === layerId ? { ...l, code: updated, inputOverrides: {} } : l))
      );
      pushToast(
        'Параметры записаны в код Pine Script',
        'Код обновлён и готов к копированию в официальный TradingView',
        'success'
      );
    },
    [pineLayers, pineResults, pushToast]
  );

  const openScriptInPineLab = useCallback(
    (name: string, code: string, symbol?: string) => {
      const existing = pineLayers.find((l) => l.name === name);
      if (existing) {
        setActivePineLayerId(existing.id);
      } else {
        const id = `pine-${Date.now()}`;
        setPineLayers((prev) => [
          ...prev,
          { id, name, code, visible: true, inputOverrides: {} },
        ]);
        setActivePineLayerId(id);
      }
      setChartEngineMode('pine');
      if (symbol) {
        openChart(symbol);
      } else {
        navigate('/chart');
      }
      pushToast('Открыто в Pine Studio', name, 'info');
    },
    [pineLayers, openChart, navigate, pushToast]
  );

  // Global Browser AI Bridge (`window.TradingViewAI` + `window.postMessage`)
  // Allows AI agents, browser extensions, and external scripts to connect directly even on GitHub Pages
  useEffect(() => {
    const checkKey = (apiKey: string, requiredScope?: AiApiScope) => {
      const clean = String(apiKey || '').trim().replace(/^Bearer\s+/i, '');
      const found = aiApiKeys.find((k) => k.key === clean);
      if (!found) return { ok: false as const, status: 401, error: 'Invalid API key' };
      if (!found.active) return { ok: false as const, status: 403, error: 'API key disabled' };
      if (found.expiresAt && Date.now() > new Date(found.expiresAt).getTime()) {
        return { ok: false as const, status: 403, error: 'API key expired' };
      }
      if (requiredScope && !found.scopes.includes(requiredScope)) {
        return { ok: false as const, status: 403, error: `Missing scope: ${requiredScope}` };
      }
      return { ok: true as const, key: found };
    };

    const bridge = {
      version: '1.0.0',
      getOpenApiSchema: () => buildOpenApiSpec(),
      status: (apiKey: string) => {
        const auth = checkKey(apiKey);
        if (!auth.ok) return auth;
        return {
          ok: true,
          status: 200,
          keyName: auth.key.name,
          scopes: auth.key.scopes,
          rateLimitPerMin: auth.key.rateLimitPerMin,
          savedScriptsCount: savedScripts.length,
          activeChartLayers: pineLayers.length,
        };
      },
      verifyIndicator: async (apiKey: string, request: AiVerifyIndicatorRequest) => {
        return runAiIndicatorVerify(apiKey, request, 'browser-bridge');
      },
      listScripts: (apiKey: string) => {
        const auth = checkKey(apiKey, 'scripts:read');
        if (!auth.ok) return auth;
        return {
          ok: true,
          status: 200,
          savedScripts,
          activeChartLayers: pineLayers.map((l) => ({
            id: l.id,
            name: l.name,
            visible: l.visible,
            code: l.code,
          })),
        };
      },
      saveScript: (apiKey: string, payload: { name: string; code: string; existingId?: string }) => {
        const auth = checkKey(apiKey, 'scripts:write');
        if (!auth.ok) return auth;
        if (!payload?.name || !payload?.code) {
          return { ok: false, status: 400, error: 'name and code are required' };
        }
        const saved = saveScriptToLibrary(payload.name, payload.code, payload.existingId);
        return { ok: true, status: 200, script: saved };
      },
    };

    (window as any).TradingViewAI = bridge;

    const onMessage = async (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || typeof msg !== 'object' || msg.type !== 'TVRU_AI_REQUEST') return;
      if (!event.origin || event.origin === 'null') return;
      const { requestId, apiKey, action, payload } = msg;
      if (typeof action !== 'string' || (requestId !== undefined && (typeof requestId !== 'string' || requestId.length > 128))) {
        return;
      }
      let result: any = { ok: false, status: 400, error: 'Unknown action' };
      try {
        if (action === 'status') result = bridge.status(String(apiKey || ''));
        else if (action === 'verifyIndicator') result = await bridge.verifyIndicator(String(apiKey || ''), payload && typeof payload === 'object' ? payload : {});
        else if (action === 'listScripts') result = bridge.listScripts(String(apiKey || ''));
        else if (action === 'saveScript') result = bridge.saveScript(String(apiKey || ''), payload && typeof payload === 'object' ? payload : {});
        else if (action === 'openapi') result = bridge.getOpenApiSchema();
      } catch (err: any) {
        result = { ok: false, status: 500, error: err?.message || 'Internal error' };
      }
      if (event.source && 'postMessage' in event.source) {
        (event.source as Window).postMessage(
          { type: 'TVRU_AI_RESPONSE', requestId, data: result },
          event.origin
        );
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [aiApiKeys, savedScripts, pineLayers, runAiIndicatorVerify, saveScriptToLibrary]);

  return (
    <AppContext.Provider
      value={{
        pathname: urlState.pathname,
        searchParams,
        navigate,
        openChart,
        openSymbolPage,
        theme,
        toggleTheme,
        setTheme,
        quotes,
        getPrice,
        refreshQuotes,
        updateLiveQuote,
        chartLayout,
        setChartLayout,
        chartPanes,
        activePaneIndex,
        setActivePaneIndex,
        activePane,
        updateActivePane,
        addStudyToActivePane,
        removeStudyFromActivePane,
        chartEngineMode,
        setChartEngineMode,
        candles,
        visibleCandles,
        candlesSource,
        candlesLoading,
        candlesLoadingMore,
        candlesHasMore,
        reloadCandles,
        loadMoreCandles,
        appendLiveBar,
        barReplayIndex,
        setBarReplayIndex,
        pineLayers,
        activePineLayerId,
        setActivePineLayerId,
        pineResults,
        addPineLayer,
        updatePineLayerCode,
        togglePineLayerVisible,
        removePineLayer,
        reorderPineLayer,
        duplicatePineLayer,
        setPineInputOverride,
        setPineInputOverridesBatch,
        resetPineInputOverrides,
        commitPineInputsToCode,
        openScriptInPineLab,
        pineSettingsLayerId,
        setPineSettingsLayerId,
        savedScripts,
        saveScriptToLibrary,
        createBlankScript,
        renameSavedScript,
        duplicateSavedScript,
        deleteSavedScript,
        watchlists,
        activeWatchlistId,
        setActiveWatchlistId,
        addSymbolToWatchlist,
        removeSymbolFromWatchlist,
        cycleSymbolFlag,
        createWatchlist,
        alerts,
        addAlert,
        deleteAlert,
        toggleAlert,
        paperBalance,
        paperPositions,
        paperOrders,
        placePaperOrder,
        closePaperPosition,
        cancelPaperOrder,
        resetPaperAccount,
        ideas,
        toggleIdeaLike,
        addIdeaComment,
        publishIdea,
        accounts,
        pendingGrants,
        user,
        isAdmin,
        loginWithCredentials,
        registerAccount,
        loginDemo,
        logout,
        updateProfile,
        changePassword,
        adminCreateUser,
        adminUpdateUser,
        adminDeleteUser,
        adminGrantSubscription,
        adminRevokePendingGrant,
        aiApiKeys,
        aiLogs,
        createAiApiKey,
        toggleAiApiKey,
        deleteAiApiKey,
        runAiIndicatorVerify,
        clearAiLogs,
        searchOpen,
        setSearchOpen,
        searchTargetMode,
        openSearchModal,
        authOpen,
        setAuthOpen,
        publishIdeaOpen,
        setPublishIdeaOpen,
        selectedIdea,
        setSelectedIdea,
        toasts,
        pushToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
