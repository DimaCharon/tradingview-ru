import React, { useState, useRef } from 'react';
import { useApp } from '../context/AppContext';
import { ChartTopBar } from '../components/chart/ChartTopBar';
import { RightDock } from '../components/chart/RightDock';
import { BottomDrawer, BottomTab } from '../components/chart/BottomDrawer';
import { IndicatorsModal } from '../components/chart/IndicatorsModal';
import { AlertModal } from '../components/chart/AlertModal';
import { PineChartCanvas } from '../components/chart/PineChartCanvas';
import { PineInputsModal } from '../components/chart/PineInputsModal';
import { TradingViewWidget } from '../components/TradingViewWidget';
import { getShortTicker, getWidgetChartSymbol } from '../utils/format';

export const ChartPage: React.FC = () => {
  const {
    theme,
    chartLayout,
    chartPanes,
    activePaneIndex,
    setActivePaneIndex,
    chartEngineMode,
    setActivePineLayerId,
  } = useApp();

  const [indicatorsOpen, setIndicatorsOpen] = useState(false);
  const [alertOpen, setAlertOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [requestedTab, setRequestedTab] = useState<{ tab: BottomTab; ts: number } | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const visibleCount = chartLayout === '1' ? 1 : chartLayout === '4' ? 4 : 2;
  const panesToRender = chartPanes.slice(0, visibleCount);

  const gridClass =
    chartLayout === '1'
      ? 'grid-cols-1 grid-rows-1'
      : chartLayout === '2v'
      ? 'grid-cols-1 md:grid-cols-2 grid-rows-1'
      : chartLayout === '2h'
      ? 'grid-cols-1 grid-rows-2'
      : 'grid-cols-1 md:grid-cols-2 grid-rows-2';

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="h-screen w-screen overflow-hidden flex flex-col bg-[#f0f3fa] dark:bg-[#0f1117] text-[#131722] dark:text-[#d1d4dc]"
    >
      {/* Top Supercharts Bar */}
      <ChartTopBar
        onOpenIndicators={() => setIndicatorsOpen(true)}
        onOpenAlert={() => setAlertOpen(true)}
        isFullscreen={isFullscreen}
        onToggleFullscreen={toggleFullscreen}
      />

      {/* Main Workspace Area: Pine Studio Canvas OR Multi-Chart Official TV Embed Grid + Bottom Drawer + Right Dock */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {chartEngineMode === 'pine' ? (
            <div className="flex-1 min-h-0 w-full relative">
              <PineChartCanvas
                onOpenPineEditor={(layerId) => {
                  setActivePineLayerId(layerId);
                  setRequestedTab({ tab: 'pine', ts: Date.now() });
                }}
                onOpenStrategyTester={() => {
                  setRequestedTab({ tab: 'tester', ts: Date.now() });
                }}
              />
            </div>
          ) : (
            <div className={`flex-1 min-h-0 grid gap-[2px] bg-[#e0e3eb] dark:bg-[#2a2e39] ${gridClass}`}>
              {panesToRender.map((pane, idx) => {
                const isSelected = idx === activePaneIndex;
                return (
                  <div
                    key={pane.id}
                    onMouseDown={() => setActivePaneIndex(idx)}
                    className={`relative w-full h-full min-h-0 bg-white dark:bg-[#131722] flex flex-col ${
                      visibleCount > 1 && isSelected ? 'ring-2 ring-inset ring-[#2962ff]' : ''
                    }`}
                  >
                    {visibleCount > 1 && (
                      <div
                        onClick={() => setActivePaneIndex(idx)}
                        className={`h-[22px] px-2 flex items-center justify-between text-[11px] font-semibold cursor-pointer border-b border-[#e0e3eb] dark:border-[#2a2e39] ${
                          isSelected
                            ? 'bg-[#2962ff]/12 text-[#2962ff]'
                            : 'bg-[#f8f9fd] dark:bg-[#181c27] text-[#787b86]'
                        }`}
                      >
                        <span>
                          Окно {idx + 1}: {getShortTicker(pane.symbol)} ({pane.interval})
                        </span>
                        {isSelected && <span className="text-[10px]">Активно</span>}
                      </div>
                    )}
                    <div className="flex-1 min-h-0 w-full">
                      <TradingViewWidget
                        widget="advanced-chart"
                        config={{
                          autosize: true,
                          symbol: getWidgetChartSymbol(pane.symbol),
                          interval: pane.interval,
                          timezone: 'Europe/Moscow',
                          theme: theme,
                          backgroundColor: theme === 'dark' ? '#131722' : '#ffffff',
                          gridColor:
                            theme === 'dark'
                              ? 'rgba(42, 46, 57, 0.35)'
                              : 'rgba(240, 243, 250, 0.9)',
                          style: pane.style,
                          locale: 'ru',
                          allow_symbol_change: true,
                          hide_side_toolbar: false,
                          hide_top_toolbar: false,
                          hide_legend: false,
                          withdateranges: true,
                          save_image: true,
                          details: false,
                          hotlist: false,
                          calendar: false,
                          studies: pane.studies,
                          compareSymbols: pane.compareSymbols.map((s) => ({
                            symbol: s,
                            position: 'SameScale',
                          })),
                          support_host: 'https://www.tradingview.com',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Bottom Drawer (Pine v6 IDE, Real Strategy Tester + Optimizer, Paper Trading, Screener) */}
          <BottomDrawer requestedTab={requestedTab} />
        </div>

        {/* Right Dock (Watchlist, Details, Alerts, News, Hotlists, Calendar, Ideas, Calc) */}
        <RightDock onOpenAlertModal={() => setAlertOpen(true)} />
      </div>

      {/* Supercharts Modals */}
      <IndicatorsModal open={indicatorsOpen} onClose={() => setIndicatorsOpen(false)} />
      <AlertModal open={alertOpen} onClose={() => setAlertOpen(false)} />
      <PineInputsModal />
    </div>
  );
};
