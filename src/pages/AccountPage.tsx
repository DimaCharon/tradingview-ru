import React, { useState, useMemo } from 'react';
import {
  Crown,
  KeyRound,
  Shield,
  Users,
  User as UserIcon,
  Copy,
  Check,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  Power,
  Play,
  Bot,
  Terminal,
  Download,
  CheckCircle2,
  AlertTriangle,
  LogOut,
  LineChart,
  RefreshCw,
  Code2,
  Lock,
  Server,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { PRICING_PLANS } from '../data/brokers';
import { PINE_LAB_TEMPLATES } from '../engine/pine/templates';
import {
  AccountRole,
  AiApiScope,
  AiVerifyIndicatorResponse,
  SubscriptionPlan,
} from '../types/market';
import {
  ALL_AI_SCOPES,
  buildAiToolSchema,
  buildArenaPrompt,
  buildOpenApiSpec,
  getApiBaseUrl,
  getCustomAiBackendUrl,
  setCustomAiBackendUrl,
} from '../utils/aiBridge';

type AccountTab = 'profile' | 'security' | 'ai-api' | 'users';
type SnippetTab = 'arena-prompt' | 'curl' | 'python' | 'openapi' | 'tool-schema' | 'browser-bridge';

const AVATAR_COLORS = ['#2962ff', '#089981', '#7e57c2', '#f57c00', '#e91e63', '#00acc1'];

export const AccountPage: React.FC = () => {
  const {
    user,
    isAdmin,
    accounts,
    pendingGrants,
    navigate,
    setAuthOpen,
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
    savedScripts,
    pineLayers,
    alerts,
    watchlists,
    openScriptInPineLab,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<AccountTab>(() => (isAdmin ? 'ai-api' : 'profile'));

  // Profile edit state
  const [editName, setEditName] = useState(user.username);
  const [editBio, setEditBio] = useState(user.bio || '');
  const [editColor, setEditColor] = useState(user.avatarColor || '#2962ff');
  const [profileErr, setProfileErr] = useState('');

  // Security password change state
  const [curPass, setCurPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [passErr, setPassErr] = useState('');

  // New API Key form
  const [keyName, setKeyName] = useState('');
  const [keyScopes, setKeyScopes] = useState<AiApiScope[]>([
    'pine:validate',
    'pine:backtest',
    'scripts:read',
    'scripts:write',
    'market:read',
  ]);
  const [keyRateLimit, setKeyRateLimit] = useState(60);
  const [keyExpiresDays, setKeyExpiresDays] = useState<number>(0);
  const [revealedKeyIds, setRevealedKeyIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // AI Playground state
  const [selectedKeyId, setSelectedKeyId] = useState<string>(aiApiKeys[0]?.id || '');
  const [testSymbol, setTestSymbol] = useState('FX:EURGBP');
  const [testInterval, setTestInterval] = useState('5');
  const [testAutoFix, setTestAutoFix] = useState(true);
  const [testCode, setTestCode] = useState(PINE_LAB_TEMPLATES[0].code);
  const [testRunning, setTestRunning] = useState(false);
  const [testResult, setTestResult] = useState<AiVerifyIndicatorResponse | null>(null);
  const [snippetTab, setSnippetTab] = useState<SnippetTab>('arena-prompt');

  // Remote AI Backend Server URL (for Render / Hugging Face Spaces / Railway / VPS)
  const [backendUrlInput, setBackendUrlInput] = useState<string>(() => getCustomAiBackendUrl());
  const [backendCheckState, setBackendCheckState] = useState<{
    checking: boolean;
    ok?: boolean;
    message?: string;
  }>({ checking: false });

  // Admin Create User + Grant Subscription by ID/Email state
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPass, setNewUserPass] = useState('');
  const [newUserRole, setNewUserRole] = useState<AccountRole>('user');
  const [newUserPlan, setNewUserPlan] = useState<SubscriptionPlan>('Basic');
  const [adminUserErr, setAdminUserErr] = useState('');
  const [grantTarget, setGrantTarget] = useState('');
  const [grantPlan, setGrantPlan] = useState<SubscriptionPlan>('Premium');
  const [grantNote, setGrantNote] = useState('');
  const [grantFeedback, setGrantFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const activeSelectedKey = useMemo(
    () => aiApiKeys.find((k) => k.id === selectedKeyId) || aiApiKeys[0] || null,
    [aiApiKeys, selectedKeyId]
  );

  const planInfo = useMemo(
    () => PRICING_PLANS.find((p) => p.name === user.plan) || PRICING_PLANS[0],
    [user.plan]
  );

  const copyText = (text: string, id: string, toastTitle = 'Скопировано в буфер обмена') => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    pushToast(toastTitle, undefined, 'success');
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  };

  if (!user.loggedIn) {
    return (
      <div className="max-w-[540px] mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#2962ff]/12 text-[#2962ff] mx-auto flex items-center justify-center">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-bold">Войдите в свой аккаунт</h1>
        <p className="text-sm text-[#6a6d78] dark:text-[#787b86]">
          Личный кабинет, управление подпиской и админ-панель выпуска API-ключей для ИИ доступны после авторизации.
        </p>
        <button
          onClick={() => setAuthOpen(true)}
          className="px-6 py-2.5 rounded-full bg-[#2962ff] hover:bg-[#1e53e5] text-white text-sm font-semibold"
        >
          Войти или зарегистрироваться
        </button>
      </div>
    );
  }

  const baseUrl = backendUrlInput.trim().replace(/\/+$/, '') || getApiBaseUrl();
  const sampleKey = activeSelectedKey?.key || 'tvru_ai_live_YOUR_API_KEY';

  const arenaPromptSnippet = buildArenaPrompt(baseUrl, sampleKey, testSymbol, testInterval);

  const curlSnippet = `# 1. Проверка синтаксиса + бэктест + винрейт сигналов (экспирация 1/3/5 свечей)
curl -X POST "${baseUrl}/api/v1/ai/indicators/verify" \\
  -H "Authorization: Bearer ${sampleKey}" \\
  -H "Content-Type: application/json" \\
  -d '{
    "symbol": "${testSymbol}",
    "interval": "${testInterval}",
    "bars": 1500,
    "expiryBars": [1, 3, 5],
    "autoFix": true,
    "code": "//@version=6\\nindicator(\\"AI Check EMA\\", overlay=true)\\nema20 = ta.ema(close, 20)\\nplot(ema20, color=#2962ff)"
  }'

# 2. Массовый тест сразу на нескольких парах (batch-test)
curl -X POST "${baseUrl}/api/v1/ai/indicators/batch-test" \\
  -H "Authorization: Bearer ${sampleKey}" \\
  -H "Content-Type: application/json" \\
  -d '{"code":"//@version=6\\n...","bars":1000,"targets":[{"symbol":"FX:EURGBP","interval":"5"},{"symbol":"FX:USDJPY","interval":"5"},{"symbol":"BINANCE:BTCUSDT","interval":"15"}]}'`;

  const pythonSnippet = `import requests

BASE_URL = "${baseUrl}"
HEADERS = {"Authorization": "Bearer ${sampleKey}"}

pine_code = """//@version=6
strategy("AI EMA Cross", overlay=true)
fastLen = input.int(9, "Fast")
slowLen = input.int(21, "Slow")
fast = ta.ema(close, fastLen)
slow = ta.ema(close, slowLen)
if ta.crossover(fast, slow)
    strategy.entry("Long", strategy.long)
if ta.crossunder(fast, slow)
    strategy.close("Long")
plot(fast, color=#2962ff)
plot(slow, color=#ff9800)
"""

# 1) Проверка + бэктест на 1500 реальных свечах
report = requests.post(
    f"{BASE_URL}/api/v1/ai/indicators/verify",
    headers=HEADERS,
    json={"code": pine_code, "symbol": "${testSymbol}", "interval": "${testInterval}", "bars": 1500, "expiryBars": [1, 3, 5], "autoFix": True},
    timeout=30,
).json()
print("TV Compatible:", report["validation"]["compatibleWithTradingView"])
print("Signals:", report.get("signals", {}).get("expiryStats"))
print("Backtest:", report.get("backtest"))

# 2) Оптимизация параметров (до 40 комбинаций)
opt = requests.post(
    f"{BASE_URL}/api/v1/ai/indicators/optimize",
    headers=HEADERS,
    json={"code": pine_code, "symbol": "${testSymbol}", "interval": "${testInterval}", "bars": 1000, "metric": "profitFactor", "paramGrid": {"fastLen": [7, 9, 12], "slowLen": [21, 26, 34]}},
    timeout=60,
).json()
print("Best params:", opt.get("best"))`;

  const openApiSnippet = JSON.stringify(buildOpenApiSpec(baseUrl), null, 2);
  const toolSchemaSnippet = JSON.stringify(buildAiToolSchema(), null, 2);

  const browserBridgeSnippet = `// Прямое подключение ИИ-агента / расширения прямо к живому сайту (работает и на GitHub Pages!)
const report = await window.TradingViewAI.verifyIndicator("${sampleKey}", {
  symbol: "${testSymbol}",
  interval: "${testInterval}",
  autoFix: true,
  code: \`//@version=6
indicator("AI Check RSI", overlay=false)
r = ta.rsi(close, 14)
plot(r, "RSI", color=#7e57c2)\`
});
console.log(report);`;

  const activeSnippetText =
    snippetTab === 'arena-prompt'
      ? arenaPromptSnippet
      : snippetTab === 'curl'
      ? curlSnippet
      : snippetTab === 'python'
      ? pythonSnippet
      : snippetTab === 'openapi'
      ? openApiSnippet
      : snippetTab === 'tool-schema'
      ? toolSchemaSnippet
      : browserBridgeSnippet;

  const handleSaveBackendUrl = () => {
    const clean = setCustomAiBackendUrl(backendUrlInput);
    setBackendUrlInput(clean);
    pushToast(
      clean ? 'URL AI-сервера сохранён' : 'URL сброшен на текущий домен',
      clean || getApiBaseUrl(),
      'success'
    );
  };

  const handleCheckBackend = async () => {
    const target = baseUrl.replace(/\/+$/, '');
    setBackendCheckState({ checking: true });
    try {
      const resp = await fetch(`${target}/api/v1/ai/status`, {
        headers: { Authorization: `Bearer ${sampleKey}` },
      });
      const data = await resp.json().catch(() => null);
      if (resp.ok && data?.ok) {
        setBackendCheckState({
          checking: false,
          ok: true,
          message: `Сервер онлайн (API v${data.apiVersion || '2.0'} · Pine Engine: ${data.engineReady ? 'OK' : 'OFF'} · Ключ: ${data.keyName})`,
        });
      } else {
        setBackendCheckState({
          checking: false,
          ok: false,
          message: `HTTP ${resp.status}: ${data?.error || 'Сервер не принял ключ (проверьте AI_API_KEYS на сервере)'}`,
        });
      }
    } catch {
      setBackendCheckState({
        checking: false,
        ok: false,
        message: 'Сервер недоступен по HTTP (на GitHub Pages требуется развернуть backend на Render / HF Spaces / VPS).',
      });
    }
  };

  const handleIssueKey = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createAiApiKey({
      name: keyName.trim() || `AI Agent #${aiApiKeys.length + 1}`,
      scopes: keyScopes,
      rateLimitPerMin: keyRateLimit,
      expiresInDays: keyExpiresDays > 0 ? keyExpiresDays : undefined,
    });
    if (created) {
      setKeyName('');
      setSelectedKeyId(created.id);
      setRevealedKeyIds((prev) => ({ ...prev, [created.id]: true }));
    }
  };

  const handleRunPlayground = async () => {
    if (!activeSelectedKey) {
      pushToast('Сначала выпустите API-ключ', undefined, 'danger');
      return;
    }
    setTestRunning(true);
    try {
      const res = await runAiIndicatorVerify(
        activeSelectedKey.key,
        {
          code: testCode,
          symbol: testSymbol,
          interval: testInterval,
          autoFix: testAutoFix,
        },
        'playground'
      );
      setTestResult(res);
      pushToast(
        res.ok ? 'ИИ-проверка завершена успешно' : 'Проверка выявила ошибки',
        res.ok
          ? `Свечей: ${res.candlesCount} · ${res.execTimeMs} мс`
          : res.error || 'Проверьте отчёт ниже',
        res.ok ? 'success' : 'danger'
      );
    } finally {
      setTestRunning(false);
    }
  };

  const downloadOpenApi = () => {
    const blob = new Blob([openApiSnippet], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tradingview-ru-ai-openapi.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-[1360px] mx-auto px-3 sm:px-6 py-5 sm:py-8 space-y-6">
      {/* Top Account Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#131722] via-[#1b2236] to-[#131722] text-white p-5 sm:p-6 border border-[#2a2e39] shadow-xl">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center text-xl font-bold text-white shrink-0 shadow-lg ring-2 ring-white/20"
              style={{ backgroundColor: user.avatarColor || '#2962ff' }}
            >
              {user.username.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold truncate">{user.username}</h1>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-gradient-to-r from-[#ff9800] to-[#ff5722] text-white shadow">
                    <Crown className="w-3.5 h-3.5" /> ADMIN
                  </span>
                )}
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#2962ff] text-white">
                  {user.plan} {user.plan === 'Premium' ? '· Макс. подписка' : ''}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-[#9598a1] mt-0.5">
                <span className="truncate">{user.email}</span>
                <button
                  type="button"
                  onClick={() => copyText(user.id, 'my-uid', 'Ваш ID пользователя скопирован')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 font-mono text-[11px] text-[#d1d4dc]"
                  title="Нажмите, чтобы скопировать ваш ID пользователя"
                >
                  ID: {user.id}
                  {copiedId === 'my-uid' ? <Check className="w-3 h-3 text-[#089981]" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
              {user.bio && <div className="text-xs text-[#d1d4dc] mt-1 line-clamp-1">{user.bio}</div>}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => navigate('/chart')}
              className="h-9 px-4 rounded-xl bg-[#2962ff] hover:bg-[#1e53e5] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <LineChart className="w-4 h-4" /> Суперграфики Pine
            </button>
            <button
              onClick={() => setAuthOpen(true)}
              className="h-9 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold"
            >
              Сменить аккаунт
            </button>
            <button
              onClick={logout}
              className="h-9 px-3.5 rounded-xl bg-[#f23645]/20 hover:bg-[#f23645]/30 text-[#ff8a93] text-xs font-semibold flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" /> Выйти
            </button>
          </div>
        </div>

        {/* Account Quick Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-5 pt-4 border-t border-white/10 text-xs">
          <div className="p-2.5 rounded-xl bg-white/5">
            <div className="text-[#9598a1] text-[11px]">Мои скрипты Pine</div>
            <div className="text-lg font-bold tabular-nums">{savedScripts.length}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-white/5">
            <div className="text-[#9598a1] text-[11px]">Слоёв на графике</div>
            <div className="text-lg font-bold tabular-nums">{pineLayers.length}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-white/5">
            <div className="text-[#9598a1] text-[11px]">
              {isAdmin ? 'Выпущено ИИ API-ключей' : 'Активных оповещений'}
            </div>
            <div className="text-lg font-bold tabular-nums">
              {isAdmin ? aiApiKeys.length : alerts.filter((a) => a.active).length}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-white/5">
            <div className="text-[#9598a1] text-[11px]">
              {isAdmin ? 'Проверок ИИ / Аккаунтов' : 'Списков котировок'}
            </div>
            <div className="text-lg font-bold tabular-nums">
              {isAdmin ? `${aiLogs.length} / ${accounts.length}` : watchlists.length}
            </div>
          </div>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto tv-hide-scrollbar pb-1 border-b border-[#e0e3eb] dark:border-[#2a2e39]">
        {isAdmin && <button onClick={() => navigate('/binary')} className="px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-semibold text-emerald-500 border-b-2 border-emerald-500 flex items-center gap-2 whitespace-nowrap"><Bot className="w-4 h-4" />Бинарные опционы · AI Lab</button>}
        {[
          { id: 'profile' as AccountTab, label: 'Профиль и подписка', icon: <UserIcon className="w-4 h-4" /> },
          { id: 'security' as AccountTab, label: 'Безопасность', icon: <Shield className="w-4 h-4" /> },
          ...(isAdmin
            ? [
                {
                  id: 'ai-api' as AccountTab,
                  label: `API для ИИ (${aiApiKeys.length})`,
                  icon: <Bot className="w-4 h-4" />,
                },
                {
                  id: 'users' as AccountTab,
                  label: `Пользователи (${accounts.length})`,
                  icon: <Users className="w-4 h-4" />,
                },
              ]
            : []),
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-colors border-b-2 ${
              tab === t.id
                ? 'border-[#2962ff] text-[#2962ff] bg-[#2962ff]/5'
                : 'border-transparent text-[#6a6d78] dark:text-[#787b86] hover:text-[#131722] dark:hover:text-white'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: PROFILE & SUBSCRIPTION ==================== */}
      {tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 space-y-4">
            <h2 className="text-base font-bold">Настройки профиля</h2>
            {profileErr && (
              <div className="p-2.5 rounded-lg bg-[#f23645]/10 text-[#f23645] text-xs">{profileErr}</div>
            )}
            <div className="space-y-3 text-sm">
              <div>
                <label className="block text-xs text-[#787b86] mb-1">Имя пользователя</label>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] outline-none focus:border-[#2962ff]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#787b86] mb-1">О себе</label>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  placeholder="Алгоритмический трейдер, Pine Script v6..."
                  className="w-full p-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] outline-none focus:border-[#2962ff] resize-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#787b86] mb-1.5">Цвет аватара</label>
                <div className="flex items-center gap-2">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setEditColor(c)}
                      className={`w-7 h-7 rounded-full transition-transform ${
                        editColor === c ? 'scale-110 ring-2 ring-offset-2 ring-[#2962ff]' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                onClick={() => {
                  setProfileErr('');
                  const res = updateProfile({ username: editName, bio: editBio, avatarColor: editColor });
                  if (!res.ok) setProfileErr(res.error || 'Ошибка');
                }}
                className="px-5 py-2.5 rounded-xl bg-[#2962ff] hover:bg-[#1e53e5] text-white text-xs font-semibold"
              >
                Сохранить профиль
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-[#787b86]">Активная подписка</div>
                <div className="text-xl font-bold flex items-center gap-2 mt-0.5">
                  {planInfo.name}
                  {isAdmin && (
                    <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#089981]/15 text-[#089981] font-semibold">
                      Максимальный план
                    </span>
                  )}
                </div>
              </div>
              <Crown className="w-7 h-7 text-[#ff9800]" />
            </div>
            <p className="text-xs text-[#787b86]">{planInfo.tagline}</p>
            <ul className="space-y-2 text-xs">
              {planInfo.features.map((f) => (
                <li key={f} className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#089981] shrink-0" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <button
              onClick={() => navigate('/pricing')}
              className="w-full py-2.5 rounded-xl border border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff] text-xs font-semibold transition-colors"
            >
              Посмотреть все тарифы
            </button>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: SECURITY ==================== */}
      {tab === 'security' && (
        <div className="max-w-[560px] rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 space-y-4">
          <h2 className="text-base font-bold flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#2962ff]" /> Смена пароля аккаунта
          </h2>
          {passErr && (
            <div className="p-2.5 rounded-lg bg-[#f23645]/10 text-[#f23645] text-xs">{passErr}</div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPassErr('');
              if (newPass !== confirmPass) {
                setPassErr('Новый пароль и подтверждение не совпадают.');
                return;
              }
              const res = changePassword(curPass, newPass);
              if (!res.ok) setPassErr(res.error || 'Ошибка смены пароля');
              else {
                setCurPass('');
                setNewPass('');
                setConfirmPass('');
              }
            }}
            className="space-y-3 text-sm"
          >
            <div>
              <label className="block text-xs text-[#787b86] mb-1">Текущий пароль</label>
              <input
                type="password"
                value={curPass}
                onChange={(e) => setCurPass(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] outline-none focus:border-[#2962ff]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#787b86] mb-1">Новый пароль (мин. 6 символов)</label>
              <input
                type="password"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] outline-none focus:border-[#2962ff]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#787b86] mb-1">Подтвердите новый пароль</label>
              <input
                type="password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                required
                className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] outline-none focus:border-[#2962ff]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#2962ff] hover:bg-[#1e53e5] text-white text-xs font-semibold"
            >
              Обновить пароль
            </button>
          </form>
        </div>
      )}

      {/* ==================== TAB 3: ADMIN AI API KEYS & INDICATOR VERIFICATION ==================== */}
      {tab === 'ai-api' && isAdmin && (
        <div className="space-y-6">
          {/* Quick Connect Card for Arena.ai / ChatGPT / Render Cloud Backend */}
          <div className="rounded-2xl bg-gradient-to-br from-[#2962ff]/10 via-white to-[#089981]/8 dark:from-[#2962ff]/15 dark:via-[#1e222d] dark:to-[#089981]/10 border border-[#2962ff]/30 p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 max-w-2xl">
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-[#2962ff]" />
                  Подключение Arena.ai / ChatGPT / Claude к тестированию индикаторов
                </h2>
                <p className="text-xs text-[#6a6d78] dark:text-[#b2b5be]">
                  Внешний ИИ умеет сам вызывать <code className="font-mono text-[#2962ff]">/api/v1/ai/indicators/verify</code>,{' '}
                  <code className="font-mono text-[#2962ff]">/batch-test</code> (до 12 пар сразу) и{' '}
                  <code className="font-mono text-[#2962ff]">/optimize</code> (подбор параметров) на до 3000 реальных свечей.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  copyText(
                    arenaPromptSnippet,
                    'arena-quick-prompt',
                    'Готовый промпт для Arena.ai / ChatGPT скопирован!'
                  )
                }
                className="px-4 py-2 rounded-xl bg-[#2962ff] hover:bg-[#1e53e5] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                {copiedId === 'arena-quick-prompt' ? (
                  <Check className="w-4 h-4" />
                ) : (
                  <Copy className="w-4 h-4" />
                )}
                Скопировать промпт для Arena.ai / ChatGPT
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-end">
              <div className="lg:col-span-7">
                <label className="block text-[11px] font-semibold text-[#6a6d78] dark:text-[#b2b5be] mb-1 flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-[#2962ff]" />
                  URL вашего облачного AI-сервера (Render / Hugging Face Spaces / VPS)
                </label>
                <div className="flex gap-2">
                  <input
                    value={backendUrlInput}
                    onChange={(e) => setBackendUrlInput(e.target.value)}
                    placeholder="https://tradingview-ru-ai-api.onrender.com (оставьте пустым для текущего домена)"
                    className="flex-1 h-9 px-3 rounded-lg bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-xs font-mono outline-none focus:border-[#2962ff]"
                  />
                  <button
                    type="button"
                    onClick={handleSaveBackendUrl}
                    className="h-9 px-3.5 rounded-lg bg-[#131722] dark:bg-[#2a2e39] hover:opacity-90 text-white text-xs font-semibold whitespace-nowrap"
                  >
                    Сохранить
                  </button>
                  <button
                    type="button"
                    onClick={handleCheckBackend}
                    disabled={backendCheckState.checking}
                    className="h-9 px-3.5 rounded-lg bg-[#089981] hover:bg-[#067a67] disabled:opacity-60 text-white text-xs font-semibold flex items-center gap-1 whitespace-nowrap"
                  >
                    {backendCheckState.checking ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    Проверить
                  </button>
                </div>
                {backendCheckState.message && (
                  <div
                    className={`mt-1.5 text-[11px] font-medium flex items-center gap-1.5 ${
                      backendCheckState.ok ? 'text-[#089981]' : 'text-[#f23645]'
                    }`}
                  >
                    {backendCheckState.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{backendCheckState.message}</span>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 text-[11px] rounded-xl bg-white/80 dark:bg-[#131722]/90 border border-[#e0e3eb] dark:border-[#2a2e39] p-2.5 leading-relaxed">
                <div className="font-bold text-[#131722] dark:text-[#d1d4dc] mb-0.5">
                  Как запустить свой REST API за 2 минуты (бесплатно):
                </div>
                <ol className="list-decimal list-inside space-y-0.5 text-[#6a6d78] dark:text-[#9ea4b2]">
                  <li>
                    Подключите репо <code className="font-mono">DimaCharon/tradingview-ru</code> на{' '}
                    <strong>Render.com</strong> (файл <code className="font-mono">render.yaml</code> уже в репо) или{' '}
                    <strong>HF Spaces</strong> (Docker).
                  </li>
                  <li>
                    В Environment Variables добавьте <code className="font-mono text-[#2962ff]">AI_API_KEYS</code> = ваш ключ ниже.
                  </li>
                  <li>Вставьте выданный HTTPS URL в поле слева и скопируйте промпт в Arena.ai!</li>
                </ol>
              </div>
            </div>
          </div>

          {/* Top Row: Issue Key Form + Keys List */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Issue New API Key */}
            <form
              onSubmit={handleIssueKey}
              className="lg:col-span-5 rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 space-y-4"
            >
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#2962ff]" />
                  Выпустить API-ключ для ИИ
                </h2>
                <p className="text-xs text-[#787b86] mt-0.5">
                  Подключайте ChatGPT, Claude, Python-агентов или браузерные расширения для автоматической проверки индикаторов Pine Script® v6.
                </p>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Название интеграции / ИИ-агента</label>
                  <input
                    value={keyName}
                    onChange={(e) => setKeyName(e.target.value)}
                    placeholder="Например: Claude Pine Auditor или GPT-4o Bot"
                    className="w-full h-9 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] outline-none focus:border-[#2962ff]"
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1.5">Права доступа (Scopes)</label>
                  <div className="space-y-1.5">
                    {ALL_AI_SCOPES.map((sc) => {
                      const checked = keyScopes.includes(sc.id);
                      return (
                        <label
                          key={sc.id}
                          className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                            checked
                              ? 'border-[#2962ff]/40 bg-[#2962ff]/5'
                              : 'border-[#e0e3eb] dark:border-[#2a2e39]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setKeyScopes((prev) =>
                                prev.includes(sc.id)
                                  ? prev.filter((x) => x !== sc.id)
                                  : [...prev, sc.id]
                              )
                            }
                            className="mt-0.5 accent-[#2962ff]"
                          />
                          <div className="min-w-0">
                            <div className="font-mono font-bold text-[11px]">{sc.label}</div>
                            <div className="text-[11px] text-[#787b86]">{sc.desc}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-semibold mb-1">Лимит запросов / мин</label>
                    <select
                      value={keyRateLimit}
                      onChange={(e) => setKeyRateLimit(Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                    >
                      <option value={30}>30 req/min</option>
                      <option value={60}>60 req/min</option>
                      <option value={120}>120 req/min</option>
                      <option value={300}>300 req/min</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Срок действия</label>
                    <select
                      value={keyExpiresDays}
                      onChange={(e) => setKeyExpiresDays(Number(e.target.value))}
                      className="w-full h-9 px-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                    >
                      <option value={0}>Бессрочный</option>
                      <option value={30}>30 дней</option>
                      <option value={90}>90 дней</option>
                      <option value={365}>1 год</option>
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full h-10 rounded-xl bg-[#2962ff] hover:bg-[#1e53e5] text-white font-semibold flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Выпустить API-ключ
                </button>
              </div>
            </form>

            {/* Issued Keys List */}
            <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 flex flex-col">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold">Выпущенные API-ключи ({aiApiKeys.length})</h2>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#089981]/12 text-[#089981] font-semibold">
                  Bearer Auth · v1
                </span>
              </div>

              <div className="space-y-3 flex-1 overflow-y-auto max-h-[440px]">
                {aiApiKeys.map((k) => {
                  const revealed = Boolean(revealedKeyIds[k.id]);
                  const isSel = activeSelectedKey?.id === k.id;
                  return (
                    <div
                      key={k.id}
                      onClick={() => setSelectedKeyId(k.id)}
                      className={`p-3.5 rounded-xl border transition-colors cursor-pointer ${
                        isSel
                          ? 'border-[#2962ff] bg-[#2962ff]/5'
                          : 'border-[#e0e3eb] dark:border-[#2a2e39] bg-[#f8f9fd] dark:bg-[#181c27]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              k.active ? 'bg-[#089981]' : 'bg-[#f23645]'
                            }`}
                          />
                          <span className="font-bold text-sm truncate">{k.name}</span>
                          {!k.active && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#f23645]/15 text-[#f23645] font-semibold">
                              Приостановлен
                            </span>
                          )}
                        </div>
                        <div
                          className="flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() =>
                              setRevealedKeyIds((p) => ({ ...p, [k.id]: !p[k.id] }))
                            }
                            className="p-1.5 rounded-lg hover:bg-[#e0e3eb] dark:hover:bg-[#2a2e39] text-[#787b86]"
                            title={revealed ? 'Скрыть ключ' : 'Показать ключ'}
                          >
                            {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                          <button
                            onClick={() => copyText(k.key, k.id, 'API-ключ скопирован')}
                            className="p-1.5 rounded-lg hover:bg-[#e0e3eb] dark:hover:bg-[#2a2e39] text-[#2962ff]"
                            title="Копировать ключ"
                          >
                            {copiedId === k.id ? (
                              <Check className="w-4 h-4 text-[#089981]" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            onClick={() => toggleAiApiKey(k.id)}
                            className={`p-1.5 rounded-lg hover:bg-[#e0e3eb] dark:hover:bg-[#2a2e39] ${
                              k.active ? 'text-[#089981]' : 'text-[#787b86]'
                            }`}
                            title={k.active ? 'Приостановить ключ' : 'Включить ключ'}
                          >
                            <Power className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => deleteAiApiKey(k.id)}
                            className="p-1.5 rounded-lg hover:bg-[#f23645]/15 text-[#787b86] hover:text-[#f23645]"
                            title="Отозвать и удалить"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2 font-mono text-[11px] px-2.5 py-1.5 rounded-lg bg-[#131722] text-[#d1d4dc] break-all select-all">
                        {revealed ? k.key : k.prefix}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap gap-1">
                          {k.scopes.map((sc) => (
                            <span
                              key={sc}
                              className="px-1.5 py-0.5 rounded bg-[#2962ff]/12 text-[#2962ff] font-mono text-[10px]"
                            >
                              {sc}
                            </span>
                          ))}
                        </div>
                        <div className="text-[#787b86] tabular-nums">
                          Запросов: <strong>{k.requestCount}</strong> · {k.rateLimitPerMin}/мин
                        </div>
                      </div>
                    </div>
                  );
                })}
                {aiApiKeys.length === 0 && (
                  <div className="py-10 text-center text-xs text-[#787b86]">
                    Выпустите первый API-ключ слева, чтобы подключить ИИ к проверке индикаторов.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Interactive AI Indicator Verification Playground */}
          <div className="rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Bot className="w-5 h-5 text-[#2962ff]" />
                  Песочница ИИ-проверки индикаторов (Live POST /api/v1/ai/indicators/verify)
                </h2>
                <p className="text-xs text-[#787b86] mt-0.5">
                  Проверьте, как ИИ вызывает API с вашим ключом: реальный парсинг Pine v6, проверка совместимости с TradingView и бэктест на живых свечах.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value=""
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v.startsWith('my:')) {
                      const sc = savedScripts.find((s) => s.id === v.slice(3));
                      if (sc) setTestCode(sc.code);
                    } else if (v.startsWith('tpl:')) {
                      const tpl = PINE_LAB_TEMPLATES.find((t) => t.id === v.slice(4));
                      if (tpl) setTestCode(tpl.code);
                    }
                  }}
                  className="h-8 px-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-xs"
                >
                  <option value="">Загрузить скрипт для теста…</option>
                  {savedScripts.length > 0 && (
                    <optgroup label="Мои скрипты">
                      {savedScripts.map((s) => (
                        <option key={s.id} value={`my:${s.id}`}>
                          ★ {s.name}
                        </option>
                      ))}
                    </optgroup>
                  )}
                  <optgroup label="Шаблоны Pine v6">
                    {PINE_LAB_TEMPLATES.map((t) => (
                      <option key={t.id} value={`tpl:${t.id}`}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
              <div>
                <label className="block text-[#787b86] mb-1">API-ключ (Bearer)</label>
                <select
                  value={activeSelectedKey?.id || ''}
                  onChange={(e) => setSelectedKeyId(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                >
                  {aiApiKeys.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name} {!k.active ? '(откл.)' : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[#787b86] mb-1">Инструмент (Свечи Live)</label>
                <select
                  value={testSymbol}
                  onChange={(e) => setTestSymbol(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                >
                  <option value="FX:EURGBP">FX:EURGBP (Forex Live)</option>
                  <option value="FX:USDJPY">FX:USDJPY (Forex Live)</option>
                  <option value="FX:EURUSD">FX:EURUSD (Forex Live)</option>
                  <option value="BINANCE:BTCUSDT">BINANCE:BTCUSDT (Crypto Live)</option>
                  <option value="BINANCE:ETHUSDT">BINANCE:ETHUSDT (Crypto Live)</option>
                  <option value="OANDA:XAUUSD">OANDA:XAUUSD (Gold Live)</option>
                  <option value="RUS:SBER">RUS:SBER (MOEX Live)</option>
                  <option value="RUS:GAZP">RUS:GAZP (MOEX Live)</option>
                  <option value="NASDAQ:AAPL">NASDAQ:AAPL (US Stocks)</option>
                </select>
              </div>
              <div>
                <label className="block text-[#787b86] mb-1">Таймфрейм</label>
                <select
                  value={testInterval}
                  onChange={(e) => setTestInterval(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                >
                  <option value="1">1 минута</option>
                  <option value="5">5 минут</option>
                  <option value="15">15 минут</option>
                  <option value="60">1 час</option>
                  <option value="240">4 часа</option>
                  <option value="D">1 день</option>
                </select>
              </div>
              <div className="flex flex-col justify-end">
                <button
                  onClick={handleRunPlayground}
                  disabled={testRunning}
                  className="h-9 px-4 rounded-lg bg-[#089981] hover:bg-[#067a67] disabled:opacity-60 text-white font-semibold flex items-center justify-center gap-1.5"
                >
                  {testRunning ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current" />
                  )}
                  Проверить через API
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Pine Code Input */}
              <div className="flex flex-col">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-[#2962ff]" /> Код индикатора / стратегии Pine Script®
                  </span>
                  <label className="flex items-center gap-1.5 text-[11px] text-[#787b86] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={testAutoFix}
                      onChange={(e) => setTestAutoFix(e.target.checked)}
                      className="accent-[#2962ff]"
                    />
                    autoFix для TradingView v6
                  </label>
                </div>
                <textarea
                  value={testCode}
                  onChange={(e) => setTestCode(e.target.value)}
                  spellCheck={false}
                  rows={12}
                  className="w-full flex-1 p-3 rounded-xl bg-[#131722] text-[#d1d4dc] font-mono text-[12px] leading-5 border border-[#2a2e39] outline-none focus:border-[#2962ff] resize-y"
                />
              </div>

              {/* JSON API Response */}
              <div className="flex flex-col">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold">Ответ API (JSON)</span>
                  {testResult && (
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                          testResult.ok
                            ? 'bg-[#089981]/15 text-[#089981]'
                            : 'bg-[#f23645]/15 text-[#f23645]'
                        }`}
                      >
                        HTTP {testResult.status} · {testResult.ok ? 'OK' : 'ERROR'}
                      </span>
                      {testResult.ok && (
                        <button
                          onClick={() =>
                            openScriptInPineLab(
                              testResult.script?.title || 'AI Verified Script',
                              testResult.validation?.autoFixedCode || testCode,
                              testSymbol
                            )
                          }
                          className="text-[11px] text-[#2962ff] font-semibold hover:underline"
                        >
                          Открыть на графике →
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {testResult?.backtest && (
                  <div className="grid grid-cols-4 gap-1.5 mb-2 text-[11px]">
                    <div className="p-2 rounded-lg bg-[#f8f9fd] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]">
                      <div className="text-[#787b86]">Прибыль</div>
                      <div
                        className={`font-bold tabular-nums ${
                          testResult.backtest.netProfitPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                        }`}
                      >
                        {testResult.backtest.netProfitPct >= 0 ? '+' : ''}
                        {testResult.backtest.netProfitPct.toFixed(2)}%
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#f8f9fd] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]">
                      <div className="text-[#787b86]">Винрейт</div>
                      <div className="font-bold tabular-nums">
                        {testResult.backtest.winRatePct.toFixed(1)}%
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#f8f9fd] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]">
                      <div className="text-[#787b86]">PF</div>
                      <div className="font-bold tabular-nums">
                        {testResult.backtest.profitFactor.toFixed(2)}
                      </div>
                    </div>
                    <div className="p-2 rounded-lg bg-[#f8f9fd] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]">
                      <div className="text-[#787b86]">Сделок</div>
                      <div className="font-bold tabular-nums">{testResult.backtest.totalTrades}</div>
                    </div>
                  </div>
                )}

                <pre className="w-full flex-1 min-h-[220px] max-h-[300px] overflow-auto p-3 rounded-xl bg-[#0e121b] text-[#c3e88d] font-mono text-[11px] leading-5 border border-[#2a2e39]">
                  {testResult
                    ? JSON.stringify(testResult, null, 2)
                    : '// Нажмите «Проверить через API», чтобы увидеть полный JSON-отчёт проверки индикатора'}
                </pre>
              </div>
            </div>
          </div>

          {/* AI Connection Docs: cURL / Python / OpenAPI / Tool Schema / Browser Bridge */}
          <div className="rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#2962ff]" />
                Подключение ИИ-моделей к сайту (cURL, Python, GPT Actions, Claude Tool, JS Bridge)
              </h2>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => copyText(activeSnippetText, 'snippet', 'Код интеграции скопирован')}
                  className="px-3 py-1.5 rounded-lg bg-[#2962ff] text-white text-xs font-semibold flex items-center gap-1"
                >
                  {copiedId === 'snippet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  Копировать
                </button>
                <button
                  onClick={downloadOpenApi}
                  className="px-3 py-1.5 rounded-lg bg-[#f0f3fa] dark:bg-[#2a2e39] text-xs font-semibold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> openapi.json
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto tv-hide-scrollbar">
              {[
                { id: 'arena-prompt' as SnippetTab, label: '✨ Промпт для Arena.ai / ChatGPT' },
                { id: 'curl' as SnippetTab, label: 'cURL (REST API v2)' },
                { id: 'python' as SnippetTab, label: 'Python (Verify + Optimize)' },
                { id: 'openapi' as SnippetTab, label: 'OpenAPI 3.1 (GPT Actions)' },
                { id: 'tool-schema' as SnippetTab, label: 'OpenAI / Claude Tool JSON' },
                { id: 'browser-bridge' as SnippetTab, label: 'Browser JS Bridge (GitHub Pages)' },
              ].map((st) => (
                <button
                  key={st.id}
                  onClick={() => setSnippetTab(st.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                    snippetTab === st.id
                      ? 'bg-[#2962ff]/15 text-[#2962ff]'
                      : 'bg-[#f0f3fa] dark:bg-[#131722] text-[#787b86]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <pre className="p-3.5 rounded-xl bg-[#0e121b] text-[#d1d4dc] font-mono text-[11px] leading-5 overflow-x-auto max-h-[300px] border border-[#2a2e39]">
              {activeSnippetText}
            </pre>
          </div>

          {/* Audit Log */}
          <div className="rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Журнал проверок ИИ ({aiLogs.length})</h2>
              {aiLogs.length > 0 && (
                <button
                  onClick={clearAiLogs}
                  className="text-xs text-[#f23645] hover:underline font-semibold"
                >
                  Очистить журнал
                </button>
              )}
            </div>
            {aiLogs.length === 0 ? (
              <div className="text-xs text-[#787b86] py-6 text-center">
                Запросов от ИИ пока нет. Запустите проверку в песочнице выше или отправьте POST-запрос.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] text-xs tabular-nums">
                  <thead className="text-[#787b86] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                    <tr>
                      <th className="py-2 text-left">Время</th>
                      <th className="py-2 text-left">Ключ ИИ</th>
                      <th className="py-2 text-left">Индикатор</th>
                      <th className="py-2 text-left">Инструмент</th>
                      <th className="py-2 text-left">Статус</th>
                      <th className="py-2 text-right">Бэктест</th>
                      <th className="py-2 text-right">Время мс</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aiLogs.map((l) => (
                      <tr
                        key={l.id}
                        className="border-b border-[#e0e3eb]/50 dark:border-[#2a2e39]/50"
                      >
                        <td className="py-2 text-[#787b86]">
                          {new Date(l.timestamp).toLocaleTimeString('ru-RU')}
                        </td>
                        <td className="py-2 font-semibold">{l.keyName}</td>
                        <td className="py-2">{l.scriptTitle}</td>
                        <td className="py-2 font-mono text-[11px]">
                          {l.symbol} · {l.interval}
                        </td>
                        <td className="py-2">
                          {l.ok && l.compatibleWithTV ? (
                            <span className="inline-flex items-center gap-1 text-[#089981] font-semibold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> TV OK
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#f23645] font-semibold">
                              <AlertTriangle className="w-3.5 h-3.5" /> Ошибок: {l.errorsCount}
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-right font-semibold">
                          {l.netProfitPct !== undefined ? (
                            <span className={l.netProfitPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>
                              {l.netProfitPct >= 0 ? '+' : ''}
                              {l.netProfitPct.toFixed(2)}% ({l.totalTrades} сд.)
                            </span>
                          ) : (
                            <span className="text-[#787b86]">Индикатор</span>
                          )}
                        </td>
                        <td className="py-2 text-right text-[#787b86]">{l.execTimeMs} мс</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: ADMIN USERS & SUBSCRIPTION GRANTS ==================== */}
      {tab === 'users' && isAdmin && (
        <div className="space-y-5">
          {/* Grant Subscription by User ID or Email */}
          <div className="rounded-2xl bg-white dark:bg-[#1e222d] border border-[#2962ff]/35 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold flex items-center gap-2">
                  <Crown className="w-4 h-4 text-[#ff9800]" />
                  Выдать подписку по ID пользователя или Email
                </h2>
                <p className="text-xs text-[#787b86] mt-0.5">
                  Если пользователь уже зарегистрирован — подписка активируется мгновенно. Если указать ещё не зарегистрированный Email — подписка зарезервируется и включится автоматически сразу после регистрации.
                </p>
              </div>
            </div>

            {grantFeedback && (
              <div
                className={`p-2.5 rounded-lg text-xs border ${
                  grantFeedback.ok
                    ? 'bg-[#089981]/10 border-[#089981]/30 text-[#089981]'
                    : 'bg-[#f23645]/10 border-[#f23645]/30 text-[#f23645]'
                }`}
              >
                {grantFeedback.text}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = adminGrantSubscription(grantTarget, grantPlan, grantNote);
                setGrantFeedback({ ok: res.ok, text: res.message });
                if (res.ok) {
                  setGrantTarget('');
                  setGrantNote('');
                }
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 text-xs"
            >
              <input
                value={grantTarget}
                onChange={(e) => setGrantTarget(e.target.value)}
                placeholder="ID пользователя (acc-...) или Email (user@mail.ru)"
                required
                className="sm:col-span-5 h-9 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] outline-none focus:border-[#2962ff]"
              />
              <select
                value={grantPlan}
                onChange={(e) => setGrantPlan(e.target.value as SubscriptionPlan)}
                className="sm:col-span-2 h-9 px-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] font-semibold"
              >
                {PRICING_PLANS.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                value={grantNote}
                onChange={(e) => setGrantNote(e.target.value)}
                placeholder="Комментарий (необяз.)"
                className="sm:col-span-3 h-9 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] outline-none focus:border-[#2962ff]"
              />
              <button
                type="submit"
                className="sm:col-span-2 h-9 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white font-semibold"
              >
                Выдать
              </button>
            </form>

            {pendingGrants.length > 0 && (
              <div className="pt-2 border-t border-[#e0e3eb] dark:border-[#2a2e39] space-y-1.5">
                <div className="text-[11px] font-semibold text-[#787b86]">
                  Ожидают регистрации ({pendingGrants.length}):
                </div>
                <div className="flex flex-wrap gap-2">
                  {pendingGrants.map((g) => (
                    <div
                      key={g.id}
                      className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#2962ff]/10 text-xs"
                    >
                      <span className="font-mono">{g.email}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#2962ff] text-white text-[10px] font-bold">
                        {g.plan}
                      </span>
                      <button
                        type="button"
                        onClick={() => adminRevokePendingGrant(g.id)}
                        className="text-[#f23645] hover:opacity-80"
                        title="Отменить выдачу"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAdminUserErr('');
              const res = adminCreateUser({
                username: newUserName,
                email: newUserEmail,
                password: newUserPass,
                role: newUserRole,
                plan: newUserPlan,
              });
              if (!res.ok) setAdminUserErr(res.error || 'Ошибка');
              else {
                setNewUserName('');
                setNewUserEmail('');
                setNewUserPass('');
              }
            }}
            className="lg:col-span-4 rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 space-y-3 text-xs h-fit"
          >
            <h2 className="text-base font-bold">Создать аккаунт</h2>
            {adminUserErr && (
              <div className="p-2 rounded bg-[#f23645]/10 text-[#f23645]">{adminUserErr}</div>
            )}
            <input
              value={newUserName}
              onChange={(e) => setNewUserName(e.target.value)}
              placeholder="Имя пользователя"
              required
              className="w-full h-9 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
            />
            <input
              type="email"
              value={newUserEmail}
              onChange={(e) => setNewUserEmail(e.target.value)}
              placeholder="Email"
              required
              className="w-full h-9 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
            />
            <input
              type="password"
              value={newUserPass}
              onChange={(e) => setNewUserPass(e.target.value)}
              placeholder="Пароль (мин. 6 симв.)"
              required
              className="w-full h-9 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={newUserRole}
                onChange={(e) => setNewUserRole(e.target.value as AccountRole)}
                className="h-9 px-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
              >
                <option value="user">Пользователь</option>
                <option value="admin">Администратор</option>
              </select>
              <select
                value={newUserPlan}
                onChange={(e) => setNewUserPlan(e.target.value as SubscriptionPlan)}
                className="h-9 px-2.5 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
              >
                {PRICING_PLANS.map((p) => (
                  <option key={p.id} value={p.name}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="submit"
              className="w-full h-9 rounded-xl bg-[#2962ff] hover:bg-[#1e53e5] text-white font-semibold"
            >
              Создать пользователя
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-5 overflow-x-auto">
            <h2 className="text-base font-bold mb-3">Все аккаунты ({accounts.length})</h2>
            <table className="w-full min-w-[600px] text-xs">
              <thead className="text-[#787b86] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                <tr>
                  <th className="py-2 text-left">Аккаунт и ID</th>
                  <th className="py-2 text-left">Роль</th>
                  <th className="py-2 text-left">Подписка</th>
                  <th className="py-2 text-right">Действия</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((acc) => {
                  const isSelf = acc.id === user.id;
                  return (
                    <tr
                      key={acc.id}
                      className="border-b border-[#e0e3eb]/50 dark:border-[#2a2e39]/50"
                    >
                      <td className="py-2.5">
                        <div className="font-bold flex items-center gap-1.5">
                          {acc.username}
                          {isSelf && (
                            <span className="text-[10px] px-1.5 rounded bg-[#2962ff]/15 text-[#2962ff]">
                              Вы
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[#787b86]">{acc.email}</div>
                        <button
                          type="button"
                          onClick={() => copyText(acc.id, acc.id, 'ID пользователя скопирован')}
                          className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-[#2962ff] hover:underline"
                        >
                          {acc.id}
                          {copiedId === acc.id ? <Check className="w-3 h-3 text-[#089981]" /> : <Copy className="w-3 h-3" />}
                        </button>
                      </td>
                      <td className="py-2.5">
                        <select
                          disabled={isSelf}
                          value={acc.role}
                          onChange={(e) =>
                            adminUpdateUser(acc.id, { role: e.target.value as AccountRole })
                          }
                          className="h-8 px-2 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] disabled:opacity-60"
                        >
                          <option value="user">user</option>
                          <option value="admin">admin</option>
                        </select>
                      </td>
                      <td className="py-2.5">
                        <select
                          value={acc.plan}
                          onChange={(e) =>
                            adminUpdateUser(acc.id, { plan: e.target.value as SubscriptionPlan })
                          }
                          className="h-8 px-2 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                        >
                          {PRICING_PLANS.map((p) => (
                            <option key={p.id} value={p.name}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 text-right">
                        {!isSelf && (
                          <button
                            onClick={() => adminDeleteUser(acc.id)}
                            className="p-1.5 rounded hover:bg-[#f23645]/15 text-[#787b86] hover:text-[#f23645]"
                            title="Удалить аккаунт"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        </div>
      )}
    </div>
  );
};
