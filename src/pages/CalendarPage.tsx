import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { TradingViewWidget } from '../components/TradingViewWidget';
import { FEATURED_IPOS } from '../data/catalog';
import { SymbolLogo } from '../components/SymbolLogo';

export const CalendarPage: React.FC = () => {
  const { theme, searchParams, openChart } = useApp();
  const [tab, setTab] = useState<'economic' | 'earnings' | 'ipo'>(
    (searchParams.get('tab') as any) || 'economic'
  );

  useEffect(() => {
    const t = searchParams.get('tab') as any;
    if (t) setTab(t);
  }, [searchParams]);

  const earningsRows = [
    { date: '26 нояб.', symbol: 'RUS:GAZP', ticker: 'GAZP', name: 'Газпром ПАО', logoid: 'gazprom', epsEst: '18,40 ₽', revEst: '2,41 T ₽' },
    { date: '26 нояб.', symbol: 'RUS:CHMF', ticker: 'CHMF', name: 'Северсталь ПАО', logoid: 'severstal', epsEst: '41,20 ₽', revEst: '214 B ₽' },
    { date: '26 нояб.', symbol: 'RUS:IRAO', ticker: 'IRAO', name: 'Интер РАО ПАО', logoid: 'inter-rao-ues', epsEst: '0,38 ₽', revEst: '368 B ₽' },
    { date: '27 нояб.', symbol: 'RUS:SBER', ticker: 'SBER', name: 'Сбербанк России (РПБУ)', logoid: 'sberbank', epsEst: '6,85 ₽', revEst: '—' },
    { date: '28 нояб.', symbol: 'RUS:LKOH', ticker: 'LKOH', name: 'НК ЛУКОЙЛ ПАО', logoid: 'lukoil', epsEst: '410,0 ₽', revEst: '2,12 T ₽' },
    { date: '02 дек.', symbol: 'NASDAQ:AAPL', ticker: 'AAPL', name: 'Apple Inc. (Guidance)', logoid: 'apple', epsEst: '$2,34', revEst: '$124,1 B' },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div>
        <h1 className="text-[28px] font-bold">Экономический календарь и события рынков</h1>
        <p className="text-[14px] text-[#6a6d78] dark:text-[#787b86]">
          Макроэкономические релизы, ставки центробанков, отчётность компаний и предстоящие IPO.
        </p>
      </div>

      <div className="flex items-center gap-2">
        {[
          { id: 'economic', label: 'Экономический календарь (Live)' },
          { id: 'earnings', label: 'Календарь отчётности' },
          { id: 'ipo', label: 'Календарь IPO' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className={`px-4 py-2 rounded-full text-[13px] font-semibold transition-colors ${
              tab === t.id
                ? 'bg-[#2962ff] text-white'
                : 'bg-[#f0f3fa] dark:bg-[#1e222d] hover:bg-[#e3e7f1] dark:hover:bg-[#2a2e39]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'economic' && (
        <div className="h-[720px] rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] overflow-hidden bg-white dark:bg-[#131722]">
          <TradingViewWidget
            widget="events"
            height={720}
            config={{
              colorTheme: theme,
              isTransparent: false,
              width: '100%',
              height: 720,
              locale: 'ru',
              importanceFilter: '-1,0,1',
              countryFilter: 'ru,us,eu,cn,gb,jp,ca,de,fr',
            }}
          />
        </div>
      )}

      {tab === 'earnings' && (
        <div className="rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#131722] overflow-x-auto">
          <table className="w-full text-[13px] text-left">
            <thead className="text-[11px] uppercase text-[#787b86] bg-[#f8f9fd] dark:bg-[#181c27] border-b border-[#e0e3eb] dark:border-[#2a2e39]">
              <tr>
                <th className="py-3 px-4">Дата</th>
                <th className="py-3 px-4">Компания</th>
                <th className="py-3 px-4 text-right">Прогноз EPS</th>
                <th className="py-3 px-4 text-right">Прогноз выручки</th>
                <th className="py-3 px-4 text-right">График</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e0e3eb]/50 dark:divide-[#2a2e39]/50 tabular-nums">
              {earningsRows.map((row) => (
                <tr key={row.symbol} className="hover:bg-[#f0f3fa]/50 dark:hover:bg-[#1e222d]">
                  <td className="py-3 px-4 font-semibold text-[#787b86]">{row.date}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2.5">
                      <SymbolLogo fullSymbol={row.symbol} logoid={row.logoid} size={28} />
                      <div>
                        <div className="font-bold">{row.ticker}</div>
                        <div className="text-[12px] text-[#787b86]">{row.name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-semibold">{row.epsEst}</td>
                  <td className="py-3 px-4 text-right font-semibold">{row.revEst}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => openChart(row.symbol)}
                      className="px-3 h-7 rounded-lg bg-[#2962ff]/12 hover:bg-[#2962ff] text-[#2962ff] hover:text-white text-[12px] font-semibold"
                    >
                      Открыть график
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'ipo' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {FEATURED_IPOS.map((ipo) => (
            <div
              key={ipo.ticker}
              onClick={() => openChart(ipo.symbol)}
              className="p-5 rounded-2xl border border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25] hover:border-[#2962ff] cursor-pointer transition-all space-y-4"
            >
              <div className="flex items-center gap-3">
                <SymbolLogo fullSymbol={ipo.symbol} logoid={ipo.logoid} size={42} />
                <div>
                  <div className="text-[17px] font-bold">{ipo.ticker}</div>
                  <div className="text-[13px] text-[#787b86]">{ipo.name}</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#e0e3eb]/60 dark:border-[#2a2e39]/60 text-[13px] tabular-nums">
                <div>
                  <div className="text-[11px] text-[#787b86]">Биржа</div>
                  <div className="font-bold">{ipo.exchange}</div>
                </div>
                <div>
                  <div className="text-[11px] text-[#787b86]">Оценка / Кап.</div>
                  <div className="font-bold">{ipo.cap}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
