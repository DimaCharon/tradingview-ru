import {
  AiApiKey,
  AiApiScope,
  AiVerificationLog,
  AiVerifyIndicatorRequest,
  AiVerifyIndicatorResponse,
  UserAccount,
} from '../types/market';
import { executePineScript } from '../engine/pine/runtime';
import { autoFixPineForTradingView } from '../engine/pine/validator';
import { fetchCandlesSmart, isStaticHosting } from './clientData';

export const ALL_AI_SCOPES: { id: AiApiScope; label: string; desc: string }[] = [
  {
    id: 'pine:validate',
    label: 'pine:validate',
    desc: 'Проверка синтаксиса Pine Script® v5/v6 и совместимости с TradingView',
  },
  {
    id: 'pine:backtest',
    label: 'pine:backtest',
    desc: 'Запуск индикатора и бэктеста стратегии на реальных свечах OHLCV',
  },
  {
    id: 'scripts:read',
    label: 'scripts:read',
    desc: 'Чтение библиотеки «Мои скрипты» и активных индикаторов',
  },
  {
    id: 'scripts:write',
    label: 'scripts:write',
    desc: 'Сохранение проверенных или исправленных ИИ индикаторов',
  },
  {
    id: 'market:read',
    label: 'market:read',
    desc: 'Получение рыночных котировок и исторических свечей',
  },
];

