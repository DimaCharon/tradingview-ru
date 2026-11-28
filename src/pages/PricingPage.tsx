import React, { useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import { PRICING_PLANS } from '../data/brokers';
import { useApp } from '../context/AppContext';

export const PricingPage: React.FC = () => {
  const { pushToast, navigate } = useApp();
  const [yearly, setYearly] = useState(true);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-10 space-y-10">
      <div className="text-center max-w-[760px] mx-auto space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-[#2962ff] to-[#651fff] text-white text-[12px] font-bold">
          <Sparkles className="w-4 h-4" /> Black Friday — скидки до 80% + 1 месяц бесплатно
        </div>
        <h1 className="text-[34px] sm:text-[46px] font-black tracking-tight leading-tight">
          Выберите план для вашего стиля торговли
        </h1>
        <p className="text-[15px] text-[#6a6d78] dark:text-[#787b86]">
          Больше графиков на одной вкладке, больше индикаторов, секундные таймфреймы и мгновенные серверные оповещения.
        </p>

        {/* Billing Toggle */}
        <div className="inline-flex items-center p-1 rounded-full bg-[#f0f3fa] dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39]">
          <button
            onClick={() => setYearly(false)}
            className={`px-5 py-2 rounded-full text-[13px] font-bold transition-colors ${
              !yearly ? 'bg-white dark:bg-[#2a2e39] shadow text-[#131722] dark:text-white' : 'text-[#787b86]'
            }`}
          >
            Ежемесячно
          </button>
          <button
            onClick={() => setYearly(true)}
            className={`px-5 py-2 rounded-full text-[13px] font-bold transition-colors flex items-center gap-1.5 ${
              yearly ? 'bg-[#2962ff] text-white shadow' : 'text-[#787b86]'
            }`}
          >
            Ежегодно <span className="text-[11px] px-1.5 py-0.2 rounded-full bg-white/20">Выгода до 80%</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
        {PRICING_PLANS.map((plan) => {
          const price = yearly ? plan.yearlyMonthlyPrice : plan.monthlyPrice;
          return (
            <div
              key={plan.id}
              className={`rounded-2xl p-6 flex flex-col justify-between gap-6 border transition-all ${
                plan.popular
                  ? 'border-[#2962ff] ring-2 ring-[#2962ff]/20 bg-white dark:bg-[#161a25] shadow-xl'
                  : 'border-[#e0e3eb] dark:border-[#2a2e39] bg-white dark:bg-[#161a25]'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-[22px] font-black">{plan.name}</h2>
                  {plan.discountBadge && yearly && (
                    <span className="px-2 py-0.5 rounded-full bg-[#2962ff]/15 text-[#2962ff] text-[11px] font-bold">
                      {plan.discountBadge}
                    </span>
                  )}
                </div>
                <p className="text-[13px] text-[#787b86] min-h-[38px]">{plan.tagline}</p>

                <div className="tabular-nums pt-1">
                  <div className="flex items-baseline gap-1">
                    <span className="text-[36px] font-black leading-none">${price}</span>
                    <span className="text-[13px] text-[#787b86]">/ мес</span>
                  </div>
                  {yearly && plan.monthlyPrice > 0 && (
                    <div className="text-[12px] text-[#089981] font-semibold mt-1">
                      Обычно ${plan.monthlyPrice}/мес · +1 месяц в подарок
                    </div>
                  )}
                </div>

                <ul className="space-y-2.5 pt-3 border-t border-[#e0e3eb]/60 dark:border-[#2a2e39]/60 text-[13px]">
                  {plan.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#089981] shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                onClick={() => {
                  pushToast(`План ${plan.name} активирован (Демо)`, 'Все функции Суперграфиков разблокированы', 'success');
                  navigate('/chart');
                }}
                className={`w-full h-11 rounded-xl font-bold text-[14px] transition-colors ${
                  plan.popular
                    ? 'bg-[#2962ff] hover:bg-[#1e53e5] text-white'
                    : 'bg-[#f0f3fa] dark:bg-[#2a2e39] hover:bg-[#2962ff] hover:text-white'
                }`}
              >
                {price === 0 ? 'Начать бесплатно' : 'Попробовать 30 дней бесплатно'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};
