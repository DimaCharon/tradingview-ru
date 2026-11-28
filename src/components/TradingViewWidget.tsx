import React, { useEffect, useRef, memo } from 'react';

export type TVWidgetType =
  | 'advanced-chart'
  | 'ticker-tape'
  | 'symbol-overview'
  | 'mini-symbol-overview'
  | 'market-overview'
  | 'market-quotes'
  | 'hotlists'
  | 'events'
  | 'technical-analysis'
  | 'symbol-info'
  | 'symbol-profile'
  | 'financials'
  | 'timeline'
  | 'screener'
  | 'crypto-mkt-screener'
  | 'stock-heatmap'
  | 'crypto-coins-heatmap'
  | 'etf-heatmap'
  | 'forex-cross-rates'
  | 'forex-heat-map';

interface TradingViewWidgetProps {
  widget: TVWidgetType;
  config: Record<string, unknown>;
  className?: string;
  height?: string | number;
}

const TradingViewWidgetComponent: React.FC<TradingViewWidgetProps> = ({
  widget,
  config,
  className = '',
  height = '100%',
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const serializedConfig = JSON.stringify(config);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    container.innerHTML = '';

    const widgetSlot = document.createElement('div');
    widgetSlot.className = 'tradingview-widget-container__widget';
    widgetSlot.style.width = '100%';
    widgetSlot.style.height = '100%';
    container.appendChild(widgetSlot);

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.async = true;
    script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${widget}.js`;
    script.innerHTML = serializedConfig;
    container.appendChild(script);

    return () => {
      if (container) container.innerHTML = '';
    };
  }, [widget, serializedConfig]);

  return (
    <div
      ref={containerRef}
      className={`tradingview-widget-container ${className}`}
      style={{ height: typeof height === 'number' ? `${height}px` : height, width: '100%' }}
    />
  );
};

export const TradingViewWidget = memo(TradingViewWidgetComponent);