// Deterministic salted hash (fast, zero-dependency, synchronous, works identically on HTTP & HTTPS)
export function hashPassword(password: string, salt = 'tvru_auth_v1'): string {
  const str = `${salt}::${password}::tradingview-ru`;
  let h1 = 0xdeadbeef ^ str.length;
  let h2 = 0x41c6ce57 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const p1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const p2 = (h2 >>> 0).toString(16).padStart(8, '0');
  // Second round mix for longer digest
  let h3 = 0x9e3779b9 ^ h1;
  let h4 = 0x85ebca6b ^ h2;
  for (let i = str.length - 1; i >= 0; i--) {
    const ch = str.charCodeAt(i);
    h3 = Math.imul(h3 ^ ch, 2246822519);
    h4 = Math.imul(h4 ^ ch, 3266489917);
  }
  const p3 = (h3 >>> 0).toString(16).padStart(8, '0');
  const p4 = (h4 >>> 0).toString(16).padStart(8, '0');
  return `tvhash_${p1}${p2}${p3}${p4}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  return hashPassword(password) === storedHash;
}

export function generateAiApiKey(): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(32);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let raw = '';
  for (let i = 0; i < bytes.length; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `tvru_ai_live_${raw}`;
}

export const DEFAULT_ADMIN_ID = 'acc-admin-dimacharon';

export function createDefaultAccounts(): UserAccount[] {
  const now = new Date().toISOString();
  return [
    {
      id: DEFAULT_ADMIN_ID,
      username: 'DimaCharon',
      email: 'admin@tradingview.ru',
      passwordHash: hashPassword('admin1234'),
      role: 'admin',
      plan: 'Premium', // Максимальная существующая подписка
      bio: 'Администратор платформы TradingView RU & Pine Script® v6 Studio',
      avatarColor: '#2962ff',
      createdAt: now,
      lastLoginAt: now,
    },
  ];
}

export function createDefaultAiKeys(): AiApiKey[] {
  const key = generateAiApiKey();
  return [
    {
      id: 'aikey-default-inspector',
      name: 'AI Indicator Auditor (Default)',
      key,
      prefix: `${key.slice(0, 18)}...${key.slice(-4)}`,
      scopes: ['pine:validate', 'pine:backtest', 'scripts:read', 'scripts:write', 'market:read'],
      active: true,
      createdBy: 'DimaCharon',
      createdAt: new Date().toISOString(),
      requestCount: 0,
      rateLimitPerMin: 60,
    },
  ];
}

export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return 'http://localhost:3000';
  if (isStaticHosting()) return window.location.origin + window.location.pathname.replace(/\/$/, '');
  return window.location.origin;
}

export function buildOpenApiSpec(baseUrl?: string) {
  const serverUrl = baseUrl || getApiBaseUrl();
  return {
    openapi: '3.1.0',
    info: {
      title: 'TradingView RU — AI Pine Script® Verification API',
      version: '1.0.0',
      description:
        'API для подключения ИИ-агентов (ChatGPT, Claude, Python-боты, MCP) к проверке, автоисправлению и бэктесту индикаторов/стратегий Pine Script® v5/v6 на реальных рыночных свечах.',
    },
    servers: [{ url: serverUrl }],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'API-ключ, выпущенный администратором (формат tvru_ai_live_...)',
        },
      },
    },
    security: [{ BearerAuth: [] }],
    paths: {
      '/api/v1/ai/status': {
        get: {
          operationId: 'getAiApiStatus',
          summary: 'Проверить статус API-ключа и доступные права (scopes)',
          responses: { '200': { description: 'Статус ключа и сервиса' } },
        },
      },
      '/api/v1/ai/indicators/verify': {
        post: {
          operationId: 'verifyPineIndicator',
          summary: 'Проверить индикатор или стратегию Pine Script® v5/v6 на реальных свечах',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['code'],
                  properties: {
                    code: { type: 'string', description: 'Исходный код Pine Script® v5/v6' },
                    symbol: {
                      type: 'string',
                      default: 'BINANCE:BTCUSDT',
                      description: 'Тикер (например BINANCE:BTCUSDT, RUS:SBER, NASDAQ:AAPL)',
                    },
                    interval: {
                      type: 'string',
                      default: '60',
                      description: 'Таймфрейм: 1, 5, 15, 30, 60, 240, D, W',
                    },
                    autoFix: {
                      type: 'boolean',
                      default: true,
                      description: 'Вернуть автоисправленный код для TradingView v6',
                    },
                    inputOverrides: {
                      type: 'object',
                      description: 'Переопределение параметров input.*()',
                    },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Отчёт проверки синтаксиса, совместимости и бэктеста' } },
        },
      },
      '/api/v1/ai/scripts': {
        get: {
          operationId: 'listSavedScripts',
          summary: 'Получить список сохранённых индикаторов («Мои скрипты»)',
          responses: { '200': { description: 'Массив скриптов' } },
        },
        post: {
          operationId: 'saveVerifiedScript',
          summary: 'Сохранить проверенный ИИ индикатор в библиотеку',
          requestBody: {
            required: true,
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  required: ['name', 'code'],
                  properties: {
                    name: { type: 'string' },
                    code: { type: 'string' },
                  },
                },
              },
            },
          },
          responses: { '200': { description: 'Скрипт сохранён' } },
        },
      },
    },
  };
}

export function buildAiToolSchema() {
  return {
    type: 'function',
    function: {
      name: 'verify_pine_indicator',
      description:
        'Компилирует и проверяет индикатор или стратегию Pine Script® v5/v6 на реальных рыночных свечах TradingView RU, проверяет совместимость с TradingView и возвращает метрики бэктеста.',
      parameters: {
        type: 'object',
        properties: {
          code: { type: 'string', description: 'Полный исходный код индикатора/стратегии на Pine Script®' },
          symbol: {
            type: 'string',
            description: 'Рыночный инструмент, например BINANCE:BTCUSDT, RUS:SBER, NASDAQ:AAPL',
            default: 'BINANCE:BTCUSDT',
          },
          interval: {
            type: 'string',
            enum: ['1', '5', '15', '30', '60', '240', 'D', 'W'],
            default: '60',
          },
          autoFix: { type: 'boolean', default: true },
        },
        required: ['code'],
      },
    },
  };
}

/**
 * Unified Indicator Verification Engine:
 * - Authenticates the issued AI API key + checks required scopes
 * - Uses real Express REST API `/api/v1/ai/indicators/verify` when backend is live
 * - Seamlessly executes locally with live Binance/MOEX candles on static GitHub Pages!
 */
export async function executeAiVerifyRequest(params: {
  apiKey: string;
  request: AiVerifyIndicatorRequest;
  issuedKeys: AiApiKey[];
  source: 'api-server' | 'browser-bridge' | 'playground';
}): Promise<{ response: AiVerifyIndicatorResponse; matchedKey?: AiApiKey; logEntry?: AiVerificationLog }> {
  const { apiKey, request, issuedKeys, source } = params;
  const cleanKey = String(apiKey || '').trim().replace(/^Bearer\s+/i, '');
  const matched = issuedKeys.find((k) => k.key === cleanKey);

  if (!matched) {
    return {
      response: {
        ok: false,
        status: 401,
        error: 'Недействительный API-ключ. Выпустите действующий ключ в Админ-панели → API для ИИ.',
        checkedAt: new Date().toISOString(),
        source,
      },
    };
  }
  if (!matched.active) {
    return {
      response: {
        ok: false,
        status: 403,
        error: `API-ключ «${matched.name}» приостановлен администратором.`,
        checkedAt: new Date().toISOString(),
        source,
      },
      matchedKey: matched,
    };
  }
  if (matched.expiresAt && Date.now() > new Date(matched.expiresAt).getTime()) {
    return {
      response: {
        ok: false,
        status: 403,
        error: `Срок действия API-ключа «${matched.name}» истёк.`,
        checkedAt: new Date().toISOString(),
        source,
      },
      matchedKey: matched,
    };
  }
  if (!matched.scopes.includes('pine:validate') && !matched.scopes.includes('pine:backtest')) {
    return {
      response: {
        ok: false,
        status: 403,
        error: 'У данного API-ключа нет прав pine:validate или pine:backtest.',
        checkedAt: new Date().toISOString(),
        source,
      },
      matchedKey: matched,
    };
  }
  if (!request.code || !request.code.trim()) {
    return {
      response: {
        ok: false,
        status: 400,
        error: 'Поле "code" (исходный код Pine Script®) обязательно.',
        checkedAt: new Date().toISOString(),
        source,
      },
      matchedKey: matched,
    };
  }

  const symbol = request.symbol || 'BINANCE:BTCUSDT';
  const interval = request.interval || '60';

  // Try real Express backend first when not on static hosting
  if (!isStaticHosting()) {
    try {
      const resp = await fetch('/api/v1/ai/indicators/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${cleanKey}`,
        },
        body: JSON.stringify({
          code: request.code,
          symbol,
          interval,
          inputOverrides: request.inputOverrides,
          autoFix: request.autoFix ?? true,
        }),
      });
      if (resp.ok) {
        const data = (await resp.json()) as AiVerifyIndicatorResponse;
        const logEntry: AiVerificationLog = {
          id: `ailog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          timestamp: data.checkedAt || new Date().toISOString(),
          keyId: matched.id,
          keyName: matched.name,
          endpoint: 'POST /api/v1/ai/indicators/verify',
          symbol,
          interval,
          scriptTitle: data.script?.title || 'Pine Script',
          ok: data.ok,
          compatibleWithTV: Boolean(data.validation?.compatibleWithTradingView),
          errorsCount: data.validation?.errorsCount ?? 0,
          warningsCount: data.validation?.warningsCount ?? 0,
          netProfitPct: data.backtest?.netProfitPct,
          winRatePct: data.backtest?.winRatePct,
          totalTrades: data.backtest?.totalTrades,
          execTimeMs: data.execTimeMs ?? 0,
          source: 'api-server',
        };
        return { response: { ...data, source: 'api-server' }, matchedKey: matched, logEntry };
      }
    } catch {
      // Fall through cleanly to local real Pine v6 engine + live CORS feeds
    }
  }

  // Local / GitHub Pages execution (100% live Binance/MOEX candles + exact same Pine v6 runtime)
  const canBacktest = matched.scopes.includes('pine:backtest');
  const candleResp = await fetchCandlesSmart(symbol, interval);
  const candles = candleResp.candles || [];
  const res = executePineScript(request.code, candles, {
    symbol,
    interval,
    inputOverrides: request.inputOverrides,
  });

  const errorsCount = res.validation.filter((v) => v.severity === 'error').length + (res.ok ? 0 : 1);
  const warningsCount = res.validation.filter((v) => v.severity === 'warning').length;
  const compatible = res.ok && errorsCount === 0;
  const autoFixedCode =
    request.autoFix && (errorsCount > 0 || warningsCount > 0)
      ? autoFixPineForTradingView(request.code)
      : undefined;

  const bt = canBacktest && res.backtest ? res.backtest : null;

  const response: AiVerifyIndicatorResponse = {
    ok: res.ok,
    status: res.ok ? 200 : 422,
    error: res.error,
    checkedAt: new Date().toISOString(),
    source,
    symbol,
    interval,
    candlesCount: candles.length,
    candlesSource: candleResp.source,
    script: {
      title: res.title,
      shorttitle: res.shorttitle,
      scriptType: res.scriptType,
      version: res.version,
      overlay: res.overlay,
      plotsCount: res.plots.length,
      markersCount: res.markers.length,
      inputsCount: res.inputs.length,
      inputs: res.inputs.map((i) => ({
        id: i.id,
        varName: i.varName,
        title: i.title,
        type: i.type,
        defval: i.defval,
      })),
    },
    validation: {
      compatibleWithTradingView: compatible,
      errorsCount,
      warningsCount,
      issues: res.validation,
      autoFixedCode,
    },
    backtest: bt
      ? {
          initialCapital: bt.initialCapital,
          finalEquity: bt.finalEquity,
          netProfit: bt.netProfit,
          netProfitPct: bt.netProfitPct,
          totalTrades: bt.totalTrades,
          winningTrades: bt.winningTrades,
          losingTrades: bt.losingTrades,
          winRatePct: bt.winRatePct,
          profitFactor: bt.profitFactor,
          maxDrawdownPct: bt.maxDrawdownPct,
          sharpeRatio: bt.sharpeRatio,
          buyAndHoldPct: bt.buyAndHoldPct,
          recentTrades: bt.trades.slice(-10),
        }
      : null,
    logs: res.logs,
    execTimeMs: Number(res.execTimeMs.toFixed(2)),
  };

  const logEntry: AiVerificationLog = {
    id: `ailog-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: response.checkedAt,
    keyId: matched.id,
    keyName: matched.name,
    endpoint: 'POST /api/v1/ai/indicators/verify',
    symbol,
    interval,
    scriptTitle: res.title || 'Pine Script',
    ok: res.ok,
    compatibleWithTV: compatible,
    errorsCount,
    warningsCount,
    netProfitPct: bt?.netProfitPct,
    winRatePct: bt?.winRatePct,
    totalTrades: bt?.totalTrades,
    execTimeMs: Number(res.execTimeMs.toFixed(2)),
    source,
  };

  return { response, matchedKey: matched, logEntry };
}
