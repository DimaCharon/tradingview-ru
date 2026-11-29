import React, { useEffect, useRef, useState } from 'react';
import {
  createChart,
  createSeriesMarkers,
  CandlestickSeries,
  BarSeries,
  LineSeries,
  AreaSeries,
  HistogramSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  UTCTimestamp,
  IChartApi,
  ISeriesApi,
} from 'lightweight-charts';
import {
  Eye,
  EyeOff,
  Settings,
  Code2,
  X,
  Play,
  Pause,
  SkipForward,
  FastForward,
  Minus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Layers,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { formatPrice, getShortTicker } from '../../utils/format';
import { subscribeRealtimePrice } from '../../utils/realtimeFeed';
import { OHLCVCandle } from '../../engine/pine/types';

function intervalToStepSeconds(interval: string): number {
  const map: Record<string, number> = {
    '1': 60,
    '5': 300,
    '15': 900,
    '30': 1800,
    '60': 3600,
    '240': 14400,
    D: 86400,
    W: 604800,
    M: 2592000,
  };
  return map[interval] || 3600;
}

function formatCountdown(remSec: number): string {
  const s = Math.max(0, Math.floor(remSec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

interface PineChartCanvasProps {
  onOpenPineEditor: (layerId: string) => void;
  onOpenStrategyTester: () => void;
}

export const PineChartCanvas: React.FC<PineChartCanvasProps> = ({
  onOpenPineEditor,
  onOpenStrategyTester,
}) => {
  const {
    theme,
    activePane,
    candles,
    visibleCandles,
    candlesSource,
    candlesLoading,
    candlesLoadingMore,
    candlesHasMore,
    reloadCandles,
    loadMoreCandles,
    appendLiveBar,
    updateLiveQuote,
    barReplayIndex,
    setBarReplayIndex,
    pineLayers,
    pineResults,
    togglePineLayerVisible,
    removePineLayer,
    setActivePineLayerId,
    setPineSettingsLayerId,
  } = useApp();

  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const mainSeriesRef = useRef<ISeriesApi<any> | null>(null);
  const volSeriesRef = useRef<ISeriesApi<any> | null>(null);
  const liveCandleRef = useRef<OHLCVCandle | null>(null);
  const lastQuoteSyncRef = useRef<number>(0);
  const styleRef = useRef<string>(activePane.style);
  styleRef.current = activePane.style;
  const [liveBar, setLiveBar] = useState<OHLCVCandle | null>(null);
  const [liveStream, setLiveStream] = useState<{
    active: boolean;
    source: string;
    isWs: boolean;
    bid?: number;
    ask?: number;
    dir: 'up' | 'down' | 'flat';
  }>({ active: false, source: '', isWs: false, dir: 'flat' });
  const [barCountdown, setBarCountdown] = useState<string>('');
  const savedRangeRef = useRef<{ from: number; to: number } | null>(null);
  const prevSeriesMetaRef = useRef<{ key: string; firstTime: number; count: number }>({
    key: '',
    firstTime: 0,
    count: 0,
  });
  const historyCtrlRef = useRef({
    hasMore: candlesHasMore,
    loadingMore: candlesLoadingMore,
    loading: candlesLoading,
    isReplay: barReplayIndex !== null,
    loadMore: loadMoreCandles,
  });
  historyCtrlRef.current = {
    hasMore: candlesHasMore,
    loadingMore: candlesLoadingMore,
    loading: candlesLoading,
    isReplay: barReplayIndex !== null,
    loadMore: loadMoreCandles,
  };
  const [hoveredCandle, setHoveredCandle] = useState<{
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
    time: number;
  } | null>(null);

  // Interactive user price lines (Support/Resistance levels)
  const [placingHLine, setPlacingHLine] = useState(false);
  const [userLevels, setUserLevels] = useState<{ id: string; price: number }[]>([]);
  const [legendExpanded, setLegendExpanded] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  // Bar Replay playback state
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState<number>(350);

  useEffect(() => {
    setUserLevels([]);
  }, [activePane.symbol]);

  useEffect(() => {
    if (!replayPlaying || barReplayIndex === null) return;
    if (barReplayIndex >= candles.length) {
      setReplayPlaying(false);
      return;
    }
    const timer = window.setInterval(() => {
      setBarReplayIndex((prev) => {
        if (prev === null || prev >= candles.length) {
          setReplayPlaying(false);
          return candles.length;
        }
        return prev + 1;
      });
    }, replaySpeed);
    return () => window.clearInterval(timer);
  }, [replayPlaying, barReplayIndex, candles.length, replaySpeed, setBarReplayIndex]);

  // Build / rebuild lightweight-charts canvas on data / layers / theme / style changes
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const isDark = theme === 'dark';
    const bg = isDark ? '#131722' : '#ffffff';
    const textCol = isDark ? '#b2b5be' : '#131722';
    const gridCol = isDark ? 'rgba(42, 46, 57, 0.55)' : 'rgba(224, 227, 235, 0.7)';
    const borderCol = isDark ? '#2a2e39' : '#e0e3eb';

    const chart = createChart(el, {
      width: el.clientWidth,
      height: el.clientHeight,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: textCol,
        fontFamily: '-apple-system, BlinkMacSystemFont, "Trebuchet MS", Roboto, Ubuntu, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: gridCol },
        horzLines: { color: gridCol },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: isDark ? '#5d606b' : '#9598a1', style: LineStyle.Dashed },
        horzLine: { color: isDark ? '#5d606b' : '#9598a1', style: LineStyle.Dashed },
      },
      rightPriceScale: {
        borderColor: borderCol,
        scaleMargins: { top: 0.08, bottom: 0.16 },
      },
      timeScale: {
        borderColor: borderCol,
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 8,
      },
      localization: {
        locale: 'ru-RU',
      },
    });
    chartRef.current = chart;

    if (!visibleCandles.length) {
      return () => {
        chart.remove();
        chartRef.current = null;
      };
    }

    // Collect barcolor overrides from visible Pine layers
    const barColorMap = new Map<number, string>();
    for (const layer of pineLayers) {
      if (!layer.visible) continue;
      const res = pineResults[layer.id];
      if (!res?.ok) continue;
      for (const bc of res.barColors) {
        barColorMap.set(bc.time, bc.color);
      }
    }

    // 1. Main Price Series (Pane 0)
    const style = activePane.style;
    let mainSeries: ISeriesApi<any>;
    if (style === '0') {
      mainSeries = chart.addSeries(
        BarSeries,
        { upColor: '#089981', downColor: '#f23645' },
        0
      );
      mainSeries.setData(
        visibleCandles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
          color: barColorMap.get(c.time),
        }))
      );
    } else if (style === '2') {
      mainSeries = chart.addSeries(
        LineSeries,
        { color: '#2962ff', lineWidth: 2 },
        0
      );
      mainSeries.setData(
        visibleCandles.map((c) => ({ time: c.time as UTCTimestamp, value: c.close }))
      );
    } else if (style === '3') {
      mainSeries = chart.addSeries(
        AreaSeries,
        {
          lineColor: '#2962ff',
          topColor: 'rgba(41, 98, 255, 0.28)',
          bottomColor: 'rgba(41, 98, 255, 0.02)',
          lineWidth: 2,
        },
        0
      );
      mainSeries.setData(
        visibleCandles.map((c) => ({ time: c.time as UTCTimestamp, value: c.close }))
      );
    } else {
      // Candlesticks (default '1' or Hollow '9')
      const hollow = style === '9';
      mainSeries = chart.addSeries(
        CandlestickSeries,
        {
          upColor: hollow ? 'transparent' : '#089981',
          downColor: '#f23645',
          borderUpColor: '#089981',
          borderDownColor: '#f23645',
          wickUpColor: '#089981',
          wickDownColor: '#f23645',
        },
        0
      );
      mainSeries.setData(
        visibleCandles.map((c) => {
          const overrideCol = barColorMap.get(c.time);
          return {
            time: c.time as UTCTimestamp,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
            ...(overrideCol
              ? { color: overrideCol, borderColor: overrideCol, wickColor: overrideCol }
              : {}),
          };
        })
      );
    }
    mainSeriesRef.current = mainSeries;
    liveCandleRef.current = visibleCandles.length ? { ...visibleCandles[visibleCandles.length - 1] } : null;

    // 2. Subtle Volume Histogram on Pane 0 bottom
    const hasVol = visibleCandles.some((c) => c.volume > 0);
    volSeriesRef.current = null;
    if (hasVol) {
      const volSeries = chart.addSeries(
        HistogramSeries,
        {
          priceFormat: { type: 'volume' },
          priceScaleId: 'volume',
          lastValueVisible: false,
          priceLineVisible: false,
        },
        0
      );
      chart.priceScale('volume', 0).applyOptions({
        scaleMargins: { top: 0.84, bottom: 0 },
      });
      volSeries.setData(
        visibleCandles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(8, 153, 129, 0.25)' : 'rgba(242, 54, 69, 0.25)',
        }))
      );
      volSeriesRef.current = volSeries;
    }

    // 3. User-placed Horizontal Levels
    for (const lvl of userLevels) {
      mainSeries.createPriceLine({
        price: lvl.price,
        color: '#2962ff',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'Уровень',
      });
    }

    // 4. Render ALL visible Pine Script Layers (Overlay on Pane 0, Oscillators on Pane 1, 2, ...)
    const overlayMarkers: any[] = [];
    let nextSubPane = 1;

    for (const layer of pineLayers) {
      if (!layer.visible) continue;
      const res = pineResults[layer.id];
      if (!res?.ok) continue;

      const paneIdx = res.overlay ? 0 : nextSubPane++;
      let firstSubSeries: ISeriesApi<any> | null = null;

      // Render bgcolor highlights as subtle vertical histogram columns on Pane 0
      if (res.overlay && res.bgColors.length > 0) {
        const bgSeries = chart.addSeries(
          HistogramSeries,
          {
            priceScaleId: `bg_${layer.id}`,
            lastValueVisible: false,
            priceLineVisible: false,
          },
          0
        );
        chart.priceScale(`bg_${layer.id}`, 0).applyOptions({
          scaleMargins: { top: 0, bottom: 0 },
        });
        const bgMap = new Map<number, string>();
        for (const pt of res.bgColors) bgMap.set(pt.time, pt.color);
        bgSeries.setData(
          visibleCandles.map((c) => {
            const col = bgMap.get(c.time);
            return {
              time: c.time as UTCTimestamp,
              value: col ? 1 : 0,
              color: col || 'transparent',
            };
          })
        );
      }

      // Render each plot()
      for (const plot of res.plots) {
        const cleanData = plot.data
          .filter((d) => d.value !== null && Number.isFinite(d.value))
          .map((d) => ({
            time: d.time as UTCTimestamp,
            value: d.value as number,
            ...(d.color ? { color: d.color } : {}),
          }));
        if (!cleanData.length) continue;

        let s: ISeriesApi<any>;
        if (plot.style === 'histogram' || plot.style === 'columns') {
          s = chart.addSeries(
            HistogramSeries,
            {
              color: plot.color,
              lastValueVisible: true,
              priceLineVisible: false,
            },
            paneIdx
          );
        } else if (plot.style === 'area') {
          s = chart.addSeries(
            AreaSeries,
            {
              lineColor: plot.color,
              topColor: 'rgba(41, 98, 255, 0.22)',
              bottomColor: 'rgba(41, 98, 255, 0.02)',
              lineWidth: Math.min(4, Math.max(1, plot.linewidth)) as any,
              lastValueVisible: true,
              priceLineVisible: false,
            },
            paneIdx
          );
        } else {
          s = chart.addSeries(
            LineSeries,
            {
              color: plot.color,
              lineWidth: Math.min(4, Math.max(1, plot.linewidth)) as any,
              lineType: plot.style === 'stepline' ? 1 : 0,
              lastValueVisible: true,
              priceLineVisible: false,
              pointMarkersVisible: plot.style === 'circles' || plot.style === 'cross',
              pointMarkersRadius: plot.style === 'circles' ? 3 : 2,
            },
            paneIdx
          );
        }
        s.setData(cleanData);
        if (!firstSubSeries) firstSubSeries = s;
      }

      // Render hline() levels
      const hlineHost = res.overlay ? mainSeries : firstSubSeries;
      if (hlineHost) {
        for (const hl of res.hlines) {
          hlineHost.createPriceLine({
            price: hl.price,
            color: hl.color,
            lineWidth: Math.min(4, Math.max(1, hl.linewidth)) as any,
            lineStyle:
              hl.linestyle === 'solid'
                ? LineStyle.Solid
                : hl.linestyle === 'dotted'
                ? LineStyle.Dotted
                : LineStyle.Dashed,
            axisLabelVisible: true,
            title: hl.title,
          });
        }
      }

      // Render markers (plotshape / strategy entries & exits)
      if (res.markers.length > 0) {
        const sortedMarkers = res.markers
          .slice()
          .sort((a, b) => a.time - b.time)
          .map((m) => ({
            time: m.time as UTCTimestamp,
            position: m.position,
            shape: m.shape,
            color: m.color,
            text: m.text,
          }));
        if (res.overlay) {
          overlayMarkers.push(...sortedMarkers);
        } else if (firstSubSeries) {
          createSeriesMarkers(firstSubSeries, sortedMarkers);
        }
      }
    }

    if (overlayMarkers.length > 0) {
      overlayMarkers.sort((a, b) => Number(a.time) - Number(b.time));
      createSeriesMarkers(mainSeries, overlayMarkers);
    }

    // Balance pane heights nicely (Main chart 74%, each sub-pane 26%)
    try {
      const panes = chart.panes();
      if (panes.length > 1) {
        panes[0].setStretchFactor(3);
        for (let i = 1; i < panes.length; i++) {
          panes[i].setStretchFactor(1);
        }
      }
    } catch {}

    // Crosshair hover OHLCV readout
    const candleMap = new Map(visibleCandles.map((c) => [c.time, c]));
    chart.subscribeCrosshairMove((param) => {
      if (!param.time) {
        setHoveredCandle(null);
        return;
      }
      const c = candleMap.get(Number(param.time));
      if (c) setHoveredCandle(c);
    });

    // Click to place Support/Resistance horizontal level
    chart.subscribeClick((param) => {
      if (!placingHLine || !param.point) return;
      const price = mainSeries.coordinateToPrice(param.point.y);
      if (price !== null && Number.isFinite(price)) {
        setUserLevels((prev) => [...prev, { id: `lvl-${Date.now()}`, price }]);
        setPlacingHLine(false);
      }
    });

    // Preserve viewport across infinite-scroll history prepends & indicator toggles (1:1 TradingView behavior!)
    const seriesKey = `${activePane.symbol}|${activePane.interval}`;
    const prevMeta = prevSeriesMetaRef.current;
    const newFirstTime = visibleCandles[0]?.time ?? 0;
    let appliedRange: { from: number; to: number } | null = null;

    if (prevMeta.key === seriesKey && savedRangeRef.current) {
      if (prevMeta.firstTime > 0 && newFirstTime < prevMeta.firstTime) {
        const foundIdx = visibleCandles.findIndex((c) => c.time === prevMeta.firstTime);
        const shift = foundIdx >= 0 ? foundIdx : Math.max(0, visibleCandles.length - prevMeta.count);
        appliedRange = {
          from: savedRangeRef.current.from + shift,
          to: savedRangeRef.current.to + shift,
        };
      } else if (visibleCandles.length > prevMeta.count && savedRangeRef.current.to >= prevMeta.count - 3) {
        // Follow newly opened live bar smoothly at the right edge
        const delta = visibleCandles.length - prevMeta.count;
        appliedRange = {
          from: savedRangeRef.current.from + delta,
          to: savedRangeRef.current.to + delta,
        };
      } else {
        appliedRange = { ...savedRangeRef.current };
      }
      savedRangeRef.current = appliedRange;
      chart.timeScale().setVisibleLogicalRange(appliedRange);
    } else if (visibleCandles.length > 150) {
      appliedRange = {
        from: visibleCandles.length - 150,
        to: visibleCandles.length + 8,
      };
      savedRangeRef.current = appliedRange;
      chart.timeScale().setVisibleLogicalRange(appliedRange);
    } else {
      savedRangeRef.current = null;
      chart.timeScale().fitContent();
    }

    prevSeriesMetaRef.current = {
      key: seriesKey,
      firstTime: newFirstTime,
      count: visibleCandles.length,
    };

    // Infinite historical scroll-back listener: auto-load older real bars when scrolling/zooming left!
    let disposed = false;
    let loadThrottleTimer: number | null = null;
    const maybeLoadOlderHistory = (range: { from: number; to: number } | null) => {
      if (disposed || !range) return;
      savedRangeRef.current = { from: range.from, to: range.to };
      const ctrl = historyCtrlRef.current;
      if (range.from < 60 && ctrl.hasMore && !ctrl.loadingMore && !ctrl.loading && !ctrl.isReplay) {
        if (loadThrottleTimer) window.clearTimeout(loadThrottleTimer);
        loadThrottleTimer = window.setTimeout(() => {
          if (disposed) return;
          const latestCtrl = historyCtrlRef.current;
          if (latestCtrl.hasMore && !latestCtrl.loadingMore && !latestCtrl.loading && !latestCtrl.isReplay) {
            latestCtrl.loadMore();
          }
        }, 120);
      }
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(maybeLoadOlderHistory);

    // If user zoomed out so far that left edge is still visible right after prepend, keep pulling seamlessly
    if (appliedRange && appliedRange.from < 50) {
      maybeLoadOlderHistory(appliedRange);
    }

    // Resize observer
    const ro = new ResizeObserver(() => {
      if (!containerRef.current || !chartRef.current) return;
      chartRef.current.applyOptions({
        width: containerRef.current.clientWidth,
        height: containerRef.current.clientHeight,
      });
    });
    ro.observe(el);

    return () => {
      disposed = true;
      if (loadThrottleTimer) window.clearTimeout(loadThrottleTimer);
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      mainSeriesRef.current = null;
      volSeriesRef.current = null;
    };
  }, [
    theme,
    visibleCandles,
    activePane.symbol,
    activePane.interval,
    activePane.style,
    pineLayers,
    pineResults,
    userLevels,
    placingHLine,
  ]);

  // Real-Time WebSocket / Live Feed subscription -> 60fps direct series update (ZERO flicker!)
  useEffect(() => {
    setLiveBar(null);
    setLiveStream({ active: false, source: '', isWs: false, dir: 'flat' });
    if (barReplayIndex !== null) return;

    const sym = activePane.symbol;
    const iv = activePane.interval;
    const step = intervalToStepSeconds(iv);

    const unsubscribe = subscribeRealtimePrice(sym, iv, (tick) => {
      const nowMs = Date.now();
      const series = mainSeriesRef.current;
      const cur = liveCandleRef.current;

      // Update live Watchlist / Demo PnL / Price Alerts (throttled ~500ms)
      if (nowMs - lastQuoteSyncRef.current >= 450) {
        lastQuoteSyncRef.current = nowMs;
        updateLiveQuote(sym, tick.price, tick.changePct);
      }

      const prevClose = cur?.close ?? tick.price;
      const dir: 'up' | 'down' | 'flat' =
        tick.price > prevClose ? 'up' : tick.price < prevClose ? 'down' : 'flat';

      setLiveStream({
        active: true,
        source: tick.source,
        isWs: tick.isWebSocket,
        bid: tick.bid,
        ask: tick.ask,
        dir,
      });

      if (!cur || !series) return;

      const rawBucket = Math.floor(tick.timeSec / step) * step;
      const barTime = rawBucket < cur.time ? cur.time : rawBucket;

      const pushToSeries = (bar: OHLCVCandle) => {
        try {
          const st = styleRef.current;
          if (st === '2' || st === '3') {
            series.update({ time: bar.time as UTCTimestamp, value: bar.close });
          } else {
            series.update({
              time: bar.time as UTCTimestamp,
              open: bar.open,
              high: bar.high,
              low: bar.low,
              close: bar.close,
            });
          }
          if (volSeriesRef.current && bar.volume > 0) {
            volSeriesRef.current.update({
              time: bar.time as UTCTimestamp,
              value: bar.volume,
              color: bar.close >= bar.open ? 'rgba(8, 153, 129, 0.25)' : 'rgba(242, 54, 69, 0.25)',
            });
          }
        } catch {}
      };

      if (barTime === cur.time) {
        const updated: OHLCVCandle = {
          time: cur.time,
          open: cur.open,
          high: Math.max(cur.high, tick.high ?? tick.price, tick.price),
          low: Math.min(cur.low, tick.low ?? tick.price, tick.price),
          close: tick.price,
          volume: tick.volume !== undefined ? Math.max(cur.volume, tick.volume) : cur.volume,
        };
        liveCandleRef.current = updated;
        pushToSeries(updated);
        setLiveBar(updated);
      } else if (barTime > cur.time) {
        // Current candle just closed & new candle opened -> recalculate Pine indicators!
        const closedPrev = { ...cur };
        const fresh: OHLCVCandle = {
          time: barTime,
          open: tick.open ?? cur.close,
          high: Math.max(tick.open ?? cur.close, tick.high ?? tick.price, tick.price),
          low: Math.min(tick.open ?? cur.close, tick.low ?? tick.price, tick.price),
          close: tick.price,
          volume: tick.volume ?? 0,
        };
        liveCandleRef.current = fresh;
        pushToSeries(fresh);
        setLiveBar(fresh);
        appendLiveBar(closedPrev);
        appendLiveBar(fresh);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [activePane.symbol, activePane.interval, barReplayIndex, appendLiveBar, updateLiveQuote]);

  // Authentic TradingView live bar countdown timer (updates every second!)
  useEffect(() => {
    if (barReplayIndex !== null) {
      setBarCountdown('');
      return;
    }
    const step = intervalToStepSeconds(activePane.interval);
    const updateTimer = () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const nextClose = (Math.floor(nowSec / step) + 1) * step;
      setBarCountdown(formatCountdown(nextClose - nowSec));
    };
    updateTimer();
    const id = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(id);
  }, [activePane.interval, barReplayIndex]);

  const exchange = activePane.symbol.includes(':') ? activePane.symbol.split(':')[0] : '';
  const ticker = getShortTicker(activePane.symbol);
  const displayCandle = hoveredCandle || liveBar || visibleCandles[visibleCandles.length - 1];
  const prevCandle =
    visibleCandles.length >= 2 ? visibleCandles[visibleCandles.length - 2] : displayCandle;
  const barChg =
    displayCandle && prevCandle && prevCandle.close > 0
      ? ((displayCandle.close - displayCandle.open) / displayCandle.open) * 100
      : 0;

  return (
    <div className="relative w-full h-full flex flex-col bg-white dark:bg-[#131722] select-none overflow-hidden">
      {/* Main Interactive Canvas */}
      <div
        ref={containerRef}
        className={`flex-1 w-full h-full ${placingHLine ? 'cursor-crosshair' : ''}`}
      />

      {/* Top-Left TradingView Authentic Legend & Pine Layers Stack */}
      <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2.5 z-10 pointer-events-none flex flex-col gap-1 max-w-[82%] sm:max-w-[78%]">
        {/* Symbol + OHLCV Live Header */}
        <div className="pointer-events-auto inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2 py-1 rounded-lg bg-white/85 dark:bg-[#131722]/85 backdrop-blur-sm border border-[#e0e3eb]/80 dark:border-[#2a2e39]/80 text-[11px] sm:text-[12px]">
          <span className="font-bold text-[#131722] dark:text-[#f0f3fa]">{ticker}</span>
          <span className="text-[10px] sm:text-[11px] text-[#787b86]">
            · {activePane.interval}
            <span className="hidden sm:inline"> · {exchange || 'MARKET'}</span>
          </span>
          {liveStream.active ? (
            <span
              className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-[#089981]/15 text-[#089981] font-bold"
              title={`Поток реального времени: ${liveStream.source}`}
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#089981] animate-pulse" />
              LIVE
              {barCountdown && <span className="font-mono font-semibold opacity-90">· {barCountdown}</span>}
            </span>
          ) : candlesSource ? (
            <span className="hidden md:inline-flex text-[10px] px-1.5 py-0.5 rounded bg-[#089981]/10 text-[#089981] font-semibold">
              ● {candlesSource}
            </span>
          ) : null}
          {liveStream.bid && liveStream.ask && (
            <span className="hidden lg:inline-flex items-center gap-1 text-[10px] tabular-nums text-[#787b86]">
              <span className="text-[#f23645]">B {formatPrice(liveStream.bid)}</span>
              <span>/</span>
              <span className="text-[#089981]">A {formatPrice(liveStream.ask)}</span>
            </span>
          )}
          {visibleCandles.length > 0 && (
            <span
              className="hidden sm:inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-[#f0f3fa] dark:bg-[#2a2e39] text-[#787b86] font-medium tabular-nums"
              title="Листайте график влево — реальная история подгружается автоматически"
            >
              {visibleCandles.length.toLocaleString('ru-RU')} бар. · с{' '}
              {new Date(visibleCandles[0].time * 1000).toLocaleDateString('ru-RU', {
                day: '2-digit',
                month: 'short',
                year: '2-digit',
              })}
            </span>
          )}
          {candlesHasMore && !candlesLoading && barReplayIndex === null && (
            <button
              onClick={() => loadMoreCandles()}
              disabled={candlesLoadingMore}
              className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-[#2962ff]/12 hover:bg-[#2962ff]/20 text-[#2962ff] font-semibold disabled:opacity-60 transition-colors"
              title="Подгрузить более раннюю реальную историю графика"
            >
              <RefreshCw className={`w-2.5 h-2.5 ${candlesLoadingMore ? 'animate-spin' : ''}`} />
              {candlesLoadingMore ? 'История...' : '« Ещё'}
            </button>
          )}
          {displayCandle && (
            <div className="flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-[11px] tabular-nums">
              <span className="hidden sm:inline text-[#787b86]">
                O <strong className={barChg >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>{formatPrice(displayCandle.open)}</strong>
              </span>
              <span className="hidden sm:inline text-[#787b86]">
                H <strong className={barChg >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>{formatPrice(displayCandle.high)}</strong>
              </span>
              <span className="hidden sm:inline text-[#787b86]">
                L <strong className={barChg >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>{formatPrice(displayCandle.low)}</strong>
              </span>
              <span className="text-[#787b86]">
                <span className="hidden sm:inline">C </span>
                <strong className={barChg >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}>{formatPrice(displayCandle.close)}</strong>
              </span>
              <span className={`font-semibold ${barChg >= 0 ? 'text-[#089981]' : 'text-[#f23645]'}`}>
                ({barChg >= 0 ? '+' : ''}{barChg.toFixed(2)}%)
              </span>
            </div>
          )}

          {/* Collapsible Layers Pill Toggle */}
          <button
            onClick={() => setLegendExpanded((v) => !v)}
            className="ml-0.5 px-1.5 py-0.5 rounded bg-[#2962ff]/12 text-[#2962ff] font-semibold text-[10px] inline-flex items-center gap-0.5"
            title="Показать/скрыть список индикаторов"
          >
            <Layers className="w-3 h-3" />
            {pineLayers.length}
            {legendExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
          </button>
        </div>

        {/* Active Pine Script Indicator / Strategy Legend Rows */}
        {legendExpanded && (
        <div className="flex flex-col gap-1">
          {pineLayers.map((layer) => {
            const res = pineResults[layer.id];
            const lastPlotVals =
              res?.ok
                ? res.plots.slice(0, 4).map((p) => {
                    const last = [...p.data].reverse().find((d) => d.value !== null);
                    return { title: p.title, val: last?.value ?? null, color: p.color };
                  })
                : [];
            return (
              <div
                key={layer.id}
                className={`pointer-events-auto inline-flex items-center gap-2 px-2 py-0.5 rounded text-[11px] bg-white/85 dark:bg-[#131722]/85 backdrop-blur-sm border border-[#e0e3eb]/70 dark:border-[#2a2e39]/70 w-fit ${
                  !layer.visible ? 'opacity-50' : ''
                }`}
              >
                <span
                  className={`font-semibold flex items-center gap-1 ${
                    res?.ok ? 'text-[#131722] dark:text-[#d1d4dc]' : 'text-[#f23645]'
                  }`}
                >
                  {res?.ok ? (
                    <CheckCircle2 className="w-3 h-3 text-[#089981]" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 text-[#f23645]" />
                  )}
                  {res?.title || layer.name}
                </span>

                <span className="text-[10px] px-1 rounded bg-[#2962ff]/10 text-[#2962ff] font-medium">
                  {res?.scriptType === 'strategy'
                    ? 'Стратегия'
                    : res?.overlay
                    ? 'Наложение'
                    : 'Подграфик'}
                </span>

                {/* Live numerical readout of plots */}
                {layer.visible &&
                  lastPlotVals.map((pv, i) => (
                    <span
                      key={i}
                      className="tabular-nums font-medium"
                      style={{ color: pv.color }}
                    >
                      {pv.val !== null ? formatPrice(pv.val) : '—'}
                    </span>
                  ))}

                {/* Live Strategy quick Net Profit badge */}
                {res?.backtest && (
                  <button
                    onClick={() => {
                      setActivePineLayerId(layer.id);
                      onOpenStrategyTester();
                    }}
                    className={`px-1.5 py-0.5 rounded font-semibold tabular-nums hover:opacity-90 ${
                      res.backtest.netProfitPct >= 0
                        ? 'bg-[#089981]/15 text-[#089981]'
                        : 'bg-[#f23645]/15 text-[#f23645]'
                    }`}
                    title="Открыть отчёт Тестера стратегий"
                  >
                    {res.backtest.netProfitPct >= 0 ? '+' : ''}
                    {res.backtest.netProfitPct.toFixed(2)}% ({res.backtest.totalTrades} сд.)
                  </button>
                )}

                {/* Quick TradingView Legend Action Icons: Eye / Settings / Code / Remove */}
                <div className="flex items-center gap-0.5 ml-1 border-l border-[#e0e3eb] dark:border-[#2a2e39] pl-1">
                  <button
                    onClick={() => togglePineLayerVisible(layer.id)}
                    title={layer.visible ? 'Скрыть' : 'Показать'}
                    className="p-0.5 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={() => {
                      setActivePineLayerId(layer.id);
                      setPineSettingsLayerId(layer.id);
                    }}
                    title="Настройки параметров (Inputs)"
                    className="p-0.5 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86] hover:text-[#2962ff]"
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setActivePineLayerId(layer.id);
                      onOpenPineEditor(layer.id);
                    }}
                    title="Открыть исходный код Pine"
                    className="p-0.5 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86] hover:text-[#2962ff]"
                  >
                    <Code2 className="w-3.5 h-3.5" />
                  </button>
                  {pineLayers.length > 1 && (
                    <button
                      onClick={() => removePineLayer(layer.id)}
                      title="Удалить с графика"
                      className="p-0.5 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86] hover:text-[#f23645]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}
      </div>

      {/* Top-Right Compact Drawing & Refresh Pill */}
      <div className="absolute top-1.5 right-12 sm:top-2 sm:right-16 z-10 flex items-center gap-1">
        <button
          onClick={() => setPlacingHLine((v) => !v)}
          title="Поставить горизонтальный уровень поддержки/сопротивления (кликните по графику)"
          className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors ${
            placingHLine
              ? 'bg-[#2962ff] text-white border-[#2962ff]'
              : 'bg-white/90 dark:bg-[#1e222d]/90 border-[#e0e3eb] dark:border-[#2a2e39] hover:border-[#2962ff]'
          }`}
        >
          <Minus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{placingHLine ? 'Кликните на цену…' : 'Уровень'}</span>
        </button>
        {userLevels.length > 0 && (
          <button
            onClick={() => setUserLevels([])}
            title="Удалить нарисованные уровни"
            className="p-1 rounded bg-white/90 dark:bg-[#1e222d]/90 border border-[#e0e3eb] dark:border-[#2a2e39] hover:text-[#f23645]"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
        <button
          onClick={() => reloadCandles()}
          title="Обновить реальные свечи OHLCV"
          className="p-1 rounded bg-white/90 dark:bg-[#1e222d]/90 border border-[#e0e3eb] dark:border-[#2a2e39] hover:text-[#2962ff]"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${candlesLoading ? 'animate-spin text-[#2962ff]' : ''}`} />
        </button>
      </div>

      {/* Left-Edge Infinite History Loading Pill (like real TradingView!) */}
      {candlesLoadingMore && (
        <div className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#131722]/90 dark:bg-[#1e222d]/95 text-white border border-[#2962ff]/50 shadow-lg text-[11px] font-medium backdrop-blur-sm">
          <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#2962ff]" />
          Подгружаем историю…
        </div>
      )}

      {/* Loading State Overlay */}
      {candlesLoading && visibleCandles.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/75 dark:bg-[#131722]/75 z-20">
          <div className="flex items-center gap-2 text-sm font-medium text-[#787b86]">
            <RefreshCw className="w-4 h-4 animate-spin text-[#2962ff]" />
            Загрузка реальных исторических свечей {activePane.symbol}…
          </div>
        </div>
      )}

      {/* Bar Replay Floating Control Bar */}
      {barReplayIndex !== null && candles.length > 0 && (
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-[#1e222d] border border-[#2962ff] shadow-xl text-xs">
          <span className="font-bold text-[#2962ff] flex items-center gap-1">
            <FastForward className="w-3.5 h-3.5" /> Симулятор рынка
          </span>
          <button
            onClick={() => setReplayPlaying((v) => !v)}
            className="p-1.5 rounded-lg bg-[#2962ff] text-white hover:bg-[#1e53e5]"
            title={replayPlaying ? 'Пауза' : 'Воспроизвести'}
          >
            {replayPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={() =>
              setBarReplayIndex((prev) => Math.min(candles.length, (prev ?? candles.length) + 1))
            }
            className="px-2 py-1 rounded bg-[#f0f3fa] dark:bg-[#2a2e39] hover:bg-[#e0e3eb] font-medium flex items-center gap-1"
            title="Следующая свеча (+1 бар)"
          >
            <SkipForward className="w-3.5 h-3.5" /> +1 бар
          </button>
          <input
            type="range"
            min={30}
            max={candles.length}
            value={barReplayIndex}
            onChange={(e) => {
              setReplayPlaying(false);
              setBarReplayIndex(Number(e.target.value));
            }}
            className="w-32 accent-[#2962ff]"
          />
          <span className="tabular-nums text-[#787b86] min-w-[70px]">
            {barReplayIndex}/{candles.length}
          </span>
          <select
            value={replaySpeed}
            onChange={(e) => setReplaySpeed(Number(e.target.value))}
            className="bg-[#f0f3fa] dark:bg-[#2a2e39] rounded px-1.5 py-0.5 text-[11px]"
          >
            <option value={700}>0.5x</option>
            <option value={350}>1x</option>
            <option value={140}>3x</option>
            <option value={60}>5x</option>
          </select>
          <button
            onClick={() => {
              setReplayPlaying(false);
              setBarReplayIndex(null);
            }}
            className="p-1 rounded hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86] hover:text-[#f23645]"
            title="Выйти из симулятора"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
