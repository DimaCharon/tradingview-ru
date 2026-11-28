import React, { useState, useEffect, useMemo } from 'react';
import {
  ChevronUp,
  ChevronDown,
  Code2,
  BarChart2,
  SlidersHorizontal,
  Wallet,
  Play,
  RotateCcw,
  X,
  Plus,
  Copy,
  Download,
  Wand2,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  Save,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TradingViewWidget } from '../TradingViewWidget';
import { formatPrice, getShortTicker } from '../../utils/format';
import { PINE_LAB_TEMPLATES } from '../../engine/pine/templates';
import { executePineScript } from '../../engine/pine/runtime';
import { applyInputsToPineCode, autoFixPineForTradingView } from '../../engine/pine/validator';

export type BottomTab = 'trading' | 'pine' | 'tester' | 'screener';

interface BottomDrawerProps {
  requestedTab?: { tab: BottomTab; ts: number } | null;
}

interface OptimizationRow {
  params: Record<string, number>;
  netProfitPct: number;
  profitFactor: number;
  winRatePct: number;
  maxDrawdownPct: number;
  totalTrades: number;
  sharpeRatio: number;
}

function formatTsShort(unixSec: number): string {
  const d = new Date(unixSec * 1000);
  return d.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const BottomDrawer: React.FC<BottomDrawerProps> = ({ requestedTab }) => {
  const {
    theme,
    activePane,
    getPrice,
    paperBalance,
    paperPositions,
    paperOrders,
    placePaperOrder,
    closePaperPosition,
    cancelPaperOrder,
    resetPaperAccount,
    pushToast,
    setChartEngineMode,
    visibleCandles,
    pineLayers,
    activePineLayerId,
    setActivePineLayerId,
    pineResults,
    addPineLayer,
    updatePineLayerCode,
    setPineInputOverride,
    setPineInputOverridesBatch,
    resetPineInputOverrides,
    commitPineInputsToCode,
  } = useApp();

  const [expanded, setExpanded] = useState(true);
  const [tallMode, setTallMode] = useState(false);
  const [tab, setTab] = useState<BottomTab>('pine');
  const [tradeSubTab, setTradeSubTab] = useState<'positions' | 'orders'>('positions');
  const [pineInspectorTab, setPineInspectorTab] = useState<'inputs' | 'console'>('inputs');
  const [testerSubTab, setTesterSubTab] = useState<'overview' | 'trades' | 'optimizer'>('overview');

  // Respond to external requests from chart legend buttons
  useEffect(() => {
    if (requestedTab) {
      setTab(requestedTab.tab);
      setExpanded(true);
    }
  }, [requestedTab]);

  // Active Pine Layer + draft code sync
  const activeLayer = useMemo(
    () => pineLayers.find((l) => l.id === activePineLayerId) || pineLayers[0],
    [pineLayers, activePineLayerId]
  );
  const activeResult = activeLayer ? pineResults[activeLayer.id] : undefined;

  const [draftCode, setDraftCode] = useState<string>(activeLayer?.code || PINE_LAB_TEMPLATES[0].code);
  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (activeLayer) {
      setDraftCode(activeLayer.code);
      setIsDirty(false);
    }
  }, [activeLayer?.id, activeLayer?.code]);

  // Strategy Layer resolution (if user opens Strategy Tester while viewing RSI subpane, find nearest strategy)
  const strategyLayer = useMemo(() => {
    if (activeLayer && pineResults[activeLayer.id]?.backtest) return activeLayer;
    return pineLayers.find((l) => pineResults[l.id]?.backtest) || activeLayer;
  }, [activeLayer, pineLayers, pineResults]);
  const strategyResult = strategyLayer ? pineResults[strategyLayer.id] : undefined;
  const bt = strategyResult?.backtest;

  // Optimizer state
  const numericInputs = useMemo(
    () =>
      (strategyResult?.inputs || []).filter(
        (inp) => inp.type === 'int' || inp.type === 'float'
      ),
    [strategyResult]
  );
  const [optParam1, setOptParam1] = useState<string>('');
  const [optMin1, setOptMin1] = useState<string>('5');
  const [optMax1, setOptMax1] = useState<string>('21');
  const [optStep1, setOptStep1] = useState<string>('2');
  const [optParam2, setOptParam2] = useState<string>('');
  const [optMin2, setOptMin2] = useState<string>('15');
  const [optMax2, setOptMax2] = useState<string>('45');
  const [optStep2, setOptStep2] = useState<string>('5');
  const [optGoal, setOptGoal] = useState<'netProfitPct' | 'profitFactor' | 'sharpeRatio' | 'winRatePct'>(
    'netProfitPct'
  );
  const [optRows, setOptRows] = useState<OptimizationRow[]>([]);
  const [optMeta, setOptMeta] = useState<string>('');

  // Auto-seed optimizer dropdowns when strategy inputs change
  useEffect(() => {
    if (numericInputs.length > 0 && !numericInputs.some((i) => i.id === optParam1)) {
      const p1 = numericInputs[0];
      setOptParam1(p1.id);
      const base = Number(p1.defval) || 10;
      const step = p1.step ?? (p1.type === 'float' ? 0.5 : Math.max(1, Math.round(base * 0.2)));
      setOptMin1(String(Math.max(p1.minval ?? 1, Number((base - step * 3).toFixed(2)))));
      setOptMax1(String(Math.min(p1.maxval ?? base * 3, Number((base + step * 4).toFixed(2)))));
      setOptStep1(String(step));
    }
    if (numericInputs.length > 1 && optParam2 && !numericInputs.some((i) => i.id === optParam2)) {
      setOptParam2('');
    }
  }, [numericInputs, optParam1, optParam2]);

  const runGridOptimization = () => {
    if (!strategyLayer || !optParam1 || !visibleCandles.length) return;
    const t0 = performance.now();
    const min1 = Number(optMin1);
    const max1 = Number(optMax1);
    const step1 = Math.max(0.05, Number(optStep1));

    const vals1: number[] = [];
    for (let v = min1; v <= max1 + 1e-9 && vals1.length < 25; v += step1) {
      vals1.push(Number(v.toFixed(3)));
    }

    const vals2: number[] = [];
    if (optParam2 && optParam2 !== optParam1) {
      const min2 = Number(optMin2);
      const max2 = Number(optMax2);
      const step2 = Math.max(0.05, Number(optStep2));
      for (let v = min2; v <= max2 + 1e-9 && vals2.length < 10; v += step2) {
        vals2.push(Number(v.toFixed(3)));
      }
    }

    const combos: Record<string, number>[] = [];
    if (vals2.length > 0) {
      for (const v1 of vals1) {
        for (const v2 of vals2) {
          combos.push({ [optParam1]: v1, [optParam2]: v2 });
          if (combos.length >= 90) break;
        }
        if (combos.length >= 90) break;
      }
    } else {
      for (const v1 of vals1) combos.push({ [optParam1]: v1 });
    }

    const results: OptimizationRow[] = [];
    for (const c of combos) {
      const merged = { ...(strategyLayer.inputOverrides || {}), ...c };
      const res = executePineScript(strategyLayer.code, visibleCandles, {
        symbol: activePane.symbol,
        interval: activePane.interval,
        inputOverrides: merged,
      });
      if (res.ok && res.backtest) {
        results.push({
          params: c,
          netProfitPct: res.backtest.netProfitPct,
          profitFactor: res.backtest.profitFactor,
          winRatePct: res.backtest.winRatePct,
          maxDrawdownPct: res.backtest.maxDrawdownPct,
          totalTrades: res.backtest.totalTrades,
          sharpeRatio: res.backtest.sharpeRatio,
        });
      }
    }

    results.sort((a, b) => b[optGoal] - a[optGoal]);
    setOptRows(results.slice(0, 15));
    setOptMeta(
      `Протестировано ${results.length} комбинаций на ${visibleCandles.length} реальных свечах за ${(
        performance.now() - t0
      ).toFixed(0)} мс`
    );
    pushToast('Оптимизация завершена', `Проверено ${results.length} наборов параметров`, 'success');
  };

  // Order ticket state (Paper Trading)
  const [orderType, setOrderType] = useState<'market' | 'limit' | 'stop'>('market');
  const [qty, setQty] = useState('10');
  const [limitPrice, setLimitPrice] = useState('');
  const [sl, setSl] = useState('');
  const [tp, setTp] = useState('');

  const curPrice = getPrice(activePane.symbol);
  const totalUnrealizedPnl = paperPositions.reduce((sum, p) => {
    const pNow = getPrice(p.symbol);
    const diff = p.side === 'buy' ? pNow - p.entryPrice : p.entryPrice - pNow;
    return sum + diff * p.qty;
  }, 0);
  const equity = paperBalance + totalUnrealizedPnl;

  const openTab = (t: BottomTab) => {
    if (tab === t && expanded) {
      setExpanded(false);
    } else {
      setTab(t);
      setExpanded(true);
    }
  };

  const handleOrder = (side: 'buy' | 'sell') => {
    const q = Number(qty);
    if (!q || q <= 0) return;
    placePaperOrder({
      symbol: activePane.symbol,
      side,
      orderType,
      qty: q,
      limitPrice: limitPrice ? Number(limitPrice) : curPrice,
      stopLoss: sl ? Number(sl) : undefined,
      takeProfit: tp ? Number(tp) : undefined,
    });
  };

  const applyDraftToChart = () => {
    if (!activeLayer) return;
    updatePineLayerCode(activeLayer.id, draftCode);
    setChartEngineMode('pine');
    setIsDirty(false);
    pushToast('Код Pine применён к графику', `Свечей: ${visibleCandles.length}`, 'success');
  };

  const handleAutoFixV6 = () => {
    const fixed = autoFixPineForTradingView(draftCode);
    setDraftCode(fixed);
    setIsDirty(true);
    if (activeLayer) updatePineLayerCode(activeLayer.id, fixed);
    pushToast('Авто-конвертация в Pine v6 выполнена', 'Синтаксис обновлён для TradingView', 'success');
  };

  const copyForTradingView = () => {
    const finalCode =
      activeLayer && activeResult
        ? applyInputsToPineCode(draftCode, activeResult.inputs, activeLayer.inputOverrides)
        : draftCode;
    navigator.clipboard?.writeText(finalCode);
    pushToast(
      'Готово! Скопировано для TradingView',
      'Вставьте этот код в Pine Editor на ru.tradingview.com — он полностью совместим',
      'success'
    );
  };

  const downloadPineFile = () => {
    const finalCode =
      activeLayer && activeResult
        ? applyInputsToPineCode(draftCode, activeResult.inputs, activeLayer.inputOverrides)
        : draftCode;
    const blob = new Blob([finalCode], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(activeResult?.shorttitle || 'indicator').replace(/[^a-zA-Z0-9_-]/g, '_')}.pine`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Real Equity Curve SVG points
  const eqPoints = useMemo(() => {
    if (!bt || bt.equityCurve.length < 2) return null;
    const arr = bt.equityCurve;
    const minEq = Math.min(...arr.map((p) => p.equity));
    const maxEq = Math.max(...arr.map((p) => p.equity));
    const span = Math.max(1, maxEq - minEq);
    const step = Math.max(1, Math.floor(arr.length / 180));
    const sampled = arr.filter((_, idx) => idx % step === 0 || idx === arr.length - 1);
    const line = sampled
      .map((p, i) => {
        const x = (i / Math.max(1, sampled.length - 1)) * 520;
        const y = 104 - ((p.equity - minEq) / span) * 90;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    const area = `0,110 ${line} 520,110`;
    const baseY = 104 - ((bt.initialCapital - minEq) / span) * 90;
    return { line, area, baseY, minEq, maxEq };
  }, [bt]);

  const codeLines = draftCode.split('\n');
  const errorCount = activeResult?.validation.filter((v) => v.severity === 'error').length ?? 0;
  const warningCount = activeResult?.validation.filter((v) => v.severity === 'warning').length ?? 0;

  return (
    <div className="shrink-0 border-t border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] flex flex-col z-20">
      {/* Bottom Tab Bar */}
      <div className="h-[34px] px-2 flex items-center justify-between gap-2 select-none">
        <div className="flex items-center gap-1 overflow-x-auto tv-hide-scrollbar">
          {[
            {
              id: 'pine' as BottomTab,
              label: 'Редактор Pine® v6',
              icon: <Code2 className="w-3.5 h-3.5" />,
              badge: activeResult?.ok ? 'OK' : 'ERR',
              badgeOk: activeResult?.ok ?? true,
            },
            {
              id: 'tester' as BottomTab,
              label: 'Тестер стратегий и Оптимизатор',
              icon: <BarChart2 className="w-3.5 h-3.5" />,
              badge: bt ? `${bt.netProfitPct >= 0 ? '+' : ''}${bt.netProfitPct.toFixed(1)}%` : undefined,
              badgeOk: bt ? bt.netProfitPct >= 0 : true,
            },
            {
              id: 'trading' as BottomTab,
              label: 'Торговая панель (Paper Trading)',
              icon: <Wallet className="w-3.5 h-3.5" />,
            },
            {
              id: 'screener' as BottomTab,
              label: 'Скринер',
              icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
            },
          ].map((item) => {
            const active = expanded && tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => openTab(item.id)}
                className={`h-[26px] px-2.5 rounded text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#2962ff]/15 text-[#2962ff] font-semibold'
                    : 'text-[#6a6d78] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]'
                }`}
              >
                {item.icon}
                {item.label}
                {item.badge && (
                  <span
                    className={`text-[10px] px-1.5 py-0 rounded font-bold tabular-nums ${
                      item.badgeOk
                        ? 'bg-[#089981]/15 text-[#089981]'
                        : 'bg-[#f23645]/15 text-[#f23645]'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[11px] tabular-nums">
          <span className="hidden xl:inline text-[#787b86]">
            Баланс:{' '}
            <strong className="text-[#131722] dark:text-white">
              ${paperBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </strong>
          </span>
          {expanded && (
            <button
              onClick={() => setTallMode((v) => !v)}
              className="p-1 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
              title={tallMode ? 'Стандартная высота' : 'Развернуть редактор выше'}
            >
              {tallMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            onClick={() => setExpanded(!expanded)}
            className="p-1 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
            title={expanded ? 'Свернуть панель' : 'Развернуть панель'}
          >
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Expanded Drawer Content */}
      {expanded && (
        <div
          className={`${
            tallMode ? 'h-[430px]' : 'h-[305px]'
          } border-t border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden flex flex-col transition-all`}
        >
          {/* ==================== PINE SCRIPT® v6 IDE TAB ==================== */}
          {tab === 'pine' && (
            <div className="flex-1 flex flex-col min-h-0">
              {/* IDE Action Toolbar */}
              <div className="min-h-[38px] px-2.5 py-1 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex flex-wrap items-center justify-between gap-2 bg-[#f8f9fd] dark:bg-[#181c27]">
                <div className="flex flex-wrap items-center gap-1.5">
                  {/* Active Layer Selector */}
                  <select
                    value={activeLayer?.id || ''}
                    onChange={(e) => setActivePineLayerId(e.target.value)}
                    className="h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[11px] font-semibold max-w-[200px]"
                    title="Выбрать активный слой индикатора/стратегии на графике"
                  >
                    {pineLayers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {pineResults[l.id]?.title || l.name}
                      </option>
                    ))}
                  </select>

                  {/* Template Loader */}
                  <select
                    value=""
                    onChange={(e) => {
                      const tpl = PINE_LAB_TEMPLATES.find((t) => t.id === e.target.value);
                      if (!tpl) return;
                      if (activeLayer) {
                        setDraftCode(tpl.code);
                        updatePineLayerCode(activeLayer.id, tpl.code, tpl.name);
                        resetPineInputOverrides(activeLayer.id);
                        setChartEngineMode('pine');
                        pushToast('Шаблон загружен', tpl.name, 'info');
                      }
                    }}
                    className="h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[11px] font-medium max-w-[195px]"
                  >
                    <option value="">Загрузить шаблон Pine v6…</option>
                    {PINE_LAB_TEMPLATES.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        [{tpl.badge}] {tpl.name}
                      </option>
                    ))}
                  </select>

                  {/* Add extra layer button */}
                  <button
                    onClick={() => {
                      const tpl =
                        PINE_LAB_TEMPLATES[pineLayers.length % PINE_LAB_TEMPLATES.length];
                      addPineLayer(tpl.name, tpl.code);
                    }}
                    className="h-7 px-2 rounded border border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff] text-[11px] font-semibold flex items-center gap-1"
                    title="Добавить ещё один индикатор Pine на график (например, осциллятор в подграфик)"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#2962ff]" /> Слой
                  </button>

                  {/* Compatibility Status Badge */}
                  {activeResult && (
                    <span
                      className={`inline-flex items-center gap-1 h-7 px-2 rounded text-[11px] font-semibold ${
                        activeResult.ok && errorCount === 0
                          ? 'bg-[#089981]/12 text-[#089981]'
                          : 'bg-[#f23645]/12 text-[#f23645]'
                      }`}
                    >
                      {activeResult.ok && errorCount === 0 ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          TradingView Pine v{activeResult.version} OK
                          {warningCount > 0 ? ` (${warningCount} пред.)` : ''}
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="w-3.5 h-3.5" />
                          Ошибок: {Math.max(1, errorCount)}
                        </>
                      )}
                    </span>
                  )}
                </div>

                {/* Right Primary Actions */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {(errorCount > 0 || warningCount > 0) && (
                    <button
                      onClick={handleAutoFixV6}
                      className="h-7 px-2.5 rounded bg-[#ff9800]/15 text-[#ff9800] hover:bg-[#ff9800]/25 text-[11px] font-semibold flex items-center gap-1"
                      title="Автоматически привести синтаксис к TradingView Pine v6"
                    >
                      <Wand2 className="w-3.5 h-3.5" /> Авто-фикс v6
                    </button>
                  )}
                  <button
                    onClick={applyDraftToChart}
                    className={`h-7 px-3 rounded text-white text-[11px] font-semibold flex items-center gap-1 ${
                      isDirty
                        ? 'bg-[#089981] hover:bg-[#067a67] ring-2 ring-[#089981]/30'
                        : 'bg-[#2962ff] hover:bg-[#1e53e5]'
                    }`}
                    title="Скомпилировать и обновить график (Ctrl+Enter)"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    {isDirty ? 'Применить изменения *' : 'Обновить на графике'}
                  </button>
                  <button
                    onClick={copyForTradingView}
                    className="h-7 px-2.5 rounded bg-[#f0f3fa] dark:bg-[#2a2e39] hover:bg-[#2962ff] hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
                    title="Скопировать готовый код с отточенными параметрами для вставки в официальный TradingView"
                  >
                    <Copy className="w-3.5 h-3.5" /> Для TradingView
                  </button>
                  <button
                    onClick={downloadPineFile}
                    className="h-7 px-2 rounded bg-[#f0f3fa] dark:bg-[#2a2e39] hover:bg-[#e0e3eb] dark:hover:bg-[#363a45] text-[11px]"
                    title="Скачать файл .pine"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Split IDE Body: Code Editor (left) + Live Inputs / Console (right) */}
              <div className="flex-1 flex min-h-0 overflow-hidden">
                {/* Left: Line-numbered Pine v6 Code Editor */}
                <div className="flex-1 flex min-w-0 bg-[#131722] text-[#d1d4dc] font-mono text-[12px] leading-[1.55] overflow-hidden">
                  {/* Line Numbers Gutter */}
                  <div className="w-10 shrink-0 py-2.5 px-1.5 bg-[#0f131d] border-r border-[#2a2e39] text-right text-[#5d606b] select-none overflow-hidden">
                    {codeLines.map((_, idx) => {
                      const lineNum = idx + 1;
                      const isErr =
                        activeResult?.errorLine === lineNum ||
                        activeResult?.validation.some(
                          (v) => v.line === lineNum && v.severity === 'error'
                        );
                      return (
                        <div
                          key={lineNum}
                          className={`leading-[1.55] ${
                            isErr ? 'text-[#f23645] font-bold bg-[#f23645]/20 rounded px-0.5' : ''
                          }`}
                        >
                          {lineNum}
                        </div>
                      );
                    })}
                  </div>

                  {/* Editable Textarea */}
                  <textarea
                    value={draftCode}
                    onChange={(e) => {
                      setDraftCode(e.target.value);
                      setIsDirty(true);
                    }}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        applyDraftToChart();
                      } else if (e.key === 'Tab') {
                        e.preventDefault();
                        const target = e.currentTarget;
                        const start = target.selectionStart;
                        const end = target.selectionEnd;
                        const next =
                          draftCode.slice(0, start) + '    ' + draftCode.slice(end);
                        setDraftCode(next);
                        setIsDirty(true);
                        requestAnimationFrame(() => {
                          target.selectionStart = target.selectionEnd = start + 4;
                        });
                      }
                    }}
                    spellCheck={false}
                    className="flex-1 w-full h-full p-2.5 bg-transparent text-[#e2e8f0] outline-none resize-none overflow-auto whitespace-pre"
                  />
                </div>

                {/* Right: Live Parameter Tuning & TV Compatibility Console */}
                <div className="w-[320px] xl:w-[360px] shrink-0 border-l border-[#e0e3eb] dark:border-[#2a2e39] flex flex-col bg-white dark:bg-[#181c27]">
                  <div className="h-8 px-2 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setPineInspectorTab('inputs')}
                        className={`px-2 py-1 rounded font-semibold ${
                          pineInspectorTab === 'inputs'
                            ? 'bg-[#2962ff]/15 text-[#2962ff]'
                            : 'text-[#787b86]'
                        }`}
                      >
                        Параметры ({activeResult?.inputs.length || 0})
                      </button>
                      <button
                        onClick={() => setPineInspectorTab('console')}
                        className={`px-2 py-1 rounded font-semibold ${
                          pineInspectorTab === 'console'
                            ? 'bg-[#2962ff]/15 text-[#2962ff]'
                            : 'text-[#787b86]'
                        }`}
                      >
                        Консоль TV
                        {(errorCount > 0 || warningCount > 0) && (
                          <span className="ml-1 text-[#f23645]">
                            ({errorCount + warningCount})
                          </span>
                        )}
                      </button>
                    </div>
                    {activeLayer && Object.keys(activeLayer.inputOverrides || {}).length > 0 && (
                      <button
                        onClick={() => commitPineInputsToCode(activeLayer.id)}
                        className="px-2 py-0.5 rounded bg-[#089981] text-white font-semibold flex items-center gap-1 text-[10px]"
                        title="Записать подобранные значения прямо в код Pine"
                      >
                        <Save className="w-3 h-3" /> В код
                      </button>
                    )}
                  </div>

                  {/* Live Parameter Sliders Tab */}
                  {pineInspectorTab === 'inputs' && activeLayer && activeResult && (
                    <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 text-[11px]">
                      {activeResult.inputs.length === 0 ? (
                        <div className="text-[#787b86] py-4 text-center">
                          Добавьте <code className="text-[#2962ff]">input.int()</code> или{' '}
                          <code className="text-[#2962ff]">input.float()</code> в код, чтобы
                          оттачивать параметры ползунками в реальном времени.
                        </div>
                      ) : (
                        activeResult.inputs.map((inp) => {
                          const curVal =
                            inp.id in activeLayer.inputOverrides
                              ? activeLayer.inputOverrides[inp.id]
                              : inp.defval;
                          return (
                            <div key={inp.id} className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-medium truncate" title={inp.title}>
                                  {inp.title}
                                </span>
                                {inp.type === 'bool' ? (
                                  <input
                                    type="checkbox"
                                    checked={Boolean(curVal)}
                                    onChange={(e) =>
                                      setPineInputOverride(activeLayer.id, inp.id, e.target.checked)
                                    }
                                    className="accent-[#2962ff] w-4 h-4 cursor-pointer"
                                  />
                                ) : inp.type === 'source' ? (
                                  <select
                                    value={String(curVal)}
                                    onChange={(e) =>
                                      setPineInputOverride(activeLayer.id, inp.id, e.target.value)
                                    }
                                    className="px-1.5 py-0.5 rounded bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                                  >
                                    {['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'].map(
                                      (s) => (
                                        <option key={s} value={s}>
                                          {s}
                                        </option>
                                      )
                                    )}
                                  </select>
                                ) : inp.type === 'int' || inp.type === 'float' ? (
                                  <input
                                    type="number"
                                    value={curVal}
                                    step={inp.step ?? (inp.type === 'float' ? 0.1 : 1)}
                                    onChange={(e) => {
                                      const n =
                                        inp.type === 'int'
                                          ? Math.round(Number(e.target.value))
                                          : Number(e.target.value);
                                      if (Number.isFinite(n))
                                        setPineInputOverride(activeLayer.id, inp.id, n);
                                    }}
                                    className="w-16 px-1.5 py-0.5 rounded bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-right font-bold tabular-nums"
                                  />
                                ) : (
                                  <input
                                    type="text"
                                    value={String(curVal)}
                                    onChange={(e) =>
                                      setPineInputOverride(activeLayer.id, inp.id, e.target.value)
                                    }
                                    className="w-24 px-1.5 py-0.5 rounded bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                                  />
                                )}
                              </div>
                              {(inp.type === 'int' || inp.type === 'float') && (
                                <input
                                  type="range"
                                  min={inp.minval ?? (inp.type === 'float' ? 0.1 : 1)}
                                  max={inp.maxval ?? Math.max(Number(inp.defval) * 3, 100)}
                                  step={inp.step ?? (inp.type === 'float' ? 0.1 : 1)}
                                  value={Number(curVal)}
                                  onChange={(e) => {
                                    const n =
                                      inp.type === 'int'
                                        ? Math.round(Number(e.target.value))
                                        : Number(e.target.value);
                                    setPineInputOverride(activeLayer.id, inp.id, n);
                                  }}
                                  className="w-full h-1 accent-[#2962ff] cursor-pointer"
                                />
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}

                  {/* Console & TV Compatibility Diagnostics */}
                  {pineInspectorTab === 'console' && activeResult && (
                    <div className="flex-1 overflow-y-auto p-2.5 space-y-2 text-[11px] font-mono">
                      {activeResult.ok ? (
                        <div className="p-2 rounded bg-[#089981]/10 border border-[#089981]/30 text-[#089981]">
                          ✓ Скомпилировано за {activeResult.execTimeMs.toFixed(1)} мс ·{' '}
                          {visibleCandles.length} баров · {activeResult.plots.length} линий ·{' '}
                          {activeResult.markers.length} меток
                        </div>
                      ) : (
                        <div className="p-2 rounded bg-[#f23645]/10 border border-[#f23645]/30 text-[#f23645]">
                          ✗ {activeResult.error}
                        </div>
                      )}

                      {activeResult.validation.length === 0 ? (
                        <div className="p-2 rounded bg-[#2962ff]/10 text-[#2962ff]">
                          ✓ Проверка совместимости TradingView Pine v{activeResult.version}: 0 ошибок.
                          Код готов к прямой вставке в ru.tradingview.com.
                        </div>
                      ) : (
                        activeResult.validation.map((iss, idx) => (
                          <div
                            key={idx}
                            className={`p-2 rounded border ${
                              iss.severity === 'error'
                                ? 'bg-[#f23645]/10 border-[#f23645]/30 text-[#f23645]'
                                : 'bg-[#ff9800]/10 border-[#ff9800]/30 text-[#ff9800]'
                            }`}
                          >
                            <div className="font-bold">
                              Строка {iss.line}: {iss.message}
                            </div>
                            {iss.fixHint && (
                              <div className="text-[10px] opacity-85 mt-0.5">{iss.fixHint}</div>
                            )}
                          </div>
                        ))
                      )}

                      {activeResult.logs.map((l, i) => (
                        <div key={i} className="text-[#787b86]">
                          {l}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==================== REAL STRATEGY TESTER & OPTIMIZER TAB ==================== */}
          {tab === 'tester' && (
            <div className="flex-1 flex flex-col min-h-0">
              {!bt ? (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
                  <BarChart2 className="w-8 h-8 text-[#787b86]" />
                  <div className="text-sm font-bold">Активный скрипт является индикатором (indicator)</div>
                  <p className="text-xs text-[#787b86] max-w-md">
                    Чтобы запускать реальный бэктест и оптимизацию параметров, используйте скрипт с
                    объявлением <code className="text-[#2962ff]">strategy(...)</code> и сигналами{' '}
                    <code className="text-[#2962ff]">strategy.entry()</code>.
                  </p>
                  <button
                    onClick={() =>
                      addPineLayer(PINE_LAB_TEMPLATES[0].name, PINE_LAB_TEMPLATES[0].code)
                    }
                    className="mt-1 px-4 py-1.5 rounded-lg bg-[#2962ff] text-white text-xs font-semibold"
                  >
                    Добавить стратегию EMA Cross + RSI
                  </button>
                </div>
              ) : (
                <>
                  {/* Sub-header + KPI Strip */}
                  <div className="px-3 py-1.5 border-b border-[#e0e3eb] dark:border-[#2a2e39] bg-[#f8f9fd] dark:bg-[#181c27] flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#131722] dark:text-white">
                        {strategyResult?.title} · {activePane.symbol} ({activePane.interval})
                      </span>
                      <div className="flex items-center gap-1 text-[11px]">
                        {[
                          { id: 'overview' as const, label: 'Обзор и кривая капитала' },
                          { id: 'trades' as const, label: `Список сделок (${bt.totalTrades})` },
                          {
                            id: 'optimizer' as const,
                            label: 'Оптимизатор параметров',
                            icon: <Sparkles className="w-3 h-3" />,
                          },
                        ].map((st) => (
                          <button
                            key={st.id}
                            onClick={() => setTesterSubTab(st.id)}
                            className={`px-2.5 py-1 rounded font-semibold flex items-center gap-1 ${
                              testerSubTab === st.id
                                ? 'bg-[#2962ff] text-white'
                                : 'bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[#787b86]'
                            }`}
                          >
                            {st.icon}
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 text-[11px] tabular-nums">
                      <span>
                        Прибыль:{' '}
                        <strong className={bt.netProfit >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>
                          {bt.netProfit >= 0 ? '+' : ''}${bt.netProfit.toFixed(0)} (
                          {bt.netProfitPct >= 0 ? '+' : ''}
                          {bt.netProfitPct.toFixed(2)}%)
                        </strong>
                      </span>
                      <span>
                        Винрейт: <strong>{bt.winRatePct.toFixed(1)}%</strong>
                      </span>
                      <span>
                        PF: <strong>{bt.profitFactor.toFixed(2)}</strong>
                      </span>
                      <span>
                        Просадка:{' '}
                        <strong className="text-[#f23645]">-{bt.maxDrawdownPct.toFixed(2)}%</strong>
                      </span>
                      <span className="hidden xl:inline text-[#787b86]">
                        Buy&Hold:{' '}
                        <strong className={bt.buyAndHoldPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>
                          {bt.buyAndHoldPct >= 0 ? '+' : ''}
                          {bt.buyAndHoldPct.toFixed(1)}%
                        </strong>
                      </span>
                    </div>
                  </div>

                  {/* SUB-TAB 1: OVERVIEW & REAL EQUITY CURVE */}
                  {testerSubTab === 'overview' && (
                    <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 lg:grid-cols-12 gap-4">
                      <div className="lg:col-span-7 flex flex-col gap-2">
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px]">
                          {[
                            {
                              k: 'Чистая прибыль',
                              v: `${bt.netProfitPct >= 0 ? '+' : ''}${bt.netProfitPct.toFixed(2)}%`,
                              sub: `$${bt.netProfit.toFixed(0)}`,
                              col: bt.netProfit >= 0 ? 'text-[#089981]' : 'text-[#f23645]',
                            },
                            {
                              k: 'Сделок',
                              v: String(bt.totalTrades),
                              sub: `${bt.winningTrades}W / ${bt.losingTrades}L`,
                              col: '',
                            },
                            {
                              k: 'Прибыльных',
                              v: `${bt.winRatePct.toFixed(1)}%`,
                              sub: 'Win Rate',
                              col: bt.winRatePct >= 50 ? 'text-[#089981]' : '',
                            },
                            {
                              k: 'Фактор прибыли',
                              v: bt.profitFactor.toFixed(2),
                              sub: 'Profit Factor',
                              col: bt.profitFactor >= 1.3 ? 'text-[#089981]' : '',
                            },
                            {
                              k: 'Макс. просадка',
                              v: `-${bt.maxDrawdownPct.toFixed(2)}%`,
                              sub: `$${bt.maxDrawdown.toFixed(0)}`,
                              col: 'text-[#f23645]',
                            },
                            {
                              k: 'Коэф. Шарпа',
                              v: bt.sharpeRatio.toFixed(2),
                              sub: `B&H ${bt.buyAndHoldPct.toFixed(1)}%`,
                              col: bt.sharpeRatio >= 1 ? 'text-[#089981]' : '',
                            },
                          ].map((m) => (
                            <div
                              key={m.k}
                              className="p-2 rounded-lg bg-[#f8f9fd] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39]"
                            >
                              <div className="text-[10px] text-[#787b86] truncate">{m.k}</div>
                              <div className={`text-[13px] font-bold tabular-nums mt-0.5 ${m.col}`}>
                                {m.v}
                              </div>
                              <div className="text-[10px] text-[#787b86] tabular-nums">{m.sub}</div>
                            </div>
                          ))}
                        </div>

                        {/* Real SVG Equity Curve */}
                        {eqPoints && (
                          <div className="rounded-lg bg-[#f8f9fd] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-2.5 flex-1">
                            <div className="flex items-center justify-between text-[11px] text-[#787b86] mb-1">
                              <span>
                                Реальная кривая капитала (старт ${bt.initialCapital.toLocaleString('en-US')})
                              </span>
                              <span className="tabular-nums font-semibold text-[#131722] dark:text-white">
                                Финал: ${bt.finalEquity.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                              </span>
                            </div>
                            <svg
                              viewBox="0 0 520 112"
                              className="w-full h-[108px]"
                              preserveAspectRatio="none"
                            >
                              <defs>
                                <linearGradient id="realEqGrad" x1="0" y1="0" x2="0" y2="1">
                                  <stop
                                    offset="0%"
                                    stopColor={bt.netProfit >= 0 ? '#089981' : '#f23645'}
                                    stopOpacity="0.32"
                                  />
                                  <stop
                                    offset="100%"
                                    stopColor={bt.netProfit >= 0 ? '#089981' : '#f23645'}
                                    stopOpacity="0.02"
                                  />
                                </linearGradient>
                              </defs>
                              <line
                                x1="0"
                                y1={eqPoints.baseY}
                                x2="520"
                                y2={eqPoints.baseY}
                                stroke="#787b86"
                                strokeDasharray="4 4"
                                strokeOpacity="0.5"
                              />
                              <polygon points={eqPoints.area} fill="url(#realEqGrad)" />
                              <polyline
                                fill="none"
                                stroke={bt.netProfit >= 0 ? '#089981' : '#f23645'}
                                strokeWidth="2"
                                points={eqPoints.line}
                              />
                            </svg>
                          </div>
                        )}
                      </div>

                      {/* Right Detailed Breakdown */}
                      <div className="lg:col-span-5 rounded-lg bg-[#f8f9fd] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-3 text-xs space-y-1.5">
                        <div className="font-bold mb-2 text-[12px]">Детальная статистика бэктеста</div>
                        {[
                          ['Начальный капитал', `$${bt.initialCapital.toLocaleString('en-US')}`],
                          ['Конечный капитал', `$${bt.finalEquity.toLocaleString('en-US', { maximumFractionDigits: 2 })}`],
                          ['Валовая прибыль', `+$${bt.grossProfit.toFixed(2)}`],
                          ['Валовой убыток', `-$${bt.grossLoss.toFixed(2)}`],
                          ['Средняя сделка', `${bt.avgTrade >= 0 ? '+' : ''}$${bt.avgTrade.toFixed(2)}`],
                          ['Ср. прибыльная сделка', `+$${bt.avgWin.toFixed(2)}`],
                          ['Ср. убыточная сделка', `-$${bt.avgLoss.toFixed(2)}`],
                          ['Отношение прибыль / убыток', bt.payoffRatio.toFixed(2)],
                          ['Доходность Buy & Hold', `${bt.buyAndHoldPct >= 0 ? '+' : ''}${bt.buyAndHoldPct.toFixed(2)}%`],
                        ].map(([label, val]) => (
                          <div
                            key={label}
                            className="flex items-center justify-between py-0.5 border-b border-[#e0e3eb]/50 dark:border-[#2a2e39]/50 last:border-0"
                          >
                            <span className="text-[#787b86]">{label}</span>
                            <span className="font-semibold tabular-nums">{val}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* SUB-TAB 2: FULL REAL TRADES LIST */}
                  {testerSubTab === 'trades' && (
                    <div className="flex-1 overflow-auto">
                      <table className="w-full text-[11px] tabular-nums">
                        <thead className="sticky top-0 bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                          <tr>
                            <th className="py-1.5 px-2.5 text-left">#</th>
                            <th className="py-1.5 px-2 text-left">Тип</th>
                            <th className="py-1.5 px-2 text-left">Вход</th>
                            <th className="py-1.5 px-2 text-right">Цена входа</th>
                            <th className="py-1.5 px-2 text-left">Выход</th>
                            <th className="py-1.5 px-2 text-right">Цена выхода</th>
                            <th className="py-1.5 px-2 text-left">Сигнал выхода</th>
                            <th className="py-1.5 px-2 text-right">Прибыль $</th>
                            <th className="py-1.5 px-2 text-right">Прибыль %</th>
                            <th className="py-1.5 px-2.5 text-right">Капитал</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bt.trades.length === 0 ? (
                            <tr>
                              <td colSpan={10} className="text-center py-8 text-[#787b86]">
                                За выбранный период закрытых сделок нет. Попробуйте сменить таймфрейм или ослабить фильтры в параметрах.
                              </td>
                            </tr>
                          ) : (
                            bt.trades.map((tr) => (
                              <tr
                                key={tr.id}
                                className="border-b border-[#e0e3eb]/50 dark:border-[#2a2e39]/50 hover:bg-[#f0f3fa]/50 dark:hover:bg-[#1e222d]"
                              >
                                <td className="py-1.5 px-2.5 text-[#787b86]">{tr.id}</td>
                                <td className="py-1.5 px-2">
                                  <span
                                    className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                                      tr.side === 'long'
                                        ? 'bg-[#089981]/15 text-[#089981]'
                                        : 'bg-[#f23645]/15 text-[#f23645]'
                                    }`}
                                  >
                                    {tr.side === 'long' ? 'LONG' : 'SHORT'}
                                  </span>
                                </td>
                                <td className="py-1.5 px-2 text-[#787b86]">
                                  {formatTsShort(tr.entryTime)}
                                </td>
                                <td className="py-1.5 px-2 text-right font-medium">
                                  {formatPrice(tr.entryPrice)}
                                </td>
                                <td className="py-1.5 px-2 text-[#787b86]">
                                  {formatTsShort(tr.exitTime)}
                                </td>
                                <td className="py-1.5 px-2 text-right font-medium">
                                  {formatPrice(tr.exitPrice)}
                                </td>
                                <td className="py-1.5 px-2">{tr.exitComment}</td>
                                <td
                                  className={`py-1.5 px-2 text-right font-bold ${
                                    tr.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                                  }`}
                                >
                                  {tr.pnl >= 0 ? '+' : ''}${tr.pnl.toFixed(2)}
                                </td>
                                <td
                                  className={`py-1.5 px-2 text-right font-semibold ${
                                    tr.pnlPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                                  }`}
                                >
                                  {tr.pnlPct >= 0 ? '+' : ''}
                                  {tr.pnlPct.toFixed(2)}%
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-medium">
                                  ${tr.cumulativeEquity.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {/* SUB-TAB 3: REAL PARAMETER GRID OPTIMIZER */}
                  {testerSubTab === 'optimizer' && (
                    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-hidden">
                      {/* Left Config */}
                      <div className="w-full lg:w-[320px] shrink-0 p-3 border-b lg:border-b-0 lg:border-r border-[#e0e3eb] dark:border-[#2a2e39] bg-[#f8f9fd] dark:bg-[#181c27] overflow-y-auto space-y-2.5 text-[11px]">
                        <div className="font-bold text-xs flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#2962ff]" />
                          Подбор лучших параметров Pine
                        </div>

                        <div>
                          <label className="text-[#787b86] block mb-0.5">Параметр 1</label>
                          <select
                            value={optParam1}
                            onChange={(e) => setOptParam1(e.target.value)}
                            className="w-full h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                          >
                            {numericInputs.map((inp) => (
                              <option key={inp.id} value={inp.id}>
                                {inp.title} ({inp.varName})
                              </option>
                            ))}
                          </select>
                          <div className="grid grid-cols-3 gap-1.5 mt-1">
                            <input
                              type="number"
                              value={optMin1}
                              onChange={(e) => setOptMin1(e.target.value)}
                              placeholder="От"
                              className="h-6 px-1.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                            />
                            <input
                              type="number"
                              value={optMax1}
                              onChange={(e) => setOptMax1(e.target.value)}
                              placeholder="До"
                              className="h-6 px-1.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                            />
                            <input
                              type="number"
                              value={optStep1}
                              onChange={(e) => setOptStep1(e.target.value)}
                              placeholder="Шаг"
                              className="h-6 px-1.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[#787b86] block mb-0.5">
                            Параметр 2 (опционально)
                          </label>
                          <select
                            value={optParam2}
                            onChange={(e) => setOptParam2(e.target.value)}
                            className="w-full h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                          >
                            <option value="">— Только 1 параметр —</option>
                            {numericInputs
                              .filter((i) => i.id !== optParam1)
                              .map((inp) => (
                                <option key={inp.id} value={inp.id}>
                                  {inp.title} ({inp.varName})
                                </option>
                              ))}
                          </select>
                          {optParam2 && (
                            <div className="grid grid-cols-3 gap-1.5 mt-1">
                              <input
                                type="number"
                                value={optMin2}
                                onChange={(e) => setOptMin2(e.target.value)}
                                placeholder="От"
                                className="h-6 px-1.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                              />
                              <input
                                type="number"
                                value={optMax2}
                                onChange={(e) => setOptMax2(e.target.value)}
                                placeholder="До"
                                className="h-6 px-1.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                              />
                              <input
                                type="number"
                                value={optStep2}
                                onChange={(e) => setOptStep2(e.target.value)}
                                placeholder="Шаг"
                                className="h-6 px-1.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                              />
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="text-[#787b86] block mb-0.5">Цель оптимизации</label>
                          <select
                            value={optGoal}
                            onChange={(e) => setOptGoal(e.target.value as any)}
                            className="w-full h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                          >
                            <option value="netProfitPct">Макс. чистая прибыль (%)</option>
                            <option value="profitFactor">Макс. Profit Factor</option>
                            <option value="sharpeRatio">Макс. Коэффициент Шарпа</option>
                            <option value="winRatePct">Макс. Винрейт (%)</option>
                          </select>
                        </div>

                        <button
                          onClick={runGridOptimization}
                          className="w-full h-8 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" /> Запустить перебор параметров
                        </button>
                        {optMeta && <div className="text-[10px] text-[#089981]">{optMeta}</div>}
                      </div>

                      {/* Right Leaderboard Table */}
                      <div className="flex-1 overflow-auto">
                        {optRows.length === 0 ? (
                          <div className="h-full flex items-center justify-center text-xs text-[#787b86] p-4 text-center">
                            Нажмите «Запустить перебор параметров», чтобы найти оптимальные настройки
                            вашего Pine-скрипта на реальных свечах {activePane.symbol}.
                          </div>
                        ) : (
                          <table className="w-full text-[11px] tabular-nums">
                            <thead className="sticky top-0 bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                              <tr>
                                <th className="py-1.5 px-2.5 text-left">#</th>
                                <th className="py-1.5 px-2 text-left">Параметры</th>
                                <th className="py-1.5 px-2 text-right">Прибыль %</th>
                                <th className="py-1.5 px-2 text-right">PF</th>
                                <th className="py-1.5 px-2 text-right">Винрейт</th>
                                <th className="py-1.5 px-2 text-right">Просадка</th>
                                <th className="py-1.5 px-2 text-right">Сделок</th>
                                <th className="py-1.5 px-2.5 text-right">Действие</th>
                              </tr>
                            </thead>
                            <tbody>
                              {optRows.map((row, idx) => (
                                <tr
                                  key={idx}
                                  className="border-b border-[#e0e3eb]/50 dark:border-[#2a2e39]/50 hover:bg-[#f0f3fa]/50 dark:hover:bg-[#1e222d]"
                                >
                                  <td className="py-1.5 px-2.5 font-bold text-[#787b86]">
                                    {idx + 1}
                                  </td>
                                  <td className="py-1.5 px-2 font-mono text-[11px]">
                                    {Object.entries(row.params)
                                      .map(([k, v]) => `${k}=${v}`)
                                      .join(', ')}
                                  </td>
                                  <td
                                    className={`py-1.5 px-2 text-right font-bold ${
                                      row.netProfitPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                                    }`}
                                  >
                                    {row.netProfitPct >= 0 ? '+' : ''}
                                    {row.netProfitPct.toFixed(2)}%
                                  </td>
                                  <td className="py-1.5 px-2 text-right font-semibold">
                                    {row.profitFactor.toFixed(2)}
                                  </td>
                                  <td className="py-1.5 px-2 text-right">
                                    {row.winRatePct.toFixed(1)}%
                                  </td>
                                  <td className="py-1.5 px-2 text-right text-[#f23645]">
                                    -{row.maxDrawdownPct.toFixed(2)}%
                                  </td>
                                  <td className="py-1.5 px-2 text-right">{row.totalTrades}</td>
                                  <td className="py-1.5 px-2.5 text-right">
                                    <button
                                      onClick={() => {
                                        if (!strategyLayer) return;
                                        setPineInputOverridesBatch(strategyLayer.id, row.params);
                                        pushToast(
                                          'Параметры применены к графику!',
                                          Object.entries(row.params)
                                            .map(([k, v]) => `${k}=${v}`)
                                            .join(', '),
                                          'success'
                                        );
                                      }}
                                      className="px-2 py-0.5 rounded bg-[#2962ff]/15 text-[#2962ff] hover:bg-[#2962ff] hover:text-white font-semibold"
                                    >
                                      Применить
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ==================== PAPER TRADING TAB ==================== */}
          {tab === 'trading' && (
            <div className="flex-1 flex flex-col md:flex-row min-h-0">
              <div className="w-full md:w-[300px] shrink-0 border-b md:border-b-0 md:border-r border-[#e0e3eb] dark:border-[#2a2e39] p-3 flex flex-col justify-between bg-[#f8f9fd] dark:bg-[#181c27] overflow-y-auto">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold">
                      Заявка · {getShortTicker(activePane.symbol)}
                    </span>
                    <span className="text-[12px] font-bold tabular-nums text-[#2962ff]">
                      {formatPrice(curPrice)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-[11px]">
                    {(['market', 'limit', 'stop'] as const).map((ot) => (
                      <button
                        key={ot}
                        onClick={() => setOrderType(ot)}
                        className={`h-6 rounded font-semibold ${
                          orderType === ot
                            ? 'bg-[#2962ff] text-white'
                            : 'bg-[#e0e3eb]/60 dark:bg-[#2a2e39] text-[#787b86]'
                        }`}
                      >
                        {ot === 'market' ? 'Рынок' : ot === 'limit' ? 'Лимит' : 'Стоп'}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <label className="text-[#787b86]">Кол-во</label>
                      <input
                        type="number"
                        step="any"
                        value={qty}
                        onChange={(e) => setQty(e.target.value)}
                        className="w-full h-7 px-2 mt-0.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                      />
                    </div>
                    {orderType !== 'market' ? (
                      <div>
                        <label className="text-[#787b86]">Цена</label>
                        <input
                          type="number"
                          step="any"
                          value={limitPrice}
                          onChange={(e) => setLimitPrice(e.target.value)}
                          placeholder={formatPrice(curPrice)}
                          className="w-full h-7 px-2 mt-0.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="text-[#787b86]">Сумма</label>
                        <div className="h-7 px-2 mt-0.5 rounded bg-[#f0f3fa] dark:bg-[#131722] flex items-center tabular-nums font-semibold">
                          ${((Number(qty) || 0) * curPrice).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <label className="text-[#787b86]">Stop Loss</label>
                      <input
                        type="number"
                        step="any"
                        value={sl}
                        onChange={(e) => setSl(e.target.value)}
                        placeholder="Необяз."
                        className="w-full h-7 px-2 mt-0.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[#787b86]">Take Profit</label>
                      <input
                        type="number"
                        step="any"
                        value={tp}
                        onChange={(e) => setTp(e.target.value)}
                        placeholder="Необяз."
                        className="w-full h-7 px-2 mt-0.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-2">
                  <button
                    onClick={() => handleOrder('buy')}
                    className="h-8 rounded-lg bg-[#089981] hover:bg-[#067a67] text-white text-xs font-bold"
                  >
                    Купить (Long)
                  </button>
                  <button
                    onClick={() => handleOrder('sell')}
                    className="h-8 rounded-lg bg-[#f23645] hover:bg-[#d62839] text-white text-xs font-bold"
                  >
                    Продать (Short)
                  </button>
                </div>
              </div>

              <div className="flex-1 flex flex-col min-w-0">
                <div className="h-9 px-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between text-xs">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setTradeSubTab('positions')}
                      className={`font-semibold pb-0.5 border-b-2 ${
                        tradeSubTab === 'positions'
                          ? 'border-[#2962ff] text-[#2962ff]'
                          : 'border-transparent text-[#787b86]'
                      }`}
                    >
                      Позиции ({paperPositions.length})
                    </button>
                    <button
                      onClick={() => setTradeSubTab('orders')}
                      className={`font-semibold pb-0.5 border-b-2 ${
                        tradeSubTab === 'orders'
                          ? 'border-[#2962ff] text-[#2962ff]'
                          : 'border-transparent text-[#787b86]'
                      }`}
                    >
                      Заявки ({paperOrders.length})
                    </button>
                  </div>
                  <div className="flex items-center gap-4 text-[11px] tabular-nums">
                    <span>
                      Капитал: <strong>${equity.toLocaleString('en-US', { maximumFractionDigits: 2 })}</strong>
                    </span>
                    <button
                      onClick={resetPaperAccount}
                      className="flex items-center gap-1 text-[#787b86] hover:text-[#2962ff]"
                    >
                      <RotateCcw className="w-3 h-3" /> Сброс $100k
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto">
                  {tradeSubTab === 'positions' ? (
                    <table className="w-full text-[11px] tabular-nums">
                      <thead className="bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86]">
                        <tr>
                          <th className="py-1.5 px-3 text-left">Инструмент</th>
                          <th className="py-1.5 px-2 text-left">Сторона</th>
                          <th className="py-1.5 px-2 text-right">Кол-во</th>
                          <th className="py-1.5 px-2 text-right">Цена входа</th>
                          <th className="py-1.5 px-2 text-right">Текущая</th>
                          <th className="py-1.5 px-2 text-right">PnL</th>
                          <th className="py-1.5 px-3 text-right">Закрыть</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paperPositions.map((p) => {
                          const now = getPrice(p.symbol);
                          const pnl = (p.side === 'buy' ? now - p.entryPrice : p.entryPrice - now) * p.qty;
                          return (
                            <tr key={p.id} className="border-t border-[#e0e3eb]/50 dark:border-[#2a2e39]/50">
                              <td className="py-1.5 px-3 font-semibold">{p.symbol}</td>
                              <td className={`py-1.5 px-2 font-bold ${p.side === 'buy' ? 'text-[#089981]' : 'text-[#f23645]'}`}>
                                {p.side === 'buy' ? 'Long' : 'Short'}
                              </td>
                              <td className="py-1.5 px-2 text-right">{p.qty}</td>
                              <td className="py-1.5 px-2 text-right">{formatPrice(p.entryPrice)}</td>
                              <td className="py-1.5 px-2 text-right">{formatPrice(now)}</td>
                              <td className={`py-1.5 px-2 text-right font-bold ${pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}`}>
                                {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                              </td>
                              <td className="py-1.5 px-3 text-right">
                                <button
                                  onClick={() => closePaperPosition(p.id)}
                                  className="p-1 rounded hover:bg-[#f23645]/15 text-[#787b86] hover:text-[#f23645]"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                        {paperPositions.length === 0 && (
                          <tr>
                            <td colSpan={7} className="text-center py-8 text-[#787b86]">
                              Нет открытых позиций — откройте демо-сделку слева
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full text-[11px] tabular-nums">
                      <thead className="bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86]">
                        <tr>
                          <th className="py-1.5 px-3 text-left">Инструмент</th>
                          <th className="py-1.5 px-2 text-left">Тип</th>
                          <th className="py-1.5 px-2 text-right">Цена</th>
                          <th className="py-1.5 px-2 text-right">Кол-во</th>
                          <th className="py-1.5 px-2 text-left">Статус</th>
                          <th className="py-1.5 px-3 text-right">Отмена</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paperOrders.map((o) => (
                          <tr key={o.id} className="border-t border-[#e0e3eb]/50 dark:border-[#2a2e39]/50">
                            <td className="py-1.5 px-3 font-semibold">{o.symbol}</td>
                            <td className="py-1.5 px-2">{o.orderType}</td>
                            <td className="py-1.5 px-2 text-right">{formatPrice(o.price)}</td>
                            <td className="py-1.5 px-2 text-right">{o.qty}</td>
                            <td className="py-1.5 px-2">{o.status}</td>
                            <td className="py-1.5 px-3 text-right">
                              {o.status === 'working' && (
                                <button
                                  onClick={() => cancelPaperOrder(o.id)}
                                  className="text-[#f23645] hover:underline"
                                >
                                  Отменить
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ==================== INLINE SCREENER TAB ==================== */}
          {tab === 'screener' && (
            <div className="flex-1 min-h-0">
              <TradingViewWidget
                widget="screener"
                className="w-full h-full"
                config={{
                  width: '100%',
                  height: '100%',
                  defaultColumn: 'overview',
                  defaultScreen: 'most_capitalized',
                  market: 'russia',
                  showToolbar: true,
                  colorTheme: theme,
                  locale: 'ru',
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
