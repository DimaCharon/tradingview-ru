import React, { useState } from 'react';
import { X, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SYMBOL_LOOKUP } from '../data/catalog';
import { getShortTicker } from '../utils/format';

export const PublishIdeaModal: React.FC = () => {
  const { publishIdeaOpen, setPublishIdeaOpen, activePane, publishIdea, user } = useApp();
  const [symbol, setSymbol] = useState(activePane.symbol);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [direction, setDirection] = useState<'long' | 'short' | 'neutral'>('long');
  const [timeframe, setTimeframe] = useState('4ч');

  if (!publishIdeaOpen) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !text.trim()) return;
    const meta = SYMBOL_LOOKUP[symbol];
    publishIdea({
      title: title.trim(),
      summary: text.trim().slice(0, 170),
      fullText: text.trim(),
      symbol,
      symbolShort: getShortTicker(symbol),
      logoid: meta?.logoid,
      baseLogoid: meta?.baseLogoid,
      currencyLogoid: meta?.currencyLogoid,
      direction,
      category: meta?.category === 'indices' ? 'indices' : (meta?.category as any) || 'stocks-ru',
      author: user.loggedIn ? user.username : 'Trader_RU',
      authorBadge: 'PRO',
      timeframe,
    });
    setTitle('');
    setText('');
    setPublishIdeaOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={() => setPublishIdeaOpen(false)}
    >
      <div
        className="w-full max-w-[540px] bg-white dark:bg-[#1e222d] border border-[#e0e3eb] dark:border-[#2a2e39] rounded-2xl shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-[18px] font-bold">Опубликовать торговую идею</h3>
          <button
            onClick={() => setPublishIdeaOpen(false)}
            className="p-1.5 rounded-lg hover:bg-[#f0f3fa] dark:hover:bg-[#2a2e39] text-[#787b86]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-medium text-[#787b86] mb-1">Инструмент (биржа:тикер)</label>
              <input
                type="text"
                value={symbol}
                onChange={(e) => setSymbol(e.target.value.toUpperCase())}
                className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
                required
              />
            </div>
            <div>
              <label className="block text-[12px] font-medium text-[#787b86] mb-1">Таймфрейм</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
              >
                {['15м', '1ч', '4ч', '1Д', '1Н'].map((tf) => (
                  <option key={tf} value={tf}>{tf}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#787b86] mb-1.5">Направление сценария</label>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setDirection('long')}
                className={`h-9 rounded-lg text-[13px] font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                  direction === 'long'
                    ? 'bg-[#089981] text-white border-[#089981]'
                    : 'border-[#e0e3eb] dark:border-[#2a2e39] hover:bg-[#089981]/10'
                }`}
              >
                <TrendingUp className="w-4 h-4" /> Длинные (Long)
              </button>
              <button
                type="button"
                onClick={() => setDirection('short')}
                className={`h-9 rounded-lg text-[13px] font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                  direction === 'short'
                    ? 'bg-[#f23645] text-white border-[#f23645]'
                    : 'border-[#e0e3eb] dark:border-[#2a2e39] hover:bg-[#f23645]/10'
                }`}
              >
                <TrendingDown className="w-4 h-4" /> Короткие (Short)
              </button>
              <button
                type="button"
                onClick={() => setDirection('neutral')}
                className={`h-9 rounded-lg text-[13px] font-semibold flex items-center justify-center gap-1.5 border transition-colors ${
                  direction === 'neutral'
                    ? 'bg-[#2962ff] text-white border-[#2962ff]'
                    : 'border-[#e0e3eb] dark:border-[#2a2e39] hover:bg-[#2962ff]/10'
                }`}
              >
                <Minus className="w-4 h-4" /> Обучение / Обзор
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#787b86] mb-1">Заголовок идеи</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Например: SBER — пробой нисходящего канала и цель 310 ₽"
              className="w-full h-10 px-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff]"
              required
            />
          </div>

          <div>
            <label className="block text-[12px] font-medium text-[#787b86] mb-1">Описание анализа, уровни и цели</label>
            <textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Опишите ключевые уровни поддержки/сопротивления, точку входа, цели и уровень отмены..."
              className="w-full p-3 rounded-lg bg-[#f0f3fa] dark:bg-[#131722] border border-[#e0e3eb] dark:border-[#2a2e39] text-[14px] outline-none focus:border-[#2962ff] resize-none"
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPublishIdeaOpen(false)}
              className="px-4 h-10 rounded-lg border border-[#e0e3eb] dark:border-[#2a2e39] text-[13px] font-semibold"
            >
              Отмена
            </button>
            <button
              type="submit"
              className="px-5 h-10 rounded-lg bg-[#2962ff] hover:bg-[#1e53e5] text-white text-[13px] font-semibold"
            >
              Опубликовать идею
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
