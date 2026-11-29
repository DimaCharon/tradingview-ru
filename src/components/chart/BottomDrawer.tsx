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
  FolderPlus,
  BookmarkCheck,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { TradingViewWidget } from '../TradingViewWidget';
import { formatPrice, getShortTicker } from '../../utils/format';
import { PINE_LAB_TEMPLATES } from '../../engine/pine/templates';
import { executePineScript } from '../../engine/pine/runtime';
import { applyInputsToPineCode, autoFixPineForTradingView } from '../../engine/pine/validator';
import { PineCodeEditor } from './PineCodeEditor';

export type BottomTab = 'trading' | 'pine' | 'tester' | 'screener';

interface BottomDrawerProps {
  requestedTab?: { tab: BottomTab; ts: number; fullscreen?: boolean } | null;
  onOpenIndicatorsManager?: () => void;
  onCloseMobileSheet?: () => void;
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

export const BottomDrawer: React.FC<BottomDrawerProps> = ({
  requestedTab,
  onOpenIndicatorsManager,
  onCloseMobileSheet,
}) => {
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
    savedScripts,
    saveScriptToLibrary,
    createBlankScript,
  } = useApp();

  // Collapsed by default on mobile so user sees full candlestick chart immediately; expanded on desktop
  const [expanded, setExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [heightMode, setHeightMode] = useState<'normal' | 'tall' | 'full'>('normal');
  const [tab, setTab] = useState<BottomTab>('pine');
  const [tradeSubTab, setTradeSubTab] = useState<'positions' | 'orders'>('positions');
  const [pineInspectorTab, setPineInspectorTab] = useState<'inputs' | 'console'>('inputs');
  // Mobile single-column pane selector inside Pine Editor
  const [mobilePinePane, setMobilePinePane] = useState<'code' | 'inputs' | 'console'>('code');
  const [testerSubTab, setTesterSubTab] = useState<'overview' | 'trades' | 'optimizer'>('overview');

  useEffect(() => {
    if (requestedTab) {
      setTab(requestedTab.tab);
      setExpanded(true);
      if (requestedTab.fullscreen) {
        setHeightMode('full');
      } else if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setHeightMode('full');
      }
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

  // Strategy Layer resolution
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
      `Протестировано ${results.length} комб. на ${visibleCandles.length} свечах за ${(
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
      setHeightMode('normal');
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

  const saveCurrentToMyScripts = () => {
    if (!activeLayer) return;
    const finalCode =
      activeResult
        ? applyInputsToPineCode(draftCode, activeResult.inputs, activeLayer.inputOverrides)
        : draftCode;
    const name = activeResult?.title || activeLayer.name;
    saveScriptToLibrary(name, finalCode, activeLayer.savedScriptId);
    updatePineLayerCode(activeLayer.id, finalCode, name);
    setIsDirty(false);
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
      'Вставьте код в Pine Editor на ru.tradingview.com',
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

  const errorCount = activeResult?.validation.filter((v) => v.severity === 'error').length ?? 0;
  const warningCount = activeResult?.validation.filter((v) => v.severity === 'warning').length ?? 0;
  const isFullOverlay = expanded && heightMode === 'full';

  // Shared Inputs Sliders Renderer (reused on desktop right split AND mobile Inputs tab!)
  const renderInputsInspector = () => {
    if (!activeLayer || !activeResult) return null;
    return (
      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {activeResult.inputs.length === 0 ? (
          <div className="text-[#787b86] py-6 text-center">
            Добавьте <code className="text-[#2962ff]">input.int()</code> или{' '}
            <code className="text-[#2962ff]">input.float()</code> в код, чтобы оттачивать
            параметры ползунками в реальном времени.
          </div>
        ) : (
          activeResult.inputs.map((inp) => {
            const curVal =
              inp.id in activeLayer.inputOverrides
                ? activeLayer.inputOverrides[inp.id]
                : inp.defval;
            return (
              <div key={inp.id} className="space-y-1.5">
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
                      className="px-2 py-1 rounded bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                    >
                      {['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4'].map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  ) : inp.type === 'color' ? (
                    <input
                      type="color"
                      value={String(curVal).startsWith('#') ? String(curVal).slice(0, 7) : '#2962ff'}
                      onChange={(e) =>
                        setPineInputOverride(activeLayer.id, inp.id, e.target.value)
                      }
                      className="w-7 h-7 rounded border-0 bg-transparent cursor-pointer"
                    />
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
                        if (Number.isFinite(n)) setPineInputOverride(activeLayer.id, inp.id, n);
                      }}
                      className="w-20 px-2 py-1 rounded bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-right font-bold tabular-nums"
                    />
                  ) : (
                    <input
                      type="text"
                      value={String(curVal)}
                      onChange={(e) =>
                        setPineInputOverride(activeLayer.id, inp.id, e.target.value)
                      }
                      className="w-28 px-2 py-1 rounded bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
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
                    className="w-full h-1.5 accent-[#2962ff] cursor-pointer"
                  />
                )}
              </div>
            );
          })
        )}

        {Object.keys(activeLayer.inputOverrides || {}).length > 0 && (
          <div className="pt-2 flex items-center gap-2 border-t border-[#e0e3eb] dark:border-[#2a2e39]">
            <button
              onClick={() => commitPineInputsToCode(activeLayer.id)}
              className="flex-1 py-2 rounded-lg bg-[#089981] text-white font-semibold text-xs flex items-center justify-center gap-1"
            >
              <Save className="w-3.5 h-3.5" /> Записать в код Pine
            </button>
            <button
              onClick={() => resetPineInputOverrides(activeLayer.id)}
              className="px-3 py-2 rounded-lg bg-[#f0f3fa] dark:bg-[#2a2e39] text-xs font-semibold"
            >
              Сброс
            </button>
          </div>
        )}
      </div>
    );
  };

  // Shared Console Renderer
  const renderConsoleInspector = () => {
    if (!activeResult) return null;
    return (
      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-[11px] font-mono">
        {activeResult.ok ? (
          <div className="p-2.5 rounded-lg bg-[#089981]/10 border border-[#089981]/30 text-[#089981]">
            ✓ Скомпилировано за {activeResult.execTimeMs.toFixed(1)} мс · {visibleCandles.length}{' '}
            свечей · {activeResult.plots.length} линий · {activeResult.markers.length} меток
          </div>
        ) : (
          <div className="p-2.5 rounded-lg bg-[#f23645]/10 border border-[#f23645]/30 text-[#f23645]">
            ✗ {activeResult.error}
          </div>
        )}

        {activeResult.validation.length === 0 ? (
          <div className="p-2.5 rounded-lg bg-[#2962ff]/10 text-[#2962ff]">
            ✓ Проверка совместимости TradingView Pine v{activeResult.version}: 0 ошибок. Код готов к
            прямой вставке в ru.tradingview.com.
          </div>
        ) : (
          activeResult.validation.map((iss, idx) => (
            <div
              key={idx}
              className={`p-2.5 rounded-lg border ${
                iss.severity === 'error'
                  ? 'bg-[#f23645]/10 border-[#f23645]/30 text-[#f23645]'
                  : 'bg-[#ff9800]/10 border-[#ff9800]/30 text-[#ff9800]'
              }`}
            >
              <div className="font-bold">
                Строка {iss.line}: {iss.message}
              </div>
              {iss.fixHint && <div className="text-[10px] opacity-85 mt-0.5">{iss.fixHint}</div>}
            </div>
          ))
        )}

        {activeResult.logs.map((l, i) => (
          <div key={i} className="text-[#787b86]">
            {l}
          </div>
        ))}
      </div>
    );
  };

  return (
    <div
      className={
        isFullOverlay
          ? 'fixed inset-0 z-40 bg-white dark:bg-[#131722] flex flex-col pb-safe'
          : 'hidden md:flex shrink-0 border-t border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] flex-col z-20'
      }
    >
      {/* Bottom/Overlay Tab Bar */}
      <div className="h-[38px] md:h-[34px] px-2 flex items-center justify-between gap-2 select-none border-b border-[#e0e3eb] dark:border-[#2a2e39]">
        <div className="flex items-center gap-1 overflow-x-auto tv-hide-scrollbar">
          {[
            {
              id: 'pine' as BottomTab,
              label: 'Редактор Pine® v6',
              shortLabel: 'Pine IDE',
              icon: <Code2 className="w-3.5 h-3.5" />,
              badge: activeResult?.ok ? 'OK' : 'ERR',
              badgeOk: activeResult?.ok ?? true,
            },
            {
              id: 'tester' as BottomTab,
              label: 'Тестер стратегий',
              shortLabel: 'Тестер',
              icon: <BarChart2 className="w-3.5 h-3.5" />,
              badge: bt
                ? `${bt.netProfitPct >= 0 ? '+' : ''}${bt.netProfitPct.toFixed(1)}%`
                : undefined,
              badgeOk: bt ? bt.netProfitPct >= 0 : true,
            },
            {
              id: 'trading' as BottomTab,
              label: 'Торговая панель',
              shortLabel: 'Сделки',
              icon: <Wallet className="w-3.5 h-3.5" />,
            },
            {
              id: 'screener' as BottomTab,
              label: 'Скринер',
              shortLabel: 'Скринер',
              icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
            },
          ].map((item) => {
            const active = expanded && tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => openTab(item.id)}
                className={`h-[28px] md:h-[26px] px-2.5 rounded text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#2962ff]/15 text-[#2962ff] font-semibold'
                    : 'text-[#6a6d78] dark:text-[#d1d4dc] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]'
                }`}
              >
                {item.icon}
                <span className="hidden sm:inline">{item.label}</span>
                <span className="sm:hidden">{item.shortLabel}</span>
                {item.badge && (
                  <span
                    className={`text-[10px] px-1.5 rounded font-bold tabular-nums ${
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

        <div className="flex items-center gap-1.5 shrink-0 text-[11px] tabular-nums">
          <span className="hidden xl:inline text-[#787b86] mr-1">
            Баланс:{' '}
            <strong className="text-[#131722] dark:text-white">
              ${paperBalance.toLocaleString('en-US', { maximumFractionDigits: 2 })}
            </strong>
          </span>
          {expanded && (
            <button
              onClick={() =>
                setHeightMode((m) =>
                  m === 'normal' ? 'tall' : m === 'tall' ? 'full' : 'normal'
                )
              }
              className="p-1.5 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
              title={
                heightMode === 'full'
                  ? 'Вернуть обычный размер'
                  : 'Развернуть панель на весь экран'
              }
            >
              {heightMode === 'full' ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5" />
              )}
            </button>
          )}
          <button
            onClick={() => {
              if (isFullOverlay) {
                setHeightMode('normal');
                setExpanded(false);
                onCloseMobileSheet?.();
              } else {
                setExpanded(!expanded);
              }
            }}
            className="p-1.5 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
            title={expanded ? 'Свернуть панель' : 'Развернуть панель'}
          >
            {isFullOverlay ? (
              <X className="w-4 h-4" />
            ) : expanded ? (
              <ChevronDown className="w-4 h-4" />
            ) : (
              <ChevronUp className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Expanded Drawer Content */}
      {expanded && (
        <div
          className={`${
            heightMode === 'full'
              ? 'flex-1 min-h-0'
              : heightMode === 'tall'
              ? 'h-[460px]'
              : 'h-[320px]'
          } overflow-hidden flex flex-col`}
        >
          {/* ==================== PINE SCRIPT® v6 IDE TAB ==================== */}
          {tab === 'pine' && (
            <div className="flex-1 flex flex-col min-h-0">
              {/* Professional TradingView Pine Editor Action Toolbar */}
              <div className="px-2.5 py-1.5 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex flex-wrap items-center justify-between gap-1.5 bg-[#f8f9fd] dark:bg-[#181c27] shrink-0">
                <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                  {/* Active Layer Selector */}
                  <select
                    value={activeLayer?.id || ''}
                    onChange={(e) => setActivePineLayerId(e.target.value)}
                    className="h-7 px-2 rounded-md bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[11px] font-semibold max-w-[165px] sm:max-w-[210px]"
                    title="Выбрать активный индикатор на графике"
                  >
                    {pineLayers.map((l) => (
                      <option key={l.id} value={l.id}>
                        {pineResults[l.id]?.title || l.name}
                      </option>
                    ))}
                  </select>

                  {/* Open / Load from My Scripts or Templates */}
                  <select
                    value=""
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) return;
                      if (val === '__new_ind__') {
                        createBlankScript('indicator');
                        return;
                      }
                      if (val === '__new_str__') {
                        createBlankScript('strategy');
                        return;
                      }
                      if (val.startsWith('my:')) {
                        const sc = savedScripts.find((s) => s.id === val.slice(3));
                        if (sc && activeLayer) {
                          setDraftCode(sc.code);
                          updatePineLayerCode(activeLayer.id, sc.code, sc.name);
                          resetPineInputOverrides(activeLayer.id);
                          pushToast('Загружен ваш скрипт', sc.name, 'info');
                        }
                        return;
                      }
                      if (val.startsWith('tpl:')) {
                        const tpl = PINE_LAB_TEMPLATES.find((t) => t.id === val.slice(4));
                        if (tpl && activeLayer) {
                          setDraftCode(tpl.code);
                          updatePineLayerCode(activeLayer.id, tpl.code, tpl.name);
                          resetPineInputOverrides(activeLayer.id);
                          setChartEngineMode('pine');
                          pushToast('Шаблон загружен', tpl.name, 'info');
                        }
                      }
                    }}
                    className="h-7 px-2 rounded-md bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[11px] font-medium max-w-[140px] sm:max-w-[180px]"
                  >
                    <option value="">Открыть / Новый…</option>
                    <optgroup label="Создать с нуля">
                      <option value="__new_ind__">+ Новый пустой индикатор</option>
                      <option value="__new_str__">+ Новая пустая стратегия</option>
                    </optgroup>
                    {savedScripts.length > 0 && (
                      <optgroup label="Мои сохранённые скрипты">
                        {savedScripts.map((s) => (
                          <option key={s.id} value={`my:${s.id}`}>
                            ★ {s.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Готовые шаблоны Pine v6">
                      {PINE_LAB_TEMPLATES.map((tpl) => (
                        <option key={tpl.id} value={`tpl:${tpl.id}`}>
                          [{tpl.badge}] {tpl.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>

                  {onOpenIndicatorsManager && (
                    <button
                      onClick={onOpenIndicatorsManager}
                      className="h-7 px-2 rounded-md border border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff] text-[11px] font-semibold flex items-center gap-1"
                      title="Открыть полный менеджер индикаторов и «Мои скрипты»"
                    >
                      <FolderPlus className="w-3.5 h-3.5 text-[#2962ff]" />
                      <span className="hidden sm:inline">Мои скрипты</span>
                    </button>
                  )}

                  {activeResult && (
                    <span
                      className={`hidden xl:inline-flex items-center gap-1 h-7 px-2 rounded text-[11px] font-semibold ${
                        activeResult.ok && errorCount === 0
                          ? 'bg-[#089981]/12 text-[#089981]'
                          : 'bg-[#f23645]/12 text-[#f23645]'
                      }`}
                    >
                      {activeResult.ok && errorCount === 0 ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          TV Pine v{activeResult.version} OK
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

                {/* Right IDE Actions */}
                <div className="flex flex-wrap items-center gap-1">
                  {(errorCount > 0 || warningCount > 0) && (
                    <button
                      onClick={handleAutoFixV6}
                      className="h-7 px-2 rounded-md bg-[#ff9800]/15 text-[#ff9800] text-[11px] font-semibold flex items-center gap-1"
                    >
                      <Wand2 className="w-3.5 h-3.5" /> v6
                    </button>
                  )}

                  <button
                    onClick={saveCurrentToMyScripts}
                    className="h-7 px-2.5 rounded-md bg-[#f0f3fa] dark:bg-[#2a2e39] hover:bg-[#089981] hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
                    title="Сохранить скрипт в «Мои скрипты» (Ctrl+S)"
                  >
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Сохранить</span>
                  </button>

                  <button
                    onClick={applyDraftToChart}
                    className={`h-7 px-2.5 sm:px-3 rounded-md text-white text-[11px] font-semibold flex items-center gap-1 ${
                      isDirty
                        ? 'bg-[#089981] hover:bg-[#067a67] ring-2 ring-[#089981]/30'
                        : 'bg-[#2962ff] hover:bg-[#1e53e5]'
                    }`}
                    title="Скомпилировать и обновить график (Ctrl+Enter)"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>{isDirty ? 'Применить *' : 'На график'}</span>
                  </button>

                  <button
                    onClick={copyForTradingView}
                    className="h-7 px-2.5 rounded-md bg-[#f0f3fa] dark:bg-[#2a2e39] hover:bg-[#2962ff] hover:text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
                    title="Скопировать готовый код для TradingView"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Для TV</span>
                  </button>

                  <button
                    onClick={downloadPineFile}
                    className="h-7 px-2 rounded-md bg-[#f0f3fa] dark:bg-[#2a2e39] hover:bg-[#e0e3eb] dark:hover:bg-[#363a45] text-[11px]"
                    title="Скачать .pine"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Mobile-only Sub-View Switcher (Code | Inputs | Console) */}
              <div className="lg:hidden flex items-center gap-1 px-2 py-1.5 bg-[#0e121b] border-b border-[#2a2e39] shrink-0">
                {[
                  { id: 'code' as const, label: 'Код Pine v6' },
                  { id: 'inputs' as const, label: `Параметры (${activeResult?.inputs.length || 0})` },
                  {
                    id: 'console' as const,
                    label: `Консоль TV${errorCount + warningCount > 0 ? ` (${errorCount + warningCount})` : ''}`,
                  },
                ].map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setMobilePinePane(m.id)}
                    className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                      mobilePinePane === m.id
                        ? 'bg-[#2962ff] text-white'
                        : 'bg-[#1e222d] text-[#9598a1]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {/* Responsive IDE Body */}
              <div className="flex-1 flex min-h-0 overflow-hidden">
                {/* Code Editor (Full width on mobile when code tab active; flex-1 on desktop) */}
                <div
                  className={`${
                    mobilePinePane === 'code' ? 'flex' : 'hidden lg:flex'
                  } flex-1 min-w-0 min-h-0`}
                >
                  <PineCodeEditor
                    value={draftCode}
                    onChange={(next) => {
                      setDraftCode(next);
                      setIsDirty(true);
                    }}
                    onRun={applyDraftToChart}
                    onSave={saveCurrentToMyScripts}
                    errorLine={activeResult?.errorLine}
                    validationIssues={activeResult?.validation}
                    execTimeMs={activeResult?.execTimeMs}
                    version={activeResult?.version}
                    isCompatible={Boolean(activeResult?.ok && errorCount === 0)}
                  />
                </div>

                {/* Mobile Inputs / Console full-width views */}
                {mobilePinePane === 'inputs' && (
                  <div className="lg:hidden flex-1 flex flex-col min-h-0 bg-white dark:bg-[#181c27]">
                    {renderInputsInspector()}
                  </div>
                )}
                {mobilePinePane === 'console' && (
                  <div className="lg:hidden flex-1 flex flex-col min-h-0 bg-white dark:bg-[#181c27]">
                    {renderConsoleInspector()}
                  </div>
                )}

                {/* Desktop Right Split Inspector */}
                <div className="hidden lg:flex w-[330px] xl:w-[370px] shrink-0 border-l border-[#e0e3eb] dark:border-[#2a2e39] flex-col bg-white dark:bg-[#181c27]">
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
                  </div>
                  {pineInspectorTab === 'inputs'
                    ? renderInputsInspector()
                    : renderConsoleInspector()}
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
                  <div className="text-sm font-bold">
                    Активный скрипт является индикатором (indicator)
                  </div>
                  <p className="text-xs text-[#787b86] max-w-md">
                    Чтобы запускать реальный бэктест и оптимизацию параметров, используйте скрипт с
                    объявлением <code className="text-[#2962ff]">strategy(...)</code>.
                  </p>
                  <button
                    onClick={() =>
                      addPineLayer(PINE_LAB_TEMPLATES[0].name, PINE_LAB_TEMPLATES[0].code)
                    }
                    className="mt-1 px-4 py-2 rounded-lg bg-[#2962ff] text-white text-xs font-semibold"
                  >
                    Добавить стратегию EMA Cross + RSI
                  </button>
                </div>
              ) : (
                <>
                  <div className="px-3 py-2 border-b border-[#e0e3eb] dark:border-[#2a2e39] bg-[#f8f9fd] dark:bg-[#181c27] flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div className="flex items-center gap-1.5 overflow-x-auto tv-hide-scrollbar">
                      {[
                        { id: 'overview' as const, label: 'Обзор' },
                        { id: 'trades' as const, label: `Сделки (${bt.totalTrades})` },
                        {
                          id: 'optimizer' as const,
                          label: 'Оптимизатор',
                          icon: <Sparkles className="w-3 h-3" />,
                        },
                      ].map((st) => (
                        <button
                          key={st.id}
                          onClick={() => setTesterSubTab(st.id)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap ${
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

                    <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums">
                      <span>
                        Прибыль:{' '}
                        <strong className={bt.netProfit >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>
                          {bt.netProfitPct >= 0 ? '+' : ''}
                          {bt.netProfitPct.toFixed(2)}%
                        </strong>
                      </span>
                      <span>
                        PF: <strong>{bt.profitFactor.toFixed(2)}</strong>
                      </span>
                      <span>
                        Просадка:{' '}
                        <strong className="text-[#f23645]">-{bt.maxDrawdownPct.toFixed(2)}%</strong>
                      </span>
                    </div>
                  </div>

                  {testerSubTab === 'overview' && (
                    <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 lg:grid-cols-12 gap-3">
                      <div className="lg:col-span-7 flex flex-col gap-2">
                        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2 text-[11px]">
                          {[
                            {
                              k: 'Прибыль',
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
                              k: 'Винрейт',
                              v: `${bt.winRatePct.toFixed(1)}%`,
                              sub: 'Win Rate',
                              col: bt.winRatePct >= 50 ? 'text-[#089981]' : '',
                            },
                            {
                              k: 'Фактор',
                              v: bt.profitFactor.toFixed(2),
                              sub: 'Profit Factor',
                              col: bt.profitFactor >= 1.3 ? 'text-[#089981]' : '',
                            },
                            {
                              k: 'Просадка',
                              v: `-${bt.maxDrawdownPct.toFixed(2)}%`,
                              sub: `$${bt.maxDrawdown.toFixed(0)}`,
                              col: 'text-[#f23645]',
                            },
                            {
                              k: 'Шарп',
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

                        {eqPoints && (
                          <div className="rounded-lg bg-[#f8f9fd] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-2.5">
                            <div className="flex items-center justify-between text-[11px] text-[#787b86] mb-1">
                              <span>Кривая капитала</span>
                              <span className="tabular-nums font-semibold text-[#131722] dark:text-white">
                                ${bt.finalEquity.toLocaleString('en-US', { maximumFractionDigits: 2 })}
                              </span>
                            </div>
                            <svg
                              viewBox="0 0 520 112"
                              className="w-full h-[110px]"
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

                      <div className="lg:col-span-5 rounded-lg bg-[#f8f9fd] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] p-3 text-xs space-y-1.5">
                        <div className="font-bold mb-1">Детальная статистика</div>
                        {[
                          ['Начальный капитал', `$${bt.initialCapital.toLocaleString('en-US')}`],
                          ['Конечный капитал', `$${bt.finalEquity.toLocaleString('en-US', { maximumFractionDigits: 2 })}`],
                          ['Валовая прибыль', `+$${bt.grossProfit.toFixed(2)}`],
                          ['Валовой убыток', `-$${bt.grossLoss.toFixed(2)}`],
                          ['Средняя сделка', `${bt.avgTrade >= 0 ? '+' : ''}$${bt.avgTrade.toFixed(2)}`],
                          ['Ср. прибыльная', `+$${bt.avgWin.toFixed(2)}`],
                          ['Ср. убыточная', `-$${bt.avgLoss.toFixed(2)}`],
                          ['Payoff Ratio', bt.payoffRatio.toFixed(2)],
                          ['Buy & Hold', `${bt.buyAndHoldPct >= 0 ? '+' : ''}${bt.buyAndHoldPct.toFixed(2)}%`],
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

                  {testerSubTab === 'trades' && (
                    <div className="flex-1 overflow-auto">
                      <table className="w-full min-w-[680px] text-[11px] tabular-nums">
                        <thead className="sticky top-0 bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                          <tr>
                            <th className="py-2 px-2.5 text-left">#</th>
                            <th className="py-2 px-2 text-left">Тип</th>
                            <th className="py-2 px-2 text-left">Вход</th>
                            <th className="py-2 px-2 text-right">Цена входа</th>
                            <th className="py-2 px-2 text-left">Выход</th>
                            <th className="py-2 px-2 text-right">Цена выхода</th>
                            <th className="py-2 px-2 text-left">Сигнал</th>
                            <th className="py-2 px-2 text-right">Прибыль $</th>
                            <th className="py-2 px-2 text-right">%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {bt.trades.map((tr) => (
                            <tr
                              key={tr.id}
                              className="border-b border-[#e0e3eb]/50 dark:border-[#2a2e39]/50"
                            >
                              <td className="py-2 px-2.5 text-[#787b86]">{tr.id}</td>
                              <td className="py-2 px-2">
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
                              <td className="py-2 px-2 text-[#787b86]">
                                {formatTsShort(tr.entryTime)}
                              </td>
                              <td className="py-2 px-2 text-right">{formatPrice(tr.entryPrice)}</td>
                              <td className="py-2 px-2 text-[#787b86]">
                                {formatTsShort(tr.exitTime)}
                              </td>
                              <td className="py-2 px-2 text-right">{formatPrice(tr.exitPrice)}</td>
                              <td className="py-2 px-2">{tr.exitComment}</td>
                              <td
                                className={`py-2 px-2 text-right font-bold ${
                                  tr.pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                                }`}
                              >
                                {tr.pnl >= 0 ? '+' : ''}${tr.pnl.toFixed(2)}
                              </td>
                              <td
                                className={`py-2 px-2 text-right font-semibold ${
                                  tr.pnlPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                                }`}
                              >
                                {tr.pnlPct >= 0 ? '+' : ''}
                                {tr.pnlPct.toFixed(2)}%
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {testerSubTab === 'optimizer' && (
                    <div className="flex-1 flex flex-col lg:flex-row min-h-0 overflow-y-auto lg:overflow-hidden">
                      <div className="w-full lg:w-[320px] shrink-0 p-3 border-b lg:border-b-0 lg:border-r border-[#e0e3eb] dark:border-[#2a2e39] bg-[#f8f9fd] dark:bg-[#181c27] space-y-2.5 text-xs">
                        <div className="font-bold flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-[#2962ff]" />
                          Подбор лучших параметров
                        </div>

                        <div>
                          <label className="text-[#787b86] block mb-0.5 text-[11px]">Параметр 1</label>
                          <select
                            value={optParam1}
                            onChange={(e) => setOptParam1(e.target.value)}
                            className="w-full h-8 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                          >
                            {numericInputs.map((inp) => (
                              <option key={inp.id} value={inp.id}>
                                {inp.title} ({inp.varName})
                              </option>
                            ))}
                          </select>
                          <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                            <input
                              type="number"
                              value={optMin1}
                              onChange={(e) => setOptMin1(e.target.value)}
                              placeholder="От"
                              className="h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                            />
                            <input
                              type="number"
                              value={optMax1}
                              onChange={(e) => setOptMax1(e.target.value)}
                              placeholder="До"
                              className="h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                            />
                            <input
                              type="number"
                              value={optStep1}
                              onChange={(e) => setOptStep1(e.target.value)}
                              placeholder="Шаг"
                              className="h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[#787b86] block mb-0.5 text-[11px]">
                            Параметр 2 (опционально)
                          </label>
                          <select
                            value={optParam2}
                            onChange={(e) => setOptParam2(e.target.value)}
                            className="w-full h-8 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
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
                            <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                              <input
                                type="number"
                                value={optMin2}
                                onChange={(e) => setOptMin2(e.target.value)}
                                className="h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                              />
                              <input
                                type="number"
                                value={optMax2}
                                onChange={(e) => setOptMax2(e.target.value)}
                                className="h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                              />
                              <input
                                type="number"
                                value={optStep2}
                                onChange={(e) => setOptStep2(e.target.value)}
                                className="h-7 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                              />
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="text-[#787b86] block mb-0.5 text-[11px]">Цель</label>
                          <select
                            value={optGoal}
                            onChange={(e) => setOptGoal(e.target.value as any)}
                            className="w-full h-8 px-2 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39]"
                          >
                            <option value="netProfitPct">Макс. чистая прибыль (%)</option>
                            <option value="profitFactor">Макс. Profit Factor</option>
                            <option value="sharpeRatio">Макс. Коэффициент Шарпа</option>
                            <option value="winRatePct">Макс. Винрейт (%)</option>
                          </select>
                        </div>

                        <button
                          onClick={runGridOptimization}
                          className="w-full h-9 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" /> Запустить перебор
                        </button>
                        {optMeta && <div className="text-[11px] text-[#089981]">{optMeta}</div>}
                      </div>

                      <div className="flex-1 overflow-auto">
                        {optRows.length === 0 ? (
                          <div className="h-full flex items-center justify-center text-xs text-[#787b86] p-6 text-center">
                            Нажмите «Запустить перебор», чтобы подобрать лучшие параметры на свечах{' '}
                            {activePane.symbol}.
                          </div>
                        ) : (
                          <table className="w-full min-w-[520px] text-[11px] tabular-nums">
                            <thead className="sticky top-0 bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
                              <tr>
                                <th className="py-2 px-2.5 text-left">#</th>
                                <th className="py-2 px-2 text-left">Параметры</th>
                                <th className="py-2 px-2 text-right">Прибыль %</th>
                                <th className="py-2 px-2 text-right">PF</th>
                                <th className="py-2 px-2 text-right">Винрейт</th>
                                <th className="py-2 px-2 text-right">Просадка</th>
                                <th className="py-2 px-2.5 text-right">Действие</th>
                              </tr>
                            </thead>
                            <tbody>
                              {optRows.map((row, idx) => (
                                <tr
                                  key={idx}
                                  className="border-b border-[#e0e3eb]/50 dark:border-[#2a2e39]/50"
                                >
                                  <td className="py-2 px-2.5 font-bold text-[#787b86]">{idx + 1}</td>
                                  <td className="py-2 px-2 font-mono">
                                    {Object.entries(row.params)
                                      .map(([k, v]) => `${k}=${v}`)
                                      .join(', ')}
                                  </td>
                                  <td
                                    className={`py-2 px-2 text-right font-bold ${
                                      row.netProfitPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                                    }`}
                                  >
                                    {row.netProfitPct >= 0 ? '+' : ''}
                                    {row.netProfitPct.toFixed(2)}%
                                  </td>
                                  <td className="py-2 px-2 text-right font-semibold">
                                    {row.profitFactor.toFixed(2)}
                                  </td>
                                  <td className="py-2 px-2 text-right">
                                    {row.winRatePct.toFixed(1)}%
                                  </td>
                                  <td className="py-2 px-2 text-right text-[#f23645]">
                                    -{row.maxDrawdownPct.toFixed(2)}%
                                  </td>
                                  <td className="py-2 px-2.5 text-right">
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
                                      className="px-2.5 py-1 rounded bg-[#2962ff]/15 text-[#2962ff] hover:bg-[#2962ff] hover:text-white font-semibold"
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
            <div className="flex-1 flex flex-col md:flex-row min-h-0 overflow-y-auto md:overflow-hidden">
              <div className="w-full md:w-[300px] shrink-0 border-b md:border-b-0 md:border-r border-[#e0e3eb] dark:border-[#2a2e39] p-3 flex flex-col justify-between bg-[#f8f9fd] dark:bg-[#181c27]">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold">
                      Заявка · {getShortTicker(activePane.symbol)}
                    </span>
                    <span className="text-xs font-bold tabular-nums text-[#2962ff]">
                      {formatPrice(curPrice)}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-1 text-xs">
                    {(['market', 'limit', 'stop'] as const).map((ot) => (
                      <button
                        key={ot}
                        onClick={() => setOrderType(ot)}
                        className={`h-7 rounded font-semibold ${
                          orderType === ot
                            ? 'bg-[#2962ff] text-white'
                            : 'bg-[#e0e3eb]/60 dark:bg-[#2a2e39] text-[#787b86]'
                        }`}
                      >
                        {ot === 'market' ? 'Рынок' : ot === 'limit' ? 'Лимит' : 'Стоп'}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-[#787b86] text-[11px]">Кол-во</label>
                      <input
                        type="number"
                        step="any"
                        value={qty}
                        onChange={(e) => setQty(e.target.value)}
                        className="w-full h-8 px-2 mt-0.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                      />
                    </div>
                    {orderType !== 'market' ? (
                      <div>
                        <label className="text-[#787b86] text-[11px]">Цена</label>
                        <input
                          type="number"
                          step="any"
                          value={limitPrice}
                          onChange={(e) => setLimitPrice(e.target.value)}
                          placeholder={formatPrice(curPrice)}
                          className="w-full h-8 px-2 mt-0.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="text-[#787b86] text-[11px]">Сумма</label>
                        <div className="h-8 px-2 mt-0.5 rounded bg-[#f0f3fa] dark:bg-[#131722] flex items-center tabular-nums font-semibold">
                          ${((Number(qty) || 0) * curPrice).toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <label className="text-[#787b86] text-[11px]">Stop Loss</label>
                      <input
                        type="number"
                        step="any"
                        value={sl}
                        onChange={(e) => setSl(e.target.value)}
                        placeholder="Необяз."
                        className="w-full h-8 px-2 mt-0.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[#787b86] text-[11px]">Take Profit</label>
                      <input
                        type="number"
                        step="any"
                        value={tp}
                        onChange={(e) => setTp(e.target.value)}
                        placeholder="Необяз."
                        className="w-full h-8 px-2 mt-0.5 rounded bg-white dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] tabular-nums outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-3">
                  <button
                    onClick={() => handleOrder('buy')}
                    className="h-9 rounded-lg bg-[#089981] hover:bg-[#067a67] text-white text-xs font-bold"
                  >
                    Купить (Long)
                  </button>
                  <button
                    onClick={() => handleOrder('sell')}
                    className="h-9 rounded-lg bg-[#f23645] hover:bg-[#d62839] text-white text-xs font-bold"
                  >
                    Продать (Short)
                  </button>
                </div>
              </div>

              <div className="flex-1 flex flex-col min-w-0">
                <div className="h-9 px-3 border-b border-[#e0e3eb] dark:border-[#2a2e39] flex items-center justify-between text-xs shrink-0">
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
                  <div className="flex items-center gap-3 text-[11px] tabular-nums">
                    <span>
                      Капитал: <strong>${equity.toLocaleString('en-US', { maximumFractionDigits: 0 })}</strong>
                    </span>
                    <button
                      onClick={() => resetPaperAccount()}
                      className="flex items-center gap-1 text-[#787b86] hover:text-[#2962ff]"
                    >
                      <RotateCcw className="w-3 h-3" /> Сброс
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-auto">
                  {tradeSubTab === 'positions' ? (
                    <table className="w-full min-w-[480px] text-[11px] tabular-nums">
                      <thead className="bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86]">
                        <tr>
                          <th className="py-2 px-3 text-left">Инструмент</th>
                          <th className="py-2 px-2 text-left">Сторона</th>
                          <th className="py-2 px-2 text-right">Кол-во</th>
                          <th className="py-2 px-2 text-right">Вход</th>
                          <th className="py-2 px-2 text-right">Текущая</th>
                          <th className="py-2 px-2 text-right">PnL</th>
                          <th className="py-2 px-3 text-right"></th>
                        </tr>
                      </thead>
                      <tbody>
                        {paperPositions.map((p) => {
                          const now = getPrice(p.symbol);
                          const pnl = (p.side === 'buy' ? now - p.entryPrice : p.entryPrice - now) * p.qty;
                          return (
                            <tr key={p.id} className="border-t border-[#e0e3eb]/50 dark:border-[#2a2e39]/50">
                              <td className="py-2 px-3 font-semibold">{p.symbol}</td>
                              <td className={`py-2 px-2 font-bold ${p.side === 'buy' ? 'text-[#089981]' : 'text-[#f23645]'}`}>
                                {p.side === 'buy' ? 'Long' : 'Short'}
                              </td>
                              <td className="py-2 px-2 text-right">{p.qty}</td>
                              <td className="py-2 px-2 text-right">{formatPrice(p.entryPrice)}</td>
                              <td className="py-2 px-2 text-right">{formatPrice(now)}</td>
                              <td className={`py-2 px-2 text-right font-bold ${pnl >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}`}>
                                {pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}
                              </td>
                              <td className="py-2 px-3 text-right">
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
                              Нет открытых позиций — откройте демо-сделку
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <table className="w-full min-w-[440px] text-[11px] tabular-nums">
                      <thead className="bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86]">
                        <tr>
                          <th className="py-2 px-3 text-left">Инструмент</th>
                          <th className="py-2 px-2 text-left">Тип</th>
                          <th className="py-2 px-2 text-right">Цена</th>
                          <th className="py-2 px-2 text-right">Кол-во</th>
                          <th className="py-2 px-2 text-left">Статус</th>
                          <th className="py-2 px-3 text-right">Отмена</th>
                        </tr>
                      </thead>
                      <tbody>
                        {paperOrders.map((o) => (
                          <tr key={o.id} className="border-t border-[#e0e3eb]/50 dark:border-[#2a2e39]/50">
                            <td className="py-2 px-3 font-semibold">{o.symbol}</td>
                            <td className="py-2 px-2">{o.orderType}</td>
                            <td className="py-2 px-2 text-right">{formatPrice(o.price)}</td>
                            <td className="py-2 px-2 text-right">{o.qty}</td>
                            <td className="py-2 px-2">{o.status}</td>
                            <td className="py-2 px-3 text-right">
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
