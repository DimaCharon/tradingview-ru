import React, { useState } from 'react';
import { Star, CheckCircle2, LineChart } from 'lucide-react';
import { BROKERS_LIST } from '../data/brokers';
import { useApp } from '../context/AppContext';

export const BrokersPage: React.FC = () => {
  const { navigate, pushToast } = useApp();
  const [filter, setFilter] = useState('Все');

  const list = BROKERS_LIST.filter(
    (b) => filter === 'Все' || b.assets.some((a) => a.toLowerCase().includes(filter.toLowerCase()))
  );

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="rounded-3xl tv-hero-gradient text-white p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div className="space-y-3 max-w-[680px]">
          <span className="px-3 py-1 rounded-full bg-white/10 text-[12px] font-bold">
            100+ проверенных брокеров и бирж
          </span>
          <h1 className="text-[32px] sm:text-[42px] font-black leading-tight">
            Торгуйте прямо с Суперграфиков TradingView
          </h1>
          <p className="text-[15px] text-[#b2b5be]">
            Подключите любимого брокера или начните с встроенного симулятора Paper Trading с виртуальным депозитом $100 000 без какого-либо риска.
          </p>
        </div>
        <button
          onClick={() => navigate('/chart')}
          className="h-12 px-6 rounded-full bg-[#2962ff] hover:bg-[#1e53e5] text-white font-bold text-[14px] flex items-center gap-2 shrink-0"
        >
          <LineChart className="w-5 h-5" /> Открыть симулятор торговли
        </button>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto tv-hide-scrollbar">
        {['Все', 'Акции', 'Криптовалюты', 'Форекс', 'Фьючерсы'].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`px-4 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap ${
              filter === f
                ? 'bg-[#131722] text-white dark:bg-white dark:text-[#131722]'
                : 'bg-[#f0f3fa] dark:bg-[#1e222d]'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {list.map((b) => (
          <div
            key={b.id}
            className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] p-6 flex flex-col justify-between gap-5"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div
                    className="w-14 h-14 rounded-2xl text-white font-black text-[18px] flex items-center justify-center shadow"
                    style={{ backgroundColor: b.logoColor }}
                  >
                    {b.initials}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-[20px] font-bold">{b.name}</h2>
                      {b.badge && (
                        <span className="px-2 py-0.5 rounded-full bg-[#2962ff]/12 text-[#2962ff] text-[11px] font-bold">
                          {b.badge}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[13px] mt-1">
                      <Star className="w-4 h-4 text-[#ff9800] fill-[#ff9800]" />
                      <strong>{b.rating}</strong>
                      <span className="text-[#089981] font-semibold">{b.ratingLabel}</span>
                      <span className="text-[#787b86]">· {b.reviewsCount}</span>
                    </div>
                  </div>
                </div>
              </div>

              <p className="text-[13px] text-[#6a6d78] dark:text-[#9598a1] leading-relaxed">
                {b.description}
              </p>

              <div className="grid grid-cols-2 gap-3 text-[12px] p-3 rounded-xl bg-[#f8f9fd] dark:bg-[#131722]">
                <div>
                  <div className="text-[#787b86]">Мин. депозит</div>
                  <div className="font-bold mt-0.5">{b.minDeposit}</div>
                </div>
                <div>
                  <div className="text-[#787b86]">Комиссия / спред</div>
                  <div className="font-bold mt-0.5">{b.commission}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {b.assets.map((a) => (
                  <span
                    key={a}
                    className="px-2.5 py-1 rounded-full bg-[#f0f3fa] dark:bg-[#2a2e39] text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <CheckCircle2 className="w-3 h-3 text-[#089981]" /> {a}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => {
                  if (b.id === 'paper') {
                    navigate('/chart');
                  } else {
                    pushToast(`Подключение к ${b.name}`, 'Демо-интеграция активна в Торговой панели Суперграфиков', 'success');
                    navigate('/chart');
                  }
                }}
                className="flex-1 h-10 rounded-xl bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[13px] font-bold transition-colors"
              >
                {b.id === 'paper' ? 'Торговать на симуляторе' : 'Подключить на Суперграфиках'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
