import React from 'react';
import { TVLogo } from './TVLogo';
import { useApp } from '../context/AppContext';

export const Footer: React.FC = () => {
  const { navigate } = useApp();

  return (
    <footer className="bg-[#f8f9fd] dark:bg-[#0b0e14] border-t border-[#e0e3eb] dark:border-[#2a2e39] text-[#131722] dark:text-[#d1d4dc] mt-16">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8">
          {/* Brand col */}
          <div className="lg:col-span-1 space-y-4">
            <button onClick={() => navigate('/')} className="text-[#131722] dark:text-white">
              <TVLogo />
            </button>
            <p className="text-[13px] text-[#6a6d78] dark:text-[#787b86] leading-relaxed">
              Сначала анализ. Следите за мировыми финансовыми рынками, анализируйте графики и обменивайтесь идеями.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] text-[12px] font-medium">
              🌐 Русский (RU)
            </div>
          </div>

          {/* Продукты */}
          <div>
            <h4 className="text-[13px] font-bold uppercase tracking-wider text-[#6a6d78] dark:text-[#787b86] mb-3">
              Продукты
            </h4>
            <ul className="space-y-2 text-[13px]">
              <li><button onClick={() => navigate('/chart')} className="hover:text-[#2962ff]">Суперграфики</button></li>
              <li><button onClick={() => navigate('/screener')} className="hover:text-[#2962ff]">Скринер акций</button></li>
              <li><button onClick={() => navigate('/screener?tab=crypto')} className="hover:text-[#2962ff]">Скринер криптовалют</button></li>
              <li><button onClick={() => navigate('/heatmap')} className="hover:text-[#2962ff]">Тепловые карты</button></li>
              <li><button onClick={() => navigate('/calendar')} className="hover:text-[#2962ff]">Экономический календарь</button></li>
              <li><button onClick={() => navigate('/scripts')} className="hover:text-[#2962ff]">Pine Script®</button></li>
            </ul>
          </div>

          {/* Рынки */}
          <div>
            <h4 className="text-[13px] font-bold uppercase tracking-wider text-[#6a6d78] dark:text-[#787b86] mb-3">
              Рынки
            </h4>
            <ul className="space-y-2 text-[13px]">
              <li><button onClick={() => navigate('/markets?tab=overview')} className="hover:text-[#2962ff]">Обзор рынков</button></li>
              <li><button onClick={() => navigate('/markets?tab=russia')} className="hover:text-[#2962ff]">Акции России</button></li>
              <li><button onClick={() => navigate('/markets?tab=america')} className="hover:text-[#2962ff]">Акции США</button></li>
              <li><button onClick={() => navigate('/markets?tab=crypto')} className="hover:text-[#2962ff]">Криптовалюты</button></li>
              <li><button onClick={() => navigate('/markets?tab=forex')} className="hover:text-[#2962ff]">Форекс</button></li>
              <li><button onClick={() => navigate('/markets?tab=futures')} className="hover:text-[#2962ff]">Фьючерсы и сырьё</button></li>
            </ul>
          </div>

          {/* Сообщество */}
          <div>
            <h4 className="text-[13px] font-bold uppercase tracking-wider text-[#6a6d78] dark:text-[#787b86] mb-3">
              Сообщество
            </h4>
            <ul className="space-y-2 text-[13px]">
              <li><button onClick={() => navigate('/ideas')} className="hover:text-[#2962ff]">Торговые идеи</button></li>
              <li><button onClick={() => navigate('/scripts')} className="hover:text-[#2962ff]">Индикаторы сообщества</button></li>
              <li><button onClick={() => navigate('/brokers')} className="hover:text-[#2962ff]">Брокеры</button></li>
              <li><button onClick={() => navigate('/chart')} className="hover:text-[#2962ff]">Симулятор торговли</button></li>
              <li><button onClick={() => navigate('/pricing')} className="hover:text-[#2962ff]">Тарифные планы</button></li>
            </ul>
          </div>

          {/* Информация */}
          <div>
            <h4 className="text-[13px] font-bold uppercase tracking-wider text-[#6a6d78] dark:text-[#787b86] mb-3">
              О платформе
            </h4>
            <ul className="space-y-2 text-[13px]">
              <li><button onClick={() => navigate('/pricing')} className="hover:text-[#2962ff]">Black Friday — скидки до 80%</button></li>
              <li><button onClick={() => navigate('/brokers')} className="hover:text-[#2962ff]">Интеграция с брокерами</button></li>
              <li><a href="https://ru.tradingview.com/widget-docs/" target="_blank" rel="noreferrer" className="hover:text-[#2962ff]">Официальные виджеты TradingView</a></li>
              <li><a href="https://ru.tradingview.com/" target="_blank" rel="noreferrer" className="hover:text-[#2962ff]">Оригинал ru.tradingview.com</a></li>
            </ul>
          </div>
        </div>

        <div className="mt-10 pt-6 border-t border-[#e0e3eb] dark:border-[#2a2e39] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-[12px] text-[#6a6d78] dark:text-[#787b86]">
          <div>
            Графики, котировки, скринеры, тепловые карты и календарь работают на базе официальных виджетов и рыночных данных TradingView.
          </div>
          <div className="shrink-0">© 2026 TradingView RU Clone</div>
        </div>
      </div>
    </footer>
  );
};
