import React from 'react';
import { X, RotateCcw, Copy, Save, SlidersHorizontal, CheckCircle2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { applyInputsToPineCode } from '../../engine/pine/validator';

export const PineInputsModal: React.FC = () => {
  const {
    pineSettingsLayerId,
    setPineSettingsLayerId,
    pineLayers,
    pineResults,
    setPineInputOverride,
    resetPineInputOverrides,
    commitPineInputsToCode,
    pushToast,
  } = useApp();

  if (!pineSettingsLayerId) return null;
  const layer = pineLayers.find((l) => l.id === pineSettingsLayerId);
  const res = pineResults[pineSettingsLayerId];
  if (!layer || !res) return null;

  const hasOverrides = Object.keys(layer.inputOverrides || {}).length > 0;

  const copyTunedCode = () => {
    const readyCode = applyInputsToPineCode(layer.code, res.inputs, layer.inputOverrides);
    navigator.clipboard?.writeText(readyCode);
    pushToast(
      'Код Pine v6 скопирован для TradingView!',
      'Вставьте его в Pine Editor на ru.tradingview.com — все отточенные параметры уже внутри',
      'success'
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-[1px] p-0 sm:p-4"
      onClick={() => setPineSettingsLayerId(null)}
    >
      <div
        className="w-full max-w-[460px] rounded-t-2xl sm:rounded-xl bg-white dark:bg-[#1e222d] border-t sm:border border-[#e0e3eb] dark:border-[#2a2e39] shadow-2xl overflow-hidden pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#e0e3eb] dark:border-[#2a2e39]">
          <div className="flex items-center gap-2 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-[#2962ff] shrink-0" />
            <div className="truncate">
              <div className="text-sm font-bold truncate">{res.title || layer.name}</div>
              <div className="text-[11px] text-[#787b86]">
                Аргументы (Inputs) — изменения применяются к графику мгновенно
              </div>
            </div>
          </div>
          <button
            onClick={() => setPineSettingsLayerId(null)}
            className="p-1.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Live Backtest Mini Strip if Strategy */}
        {res.backtest && (
          <div className="grid grid-cols-4 gap-2 px-4 py-2 bg-[#f8f9fd] dark:bg-[#131722] border-b border-[#e0e3eb] dark:border-[#2a2e39] text-[11px]">
            <div>
              <div className="text-[#787b86]">Прибыль</div>
              <div
                className={`font-bold tabular-nums ${
                  res.backtest.netProfitPct >= 0 ? 'text-[#089981]' : 'text-[#f23645]'
                }`}
              >
                {res.backtest.netProfitPct >= 0 ? '+' : ''}
                {res.backtest.netProfitPct.toFixed(2)}%
              </div>
            </div>
            <div>
              <div className="text-[#787b86]">Винрейт</div>
              <div className="font-bold tabular-nums">{res.backtest.winRatePct.toFixed(1)}%</div>
            </div>
            <div>
              <div className="text-[#787b86]">Фактор</div>
              <div className="font-bold tabular-nums">{res.backtest.profitFactor.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[#787b86]">Просадка</div>
              <div className="font-bold tabular-nums text-[#f23645]">
                -{res.backtest.maxDrawdownPct.toFixed(2)}%
              </div>
            </div>
          </div>
        )}

        {/* Inputs List */}
        <div className="p-4 space-y-3 max-h-[55vh] overflow-y-auto">
          {res.inputs.length === 0 ? (
            <div className="text-center py-6 text-xs text-[#787b86]">
              В этом скрипте не объявлено ни одного параметра <code className="text-[#2962ff]">input.*()</code>.
              Добавьте, например, <code className="text-[#2962ff]">len = input.int(14, "Период")</code>.
            </div>
          ) : (
            res.inputs.map((inp) => {
              const curVal = inp.id in layer.inputOverrides ? layer.inputOverrides[inp.id] : inp.defval;
              return (
                <div key={inp.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-3">
                    <label className="text-xs font-medium text-[#131722] dark:text-[#d1d4dc]">
                      {inp.title}
                      <span className="ml-1.5 text-[10px] text-[#787b86] font-mono">
                        ({inp.varName})
                      </span>
                    </label>

                    {inp.type === 'bool' ? (
                      <button
                        onClick={() => setPineInputOverride(layer.id, inp.id, !curVal)}
                        className={`w-10 h-5 rounded-full transition-colors p-0.5 ${
                          curVal ? 'bg-[#2962ff]' : 'bg-[#787b86]/40'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full bg-white transition-transform ${
                            curVal ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    ) : inp.type === 'source' || (inp.type === 'string' && inp.options?.length) ? (
                      <select
                        value={String(curVal)}
                        onChange={(e) => setPineInputOverride(layer.id, inp.id, e.target.value)}
                        className="px-2.5 py-1 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-xs font-medium"
                      >
                        {(inp.options || ['close', 'open', 'high', 'low', 'hl2', 'hlc3', 'ohlc4']).map(
                          (opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          )
                        )}
                      </select>
                    ) : inp.type === 'color' ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={String(curVal).startsWith('#') ? String(curVal).slice(0, 7) : '#2962ff'}
                          onChange={(e) => setPineInputOverride(layer.id, inp.id, e.target.value)}
                          className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                        />
                        <span className="text-[11px] font-mono text-[#787b86]">{String(curVal)}</span>
                      </div>
                    ) : inp.type === 'string' ? (
                      <input
                        type="text"
                        value={String(curVal)}
                        onChange={(e) => setPineInputOverride(layer.id, inp.id, e.target.value)}
                        className="w-36 px-2.5 py-1 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-xs"
                      />
                    ) : (
                      <input
                        type="number"
                        value={curVal}
                        min={inp.minval}
                        max={inp.maxval}
                        step={inp.step ?? (inp.type === 'float' ? 0.1 : 1)}
                        onChange={(e) => {
                          const v = inp.type === 'int' ? Math.round(Number(e.target.value)) : Number(e.target.value);
                          if (Number.isFinite(v)) setPineInputOverride(layer.id, inp.id, v);
                        }}
                        className="w-24 px-2 py-1 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-xs font-semibold tabular-nums text-right"
                      />
                    )}
                  </div>

                  {/* Interactive Live Slider for numeric inputs */}
                  {(inp.type === 'int' || inp.type === 'float') && (
                    <input
                      type="range"
                      min={inp.minval ?? (inp.type === 'float' ? 0.1 : 1)}
                      max={inp.maxval ?? Math.max(Number(inp.defval) * 4, 100)}
                      step={inp.step ?? (inp.type === 'float' ? 0.1 : 1)}
                      value={Number(curVal)}
                      onChange={(e) => {
                        const v = inp.type === 'int' ? Math.round(Number(e.target.value)) : Number(e.target.value);
                        setPineInputOverride(layer.id, inp.id, v);
                      }}
                      className="w-full h-1.5 accent-[#2962ff] cursor-pointer"
                    />
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-[#e0e3eb] dark:border-[#2a2e39] bg-[#f8f9fd] dark:bg-[#131722] flex flex-wrap items-center justify-between gap-2">
          <button
            onClick={() => resetPineInputOverrides(layer.id)}
            disabled={!hasOverrides}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#787b86] hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] disabled:opacity-40"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Сбросить
          </button>

          <div className="flex items-center gap-2">
            {hasOverrides && (
              <button
                onClick={() => commitPineInputsToCode(layer.id)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#089981] hover:bg-[#067a67] text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" /> Записать в код Pine
              </button>
            )}
            <button
              onClick={copyTunedCode}
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-xs font-semibold"
            >
              <Copy className="w-3.5 h-3.5" /> Копировать для TV
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
